// The gift offer in the Christmas hero (settings.giftPromo, see
// sanitizeGiftPromo): when it shows and the date printed in its gold frame.

import { countdownSeconds, parseDateTime } from './countdown.js';

const LOCALES = { es: 'es-ES', en: 'en-GB' };

/**
 * The day the offer ends, for the frame: "2026-12-20T23:59" → "20 DE
 * DICIEMBRE" (es) or "20 DECEMBER" (en). Read from the setting, not from the
 * clock, so the page built hours earlier prints the same words. '' without a
 * date.
 */
export function giftPromoDate(until, lang = 'es') {
  const parts = parseDateTime(until);
  if (!parts) return '';
  const [year, month, day] = parts;
  return new Intl.DateTimeFormat(LOCALES[lang] || LOCALES.es, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
    .format(new Date(Date.UTC(year, month - 1, day)))
    .toUpperCase();
}

/** Whether the end date set in /admin is already behind Madrid's clock. */
export function giftPromoOver(until, now = Date.now()) {
  return Boolean(parseDateTime(until)) && countdownSeconds({ mode: 'until', until }, now) === 0;
}

/** Milliseconds until the end date set in /admin; 0 once it is behind. */
export function giftPromoLeft(until, now = Date.now()) {
  return countdownSeconds({ mode: 'until', until }, now) * 1000;
}

/**
 * The offer as it stands at `now`: the settings when it is switched on and its
 * end date is not behind, null otherwise. What productGift() and friends take
 * as their `promo`. On the page it goes through useActiveGiftPromo instead,
 * which holds the clock back until the static page has been taken over.
 */
export function activeGiftPromo(promo, now = Date.now()) {
  if (!promo?.enabled) return null;
  return giftPromoOver(promo.until, now) ? null : promo;
}
