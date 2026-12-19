import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsProvider } from '../settings/SettingsContext.jsx';
import { defaultSettings } from '../data/settings.js';
import { translations } from '../i18n/translations.js';
import { LanguageProvider } from '../i18n/LanguageContext.jsx';
import { CatalogProvider } from '../catalog/CatalogContext.jsx';
import Home from '../pages/Home.jsx';
import Catalog from '../pages/Catalog.jsx';
import Contact from '../pages/Contact.jsx';
import NotFound from '../pages/NotFound.jsx';

// Render a page inside the same provider stack as main.jsx. With no backend,
// the contexts stay on the bundled default catalog (see test/setup.js).
function renderPage(ui, route = '/', { settings, catalog } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <SettingsProvider initialSettings={settings}>
        <LanguageProvider>
          <CatalogProvider initialCatalog={catalog}>{ui}</CatalogProvider>
        </LanguageProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
}

// Minimal category shaped the way the providers expect it.
const makeCategory = (slug, name, visibility) => ({
  slug,
  name: { es: name, en: name },
  tagline: { es: '', en: '' },
  description: { es: '', en: '' },
  image: '',
  visibility,
  products: [
    {
      id: `${slug}-1`,
      name,
      price: 100,
      image: '/uploads/a.jpg',
      images: ['/uploads/a.jpg'],
      media: [{ type: 'image', src: '/uploads/a.jpg' }],
      material: { es: '', en: '' },
      size: '',
    },
  ],
});

describe('page smoke render', () => {
  it('Home renders the hero subtitle', () => {
    renderPage(<Home />);
    expect(screen.getByText(/Espejos, tocadores y estanterías de diseño propio/i)).toBeTruthy();
  });

  it('Catalog renders its title', () => {
    renderPage(<Catalog />);
    expect(screen.getByText(/Todas las colecciones/i)).toBeTruthy();
  });

  it('Contact renders the page heading and subtitle', () => {
    renderPage(<Contact />);
    expect(screen.getByText(/Contacto/i)).toBeTruthy();
    expect(screen.getByText(/Escríbenos y te responderemos/i)).toBeTruthy();
  });

  it('NotFound renders the 404 code', () => {
    renderPage(<NotFound />);
    expect(screen.getByText('404')).toBeTruthy();
  });
});

// «Только картинка» in /admin: the owner's banner is the whole first screen,
// on phones, on wider screens or on both.
describe('home hero — image only', () => {
  const BLANK_PREFIX = 'data:image/gif';
  const hero = {
    image: '/uploads/banner.jpg',
    imageMobile: '/uploads/banner-m.jpg',
    video: '',
    imageOnlyMobile: true,
    imageOnlyDesktop: true,
  };
  const bannerLink = () => screen.getByRole('link', { name: translations.es['hero.cta'] });
  const sourceFor = (root, media) => root.querySelector(`source[media="${media}"]`);

  it('shows only the banner, linked to the catalog, instead of every hero', () => {
    const { container } = renderPage(<Home />, '/', { settings: { hero } });
    const link = bannerLink();
    expect(link.getAttribute('href')).toBe('/catalogo');
    const img = link.querySelector('img');
    expect(img.getAttribute('src')).toContain('/uploads/banner');
    expect(link.querySelector('source').getAttribute('srcset')).toContain('/uploads/banner-m');
    // No headline, subtitle or button over it, and no season hero beside it.
    expect(screen.queryByText(/Espejos, tocadores y estanterías de diseño propio/i)).toBeNull();
    expect(container.querySelector('.regular-hero')).toBeNull();
    expect(container.querySelector('.bf-hero')).toBeNull();
    expect(container.querySelector('.xmas-hero')).toBeNull();
    // The page keeps its one heading.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('stops the banner at the window height, header and strip taken off', () => {
    renderPage(<Home />, '/', { settings: { hero } });
    const { className } = bannerLink();
    // Shrunk whole and centred, never cropped: the banner's text sits near its edges.
    expect(className).toContain('mx-auto');
    expect(className).not.toMatch(/\bw-full\b/);
    expect(bannerLink().querySelector('img').className).toContain('object-contain');
    // The ratios of a usual window under the header: 2:3 phone, 12:5 wider.
    expect(className).toContain('aspect-[2/3]');
    expect(className).toContain('md:aspect-[12/5]');
    expect(className).toContain('max-h-[calc(100svh_-_3.5rem_-_var(--promo-h,0px))]');
    expect(className).toContain('lg:max-h-[calc(100svh_-_5rem_-_var(--promo-h,0px))]');
  });

  it('on phones only: the banner below 768 px, the usual heroes from 768 px', () => {
    const { container } = renderPage(<Home />, '/', {
      settings: { hero: { ...hero, imageOnlyDesktop: false } },
    });
    const banner = container.querySelector('.image-hero');
    expect(banner.className).toContain('md:hidden');
    // A wide screen gets a blank picture for the banner, the phone the real one.
    expect(sourceFor(banner, '(min-width: 768px)').getAttribute('srcset')).toMatch(
      new RegExp(`^${BLANK_PREFIX}`),
    );
    expect(sourceFor(banner, '(max-width: 767px)').getAttribute('srcset')).toContain(
      '/uploads/banner-m',
    );
    const heroes = container.querySelector('.regular-hero').parentElement;
    expect(heroes.className).toBe('hidden md:block');
    expect(heroes.querySelector('.xmas-hero')).toBeTruthy();
    // …and the phone gets a blank picture for the hidden usual hero.
    expect(
      sourceFor(container.querySelector('.regular-hero'), '(max-width: 767px)').getAttribute(
        'srcset',
      ),
    ).toMatch(new RegExp(`^${BLANK_PREFIX}`));
    // The usual heroes keep their headings; the banner adds none of its own.
    expect(container.querySelectorAll('.regular-hero h1')).toHaveLength(1);
    expect(banner.querySelector('h1')).toBeNull();
  });

  it('on wider screens only: the banner from 768 px, the usual heroes below', () => {
    const { container } = renderPage(<Home />, '/', {
      settings: { hero: { ...hero, imageOnlyMobile: false } },
    });
    const banner = container.querySelector('.image-hero');
    expect(banner.className).toContain('hidden md:block');
    expect(sourceFor(banner, '(max-width: 767px)').getAttribute('srcset')).toMatch(
      new RegExp(`^${BLANK_PREFIX}`),
    );
    expect(banner.querySelector('img').getAttribute('src')).toContain('/uploads/banner');
    expect(container.querySelector('.regular-hero').parentElement.className).toBe('md:hidden');
    expect(banner.querySelector('h1')).toBeNull();
  });

  it('keeps the usual heroes, with no wrapper, while both switches are off', () => {
    const { container } = renderPage(<Home />, '/', {
      settings: { hero: { ...hero, imageOnlyMobile: false, imageOnlyDesktop: false } },
    });
    expect(container.querySelector('.image-hero')).toBeNull();
    const regular = container.querySelector('.regular-hero');
    expect(regular.parentElement.className).not.toMatch(/md:/);
    // Both screen sizes load the usual pictures.
    expect(sourceFor(regular, '(max-width: 767px)').getAttribute('srcset')).not.toMatch(
      new RegExp(`^${BLANK_PREFIX}`),
    );
  });
});

// Home sections that /admin can switch off wholesale (settings.blocks).
describe('home page blocks', () => {
  // Текст промо владелец правит в /admin, и правка приезжает в бандл через
  // `npm run data:pull` при сборке. Поэтому сверяемся не с прописанной руками
  // формулировкой (она ломает тест в день смены акции), а с тем, что реально
  // увидит страница при переданных ей настройках: переопределение из настроек,
  // иначе строка из переводов.
  const promoFor = (settings) =>
    settings?.texts?.es?.['hero.promo'] ??
    defaultSettings.texts?.es?.['hero.promo'] ??
    translations.es['hero.promo'];
  const promo = promoFor(null);
  // Тесты ниже передают свои настройки — без переопределений текста, поэтому
  // на странице оказывается строка из переводов.
  const promoPlain = translations.es['hero.promo'];
  const collections = /Explora por categoría/i;
  // The grid needs something to list — with no backend the providers start
  // empty, and an empty collections section doesn't render at all.
  const catalog = [makeCategory('c1', 'Colección uno')];

  // Which blocks are on is the owner's choice in /admin and arrives with the
  // pulled snapshot, so the saved state is compared, not assumed.
  it('shows what the saved admin settings switch on', () => {
    renderPage(<Home />, '/', { catalog });
    expect(Boolean(screen.queryByText(promo))).toBe(defaultSettings.blocks.heroPromo);
    expect(Boolean(screen.queryByText(collections))).toBe(defaultSettings.blocks.collections);
  });

  it('renders the promo line and the collections grid when both are on', () => {
    renderPage(<Home />, '/', {
      catalog,
      settings: { blocks: { heroPromo: true, collections: true } },
    });
    expect(screen.getByText(promoPlain)).toBeTruthy();
    expect(screen.getByText(collections)).toBeTruthy();
  });

  it('drops the promo line when its switch is off', () => {
    renderPage(<Home />, '/', { catalog, settings: { blocks: { heroPromo: false } } });
    expect(screen.queryByText(promoPlain)).toBeNull();
    expect(screen.getByText(collections)).toBeTruthy();
  });

  it('drops the collections grid when its switch is off', () => {
    renderPage(<Home />, '/', { catalog, settings: { blocks: { collections: false } } });
    expect(screen.queryByText(collections)).toBeNull();
    expect(screen.getByText(promoPlain)).toBeTruthy();
  });

  // Featured has one switch per layout; the section is hidden on the other one
  // with CSS (md breakpoint), and not rendered at all when both are off.
  describe('featured carousel', () => {
    const featuredSection = () =>
      screen.queryByRole('heading', { name: /Piezas destacadas/i })?.closest('section') ?? null;
    const withBlocks = (blocks) => renderPage(<Home />, '/', { catalog, settings: { blocks } });

    it('is phone-only by default', () => {
      withBlocks({});
      expect(featuredSection().className).toMatch(/(^|\s)md:hidden(\s|$)/);
    });

    it('shows on both layouts when both switches are on', () => {
      withBlocks({ featured: true, featuredDesktop: true });
      const cls = featuredSection().className;
      expect(cls).not.toMatch(/(^|\s)(md:)?hidden(\s|$)/);
    });

    it('is desktop-only when only the PC switch is on', () => {
      withBlocks({ featured: false, featuredDesktop: true });
      const cls = featuredSection().className;
      expect(cls).toMatch(/(^|\s)hidden(\s|$)/);
      expect(cls).toMatch(/(^|\s)md:block(\s|$)/);
    });

    it('is not rendered when both switches are off', () => {
      withBlocks({ featured: false, featuredDesktop: false });
      expect(featuredSection()).toBeNull();
    });
  });

  it('drops the collections grid when every section is hidden', () => {
    renderPage(<Home />, '/', { catalog: [makeCategory('c1', 'Oculta', 'unlisted')] });
    expect(screen.queryByText(collections)).toBeNull();
  });

  it('shows selected products from a switched-off category in the home catalog', () => {
    const hidden = makeCategory('hidden', 'Espejo reservado', 'off');
    hidden.products[0].onHomeCatalog = true;
    renderPage(<Home />, '/', {
      catalog: [hidden],
      settings: {
        blocks: { homeCatalog: true },
        texts: { es: { 'section.homeCatalog.title': 'Nuestra selección' } },
      },
    });
    expect(screen.getByRole('heading', { name: 'Nuestra selección' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Espejo reservado/ })[0].getAttribute('href')).toBe(
      '/hidden/hidden-1',
    );
    expect(screen.getByText('Aprovechar').closest('a').getAttribute('href')).toBe('/#home-catalog');
  });

  it('uses the chosen home order without changing category order', () => {
    const first = makeCategory('one', 'Primero');
    const second = makeCategory('two', 'Segundo', 'off');
    first.products[0].onHomeCatalog = true;
    second.products[0].onHomeCatalog = true;
    renderPage(<Home />, '/', {
      catalog: [first, second],
      settings: { homeCatalogOrder: ['two-1', 'one-1'] },
    });
    const section = screen.getByRole('heading', { name: 'Catálogo' }).closest('section');
    const links = within(section)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect([...new Set(links)]).toEqual(['/two/two-1', '/one/one-1']);
  });

  it('shows the home catalog on both layouts by default', () => {
    const category = makeCategory('c1', 'Espejo reservado');
    category.products[0].onHomeCatalog = true;
    renderPage(<Home />, '/', { catalog: [category], settings: { blocks: {} } });
    const section = screen.getByRole('heading', { name: 'Catálogo' }).closest('section');
    expect(section.className).not.toMatch(/(^|\s)(md:)?hidden(\s|$)/);
    expect(document.querySelector('.bf-cta').getAttribute('href')).toBe('/#home-catalog');
  });

  it.each([
    [{ homeCatalog: true, homeCatalogDesktop: false }, 'md:hidden', '/#home-catalog', '/catalogo'],
    [
      { homeCatalog: false, homeCatalogDesktop: true },
      'hidden md:block',
      '/catalogo',
      '/#home-catalog',
    ],
  ])(
    'shows the home catalog only on the selected layout',
    (blocks, visibility, mobileHref, desktopHref) => {
      const category = makeCategory('c1', 'Espejo reservado');
      category.products[0].onHomeCatalog = true;
      renderPage(<Home />, '/', { catalog: [category], settings: { blocks } });
      const section = screen.getByRole('heading', { name: 'Catálogo' }).closest('section');
      expect(section.className).toContain(visibility);
      const links = [...document.querySelectorAll('.bf-cta')];
      expect(links).toHaveLength(2);
      expect(links[0].getAttribute('href')).toBe(mobileHref);
      expect(links[0].className).toContain('md:hidden');
      expect(links[1].getAttribute('href')).toBe(desktopHref);
      expect(links[1].className).toContain('hidden md:inline-flex');
    },
  );

  it('hides the home catalog when both switches are off', () => {
    const category = makeCategory('c1', 'Espejo reservado');
    category.products[0].onHomeCatalog = true;
    renderPage(<Home />, '/', {
      catalog: [category],
      settings: { blocks: { homeCatalog: false, homeCatalogDesktop: false } },
    });
    expect(screen.queryByRole('heading', { name: 'Catálogo' })).toBeNull();
    expect(document.querySelector('.bf-cta').getAttribute('href')).toBe('/catalogo');
  });
});

// Category visibility, end to end through the providers (see src/data/catalog.js).
describe('catalog listing respects visibility', () => {
  it('lists only the public sections', () => {
    renderPage(<Catalog />, '/catalogo', {
      catalog: [
        makeCategory('c1', 'Visible uno'),
        makeCategory('c2', 'Oculto de listas', 'unlisted'),
        makeCategory('c3', 'Fuera del sitio', 'off'),
      ],
    });
    expect(screen.getByText('Visible uno')).toBeTruthy();
    expect(screen.queryByText('Oculto de listas')).toBeNull();
    expect(screen.queryByText('Fuera del sitio')).toBeNull();
  });
});
