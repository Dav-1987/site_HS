import { isBlackFridayActive } from './blackFriday.js';
import { isNavidadActive } from './navidad.js';

/**
 * Which of the three home heroes is on screen at `now`. All three are always in
 * the HTML (so the static snapshot and React agree whatever the date); the
 * schedule scripts in index.html put a season class on <html> and the CSS shows
 * one hero and hides the others. Home uses this only to decide which photos to
 * fetch first: a hidden hero must not download its photo at high priority while
 * the visible one waits behind it.
 */
export function shownHomeHeroes(now = Date.now()) {
  const navidad = isNavidadActive(now);
  const blackFriday = isBlackFridayActive(now);
  return { navidad, blackFriday, regular: !navidad && !blackFriday };
}
