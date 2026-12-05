// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createStatsHandlers, isRobot } from './stats-handler.js';

const PHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 347.0.0.21.95';
const KEY = '3f2b8c1e-9a4d-4f6b-8e2a-1c5d7e9f0a3b';

function response() {
  return {
    statusCode: 200,
    status: vi.fn(function setStatus(code) {
      this.statusCode = code;
      return this;
    }),
    json: vi.fn(function sendJson() {
      return this;
    }),
    end: vi.fn(),
  };
}

const request = (body, userAgent = PHONE) => ({ body, ip: '88.26.1.1', get: () => userAgent });

function setup(overrides = {}) {
  const deps = {
    readOrSeedCatalog: vi.fn(async () => [{ slug: 'tocadores', products: [{ id: 'T-01' }] }]),
    resolveOrderProduct: vi.fn((_, id) =>
      id === 'T-01' ? { productId: 'T-01', productName: 'Tocador 100 × 40 cm' } : null,
    ),
    saveClick: vi.fn(async () => {}),
    saveVisit: vi.fn(async () => true),
    savePage: vi.fn(async () => true),
    saveTime: vi.fn(async () => true),
    countryOf: vi.fn(() => 'ES'),
    ...overrides,
  };
  return { deps, handlers: createStatsHandlers(deps) };
}

describe('POST /api/stats/click', () => {
  it('saves the press with the catalog name and the country, not the IP', async () => {
    const { deps, handlers } = setup();
    const res = response();
    await handlers.handleClick(
      request({ kind: 'whatsapp', productId: 'T-01', visitKey: KEY }),
      res,
    );
    expect(res.statusCode).toBe(204);
    expect(deps.countryOf).toHaveBeenCalledWith('88.26.1.1');
    expect(deps.saveClick).toHaveBeenCalledWith({
      kind: 'whatsapp',
      productId: 'T-01',
      outcome: null,
      visitKey: KEY,
      productName: 'Tocador 100 × 40 cm',
      country: 'ES',
    });
    expect(JSON.stringify(deps.saveClick.mock.calls)).not.toContain('88.26.1.1');
  });

  it('does not count a product the catalog does not have', async () => {
    const { deps, handlers } = setup();
    const res = response();
    await handlers.handleClick(request({ kind: 'reserve', productId: 'Nope' }), res);
    expect(res.statusCode).toBe(204);
    expect(deps.saveClick).not.toHaveBeenCalled();
  });

  it('does not count robots, Google Shopping’s test buyer included', async () => {
    const { deps, handlers } = setup();
    for (const ua of [
      'Mozilla/5.0 (X11; Linux x86_64; Storebot-Google/1.0) Chrome/147.0.0.0 Safari/537.36',
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'Mozilla/5.0 HeadlessChrome/120.0.0.0',
      '',
    ]) {
      await handlers.handleClick(request({ kind: 'reserve', productId: 'T-01' }, ua), response());
    }
    expect(deps.saveClick).not.toHaveBeenCalled();
  });

  it('turns away a malformed report', async () => {
    const { deps, handlers } = setup();
    const res = response();
    await handlers.handleClick(request({ kind: 'reserve' }), res);
    expect(res.statusCode).toBe(400);
    expect(deps.saveClick).not.toHaveBeenCalled();
  });

  it('still answers 204 when the database is down', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { handlers } = setup({ saveClick: vi.fn(async () => Promise.reject(new Error('down'))) });
    const res = response();
    await handlers.handleClick(request({ kind: 'reserve', productId: 'T-01' }), res);
    expect(res.statusCode).toBe(204);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe('POST /api/stats/visit and /page', () => {
  it('begins a visit with the country', async () => {
    const { deps, handlers } = setup();
    await handlers.handleVisit(
      request({ key: KEY, path: '/tocadores', source: 'instagram.com' }),
      response(),
    );
    expect(deps.saveVisit).toHaveBeenCalledWith({
      key: KEY,
      path: '/tocadores',
      source: 'instagram.com',
      attribution: null,
      visitor: null,
      country: 'ES',
    });
  });

  it('adds a page to it', async () => {
    const { deps, handlers } = setup();
    await handlers.handlePage(request({ key: KEY, path: '/tocadores/T-01' }), response());
    expect(deps.savePage).toHaveBeenCalledWith({
      key: KEY,
      path: '/tocadores/T-01',
      seconds: null,
    });
  });

  it('does not count a robot’s visit', async () => {
    const { deps, handlers } = setup();
    await handlers.handleVisit(
      request({ key: KEY, path: '/' }, 'Mozilla/5.0 (compatible; bingbot/2.0)'),
      response(),
    );
    expect(deps.saveVisit).not.toHaveBeenCalled();
  });
});

describe('isRobot', () => {
  it('lets people through', () => {
    expect(isRobot(PHONE)).toBe(false);
    expect(
      isRobot(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      ),
    ).toBe(false);
  });
});

describe('POST /api/stats/time', () => {
  it('saves the time on screen, and nothing for a robot', async () => {
    const { deps, handlers } = setup();
    const res = response();
    await handlers.handleTime(request({ key: KEY, seconds: 95 }), res);
    expect(res.statusCode).toBe(204);
    await handlers.handleTime(request({ key: KEY, seconds: 95 }, 'Googlebot'), response());
    expect(deps.saveTime).toHaveBeenCalledTimes(1);
    expect(deps.saveTime).toHaveBeenCalledWith({ key: KEY, seconds: 95 });
  });
});
