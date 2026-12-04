import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentVisitKey, recordClick, recordPage, visitSource } from './siteStats.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

const sent = () =>
  fetch.mock.calls.map(([url, init]) => ({
    url,
    body: JSON.parse(init.body),
    keepalive: init.keepalive,
  }));

describe('siteStats', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true })),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('begins a visit on the tab’s first page and adds the rest to it', () => {
    const storage = memoryStorage();
    recordPage('/tocadores', {
      storage,
      referrer: 'https://www.instagram.com/',
      url: 'https://makeup-muebles.com/tocadores?utm_source=ig&utm_medium=paid&utm_campaign=dic&fbclid=AbC',
      dev: false,
    });
    recordPage('/tocadores/T-01', { storage, dev: false });

    const [visit, page] = sent();
    expect(visit.url).toBe('/api/stats/visit');
    expect(visit.body).toEqual({
      key: currentVisitKey(storage),
      path: '/tocadores',
      source: 'instagram.com',
      // This visit's own link, not the 90-day memory the order form keeps.
      attribution: {
        landing: '/tocadores',
        clickId: 'AbC',
        clickIdParam: 'fbclid',
        network: 'meta_ads',
        utm_source: 'ig',
        utm_medium: 'paid',
        utm_campaign: 'dic',
        referrer: 'https://www.instagram.com/',
      },
    });
    expect(visit.keepalive).toBe(true);
    expect(page).toEqual({
      url: '/api/stats/page',
      body: { key: currentVisitKey(storage), path: '/tocadores/T-01' },
      keepalive: true,
    });
  });

  it('ties a press to the visit', () => {
    const storage = memoryStorage();
    recordPage('/', { storage, dev: false });
    recordClick('confirm', 'T-01', 'sent', { storage, dev: false });
    expect(sent()[1]).toMatchObject({
      url: '/api/stats/click',
      body: {
        kind: 'confirm',
        productId: 'T-01',
        outcome: 'sent',
        visitKey: currentVisitKey(storage),
      },
    });
  });

  it('sends nothing from local dev, where the API is the live one', () => {
    recordPage('/', { storage: memoryStorage(), dev: true });
    recordClick('reserve', 'T-01', undefined, { dev: true });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('never throws at the customer', () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('blocked');
    });
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
    };
    expect(() => recordPage('/', { storage: broken, dev: false })).not.toThrow();
    expect(() =>
      recordClick('reserve', 'T-01', undefined, { storage: broken, dev: false }),
    ).not.toThrow();
  });

  it('names where a visit came from, but not the shop’s own domains', () => {
    expect(visitSource('https://l.facebook.com/l.php?u=x')).toBe('l.facebook.com');
    expect(visitSource('https://www.makeup-muebles.com/tocadores')).toBe('');
    expect(visitSource('https://hsmuebles.es/')).toBe('');
    expect(visitSource('')).toBe('');
  });
});
