// Visits, their pages and the reservation's three steps, reported to our own
// server for /admin «Статистика»: the product page's «¡RESERVE AHORA!», the
// WhatsApp button and the form's «Confirmar pedido». The ad platforms see the
// same steps through track.js; this is the record that does not depend on
// their cookies or their sampling.
//
// A visit is this browser tab: a random key in sessionStorage, gone when the
// tab closes — no cookie, nothing that outlives the visit. The server adds
// the time and the country, and keeps no IP (server/stats.js).

import { OWN_DOMAINS } from '../data/site.js';
import { readAttribution } from './attribution.js';

export const CLICK_ENDPOINT = '/api/stats/click';
export const VISIT_ENDPOINT = '/api/stats/visit';
export const PAGE_ENDPOINT = '/api/stats/page';
const VISIT_KEY = 'mm_visit';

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
  { storage, referrer = document.referrer, url = window.location.href, dev = IS_DEV } = {},
) {
  if (dev) return;
  const store = sessionStore(storage);
  if (!store) return;
  try {
    const key = store.getItem(VISIT_KEY);
    if (key) {
      send(PAGE_ENDPOINT, { key, path });
      return;
    }
    const fresh = newKey();
    store.setItem(VISIT_KEY, fresh);
    send(VISIT_ENDPOINT, {
      key: fresh,
      path,
      source: visitSource(referrer),
      attribution: landingAttribution(url, referrer),
    });
  } catch {
    /* storage full or refused */
  }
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
