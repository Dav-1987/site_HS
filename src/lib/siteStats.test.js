import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  currentVisitKey,
  recordClick,
  recordPage,
  visitSource,
  watchScreenTime,
} from './siteStats.js';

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
    const visitorStorage = memoryStorage();
    recordPage('/tocadores', {
      storage,
      visitorStorage,
      now: 1_000,
      shown: true,
      referrer: 'https://www.instagram.com/',
      url: 'https://makeup-muebles.com/tocadores?utm_source=ig&utm_medium=paid&utm_campaign=dic&fbclid=AbC',
      dev: false,
    });
    recordPage('/tocadores/T-01', { storage, now: 13_000, shown: true, dev: false });

    const [visit, page] = sent();
    expect(visit.url).toBe('/api/stats/visit');
    expect(visit.body).toEqual({
      key: currentVisitKey(storage),
      path: '/tocadores',
      visitor: visitorStorage.getItem('mm_visitor'),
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
      body: { key: currentVisitKey(storage), path: '/tocadores/T-01', seconds: 12 },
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

  it('knows the same browser on its next visit', () => {
    const visitorStorage = memoryStorage();
    recordPage('/', { storage: memoryStorage(), visitorStorage, dev: false });
    recordPage('/', { storage: memoryStorage(), visitorStorage, dev: false });
    const [first, second] = sent();
    expect(first.body.visitor).toBeTruthy();
    expect(second.body.visitor).toBe(first.body.visitor);
    expect(second.body.key).not.toBe(first.body.key);
  });

  it('counts only the time the tab is on screen, and reports it on leaving', () => {
    const storage = memoryStorage();
    let time = 0;
    let state = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => state);
    const turn = (next) => {
      state = next;
      document.dispatchEvent(new Event('visibilitychange'));
    };
    recordPage('/', { storage, visitorStorage: memoryStorage(), now: time, dev: false });
    const stop = watchScreenTime({ storage, dev: false, now: () => time });

    time = 20_000;
    turn('hidden');
    // Closing right after: the stretch is already counted, nothing to add.
    window.dispatchEvent(new Event('pagehide'));
    time = 500_000; // away in another app
    turn('visible');
    time = 505_000;
    turn('hidden');
    // Left on screen for hours: half an hour of it counts.
    turn('visible');
    time = 505_000 + 5 * 3_600_000;
    window.dispatchEvent(new Event('pagehide'));
    stop();
    turn('visible');
    turn('hidden');

    const times = sent().filter((s) => s.url === '/api/stats/time');
    expect(times.map((t) => t.body.seconds)).toEqual([20, 25, 1825]);
    expect(times.every((t) => t.keepalive)).toBe(true);
    vi.restoreAllMocks();
  });
});
