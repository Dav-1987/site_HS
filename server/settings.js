// Site-settings data access — port of netlify/functions/_shared/settings.mts
// Replaced @netlify/blobs → PostgreSQL site_settings table

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import pool from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultSettings = JSON.parse(
  readFileSync(join(__dirname, '../src/data/settings.default.json'), 'utf8'),
);

const MAX_TEXT_LEN = 4000;
const MAX_FEATURED = 12;
const MAX_HOME_CATALOG_ORDER = 2000;
const MAX_REVIEWS = 200;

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

function sanitizeFeaturedCards(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const card of input) {
    if (!card || typeof card !== 'object') continue;
    const productId = typeof card.productId === 'string' ? card.productId.trim() : '';
    if (!productId) continue;
    const cover = typeof card.cover === 'string' ? card.cover.trim().slice(0, MAX_TEXT_LEN) : '';
    const video = typeof card.video === 'string' ? card.video.trim().slice(0, MAX_TEXT_LEN) : '';
    out.push({ productId: productId.slice(0, MAX_TEXT_LEN), cover, video });
    if (out.length >= MAX_FEATURED) break;
  }
  return out;
}

function sanitizeTexts(texts) {
  const out = { es: {}, en: {} };
  for (const lang of ['es', 'en']) {
    const map = texts?.[lang];
    if (map && typeof map === 'object') {
      for (const [key, value] of Object.entries(map)) {
        if (typeof value === 'string' && value.trim()) {
          out[lang][key] = value.slice(0, MAX_TEXT_LEN);
        }
      }
    }
  }
  return out;
}

function sanitizeContact(c) {
  const def = defaultSettings.contact || {};
  const str = (v, fb = '') => (typeof v === 'string' ? v.trim().slice(0, MAX_TEXT_LEN) : fb);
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

function sanitizeSeo(seo) {
  const def = defaultSettings.seo || {};
  const str = (v, fb = '') => (typeof v === 'string' ? v.trim().slice(0, MAX_TEXT_LEN) : fb);
  return {
    image: str(seo?.image, def.image),
    title: str(seo?.title, def.title),
    description: str(seo?.description, def.description),
  };
}

// On/off switches for whole sections of the site. Mirrors BLOCKS in
// src/data/settings.js — anything that isn't an explicit `false` stays on, so a
// settings row written before a switch existed never blanks its section.
// `featuredDesktop` is the exception: opt-in, so the Featured carousel stays
// phone-only until it is switched on (see BLOCKS_OFF_BY_DEFAULT there).
const BLOCKS = [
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
const BLOCKS_OFF_BY_DEFAULT = ['featuredDesktop'];

function sanitizeBlocks(blocks) {
  const out = {};
  for (const key of BLOCKS) {
    out[key] = BLOCKS_OFF_BY_DEFAULT.includes(key)
      ? blocks?.[key] === true
      : blocks?.[key] !== false;
  }
  return out;
}

// The reviews wall: ordered `{ image }` / `{ video }` items and nothing else.
// Mirrors sanitizeReviews in src/data/settings.js — the two must agree, or a
// field the client sends is silently dropped on save.
function sanitizeReviews(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  const seen = new Set();
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const image = typeof item.image === 'string' ? item.image.trim().slice(0, MAX_TEXT_LEN) : '';
    const video = typeof item.video === 'string' ? item.video.trim().slice(0, MAX_TEXT_LEN) : '';
    if (!image && !video) continue;
    const key = video || image;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(video ? { video } : { image });
    if (out.length >= MAX_REVIEWS) break;
  }
  return out;
}

// Background music. Mirrors sanitizeMusic in src/data/settings.js — the two
// must agree, or a field the admin sends is silently dropped on save.
function sanitizeMusic(m) {
  const def = defaultSettings.music || {};
  const volume = Number(m?.volume);
  return {
    enabled: typeof m?.enabled === 'boolean' ? m.enabled : def.enabled !== false,
    src: typeof m?.src === 'string' ? m.src.trim().slice(0, MAX_TEXT_LEN) : def.src || '',
    volume: Number.isFinite(volume)
      ? Math.min(100, Math.max(0, Math.round(volume)))
      : (def.volume ?? 40),
    loop: typeof m?.loop === 'boolean' ? m.loop : def.loop !== false,
  };
}

// The hero countdown's target. Mirrors sanitizeCountdown in
// src/data/settings.js — the two must agree, or a field the admin sends is
// silently dropped on save.
function sanitizeCountdown(c) {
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

// The gift offer in the Christmas hero. Mirrors sanitizeGiftPromo in
// src/data/settings.js — the two must agree, or a field the admin sends is
// silently dropped on save.
function sanitizeGiftPromo(g) {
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

export async function readSettings() {
  const { rows } = await pool.query("SELECT value FROM site_settings WHERE key = 'settings'");
  return mergeSettings(rows[0]?.value ?? null);
}

export async function writeSettings(input) {
  const next = mergeSettings(input);
  await pool.query(
    `INSERT INTO site_settings (key, value) VALUES ('settings', $1::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [JSON.stringify(next)],
  );
  return next;
}
