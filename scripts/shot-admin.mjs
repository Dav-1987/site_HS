/**
 * shot-admin.mjs — screenshots of the admin panel, without a password.
 *
 * The admin lives behind a session cookie and `npm run dev` proxies /api to the
 * production VPS, so a plain screenshot run only ever lands on the login screen.
 * This script answers the admin's API calls locally instead, from the repo's own
 * fixtures (src/data/*.default.json — the last `data:pull` from production), so
 * the real components render with real catalog data:
 *
 *   - every non-GET /api/* request is answered in-process, so a screenshot run
 *     can never write to the live catalog;
 *   - /uploads/* is re-pointed at https://makeup-muebles.com, so the photos are the
 *     real ones (the dev proxy reaches the VPS by IP, and nginx there routes by
 *     host, so uploads 404 through it).
 *
 * Usage:  node scripts/shot-admin.mjs [--desktop] [--url http://localhost:3000]
 * Output: ./screenshots/admin-<state>-<viewport>-<timestamp>.png
 *         ./screenshots/admin-metrics-<timestamp>.json
 */

import puppeteer from 'puppeteer';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { SITE } from '../src/data/site.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OUT_DIR = join(ROOT, 'screenshots');

const args = process.argv.slice(2);
const urlArg = args.indexOf('--url');
const BASE = urlArg > -1 ? args[urlArg + 1] : 'http://localhost:3000';
const VIEWPORT = args.includes('--desktop')
  ? { id: 'desktop', width: 1440, height: 900 }
  : { id: 'mobile', width: 390, height: 844 };

const UPLOADS_HOST = SITE;
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const readJson = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));

// The two panels that have no fixture in the repo get obviously fake rows —
// enough to lay out, nothing that could be mistaken for real customer data.
// One demo order per stage, so the screenshot shows the «Заявки» groups.
const demoOrder = (id, status, hoursAgo, extra = {}) => ({
  id,
  name: `Demo Cliente ${id}`,
  phone: `+3460000000${id}`,
  createdAt: new Date(Date.now() - hoursAgo * 36e5).toISOString(),
  productName: 'Espejo Hollywood blanco',
  productId: 'Espejo-Alto-F-05',
  price: 239,
  country: 'ES',
  postalCode: '28001',
  address: 'Calle Demo 1',
  comment: '',
  telegramSent: true,
  emailSent: false,
  status,
  note: '',
  attributionLabel: 'instagram / cpc',
  entry: '/tocadores',
  device: '📱 iPhone · Instagram (app)',
  ...extra,
});
const ORDERS = [
  demoOrder(1, 'new', 1, { comment: 'Demo-заявка для снимка вёрстки.' }),
  demoOrder(2, 'new', 3, { telegramSent: false }),
  demoOrder(3, 'called', 26, { note: 'Demo: перезвонить после 18:00' }),
  demoOrder(4, 'confirmed', 50, { note: 'Demo: доставка в пятницу' }),
  demoOrder(5, 'delivered', 200),
  demoOrder(6, null, 900),
];
// «Подробности визита» of demo order 1, which came in an hour ago.
const visitAt = (minutesBefore) => new Date(Date.now() - 36e5 - minutesBefore * 60e3).toISOString();
const DEMO_VISIT = {
  start: visitAt(6),
  orderAt: visitAt(0),
  entryUrl: `${SITE}/?utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=DEMOxEXAMPLExCLICKxIDx0123456789abcdefDEMOxEXAMPLExCLICKxIDx0123456789`,
  entryReferrer: 'https://l.instagram.com/',
  events: [
    { type: 'page', at: visitAt(6), path: '/', label: 'Главная' },
    { type: 'page', at: visitAt(5), path: '/espejos', label: 'Категория «Espejos»' },
    {
      type: 'page',
      at: visitAt(4),
      path: '/espejos/Espejo-Alto-F-05',
      label: 'Товар «Espejo Hollywood blanco 80 × 180 cm»',
    },
    { type: 'photos', at: visitAt(3), count: 4, total: 9 },
    { type: 'order', at: visitAt(0) },
  ],
  earlierVisits: [
    {
      start: new Date(Date.now() - 3 * 864e5).toISOString(),
      end: new Date(Date.now() - 3 * 864e5 + 120e3).toISOString(),
      pages: ['Главная', 'Категория «Tocadores»'],
      ordered: false,
    },
  ],
  earlierCount: 1,
  provider: { name: 'Demo ISP', domain: 'example.net' },
};
// «Статистика»: demo visits and presses, nothing from real visitors.
const minutesAgo = (m) => new Date(Date.now() - m * 60e3).toISOString();
const DEMO_STATS = (() => {
  const product = { productId: 'Espejo-Alto-F-05', productName: 'Espejo Hollywood 80 × 180 cm' };
  const clicks = [
    {
      id: 5,
      createdAt: minutesAgo(12),
      kind: 'confirm',
      ...product,
      country: 'ES',
      outcome: 'sent',
    },
    {
      id: 4,
      createdAt: minutesAgo(14),
      kind: 'confirm',
      ...product,
      country: 'ES',
      outcome: 'invalid',
    },
    { id: 3, createdAt: minutesAgo(15), kind: 'reserve', ...product, country: 'ES', outcome: null },
    {
      id: 2,
      createdAt: minutesAgo(80),
      kind: 'whatsapp',
      ...product,
      country: 'FR',
      outcome: null,
    },
    { id: 1, createdAt: minutesAgo(81), kind: 'reserve', ...product, country: 'FR', outcome: null },
  ];
  const visit = (id, m, path, label, channel, country, pages, nClicks, extra = {}) => ({
    id,
    createdAt: minutesAgo(m),
    lastAt: minutesAgo(m - 6),
    activeSeconds: 380,
    path,
    label,
    channel,
    country,
    pages,
    clicks: nClicks,
    visitNumber: 1,
    previousAt: null,
    markers: id === 1 ? [{ name: 'utm_source', value: 'ig' }] : [],
    ...extra,
  });
  const today = new Date().toISOString().slice(0, 10);
  return {
    from: today,
    to: today,
    clicks: clicks.map((c) => ({ ...c, visitId: c.country === 'FR' ? 2 : 1 })),
    visits: {
      total: 4,
      list: [
        visit(1, 20, '/', 'Главная', 'Meta Ads · Instagram — «demo-diciembre»', 'ES', 4, 3, {
          visitNumber: 3,
          previousAt: minutesAgo(3 * 24 * 60),
        }),
        visit(2, 85, '/espejos/Espejo-Alto-F-05', 'Товар «Espejo Hollywood»', 'Google', 'FR', 2, 2),
        visit(3, 140, '/tocadores', 'Категория «Tocadores»', 'Directo / desconocido', 'ES', 1, 0, {
          activeSeconds: 12,
        }),
        visit(4, 1500, '/', 'Главная', 'Instagram', null, 1, 0, {
          activeSeconds: null,
          lastAt: minutesAgo(1500),
          visitNumber: null,
        }),
      ],
    },
  };
})();
const DEMO_STATS_VISIT = {
  id: 1,
  channel: 'Meta Ads · Instagram — «demo-diciembre»',
  adDetail: 'demo-conjunto · demo-anuncio (paid)',
  markers: [
    { name: 'utm_source', value: 'ig' },
    { name: 'utm_medium', value: 'paid' },
    { name: 'utm_campaign', value: 'demo-diciembre' },
    { name: 'utm_content', value: 'demo-conjunto' },
    { name: 'utm_term', value: 'demo-anuncio' },
    { name: 'fbclid', value: 'есть' },
  ],
  referrer: 'https://l.instagram.com/',
  steps: [
    { type: 'page', at: minutesAgo(20), path: '/', label: 'Главная' },
    { type: 'page', at: minutesAgo(18), path: '/espejos', label: 'Категория «Espejos»' },
    {
      type: 'page',
      at: minutesAgo(16),
      path: '/espejos/Espejo-Alto-F-05',
      label: 'Товар «Espejo Hollywood»',
    },
    { type: 'click', at: minutesAgo(15), kind: 'reserve' },
    { type: 'click', at: minutesAgo(14), kind: 'confirm', outcome: 'invalid' },
    { type: 'click', at: minutesAgo(12), kind: 'confirm', outcome: 'sent' },
  ],
  others: [
    {
      id: 20,
      createdAt: minutesAgo(3 * 24 * 60),
      lastAt: minutesAgo(3 * 24 * 60 - 2),
      activeSeconds: 95,
      path: '/tocadores',
      label: 'Категория «Tocadores»',
      pages: 3,
      clicks: 0,
      visitNumber: 2,
    },
  ],
};
const VERSIONS = [
  { id: 'v2', createdAt: new Date().toISOString(), categoryCount: 5, productCount: 124 },
  {
    id: 'v1',
    createdAt: new Date(Date.now() - 864e5).toISOString(),
    categoryCount: 5,
    productCount: 123,
  },
];

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const categories = await readJson('src/data/catalog.default.json');
  const settings = await readJson('src/data/settings.default.json');
  // The committed fixture predates the home catalog picker. Seed a few picks
  // only in memory so the order controls can be checked in screenshots.
  if (
    categories.reduce(
      (count, category) =>
        count + (category.products?.filter((product) => product.onHomeCatalog).length ?? 0),
      0,
    ) < 3
  ) {
    categories[0]?.products?.slice(0, 4).forEach((product) => {
      product.onHomeCatalog = true;
    });
  }
  // The articles the repo seeds, shaped as /api/guides returns them.
  const guides = (await readJson('src/data/guides.seed.json')).map((g, i) => ({
    ...g,
    id: i + 1,
    revision: `demo-${i + 1}`,
    publishedAt: g.visibility === 'public' ? new Date(Date.now() - 864e5).toISOString() : null,
    updatedAt: new Date(Date.now() - 36e5).toISOString(),
  }));

  const json = (body) => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  const ROUTES = {
    '/api/admin/login': { authed: true },
    '/api/catalog': { categories },
    '/api/settings': { settings },
    '/api/orders': { orders: ORDERS },
    '/api/orders/1/visit': { visit: DEMO_VISIT },
    '/api/stats': DEMO_STATS,
    '/api/stats/visits/1': { visit: DEMO_STATS_VISIT },
    '/api/versions': { versions: VERSIONS },
    '/api/guides': { guides },
    '/api/admin/rebuild/status': { configured: true, run: null },
  };

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  const page = await browser.newPage();
  await page.setViewport({ ...VIEWPORT, deviceScaleFactor: 2 });
  await page.setRequestInterception(true);

  page.on('request', (req) => {
    const path = new URL(req.url(), BASE).pathname;
    // The dev proxy points at the VPS by IP, and nginx there routes by host —
    // so /uploads/* 404s locally. Send photo requests to the real host instead.
    if (path.startsWith('/uploads/')) return req.continue({ url: `${UPLOADS_HOST}${path}` });
    if (!path.startsWith('/api/')) return req.continue();
    if (req.method() !== 'GET') return req.respond(json({ ok: true }));
    const mock = ROUTES[path];
    return req.respond(mock ? json(mock) : json({}));
  });
  // The draft-restore confirm() would otherwise block the run.
  page.on('dialog', (d) => d.dismiss());
  await page.evaluateOnNewDocument(() => {
    try {
      localStorage.clear();
    } catch {
      /* ignore */
    }
  });

  const shots = [];
  const shot = async (state) => {
    const file = join(OUT_DIR, `admin-${state}-${VIEWPORT.id}-${stamp}.png`);
    await page.screenshot({ path: file }); // viewport only = what the phone actually shows
    shots.push(file);
    console.log(`OK  ${state.padEnd(18)} -> ${file}`);
  };

  // innerText reflects text-transform, so the uppercase admin labels only match
  // case-insensitively.
  const clickByText = (text) =>
    page.evaluate((t) => {
      const needle = t.toLowerCase();
      const el = [...document.querySelectorAll('button')].find((b) =>
        b.innerText.toLowerCase().includes(needle),
      );
      if (!el) throw new Error(`button not found: ${t}`);
      el.scrollIntoView({ block: 'center' });
      el.click();
    }, text);

  // Section links: the sidebar on desktop, the strip under the toolbar on a phone.
  const openSection = (text) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll('nav a')].find((a) => a.innerText.includes(t));
      if (!el) throw new Error(`section link not found: ${t}`);
      el.click();
    }, text);

  // Controls that only exist at one width (the "⋯" menus) — returns false
  // instead of throwing when this viewport doesn't have them.
  const clickByLabel = (label) =>
    page.evaluate((l) => {
      const el = document.querySelector(`button[aria-label="${l}"]`);
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      el.click();
      return true;
    }, label);

  // A row's "⋯" is labelled with its product ("Действия с товаром F-05").
  const clickByLabelPrefix = (prefix) =>
    page.evaluate((p) => {
      const el = document.querySelector(`button[aria-label^="${p}"]`);
      if (!el) throw new Error(`button not found: ${p}…`);
      el.scrollIntoView({ block: 'center' });
      el.click();
    }, prefix);

  const clickTab = (name) =>
    page.evaluate((n) => {
      const el = [...document.querySelectorAll('[role="tab"]')].find((t) =>
        t.innerText.startsWith(n),
      );
      if (!el) throw new Error(`tab not found: ${n}`);
      el.click();
    }, name);

  const settle = (ms = 600) => new Promise((r) => setTimeout(r, ms));

  // What the phone can't show: how far content runs past the right edge, how
  // small the type in a control is (Safari zooms below 16px), and how many
  // controls are under the 44px tap-target minimum.
  const measure = (label) =>
    page.evaluate((lbl) => {
      const vw = document.documentElement.clientWidth;
      const over = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > vw + 1) {
          over.push({
            tag: el.tagName.toLowerCase(),
            cls: String(el.className || '').slice(0, 70),
            right: Math.round(r.right),
            width: Math.round(r.width),
            text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 45),
          });
        }
      }
      const small = [...document.querySelectorAll('button, select, input')]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            h: Math.round(r.height),
            w: Math.round(r.width),
            text: (el.innerText || el.getAttribute('aria-label') || el.type || '')
              .trim()
              .slice(0, 24),
          };
        })
        .filter((t) => t.h > 0 && (t.h < 44 || t.w < 44));
      const control = document.querySelector('input[type="text"], input:not([type]), select');
      return {
        state: lbl,
        viewportWidth: vw,
        documentScrollWidth: document.documentElement.scrollWidth,
        overflowPx: document.documentElement.scrollWidth - vw,
        overflowingElements: over.length,
        worstOffenders: over.sort((a, b) => b.right - a.right).slice(0, 12),
        controlFontSizePx: control ? parseFloat(getComputedStyle(control).fontSize) : null,
        subMinimumTapTargets: small.length,
        tapTargetSample: small.slice(0, 12),
      };
    }, label);

  const report = [];

  await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2', timeout: 30000 });
  await settle(900);

  await shot('01-top');
  report.push(await measure('01-top'));

  await page.evaluate(() => window.scrollTo(0, 520));
  await settle(300);
  await shot('02-list');
  report.push(await measure('02-list'));

  await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('input[aria-label^="Выбрать "]')].filter(
      (box) => box.getAttribute('aria-label') !== 'Выбрать все товары в списке',
    );
    boxes.slice(0, 2).forEach((box) => box.click());
    [...document.querySelectorAll('select')]
      .find((select) => select.options[0]?.textContent.includes('Каталог главной'))
      ?.scrollIntoView({ block: 'center' });
  });
  await settle(300);
  await shot('02b-bulk-catalog');
  report.push(await measure('02b-bulk-catalog'));
  await clickByText('Снять выбор');

  // A row's actions live behind its "⋯".
  await clickByLabelPrefix('Действия с товаром');
  await settle(400);
  await shot('03-row-menu');
  await page.keyboard.press('Escape');
  await settle(300);

  // The first product opens in the side panel (full screen on a phone).
  await page.evaluate(() => document.querySelector('main li a[href*="product="]').click());
  await settle(800);
  await shot('04-product-open');
  report.push(await measure('04-product-open'));

  // Beside the list only (a phone's sheet already fills the screen): the same
  // product on the whole page, then back.
  const clickLink = (text) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll('a')].find((a) => a.innerText.includes(t));
      el?.click();
      return Boolean(el);
    }, text);
  if (await clickLink('Открыть на всю страницу')) {
    await settle(700);
    await shot('04b-product-full-page');
    report.push(await measure('04b-product-full-page'));
    await clickLink('Вернуться к списку товаров');
    await settle(600);
  }

  await clickTab('Фото и видео');
  await settle(600);
  await shot('05-photos');

  // Tapping a tile is the phone's replacement for hover + drag.
  if (await clickByLabel('Действия: фото 2')) {
    await settle(400);
    await shot('06-photo-menu');
    await page.keyboard.press('Escape');
    await settle(300);
  }

  // The gift's badge picture: its own photo, with «Убрать» beside the upload.
  await page.goto(`${BASE}/admin/catalog?product=Tocador-L-22`, {
    waitUntil: 'networkidle2',
    timeout: 30000,
  });
  await settle(900);
  await clickTab('Акции и подарок');
  await settle(500);
  await page.evaluate(() =>
    [...document.querySelectorAll('label')]
      .find((l) => l.innerText.trim() === 'Картинка для плашки на фото')
      ?.scrollIntoView({ block: 'center' }),
  );
  await settle(500);
  await shot('05b-gift-badge');
  report.push(await measure('05b-gift-badge'));

  await clickByLabel('Закрыть товар');
  await settle(500);
  await page.type('input[type="search"]', 'blanco');
  await settle(600);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('07-search');
  report.push(await measure('07-search'));

  await clickByText('Сбросить поиск');
  await settle(400);
  await clickByText('Настройки категории');
  await settle(700);
  await shot('08-category-settings');
  await clickByLabel('Закрыть настройки категории');
  await settle(400);

  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(300);
  // At phone width the rebuild and the way out are behind "⋯"; on desktop
  // they're in the toolbar and the sidebar.
  if (await clickByLabel('Меню админки')) {
    await settle(300);
    await shot('09-toolbar-menu');
    await page.keyboard.press('Escape');
    await settle(300);
  }

  await openSection('Заявки');
  await settle(700);
  await shot('10-orders');
  report.push(await measure('10-orders'));

  await clickByText('Подробности визита');
  await settle(500);
  await shot('10b-order-visit');
  report.push(await measure('10b-order-visit'));

  await openSection('Стат');
  await settle(700);
  await shot('10c-stats');
  report.push(await measure('10c-stats'));

  await page.evaluate(() =>
    [...document.querySelectorAll('li > button[aria-expanded]')][0]?.click(),
  );
  await settle(500);
  await shot('10d-stats-visit');
  report.push(await measure('10d-stats-visit'));

  await clickByText('utm_source: ig');
  await settle(400);
  await shot('10d2-stats-marker');
  report.push(await measure('10d2-stats-marker'));
  await clickByText('Сбросить фильтры');
  await settle(300);

  await clickByText('Нажатия');
  await settle(400);
  await shot('10e-stats-clicks');
  report.push(await measure('10e-stats-clicks'));

  await openSection('Главная');
  await settle(700);
  await shot('11-home');
  report.push(await measure('11-home'));

  // «Только картинка»: ticked in the draft only, so the sizes it asks for show.
  await clickByText('Главный экран');
  await page.evaluate(() => {
    const box = [...document.querySelectorAll('label')]
      .find((label) => label.textContent.includes('Только картинка'))
      ?.querySelector('input[type="checkbox"]');
    if (!box) throw new Error('checkbox not found: Только картинка');
    box.click();
    box.scrollIntoView({ block: 'center' });
  });
  await settle(400);
  await shot('11b-hero-image-only');
  report.push(await measure('11b-hero-image-only'));
  await page.evaluate(() =>
    [...document.querySelectorAll('label')]
      .find((label) => label.textContent.includes('Только картинка'))
      ?.querySelector('input[type="checkbox"]')
      ?.click(),
  );
  await clickByText('Главный экран');

  await clickByText('Навигация на главной');
  await page.evaluate(() =>
    [...document.querySelectorAll('section')]
      .find((section) => section.querySelector('h2')?.textContent.includes('Навигация на главной'))
      ?.scrollIntoView({ block: 'center' }),
  );
  await settle(400);
  await shot('11-nav-settings');
  report.push(await measure('11-nav-settings'));
  await clickByText('Навигация на главной');

  await clickByText('Таймер в первом экране');
  await page.evaluate(() =>
    [...document.querySelectorAll('section')]
      .find((section) =>
        section.querySelector('h2')?.textContent.includes('Таймер в первом экране'),
      )
      ?.scrollIntoView({ block: 'start' }),
  );
  await settle(400);
  await shot('11a-countdown');
  report.push(await measure('11a-countdown'));
  await clickByText('Таймер в первом экране');

  await clickByText('Музыка на сайте');
  await page.evaluate(() =>
    [...document.querySelectorAll('section')]
      .find((section) => section.querySelector('h2')?.textContent.includes('Музыка на сайте'))
      ?.scrollIntoView({ block: 'start' }),
  );
  await settle(400);
  await shot('11a-music');
  report.push(await measure('11a-music'));
  await clickByText('Музыка на сайте');

  await clickByText('Каталог на главной');
  await page.evaluate(() =>
    document
      .querySelector('ol[aria-label="Порядок товаров каталога на главной"]')
      ?.scrollIntoView({ block: 'center' }),
  );
  await settle(400);
  await shot('11a-home-catalog-order');
  report.push(await measure('11a-home-catalog-order'));
  if (VIEWPORT.id === 'desktop') {
    // A long list leaves the first row above the viewport after the screenshot
    // scroll; bring it back (instantly — the page scrolls smoothly) so the
    // pointer can reach its grip.
    await page.evaluate(() =>
      document
        .querySelector('ol[aria-label="Порядок товаров каталога на главной"] > li')
        ?.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
    await settle(300);
    const drag = await page.evaluate(() => {
      const rows = [
        ...document.querySelectorAll('ol[aria-label="Порядок товаров каталога на главной"] > li'),
      ];
      const grip = rows[0]?.querySelector('[draggable="true"]')?.getBoundingClientRect();
      const target = rows[2]?.getBoundingClientRect();
      return {
        first: rows[0]?.querySelector('p[title]')?.getAttribute('title'),
        from: { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 },
        to: { x: target.x + target.width / 2, y: target.y + target.height / 2 },
      };
    });
    await page.mouse.move(drag.from.x, drag.from.y);
    await page.mouse.down();
    await page.mouse.move(drag.from.x, drag.from.y + 12, { steps: 4 });
    await page.mouse.move(drag.to.x, drag.to.y, { steps: 12 });
    // Chrome throttles dragover; without a beat over the target the release
    // can land before the drop target is acknowledged, and no drop fires.
    await settle(150);
    await page.mouse.move(drag.to.x, drag.to.y + 2);
    await settle(150);
    await page.mouse.up();
    await settle(300);
    const moved = await page.evaluate(
      (first) =>
        [
          ...document.querySelectorAll('ol[aria-label="Порядок товаров каталога на главной"] > li'),
        ][2]
          ?.querySelector('p[title]')
          ?.getAttribute('title') === first,
      drag.first,
    );
    if (!moved) throw new Error('Home catalog drag did not change the product order');
    console.log('OK  home catalog drag  -> moved first product to position 3');
  }
  await clickByText('Каталог на главной');

  await clickByText('Блоки главной');
  await page.evaluate(() => {
    const fieldset = [...document.querySelectorAll('fieldset')].find((node) =>
      node.querySelector('legend')?.textContent.includes('Каталог товаров'),
    );
    fieldset?.scrollIntoView({ block: 'center' });
  });
  await settle(400);
  await shot('11b-home-blocks');
  report.push(await measure('11b-home-blocks'));

  await openSection('Статьи');
  await settle(700);
  await shot('12-guides');
  report.push(await measure('12-guides'));

  await page.evaluate(() =>
    document
      .querySelector('ol[aria-label="Статьи"] li button[type="button"]:not([aria-label])')
      .click(),
  );
  await settle(800);
  await shot('13-guide-top');
  report.push(await measure('13-guide-top'));

  await page.evaluate(() =>
    document.querySelector('section[aria-label="Тексты на двух языках"]').scrollIntoView(),
  );
  await settle(500);
  await shot('14-guide-text');
  report.push(await measure('14-guide-text'));

  await page.evaluate(() =>
    document.querySelector('[aria-label="Разметка текста"]').scrollIntoView(),
  );
  await settle(500);
  await shot('15-guide-markdown');

  await page.evaluate(() =>
    document.querySelector('section[aria-label="Модели в статье"]').scrollIntoView(),
  );
  await settle(500);
  await shot('16-guide-models');
  report.push(await measure('16-guide-models'));

  // The WhatsApp message: what goes into it, then with the gifts switched off.
  await openSection('Настройки');
  await settle(600);
  await clickByText('Сообщение в WhatsApp');
  await page.evaluate(() =>
    [...document.querySelectorAll('p')]
      .find((p) => p.textContent === 'Что добавлять в сообщение')
      ?.scrollIntoView({ block: 'center' }),
  );
  await settle(400);
  await shot('17-whatsapp-message');
  report.push(await measure('17-whatsapp-message'));
  await page.evaluate(() =>
    [...document.querySelectorAll('label')].find((l) => l.innerText.trim() === 'Подарки')?.click(),
  );
  await page.evaluate(() =>
    [...document.querySelectorAll('p')]
      .find((p) => p.textContent === 'Что добавлять в сообщение')
      ?.scrollIntoView({ block: 'center' }),
  );
  await settle(400);
  await shot('17a-whatsapp-no-gifts');
  report.push(await measure('17a-whatsapp-no-gifts'));
  await page.evaluate(() =>
    [...document.querySelectorAll('label')]
      .find((l) => l.innerText.trim() === 'Заготовленное сообщение')
      ?.click(),
  );
  await page.evaluate(() =>
    [...document.querySelectorAll('label')]
      .find((l) => l.innerText.trim() === 'Заготовленное сообщение')
      ?.scrollIntoView({ block: 'center' }),
  );
  await settle(400);
  await shot('17b-whatsapp-no-prefill');
  report.push(await measure('17b-whatsapp-no-prefill'));

  const reportFile = join(OUT_DIR, `admin-metrics-${stamp}.json`);
  await writeFile(reportFile, JSON.stringify(report, null, 2), 'utf8');
  await browser.close();

  console.log(`\nmetrics -> ${reportFile}`);
  for (const r of report) {
    console.log(
      `   ${r.state.padEnd(18)} overflow ${String(r.overflowPx).padStart(4)}px ` +
        `(${r.overflowingElements} el)  control font ${r.controlFontSizePx}px  ` +
        `tap targets < 44px: ${r.subMinimumTapTargets}`,
    );
  }
  console.log(`\n${shots.length} screenshot(s) of ${BASE}/admin @ ${VIEWPORT.width}px`);
}

main().catch((err) => {
  console.error('shot-admin failed:', err.message);
  console.error('   Is the dev server running? (npm run dev -> http://localhost:3000)');
  process.exit(1);
});
