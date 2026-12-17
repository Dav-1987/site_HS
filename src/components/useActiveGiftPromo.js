import { useSyncExternalStore } from 'react';
import { useSettings } from '../settings/SettingsContext.jsx';
import { sanitizeGiftPromo } from '../data/settings.js';
import { activeGiftPromo } from '../data/giftPromo.js';

// The clock, to the minute: the offer ends at a minute on Madrid's clock.
const MINUTE = 60_000;
const subscribe = (onChange) => {
  const timer = setInterval(onChange, MINUTE / 2);
  return () => clearInterval(timer);
};
const currentMinute = () => Math.floor(Date.now() / MINUTE);
// The static page is built hours before anyone reads it: there, and in the
// browser's first render that takes it over, time stands still at 0 — the
// offer reads as running if it is switched on. Right after, React renders
// again on the real clock, so a page opened past the end date drops it without
// the two first renders ever disagreeing.
const buildMinute = () => 0;

/**
 * The hero's gift offer (settings.giftPromo) while it runs, or null: switched
 * on and its end date not behind. What productGift() takes as `promo`.
 */
export function useActiveGiftPromo() {
  const { settings } = useSettings();
  const minute = useSyncExternalStore(subscribe, currentMinute, buildMinute);
  return activeGiftPromo(sanitizeGiftPromo(settings.giftPromo), minute * MINUTE);
}
