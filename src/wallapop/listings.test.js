import { describe, expect, it } from 'vitest';
import defaultCatalog from '../data/catalog.default.json';
import { INCLUDED_CATEGORY_SLUGS, WALLAPOP_CATEGORY_MAP } from './categories.js';
import { expectedPanelTotal } from '../test/wallapopCounts.js';
import {
  buildPanelState,
  listingSlug,
  buildWallapopDescription,
  buildWallapopTitle,
  collectProductPhotos,
  listingPriceBlock,
  mirrorWallapopSize,
  panelRecords,
  shelfWallapopSize,
  strikethroughText,
  vanityMirrorWallapopSize,
  vanityShelvesWallapopSize,
  vanityWallapopSize,
} from './listings.js';

// The approved descriptions below take their wording and sizes from the
// catalog, but a price of their own: whether a product is on sale is the
// owner's call in /admin, and a discount taken off one of the three products
// they borrow used to fail the build on wording that had not changed.
const withFixedPrice = (product) => ({ ...product, price: 239, oldPrice: 289 });
const FIXED_PRICE_BLOCK = `Precio👇\n☑️ antes: ${strikethroughText('289€')}\n✅ ahora: 239€ 🔥🔥🔥`;

const EXPECTED_PROMOTION_FOOTER = [
  'Ideal para:',
  '✨ Salones de belleza',
  '✨ Maquillistas',
  '✨ Estudios de estética',
  '✨ Espacios beauty modernos',
  '',
  '🪞 Dale a tu espacio un look más profesional y elegante.',
  '',
  '📩 Escríbenos ahora y reserva el tuyo antes de que termine la promoción',
].join('\n');

const EXPECTED_COMPACT_PROMOTION_FOOTER = [
  'Ideal para:',
  '✨ Salones de belleza',
  '✨ Maquillistas',
  '✨ Estudios de estética',
  '✨ Espacios beauty modernos',
  '',
  '🪞 Dale a tu espacio un look más profesional y elegante.',
  '📩 Entrega disponible. Escríbenos ahora y reserva el tuyo antes de que termine la promoción',
].join('\n');

describe('the slugs this module is pinned to', () => {
  // Categories carry no id, so their slug is their identity — and the admin can
  // rename one at any time. When that happened to `espejos-de-cuerpo-entero`
  // the category simply stopped matching and every mirror vanished from the
  // panel without a word. These two assertions turn the next rename into a
  // failing test instead of fifteen quietly missing listings.
  const catalogSlugs = new Set(defaultCatalog.map((category) => category.slug));

  it.each(INCLUDED_CATEGORY_SLUGS)('still finds the "%s" category in the catalog', (slug) => {
    expect(catalogSlugs).toContain(slug);
  });

  it('maps every included category to a Wallapop category', () => {
    expect(Object.keys(WALLAPOP_CATEGORY_MAP).sort()).toEqual([...INCLUDED_CATEGORY_SLUGS].sort());
  });
});

describe('Wallapop listing preparation', () => {
  // What the assertions below mean is "every in-stock product of the approved
  // categories, and nothing from the others". The total is counted from the
  // catalog rather than written down — see src/test/wallapopCounts.js for why
  // a literal here goes stale.

  it('imports only the four approved site categories', () => {
    const state = buildPanelState(defaultCatalog, null, '2026-08-06T12:00:00.000Z');
    const records = panelRecords(state);

    expect(expectedPanelTotal).toBeGreaterThan(0);
    expect(records).toHaveLength(expectedPanelTotal);
    expect(new Set(records.map((record) => record.siteCategorySlug))).toEqual(
      new Set(Object.keys(WALLAPOP_CATEGORY_MAP)),
    );
    expect(records.some((record) => record.siteCategorySlug === 'otros-modelos')).toBe(false);
  });

  it('leaves out products that are out of stock', () => {
    const soldOutFirst = defaultCatalog.map((category) => ({
      ...category,
      products: category.products.map((product, i) =>
        i === 0 ? { ...product, inStock: false } : product,
      ),
    }));
    const records = panelRecords(buildPanelState(soldOutFirst, null, '2026-08-06T12:00:00.000Z'));
    const dropped = defaultCatalog
      .filter((c) => Object.keys(WALLAPOP_CATEGORY_MAP).includes(c.slug))
      .map((c) => c.products[0].id);

    expect(dropped.length).toBeGreaterThan(0);
    expect(records).toHaveLength(expectedPanelTotal - dropped.length);
    for (const id of dropped) {
      expect(records.some((record) => record.productId === id)).toBe(false);
    }
  });

  it('creates Spanish titles without references and keeps the product link fields', () => {
    const state = buildPanelState(defaultCatalog, null, '2026-08-06T12:00:00.000Z');
    const records = panelRecords(state);

    // What a record is listed as, by its Wallapop type: a piece can be listed
    // as another kind than its section (see listingSlug).
    const listedAs = (record) =>
      Object.keys(WALLAPOP_CATEGORY_MAP).find(
        (slug) => WALLAPOP_CATEGORY_MAP[slug].type === record.wallapopType,
      );

    for (const record of records) {
      expect(record.titleEs).not.toContain(record.reference);
      expect(record.titleEs).toContain(record.size);
      expect(record.productId).toBeTruthy();
      expect(record.reference).toBeTruthy();
      const kind = listedAs(record);
      if (kind === 'espejos') {
        expect(record.descriptionEs).toContain('• Tipo: espejo de pie / de cuerpo entero');
        expect(record.descriptionEs).not.toContain('• Estado: nuevo');
      } else if (kind === 'estanterias') {
        expect(record.descriptionEs).toContain('• Tipo: estantería de pie');
        expect(record.descriptionEs).not.toContain('• Estado: nuevo');
      } else if (kind === 'tocadores' || kind === 'tocadores-loft') {
        expect(record.descriptionEs).toContain('• Tipo: tocador de maquillaje con espejo');
        expect(record.descriptionEs).not.toContain('• Estado: nuevo');
      } else {
        expect(record.descriptionEs).toContain(`Referencia: ${record.reference}.`);
      }
      expect(record.wallapopCategory).toBe('Hogar y jardín');
      expect(record.photos.length).toBeGreaterThan(0);
    }
  });

  // The three "approved description" tests below pin the wording and the order
  // of the blocks — the emoji, the strikethrough, where the size line sits.
  // The numbers inside the price block come from the product itself: they are
  // catalog data the owner changes from the admin panel, and spelling them out
  // here turned every price edit into a red build (it did, on 2026-09-04).
  it('creates the approved mirror description with width before height', () => {
    const category = defaultCatalog.find((item) => item.slug === 'espejos');
    const product = withFixedPrice(category.products.find((item) => item.reference === 'F-05'));
    const description = buildWallapopDescription(product, category);

    expect(mirrorWallapopSize(product)).toBe('80 × 180 cm');
    expect(description).toBe(
      [
        'Este espejo de diseño elegante aporta luminosidad y una mayor sensación de amplitud a cualquier estancia. Su estilo versátil combina perfectamente con muebles modernos, minimalistas o clásicos.',
        FIXED_PRICE_BLOCK,
        '• Tipo: espejo de pie / de cuerpo entero\n• Medidas: 80 × 180 cm',
        '🎁 Bombillas LED de regalo',
        EXPECTED_COMPACT_PROMOTION_FOOTER,
      ].join('\n\n'),
    );
  });

  it('uses the matching site perk in every mirror description', () => {
    const category = defaultCatalog.find((item) => item.slug === 'espejos');
    const expectedPerks = {
      bulbs: '🎁 Bombillas LED de regalo',
      led: '💡 Iluminación LED profesional',
      quality: '⭐ Calidad premium',
    };

    for (const product of category.products) {
      const description = buildWallapopDescription(product, category);
      expect(description).toContain(expectedPerks[product.perks]);
      expect(description).toContain(`• Medidas: ${mirrorWallapopSize(product)}`);
    }
  });

  it('removes the luminosity claim only from premium mirror descriptions', () => {
    const category = defaultCatalog.find((item) => item.slug === 'espejos');
    const premiumProducts = category.products.filter((item) => item.perks === 'quality');
    const regularProduct = category.products.find((item) => item.perks !== 'quality');
    const premiumIntro =
      'Este espejo de diseño elegante aporta una mayor sensación de amplitud a cualquier estancia. Su estilo versátil combina perfectamente con muebles modernos, minimalistas o clásicos.';

    expect(premiumProducts.map((item) => item.reference)).toEqual(['D-11', 'D-05']);
    for (const product of premiumProducts) {
      expect(buildWallapopDescription(product, category).startsWith(premiumIntro)).toBe(true);
    }
    expect(buildWallapopDescription(regularProduct, category)).toContain(
      'aporta luminosidad y una mayor sensación de amplitud',
    );
  });

  it('reads mirror measurements from the description, and from the title without one', () => {
    // Measurements written into the prose win: they were the only place a
    // corrected width lived while a title still carried the old one. Fixed in
    // the catalog since, and being written out of the descriptions entirely, so
    // this states the rule with its own data rather than borrowing a product
    // that no longer demonstrates it.
    const described = {
      size: '55 × 40 × 180 cm',
      description: { es: 'Medidas: \n•  ancho 50cm\n•  prof. 40cm\n•  altura 160cm' },
    };
    expect(mirrorWallapopSize(described)).toBe('50 × 160 cm');

    // A description that only sells the mirror leaves the title to give the
    // size, and the depth is dropped: Wallapop shows two numbers for a mirror.
    const sold = {
      size: '55 × 40 × 180 cm',
      description: { es: 'Espejo de pie con marco dorado.' },
    };
    expect(mirrorWallapopSize(sold)).toBe('55 × 180 cm');
  });

  it('creates the approved shelf description with width, depth and height', () => {
    const category = defaultCatalog.find((item) => item.slug === 'estanterias');
    const product = withFixedPrice(category.products.find((item) => item.reference === 'E-04'));
    const description = buildWallapopDescription(product, category);

    expect(shelfWallapopSize(product)).toBe('50 × 40 × 190 cm');
    expect(description).toBe(
      [
        'Estantería práctica y decorativa, perfecta para organizar libros, plantas, fotografías, accesorios y objetos de decoración.',
        FIXED_PRICE_BLOCK,
        '• Tipo: estantería de pie\n• Medidas: 50 × 40 × 190 cm',
        '⭐ Calidad premium',
        EXPECTED_COMPACT_PROMOTION_FOOTER,
      ].join('\n\n'),
    );
  });

  it('adds the complete three-part size to every shelf description', () => {
    const category = defaultCatalog.find((item) => item.slug === 'estanterias');

    for (const product of category.products) {
      const description = buildWallapopDescription(product, category);
      expect(description).toContain(`• Medidas: ${shelfWallapopSize(product)}`);
      expect(description).toContain('⭐ Calidad premium');
    }
  });

  it('creates the approved vanity description with separate product and mirror sizes', () => {
    const category = defaultCatalog.find((item) => item.slug === 'tocadores');
    const product = withFixedPrice(category.products.find((item) => item.reference === 'L-01'));
    const description = buildWallapopDescription(product, category);

    expect(vanityWallapopSize(product)).toBe('100 × 40 × 160 cm');
    expect(vanityMirrorWallapopSize(product)).toBe('100 × 80 cm');
    expect(description).toBe(
      [
        'Este elegante tocador con espejo aporta luminosidad y una mayor sensación de amplitud a cualquier estancia. Su diseño versátil combina perfectamente con interiores modernos, minimalistas o clásicos.',
        FIXED_PRICE_BLOCK,
        '• Tipo: tocador de maquillaje con espejo\n• Medidas: 100 × 40 × 160 cm\n• Espejo: 100 × 80 cm',
        '🎁 Bombillas LED de regalo',
        EXPECTED_COMPACT_PROMOTION_FOOTER,
      ].join('\n\n'),
    );
  });

  it('imports the mirror size and matching perk for every vanity model', () => {
    const categories = defaultCatalog.filter((item) =>
      ['tocadores', 'tocadores-loft'].includes(item.slug),
    );
    const expectedPerks = {
      bulbs: '🎁 Bombillas LED de regalo',
      led: '💡 Iluminación LED profesional',
      quality: '⭐ Calidad premium',
    };
    // Only what is listed as a vanity: a shelf kept in «Tocadores» (the gift
    // shelves) is listed as a shelf — see the test after this one.
    const isVanity = (product, category) => listingSlug(product, category) === category.slug;
    const products = categories.flatMap((category) =>
      category.products.filter((product) => isVanity(product, category)),
    );

    // Пол, а не точное число: каталог здесь — снимок боевой базы, который
    // обновляется `data:pull` перед каждым деплоем, и точное количество делало
    // из любого нового товара в /admin красный тест. Проверка ниже всё равно
    // идёт по каждому товару; это лишь страховка от пустой выборки.
    expect(products.length).toBeGreaterThanOrEqual(31);
    for (const category of categories) {
      for (const product of category.products.filter((p) => isVanity(p, category))) {
        const description = buildWallapopDescription(product, category);
        expect(vanityMirrorWallapopSize(product)).toMatch(/^\d+(?:[.,]\d+)? × \d+(?:[.,]\d+)? cm$/);
        expect(description).toContain(`• Medidas: ${vanityWallapopSize(product)}`);
        expect(description).toContain(`• Espejo: ${vanityMirrorWallapopSize(product)}`);
        expect(description).toContain(expectedPerks[product.perks]);
      }
    }
  });

  // The owner keeps the gift shelves (E-001, E-002) in «Tocadores». Listed by
  // their section they got a vanity's title, an empty «Espejo:» line and the
  // «Tocadores» Wallapop category.
  it('lists a piece as what its name says it is, whatever its section', () => {
    const tocadores = { slug: 'tocadores', name: { es: 'Tocadores' } };
    const shelf = {
      id: 'Estanteria-E-001',
      reference: 'E-001',
      name: 'Estantería | blanca',
      size: '30 × 23 × 180 cm',
      perks: 'quality',
      price: 179,
    };
    expect(listingSlug(shelf, tocadores)).toBe('estanterias');
    expect(buildWallapopTitle(shelf, tocadores)).toMatch(/^Estantería · /);
    const description = buildWallapopDescription(shelf, tocadores);
    expect(description).not.toContain('tocador');
    expect(description).not.toContain('• Espejo:');

    const [record] = panelRecords(
      buildPanelState([{ ...tocadores, products: [shelf] }], null, '2026-10-29T12:00:00.000Z'),
    );
    expect(record).toMatchObject({
      siteCategorySlug: 'tocadores',
      wallapopType: WALLAPOP_CATEGORY_MAP.estanterias.type,
    });
  });

  it('keeps a loft vanity under its own Wallapop type', () => {
    const loft = { slug: 'tocadores-loft', name: { es: 'Tocadores Loft' } };
    const vanity = {
      id: 'Tocador-M-06',
      name: 'Tocador | Hollywood loft',
      size: '100 × 40 × 180 cm',
    };
    expect(listingSlug(vanity, loft)).toBe('tocadores-loft');
    expect(buildWallapopTitle(vanity, loft)).toMatch(/^Tocador de maquillaje estilo loft/);
  });

  it('supports every requested vanity perk label', () => {
    const category = defaultCatalog.find((item) => item.slug === 'tocadores');
    const product = category.products.find((item) => item.reference === 'L-01');
    const expectedPerks = {
      bulbs: '🎁 Bombillas LED de regalo',
      led: '💡 Iluminación LED profesional',
      quality: '⭐ Calidad premium',
    };

    for (const [perks, label] of Object.entries(expectedPerks)) {
      expect(buildWallapopDescription({ ...product, perks }, category)).toContain(label);
    }
  });

  it('uses the premium vanity intro without the luminosity claim', () => {
    const categories = defaultCatalog.filter((item) =>
      ['tocadores', 'tocadores-loft'].includes(item.slug),
    );
    const premiumIntro =
      'Este elegante tocador con espejo aporta una mayor sensación de amplitud a cualquier estancia. Su diseño versátil combina perfectamente con interiores modernos, minimalistas o clásicos.';

    for (const category of categories) {
      const product = category.products[0];
      expect(
        buildWallapopDescription({ ...product, perks: 'quality' }, category).startsWith(
          premiumIntro,
        ),
      ).toBe(true);
      expect(buildWallapopDescription(product, category)).toContain(
        'aporta luminosidad y una mayor sensación de amplitud',
      );
    }
  });

  // Which vanities have shelves is catalog data — L-11 was the only one until
  // the owner filled the field in for a dozen more (2026-12-17) — so the rule
  // is stated twice: on a vanity of its own, and over the whole catalog.
  it('adds the shelves line to a vanity whose shelves have a size, and to no other', () => {
    const category = defaultCatalog.find((item) => item.slug === 'tocadores');
    const vanity = category.products.find(
      (product) => listingSlug(product, category) === 'tocadores',
    );
    const withShelves = { ...vanity, mirrorSize: '100 x 80', shelvesSize: '20 x 80 cm' };
    const without = {
      ...vanity,
      shelvesSize: '',
      description: { es: 'Tocador con espejo.' },
    };

    expect(buildWallapopDescription(withShelves, category)).toContain(
      '• Espejo: 100 × 80 cm\n• Estanterías: 20 × 80 cm',
    );
    expect(buildWallapopDescription(without, category)).not.toContain('• Estanterías:');

    for (const product of category.products) {
      if (listingSlug(product, category) !== 'tocadores') continue;
      const shelves = vanityShelvesWallapopSize(product);
      const description = buildWallapopDescription(product, category);
      if (shelves) expect(description).toContain(`• Estanterías: ${shelves}`);
      else expect(description).not.toContain('• Estanterías:');
    }
  });

  // Both measurements moved out of the descriptions into fields, and the
  // listing follows them there — but a product typed the old way still works.
  it('still reads either measurement out of a description that carries it', () => {
    const category = defaultCatalog.find((item) => item.slug === 'tocadores');
    const oldStyle = {
      ...category.products[0],
      mirrorSize: '',
      shelvesSize: '',
      description: { es: 'Medidas: \n• ancho 150cm\n\nEspejo: 100x80cm\nEstanterías: 20×80cm' },
    };

    expect(vanityMirrorWallapopSize(oldStyle)).toBe('100 × 80 cm');
    expect(vanityShelvesWallapopSize(oldStyle)).toBe('20 × 80 cm');
  });

  it('adds current site prices before details and the promotion footer to every listing', () => {
    const categories = defaultCatalog.filter((item) =>
      Object.keys(WALLAPOP_CATEGORY_MAP).includes(item.slug),
    );

    for (const category of categories) {
      for (const product of category.products) {
        const description = buildWallapopDescription(product, category);
        const detailsMarker = '• Tipo:';
        const expectedFooter =
          category.slug === 'espejos' ||
          category.slug === 'estanterias' ||
          category.slug.startsWith('tocadores')
            ? EXPECTED_COMPACT_PROMOTION_FOOTER
            : EXPECTED_PROMOTION_FOOTER;

        expect(description).toContain(listingPriceBlock(product));
        expect(description.indexOf(listingPriceBlock(product))).toBeLessThan(
          description.indexOf(detailsMarker),
        );
        expect(description.endsWith(expectedFooter)).toBe(true);
      }
    }
  });

  // A product without a discount (the gift shelf E-002 has no old price; a
  // mistyped old price can be below the new one) is not a promotion: the block
  // used to cross out "0€" for it.
  it('says "antes / ahora" only for a product the site shows on sale', () => {
    expect(listingPriceBlock({ price: 239, oldPrice: 289 })).toBe(
      `Precio👇\n☑️ antes: ${strikethroughText('289€')}\n✅ ahora: 239€ 🔥🔥🔥`,
    );
    expect(listingPriceBlock({ price: 110, oldPrice: 0 })).toBe('Precio👇\n✅ 110€');
    expect(listingPriceBlock({ price: 110 })).toBe('Precio👇\n✅ 110€');
    expect(listingPriceBlock({ price: 499, oldPrice: 68 })).toBe('Precio👇\n✅ 499€');
  });

  it('preserves local workflow fields while refreshing catalog fields', () => {
    const initial = buildPanelState(defaultCatalog, null, '2026-08-06T12:00:00.000Z');
    const id = Object.keys(initial.products)[0];
    initial.products[id].status = 'sold';
    initial.products[id].notes = 'Entregado en mano';
    initial.products[id].price = -1;

    const refreshed = buildPanelState(defaultCatalog, initial, '2026-08-07T12:00:00.000Z');

    expect(refreshed.products[id].status).toBe('sold');
    expect(refreshed.products[id].notes).toBe('Entregado en mano');
    expect(refreshed.products[id].price).toBeGreaterThan(0);
  });

  it('deduplicates gallery and cover images', () => {
    const category = defaultCatalog.find((item) => item.slug === 'tocadores');
    const product = category.products[0];
    const photos = collectProductPhotos(product);

    expect(new Set(photos).size).toBe(photos.length);
    expect(buildWallapopTitle(product, category)).not.toContain(product.reference);
    expect(buildWallapopTitle(product, category)).toContain(product.size);
    expect(buildWallapopDescription(product, category)).toContain(
      '• Tipo: tocador de maquillaje con espejo',
    );
  });
});
