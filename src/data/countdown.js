// The hero countdown: time left until a moment on Madrid's clock — every day
// at the hour set in /admin (00:00 unless changed), or once, until a fixed date
// and time. Every visitor sees the same numbers whatever their own time zone.

const MADRID = 'Europe/Madrid';

const wallClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: MADRID,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** Madrid's wall-clock date and time at `ms`, as numbers. */
function madridParts(ms) {
  const parts = {};
  for (const { type, value } of wallClock.formatToParts(ms)) parts[type] = Number(value);
  return parts;
}

/** How far Madrid's clock runs ahead of UTC at `ms`, in milliseconds. */
function madridOffset(ms) {
  const p = madridParts(ms);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/**
 * The moment Madrid's clock shows `hour`:`minute` on the given day (month
 * 1–12; a day past the month's end rolls over, as in Date.UTC). The offset is
 * read at that moment, not at a guess a few hours off: on the night the clocks
 * change (at 02:00/03:00) the day is 23 or 25 hours long, and the count must
 * end at the real wall-clock time.
 */
export function madridWallTime(year, month, day, hour = 0, minute = 0) {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const guess = wall - madridOffset(wall);
  return wall - madridOffset(guess);
}

/** The next moment after `now` when Madrid's clock shows `hour`:`minute`. */
export function nextMadridTime(now, hour, minute) {
  const p = madridParts(now);
  const today = madridWallTime(p.year, p.month, p.day, hour, minute);
  return today > now ? today : madridWallTime(p.year, p.month, p.day + 1, hour, minute);
}

/** The moment of the next 00:00 in Madrid after `now`. */
export function nextMadridMidnight(now = Date.now()) {
  return nextMadridTime(now, 0, 0);
}

/** Whole seconds left until the next midnight in Madrid (1 … 90000). */
export function secondsToMadridMidnight(now = Date.now()) {
  return Math.ceil((nextMadridMidnight(now) - now) / 1000);
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)$/;

/** "20:30" → [20, 30]; anything else → null. */
export function parseTime(value) {
  const m = typeof value === 'string' && TIME.exec(value);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** "2026-12-24T23:59" → its parts, if it is a real date; anything else → null. */
export function parseDateTime(value) {
  const m = typeof value === 'string' && DATE_TIME.exec(value);
  if (!m) return null;
  const [year, month, day, hour, minute] = m.slice(1).map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return [year, month, day, hour, minute];
}

/**
 * Where the countdown ends, by the settings in /admin (see sanitizeCountdown):
 * - `daily` — the next `time` on Madrid's clock, so it starts over every day
 *   (00:00 is the original «until midnight»);
 * - `until` — one fixed date and time in Madrid; it may already be past.
 * `null` when there is nothing to count to (`until` with no date).
 */
export function countdownTarget(config, now = Date.now()) {
  if (config?.mode === 'until') {
    const parts = parseDateTime(config.until);
    return parts ? madridWallTime(...parts) : null;
  }
  const [hour, minute] = parseTime(config?.time) || [0, 0];
  return nextMadridTime(now, hour, minute);
}

/**
 * Whole seconds left on the countdown: 1 … 90000 in daily mode; 0 once a
 * fixed date has passed or when there is none — the timer then leaves the page.
 */
export function countdownSeconds(config, now = Date.now()) {
  const target = countdownTarget(config, now);
  return target == null ? 0 : Math.max(0, Math.ceil((target - now) / 1000));
}

const pad = (n) => String(n).padStart(2, '0');

/**
 * 3725 → ['01', '02', '05']: hours, minutes, seconds, two digits each. Hours
 * do not roll into days: three days before a fixed date reads 72:00:00.
 */
export function splitCountdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return [pad(Math.floor(s / 3600)), pad(Math.floor(s / 60) % 60), pad(s % 60)];
}
