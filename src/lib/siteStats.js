// Visits, their pages and the reservation's three steps, reported to our own
// server for /admin «Статистика»: the product page's «¡RESERVE AHORA!», the
// WhatsApp button and the form's «Confirmar pedido». The ad platforms see the
// same steps through track.js; this is the record that does not depend on
// their cookies or their sampling.
//
// A visit is this browser tab: a random key in sessionStorage, gone when the
// tab closes. A second random id in localStorage stays with the browser, so
// the server can tell a first visit from a third. The tab counts the time it
// is on screen and reports it with each further page and as it leaves the
// screen. The server adds the time and the country, and keeps no IP
// (server/stats.js).

import { OWN_DOMAINS } from '../data/site.js';
import { readAttribution } from './attribution.js';

export const CLICK_ENDPOINT = '/api/stats/click';
export const VISIT_ENDPOINT = '/api/stats/visit';
export const PAGE_ENDPOINT = '/api/stats/page';
export const TIME_ENDPOINT = '/api/stats/time';
const VISIT_KEY = 'mm_visit';
const SHOWN_KEY = 'mm_visit_ms';
const VISITOR_KEY = 'mm_visitor';
// A page left on screen while its reader is away stops counting here.
const MAX_STRETCH_MS = 30 * 60 * 1000;
// When this tab's current stretch on screen began; null while it is hidden.
let shownSince = null;

const onScreen = () => document.visibilityState !== 'hidden';

// Local dev talks to the live API (vite proxy), and a developer's visits and
// clicks are not customers'.
const IS_DEV = import.meta.env.DEV;

function send(url, body) {
  try {
    // keepalive: the request finishes even when WhatsApp or a link takes the
    // visitor off the page the moment after.
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* a stats line is never worth an error in front of a customer */
  }
}

function sessionStore(storage) {
  try {
    // Inside the try: with storage blocked, merely touching it throws.
    return storage ?? window.sessionStorage;
  } catch {
    return null;
  }
}

function newKey() {
  return (
    window.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
  );
}

/** This browser's lasting random id, made on first use; null with no storage. */
function visitorKey(storage) {
  try {
    // Inside the try, as in sessionStore.
    const store = storage ?? window.localStorage;
    let key = store.getItem(VISITOR_KEY);
    if (!key) {
      key = newKey();
      store.setItem(VISITOR_KEY, key);
    }
    return key;
  } catch {
    return null;
  }
}

/**
 * Adds the stretch on screen that is ending now to the visit's total and
 * returns it in whole seconds. A new stretch starts if the page is still shown.
 */
function countShown(store, now, shown) {
  let total = Number(store.getItem(SHOWN_KEY)) || 0;
  if (shownSince !== null) total += Math.min(Math.max(0, now - shownSince), MAX_STRETCH_MS);
  shownSince = shown ? now : null;
  store.setItem(SHOWN_KEY, String(total));
  return Math.round(total / 1000);
}

/** This tab's visit key, or null before its first page (or with no storage). */
export function currentVisitKey(storage) {
  try {
    return sessionStore(storage)?.getItem(VISIT_KEY) || null;
  } catch {
    return null;
  }
}

/**
 * Where a visit came from: the referring site's host, or '' for none, for a
 * link typed or saved, and for a move from one of the shop's own domains.
 */
export function visitSource(referrer) {
  try {
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
    return OWN_DOMAINS.includes(host) ? '' : host;
  } catch {
    return '';
  }
}

/**
 * The campaign markers of the link this visit arrived by — utm_*, gclid,
 * fbclid…, read the way the order form reads them (lib/attribution.js). This
 * visit's own, not the one the form remembers for 90 days. Null if unreadable.
 */
function landingAttribution(url, referrer) {
  try {
    const { ts: _ts, ...markers } = readAttribution({ url, referrer });
    return markers;
  } catch {
    return null;
  }
}

/**
 * Reports a page as the site shows it: the tab's first page begins a visit,
 * every later one is added to it. With no sessionStorage there is no way to
 * tell the two apart, so nothing is sent.
 */
export function recordPage(
  path,
  {
    storage,
    visitorStorage,
    referrer = document.referrer,
    url = window.location.href,
    now = Date.now(),
    shown = onScreen(),
    dev = IS_DEV,
  } = {},
) {
  if (dev) return;
  const store = sessionStore(storage);
  if (!store) return;
  try {
    const key = store.getItem(VISIT_KEY);
    if (key) {
      send(PAGE_ENDPOINT, { key, path, seconds: countShown(store, now, shown) });
      return;
    }
    const fresh = newKey();
    store.setItem(VISIT_KEY, fresh);
    store.setItem(SHOWN_KEY, '0');
    shownSince = shown ? now : null;
    const visitor = visitorKey(visitorStorage);
    send(VISIT_ENDPOINT, {
      key: fresh,
      path,
      source: visitSource(referrer),
      attribution: landingAttribution(url, referrer),
      ...(visitor ? { visitor } : null),
    });
  } catch {
    /* storage full or refused */
  }
}

/**
 * Follows the tab on and off the screen: hidden, closed or left behind for
 * another app, it reports the time it was shown. Returns the way to stop.
 */
export function watchScreenTime({ storage, dev = IS_DEV, now = Date.now } = {}) {
  if (dev) return () => {};
  const report = (shown) => {
    const store = sessionStore(storage);
    if (!store) return;
    try {
      const key = store.getItem(VISIT_KEY);
      if (!key) return;
      if (shown) {
        shownSince ??= now();
      } else if (shownSince !== null) {
        send(TIME_ENDPOINT, { key, seconds: countShown(store, now(), false) });
      }
    } catch {
      /* storage full or refused */
    }
  };
  const onChange = () => report(onScreen());
  const onHide = () => report(false);
  document.addEventListener('visibilitychange', onChange);
  // Some in-app browsers close a page without ever calling it hidden; and a
  // page brought back by «back» is shown again without a visibility change.
  window.addEventListener('pagehide', onHide);
  window.addEventListener('pageshow', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
    window.removeEventListener('pagehide', onHide);
    window.removeEventListener('pageshow', onChange);
  };
}

/**
 * `kind` is 'reserve' | 'whatsapp' | 'confirm'; a confirm also says how it
 * ended: 'invalid' (fields missing or wrong), 'sent' or 'error'. Fire and
 * forget: never awaited, never throws.
 */
export function recordClick(kind, productId, outcome, { storage, dev = IS_DEV } = {}) {
  if (dev) return;
  const visitKey = currentVisitKey(storage);
  send(CLICK_ENDPOINT, {
    kind,
    productId,
    ...(outcome ? { outcome } : null),
    ...(visitKey ? { visitKey } : null),
  });
}
