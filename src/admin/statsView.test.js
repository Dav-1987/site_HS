import { describe, expect, it } from 'vitest';
import {
  CLICK_SORTS,
  VISIT_FILTERS,
  VISIT_SORTS,
  clickCounts,
  clicksOfVisits,
  countryName,
  filterOptions,
  filterVisits,
  formatDay,
  formatDuration,
  productTitle,
  rangeFrom,
  readFilters,
  share,
  sinceVisit,
  sortFrom,
  sortRows,
  sourceName,
  summarize,
  visitSeconds,
} from './statsView.js';

// Noon, so the day is the same in whatever zone the tests run.
const NOW = new Date(2026, 11, 5, 12, 0);
const range = (query) => rangeFrom(new URLSearchParams(query), NOW);
const local = (day, hour = 12) => new Date(2026, 11, day, hour).toISOString();

const visit = (id, extra = {}) => ({
  id,
  createdAt: local(id),
  lastAt: local(id),
  activeSeconds: null,
  path: '/',
  label: 'Главная',
  channel: 'Google',
  country: 'ES',
  pages: 1,
  clicks: 0,
  visitNumber: 1,
  previousAt: null,
  ...extra,
});

const VISITS = [
  visit(3, { activeSeconds: 400, pages: 5, clicks: 2, visitNumber: 3 }),
  visit(2, { activeSeconds: 15, country: 'FR', channel: 'Instagram', path: '/contact' }),
  visit(1, { country: null, visitNumber: null }),
];
const ids = (rows) => rows.map((r) => r.id);

describe('statsView period', () => {
  it('is a week by default', () => {
    expect(range('')).toEqual({ period: '7', from: '2026-11-29', to: '2026-12-05' });
    expect(range('period=5').period).toBe('7');
  });

  it('reads the presets', () => {
    expect(range('period=today')).toEqual({
      period: 'today',
      from: '2026-12-05',
      to: '2026-12-05',
    });
    expect(range('period=yesterday')).toMatchObject({ from: '2026-12-04', to: '2026-12-04' });
    expect(range('period=30')).toMatchObject({ from: '2026-11-06', to: '2026-12-05' });
  });

  it('prefers the owner’s own dates, in order', () => {
    expect(range('from=2026-11-01&to=2026-11-10')).toEqual({
      period: null,
      from: '2026-11-01',
      to: '2026-11-10',
    });
    expect(range('from=2026-11-10&to=2026-11-01')).toMatchObject({ from: '2026-11-01' });
    expect(range('from=2026-12-02')).toMatchObject({ from: '2026-12-02', to: '2026-12-05' });
    expect(range('to=2026-12-02')).toMatchObject({ from: '2026-12-02', to: '2026-12-02' });
    expect(range('from=0002-12-02').period).toBe('7');
  });
});

describe('statsView visits', () => {
  it('measures a visit by its time on screen, else by its pages, else not at all', () => {
    expect(visitSeconds(VISITS[0])).toBe(400);
    expect(visitSeconds(visit(1, { lastAt: local(1, 13) }))).toBe(3600);
    expect(visitSeconds(visit(1))).toBe(null);
    expect(visitSeconds(visit(1, { activeSeconds: 0 }))).toBe(0);
  });

  it('says how long, and how long after the visit before', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(40)).toBe('40 с');
    expect(formatDuration(200)).toBe('3 мин 20 с');
    expect(formatDuration(180)).toBe('3 мин');
    expect(formatDuration(3900)).toBe('1 ч 5 мин');
    expect(sinceVisit(visit(5, { previousAt: local(2) }))).toBe('через 3 дн.');
    expect(sinceVisit(visit(5, { previousAt: local(5, 9) }))).toBe('в тот же день');
    expect(sinceVisit(visit(5))).toBe('');
  });

  it('filters by several things at once', () => {
    const pick = (query) => ids(filterVisits(VISITS, readFilters(new URLSearchParams(query))));
    expect(pick('')).toEqual([3, 2, 1]);
    expect(pick('country=unknown')).toEqual([1]);
    expect(pick('channel=Instagram&page=/contact')).toEqual([2]);
    expect(pick('who=back')).toEqual([3]);
    // A visit with no visitor id is neither first nor returning.
    expect(pick('who=new')).toEqual([2]);
    expect(pick('long=10')).toEqual([3, 2]);
    expect(pick('long=60&press=yes')).toEqual([3]);
    expect(pick('press=no')).toEqual([2, 1]);
    expect(pick('who=nobody&long=7')).toEqual([3, 2, 1]);
  });

  it('offers the values the period has, and keeps the chosen one', () => {
    const country = VISIT_FILTERS.find((f) => f.key === 'country');
    expect(filterOptions(country, [VISITS[0]], 'FR')).toEqual([
      { value: 'ES', label: 'Испания (1)' },
      { value: 'FR', label: 'Франция (0)' },
    ]);
  });

  it('sorts visits and presses', () => {
    const by = (key) => ids(sortRows(VISITS, sortFrom(VISIT_SORTS, key)));
    expect(by(null)).toEqual([3, 2, 1]);
    expect(by('old')).toEqual([1, 2, 3]);
    expect(by('long')).toEqual([3, 2, 1]);
    expect(by('pages')).toEqual([3, 2, 1]);
    const clicks = [
      { id: 1, createdAt: local(1), productId: 'B', country: 'FR' },
      { id: 2, createdAt: local(2), productId: 'A', country: 'ES' },
    ];
    expect(ids(sortRows(clicks, sortFrom(CLICK_SORTS, 'product')))).toEqual([2, 1]);
    expect(ids(sortRows(clicks, sortFrom(CLICK_SORTS, 'old')))).toEqual([1, 2]);
  });

  it('counts the listed visits', () => {
    const summary = summarize(VISITS);
    expect(summary.byDay.map((d) => d.day)).toEqual(['2026-12-03', '2026-12-02', '2026-12-01']);
    expect(summary.bySource).toEqual([
      { channel: 'Google', count: 2 },
      { channel: 'Instagram', count: 1 },
    ]);
  });

  it('keeps the presses of the listed visits', () => {
    const clicks = [{ visitId: 3 }, { visitId: 9 }, { visitId: null }];
    expect(clicksOfVisits(clicks, VISITS)).toEqual([{ visitId: 3 }]);
  });
});

describe('statsView names', () => {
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
    expect(formatDay('2026-12-04')).toBe('04.12');
  });
});
