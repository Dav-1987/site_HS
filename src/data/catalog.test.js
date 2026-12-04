import { describe, it, expect } from 'vitest';
import {
  resolveOgImage,
  isInStock,
  productDiscount,
  productDisplayName,
  productFullName,
  productLabel,
  productDimensions,
  duplicateProductLabels,
  productMirrorSize,
  productShelvesSize,
  showsBulbsBadge,
  hasFreeBulbs,
  showsDiscountBadge,
  computeFeatured,
  computeRelated,
  resolveFeaturedCards,
  resolveImage,
  productImages,
  productMedia,
  isHiddenCategory,
  isListed,
  isTileEntryCategory,
  isOff,
  offProductTarget,
  CATALOG_SLUG,
  listedProducts,
  liveCatalog,
  homeCatalogProducts,
  orderHomeCatalogProducts,
  visibilityOf,
  visibleCategories,
  OTHER_MODELS_SLUG,
  productPerkVariant,
  productGift,
  categoryHasGift,
  PERK_VARIANTS,
  DEFAULT_PERK_VARIANT,
} from './catalog.js';
import { translations } from '../i18n/translations.js';

// Small catalog fixture: cat(slug, ...productIds)
const cat = (slug, ...ids) => ({
  slug,
  name: { es: slug, en: slug },
  products: ids.map((id) => ({ id, name: id })),
});

describe('home catalog order', () => {
  it('places curated products first and appends new picks in catalog order', () => {
    const categories = [
      { ...cat('hidden', 'A', 'B'), visibility: 'off' },
      cat('visible', 'C', 'D'),
    ];
    for (const category of categories) {
      for (const product of category.products) product.onHomeCatalog = true;
    }
    const products = homeCatalogProducts(categories);
    expect(orderHomeCatalogProducts(products, ['D', 'B', 'deleted']).map((p) => p.id)).toEqual([
      'D',
      'B',
      'A',
      'C',
    ]);
    expect(products.map((p) => p.id)).toEqual(['A', 'B', 'C', 'D']);
  });
});

describe('productLabel', () => {
  it('joins the bare type word with the dimensions that tell items apart', () => {
    expect(productLabel({ name: 'Espejo ', subtitle: '70 × 170 cm' })).toBe('Espejo 70 × 170 cm');
  });

  it('collapses the stray whitespace admin-entered names carry', () => {
    expect(productLabel({ name: '  Tocador  ', subtitle: ' T-20 ' })).toBe('Tocador T-20');
  });

  it('falls back to the name alone when there is no subtitle', () => {
    expect(productLabel({ name: 'Consola' })).toBe('Consola');
    expect(productLabel({})).toBe('');
    expect(productLabel(undefined)).toBe('');
  });
});

describe('product names in two languages', () => {
  const mirror = {
    name: 'Espejo | de pie blanco con iluminación LED',
    nameEn: 'Mirror | White freestanding design with LED lighting',
    subtitle: '70 × 175 cm',
  };

  it('shows the head of the name on a tile and the whole of it elsewhere', () => {
    expect(productDisplayName(mirror)).toBe('Espejo');
    expect(productFullName(mirror)).toBe('Espejo de pie blanco con iluminación LED');
  });

  it('answers in English when the page is English', () => {
    expect(productDisplayName(mirror, 'en')).toBe('Mirror');
    expect(productFullName(mirror, 'en')).toBe(
      'Mirror White freestanding design with LED lighting',
    );
    expect(productLabel(mirror, 'en')).toBe(
      'Mirror White freestanding design with LED lighting 70 × 175 cm',
    );
  });

  // The feeds, the order mail and analytics have one language and pass none.
  it('answers in Spanish when no language is asked for', () => {
    expect(productLabel(mirror)).toBe('Espejo de pie blanco con iluminación LED 70 × 175 cm');
  });

  it('falls back to Spanish for a product with no English name yet', () => {
    const untranslated = { name: 'Tocador ', subtitle: 'T-20' };
    expect(productFullName(untranslated, 'en')).toBe('Tocador');
    expect(productDisplayName(untranslated, 'en')).toBe('Tocador');
    expect(productFullName({ name: 'Consola', nameEn: '   ' }, 'en')).toBe('Consola');
  });
});

describe('productDiscount', () => {
  it('flags a sale when oldPrice > price and computes the percent', () => {
    const d = productDiscount({ price: 690, oldPrice: 790 });
    expect(d.onSale).toBe(true);
    expect(d.percent).toBe(13); // round((1 - 690/790) * 100) = 13
  });

  it('is not on sale when oldPrice <= price or is missing', () => {
    expect(productDiscount({ price: 700, oldPrice: 700 }).onSale).toBe(false);
    expect(productDiscount({ price: 700, oldPrice: 0 }).onSale).toBe(false);
    expect(productDiscount({ price: 700 }).onSale).toBe(false);
  });

  it('coerces missing/invalid prices to 0', () => {
    const d = productDiscount({});
    expect(d.price).toBe(0);
    expect(d.oldPrice).toBe(0);
    expect(d.onSale).toBe(false);
    expect(d.percent).toBe(0);
  });
});

describe('showsDiscountBadge', () => {
  // The badge predates the switch, so anything but an explicit `false` keeps it.
  it('is on for a product with no switch set', () => {
    expect(showsDiscountBadge({})).toBe(true);
    expect(showsDiscountBadge(null)).toBe(true);
    expect(showsDiscountBadge({ showDiscountBadge: true })).toBe(true);
  });

  it('is off only when explicitly turned off', () => {
    expect(showsDiscountBadge({ showDiscountBadge: false })).toBe(false);
  });

  it('gates the badge without touching the struck-through price', () => {
    const sale = { price: 690, oldPrice: 790 };
    const noBadge = { ...sale, showDiscountBadge: false };
    expect(productDiscount(sale).badge).toBe(true);
    expect(productDiscount(noBadge).badge).toBe(false);
    // Still a sale — the price stays struck through and the percent is intact.
    expect(productDiscount(noBadge).onSale).toBe(true);
    expect(productDiscount(noBadge).oldPrice).toBe(790);
    expect(productDiscount(noBadge).percent).toBe(13);
  });

  it('never shows a badge on a product that is not on sale', () => {
    expect(productDiscount({ price: 700, showDiscountBadge: true }).badge).toBe(false);
  });
});

describe('hasFreeBulbs', () => {
  // The order dialog repeats the bulbs offer wherever the product page makes
  // it: in the perk tile or on the photo badge, whichever says it.
  it('is true when either the perk or the badge offers the bulbs', () => {
    expect(hasFreeBulbs({ perks: 'bulbs' })).toBe(true);
    expect(hasFreeBulbs({ perks: 'bulbs', showBulbsBadge: false })).toBe(true);
    expect(hasFreeBulbs({ perks: 'quality', showBulbsBadge: true })).toBe(true);
  });

  it('is false when neither does', () => {
    expect(hasFreeBulbs({ perks: 'led' })).toBe(false);
    expect(hasFreeBulbs({})).toBe(false);
  });
});

describe('showsBulbsBadge', () => {
  // The switch is three-state: until someone answers it in /admin, the product
  // answers for itself through the perk it already advertises.
  it('follows the perk variant while the switch is untouched', () => {
    expect(showsBulbsBadge({ perks: 'bulbs' })).toBe(true);
    expect(showsBulbsBadge({ perks: 'led' })).toBe(false);
    expect(showsBulbsBadge({ perks: 'quality' })).toBe(false);
  });

  // Nothing in the legacy catalog carries the field, and the default perk is
  // not the bulbs one — so no product gains a chip nobody asked for.
  it('is off for a product with neither the switch nor a perk set', () => {
    expect(showsBulbsBadge({})).toBe(false);
    expect(showsBulbsBadge(null)).toBe(false);
    expect(showsBulbsBadge({ showBulbsBadge: null })).toBe(false);
  });

  it('lets an explicit answer override the perk in both directions', () => {
    expect(showsBulbsBadge({ perks: 'bulbs', showBulbsBadge: false })).toBe(false);
    expect(showsBulbsBadge({ perks: 'quality', showBulbsBadge: true })).toBe(true);
  });

  it('has a label in both languages', () => {
    expect(translations.es['product.bulbsBadge']).toBeTruthy();
    expect(translations.en['product.bulbsBadge']).toBeTruthy();
  });
});

describe('isInStock', () => {
  // The catalog predates the field, so anything but an explicit `false` is a
  // product that can still be ordered — including every row saved before the
  // column existed.
  it('is true for a product with no switch set', () => {
    expect(isInStock({})).toBe(true);
    expect(isInStock(null)).toBe(true);
    expect(isInStock({ inStock: true })).toBe(true);
  });

  it('is false only when explicitly turned off', () => {
    expect(isInStock({ inStock: false })).toBe(false);
  });

  // Availability is a separate axis from visibility: running out must not take
  // the product off the site, or the page would lose its internal links and its
  // place in the listings for the duration.
  it('does not affect where the product is listed', () => {
    const soldOut = { id: 'p1', visibility: 'public', inStock: false };
    expect(isListed(soldOut)).toBe(true);
    expect(isOff(soldOut)).toBe(false);
    expect(listedProducts({ products: [soldOut] })).toEqual([soldOut]);
    expect(liveCatalog([{ slug: 'c', products: [soldOut] }])[0].products).toEqual([soldOut]);
  });

  // ...and neither does it touch the discount: the corner badge is swapped by
  // ProductBadge, while the struck-through old price stays as it was.
  it('leaves the discount calculation alone', () => {
    const d = productDiscount({ price: 690, oldPrice: 790, inStock: false });
    expect(d.onSale).toBe(true);
    expect(d.badge).toBe(true);
    expect(d.percent).toBe(13);
  });
});

describe('resolveOgImage', () => {
  it('names the JPEG preview copy of an uploaded photo', () => {
    expect(resolveOgImage('/uploads/617a11b4aa9012577e24f0c4da627c61.jpg')).toBe(
      '/uploads/617a11b4aa9012577e24f0c4da627c61_og.jpg',
    );
    expect(resolveOgImage('/uploads/0a76bec7e753c9ac40000fa3ab903c00.png')).toBe(
      '/uploads/0a76bec7e753c9ac40000fa3ab903c00_og.jpg',
    );
  });

  // No copy is made for these: a GIF gets no derived files, a poster or a
  // variant is not an original.
  it('leaves everything else to resolveImage', () => {
    expect(resolveOgImage('/uploads/617a11b4aa9012577e24f0c4da627c61.gif')).toBe(
      '/uploads/617a11b4aa9012577e24f0c4da627c61.gif'.replace('.gif', '_1600.webp'),
    );
    expect(resolveOgImage('/uploads/617a11b4aa9012577e24f0c4da627c61_poster.jpg')).toBe(
      '/uploads/617a11b4aa9012577e24f0c4da627c61_poster_1600.webp',
    );
    expect(resolveOgImage('/logo-makeup.png')).toBe('/logo-makeup.png');
    expect(resolveOgImage('')).toBeNull();
  });
});

describe('resolveImage', () => {
  it('returns null for empty input', () => {
    expect(resolveImage('')).toBeNull();
    expect(resolveImage(null)).toBeNull();
  });

  it('resolves /uploads/ paths to the nearest WebP size variant', () => {
    expect(resolveImage('/uploads/abc.jpg', 200)).toBe('/uploads/abc_400.webp');
    expect(resolveImage('/uploads/abc.jpg', 700)).toBe('/uploads/abc_800.webp');
    expect(resolveImage('/uploads/abc.jpg', 1200)).toBe('/uploads/abc_1600.webp');
  });

  it('passes full URLs through unchanged', () => {
    const url = 'https://example.com/x.png';
    expect(resolveImage(url, 700)).toBe(url);
  });

  it('expands a bare Unsplash id token into a sized URL', () => {
    expect(resolveImage('abc123', 500)).toBe(
      'https://images.unsplash.com/photo-abc123?auto=format&fit=crop&w=500&q=80',
    );
  });
});

describe('productImages', () => {
  it('prefers the explicit images array', () => {
    expect(productImages({ images: ['a', 'b'], image: 'c' })).toEqual(['a', 'b']);
  });

  it('drops falsy entries', () => {
    expect(productImages({ images: ['a', '', null, 'b'] })).toEqual(['a', 'b']);
  });

  it('falls back to the single cover image', () => {
    expect(productImages({ image: 'cover' })).toEqual(['cover']);
  });

  it('returns an empty array when nothing is set', () => {
    expect(productImages({})).toEqual([]);
    expect(productImages(null)).toEqual([]);
  });

  it('derives photos (videos excluded) from the unified media list', () => {
    const product = {
      media: [
        { type: 'video', src: 'v1' },
        { type: 'image', src: 'a' },
        { type: 'image', src: 'b' },
      ],
    };
    expect(productImages(product)).toEqual(['a', 'b']);
  });
});

describe('productMedia', () => {
  it('returns the unified media list, normalized, in order', () => {
    const product = {
      media: [
        { type: 'image', src: 'a' },
        { type: 'video', src: 'v' },
        { type: 'bogus', src: 'b' },
        { type: 'video', src: '' },
        { src: 'c' },
      ],
    };
    expect(productMedia(product)).toEqual([
      { type: 'image', src: 'a' },
      { type: 'video', src: 'v' },
      { type: 'image', src: 'b' },
      { type: 'image', src: 'c' },
    ]);
  });

  it('synthesizes media from legacy images + video (video last by default)', () => {
    const product = { images: ['a', 'b'], video: 'v' };
    expect(productMedia(product)).toEqual([
      { type: 'image', src: 'a' },
      { type: 'image', src: 'b' },
      { type: 'video', src: 'v' },
    ]);
  });

  it('honors the legacy videoFirst flag', () => {
    const product = { images: ['a'], video: 'v', videoFirst: true };
    expect(productMedia(product)).toEqual([
      { type: 'video', src: 'v' },
      { type: 'image', src: 'a' },
    ]);
  });

  it('returns an empty array when nothing is set', () => {
    expect(productMedia({})).toEqual([]);
    expect(productMedia(null)).toEqual([]);
  });
});

describe('productPerkVariant', () => {
  it('returns the variant the product selected', () => {
    expect(productPerkVariant({ perks: 'led' })).toBe('led');
    expect(productPerkVariant({ perks: 'quality' })).toBe('quality');
    expect(productPerkVariant({ perks: 'bulbs' })).toBe('bulbs');
  });

  // Products saved before the field existed have no `perks` at all — they must
  // keep showing the original strip rather than a missing translation key.
  it('falls back to the default for missing, empty or unknown values', () => {
    expect(productPerkVariant({})).toBe(DEFAULT_PERK_VARIANT);
    expect(productPerkVariant(null)).toBe(DEFAULT_PERK_VARIANT);
    expect(productPerkVariant({ perks: '' })).toBe(DEFAULT_PERK_VARIANT);
    expect(productPerkVariant({ perks: 'ledd' })).toBe(DEFAULT_PERK_VARIANT);
  });

  it('every variant has a translation in both languages', () => {
    for (const v of PERK_VARIANTS) {
      expect(translations.es[`order.perk.${v}`]).toBeTruthy();
      expect(translations.en[`order.perk.${v}`]).toBeTruthy();
    }
  });
});

describe('computeFeatured', () => {
  const categories = [cat('c1', 'p1', 'p2'), cat('c2', 'p3')];

  it('resolves an explicit ordered id list and attaches category info', () => {
    const out = computeFeatured(categories, ['p3', 'p1']);
    expect(out.map((p) => p.id)).toEqual(['p3', 'p1']);
    expect(out[0].categorySlug).toBe('c2');
    expect(out[0].category).toEqual({ es: 'c2', en: 'c2' });
  });

  it('skips stale ids', () => {
    const out = computeFeatured(categories, ['ghost', 'p1']);
    expect(out.map((p) => p.id)).toEqual(['p1']);
  });

  it('auto-curates when no ids are given', () => {
    const out = computeFeatured(categories, []);
    expect(out.length).toBeGreaterThan(0);
  });
});

describe('resolveFeaturedCards', () => {
  const categories = [
    {
      slug: 'c1',
      name: { es: 'C1', en: 'C1' },
      products: [{ id: 'p1', name: 'P1', images: ['ph1'] }],
    },
    { slug: 'c2', name: { es: 'C2', en: 'C2' }, products: [{ id: 'p2', name: 'P2' }] },
  ];

  it('resolves cards in order, attaching product, category, cover and video', () => {
    const out = resolveFeaturedCards(categories, [
      { productId: 'p2', cover: 'cov2', video: 'vid2' },
      { productId: 'p1', cover: '', video: '' },
    ]);
    expect(out.map((c) => c.id)).toEqual(['p2', 'p1']);
    expect(out[0].categorySlug).toBe('c2');
    expect(out[0].category).toEqual({ es: 'C2', en: 'C2' });
    expect(out[0].featuredCover).toBe('cov2');
    expect(out[0].featuredVideo).toBe('vid2');
  });

  it('falls back to the product first photo when no cover is set', () => {
    const out = resolveFeaturedCards(categories, [{ productId: 'p1' }]);
    expect(out[0].featuredCover).toBe('ph1');
    expect(out[0].featuredVideo).toBe('');
  });

  it('skips cards with missing/stale or invalid product ids', () => {
    const out = resolveFeaturedCards(categories, [
      { productId: 'ghost' },
      null,
      { cover: 'x' },
      { productId: 'p1' },
    ]);
    expect(out.map((c) => c.id)).toEqual(['p1']);
  });

  it('returns an empty array for non-array input', () => {
    expect(resolveFeaturedCards(categories, null)).toEqual([]);
    expect(resolveFeaturedCards(categories, undefined)).toEqual([]);
  });
});

describe('computeRelated', () => {
  const categories = [cat('c1', 'p1', 'p2', 'p3')];
  const category = categories[0];
  const product = category.products[0]; // p1

  it('uses explicit related ids, excluding the product itself', () => {
    const out = computeRelated(categories, product, category, ['p1', 'p2']);
    expect(out.map((p) => p.id)).toEqual(['p2']);
  });

  it('falls back to other products in the same category', () => {
    const out = computeRelated(categories, product, category, []);
    expect(out.map((p) => p.id)).toEqual(['p2', 'p3']);
  });

  it('caps the result to the given limit', () => {
    const out = computeRelated(categories, product, category, [], 1);
    expect(out).toHaveLength(1);
  });
});

describe('hidden categories', () => {
  const hidden = cat(OTHER_MODELS_SLUG, 'h1', 'h2');
  const categories = [cat('c1', 'p1', 'p2'), cat('c2', 'p3'), hidden];

  it('flags the tile-entry section and filters it out of listings', () => {
    expect(isHiddenCategory(hidden)).toBe(true);
    expect(isHiddenCategory(categories[0])).toBe(false);
    expect(visibleCategories(categories).map((c) => c.slug)).toEqual(['c1', 'c2']);
  });

  // Its own tile is where it is surfaced, so it stays out of the category
  // listings whichever way its visibility switch is set — that switch governs
  // the tile (see OtherModelsCard), not a place in the grids.
  it('stays out of the listings whether it is public or unlisted', () => {
    expect(isTileEntryCategory(hidden)).toBe(true);
    expect(isTileEntryCategory(categories[0])).toBe(false);
    for (const visibility of ['public', 'unlisted']) {
      const withFlag = [...categories.slice(0, 2), { ...hidden, visibility }];
      expect(visibleCategories(withFlag).map((c) => c.slug)).toEqual(['c1', 'c2']);
    }
  });

  it('keeps hidden products out of a visible product’s related list', () => {
    const category = categories[0];
    const product = category.products[0]; // p1
    const out = computeRelated(categories, product, category, ['h1', 'p2']);
    expect(out.map((p) => p.id)).toEqual(['p2']);
  });

  it('falls back to the visible catalog for a product inside the hidden section', () => {
    const product = hidden.products[0]; // h1
    const out = computeRelated(categories, product, hidden, []);
    // One piece per visible collection — never a hidden sibling.
    expect(out.map((p) => p.id)).toEqual(['p1', 'p3']);
  });

  it('drops hidden ids from a hidden product’s explicit related list', () => {
    const product = hidden.products[0]; // h1
    const out = computeRelated(categories, product, hidden, ['h2', 'p3']);
    expect(out.map((p) => p.id)).toEqual(['p3']);
  });
});

describe('visibility', () => {
  // cat()/its products default to no `visibility` field at all — the "old data"
  // case, which must read as fully public.
  const plain = cat('c1', 'p1', 'p2');

  it('reads a missing or unknown value as public', () => {
    expect(visibilityOf(plain)).toBe('public');
    expect(visibilityOf({ visibility: 'nonsense' })).toBe('public');
    expect(visibilityOf(undefined)).toBe('public');
    expect(isListed(plain)).toBe(true);
    expect(isOff(plain)).toBe(false);
  });

  it('treats both unlisted and off as "not listed"', () => {
    expect(isListed({ visibility: 'unlisted' })).toBe(false);
    expect(isListed({ visibility: 'off' })).toBe(false);
    expect(isOff({ visibility: 'unlisted' })).toBe(false);
    expect(isOff({ visibility: 'off' })).toBe(true);
  });

  it('keeps unlisted and off categories out of the listings', () => {
    const categories = [
      plain,
      { ...cat('c2', 'p3'), visibility: 'unlisted' },
      { ...cat('c3', 'p4'), visibility: 'off' },
    ];
    expect(visibleCategories(categories).map((c) => c.slug)).toEqual(['c1']);
  });

  it('drops hidden products from a category listing', () => {
    const category = {
      ...plain,
      products: [
        { id: 'p1', name: 'p1' },
        { id: 'p2', name: 'p2', visibility: 'unlisted' },
        { id: 'p3', name: 'p3', visibility: 'off' },
      ],
    };
    expect(listedProducts(category).map((p) => p.id)).toEqual(['p1']);
  });

  describe('liveCatalog', () => {
    const categories = [
      {
        ...cat('c1'),
        products: [
          { id: 'p1', name: 'p1' },
          { id: 'p2', name: 'p2', visibility: 'off' },
        ],
      },
      { ...cat('c2', 'p3'), visibility: 'unlisted' },
      { ...cat('c3', 'p4'), visibility: 'off' },
    ];
    const live = liveCatalog(categories);

    it('removes off categories entirely and off products from the rest', () => {
      expect(live.map((c) => c.slug)).toEqual(['c1', 'c2']);
      expect(live[0].products.map((p) => p.id)).toEqual(['p1']);
    });

    it('keeps unlisted sections — their pages still work', () => {
      expect(live[1].slug).toBe('c2');
      expect(live[1].products.map((p) => p.id)).toEqual(['p3']);
    });

    it('returns a category with nothing to strip by reference', () => {
      const untouched = [cat('c1', 'p1')];
      expect(liveCatalog(untouched)[0]).toBe(untouched[0]);
    });
  });

  it('keeps a hidden product off the auto-curated Featured row', () => {
    const categories = [
      {
        ...cat('c1'),
        products: [
          { id: 'p1', name: 'p1', visibility: 'unlisted' },
          { id: 'p2', name: 'p2' },
        ],
      },
    ];
    expect(computeFeatured(categories, []).map((p) => p.id)).toEqual(['p2']);
  });

  it('skips a hidden product hand-picked for Featured', () => {
    const categories = [
      {
        ...cat('c1'),
        products: [
          { id: 'p1', name: 'p1', visibility: 'unlisted' },
          { id: 'p2', name: 'p2' },
        ],
      },
    ];
    expect(computeFeatured(categories, ['p1', 'p2']).map((p) => p.id)).toEqual(['p2']);
    expect(
      resolveFeaturedCards(categories, [{ productId: 'p1' }, { productId: 'p2' }]).map((p) => p.id),
    ).toEqual(['p2']);
  });

  it('keeps a hidden sibling out of the related row', () => {
    const category = {
      ...cat('c1'),
      products: [
        { id: 'p1', name: 'p1' },
        { id: 'p2', name: 'p2', visibility: 'unlisted' },
        { id: 'p3', name: 'p3' },
      ],
    };
    const categories = [category];
    const out = computeRelated(categories, category.products[0], category, []);
    expect(out.map((p) => p.id)).toEqual(['p3']);
  });
});
describe('productMirrorSize', () => {
  it('reads a rectangular mirror as one line', () => {
    expect(productMirrorSize({ mirrorSize: '100 × 80 cm' })).toBe('100 × 80 cm');
  });

  it('reads a round one as a diameter', () => {
    expect(productMirrorSize({ mirrorSize: 'Ø d-70cm' })).toBe('Ø 70 cm');
  });

  it('reads the shelves the same way', () => {
    expect(productShelvesSize({ shelvesSize: '20 × 80 cm' })).toBe('20 × 80 cm');
    expect(productShelvesSize({ mirrorSize: '100 × 80 cm' })).toBeNull();
  });

  it('says nothing for a product that has no separate mirror', () => {
    expect(productMirrorSize({ size: '60 × 40 × 160 cm' })).toBeNull();
    expect(productMirrorSize({ mirrorSize: '   ' })).toBeNull();
    expect(productMirrorSize(undefined)).toBeNull();
  });
});

// The dimension string is typed by hand in /admin and is read on its numbers
// alone, so it survives whatever separator and spacing the typist reached for.
describe('productDimensions', () => {
  it('reads three numbers as width, depth and height', () => {
    expect(productDimensions({ size: '50 × 40 × 180 cm' })).toEqual([
      { key: 'width', value: '50 cm' },
      { key: 'depth', value: '40 cm' },
      { key: 'height', value: '180 cm' },
    ]);
  });

  it('reads two as width and height, with no depth invented', () => {
    expect(productDimensions({ size: '80 × 180 cm' })).toEqual([
      { key: 'width', value: '80 cm' },
      { key: 'height', value: '180 cm' },
    ]);
  });

  it('reads a leading Ø as a diameter', () => {
    expect(productDimensions({ size: 'Ø 70 cm' })).toEqual([{ key: 'diameter', value: '70 cm' }]);
  });

  // The catalog was normalized to one shape, but the field is still a text box.
  it('still reads the shapes the catalog was typed in before', () => {
    expect(productDimensions({ size: '110 x 50 x 80cm' })).toEqual([
      { key: 'width', value: '110 cm' },
      { key: 'depth', value: '50 cm' },
      { key: 'height', value: '80 cm' },
    ]);
    expect(productDimensions({ size: 'Ø d-70cm' })).toEqual([{ key: 'diameter', value: '70 cm' }]);
  });

  it('says nothing rather than inventing a row', () => {
    expect(productDimensions({ size: 'a medida' })).toBeNull();
    expect(productDimensions({ size: '' })).toBeNull();
    expect(productDimensions(undefined)).toBeNull();
  });
});

// Drives whether a product page spends characters of its <title> on the article
// number — see the comment on duplicateProductLabels.
describe('duplicateProductLabels', () => {
  const catalog = [
    {
      products: [
        { id: 'a', name: 'Espejo | redondo', nameEn: 'Mirror | round', subtitle: '70 × 70 cm' },
        { id: 'b', name: 'Espejo | ovalado', nameEn: 'Mirror | round', subtitle: '70 × 70 cm' },
      ],
    },
    { products: [{ id: 'c', name: 'Tocador | blanco', subtitle: '90 × 40 × 170 cm' }] },
  ];

  it('is empty when every product is told apart by its own words', () => {
    expect(duplicateProductLabels(catalog, 'es')).toEqual(new Set());
  });

  it('names the label two products share, in the language they share it in', () => {
    expect(duplicateProductLabels(catalog, 'en')).toEqual(new Set(['Mirror round 70 × 70 cm']));
  });

  it('counts the dimensions as part of the label', () => {
    const sameName = [
      {
        products: [
          { id: 'a', name: 'Espejo', subtitle: '70 × 70 cm' },
          { id: 'b', name: 'Espejo', subtitle: '80 × 80 cm' },
        ],
      },
    ];
    expect(duplicateProductLabels(sameName, 'es')).toEqual(new Set());
  });

  it('survives an empty or missing catalog', () => {
    expect(duplicateProductLabels([], 'es')).toEqual(new Set());
    expect(duplicateProductLabels(undefined, 'es')).toEqual(new Set());
  });
});

describe('productGift', () => {
  // A shelf worth 89 €, a table that gives it away, and a mirror that does not.
  const shelf = {
    id: 'Estanteria-E-03',
    name: 'Estantería | de pared con tres baldas',
    nameEn: 'Shelf | wall-mounted with three boards',
    subtitle: '60 × 180 cm',
    price: 89,
    images: ['/uploads/shelf.jpg'],
  };
  const table = { id: 'Tocador-T-01', name: 'Tocador | blanco', price: 239 };
  const mirror = { id: 'Espejo-F-05', name: 'Espejo | alto', price: 199 };
  const rule = { source: 'catalog', productId: shelf.id };
  const build = (tocadorGift, productGiftField) => [
    {
      slug: 'tocadores',
      name: { es: 'Tocadores', en: 'Dressing tables' },
      gift: tocadorGift,
      products: [{ ...table, gift: productGiftField }, mirror],
    },
    { slug: 'estanterias', name: { es: 'Estanterías', en: 'Shelves' }, products: [shelf] },
  ];

  it('is null when neither the category nor the product offers anything', () => {
    const cats = build(undefined, undefined);
    expect(productGift(cats, cats[0].products[0], cats[0], 'es')).toBeNull();
  });

  it('names the gift the way its own catalog tile does, and prices it', () => {
    const cats = build(rule, undefined);
    expect(productGift(cats, cats[0].products[0], cats[0], 'es')).toEqual({
      name: 'Estantería 60 × 180 cm',
      shortName: 'Estantería',
      image: '/uploads/shelf.jpg',
      images: ['/uploads/shelf.jpg'],
      badgeImage: '/uploads/shelf.jpg',
      size: '60 × 180 cm',
      href: '/estanterias/Estanteria-E-03',
      qty: 1,
      price: 89,
    });
  });

  // The dialog behind the inset shows the piece the way its own page would, so
  // the offer has to carry every photo — not just the one the corner shows.
  it('carries every photo of a gift the shop sells', () => {
    const shelves = { ...shelf, images: ['/uploads/shelf.jpg', '/uploads/shelf-2.jpg'] };
    const cats = [
      {
        slug: 'tocadores',
        name: { es: 'Tocadores', en: 'Dressing tables' },
        gift: rule,
        products: [table],
      },
      { slug: 'estanterias', name: { es: 'Estanterías', en: 'Shelves' }, products: [shelves] },
    ];
    const offer = productGift(cats, table, cats[0], 'es');
    expect(offer.images).toEqual(['/uploads/shelf.jpg', '/uploads/shelf-2.jpg']);
    expect(offer.image).toBe('/uploads/shelf.jpg');
  });

  it('gives a hand-written gift its own gallery and price', () => {
    const custom = {
      mode: 'own',
      source: 'custom',
      name: { es: 'Funda protectora', en: 'Protective cover' },
      images: ['/uploads/cover.jpg', '/uploads/cover-2.jpg'],
      price: 35,
    };
    const cats = build(undefined, custom);
    const offer = productGift(cats, cats[0].products[0], cats[0], 'es');
    expect(offer.images).toEqual(['/uploads/cover.jpg', '/uploads/cover-2.jpg']);
    expect(offer.price).toBe(35);
  });

  // An offer written before the gallery existed carries one `image` and no
  // array. It has to keep working untouched, or every old gift silently loses
  // its photo the day this ships.
  it('still finds the photo of an offer saved before there was a gallery', () => {
    const legacy = {
      mode: 'own',
      source: 'custom',
      name: { es: 'Funda', en: 'Cover' },
      image: '/uploads/old.jpg',
    };
    const cats = build(undefined, legacy);
    const offer = productGift(cats, cats[0].products[0], cats[0], 'es');
    expect(offer.images).toEqual(['/uploads/old.jpg']);
    expect(offer.image).toBe('/uploads/old.jpg');
  });

  it('keeps a hand-written price to itself when told to', () => {
    const quiet = {
      mode: 'own',
      source: 'custom',
      name: { es: 'Funda', en: 'Cover' },
      price: 35,
      showPrice: false,
    };
    const cats = build(undefined, quiet);
    expect(productGift(cats, cats[0].products[0], cats[0], 'es').price).toBeNull();
  });

  it('reads the English name on the English pages', () => {
    const cats = build(rule, undefined);
    expect(productGift(cats, cats[0].products[0], cats[0], 'en').name).toBe('Shelf 60 × 180 cm');
  });

  it('applies the category rule to every product in it', () => {
    const cats = build(rule, undefined);
    expect(productGift(cats, cats[0].products[1], cats[0], 'es').name).toBe(
      'Estantería 60 × 180 cm',
    );
  });

  it('hides the price when the offer says not to show it', () => {
    const cats = build({ ...rule, showPrice: false }, undefined);
    expect(productGift(cats, cats[0].products[0], cats[0], 'es').price).toBeNull();
  });

  it('lets a product opt out of its category rule', () => {
    const cats = build(rule, { mode: 'off' });
    expect(productGift(cats, cats[0].products[0], cats[0], 'es')).toBeNull();
  });

  it('lets a product name a gift of its own instead', () => {
    const cats = build(rule, { mode: 'own', source: 'catalog', productId: mirror.id });
    expect(productGift(cats, cats[0].products[0], cats[0], 'es').name).toBe('Espejo');
  });

  it('takes a hand-written gift in the reader language, with no link', () => {
    const custom = {
      mode: 'own',
      source: 'custom',
      name: { es: 'Funda protectora', en: 'Protective cover' },
      size: '120 cm',
      image: '/uploads/cover.jpg',
    };
    const cats = build(undefined, custom);
    expect(productGift(cats, cats[0].products[0], cats[0], 'en')).toEqual({
      name: 'Protective cover 120 cm',
      shortName: 'Protective cover',
      image: '/uploads/cover.jpg',
      images: ['/uploads/cover.jpg'],
      badgeImage: '/uploads/cover.jpg',
      size: '120 cm',
      href: null,
      qty: 1,
      price: null,
    });
  });

  it('falls back to the Spanish name when a hand-written gift has no English', () => {
    const cats = build(undefined, {
      mode: 'own',
      source: 'custom',
      name: { es: 'Funda protectora' },
    });
    expect(productGift(cats, cats[0].products[0], cats[0], 'en').name).toBe('Funda protectora');
  });

  it('promises nothing when the gift is sold out', () => {
    const cats = build(rule, undefined);
    cats[1].products[0] = { ...shelf, inStock: false };
    expect(productGift(cats, cats[0].products[0], cats[0], 'es')).toBeNull();
  });

  it('promises nothing when the gift has been deleted', () => {
    const cats = build({ source: 'catalog', productId: 'gone' }, undefined);
    expect(productGift(cats, cats[0].products[0], cats[0], 'es')).toBeNull();
  });

  it('never gives a product away with itself', () => {
    const cats = build({ source: 'catalog', productId: table.id }, undefined);
    expect(productGift(cats, cats[0].products[0], cats[0], 'es')).toBeNull();
  });

  // Two shelves with one table is a count on the offer, not a second offer: the
  // same piece, the same photo, the same page. Both names carry it so no
  // surface has to remember to add it, and the value follows — beside "2 ×" the
  // price of one reads as an arithmetic mistake.
  it('counts a gift given more than once, and prices all of it', () => {
    const cats = build({ ...rule, qty: 2 }, undefined);
    const offer = productGift(cats, cats[0].products[0], cats[0], 'es');
    expect(offer.name).toBe('2 × Estantería 60 × 180 cm');
    expect(offer.shortName).toBe('2 × Estantería');
    expect(offer.qty).toBe(2);
    expect(offer.price).toBe(178);
  });

  it('counts a hand-written gift the same way', () => {
    const cats = build(undefined, {
      mode: 'own',
      source: 'custom',
      name: { es: 'Bombilla LED', en: 'LED bulb' },
      size: 'E27',
      price: 4.5,
      qty: 12,
    });
    const offer = productGift(cats, cats[0].products[0], cats[0], 'es');
    expect(offer.name).toBe('12 × Bombilla LED E27');
    expect(offer.shortName).toBe('12 × Bombilla LED');
    expect(offer.price).toBe(54);
  });

  // One is what an offer with nothing written in it means, and it is the count
  // the site never says: "1 ×" in front of every gift would be noise.
  it.each([
    ['nothing at all', undefined],
    ['an explicit one', 1],
    ['a zero', 0],
    ['a negative', -3],
    ['a word', 'dos'],
  ])('says nothing about the count for %s', (_, qty) => {
    const cats = build({ ...rule, qty }, undefined);
    const offer = productGift(cats, cats[0].products[0], cats[0], 'es');
    expect(offer.name).toBe('Estantería 60 × 180 cm');
    expect(offer.qty).toBe(1);
    expect(offer.price).toBe(89);
  });

  // The count travels with the rule, so a campaign written once on the category
  // gives every product in it the same two shelves.
  it('inherits the count from the category rule', () => {
    const cats = build({ ...rule, qty: 3 }, undefined);
    expect(productGift(cats, cats[0].products[1], cats[0], 'es').name).toBe(
      '3 × Estantería 60 × 180 cm',
    );
  });

  // Плашка в углу фото — размером с ноготь, и снимок в интерьере на ней не
  // читается. Своя картинка меняет только её; галерея, которую она открывает,
  // остаётся галереей товара.
  it('gives the mark on the photo its own crop when the offer has one', () => {
    const cats = build({ ...rule, badgeImage: '/uploads/shelf-closeup.jpg' }, undefined);
    const offer = productGift(cats, cats[0].products[0], cats[0], 'es');
    expect(offer.badgeImage).toBe('/uploads/shelf-closeup.jpg');
    expect(offer.image).toBe('/uploads/shelf.jpg');
    expect(offer.images).toEqual(['/uploads/shelf.jpg']);
  });

  it('falls the mark back to the gift’s own first photo', () => {
    const cats = build(rule, undefined);
    expect(productGift(cats, cats[0].products[0], cats[0], 'es').badgeImage).toBe(
      '/uploads/shelf.jpg',
    );
  });

  it('gives a hand-written gift the same override', () => {
    const cats = build(undefined, {
      mode: 'own',
      source: 'custom',
      name: { es: 'Funda' },
      images: ['/uploads/cover.jpg'],
      badgeImage: '/uploads/cover-closeup.jpg',
    });
    const offer = productGift(cats, cats[0].products[0], cats[0], 'es');
    expect(offer.badgeImage).toBe('/uploads/cover-closeup.jpg');
    expect(offer.images).toEqual(['/uploads/cover.jpg']);
  });

  it('leaves the mark empty for a gift with no photo anywhere', () => {
    const cats = build(undefined, { mode: 'own', source: 'custom', name: { es: 'Funda' } });
    expect(productGift(cats, cats[0].products[0], cats[0], 'es').badgeImage).toBe('');
  });

  it('still keeps the value to itself when the offer says so', () => {
    const cats = build({ ...rule, qty: 2, showPrice: false }, undefined);
    expect(productGift(cats, cats[0].products[0], cats[0], 'es').price).toBeNull();
  });
});

describe('categoryHasGift', () => {
  const shelf = {
    id: 'shelf',
    name: 'Estantería | de pared',
    subtitle: '60 × 180 cm',
    price: 89,
    images: ['/uploads/shelf.jpg'],
  };
  const build = (categoryGift, productGiftField) => [
    {
      slug: 'tocadores',
      name: { es: 'Tocadores', en: 'Dressing tables' },
      gift: categoryGift,
      products: [
        { id: 'table', name: 'Tocador', price: 239, gift: productGiftField },
        { id: 'table-2', name: 'Tocador', price: 300 },
      ],
    },
    { slug: 'estanterias', name: { es: 'Estanterías', en: 'Shelves' }, products: [shelf] },
  ];

  it('marks a collection whose rule gives something away', () => {
    const cats = build({ source: 'catalog', productId: 'shelf' }, undefined);
    expect(categoryHasGift(cats, cats[0])).toBe(true);
  });

  // A gift is as often set on one piece as on a whole collection, and the menu
  // has to say so either way.
  it('marks a collection where a single product carries its own gift', () => {
    const cats = build(undefined, { mode: 'own', source: 'catalog', productId: 'shelf' });
    expect(categoryHasGift(cats, cats[0])).toBe(true);
  });

  it('leaves a collection with nothing on offer unmarked', () => {
    const cats = build(undefined, undefined);
    expect(categoryHasGift(cats, cats[0])).toBe(false);
    expect(categoryHasGift(cats, cats[1])).toBe(false);
  });

  // Everything that silences the offer has to silence the marker with it,
  // which is why this asks productGift rather than reading the field.
  it('stops marking a collection once its gift is sold out', () => {
    const cats = build({ source: 'catalog', productId: 'shelf' }, undefined);
    cats[1].products[0] = { ...shelf, inStock: false };
    expect(categoryHasGift(cats, cats[0])).toBe(false);
  });

  it('stops marking a collection whose only offer was switched off', () => {
    const cats = build(undefined, { mode: 'off' });
    expect(categoryHasGift(cats, cats[0])).toBe(false);
  });

  it('survives a category with no products', () => {
    expect(categoryHasGift([], { slug: 'empty' })).toBe(false);
    expect(categoryHasGift([], undefined)).toBe(false);
  });
});

describe('offProductTarget', () => {
  const sections = (espejos = 'public') => [
    { slug: 'espejos', visibility: espejos, products: [] },
    { slug: 'tocadores', products: [] },
  ];

  it('sends a mirror and a dressing table to the open section of their kind', () => {
    expect(offProductTarget(sections(), { name: 'Espejo | Arqueado' })).toBe('espejos');
    expect(offProductTarget(sections(), { name: 'Tocador | Hollywood' })).toBe('tocadores');
  });

  it('reads only the first word of the name, whatever its case and accents', () => {
    expect(offProductTarget(sections(), { name: '  ESPÉJO grande' })).toBe('espejos');
    expect(offProductTarget(sections(), { name: 'Consola con espejo | Blanca' })).toBe(
      CATALOG_SLUG,
    );
  });

  it('sends every other kind, and a kind whose section is not public, to the catalogue', () => {
    expect(offProductTarget(sections(), { name: 'Estantería | Gris' })).toBe('catalogo');
    expect(offProductTarget(sections(), {})).toBe('catalogo');
    expect(offProductTarget(sections('unlisted'), { name: 'Espejo | LED' })).toBe('catalogo');
    expect(offProductTarget(sections('off'), { name: 'Espejo | LED' })).toBe('catalogo');
    expect(offProductTarget(null, { name: 'Espejo | LED' })).toBe('catalogo');
  });
});
