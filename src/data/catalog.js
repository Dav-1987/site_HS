// ============================================================
// Makeup Muebles — Catalog helpers
// The DATA now lives in catalog.default.json (single source of
// truth, shared with the Netlify function that seeds the DB).
// At runtime the live catalog comes from /api/catalog via
// CatalogContext; this file only provides the pure helpers that
// operate on whatever catalog is passed in, plus a lazy loader
// for the bundled default dataset.
// ============================================================

// Prerendering needs the default catalog synchronously (see
// entry-server.jsx) and the client only needs it as a last-resort
// offline fallback (see CatalogContext) — neither wants it in the
// critical client bundle (~40KB gzip), so it's a dynamic import,
// code-split into its own chunk and cached after the first call.
let defaultCatalogPromise;
export function loadDefaultCatalog() {
  if (!defaultCatalogPromise) {
    defaultCatalogPromise = import('./catalog.default.json').then((m) => m.default);
  }
  return defaultCatalogPromise;
}

/** Build a sized Unsplash URL from a photo id token. */
export function unsplash(id, w = 900) {
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;
}

/**
 * Resolve an `image` field to a usable src. Three formats:
 *  - /uploads/<hash>.<ext>      → nearest pre-generated WebP size (_400/_800/_1600)
 *  - an Unsplash photo id token → expanded via unsplash() (already optimized)
 *  - a full external URL        → used as-is
 */
export function resolveImage(image, w = 900) {
  if (!image) return null;
  if (image.startsWith('/uploads/')) {
    const size = w <= 400 ? 400 : w <= 900 ? 800 : 1600;
    return image.replace(/\.[^.]+$/, `_${size}.webp`);
  }
  if (image.startsWith('/')) return image;
  if (/^https?:\/\//.test(image)) return image;
  return unsplash(image, w);
}

// An uploaded photo as /api/upload names it: the content hash plus its own
// extension. GIFs get no derived files at all; anything else under /uploads/
// (a video poster, a variant) is not an original.
const UPLOADED_PHOTO = /^\/uploads\/([0-9a-f]{32})\.(?:jpe?g|png|webp|avif)$/i;

/**
 * The photo a link preview should show: for an upload, the JPEG copy the
 * server makes for exactly this (`<base>_og.jpg`, server/og-image.js) —
 * WhatsApp skips WebP and shows the site's icon instead. Anything else goes
 * through resolveImage as before.
 */
export function resolveOgImage(image) {
  const match = UPLOADED_PHOTO.exec(image ?? '');
  if (match) return `/uploads/${match[1]}_og.jpg`;
  return resolveImage(image, 1600);
}

/**
 * Unified, ordered media gallery for a product: a mix of photos and videos in
 * the exact order the admin arranged them. Each item is `{ type, src }` with
 * type `'image'` or `'video'`.
 *
 * Source of truth is `product.media`. For products saved before the unified
 * model existed, it's synthesized from the legacy `images` + single `video`
 * (+ `videoFirst`) fields so old data keeps working without a re-save.
 */
export function productMedia(product) {
  if (Array.isArray(product?.media) && product.media.length) {
    return product.media
      .filter((m) => m && typeof m.src === 'string' && m.src)
      .map((m) => ({ type: m.type === 'video' ? 'video' : 'image', src: m.src }));
  }
  // Legacy fallback: photos from `images`/`image`, plus the single `video`.
  const list = Array.isArray(product?.images) ? product.images.filter(Boolean) : [];
  const photos = (list.length ? list : product?.image ? [product.image] : []).map((src) => ({
    type: 'image',
    src,
  }));
  const video = product?.video ? [{ type: 'video', src: product.video }] : [];
  return product?.videoFirst ? [...video, ...photos] : [...photos, ...video];
}

/**
 * Ordered photo gallery (no videos) for a product. Derived from the unified
 * `media` list when present, else the legacy `images`/`image` fields. Used for
 * the catalog cover, OG image, zoom lightbox and Schema.org — all photo-only.
 */
export function productImages(product) {
  if (Array.isArray(product?.media) && product.media.length) {
    const photos = product.media
      .filter((m) => m && m.type !== 'video' && typeof m.src === 'string' && m.src)
      .map((m) => m.src);
    if (photos.length) return photos;
  }
  const list = Array.isArray(product?.images) ? product.images.filter(Boolean) : [];
  if (list.length) return list;
  return product?.image ? [product.image] : [];
}

// ─── Order perks strip ────────────────────────────────────────────────────────
//
// The three-icon row under the order button on a product page. Every variant
// shares the first two perks (delivery, installation); only the third differs,
// so each product advertises whichever claim is actually true for it — a free
// set of bulbs, built-in professional LED lighting, or plain build quality.
// The variant key is stored per product in `product.perks` (see the admin's
// ProductEditor) and names the i18n key of that third perk: `order.perk.<key>`.
export const PERK_VARIANTS = ['bulbs', 'led', 'quality'];
export const DEFAULT_PERK_VARIANT = 'quality';

/**
 * The perk variant a product advertises. Products with no variant set (and any
 * unknown value) fall back to the default, so the strip never renders a missing
 * translation key.
 */
export function productPerkVariant(product) {
  const variant = product?.perks;
  return PERK_VARIANTS.includes(variant) ? variant : DEFAULT_PERK_VARIANT;
}

/**
 * Whether the "-N%" badge is drawn in the corner of the product's photos. An
 * admin switch, on unless explicitly turned off — the badge predates the switch,
 * so a product saved without the field (and the whole legacy catalog) keeps it.
 * Turning it off leaves the struck-through old price alone: the discount still
 * reads in the price, the photo just stays clean.
 */
export function showsDiscountBadge(product) {
  return product?.showDiscountBadge !== false;
}

/**
 * Whether the "+ bulbs de regalo" badge shares the photo's corner with the
 * discount (see ProductBadge). Three states rather than two: an explicit yes or
 * no set in /admin, and — while the switch has never been touched — the answer
 * the product already gives elsewhere, its perk variant. A product whose third
 * perk is "Bombillas LED de regalo" is exactly a product the bulbs come free
 * with, so it gets the badge without anyone having to say so a second time.
 */
export function showsBulbsBadge(product) {
  const own = product?.showBulbsBadge;
  if (typeof own === 'boolean') return own;
  return productPerkVariant(product) === 'bulbs';
}

/**
 * Whether the product page says the LED bulbs come free — in either of the two
 * places it can: the third perk under the order button, or the "+ bulbs de
 * regalo" badge on the photo. The order dialog repeats the offer whenever the
 * page made it, whichever of the two did.
 */
export function hasFreeBulbs(product) {
  return productPerkVariant(product) === 'bulbs' || showsBulbsBadge(product);
}

/**
 * Whether the product can be ordered right now. An admin switch, on unless
 * explicitly turned off — the catalog predates the field, so anything saved
 * without it stays orderable.
 *
 * Deliberately separate from visibility: an out-of-stock product keeps its
 * place in every listing, its page and the sitemap. Only three things change —
 * the corner badge ("Agotado" instead of the discount, see ProductBadge), the
 * dimmed photo, and the dead order button; the Offer's availability in Product
 * schema follows from the same flag, which is what keeps the product feed and
 * the landing page telling Merchant Center the same story.
 */
export function isInStock(product) {
  return product?.inStock !== false;
}

/**
 * Discount info. `oldPrice` is the pre-discount price; it's shown struck through
 * next to the current `price` only when it is set and strictly higher. `badge`
 * additionally honours the per-product switch above, so every place that draws
 * the badge (catalog card, Featured card, product page) obeys it from one rule.
 */
export function productDiscount(product) {
  const oldPrice = Number(product?.oldPrice) || 0;
  const price = Number(product?.price) || 0;
  const onSale = oldPrice > price && price > 0;
  return {
    onSale,
    badge: onSale && showsDiscountBadge(product),
    oldPrice,
    price,
    percent: onSale ? Math.round((1 - price / oldPrice) * 100) : 0,
  };
}

// A product name may carry a display cut: everything before the bar is what a
// listing shows, the whole string is what the product page, the <title> and the
// feeds use. "Espejo | de cuerpo entero con bombillas LED y marco blanco" reads
// as "Espejo" on a card and in full everywhere the words have to earn a search
// result. The owner decides where the cut falls, because deriving it — first
// word, first comma — gets "Mesa de manicura" and "Consola con espejo" wrong.
//
// A name without a bar behaves exactly as before, so nothing has to be edited
// before it can be edited one product at a time.
const NAME_CUT = '|';

// A name is written in Spanish and, since the English pages carry their own
// URLs and hreflang, optionally again in English. `nameEn` is the second name
// rather than a `{ es, en }` pair because the Spanish one is what the feeds,
// the order notification and analytics report — those have a single language
// and asking them to pass one would be inviting the wrong one. So: no language,
// or a language the product has no name in, means Spanish.
function nameIn(product, lang) {
  if (lang === 'en') {
    const en = String(product?.nameEn ?? '').trim();
    if (en) return en;
  }
  return String(product?.name ?? '');
}

/** The whole name, bar removed — product page, <title>, feeds, schema. */
export function productFullName(product, lang) {
  return nameIn(product, lang).split(NAME_CUT).join(' ').replace(/\s+/g, ' ').trim();
}

/** The short name a listing shows: everything before the bar. */
export function productDisplayName(product, lang) {
  const [head] = nameIn(product, lang).split(NAME_CUT);
  return head.replace(/\s+/g, ' ').trim();
}

/**
 * Full human label for a product: the type word plus the dimensions that
 * actually tell two items apart ("Espejo 70 × 170 cm"). `name` alone is not
 * enough — for a whole category it is the same bare word ("Espejo "), so
 * analytics, the order notification and Product schema would all report every
 * item under one indistinguishable title. Collapses the stray whitespace that
 * admin-entered names carry.
 */
export function productLabel(product, lang) {
  return [productFullName(product, lang), product?.subtitle]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The labels that more than one product in the catalog answers to, in the given
 * language. Empty when every product is told apart by its own words.
 *
 * Exists so the product page can stop padding its <title> with the article
 * number. That was added when 50 of 124 names were the bare word "Tocador" and
 * only the reference kept the pages from reading to Google as one page
 * duplicated; now that every product has been named, the padding costs visible
 * characters in a search result and buys nothing — except for the handful of
 * pages where two products really do share a label, which today is only the two
 * English names shared between pairs the Spanish ones tell apart.
 *
 * Derived from the catalog rather than kept as a list of ids, so a duplicate
 * pasted in tomorrow gets its reference back without anyone remembering that
 * this rule exists.
 */
export function duplicateProductLabels(categories, lang) {
  const seen = new Set();
  const duplicates = new Set();
  for (const category of categories ?? []) {
    for (const product of category.products ?? []) {
      const label = productLabel(product, lang);
      if (!label) continue;
      if (seen.has(label)) duplicates.add(label);
      else seen.add(label);
    }
  }
  return duplicates;
}

// `size` is one string typed by hand in /admin, written in three shapes:
// "50 × 40 × 180 cm", "80 × 180 cm" and "Ø 70 cm". Two numbers are width and
// height; three put depth in the middle; a leading Ø is a round mirror and has
// only one.
//
// Parsed on the numbers alone rather than on the exact shape, because the field
// is typed by hand and has already been through "110 x 50 x 80cm" (latin x, no
// space before the unit) and "Ø d-70cm" — normalized away in the database, but
// the next hand-typed row is one keystroke from bringing them back, and a
// forgiving reader costs nothing.
//
// Read rather than stored as separate fields: the string is what the admin
// edits and what the subtitle shows, so a second source would be one more
// place to disagree with it.
const DIAMETER = /^\s*Ø/i;

/**
 * The dimensions of a product as labelled parts, or null when `size` holds
 * nothing recognisable — better no row than a row inventing a depth.
 * Values keep the unit: [{ key: 'width', value: '80 cm' }, …].
 */
export function productDimensions(product) {
  const raw = String(product?.size ?? '').trim();
  const numbers = raw.match(/\d+(?:[.,]\d+)?/g) ?? [];
  if (numbers.length === 0) return null;
  const value = (n) => `${n} cm`;
  if (DIAMETER.test(raw)) return [{ key: 'diameter', value: value(numbers[0]) }];
  if (numbers.length === 2) {
    return [
      { key: 'width', value: value(numbers[0]) },
      { key: 'height', value: value(numbers[1]) },
    ];
  }
  if (numbers.length === 3) {
    return [
      { key: 'width', value: value(numbers[0]) },
      { key: 'depth', value: value(numbers[1]) },
      { key: 'height', value: value(numbers[2]) },
    ];
  }
  return null;
}

/**
 * One part of a product measured on its own — "100 × 80 cm", or "Ø 70 cm" for a
 * round one. Null when the field is empty or holds no number.
 *
 * These are fields rather than lines parsed out of the description, where they
 * were typed. `size` is the piece assembled — a table 80cm high under an 80cm
 * mirror is listed as 160cm — so a part measured separately is a real second
 * measurement. Read from the description it would vanish the moment that
 * description is rewritten to sell the piece rather than to list it, which is
 * what is happening to all of them.
 */
function partSize(raw) {
  const text = String(raw ?? '').trim();
  const numbers = text.match(/\d+(?:[.,]\d+)?/g) ?? [];
  if (numbers.length === 0) return null;
  if (DIAMETER.test(text)) return `Ø ${numbers[0]} cm`;
  return `${numbers[0]} × ${numbers.at(-1)} cm`;
}

/** The mirror of a dressing table, measured on its own. 58 products have one. */
export function productMirrorSize(product) {
  return partSize(product?.mirrorSize);
}

/** The shelves a dressing table comes with, measured on their own. */
export function productShelvesSize(product) {
  return partSize(product?.shelvesSize);
}

// Google shows roughly 155 characters of a description; anything past that is
// cut mid-word and wasted. The first paragraph is written to stand alone for
// exactly this reason, which also keeps the gift line — always the last line of
// a description — out of the snippet without a filter deciding it for us.
const MAX_META_DESCRIPTION = 155;
// Below this a paragraph cannot be describing anything, and a search result
// reading "." is worse than one reading the product's own name. Fifteen
// descriptions in the catalog are a single full stop.
const MIN_META_DESCRIPTION = 20;

/**
 * The description as a search snippet: first paragraph, trimmed to whole words.
 * Falls back to the label so a product without a real description still says
 * what it is.
 */
export function productMetaDescription(product, category, lang) {
  const [first = ''] = String(productDescription(product, category, lang) ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (first.length < MIN_META_DESCRIPTION) return productLabel(product);
  if (first.length <= MAX_META_DESCRIPTION) return first;
  const cut = first.slice(0, MAX_META_DESCRIPTION);
  return `${cut.slice(0, cut.lastIndexOf(' ')).trim()}…`;
}

// Furniture-type words that prefix product names (e.g. "Tocador T-01") and
// shouldn't repeat in the "Referencia" spec row, which is meant to read as
// a bare model code. Longer phrases are listed before the words they
// contain ("Consola Con Espejo" before "Consola"/"Espejo") so they're
// stripped as a whole instead of leaving an orphaned leftover word.
const REFERENCE_STRIP_WORDS = [
  'Consola Con Espejo',
  'Mesa De Manicura',
  'Espejo Alto',
  'Estantería',
  'Tocador',
  'Espejo',
  'Comoda',
  'Consola',
];

/** Product name with the furniture-type word(s) stripped, for the "Referencia" spec row. */
export function productReference(name) {
  if (!name) return name;
  let out = name;
  for (const word of REFERENCE_STRIP_WORDS) {
    out = out.replace(new RegExp(word, 'gi'), '');
  }
  return out.replace(/\s+/g, ' ').trim();
}

// ─── Visibility ───────────────────────────────────────────────────────────────
//
// Every category and every product carries a three-state `visibility`, editable
// in /admin (and backed by a real Postgres column — see server/migrate.sql):
//
//   'public'   — listed everywhere. The default: anything with a missing or
//                unrecognised value is treated as public, so the whole catalog
//                keeps working unchanged.
//   'unlisted' — no link to it anywhere on the site (header menu, home page,
//                /catalogo, product grids, Featured, "related"), but the page
//                itself still works and stays in the sitemap and the index.
//                Meant for "take it off the shop window without losing the
//                Google ranking or breaking the links already out there".
//   'off'      — the page 404s and drops out of the sitemap and the prerender.
//                A category set to 'off' takes its products' pages with it.
//                The rows stay in the database; this is not a delete.
//
export const OTHER_MODELS_SLUG = 'otros-modelos';

// Sections that are surfaced by their own dedicated entry point instead of the
// standard category listings. "Otros Modelos" — the bucket five small
// categories were folded into — has a tile at the end of every category's
// product grid (see OtherModelsCard); putting it in the header menu, the home
// collections grid and /catalogo on top of that would only duplicate that door,
// and those grids are laid out for exactly four collections in a row.
//
// This says WHERE a section is surfaced, not WHETHER: its own `visibility`
// still decides that, and for such a section it governs the tile. 'public'
// lights the tile up, 'unlisted' takes the tile away too — leaving the page
// reachable by direct link and in Google, but with no link to it anywhere on
// the site. That is the whole point: the tile is a link like any other, so
// "hidden from listings" has to mean hidden from it as well.
const TILE_ENTRY_SLUGS = new Set([OTHER_MODELS_SLUG]);

/** True for a section whose only door is its own tile, not the category grids. */
export function isTileEntryCategory(category) {
  return TILE_ENTRY_SLUGS.has(category?.slug);
}

export const VISIBILITY = ['public', 'unlisted', 'off'];
export const DEFAULT_VISIBILITY = 'public';

/** A category's/product's visibility, with anything unknown read as the default. */
export function visibilityOf(entity) {
  return VISIBILITY.includes(entity?.visibility) ? entity.visibility : DEFAULT_VISIBILITY;
}

/** True when the category/product may appear in a listing (i.e. it is public). */
export function isListed(entity) {
  return visibilityOf(entity) === 'public';
}

/**
 * True when the category/product is off the site entirely: no page of its own,
 * its address answered by a redirect (see offProductTarget below).
 */
export function isOff(entity) {
  return visibilityOf(entity) === 'off';
}

// Where the visitors of a switched-off product are sent: the server 301s its
// old address there (server/redirects.js) and the admin names the place beside
// the product's link, so both read this one rule. By the first word of the
// name ("Espejo | Arqueado…" → espejo), to the open section of that kind of
// furniture; every other kind — and these too while their section is not
// public — to the catalogue.
export const OFF_PRODUCT_SECTIONS = new Map([
  ['espejo', 'espejos'],
  ['tocador', 'tocadores'],
]);
export const CATALOG_SLUG = 'catalogo';

/**
 * First word of a product's Spanish name, lower-case and without accents —
 * what kind of furniture it is ("Estantería | blanca" → "estanteria"), whichever
 * section it sits in.
 */
export function productKind(product) {
  const [word = ''] = productDisplayName(product).split(/\s+/);
  return word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** The slug a switched-off product's address leads to: a public section, or 'catalogo'. */
export function offProductTarget(categories, product) {
  const slug = OFF_PRODUCT_SECTIONS.get(productKind(product));
  const section = slug ? (categories ?? []).find((c) => c?.slug === slug) : null;
  return section && isListed(section) ? slug : CATALOG_SLUG;
}

/**
 * True for categories that must never appear in a category listing — either
 * because they are not public, or because they are surfaced by their own tile
 * instead (see TILE_ENTRY_SLUGS).
 */
export function isHiddenCategory(category) {
  return !isListed(category) || isTileEntryCategory(category);
}

/** The categories a visitor may see listed. */
export function visibleCategories(categories) {
  return categories.filter((c) => !isHiddenCategory(c));
}

/** A category's products minus the ones hidden from listings. */
export function listedProducts(category) {
  return (category?.products ?? []).filter(isListed);
}

/**
 * The catalog with everything switched off removed — off categories entirely,
 * and off products from the categories that remain. Applied once at the edge
 * (see CatalogContext), so nothing downstream can resolve a slug or product id
 * that is supposed to 404, and every route/lookup/listing agrees on it.
 */
export function liveCatalog(categories) {
  return (categories ?? [])
    .filter((c) => !isOff(c))
    .map((c) => {
      const products = (c.products ?? []).filter((p) => !isOff(p));
      return products.length === (c.products ?? []).length ? c : { ...c, products };
    });
}

/** Products explicitly placed on the home catalog stay reachable when their
 * parent section is off. A product switched off individually never does. */
export function homeCatalogProducts(categories) {
  return (categories ?? []).flatMap((category) =>
    (category.products ?? [])
      .filter((product) => product.onHomeCatalog === true && isListed(product))
      .map((product) => withCategory(product, category)),
  );
}

/** Keep the curated home order; products added later follow in catalog order. */
export function orderHomeCatalogProducts(products, order) {
  if (!Array.isArray(order) || !order.length) return products;
  const positions = new Map(order.map((id, index) => [id, index]));
  return products
    .map((product, index) => ({ product, index, rank: positions.get(product.id) ?? order.length }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ product }) => product);
}

/**
 * The catalog as every listing renders it: public sections only, each without
 * the products hidden from listings — what CatalogContext calls `categories`.
 * A section keeps its identity when nothing in it is hidden.
 */
export function listingCatalog(categories) {
  return visibleCategories(liveCatalog(categories)).map((c) => {
    const products = listedProducts(c);
    return products.length === c.products.length ? c : { ...c, products };
  });
}

/** Lookup helper used by the dynamic category route. */
export function findCategory(categories, slug) {
  return categories.find((c) => c.slug === slug);
}

/** Find a product by its (globally unique) id, with its parent category. */
export function findProduct(categories, id) {
  for (const category of categories) {
    const product = category.products.find((p) => p.id === id);
    if (product) return { product, category };
  }
  return null;
}

/** Shape a product for the card grid: attach its parent category slug + name. */
function withCategory(product, category) {
  return { ...product, categorySlug: category.slug, category: category.name };
}

/**
 * Resolve a list of product ids (admin-curated, ordered) into card-ready
 * products. Missing/stale ids are skipped so the section never breaks — and so
 * are products hidden from listings: hiding a product has to take it off the
 * home page too, or the flag would do nothing where it is most visible.
 */
function resolveIds(categories, ids, { exclude } = {}) {
  const out = [];
  for (const id of ids) {
    if (exclude && id === exclude) continue;
    const found = findProduct(categories, id);
    if (found && isListed(found.product)) out.push(withCategory(found.product, found.category));
  }
  return out;
}

/**
 * Products for the homepage "Featured" section.
 *  - If `featuredIds` is a non-empty, ordered list → resolve those (admin choice).
 *  - Otherwise fall back to a curated set of signature pieces, with guards so it
 *    never throws if the catalog shape changes (admin edits, fewer items, etc.).
 */
export function computeFeatured(categories, featuredIds) {
  if (Array.isArray(featuredIds) && featuredIds.length) {
    const manual = resolveIds(categories, featuredIds);
    if (manual.length) return manual;
    // All ids were stale → fall through to the auto-curated set below.
  }

  // Auto-curation picks blind, by position — so it draws from the listed
  // collections only. A hand-picked `featuredIds` above may point anywhere.
  const visible = visibleCategories(categories);
  const picks = [
    [0, 2],
    [6, 2],
    [4, 0],
    [2, 1],
  ];
  const out = [];
  for (const [ci, pi] of picks) {
    const c = visible[ci];
    const p = listedProducts(c)[pi];
    if (c && p) out.push(withCategory(p, c));
  }
  // Fallback: take the first product of the first categories.
  if (out.length === 0) {
    for (const c of visible) {
      const p = listedProducts(c)[0];
      if (p) out.push(withCategory(p, c));
      if (out.length >= 4) break;
    }
  }
  return out;
}

/**
 * Resolve admin-curated Featured cards into card-ready items. Each input card is
 * `{ productId, cover, video }`; the output is the resolved product (shaped with
 * its category slug/name) augmented with `featuredCover` + `featuredVideo`, so it
 * slots straight into the carousel track. Cards whose `productId` is missing/stale
 * — or whose product is hidden from listings — are skipped so the section never
 * breaks. `cover` falls back to the product's first photo when not set.
 */
export function resolveFeaturedCards(categories, cards) {
  if (!Array.isArray(cards)) return [];
  const out = [];
  for (const card of cards) {
    if (!card || typeof card !== 'object') continue;
    const found = findProduct(categories, card.productId);
    if (!found || !isListed(found.product)) continue;
    const product = withCategory(found.product, found.category);
    const cover = card.cover || productImages(found.product)[0] || '';
    out.push({ ...product, featuredCover: cover, featuredVideo: card.video || '' });
  }
  return out;
}

/**
 * Products for a product page's "You may also like" block.
 *  - If the product has a non-empty `related` id list → resolve those (admin
 *    choice), excluding the product itself.
 *  - Otherwise fall back to other products from the same category.
 * Hidden categories are off-limits throughout: their products never surface
 * here, and a product that lives in one gets a spread of the visible catalog
 * instead of its own (equally hidden) siblings.
 * Always capped to `limit` to keep the grid to a single row.
 */
export function computeRelated(categories, product, category, relatedIds, limit = 4) {
  const visible = visibleCategories(categories);

  if (Array.isArray(relatedIds) && relatedIds.length) {
    const manual = resolveIds(visible, relatedIds, { exclude: product.id }).slice(0, limit);
    if (manual.length) return manual;
    // All ids were stale or hidden → fall through to the defaults below.
  }

  if (isHiddenCategory(category)) {
    // One piece per visible collection — a way back into the main catalog.
    return visible
      .map((c) => {
        const p = listedProducts(c).find((x) => x.id !== product.id);
        return p ? withCategory(p, c) : null;
      })
      .filter(Boolean)
      .slice(0, limit);
  }

  return listedProducts(category)
    .filter((p) => p.id !== product.id)
    .slice(0, limit)
    .map((p) => withCategory(p, category));
}

// ─── Gift with purchase ───────────────────────────────────────────────────────
//
// A product can come with something free — most often another piece from the
// catalog: buy the dressing table, the shelf comes with it. The offer is
// written once on the category and inherited by every product in it, because
// that is how a campaign is actually run; a single product can override it with
// a gift of its own, or opt out entirely.
//
// Two sources. `catalog` points at another product by id and takes everything
// from it — name, dimensions, photo, price — so the offer keeps agreeing with
// the catalog when that product is renamed or re-shot. `custom` is for a gift
// the shop does not sell as a product (a cover, a set of bulbs): its name is
// typed by hand in both languages, its dimensions in one field, since the
// numbers are the same in either.
//
// More than one of the same thing can be given — two shelves with a dressing
// table — and that is a count on the offer rather than a second offer: it is
// the same piece, the same photo and the same page either way.
//
// Deliberately a field rather than a line in `description`: Merchant Center
// forbids promotional text there, which is why server/feed.js already has to
// strip a free-bulbs line out of 56 descriptions on the way into the feed. A
// field of its own is text the feed never sees in the first place.
export const GIFT_MODES = ['inherit', 'own', 'off'];
export const DEFAULT_GIFT_MODE = 'inherit';
export const GIFT_SOURCES = ['catalog', 'custom'];
export const DEFAULT_GIFT_SOURCE = 'catalog';

/**
 * How many of the gift come with the piece.
 *
 * Anything that is not a whole number above one reads as one: the field is
 * optional in /admin, and an offer with nothing written in it has always meant
 * a single piece. One is also the count the site never says out loud — writing
 * "1 ×" in front of every gift would be noise on the ninety-nine offers that
 * are one of something.
 */
export function giftQty(spec) {
  const n = Math.floor(Number(spec?.qty));
  return Number.isFinite(n) && n > 1 ? n : 1;
}

/**
 * The photo the mark in the corner of the product's own photo shows.
 *
 * Falls back to the gift's cover, which is what it has always been. The
 * override exists because that mark is the size of a thumbnail: a shelf shot
 * for its own page — the whole piece, in a room — is unreadable that small, and
 * a close-up that reads there is not the photo its own page wants. So the shop
 * can give the mark its own crop without touching the gallery behind it.
 */
function badgeImageOf(spec, cover) {
  const own = typeof spec?.badgeImage === 'string' ? spec.badgeImage.trim() : '';
  return own || cover;
}

// "2 × Estantería". The separator is the same × the site writes dimensions
// with, which is why the count needs neither a translation nor a plural of the
// noun behind it — "2 uds." and "2 pcs" would need both.
const withCount = (qty, text) => (qty > 1 ? `${qty} × ${text}` : text);

/** The offer that applies to a product: its own, its category's, or none. */
function giftSpec(product, category) {
  const own = product?.gift;
  const mode = GIFT_MODES.includes(own?.mode) ? own.mode : DEFAULT_GIFT_MODE;
  if (mode === 'off') return null;
  if (mode === 'own') return own ?? null;
  return category?.gift ?? null;
}

/**
 * The gift a product ships with, resolved for display — or null when there is
 * nothing to show.
 *
 * `categories` must be the whole live catalog: the gift product is found in it
 * by id. A gift that is not sold on its own belongs at `unlisted` rather than
 * `off` — unlisted keeps it out of every listing but leaves the record and its
 * page in place, which is what this lookup and the "valor" price both need. An
 * `off` product is stripped from the catalog before it reaches here, so its
 * gift quietly stops being advertised; that is the safe direction to fail in.
 *
 * Returns `{ name, shortName, image, images, badgeImage, size, href, qty,
 * price }`. `name`
 * carries the dimensions, `shortName` does not: the line under the price has
 * room to say which shelf, the inset in the corner of a photo does not, and at
 * that size "40 × 40 × 170 cm" is unreadable anyway. `image` is the cover and
 * `images` every photo — the dialog opened from the mark needs all of them.
 * `badgeImage` is what that mark itself shows: the offer's own crop where it
 * has one, the cover where it does not. `size` is the dimensions on their own, for the dialog to label them.
 * `href` is the Spanish path, for LocalizedLink to localize, and is null for a
 * custom gift — it has no page. `price` is null unless the offer is set to show
 * it, which is the one rule both sources share.
 *
 * `qty` is how many come with the piece, and both names already carry it —
 * "2 × Estantería 60 × 180 cm" — so every surface showing the offer says how
 * many without being asked, the order notification staff pack from included.
 * The count is left out at one, which is what an offer with nothing written in
 * it means; `price` is multiplied by it, since that is what is given away.
 *
 * `promo` is the gift offer running in the hero (settings.giftPromo, already
 * checked against its end date — see activeGiftPromo): while it runs, every
 * listed product of its category comes with its piece too, on top of the gift
 * it has of its own. Two gifts come back as one offer (see combineGifts), so
 * every surface that shows one shows both without knowing there are two.
 */
export function productGift(categories, product, category, lang, promo = null) {
  const spec = giftSpec(product, category);
  const own = spec ? resolveGift(categories, product, spec, lang) : null;
  if (!inGiftPromo(product, category, promo)) return own;
  // `promo` marks an offer the hero's piece is part of: a catalog tile names
  // that piece rather than the product's usual gift (see GiftBadge).
  // The offer's own picture for the mark (settings.giftPromo.badgeImage) is
  // drawn for the piece, so it is what every product of the section shows while
  // the offer runs — one upload instead of one per product.
  const promoBadge = typeof promo.badgeImage === 'string' ? promo.badgeImage.trim() : '';
  if (spec?.productId === promo.productId && spec?.source !== 'custom') {
    if (!own) return null;
    const badgeImage = hasOwnBadge(spec) ? own.badgeImage : promoBadge || own.badgeImage;
    return { ...own, badgeImage, promo: true };
  }
  const piece = { source: 'catalog', productId: promo.productId, badgeImage: promoBadge };
  const extra = resolveGift(categories, product, piece, lang);
  if (!extra) return own;
  if (!own) return { ...extra, promo: true };
  const combined = combineGifts(extra, own, lang);
  // Without one, a crop the shop drew for this product's own offer still wins
  // over the piece's catalog cover: it was made for this very mark.
  if (!promoBadge && hasOwnBadge(spec)) combined.badgeImage = own.badgeImage;
  return { ...combined, promo: true };
}

/** Whether an offer carries its own picture for the mark, not just the cover. */
function hasOwnBadge(spec) {
  return typeof spec?.badgeImage === 'string' && spec.badgeImage.trim() !== '';
}

/**
 * Whether the hero offer covers this product: a listed product of the offer's
 * category (the pieces given away themselves are unlisted), not the piece.
 */
function inGiftPromo(product, category, promo) {
  if (!promo?.productId || !product || category?.slug !== promo.category) return false;
  return isListed(product) && product.id !== promo.productId;
}

/**
 * Two gifts as one offer: the hero's piece first (it is what the hero promises
 * and what the mark on the photo shows), then the product's own. "Espejo … y
 * 2 × Estantería …" — the names joined in a sentence, the photos one after the
 * other in the dialog, the values added up.
 */
function combineGifts(first, second, lang) {
  const and = lang === 'en' ? ' and ' : ' y ';
  const price =
    first.price != null && second.price != null
      ? Math.round((first.price + second.price) * 100) / 100
      : (first.price ?? second.price);
  return {
    name: `${first.name}${and}${second.name}`,
    shortName: `${first.shortName} + ${second.shortName}`,
    image: first.image || second.image,
    images: [...new Set([...first.images, ...second.images])],
    badgeImage: first.badgeImage || second.badgeImage,
    size: '',
    href: first.href,
    qty: first.qty,
    price,
  };
}

/** One offer resolved for display: see productGift. */
function resolveGift(categories, product, spec, lang) {
  const source = GIFT_SOURCES.includes(spec.source) ? spec.source : DEFAULT_GIFT_SOURCE;

  const qty = giftQty(spec);

  if (source === 'custom') {
    const typed = (spec.name?.[lang] || spec.name?.es || '').trim();
    const full = [typed, spec.size].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!full) return null;
    const shortName = withCount(qty, typed);
    const name = withCount(qty, full);
    // The cover stays `image` for the same reason a product keeps one beside
    // its `images`: everything that only needs one photo — the inset, an OG
    // tag — reads that field and does not have to know an array exists.
    const images = giftImages(spec);
    const price = Number(spec.price) || 0;
    return {
      name,
      shortName,
      image: images[0] || '',
      images,
      badgeImage: badgeImageOf(spec, images[0] || ''),
      size: spec.size || '',
      href: null,
      qty,
      price: giftValue(price, qty, spec.showPrice),
    };
  }

  const found = findProduct(categories ?? [], spec.productId);
  if (!found) return null;
  const { product: gift, category: giftCategory } = found;
  // Reachable by naming the product in its own category's rule, and it would
  // read as a piece given away with itself.
  if (gift.id === product?.id) return null;
  // Nothing is promised that cannot be delivered.
  if (!isInStock(gift)) return null;

  // The short name plus dimensions — the same pair that titles the gift's own
  // tile in the catalog, so the offer names it in the words the rest of the
  // site already uses for it.
  const displayName = productDisplayName(gift, lang);
  const full = [displayName, gift.subtitle].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  if (!full) return null;

  const price = Number(gift.price) || 0;
  const images = productImages(gift);
  return {
    name: withCount(qty, full),
    shortName: withCount(qty, displayName),
    image: images[0] || '',
    // Every photo of the piece, so the dialog behind the inset can show it the
    // way its own page would. Taken from the product rather than copied into
    // the offer, so re-shooting it reaches the offer with nothing to re-save.
    images,
    badgeImage: badgeImageOf(spec, images[0] || ''),
    size: gift.size || gift.subtitle || '',
    href: `/${giftCategory.slug}/${gift.id}`,
    qty,
    price: giftValue(price, qty, spec.showPrice),
  };
}

/**
 * What the gift would have cost, for the "(valor 118 €)" beside the offer.
 *
 * Multiplied by the count, because that is what the customer is being given:
 * beside "2 ×" the price of one reads as an arithmetic mistake. On unless
 * switched off, like every other per-item flag in this file, and null when
 * there is no price to show — the two sources disagree on where the number
 * comes from but not on when it is shown.
 */
function giftValue(unitPrice, qty, showPrice) {
  if (showPrice === false || !(unitPrice > 0)) return null;
  return Math.round(unitPrice * qty * 100) / 100;
}

/**
 * The photos of a gift the shop does not sell as a product.
 *
 * Reads `images` and falls back to the single `image` that offers were written
 * with before there was an array, so an offer saved a year ago still shows its
 * photo without being opened and re-saved. Deduplicated because the admin keeps
 * the cover in both fields, the way a product does.
 *
 * Exported for /admin, which has to show the shop the same list the site will
 * render — a second copy of this fallback there is exactly how the editor and
 * the page start disagreeing about an old offer.
 */
export function giftImages(spec) {
  const list = Array.isArray(spec?.images) ? spec.images : [];
  const all = [...list, spec?.image].map((s) => (typeof s === 'string' ? s.trim() : ''));
  return [...new Set(all.filter(Boolean))];
}

/**
 * Whether anything in this category comes with a gift — what the navigation
 * menu marks a collection by.
 *
 * Derived rather than stored: the shop writes the marker's wording in /admin,
 * but which collections carry it follows from the offers themselves, so a
 * marker cannot outlive the offer it advertises. The rule on the category is
 * the quick answer; without one, the products are asked one at a time, because
 * a gift is just as often set on a single piece as on a whole collection.
 *
 * Goes through productGift() rather than reading the field, so everything that
 * silences an offer silences the marker too: a gift sold out, deleted, or
 * switched off on the one product that had it.
 */
export function categoryHasGift(categories, category, promo = null) {
  for (const product of category?.products ?? []) {
    if (productGift(categories, product, category, 'es', promo)) return true;
  }
  return false;
}

/**
 * The other side of the offer: what this product is given away with, for its
 * own page to say so.
 *
 * Without it a visitor can land on the shelf, pay 89 € for it, and only later
 * find it was free with the table they were also going to buy. It doubles as
 * the way up from the gift to the piece it belongs with.
 *
 * Phrasing follows how wide the offer is. One product gives it away → name that
 * product. A whole category does (which is what a category rule means) → name
 * the category, because listing forty tables is not a sentence. Several
 * categories do → null: there is no short true way to say it, and no sentence
 * is better than a misleading one.
 *
 * Only offers a visitor could actually take are counted — a sold-out or
 * unlisted piece cannot be bought to get this one.
 */
export function giftedWith(categories, product, lang, promo = null) {
  const id = product?.id;
  if (!id) return null;
  // The hero offer gives this piece away with a whole category.
  if (promo?.productId === id) {
    const promoCategory = (categories ?? []).find((c) => c.slug === promo.category);
    if (promoCategory && !isHiddenCategory(promoCategory)) {
      return {
        name: promoCategory.name?.[lang] || promoCategory.name?.es || promoCategory.slug,
        href: `/${promoCategory.slug}`,
      };
    }
  }
  const byCategory = new Map();
  let total = 0;
  let single = null;

  for (const category of categories ?? []) {
    if (isHiddenCategory(category)) continue;
    for (const candidate of category.products ?? []) {
      if (candidate.id === id) continue;
      if (!isListed(candidate) || !isInStock(candidate)) continue;
      const spec = giftSpec(candidate, category);
      if (!spec || spec.productId !== id) continue;
      if (GIFT_SOURCES.includes(spec.source) && spec.source !== 'catalog') continue;
      total += 1;
      single = { product: candidate, category };
      byCategory.set(category.slug, category);
    }
  }

  if (total === 0) return null;
  if (total === 1) {
    return {
      name: productLabel(single.product, lang),
      href: `/${single.category.slug}/${single.product.id}`,
    };
  }
  if (byCategory.size !== 1) return null;
  const [category] = byCategory.values();
  return {
    name: category.name?.[lang] || category.name?.es || category.slug,
    href: `/${category.slug}`,
  };
}

// Deterministic templated descriptions so every product reads consistently
// and stays easy to replace with real marketing copy later.
const DESC_INTROS = {
  es: [
    'Una pieza serena que equilibra presencia y ligereza.',
    'Líneas puras y proporciones cuidadas para el día a día.',
    'Diseño atemporal pensado para acompañarte durante años.',
    'El gesto justo: funcional, silencioso y duradero.',
  ],
  en: [
    'A serene piece that balances presence and lightness.',
    'Pure lines and careful proportions for everyday life.',
    'Timeless design made to stay with you for years.',
    'The right gesture: functional, quiet and lasting.',
  ],
};

function hashIndex(str, mod) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h + str.charCodeAt(i)) % mod;
  return h;
}

/** Bilingual product description.
 *  Uses product.description[lang] if set; falls back to auto-generated text. */
export function productDescription(product, category, lang) {
  const manual = product.description?.[lang];
  if (manual && manual.trim()) return manual.trim();

  const intro = DESC_INTROS[lang][hashIndex(product.id, DESC_INTROS[lang].length)];
  const mat = product.material[lang].toLowerCase();
  const cat = category.name[lang];
  const second =
    lang === 'es'
      ? `Fabricado en ${mat}, con unas medidas de ${product.size}. Forma parte de la colección ${cat}.`
      : `Crafted in ${mat}, measuring ${product.size}. Part of the ${cat} collection.`;
  return `${intro} ${second}`;
}
