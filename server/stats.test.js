// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cleanPath, cleanVisitKey, parseClick, parseDays, parsePage, parseVisit } from './stats.js';

const KEY = '3f2b8c1e-9a4d-4f6b-8e2a-1c5d7e9f0a3b';

describe('parseClick', () => {
  it('takes the three presses', () => {
    expect(parseClick({ kind: 'reserve', productId: 'T-01' })).toEqual({
      click: { kind: 'reserve', productId: 'T-01', outcome: null, visitKey: null },
    });
    expect(parseClick({ kind: 'whatsapp', productId: 'T-01', visitKey: KEY }).click.visitKey).toBe(
      KEY,
    );
    expect(parseClick({ kind: 'confirm', productId: 'T-01', outcome: 'sent' }).click.outcome).toBe(
      'sent',
    );
  });

  it('wants an outcome on a confirm, and only there', () => {
    expect(parseClick({ kind: 'confirm', productId: 'T-01' }).error).toBeTruthy();
    expect(parseClick({ kind: 'confirm', productId: 'T-01', outcome: 'maybe' }).error).toBeTruthy();
    expect(parseClick({ kind: 'reserve', productId: 'T-01', outcome: 'sent' }).error).toBeTruthy();
  });

  it('refuses anything else', () => {
    expect(parseClick(null).error).toBeTruthy();
    expect(parseClick([]).error).toBeTruthy();
    expect(parseClick({ kind: 'like', productId: 'T-01' }).error).toBeTruthy();
    expect(parseClick({ kind: 'reserve', productId: '' }).error).toBeTruthy();
    expect(parseClick({ kind: 'reserve', productId: 'x'.repeat(201) }).error).toBeTruthy();
  });

  it('counts a press with a broken visit key, just without its visit', () => {
    expect(
      parseClick({ kind: 'reserve', productId: 'T-01', visitKey: '<script>' }).click.visitKey,
    ).toBe(null);
  });
});

describe('visits', () => {
  it('begins a visit with its key, page and where it came from', () => {
    expect(
      parseVisit({ key: KEY, path: '/tocadores?utm_source=ig#top', source: 'www.Instagram.com' }),
    ).toEqual({ visit: { key: KEY, path: '/tocadores', source: 'instagram.com' } });
    expect(parseVisit({ key: KEY, path: '/' }).visit.source).toBe('');
  });

  it('adds a page to a visit', () => {
    expect(parsePage({ key: KEY, path: '/en/contact' })).toEqual({
      page: { key: KEY, path: '/en/contact' },
    });
  });

  it('refuses a missing key, a path that is not one, a source that is not a host', () => {
    expect(parseVisit({ path: '/' }).error).toBeTruthy();
    expect(parseVisit({ key: KEY, path: 'https://evil.example/' }).error).toBeTruthy();
    expect(parseVisit({ key: KEY, path: '/', source: 'a b' }).error).toBeTruthy();
    expect(parsePage({ key: 'short', path: '/' }).error).toBeTruthy();
    expect(parsePage({ key: KEY, path: `/${'x'.repeat(300)}` }).error).toBeTruthy();
  });

  it('keeps keys and paths to their shapes', () => {
    expect(cleanVisitKey(KEY)).toBe(KEY);
    expect(cleanVisitKey('a'.repeat(65))).toBe(null);
    expect(cleanPath('/a/b?c=1')).toBe('/a/b');
    expect(cleanPath(42)).toBe(null);
  });
});

describe('parseDays', () => {
  it('takes a period of 1 to 366 days, else 30', () => {
    expect(parseDays('7')).toBe(7);
    expect(parseDays('366')).toBe(366);
    expect(parseDays('0')).toBe(30);
    expect(parseDays('1.5')).toBe(30);
    expect(parseDays(undefined)).toBe(30);
  });
});
