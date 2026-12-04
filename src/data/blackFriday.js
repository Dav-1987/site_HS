// Black Friday look: the `black-friday` class on <html> is set by the
// `black-friday-schedule` script in index.html until this moment (midnight on
// 1 December in Madrid). blackFridaySchedule.test.js keeps the two in step.
export const BLACK_FRIDAY_END_ISO = '2026-12-01T00:00:00+01:00';
export const BLACK_FRIDAY_END = Date.parse(BLACK_FRIDAY_END_ISO);

export function isBlackFridayActive(now = Date.now()) {
  return now < BLACK_FRIDAY_END;
}
