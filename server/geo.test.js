// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { countryOf, resetGeo } from './geo.js';
import { candidateUrls, fileName } from './geo-update.js';

afterEach(() => resetGeo());

describe('countryOf', () => {
  it('is unknown, and quiet after the first word, without the database', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const path = '/nowhere/dbip-country-lite.mmdb';
    expect(countryOf('88.26.1.1', { path, now: 1 })).toBe(null);
    expect(countryOf('88.26.1.1', { path, now: 2 })).toBe(null);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it('is unknown for no address at all', () => {
    expect(countryOf(undefined)).toBe(null);
    expect(countryOf('')).toBe(null);
  });
});

describe('geo-update', () => {
  it('asks for this month, then the last', () => {
    expect(fileName(new Date(Date.UTC(2026, 11, 4)))).toBe('dbip-country-lite-2026-12.mmdb.gz');
    expect(candidateUrls(new Date(Date.UTC(2027, 0, 2)))).toEqual([
      'https://download.db-ip.com/free/dbip-country-lite-2027-01.mmdb.gz',
      'https://download.db-ip.com/free/dbip-country-lite-2026-12.mmdb.gz',
    ]);
  });
});
