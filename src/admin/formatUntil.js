// Dates and spans of time as the admin writes them for the owner: the hero
// countdown's end and the gift offer's end, both on Madrid's clock.

import { parseDateTime } from '../data/countdown.js';

/** "2026-12-24T23:59" → "24.12.2026 23:59". */
export function formatUntil(until) {
  const parts = parseDateTime(until);
  if (!parts) return '';
  const [y, mo, d, h, mi] = parts.map((n) => String(n).padStart(2, '0'));
  return `${d}.${mo}.${y} ${h}:${mi}`;
}

/** 93784 → "1 д 2 ч 3 мин"; under a minute → "меньше минуты". */
export function formatLeft(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  const out = [days && `${days} д`, hours && `${hours} ч`, minutes && `${minutes} мин`].filter(
    Boolean,
  );
  return out.length ? out.join(' ') : 'меньше минуты';
}
