import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { NAVIDAD_END, NAVIDAD_END_ISO, isNavidadActive } from './navidad.js';

const html = readFileSync('index.html', 'utf8');
const [, endText, script] = html.match(
  /<script id="navidad-schedule" data-end="([^"]+)">([\s\S]*?)<\/script>/,
);

function runSchedule(initialTime) {
  let now = initialTime;
  let scheduled;
  const classes = new Set();
  const theme = { content: '#F7F5F2' };
  const document = {
    currentScript: { dataset: { end: endText } },
    documentElement: {
      classList: {
        toggle(name, active) {
          if (active) classes.add(name);
          else classes.delete(name);
        },
      },
    },
    querySelector: () => theme,
    addEventListener: () => {},
  };
  const window = { setTimeout: (callback, delay) => (scheduled = { callback, delay }) };
  runInNewContext(script, { document, window, Date: { parse: Date.parse, now: () => now } });
  return {
    classes,
    theme,
    get scheduled() {
      return scheduled;
    },
    advanceTo(time) {
      now = time;
      scheduled.callback();
    },
  };
}

describe('Christmas schedule', () => {
  it('runs through 7 January 2027 in Madrid', () => {
    expect(NAVIDAD_END_ISO).toBe('2027-01-08T00:00:00+01:00');
    expect(isNavidadActive(Date.parse('2026-12-02T12:00:00+01:00'))).toBe(true);
    expect(isNavidadActive(Date.parse('2027-01-07T23:59:00+01:00'))).toBe(true);
    expect(isNavidadActive(Date.parse('2027-01-08T00:00:00+01:00'))).toBe(false);
  });

  it('uses the same deadline in index.html as in the code', () => {
    expect(Date.parse(endText)).toBe(NAVIDAD_END);
  });

  it('dresses the page and colours the browser bar while the season lasts', () => {
    const state = runSchedule(Date.parse('2026-12-24T10:00:00+01:00'));
    expect(state.classes.has('navidad')).toBe(true);
    expect(state.theme.content).toBe('#1b2d20');
  });

  it('sets no timer weeks ahead, where setTimeout would overflow and fire at once', () => {
    const state = runSchedule(Date.parse('2026-12-02T12:00:00+01:00'));
    expect(state.scheduled).toBeUndefined();
  });

  it('takes the look down at the deadline in an open tab', () => {
    const state = runSchedule(NAVIDAD_END - 1000);
    expect(state.scheduled.delay).toBe(1010);
    state.advanceTo(NAVIDAD_END);
    expect(state.classes.has('navidad')).toBe(false);
  });

  it('starts plain after the deadline', () => {
    const state = runSchedule(NAVIDAD_END);
    expect(state.classes.has('navidad')).toBe(false);
    expect(state.scheduled).toBeUndefined();
  });
});
