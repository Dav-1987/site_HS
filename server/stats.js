// /admin «Статистика»: visits to the site, the pages each one went through,
// and the reservation's three steps — the site's own record, sent by
// src/lib/siteStats.js.
//
// A visit is one browser tab on the site: the page sessionStorage first sees
// starts it, every page after is added to it, and so is every press. The tab
// holds a random key for it and forgets it when closed. The browser also keeps
// a random visitor id (localStorage), which is how a visit knows it is the
// third one from there. The tab reports how long it has been on screen. No IP,
// no name: the country is looked up from the IP when the visit begins (geo.js)
// and only its two letters are stored.

import pool from './db.js';
import { indexCatalog, pageLabel } from './visit.js';
import { describeAdDetail, describeAttribution, sanitizeAttribution } from './attribution.js';

export const CLICK_KINDS = Object.freeze(['reserve', 'whatsapp', 'confirm']);
export const CONFIRM_OUTCOMES = Object.freeze(['invalid', 'sent', 'error']);

// What one /admin request lists: the period is asked for, so these caps are
// only a guard on a long one. /admin counts, filters and sorts what it gets.
export const MAX_CLICKS_LISTED = 5000;
export const MAX_VISITS_LISTED = 10000;
export const MAX_DAYS = 366;
const DEFAULT_DAYS = 7;
const MAX_OTHER_VISITS_LISTED = 50;
// A tab left open on the site for days is not one visit any more, and a
// script replaying one key should not grow a row without end.
const VISIT_OPEN_HOURS = 12;
const MAX_PAGES_PER_VISIT = 300;
const MAX_SECONDS = VISIT_OPEN_HOURS * 60 * 60;
// The report leaves the browser a moment before the row's clock agrees.
const SECONDS_SLACK = 60;

// ─── Validation ──────────────────────────────────────────────────────────────

const isObject = (body) => Boolean(body) && typeof body === 'object' && !Array.isArray(body);

/** The tab's visit key: what crypto.randomUUID() makes, or null. */
export function cleanVisitKey(value) {
  return typeof value === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(value) ? value : null;
}

/** Seconds the tab has been on screen so far, or null when not sent or odd. */
export function cleanSeconds(value) {
  return Number.isInteger(value) && value >= 0 ? Math.min(value, MAX_SECONDS) : null;
}

/** A page path without its query: `/tocadores/Tocador-T-01`, or null. */
export function cleanPath(value) {
  if (typeof value !== 'string') return null;
  const path = value.split(/[?#]/)[0];
  return path.startsWith('/') && path.length <= 300 ? path : null;
}

/** Where the visit came from: a bare host name (`instagram.com`), '' or null. */
function cleanSource(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || value.length > 200) return null;
  const host = value.toLowerCase().replace(/^www\./, '');
  return /^[a-z0-9.-]+$/.test(host) ? host : null;
}

/**
 * A press from the site: `{ click: { kind, productId, outcome, visitKey } }`
 * or `{ error }`. The product is checked against the catalog by the caller.
 */
export function parseClick(body) {
  if (!isObject(body)) return { error: 'Expected a JSON object' };
  const { kind, productId, outcome } = body;
  if (!CLICK_KINDS.includes(kind)) return { error: 'Unknown click kind' };
  if (typeof productId !== 'string' || !productId.trim() || productId.length > 200) {
    return { error: 'Invalid product id' };
  }
  if (kind === 'confirm') {
    if (!CONFIRM_OUTCOMES.includes(outcome)) return { error: 'Unknown outcome' };
  } else if (outcome !== undefined) {
    return { error: 'Only a confirm has an outcome' };
  }
  return {
    click: {
      kind,
      productId: productId.trim(),
      outcome: kind === 'confirm' ? outcome : null,
      // Optional: without one the press still counts, it just has no visit.
      visitKey: cleanVisitKey(body.visitKey),
    },
  };
}

/**
 * The visit's own campaign markers — utm_*, the ad click id, the referrer —
 * as the order form sends them (src/lib/attribution.js), cleaned the same
 * way; null when there are none. The time stamp is dropped: the row has one.
 */
function visitAttribution(input) {
  const clean = sanitizeAttribution(input);
  if (!clean) return null;
  const { ts: _ts, ...rest } = clean;
  return Object.keys(rest).length ? rest : null;
}

/**
 * The channel a visit is credited to, named the way «Заявки» names an order's
 * («Google Ads — «tocadores»», «Meta Ads · Instagram», «Google»). A visit
 * without markers falls back to the host it came from.
 */
export function visitChannel({ attribution, source }) {
  return describeAttribution(attribution ?? (source ? { referrer: `https://${source}/` } : null));
}

/** A visit beginning: `{ visit: { key, path, source, attribution, visitor } }` or `{ error }`. */
export function parseVisit(body) {
  if (!isObject(body)) return { error: 'Expected a JSON object' };
  const key = cleanVisitKey(body.key);
  if (!key) return { error: 'Invalid visit key' };
  const path = cleanPath(body.path);
  if (!path) return { error: 'Invalid path' };
  const source = cleanSource(body.source);
  if (source === null) return { error: 'Invalid source' };
  return {
    visit: {
      key,
      path,
      source,
      attribution: visitAttribution(body.attribution),
      // Optional: without one the visit still counts, it just has no number.
      visitor: cleanVisitKey(body.visitor),
    },
  };
}

/** A further page of a visit: `{ page: { key, path, seconds } }` or `{ error }`. */
export function parsePage(body) {
  if (!isObject(body)) return { error: 'Expected a JSON object' };
  const key = cleanVisitKey(body.key);
  if (!key) return { error: 'Invalid visit key' };
  const path = cleanPath(body.path);
  if (!path) return { error: 'Invalid path' };
  return { page: { key, path, seconds: cleanSeconds(body.seconds) } };
}

/** The tab leaving the screen: `{ time: { key, seconds } }` or `{ error }`. */
export function parseTime(body) {
  if (!isObject(body)) return { error: 'Expected a JSON object' };
  const key = cleanVisitKey(body.key);
  if (!key) return { error: 'Invalid visit key' };
  const seconds = cleanSeconds(body.seconds);
  if (seconds === null) return { error: 'Invalid seconds' };
  return { time: { key, seconds } };
}

// ─── Period ──────────────────────────────────────────────────────────────────

// Days are the ones on the owner's screen: /admin sends its time zone along.
const DEFAULT_TZ = 'Europe/Madrid';
const DAY_MS = 24 * 60 * 60 * 1000;

/** A real calendar day, `2026-12-05`, or null. */
function cleanDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

/** An IANA zone name. Offsets («+04:00») are refused: Postgres reads them backwards. */
function cleanTimeZone(value) {
  if (typeof value !== 'string' || !/^[A-Za-z][A-Za-z0-9_+\-/]{0,63}$/.test(value)) return null;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

const shiftDay = (day, by) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY_MS).toISOString().slice(0, 10);

/**
 * The period asked for, `?from=&to=&tz=`, both days included: `{ from, to, tz }`.
 * No `to` is today there, no `from` makes it a week; days given backwards are
 * turned around, and a period longer than MAX_DAYS keeps its latest ones.
 */
export function parseRange(query, now = new Date()) {
  const tz = cleanTimeZone(query?.tz) ?? DEFAULT_TZ;
  // en-CA writes a date as 2026-12-05.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
  let to = cleanDay(query?.to) ?? today;
  let from = cleanDay(query?.from) ?? shiftDay(to, 1 - DEFAULT_DAYS);
  if (from > to) [from, to] = [to, from];
  const earliest = shiftDay(to, 1 - MAX_DAYS);
  return { from: from < earliest ? earliest : from, to, tz };
}

// ─── Writing ─────────────────────────────────────────────────────────────────

export async function saveClick({ kind, productId, productName, country, outcome, visitKey }) {
  await pool.query(
    `INSERT INTO click_events (kind, product_id, product_name, country, outcome, visit_key)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [kind, productId, productName ?? '', country ?? null, outcome ?? null, visitKey ?? null],
  );
}

/** Starts a visit with its first page. A key already used is left as it is. */
export async function saveVisit({ key, path, source, country, attribution, visitor }) {
  const { rows } = await pool.query(
    `INSERT INTO site_visits (visit_key, path, source, country, attribution, visitor_key)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (visit_key) DO NOTHING
     RETURNING id`,
    [
      key,
      path,
      source ?? '',
      country ?? null,
      attribution ? JSON.stringify(attribution) : null,
      visitor ?? null,
    ],
  );
  if (!rows[0]) return false;
  await pool.query('INSERT INTO visit_pages (visit_id, path) VALUES ($1, $2)', [rows[0].id, path]);
  return true;
}

/**
 * Keeps the longest time on screen the tab has reported — reports can arrive
 * out of order — and never more than the visit has been going on.
 */
export async function saveTime({ key, seconds }) {
  const { rowCount } = await pool.query(
    `UPDATE site_visits
        SET active_seconds = GREATEST(
              COALESCE(active_seconds, 0),
              LEAST($2::int, EXTRACT(EPOCH FROM NOW() - created_at)::int + $4::int))
      WHERE visit_key = $1
        AND created_at > NOW() - make_interval(hours => $3)`,
    [key, seconds, VISIT_OPEN_HOURS, SECONDS_SLACK],
  );
  return rowCount > 0;
}

/**
 * Adds a page to a visit still open. A key no visit has (the visit began
 * before the stats existed, or its first report was lost) is ignored.
 */
export async function savePage({ key, path, seconds = null }) {
  const { rowCount } = await pool.query(
    `INSERT INTO visit_pages (visit_id, path)
     SELECT v.id, $2 FROM site_visits v
      WHERE v.visit_key = $1
        AND v.created_at > NOW() - make_interval(hours => $3)
        AND (SELECT COUNT(*) FROM visit_pages p WHERE p.visit_id = v.id) < $4`,
    [key, path, VISIT_OPEN_HOURS, MAX_PAGES_PER_VISIT],
  );
  if (seconds !== null) await saveTime({ key, seconds });
  return rowCount > 0;
}

// ─── Reading ─────────────────────────────────────────────────────────────────

const iso = (value) => (value instanceof Date ? value.toISOString() : value);

// Rows between the two days of parseRange ($1, $2, in zone $3).
const inRange = (column) =>
  `${column} >= $1::date::timestamp AT TIME ZONE $3
   AND ${column} < ($2::date + 1)::timestamp AT TIME ZONE $3`;

/** The presses of the period, newest first, each with its visit's id if known. */
export async function listClicks({ from, to, tz }) {
  const { rows } = await pool.query(
    `SELECT c.id, c.created_at, c.kind, c.product_id, c.product_name, c.country, c.outcome,
            v.id AS visit_id
       FROM click_events c
       LEFT JOIN site_visits v ON v.visit_key = c.visit_key
      WHERE ${inRange('c.created_at')}
      ORDER BY c.created_at DESC
      LIMIT $4`,
    [from, to, tz, MAX_CLICKS_LISTED],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    createdAt: iso(row.created_at),
    kind: row.kind,
    productId: row.product_id,
    productName: row.product_name,
    country: row.country,
    outcome: row.outcome,
    visitId: row.visit_id == null ? null : Number(row.visit_id),
  }));
}

// What a visit is listed with. Its number counts every visit the same browser
// made up to it, whatever period is on screen; without a visitor id it has none.
const VISIT_COLUMNS = `
  v.id, v.created_at, v.path, v.source, v.country, v.attribution, v.active_seconds,
  (SELECT COUNT(*)::int FROM visit_pages p WHERE p.visit_id = v.id) AS pages,
  (SELECT MAX(p.created_at) FROM visit_pages p WHERE p.visit_id = v.id) AS last_at,
  (SELECT COUNT(*)::int FROM click_events c WHERE c.visit_key = v.visit_key) AS clicks,
  (SELECT COUNT(*)::int FROM site_visits o
    WHERE o.visitor_key = v.visitor_key
      AND (o.created_at, o.id) <= (v.created_at, v.id)) AS visit_number,
  (SELECT MAX(o.created_at) FROM site_visits o
    WHERE o.visitor_key = v.visitor_key
      AND (o.created_at, o.id) < (v.created_at, v.id)) AS previous_at`;

function listedVisit(row, catalog) {
  return {
    id: Number(row.id),
    createdAt: iso(row.created_at),
    lastAt: iso(row.last_at ?? row.created_at),
    activeSeconds: row.active_seconds ?? null,
    path: row.path,
    label: pageLabel(row.path, catalog),
    source: row.source,
    channel: visitChannel(row),
    // What /admin filters by when a marker of an opened visit is pressed.
    markers: visitMarkers(row.attribution),
    country: row.country,
    pages: row.pages,
    clicks: row.clicks,
    visitNumber: row.visit_number || null,
    previousAt: row.previous_at ? iso(row.previous_at) : null,
  };
}

/**
 * Visits of the period, newest first, each with how many pages and presses it
 * had: `{ total, list }`. Pages are named the way «Подробности визита» names
 * them (visit.js), from `categories`.
 */
export async function visitSummary({ from, to, tz }, categories = []) {
  const catalog = indexCatalog(categories);
  const [total, list] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS count FROM site_visits WHERE ${inRange('created_at')}`, [
      from,
      to,
      tz,
    ]),
    pool.query(
      `SELECT ${VISIT_COLUMNS}
         FROM site_visits v
        WHERE ${inRange('v.created_at')}
        ORDER BY v.created_at DESC
        LIMIT $4`,
      [from, to, tz, MAX_VISITS_LISTED],
    ),
  ]);
  return {
    total: total.rows[0]?.count ?? 0,
    list: list.rows.map((row) => listedVisit(row, catalog)),
  };
}

/**
 * What the visit's link carried: the utm fields as they
 * came, and which ad click id (only its name — the id itself says nothing to
 * a person). Empty when the link carried none.
 */
export function visitMarkers(attribution) {
  const data = visitAttribution(attribution);
  if (!data) return [];
  const markers = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']
    .filter((key) => data[key])
    .map((key) => ({ name: key, value: data[key] }));
  if (data.clickIdParam) markers.push({ name: data.clickIdParam, value: 'есть' });
  return markers;
}

/**
 * One visit, step by step: its pages and its presses in the order they
 * happened. Null when no visit has this id.
 */
export async function visitDetail(id, categories = []) {
  const catalog = indexCatalog(categories);
  const { rows } = await pool.query(
    'SELECT visit_key, visitor_key, source, attribution FROM site_visits WHERE id = $1',
    [id],
  );
  if (!rows[0]) return null;
  const [pages, clicks, others] = await Promise.all([
    pool.query(
      'SELECT created_at, path FROM visit_pages WHERE visit_id = $1 ORDER BY created_at, id',
      [id],
    ),
    pool.query(
      `SELECT created_at, kind, product_id, product_name, outcome FROM click_events
        WHERE visit_key = $1 ORDER BY created_at, id`,
      [rows[0].visit_key],
    ),
    rows[0].visitor_key
      ? pool.query(
          `SELECT ${VISIT_COLUMNS}
             FROM site_visits v
            WHERE v.visitor_key = $1 AND v.id <> $2
            ORDER BY v.created_at DESC
            LIMIT $3`,
          [rows[0].visitor_key, id, MAX_OTHER_VISITS_LISTED],
        )
      : { rows: [] },
  ]);
  const steps = [
    ...pages.rows.map((row) => ({
      type: 'page',
      at: iso(row.created_at),
      path: row.path,
      label: pageLabel(row.path, catalog),
    })),
    ...clicks.rows.map((row) => ({
      type: 'click',
      at: iso(row.created_at),
      kind: row.kind,
      productId: row.product_id,
      productName: row.product_name,
      outcome: row.outcome,
    })),
  ];
  // Stable: a page and the press made on it a moment later keep their order.
  steps.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return {
    id,
    channel: visitChannel(rows[0]),
    adDetail: describeAdDetail(rows[0].attribution),
    markers: visitMarkers(rows[0].attribution),
    referrer: visitAttribution(rows[0].attribution)?.referrer ?? '',
    steps,
    // The same browser's other visits, newest first.
    others: others.rows.map((row) => listedVisit(row, catalog)),
  };
}
