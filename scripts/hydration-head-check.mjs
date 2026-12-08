/**
 * Real-browser regression check for the prerender/client boundary.
 * Run after build:seo has produced dist/. External analytics requests are
 * blocked so the check is deterministic and never pollutes production data.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { isListed } from '../src/data/catalog.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const catalog = JSON.parse(await readFile(join(ROOT, 'src/data/catalog.default.json'), 'utf8'));
// The first product that actually has a page: a section or product switched
// off in the admin is not prerendered, so testing it would only time out.
const firstCategory = catalog.find(
  (category) => isListed(category) && category.products?.some(isListed),
);
const firstProduct = firstCategory?.products?.find(isListed);

if (!firstCategory || !firstProduct) {
  throw new Error('Hydration check needs at least one public product route');
}

const productRoute = `/${firstCategory.slug}/${firstProduct.id}`;
// An article page waits for its own data chunk before it can hydrate, unlike
// every other page — checked whenever one is published.
const guides = JSON.parse(await readFile(join(ROOT, 'src/data/guides.default.json'), 'utf8'));
const guideRoute = guides[0] ? `/guias/${guides[0].slug}` : null;
// The page falls back to the bundled settings here (there is no /api), so the
// WhatsApp message follows the same /admin switch the build pulled.
const settings = JSON.parse(await readFile(join(ROOT, 'src/data/settings.default.json'), 'utf8'));
const whatsappPrefillOn = settings.whatsappMessage?.prefill !== false;
const whatsappLinkOn = settings.whatsappMessage?.link !== false;
const routes = ['/', productRoute, guideRoute].filter(Boolean);
const mime = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

async function findStaticFile(pathname) {
  const clean = decodeURIComponent(pathname).replace(/^\/+/, '');
  const candidates = clean
    ? [join(DIST, clean), join(DIST, clean, 'index.html')]
    : [join(DIST, 'index.html')];

  for (const candidate of candidates) {
    const safe = normalize(candidate);
    if (!safe.startsWith(normalize(DIST))) continue;
    try {
      if ((await stat(safe)).isFile()) return safe;
    } catch {}
  }
  return null;
}

const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = await findStaticFile(pathname);
    if (!file) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
    res.end(await readFile(file));
  } catch (error) {
    res.writeHead(500).end(error.message);
  }
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});

const { port } = server.address();
const origin = `http://127.0.0.1:${port}`;
let browser;

function luminance([r, g, b]) {
  const values = [r, g, b].map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
}

function contrastRatio(foreground, background) {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

try {
  browser = await puppeteer.launch({
    headless: true,
    // GitHub-hosted runners disable the user namespaces Chromium's sandbox
    // expects. Keep the normal sandbox locally and relax it only inside CI.
    ...(process.env.CI
      ? { args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] }
      : {}),
  });
  // A phone-sized tab that serves only this origin and collects every
  // hydration error the page reports.
  const openPage = async () => {
    const tab = await browser.newPage();
    await tab.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    const errors = [];

    tab.on('pageerror', (error) => errors.push(error.message));
    tab.on('console', (message) => {
      const text = message.text();
      if (/\[hydrate\]|hydration (?:failed|mismatch)|target .*not found/i.test(text)) {
        errors.push(text);
      }
    });

    await tab.setRequestInterception(true);
    tab.on('request', (request) => {
      if (request.url().startsWith(origin)) request.continue();
      else request.abort();
    });
    return { tab, errors };
  };

  const { tab: page, errors: hydrationErrors } = await openPage();

  for (const route of routes) {
    hydrationErrors.length = 0;
    await page.goto(`${origin}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.dataset.clientReady === 'true', {
      timeout: 15_000,
    });

    const counts = await page.evaluate(() => ({
      title: document.querySelectorAll('title').length,
      canonical: document.querySelectorAll('link[rel="canonical"]').length,
      description: document.querySelectorAll('meta[name="description"]').length,
      prerenderPath: document.getElementById('root')?.dataset.prerenderPath,
    }));

    for (const [name, count] of Object.entries(counts).filter(
      ([name]) => name !== 'prerenderPath',
    )) {
      if (count !== 1) throw new Error(`${route}: expected one ${name}, found ${count}`);
    }
    if (counts.prerenderPath !== route) {
      throw new Error(`${route}: served prerender path ${counts.prerenderPath ?? 'missing'}`);
    }
    if (hydrationErrors.length) {
      throw new Error(`${route}: hydration errors:\n${hydrationErrors.join('\n')}`);
    }

    const undersizedTargets = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.touch-target'))
        .filter((element) => element.getClientRects().length > 0)
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            label: element.getAttribute('aria-label') || element.textContent.trim(),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          };
        })
        .filter(({ width, height }) => width < 44 || height < 44),
    );
    if (undersizedTargets.length) {
      throw new Error(`${route}: undersized touch targets ${JSON.stringify(undersizedTargets)}`);
    }

    if (route === '/') {
      const colors = await page.evaluate(() => {
        const styles = getComputedStyle(document.documentElement);
        const read = (name) => styles.getPropertyValue(name).trim().split(/\s+/).map(Number);
        return {
          background: read('--color-background'),
          secondary: read('--color-secondary'),
          accentText: read('--color-accent-text'),
        };
      });
      for (const [name, color] of Object.entries({
        secondary: colors.secondary,
        accentText: colors.accentText,
      })) {
        const ratio = contrastRatio(color, colors.background);
        if (ratio < 4.5) throw new Error(`${name} contrast is ${ratio.toFixed(2)}:1`);
      }
    }

    if (route === productRoute) {
      await page.focus('button[aria-label^="Ampliar"]');
      await page.keyboard.press('Enter');
      await page.waitForSelector('[role="dialog"][aria-modal="true"]');
      await page.keyboard.press('Escape');
      await page.waitForSelector('[role="dialog"][aria-modal="true"]', { hidden: true });

      await page.evaluate(() => {
        const orderButton = Array.from(document.querySelectorAll('button')).find((button) =>
          button.textContent.includes('RESERVE AHORA'),
        );
        orderButton?.click();
      });
      await page.waitForSelector('[role="dialog"][aria-modal="true"]');

      // The dialog opens on WhatsApp when /admin has a number, with the form
      // one tap behind «Prefiero dejar mis datos»; without a number it is the
      // form alone. Either way the form has to be reachable and sound.
      const whatsapp = await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
        const link = dialog.querySelector('a[href^="https://wa.me/"]');
        const reveal = Array.from(dialog.querySelectorAll('button')).find((button) =>
          button.textContent.includes('Prefiero dejar mis datos'),
        );
        reveal?.click();
        return { href: link?.href ?? null, reveal: Boolean(reveal) };
      });
      if (whatsapp.href) {
        // The wording is the owner's to change in /admin; what the check holds
        // to is the switches: no typed-in message at all when it is off, and
        // otherwise a link to the product's page exactly when that one is on.
        const text = new URL(whatsapp.href).searchParams.get('text');
        if (!whatsappPrefillOn) {
          if (text !== null)
            throw new Error(`${route}: WhatsApp opens with a message though /admin turned it off`);
        } else {
          if (!text?.trim()) throw new Error(`${route}: the WhatsApp message is empty`);
          if (whatsappLinkOn && !text.includes(productRoute))
            throw new Error(`${route}: the WhatsApp message has no link to the product`);
          if (!whatsappLinkOn && /https?:\/\//.test(text))
            throw new Error(
              `${route}: the WhatsApp message has a link though /admin turned it off`,
            );
        }
        if (!whatsapp.reveal) throw new Error(`${route}: the form is not reachable from WhatsApp`);
      }
      await page.waitForSelector('[role="dialog"][aria-modal="true"] form');

      const labelledFields = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            '[role="dialog"][aria-modal="true"] input:not([name="_gotcha"]), [role="dialog"][aria-modal="true"] textarea',
          ),
        ).every(
          (field) => field.id && document.querySelector(`label[for="${CSS.escape(field.id)}"]`),
        ),
      );
      if (!labelledFields) throw new Error(`${route}: order fields are not associated with labels`);

      await page.evaluate(() =>
        document.querySelector('[role="dialog"][aria-modal="true"] form')?.requestSubmit(),
      );
      await page.waitForSelector('[role="dialog"][aria-modal="true"] [role="alert"]');
      const describedErrors = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll('[role="dialog"][aria-modal="true"] [aria-invalid="true"]'),
        ).every((field) => {
          const id = field.getAttribute('aria-describedby');
          return id && document.getElementById(id)?.getAttribute('role') === 'alert';
        }),
      );
      if (!describedErrors) throw new Error(`${route}: validation errors are not announced`);
    }
    console.log(`  OK ${route} — one title, canonical and description`);
  }

  // The same pages for a visitor who has been here before, a year from now.
  // What the browser stored (the dismissed cookie banner) and today's date must
  // not change the first client render: a mismatch anywhere in the shared shell
  // makes React rebuild the whole page (#418) over the grey RouteFallback
  // skeleton, a layout shift every returning visitor saw (Clarity CLS 1.6).
  // The fresh tab above cannot see that.
  const { tab: returning, errors: returningErrors } = await openPage();
  await returning.evaluateOnNewDocument(() => {
    try {
      window.localStorage.setItem('hs-cookie-banner-dismissed', '1');
    } catch {}
    const YEAR = 366 * 24 * 60 * 60 * 1000;
    const RealDate = Date;
    window.Date = class extends RealDate {
      constructor(...args) {
        super(...(args.length ? args : [RealDate.now() + YEAR]));
      }
      static now() {
        return RealDate.now() + YEAR;
      }
    };
    window.__skeletonSeen = false;
    new MutationObserver(() => {
      if (document.querySelector('main [role="status"][aria-live]')) window.__skeletonSeen = true;
    }).observe(document, { childList: true, subtree: true });
  });
  for (const route of routes) {
    returningErrors.length = 0;
    await returning.goto(`${origin}${route}`, { waitUntil: 'domcontentloaded' });
    await returning.waitForFunction(() => document.documentElement.dataset.clientReady === 'true', {
      timeout: 15_000,
    });
    if (returningErrors.length) {
      throw new Error(
        `${route}: hydration errors for a returning visitor:\n${returningErrors.join('\n')}`,
      );
    }
    if (await returning.evaluate(() => window.__skeletonSeen)) {
      throw new Error(`${route}: a returning visitor saw the loading skeleton`);
    }
    console.log(`  OK ${route} — returning visitor, a year later: no rebuild, no skeleton`);
  }
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
