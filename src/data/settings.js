// Site-wide settings (hero image, text overrides, …) editable from /admin and
// persisted in Netlify Blobs. This module holds the bundled default — the single
// source of truth shared with the Netlify function — used for the instant first
// paint and as an offline/empty fallback. The pure merge helper fills/sanitises.

import defaultSettingsData from './settings.default.json';

/** The bundled default settings (instant first paint + fallback). */
export const defaultSettings = defaultSettingsData;

/** Max curated picks kept for the homepage "Featured" section. */
const MAX_FEATURED = 12;
const MAX_HOME_CATALOG_ORDER = 2000;

/** Max screenshots/clips kept in the reviews wall. */
const MAX_REVIEWS = 200;

/**
 * The reviews wall: an ordered list of `{ image }` or `{ video }` items —
 * screenshots of real WhatsApp/Instagram messages and customer clips, nothing
 * more. There is deliberately no rating, no product link and no caption: the
 * screenshot *is* the review, and inventing structured fields around it would
 * only be structure nobody fills in.
 *
 * A video's poster frame isn't stored — it's derived from the video's own path
 * (see posterFor), so the two can never drift apart.
 */
function sanitizeReviews(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  const seen = new Set();
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const image = typeof item.image === 'string' ? item.image.trim() : '';
    const video = typeof item.video === 'string' ? item.video.trim() : '';
    // A row with neither is empty; one with both is ambiguous — video wins,
    // since that's the richer medium and the image would just be its poster.
    if (!image && !video) continue;
    const key = video || image;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(video ? { video } : { image });
    if (out.length >= MAX_REVIEWS) break;
  }
  return out;
}

/** Настройки хранят `{ image }` / `{ video }`; лайтбокс ждёт `{ type, src }`. */
export function toLightboxItems(reviews) {
  return (reviews ?? []).map((r) =>
    r.video ? { type: 'video', src: r.video } : { type: 'image', src: r.image },
  );
}

/**
 * Poster frame for a review clip: `/uploads/abc.mp4` → `/uploads/abc_poster.jpg`.
 * Derived rather than stored so a re-upload can never leave a stale poster
 * pointing at the wrong clip. The server generates the file during the rebuild
 * sweep; until then the tile simply renders without one.
 */
export function posterFor(videoSrc) {
  if (typeof videoSrc !== 'string' || !videoSrc.startsWith('/uploads/')) return '';
  return videoSrc.replace(/\.[^.]+$/, '_poster.jpg');
}

/** Keep an ordered, de-duped list of product-id strings (capped). */
function sanitizeIdList(input, limit) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const out = [];
  for (const id of input) {
    if (typeof id !== 'string') continue;
    const trimmed = id.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= limit) break;
  }
  return out;
}

const sanitizeFeatured = (input) => sanitizeIdList(input, MAX_FEATURED);
const sanitizeHomeCatalogOrder = (input) => sanitizeIdList(input, MAX_HOME_CATALOG_ORDER);

/**
 * Featured cards for the home section: ordered list of `{ productId, cover, video }`.
 * A `productId` is required (the card links to it and shows its name/price); cover
 * and video are optional `/uploads/…` paths. Capped to MAX_FEATURED.
 */
function sanitizeFeaturedCards(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const card of input) {
    if (!card || typeof card !== 'object') continue;
    const productId = typeof card.productId === 'string' ? card.productId.trim() : '';
    if (!productId) continue;
    const cover = typeof card.cover === 'string' ? card.cover.trim() : '';
    const video = typeof card.video === 'string' ? card.video.trim() : '';
    out.push({ productId, cover, video });
    if (out.length >= MAX_FEATURED) break;
  }
  return out;
}

/** Keep only non-empty string overrides, grouped by language. */
function sanitizeTexts(texts) {
  const out = { es: {}, en: {} };
  for (const lang of ['es', 'en']) {
    const map = texts?.[lang];
    if (map && typeof map === 'object') {
      for (const [key, value] of Object.entries(map)) {
        if (typeof value === 'string' && value.trim()) out[lang][key] = value;
      }
    }
  }
  return out;
}

/**
 * Fill any missing fields from the defaults so callers always get a complete,
 * usable settings object. An empty `hero.image` falls back to the default image;
 * `featured` is an ordered list of product ids (empty → auto-curated on the home
 * page); `texts` is a sparse map of UI-copy overrides (empty → use the code default).
 */
function sanitizeContact(c) {
  const def = defaultSettings.contact;
  const str = (v, fb) => (typeof v === 'string' ? v.trim() : fb);
  return {
    instagram: str(c?.instagram, def.instagram),
    tiktok: str(c?.tiktok, def.tiktok),
    whatsapp: str(c?.whatsapp, def.whatsapp),
    phone: str(c?.phone, def.phone),
    email: str(c?.email, def.email),
  };
}

function sanitizeWhatsappMessage(input) {
  // Each part is on unless explicitly switched off: a row saved before its
  // switch existed keeps sending it.
  return {
    prefill: input?.prefill !== false,
    link: input?.link !== false,
    gifts: input?.gifts !== false,
    bulbs: input?.bulbs !== false,
  };
}

function sanitizeHomeNavigation(input) {
  return {
    catalogScroll: input?.catalogScroll === true,
    contactsScroll: input?.contactsScroll === true,
  };
}

/** Site-wide social/SEO preview (default OG image + share title/description). */
function sanitizeSeo(seo) {
  const def = defaultSettings.seo;
  const str = (v, fb) => (typeof v === 'string' ? v.trim() : fb);
  return {
    image: str(seo?.image, def.image),
    title: str(seo?.title, def.title),
    description: str(seo?.description, def.description),
  };
}

/**
 * On/off switches for whole sections of the site (see BLOCKS). Anything that
 * isn't an explicit `false` stays on, so a settings object saved before a switch
 * existed never blanks the section it controls.
 *
 * The home "Featured" carousel has one switch per layout: `featured` for phones
 * (the key predates the split, so saved settings keep meaning the same) and
 * `featuredDesktop` for md+ screens. The desktop one is opt-in — the section
 * used to be phone-only, and a missing key must not suddenly show it on desktop.
 */
export const BLOCKS = [
  'featured',
  'featuredDesktop',
  'homeCatalog',
  'homeCatalogDesktop',
  'collections',
  'heroPromo',
  'heroCountdown',
  'reviews',
  'reviewsHome',
];

/** Blocks that stay off unless explicitly switched on (see above). */
export const BLOCKS_OFF_BY_DEFAULT = ['featuredDesktop'];

/**
 * Where the home «Избранное» carousel shows, by the rules above: on phones
 * unless switched off, on md+ screens only once switched on. One reading for
 * the page and for the admin that describes it.
 */
export function featuredLayouts(blocks) {
  return { mobile: blocks?.featured !== false, desktop: blocks?.featuredDesktop === true };
}

/** The home product catalog was visible on both layouts before the split. */
export function homeCatalogLayouts(blocks) {
  return { mobile: blocks?.homeCatalog !== false, desktop: blocks?.homeCatalogDesktop !== false };
}

function sanitizeBlocks(blocks) {
  const out = {};
  for (const key of BLOCKS) {
    out[key] = BLOCKS_OFF_BY_DEFAULT.includes(key)
      ? blocks?.[key] === true
      : blocks?.[key] !== false;
  }
  return out;
}

/**
 * Фоновая музыка сайта (до 7 января вместе с рождественским оформлением).
 * `src` — путь к /uploads/…; пустая строка значит «трек убран», и тогда она
 * не подменяется трековым умолчанием. Громкость — целые проценты 0–100.
 * Зеркало sanitizeMusic в server/settings.js: поле, которого нет там, сервер
 * молча выбросит при сохранении.
 */
export function sanitizeMusic(m) {
  const def = defaultSettings.music || {};
  const volume = Number(m?.volume);
  return {
    enabled: typeof m?.enabled === 'boolean' ? m.enabled : def.enabled !== false,
    src: typeof m?.src === 'string' ? m.src.trim() : def.src || '',
    volume: Number.isFinite(volume)
      ? Math.min(100, Math.max(0, Math.round(volume)))
      : (def.volume ?? 40),
    loop: typeof m?.loop === 'boolean' ? m.loop : def.loop !== false,
  };
}

/**
 * The hero countdown (see src/data/countdown.js). Its on/off switch is the
 * `heroCountdown` block; this is where it counts to, on Madrid's clock:
 * `daily` — every day until `time` ("HH:MM", 00:00 = midnight); `until` — once,
 * until `until` ("YYYY-MM-DDTHH:MM"), after which the timer leaves the page.
 * Mirror of sanitizeCountdown in server/settings.js.
 */
export function sanitizeCountdown(c) {
  const def = defaultSettings.countdown || {};
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  const dateTime = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
  const pick = (v, re, fb) => (typeof v === 'string' && re.test(v.trim()) ? v.trim() : fb);
  return {
    mode:
      c?.mode === 'until' || c?.mode === 'daily'
        ? c.mode
        : def.mode === 'until'
          ? 'until'
          : 'daily',
    time: pick(c?.time, time, pick(def.time, time, '00:00')),
    until: c?.until === '' ? '' : pick(c?.until, dateTime, pick(def.until, dateTime, '')),
  };
}

/**
 * The gift offer in the Christmas hero («¡Su tocador viene con regalo!» and the
 * owner's stamp on the photo). `enabled` is the switch in /admin; `until` is
 * "YYYY-MM-DDTHH:MM" on Madrid's clock: its date is printed in the gold frame,
 * and past it the offer leaves the page by itself. An empty `until` means no
 * date, no frame and no end. `productId` — the piece given free with every
 * listed product of the `category` (slug) while the offer runs, on top of the
 * gift the product has of its own (see productGift); empty — none.
 * Mirror of sanitizeGiftPromo in server/settings.js.
 */
export function sanitizeGiftPromo(g) {
  const def = defaultSettings.giftPromo || {};
  const dateTime = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
  const pick = (v, fb) => (typeof v === 'string' && dateTime.test(v.trim()) ? v.trim() : fb);
  const text = (v, fb) => (typeof v === 'string' ? v.trim().slice(0, 200) : fb);
  return {
    enabled: typeof g?.enabled === 'boolean' ? g.enabled : def.enabled === true,
    until: g?.until === '' ? '' : pick(g?.until, pick(def.until, '')),
    productId: text(g?.productId, text(def.productId, '')),
    category: text(g?.category, text(def.category, '')),
    // The picture the mark on a product photo shows for the piece (see
    // productGift); empty — the piece's own first photo.
    badgeImage: text(g?.badgeImage, text(def.badgeImage, '')),
  };
}

function cleanUrl(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** A saved switch, or `fallback` when it was never saved. */
function onOff(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

export function mergeSettings(input) {
  const image = input?.hero?.image;
  const imageMobile = input?.hero?.imageMobile;
  const video = input?.hero?.video;
  return {
    hero: {
      image: typeof image === 'string' && image.trim() ? image.trim() : defaultSettings.hero.image,
      imageMobile: typeof imageMobile === 'string' ? imageMobile.trim() : '',
      video: typeof video === 'string' ? video.trim() : '',
      // The owner's own banner in place of the whole first screen, phones and
      // wider screens switched apart: no headline, wash or button over it, and
      // no season hero either (see Home.jsx). Settings saved while it was one
      // switch (`imageOnly`) keep it on for both.
      imageOnlyMobile: onOff(input?.hero?.imageOnlyMobile, input?.hero?.imageOnly === true),
      imageOnlyDesktop: onOff(input?.hero?.imageOnlyDesktop, input?.hero?.imageOnly === true),
    },
    blackFridayHero: {
      image:
        typeof input?.blackFridayHero?.image === 'string' && input.blackFridayHero.image.trim()
          ? input.blackFridayHero.image.trim()
          : defaultSettings.blackFridayHero.image,
      imageMobile:
        typeof input?.blackFridayHero?.imageMobile === 'string'
          ? input.blackFridayHero.imageMobile.trim()
          : '',
    },
    // The photo of the dressing table in the Christmas hero. Empty keeps the
    // picture the look was drawn with (see ChristmasHero).
    navidadHero: {
      image: cleanUrl(input?.navidadHero?.image),
      imageMobile: cleanUrl(input?.navidadHero?.imageMobile),
    },
    featured: sanitizeFeatured(input?.featured),
    featuredCards: sanitizeFeaturedCards(input?.featuredCards),
    homeCatalogOrder: sanitizeHomeCatalogOrder(input?.homeCatalogOrder),
    homeNavigation: sanitizeHomeNavigation(input?.homeNavigation),
    whatsappMessage: sanitizeWhatsappMessage(input?.whatsappMessage),
    reviews: sanitizeReviews(input?.reviews),
    texts: sanitizeTexts(input?.texts),
    contact: sanitizeContact(input?.contact),
    seo: sanitizeSeo(input?.seo),
    blocks: sanitizeBlocks(input?.blocks),
    music: sanitizeMusic(input?.music),
    countdown: sanitizeCountdown(input?.countdown),
    giftPromo: sanitizeGiftPromo(input?.giftPromo),
  };
}
