import { describe, it, expect } from 'vitest';
import { nextMadridMidnight, secondsToMadridMidnight, splitCountdown } from './countdown.js';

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
