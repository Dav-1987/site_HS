// Рождественское оформление (вариант 7) и фоновая музыка. Владелец оставил их
// до 7 января 2027 включительно, поэтому всё уходит само в полночь на 8-е по
// Мадриду. Класс `navidad` на <html> ставит скрипт в index.html ещё до CSS —
// там та же дата (navidadSchedule.test.js следит, чтобы они не разошлись).
export const NAVIDAD_END_ISO = '2027-01-08T00:00:00+01:00';
export const NAVIDAD_END = Date.parse(NAVIDAD_END_ISO);

export function isNavidadActive(now = Date.now()) {
  return now < NAVIDAD_END;
}
