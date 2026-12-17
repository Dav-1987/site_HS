import { describe, it, expect } from 'vitest';
import {
  countdownSeconds,
  countdownTarget,
  madridWallTime,
  nextMadridMidnight,
  parseDateTime,
  parseTime,
  secondsToMadridMidnight,
  splitCountdown,
} from './countdown.js';

const at = (iso) => Date.parse(iso);

describe('secondsToMadridMidnight', () => {
  it('counts down to 00:00 in Madrid in winter (UTC+1)', () => {
    expect(secondsToMadridMidnight(at('2026-12-08T22:30:00+01:00'))).toBe(90 * 60);
    expect(nextMadridMidnight(at('2026-12-08T09:00:00+01:00'))).toBe(
      at('2026-12-09T00:00:00+01:00'),
    );
  });

  it('counts down to 00:00 in Madrid in summer (UTC+2)', () => {
    expect(secondsToMadridMidnight(at('2026-07-15T23:59:30+02:00'))).toBe(30);
    expect(nextMadridMidnight(at('2026-07-15T12:00:00+02:00'))).toBe(
      at('2026-07-16T00:00:00+02:00'),
    );
  });

  it('is the same for a visitor anywhere: it depends only on the moment', () => {
    // 23:00 in Madrid is 22:00 UTC and 17:00 in New York — same answer.
    expect(secondsToMadridMidnight(at('2026-12-08T22:00:00Z'))).toBe(3600);
  });

  it('starts over from a full day at midnight', () => {
    expect(secondsToMadridMidnight(at('2026-12-09T00:00:00+01:00'))).toBe(24 * 3600);
    expect(secondsToMadridMidnight(at('2026-12-08T23:59:59.400+01:00'))).toBe(1);
  });

  it('ends at the real midnight on the night the clocks go forward (23-hour day)', () => {
    // 29 March 2026: 02:00 CET becomes 03:00 CEST.
    expect(nextMadridMidnight(at('2026-03-29T01:00:00+01:00'))).toBe(
      at('2026-03-30T00:00:00+02:00'),
    );
    expect(secondsToMadridMidnight(at('2026-03-29T00:00:00+01:00'))).toBe(23 * 3600);
  });

  it('ends at the real midnight on the night the clocks go back (25-hour day)', () => {
    // 25 October 2026: 03:00 CEST becomes 02:00 CET.
    expect(nextMadridMidnight(at('2026-10-25T01:00:00+02:00'))).toBe(
      at('2026-10-26T00:00:00+01:00'),
    );
    expect(secondsToMadridMidnight(at('2026-10-25T00:00:00+02:00'))).toBe(25 * 3600);
  });

  it('crosses month and year ends', () => {
    expect(nextMadridMidnight(at('2026-12-31T20:00:00+01:00'))).toBe(
      at('2027-01-01T00:00:00+01:00'),
    );
  });
});

describe('splitCountdown', () => {
  it('gives two-digit hours, minutes and seconds', () => {
    expect(splitCountdown(3725)).toEqual(['01', '02', '05']);
    expect(splitCountdown(24 * 3600)).toEqual(['24', '00', '00']);
    expect(splitCountdown(0)).toEqual(['00', '00', '00']);
  });

  it('never shows a negative time', () => {
    expect(splitCountdown(-5)).toEqual(['00', '00', '00']);
  });
});

describe('countdownSeconds — the time set in /admin', () => {
  it('counts to the set hour every day, then to the same hour tomorrow', () => {
    const daily = { mode: 'daily', time: '20:00' };
    expect(countdownSeconds(daily, at('2026-12-17T18:30:00+01:00'))).toBe(90 * 60);
    expect(countdownSeconds(daily, at('2026-12-17T20:00:00+01:00'))).toBe(24 * 3600);
    expect(countdownSeconds(daily, at('2026-12-17T21:00:00+01:00'))).toBe(23 * 3600);
  });

  it('treats a missing or broken time as midnight, as before the setting existed', () => {
    const now = at('2026-12-08T22:30:00+01:00');
    expect(countdownSeconds(undefined, now)).toBe(90 * 60);
    expect(countdownSeconds({ mode: 'daily', time: '25:00' }, now)).toBe(90 * 60);
  });

  it('counts once to a fixed date in Madrid, hours running past 24', () => {
    const until = { mode: 'until', until: '2026-12-24T23:59' };
    expect(countdownSeconds(until, at('2026-12-21T23:59:00+01:00'))).toBe(72 * 3600);
    expect(splitCountdown(72 * 3600)).toEqual(['72', '00', '00']);
    // Summer time: 15 July 12:00 in Madrid is 10:00 UTC.
    expect(
      countdownTarget({ mode: 'until', until: '2027-07-15T12:00' }, at('2027-07-01T00:00:00Z')),
    ).toBe(at('2027-07-15T10:00:00Z'));
  });

  it('is 0 once the date has passed, or when there is none', () => {
    const until = { mode: 'until', until: '2026-12-24T23:59' };
    expect(countdownSeconds(until, at('2026-12-24T23:59:00+01:00'))).toBe(0);
    expect(countdownSeconds(until, at('2026-12-25T10:00:00+01:00'))).toBe(0);
    expect(countdownSeconds({ mode: 'until', until: '' }, at('2026-12-17T10:00:00Z'))).toBe(0);
    expect(countdownSeconds({ mode: 'until', until: '2026-02-30T10:00' })).toBe(0);
  });

  it('reads the parts of a time and a date', () => {
    expect(parseTime('07:05')).toEqual([7, 5]);
    expect(parseTime('7:05')).toBe(null);
    expect(parseDateTime('2026-12-24T23:59')).toEqual([2026, 12, 24, 23, 59]);
    expect(parseDateTime('2026-13-01T10:00')).toBe(null);
  });

  it('finds the wall time on the night the clocks go forward', () => {
    expect(madridWallTime(2026, 3, 29, 12, 0)).toBe(at('2026-03-29T12:00:00+02:00'));
    expect(madridWallTime(2026, 3, 28, 12, 0)).toBe(at('2026-03-28T12:00:00+01:00'));
  });
});
