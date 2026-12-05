// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import pool from './db.js';
import {
  cleanPath,
  cleanVisitKey,
  parseClick,
  parsePage,
  parseRange,
  parseTime,
  parseVisit,
  visitChannel,
  visitMarkers,
  visitSummary,
} from './stats.js';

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
    ).toEqual({
      visit: {
        key: KEY,
        path: '/tocadores',
        source: 'instagram.com',
        attribution: null,
        visitor: null,
      },
    });
    expect(parseVisit({ key: KEY, path: '/' }).visit.source).toBe('');
  });

  it('adds a page to a visit', () => {
    expect(parsePage({ key: KEY, path: '/en/contact', seconds: 40 })).toEqual({
      page: { key: KEY, path: '/en/contact', seconds: 40 },
    });
    expect(parsePage({ key: KEY, path: '/', seconds: -1 }).page.seconds).toBe(null);
  });

  it('keeps the browser’s visitor id, if it is one', () => {
    expect(parseVisit({ key: KEY, path: '/', visitor: KEY }).visit.visitor).toBe(KEY);
    expect(parseVisit({ key: KEY, path: '/', visitor: 'me@example.com' }).visit.visitor).toBe(null);
  });

  it('takes the time on screen, no longer than a visit can be', () => {
    expect(parseTime({ key: KEY, seconds: 95 })).toEqual({ time: { key: KEY, seconds: 95 } });
    expect(parseTime({ key: KEY, seconds: 999999 }).time.seconds).toBe(12 * 3600);
    expect(parseTime({ key: KEY }).error).toBeTruthy();
    expect(parseTime({ key: KEY, seconds: '95' }).error).toBeTruthy();
    expect(parseTime({ seconds: 95 }).error).toBeTruthy();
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

describe('parseRange', () => {
  // 22:30 UTC: already the 6th in Yerevan, still the 5th in Madrid.
  const now = new Date('2026-12-05T22:30:00Z');

  it('takes both days and the zone they are in', () => {
    expect(parseRange({ from: '2026-12-01', to: '2026-12-03', tz: 'Asia/Yerevan' }, now)).toEqual({
      from: '2026-12-01',
      to: '2026-12-03',
      tz: 'Asia/Yerevan',
    });
  });

  it('is the last week up to today there when nothing is said', () => {
    expect(parseRange({}, now)).toEqual({
      from: '2026-11-29',
      to: '2026-12-05',
      tz: 'Europe/Madrid',
    });
    expect(parseRange({ tz: 'Asia/Yerevan' }, now).to).toBe('2026-12-06');
  });

  it('turns backwards days around and keeps a year at most', () => {
    expect(parseRange({ from: '2026-12-04', to: '2026-12-01' }, now)).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-04',
    });
    expect(parseRange({ from: '2020-01-01', to: '2026-12-31' }, now).from).toBe('2025-12-31');
  });

  it('ignores what is not a day or a zone', () => {
    const range = parseRange({ from: '2026-02-30', to: "'; DROP", tz: '+04:00' }, now);
    expect(range).toEqual({ from: '2026-11-29', to: '2026-12-05', tz: 'Europe/Madrid' });
    expect(parseRange({ tz: 'Mars/Olympus' }, now).tz).toBe('Europe/Madrid');
  });
});

describe('where a visit came from', () => {
  const ad = {
    ts: 1,
    landing: '/tocadores',
    clickId: 'Cj0KCQ',
    clickIdParam: 'gclid',
    network: 'google_ads',
    utm_source: 'google',
    utm_medium: 'cpc',
    utm_campaign: 'tocadores-dic',
    utm_term: 'tocador con luces',
    junk: '<b>x</b>',
  };

  it('keeps the link’s markers, cleaned like an order’s, without the time stamp', () => {
    const { attribution } = parseVisit({ key: KEY, path: '/', attribution: ad }).visit;
    expect(attribution).toEqual({
      landing: '/tocadores',
      clickId: 'Cj0KCQ',
      clickIdParam: 'gclid',
      network: 'google_ads',
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'tocadores-dic',
      utm_term: 'tocador con luces',
    });
    expect(parseVisit({ key: KEY, path: '/', attribution: 'nope' }).visit.attribution).toBe(null);
  });

  it('names the channel the way «Заявки» do, falling back to the host', () => {
    expect(visitChannel({ attribution: ad, source: 'google.com' })).toBe(
      'Google Ads — «tocadores-dic»',
    );
    expect(
      visitChannel({ attribution: { utm_source: 'ig', utm_medium: 'paid' }, source: '' }),
    ).toBe('Instagram');
    expect(visitChannel({ attribution: null, source: 'l.instagram.com' })).toBe('Instagram');
    expect(visitChannel({ attribution: null, source: '' })).toBe('Directo / desconocido');
  });

  it('lists the utm fields as they came, and the click id by name only', () => {
    expect(visitMarkers(ad)).toEqual([
      { name: 'utm_source', value: 'google' },
      { name: 'utm_medium', value: 'cpc' },
      { name: 'utm_campaign', value: 'tocadores-dic' },
      { name: 'utm_term', value: 'tocador con luces' },
      { name: 'gclid', value: 'есть' },
    ]);
    expect(visitMarkers(null)).toEqual([]);
  });
});

describe('visitSummary', () => {
  it('lists each visit with its link’s markers, to filter by', async () => {
    const row = {
      id: '5',
      created_at: new Date('2026-12-05T10:00:00Z'),
      path: '/',
      source: '',
      attribution: { utm_source: 'ig', clickIdParam: 'fbclid', clickId: 'secret' },
      pages: 1,
      clicks: 0,
    };
    const query = vi
      .spyOn(pool, 'query')
      .mockResolvedValueOnce({ rows: [{ count: 1 }] })
      .mockResolvedValueOnce({ rows: [row] });
    const { list } = await visitSummary({ from: '2026-12-05', to: '2026-12-05', tz: 'UTC' });
    expect(list[0].markers).toEqual([
      { name: 'utm_source', value: 'ig' },
      { name: 'fbclid', value: 'есть' },
    ]);
    query.mockRestore();
  });
});
