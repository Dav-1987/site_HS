// The hero countdown: time left until the next midnight in Madrid. Every
// visitor sees the same numbers whatever their own time zone, and at 00:00 it
// starts over from a full day by itself — no date to update, nothing stored.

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
 * The moment of the next 00:00 in Madrid after `now`. The offset is read at
 * that midnight, not now: on the night the clocks change (at 02:00/03:00) the
 * day is 23 or 25 hours long, and the count must end at the real midnight.
 */
export function nextMadridMidnight(now = Date.now()) {
  const p = madridParts(now);
  const wallMidnight = Date.UTC(p.year, p.month - 1, p.day + 1);
  const guess = wallMidnight - madridOffset(now);
  return wallMidnight - madridOffset(guess);
}

/** Whole seconds left until the next midnight in Madrid (1 … 90000). */
export function secondsToMadridMidnight(now = Date.now()) {
  return Math.ceil((nextMadridMidnight(now) - now) / 1000);
}

const pad = (n) => String(n).padStart(2, '0');

/** 3725 → ['01', '02', '05']: hours, minutes, seconds, two digits each. */
export function splitCountdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return [pad(Math.floor(s / 3600)), pad(Math.floor(s / 60) % 60), pad(s % 60)];
}
