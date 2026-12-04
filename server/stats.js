// /admin «Статистика»: visits to the site, the pages each one went through,
// and the reservation's three steps — the site's own record, sent by
// src/lib/siteStats.js.
//
// A visit is one browser tab on the site: the page sessionStorage first sees
// starts it, every page after is added to it, and so is every press. The tab
// holds a random key for it and forgets it when closed — no cookie, nothing
// kept between visits. No IP, no name: the country is looked up from the IP
// when the visit begins (geo.js) and only its two letters are stored.

import pool from './db.js';
import { indexCatalog, pageLabel } from './visit.js';
import { describeAdDetail, describeAttribution, sanitizeAttribution } from './attribution.js';

export const CLICK_KINDS = Object.freeze(['reserve', 'whatsapp', 'confirm']);
export const CONFIRM_OUTCOMES = Object.freeze(['invalid', 'sent', 'error']);

// What one /admin request lists: the period is asked for, so these caps are
// only a guard on a long one.
export const MAX_CLICKS_LISTED = 5000;
export const MAX_VISITS_LISTED = 1000;
export const MAX_DAYS = 366;
// A tab left open on the site for days is not one visit any more, and a
// script replaying one key should not grow a row without end.
const VISIT_OPEN_HOURS = 12;
const MAX_PAGES_PER_VISIT = 300;

// ─── Validation ──────────────────────────────────────────────────────────────

const isObject = (body) => Boolean(body) && typeof body === 'object' && !Array.isArray(body);

/** The tab's visit key: what crypto.randomUUID() makes, or null. */
export function cleanVisitKey(value) {
  return typeof value === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(value) ? value : null;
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

/** A visit beginning: `{ visit: { key, path, source, attribution } }` or `{ error }`. */
export function parseVisit(body) {
  if (!isObject(body)) return { error: 'Expected a JSON object' };
  const key = cleanVisitKey(body.key);
  if (!key) return { error: 'Invalid visit key' };
  const path = cleanPath(body.path);
  if (!path) return { error: 'Invalid path' };
  const source = cleanSource(body.source);
  if (source === null) return { error: 'Invalid source' };
  return { visit: { key, path, source, attribution: visitAttribution(body.attribution) } };
}

/** A further page of a visit: `{ page: { key, path } }` or `{ error }`. */
export function parsePage(body) {
  if (!isObject(body)) return { error: 'Expected a JSON object' };
  const key = cleanVisitKey(body.key);
  if (!key) return { error: 'Invalid visit key' };
  const path = cleanPath(body.path);
  if (!path) return { error: 'Invalid path' };
  return { page: { key, path } };
}

/** The period asked for in days, 1…MAX_DAYS; anything else is 30. */
export function parseDays(value) {
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= MAX_DAYS ? days : 30;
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
export async function saveVisit({ key, path, source, country, attribution }) {
  const { rows } = await pool.query(
    `INSERT INTO site_visits (visit_key, path, source, country, attribution) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (visit_key) DO NOTHING
     RETURNING id`,
    [key, path, source ?? '', country ?? null, attribution ? JSON.stringify(attribution) : null],
  );
  if (!rows[0]) return false;
  await pool.query('INSERT INTO visit_pages (visit_id, path) VALUES ($1, $2)', [rows[0].id, path]);
  return true;
}

/**
 * Adds a page to a visit still open. A key no visit has (the visit began
 * before the stats existed, or its first report was lost) is ignored.
 */
export async function savePage({ key, path }) {
  const { rowCount } = await pool.query(
    `INSERT INTO visit_pages (visit_id, path)
     SELECT v.id, $2 FROM site_visits v
      WHERE v.visit_key = $1
        AND v.created_at > NOW() - make_interval(hours => $3)
        AND (SELECT COUNT(*) FROM visit_pages p WHERE p.visit_id = v.id) < $4`,
    [key, path, VISIT_OPEN_HOURS, MAX_PAGES_PER_VISIT],
  );
  return rowCount > 0;
}

// ─── Reading ─────────────────────────────────────────────────────────────────

const iso = (value) => (value instanceof Date ? value.toISOString() : value);

/** The presses of the last `days` days, newest first. */
export async function listClicks(days) {
  const { rows } = await pool.query(
    `SELECT id, created_at, kind, product_id, product_name, country, outcome
       FROM click_events
      WHERE created_at >= NOW() - make_interval(days => $1)
      ORDER BY created_at DESC
      LIMIT $2`,
    [days, MAX_CLICKS_LISTED],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    createdAt: iso(row.created_at),
    kind: row.kind,
    productId: row.product_id,
    productName: row.product_name,
    country: row.country,
    outcome: row.outcome,
  }));
}

// Days are the shop's days, not the server's UTC ones.
const SHOP_TZ = 'Europe/Madrid';
const TOP_LISTED = 15;

/**
 * Visits of the last `days` days: counted in all, per day, by country, by the
 * page they began on and by where they came from — and the visits themselves,
 * newest first, each with how many pages and presses it had. Pages are named
 * the way «Подробности визита» names them (visit.js), from `categories`.
 */
export async function visitSummary(days, categories = []) {
  const catalog = indexCatalog(categories);
  const since = 'created_at >= NOW() - make_interval(days => $1)';
  const top = (column) =>
    pool.query(
      `SELECT ${column}, COUNT(*)::int AS count FROM site_visits WHERE ${since}
        GROUP BY ${column} ORDER BY count DESC LIMIT ${TOP_LISTED}`,
      [days],
    );
  const [total, byDay, byCountry, byPath, bySource, list] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS count FROM site_visits WHERE ${since}`, [days]),
    pool.query(
      `SELECT to_char(created_at AT TIME ZONE '${SHOP_TZ}', 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
         FROM site_visits WHERE ${since} GROUP BY day ORDER BY day DESC`,
      [days],
    ),
    top('country'),
    top('path'),
    // Grouped by the fields the channel's name is made of, then by name: two
    // visits from one campaign may differ in utm_content, not in channel.
    pool.query(
      `SELECT source, attribution->>'network' AS network, attribution->>'utm_source' AS utm_source,
              attribution->>'utm_medium' AS utm_medium, attribution->>'utm_campaign' AS utm_campaign,
              attribution->>'clickIdParam' AS click_id_param, attribution->>'referrer' AS referrer,
              COUNT(*)::int AS count
         FROM site_visits WHERE ${since}
        GROUP BY 1, 2, 3, 4, 5, 6, 7`,
      [days],
    ),
    pool.query(
      `SELECT v.id, v.created_at, v.path, v.source, v.country, v.attribution,
              (SELECT COUNT(*)::int FROM visit_pages p WHERE p.visit_id = v.id) AS pages,
              (SELECT MAX(p.created_at) FROM visit_pages p WHERE p.visit_id = v.id) AS last_at,
              (SELECT COUNT(*)::int FROM click_events c WHERE c.visit_key = v.visit_key) AS clicks
         FROM site_visits v
        WHERE v.${since}
        ORDER BY v.created_at DESC
        LIMIT $2`,
      [days, MAX_VISITS_LISTED],
    ),
  ]);
  return {
    total: total.rows[0]?.count ?? 0,
    byDay: byDay.rows,
    byCountry: byCountry.rows,
    byPath: byPath.rows.map((row) => ({ ...row, label: pageLabel(row.path, catalog) })),
    bySource: channelCounts(bySource.rows),
    list: list.rows.map((row) => ({
      id: Number(row.id),
      createdAt: iso(row.created_at),
      lastAt: iso(row.last_at ?? row.created_at),
      path: row.path,
      label: pageLabel(row.path, catalog),
      source: row.source,
      channel: visitChannel(row),
      country: row.country,
      pages: row.pages,
      clicks: row.clicks,
    })),
  };
}

/**
 * One visit, step by step: its pages and its presses in the order they
 * happened. Null when no visit has this id.
 */
/** The grouped rows of visitSummary, as `[{ channel, count }]`, most first. */
export function channelCounts(rows) {
  const counts = new Map();
  for (const row of rows) {
    const attribution = visitAttribution({
      network: row.network,
      utm_source: row.utm_source,
      utm_medium: row.utm_medium,
      utm_campaign: row.utm_campaign,
      clickIdParam: row.click_id_param,
      referrer: row.referrer,
    });
    const channel = visitChannel({ attribution, source: row.source });
    counts.set(channel, (counts.get(channel) ?? 0) + row.count);
  }
  return [...counts]
    .map(([channel, count]) => ({ channel, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_LISTED);
}

/**
 * What the visit's link carried, for the opened visit: the utm fields as they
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

export async function visitDetail(id, categories = []) {
  const catalog = indexCatalog(categories);
  const { rows } = await pool.query(
    'SELECT visit_key, source, attribution FROM site_visits WHERE id = $1',
    [id],
  );
  if (!rows[0]) return null;
  const [pages, clicks] = await Promise.all([
    pool.query(
      'SELECT created_at, path FROM visit_pages WHERE visit_id = $1 ORDER BY created_at, id',
      [id],
    ),
    pool.query(
      `SELECT created_at, kind, product_id, product_name, outcome FROM click_events
        WHERE visit_key = $1 ORDER BY created_at, id`,
      [rows[0].visit_key],
    ),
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
  };
}
