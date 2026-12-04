// What /admin «Статистика» shows, kept out of the component so it can be
// tested on its own: the periods, the names of things, and the counts.

export const STATS_PERIODS = Object.freeze([
  { days: 1, label: '24 часа' },
  { days: 7, label: '7 дней' },
  { days: 30, label: '30 дней' },
  { days: 90, label: '90 дней' },
]);
export const DEFAULT_PERIOD = 7;

/** The period from the address (`?days=`), or the default. */
export function periodFrom(value) {
  const days = Number(value);
  return STATS_PERIODS.some((p) => p.days === days) ? days : DEFAULT_PERIOD;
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

const pad = (n) => String(n).padStart(2, '0');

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

/** «2026-12-04» (a day the server counted) as «04.12». */
export function formatDay(day) {
  const [, m, d] = String(day).split('-');
  return d && m ? `${d}.${m}` : String(day);
}

/** How long a visit lasted, from its first page to its last: «3 мин», «<1 мин». */
export function visitLength(visit) {
  const ms = Date.parse(visit.lastAt) - Date.parse(visit.createdAt);
  if (!Number.isFinite(ms) || ms < 60_000) return '<1 мин';
  const min = Math.round(ms / 60_000);
  return min < 60 ? `${min} мин` : `${Math.floor(min / 60)} ч ${min % 60} мин`;
}
