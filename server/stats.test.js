// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  channelCounts,
  cleanPath,
  cleanVisitKey,
  parseClick,
  parseDays,
  parsePage,
  parseVisit,
  visitChannel,
  visitMarkers,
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
      visit: { key: KEY, path: '/tocadores', source: 'instagram.com', attribution: null },
    });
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

  it('adds up channels that differ only in what does not name them', () => {
    expect(
      channelCounts([
        { source: 'google.com', network: 'google_ads', utm_campaign: 'a', count: 2 },
        { source: '', network: 'google_ads', utm_campaign: 'a', count: 3 },
        { source: 'l.instagram.com', count: 4 },
        { source: 'www.instagram.com', count: 1 },
      ]),
    ).toEqual([
      { channel: 'Google Ads — «a»', count: 5 },
      { channel: 'Instagram', count: 5 },
    ]);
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
