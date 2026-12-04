import { describe, expect, it } from 'vitest';
import {
  clickCounts,
  countryName,
  formatDay,
  periodFrom,
  productTitle,
  share,
  sourceName,
  visitLength,
} from './statsView.js';

describe('statsView', () => {
  it('reads the period from the address, 7 days by default', () => {
    expect(periodFrom('30')).toBe(30);
    expect(periodFrom('5')).toBe(7);
    expect(periodFrom(null)).toBe(7);
  });

  it('counts each press, and the confirms that sent an order', () => {
    expect(
      clickCounts([
        { kind: 'reserve' },
        { kind: 'reserve' },
        { kind: 'whatsapp' },
        { kind: 'confirm', outcome: 'invalid' },
        { kind: 'confirm', outcome: 'sent' },
      ]),
    ).toEqual({ reserve: 2, whatsapp: 1, confirm: 2, sent: 1 });
  });

  it('names countries and sources in Russian', () => {
    expect(countryName('ES')).toBe('Испания');
    expect(countryName(null)).toBe('неизвестно');
    expect(sourceName('')).toBe('прямой заход');
    expect(sourceName('instagram.com')).toBe('instagram.com');
  });

  it('gives shares the way a person reads them', () => {
    expect(share(1, 0)).toBe('');
    expect(share(25, 100)).toBe('25 %');
    expect(share(3, 200)).toBe('1,5 %');
  });

  it('reads a product name without the catalog’s bar', () => {
    expect(productTitle('Tocador | Blanco con espejo  100 × 40 cm')).toBe(
      'Tocador Blanco con espejo 100 × 40 cm',
    );
    expect(productTitle(null)).toBe('');
  });

  it('formats a day and a visit’s length', () => {
    expect(formatDay('2026-12-04')).toBe('04.12');
    expect(visitLength({ createdAt: '2026-12-04T10:00:00Z', lastAt: '2026-12-04T10:00:20Z' })).toBe(
      '<1 мин',
    );
    expect(visitLength({ createdAt: '2026-12-04T10:00:00Z', lastAt: '2026-12-04T10:07:10Z' })).toBe(
      '7 мин',
    );
  });
});
