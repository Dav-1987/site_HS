// What /admin «Статистика» shows, kept out of the component so it can be
// tested on its own: the period, the filters and sorting, the names of things,
// and the counts.

export const STATS_PERIODS = Object.freeze([
  { key: 'today', label: 'Сегодня' },
  { key: 'yesterday', label: 'Вчера' },
  { key: '7', label: '7 дней' },
  { key: '30', label: '30 дней' },
  { key: '90', label: '90 дней' },
]);
export const DEFAULT_PERIOD = '7';

const pad = (n) => String(n).padStart(2, '0');

/** «2026-12-05»: the day a moment falls on in the browser's own time zone. */
export function localDay(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The day `by` days after `day` (before it, when negative). */
export function shiftDay(day, by) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
}

/** A day that can be asked for: a real date from 2020 on, or null. */
export function cleanDay(value) {
  if (typeof value !== 'string' || !/^20[2-9]\d-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value) ? value : null;
}

/** The zone the admin's dates and times are shown in. */
export function browserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';
}

/**
 * The period from the address, both days included: `{ period, from, to }`.
 * `?from=` / `?to=` are the owner's own dates (period is then null); else
 * `?period=` names a preset, a week by default.
 */
export function rangeFrom(params, now = new Date()) {
  const today = localDay(now);
  let from = cleanDay(params.get('from'));
  let to = cleanDay(params.get('to'));
  if (from || to) {
    to ??= today;
    from ??= to;
    if (from > to) [from, to] = [to, from];
    return { period: null, from, to };
  }
  const asked = params.get('period');
  const period = STATS_PERIODS.some((p) => p.key === asked) ? asked : DEFAULT_PERIOD;
  if (period === 'today') return { period, from: today, to: today };
  if (period === 'yesterday') {
    const day = shiftDay(today, -1);
    return { period, from: day, to: day };
  }
  return { period, from: shiftDay(today, 1 - Number(period)), to: today };
}

export const STATS_TABS = Object.freeze([
  { key: 'visits', label: 'Посещения' },
  { key: 'clicks', label: 'Нажатия' },
]);

export const CLICK_LABELS = Object.freeze({
  reserve: '«¡Reserve ahora!»',
  whatsapp: 'WhatsApp',
  confirm: '«Confirmar pedido»',
});

export const OUTCOME_LABELS = Object.freeze({
  sent: 'заявка ушла',
  invalid: 'не заполнены поля',
  error: 'ошибка отправки',
});

let regionNames = null;
/** «Испания» for 'ES'; «неизвестно» when the country could not be told. */
export function countryName(code) {
  if (!code) return 'неизвестно';
  try {
    regionNames ??= new Intl.DisplayNames(['ru'], { type: 'region' });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * A product's name as stored with a press — the catalog's «Tocador | blanco …»
 * — read as one line: the bar only marks where a listing cuts the name.
 */
export function productTitle(name) {
  return String(name ?? '')
    .replace(/\s*\|\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** «прямой заход» for a visit that came from no other site. */
export function sourceName(source) {
  return source || 'прямой заход';
}

/** The channel a visit is credited to, as the server names it. */
export function channelName(visit) {
  return visit.channel ?? sourceName(visit.source);
}

// ─── Visit length and number ─────────────────────────────────────────────────

/**
 * Seconds a visit lasted: the time the tab was on screen, as it reported it.
 * A visit without that report is measured from its first page to its last;
 * with one page that says nothing, and the length is unknown (null).
 */
export function visitSeconds(visit) {
  if (Number.isFinite(visit.activeSeconds)) return visit.activeSeconds;
  const span = Math.round((Date.parse(visit.lastAt) - Date.parse(visit.createdAt)) / 1000);
  return span > 0 ? span : null;
}

/** «40 с», «3 мин 20 с», «1 ч 5 мин»; «—» when unknown. */
export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined) return '—';
  if (seconds < 60) return `${seconds} с`;
  if (seconds < 3600) {
    const s = seconds % 60;
    return `${Math.floor(seconds / 60)} мин${s ? ` ${s} с` : ''}`;
  }
  return `${Math.floor(seconds / 3600)} ч ${Math.floor((seconds % 3600) / 60)} мин`;
}

/** «3-й визит»; «—» for a visit made without a visitor id. */
export function visitNumberLabel(number) {
  return number ? `${number}-й визит` : '—';
}

/** «в тот же день», «через 3 дн.»: how long after the visit before. */
export function sinceVisit(visit) {
  if (!visit.previousAt) return '';
  const days = Math.round(
    (Date.parse(localDay(visit.createdAt)) - Date.parse(localDay(visit.previousAt))) / 86_400_000,
  );
  return days > 0 ? `через ${days} дн.` : 'в тот же день';
}

// ─── Filters and sorting ─────────────────────────────────────────────────────

const choice = (key, label, tests) => ({
  key,
  label,
  options: Object.entries(tests).map(([value, [text]]) => ({ value, label: text })),
  matches: (visit, value) => tests[value][1](visit),
});

const field = (key, label, value, name) => ({
  key,
  label,
  value,
  name,
  matches: (visit, wanted) => value(visit) === wanted,
});

const lasting = (min) => (visit) => (visitSeconds(visit) ?? 0) >= min;

export const VISIT_FILTERS = Object.freeze([
  field(
    'country',
    'Страна',
    (v) => v.country ?? 'unknown',
    (v) => countryName(v.country),
  ),
  field('channel', 'Откуда', channelName, channelName),
  field(
    'page',
    'Первая страница',
    (v) => v.path,
    (v) => v.label || v.path,
  ),
  choice('who', 'Посетитель', {
    new: ['впервые', (v) => v.visitNumber === 1],
    back: ['повторно', (v) => v.visitNumber > 1],
  }),
  choice('long', 'Длительность', {
    10: ['от 10 секунд', lasting(10)],
    60: ['от 1 минуты', lasting(60)],
    300: ['от 5 минут', lasting(300)],
  }),
  choice('press', 'Нажатия', {
    yes: ['были', (v) => v.clicks > 0],
    no: ['не было', (v) => !v.clicks],
  }),
]);

// A link marker as a filter sits in the address under its name behind «m_»: a
// bare utm_* there would read as a campaign the admin's own tab came in by.
const MARKER_PREFIX = 'm_';
export const markerKey = (name) => `${MARKER_PREFIX}${name}`;

/** The markers among the filters: `[{ key: 'm_utm_source', name: 'utm_source', value: 'ig' }]`. */
export function markerFilters(filters) {
  return Object.entries(filters)
    .filter(([key]) => key.startsWith(MARKER_PREFIX))
    .map(([key, value]) => ({ key, name: key.slice(MARKER_PREFIX.length), value }));
}

const hasMarker = (visit, { name, value }) =>
  (visit.markers ?? []).some((m) => m.name === name && m.value === value);

/** The filters the address asks for: `{ country: 'ES', m_utm_source: 'ig' }`. */
export function readFilters(params) {
  const filters = {};
  for (const filter of VISIT_FILTERS) {
    const value = params.get(filter.key);
    if (!value) continue;
    if (filter.options && !filter.options.some((o) => o.value === value)) continue;
    filters[filter.key] = value;
  }
  for (const [key, value] of params) {
    if (key.startsWith(MARKER_PREFIX) && value) filters[key] = value;
  }
  return filters;
}

export function filterVisits(visits, filters) {
  const active = VISIT_FILTERS.filter((f) => filters[f.key]);
  const markers = markerFilters(filters);
  if (!active.length && !markers.length) return visits;
  return visits.filter(
    (visit) =>
      active.every((f) => f.matches(visit, filters[f.key])) &&
      markers.every((marker) => hasMarker(visit, marker)),
  );
}

/**
 * What a filter offers: its fixed choices, or every value the period's visits
 * have, with how many, most first. The chosen value stays listed even when
 * this period has none of it.
 */
export function filterOptions(filter, visits, chosen) {
  if (filter.options) return filter.options;
  const found = new Map();
  for (const visit of visits) {
    const value = filter.value(visit);
    const entry = found.get(value) ?? { value, name: filter.name(visit), count: 0 };
    entry.count += 1;
    found.set(value, entry);
  }
  if (chosen && !found.has(chosen)) {
    const name = filter.key === 'country' ? countryName(chosen) : chosen;
    found.set(chosen, { value: chosen, name, count: 0 });
  }
  return [...found.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'))
    .map((e) => ({ value: e.value, label: `${e.name} (${e.count})` }));
}

const newest = (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
// The measure first, the newest first among equals.
const most = (measure) => (a, b) => measure(b) - measure(a) || newest(a, b);

export const VISIT_SORTS = Object.freeze([
  { key: 'new', label: 'сначала новые', compare: newest },
  { key: 'old', label: 'сначала старые', compare: (a, b) => newest(b, a) },
  { key: 'long', label: 'самые долгие', compare: most((v) => visitSeconds(v) ?? -1) },
  { key: 'pages', label: 'больше страниц', compare: most((v) => v.pages) },
  { key: 'clicks', label: 'больше нажатий', compare: most((v) => v.clicks) },
  { key: 'number', label: 'самые частые посетители', compare: most((v) => v.visitNumber ?? 0) },
]);

const byText = (text) => (a, b) => text(a).localeCompare(text(b), 'ru') || newest(a, b);

export const CLICK_SORTS = Object.freeze([
  { key: 'new', label: 'сначала новые', compare: newest },
  { key: 'old', label: 'сначала старые', compare: (a, b) => newest(b, a) },
  { key: 'product', label: 'по товару', compare: byText((c) => c.productId) },
  { key: 'country', label: 'по стране', compare: byText((c) => countryName(c.country)) },
]);

/** The sorting named `key`, or the first one. */
export function sortFrom(sorts, key) {
  return sorts.find((s) => s.key === key) ?? sorts[0];
}

export function sortRows(rows, sort) {
  return [...rows].sort(sort.compare);
}

/** The presses made during the listed visits. */
export function clicksOfVisits(clicks, visits) {
  const ids = new Set(visits.map((v) => v.id));
  return clicks.filter((c) => ids.has(c.visitId));
}

// ─── Counts ──────────────────────────────────────────────────────────────────

function tally(visits, key, row) {
  const found = new Map();
  for (const visit of visits) {
    const id = key(visit);
    const entry = found.get(id) ?? { ...row(visit), count: 0 };
    entry.count += 1;
    found.set(id, entry);
  }
  return [...found.values()];
}

const mostFirst = (a, b) => b.count - a.count;

/** The visits counted by day (newest first), country, channel and first page. */
export function summarize(visits) {
  const day = (v) => localDay(v.createdAt);
  return {
    byDay: tally(visits, day, (v) => ({ day: day(v) })).sort((a, b) => b.day.localeCompare(a.day)),
    byCountry: tally(
      visits,
      (v) => v.country,
      (v) => ({ country: v.country }),
    ).sort(mostFirst),
    bySource: tally(visits, channelName, (v) => ({ channel: channelName(v) })).sort(mostFirst),
    byPath: tally(
      visits,
      (v) => v.path,
      (v) => ({ path: v.path, label: v.label }),
    ).sort(mostFirst),
  };
}

/** `{ reserve, whatsapp, confirm, sent }` — how many of each press. */
export function clickCounts(clicks) {
  const counts = { reserve: 0, whatsapp: 0, confirm: 0, sent: 0 };
  for (const click of clicks ?? []) {
    if (click.kind in counts) counts[click.kind] += 1;
    if (click.kind === 'confirm' && click.outcome === 'sent') counts.sent += 1;
  }
  return counts;
}

/** «12 %» of `total`, or '' when there is nothing to take a share of. */
export function share(count, total) {
  if (!total) return '';
  const pct = (count / total) * 100;
  return `${pct < 10 && pct > 0 ? pct.toFixed(1).replace('.', ',') : Math.round(pct)} %`;
}

/** «04.12.2026» in the browser's own time zone. */
export function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** «20:15». */
export function formatTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** «2026-12-04» as «04.12». */
export function formatDay(day) {
  const [, m, d] = String(day).split('-');
  return d && m ? `${d}.${m}` : String(day);
}
