import { describe, expect, it } from 'vitest';
import { giftPromoDate, giftPromoLeft, giftPromoOver } from './giftPromo.js';
import { sanitizeGiftPromo } from './settings.js';

describe('giftPromoDate', () => {
  it('prints the day of the end date, in capitals, in the page language', () => {
    expect(giftPromoDate('2026-12-20T23:59')).toBe('20 DE DICIEMBRE');
    expect(giftPromoDate('2026-12-20T23:59', 'es')).toBe('20 DE DICIEMBRE');
    expect(giftPromoDate('2027-01-06T23:59', 'en')).toBe('6 JANUARY');
  });

  it('follows the written date, whatever the time zone of the reader', () => {
    // 00:30 on the 21st is still the 21st, not the 20th in UTC.
    expect(giftPromoDate('2026-12-21T00:30')).toBe('21 DE DICIEMBRE');
  });

  it('is empty without a real date', () => {
    expect(giftPromoDate('')).toBe('');
    expect(giftPromoDate('2026-02-30T10:00')).toBe('');
    expect(giftPromoDate(undefined)).toBe('');
  });
});

describe('giftPromoOver / giftPromoLeft', () => {
  const until = '2026-12-20T23:59'; // 22:59 UTC in winter

  it('counts to the end date on Madrid’s clock', () => {
    expect(giftPromoOver(until, Date.parse('2026-12-20T22:58:00Z'))).toBe(false);
    expect(giftPromoLeft(until, Date.parse('2026-12-20T22:58:00Z'))).toBe(60_000);
    expect(giftPromoOver(until, Date.parse('2026-12-20T22:59:00Z'))).toBe(true);
    expect(giftPromoLeft(until, Date.parse('2026-12-21T08:00:00Z'))).toBe(0);
  });

  it('never ends without a date', () => {
    expect(giftPromoOver('', Date.parse('2030-01-01T00:00:00Z'))).toBe(false);
  });
});

describe('sanitizeGiftPromo', () => {
  it('runs until 20 December unless /admin says otherwise', () => {
    expect(sanitizeGiftPromo(undefined)).toEqual({ enabled: true, until: '2026-12-20T23:59' });
  });

  it('keeps what /admin set, an empty date included', () => {
    expect(sanitizeGiftPromo({ enabled: false, until: '2026-12-24T23:59' })).toEqual({
      enabled: false,
      until: '2026-12-24T23:59',
    });
    expect(sanitizeGiftPromo({ enabled: true, until: '' })).toEqual({ enabled: true, until: '' });
  });

  it('falls back on the default for anything else', () => {
    expect(sanitizeGiftPromo({ enabled: 'yes', until: 'mañana' })).toEqual({
      enabled: true,
      until: '2026-12-20T23:59',
    });
  });
});
