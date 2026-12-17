import { describe, it, expect } from 'vitest';
import {
  BLOCKS,
  BLOCKS_OFF_BY_DEFAULT,
  featuredLayouts,
  mergeSettings,
  posterFor,
} from './settings.js';
// The pulled snapshot of the admin settings: read from it, so a new campaign
// photo there does not fail the test.
import snapshot from './settings.default.json';

describe('mergeSettings — Black Friday images', () => {
  it('fills settings saved before the campaign and keeps separately selected photos', () => {
    expect(mergeSettings({}).blackFridayHero).toEqual({
      image: snapshot.blackFridayHero.image,
      imageMobile: '',
    });
    expect(
      mergeSettings({
        blackFridayHero: { image: ' /uploads/desktop.jpg ', imageMobile: ' /uploads/mobile.jpg ' },
      }).blackFridayHero,
    ).toEqual({ image: '/uploads/desktop.jpg', imageMobile: '/uploads/mobile.jpg' });
  });
});

describe('mergeSettings — Christmas hero photo', () => {
  it('starts empty, so the original picture shows, and keeps both photos once chosen', () => {
    expect(mergeSettings({}).navidadHero).toEqual({ image: '', imageMobile: '' });
    expect(
      mergeSettings({
        navidadHero: { image: ' /uploads/table.jpg ', imageMobile: ' /uploads/table-m.jpg ' },
      }).navidadHero,
    ).toEqual({ image: '/uploads/table.jpg', imageMobile: '/uploads/table-m.jpg' });
    expect(mergeSettings({ navidadHero: { image: 42 } }).navidadHero.image).toBe('');
  });
});

describe('mergeSettings — home catalog', () => {
  it('keeps the section on for older settings and allows turning it off', () => {
    expect(mergeSettings({}).blocks.homeCatalog).toBe(true);
    expect(mergeSettings({}).blocks.homeCatalogDesktop).toBe(true);
    expect(mergeSettings({ blocks: { homeCatalog: false } }).blocks.homeCatalog).toBe(false);
    expect(mergeSettings({ blocks: { homeCatalogDesktop: false } }).blocks.homeCatalogDesktop).toBe(
      false,
    );
  });

  it('preserves an edited section title in both languages', () => {
    const texts = {
      es: { 'section.homeCatalog.title': 'Ofertas' },
      en: { 'section.homeCatalog.title': 'Offers' },
    };
    expect(mergeSettings({ texts }).texts).toEqual(texts);
  });

  it('keeps a clean product order and defaults older settings to catalog order', () => {
    expect(mergeSettings({}).homeCatalogOrder).toEqual([]);
    expect(
      mergeSettings({ homeCatalogOrder: [' B ', 'A', 'B', '', null, 'C'] }).homeCatalogOrder,
    ).toEqual(['B', 'A', 'C']);
  });
});

describe('mergeSettings — home navigation', () => {
  it('keeps existing page links until an admin enables each scroll option', () => {
    expect(mergeSettings({}).homeNavigation).toEqual({
      catalogScroll: false,
      contactsScroll: false,
    });
    expect(
      mergeSettings({ homeNavigation: { catalogScroll: true, contactsScroll: false } })
        .homeNavigation,
    ).toEqual({ catalogScroll: true, contactsScroll: false });
    expect(
      mergeSettings({ homeNavigation: { catalogScroll: 'yes', contactsScroll: 1 } }).homeNavigation,
    ).toEqual({ catalogScroll: false, contactsScroll: false });
  });
});

describe('mergeSettings — featuredCards', () => {
  it('keeps valid cards with trimmed fields, in order', () => {
    const out = mergeSettings({
      featuredCards: [
        { productId: ' p1 ', cover: ' /uploads/a.jpg ', video: ' /uploads/v.mp4 ' },
        { productId: 'p2', cover: '', video: '' },
      ],
    });
    expect(out.featuredCards).toEqual([
      { productId: 'p1', cover: '/uploads/a.jpg', video: '/uploads/v.mp4' },
      { productId: 'p2', cover: '', video: '' },
    ]);
  });

  it('drops cards without a productId and non-object entries', () => {
    const out = mergeSettings({
      featuredCards: [{ cover: 'x' }, null, 'nope', { productId: '   ' }, { productId: 'ok' }],
    });
    expect(out.featuredCards).toEqual([{ productId: 'ok', cover: '', video: '' }]);
  });

  it('caps the list at 12 cards', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ productId: `p${i}` }));
    expect(mergeSettings({ featuredCards: many }).featuredCards).toHaveLength(12);
  });

  it('defaults to an empty array when absent or not an array', () => {
    expect(mergeSettings({}).featuredCards).toEqual([]);
    expect(mergeSettings({ featuredCards: 'nope' }).featuredCards).toEqual([]);
  });
});

describe('mergeSettings — blocks', () => {
  // Проверяем поведение, а не конкретный набор ключей: список BLOCKS растёт,
  // и тест, перечисляющий их вручную, ломается при добавлении каждой секции.
  const optIn = (key) => BLOCKS_OFF_BY_DEFAULT.includes(key);

  it('defaults every block to on when absent, except the opt-in ones', () => {
    const blocks = mergeSettings({}).blocks;
    expect(Object.keys(blocks).sort()).toEqual([...BLOCKS].sort());
    for (const key of BLOCKS) expect(blocks[key]).toBe(!optIn(key));
  });

  it('turns off only the blocks explicitly set to false', () => {
    const out = mergeSettings({ blocks: { featured: false, collections: true } });
    expect(out.blocks.featured).toBe(false);
    for (const key of BLOCKS.filter((k) => k !== 'featured')) {
      expect(out.blocks[key]).toBe(!optIn(key));
    }
  });

  // A settings object saved before a switch existed (or with junk in it) must
  // never change a section — only an explicit boolean flips one.
  it('ignores non-boolean values and unknown keys', () => {
    const out = mergeSettings({
      blocks: { featured: 'nope', featuredDesktop: 'yes', mystery: false },
    });
    expect(Object.keys(out.blocks).sort()).toEqual([...BLOCKS].sort());
    for (const key of BLOCKS) expect(out.blocks[key]).toBe(!optIn(key));
  });

  // The Featured carousel used to be phone-only: a missing desktop flag keeps it so.
  it('keeps Featured phone-only until the PC switch is turned on', () => {
    expect(BLOCKS_OFF_BY_DEFAULT).toContain('featuredDesktop');
    expect(mergeSettings({}).blocks.featuredDesktop).toBe(false);
    expect(mergeSettings({ blocks: { featuredDesktop: true } }).blocks.featuredDesktop).toBe(true);
  });

  it('carries a switch for the reviews section and its home strip', () => {
    expect(BLOCKS).toContain('reviews');
    expect(BLOCKS).toContain('reviewsHome');
  });
});

describe('featuredLayouts', () => {
  it('shows on phones only when nothing was ever switched', () => {
    expect(featuredLayouts(undefined)).toEqual({ mobile: true, desktop: false });
    expect(featuredLayouts({})).toEqual({ mobile: true, desktop: false });
  });

  it('follows each switch on its own', () => {
    expect(featuredLayouts({ featured: false, featuredDesktop: true })).toEqual({
      mobile: false,
      desktop: true,
    });
    expect(featuredLayouts({ featured: false, featuredDesktop: false })).toEqual({
      mobile: false,
      desktop: false,
    });
  });

  it('reads sanitized settings the same as raw ones', () => {
    const blocks = { featured: false, featuredDesktop: true };
    expect(featuredLayouts(mergeSettings({ blocks }).blocks)).toEqual(featuredLayouts(blocks));
  });
});

describe('mergeSettings — reviews', () => {
  it('keeps image and video items in the order they were arranged', () => {
    const out = mergeSettings({
      reviews: [
        { image: '/uploads/a.png' },
        { video: '/uploads/b.mp4' },
        { image: '/uploads/c.png' },
      ],
    });
    expect(out.reviews).toEqual([
      { image: '/uploads/a.png' },
      { video: '/uploads/b.mp4' },
      { image: '/uploads/c.png' },
    ]);
  });

  it('drops rows carrying neither an image nor a video', () => {
    const out = mergeSettings({
      reviews: [{}, { image: '   ' }, null, 'nope', { image: '/uploads/a.png' }],
    });
    expect(out.reviews).toEqual([{ image: '/uploads/a.png' }]);
  });

  // Загрузили один и тот же файл дважды — на стене он должен быть один раз.
  it('de-duplicates repeated uploads', () => {
    const out = mergeSettings({
      reviews: [{ image: '/uploads/a.png' }, { image: '/uploads/a.png' }],
    });
    expect(out.reviews).toHaveLength(1);
  });

  // Строка с обоими полями неоднозначна: побеждает видео, картинка в такой
  // паре — это его постер, а он выводится из пути и не хранится.
  it('resolves an ambiguous row in favour of the video', () => {
    const out = mergeSettings({ reviews: [{ image: '/uploads/a.png', video: '/uploads/b.mp4' }] });
    expect(out.reviews).toEqual([{ video: '/uploads/b.mp4' }]);
  });

  it('defaults to an empty wall', () => {
    expect(mergeSettings({}).reviews).toEqual([]);
    expect(mergeSettings({ reviews: 'nope' }).reviews).toEqual([]);
  });
});

describe('posterFor', () => {
  it('derives the poster path from the clip path', () => {
    expect(posterFor('/uploads/abc.mp4')).toBe('/uploads/abc_poster.jpg');
    expect(posterFor('/uploads/abc.mov')).toBe('/uploads/abc_poster.jpg');
  });

  it('returns nothing for anything that is not an upload', () => {
    expect(posterFor('https://example.com/a.mp4')).toBe('');
    expect(posterFor('')).toBe('');
    expect(posterFor(null)).toBe('');
  });
});

describe('whatsappMessage', () => {
  it('keeps every part unless it is switched off', () => {
    const all = { prefill: true, link: true, gifts: true, bulbs: true };
    expect(mergeSettings({}).whatsappMessage).toEqual(all);
    expect(mergeSettings({ whatsappMessage: { link: false } }).whatsappMessage).toEqual({
      ...all,
      link: false,
    });
    expect(
      mergeSettings({ whatsappMessage: { gifts: false, bulbs: false } }).whatsappMessage,
    ).toEqual({ ...all, gifts: false, bulbs: false });
    expect(mergeSettings({ whatsappMessage: { prefill: false } }).whatsappMessage).toEqual({
      ...all,
      prefill: false,
    });
    expect(
      mergeSettings({ whatsappMessage: { prefill: '', link: 'no', gifts: 0, bulbs: null } })
        .whatsappMessage,
    ).toEqual(all);
  });
});

describe('mergeSettings — hero countdown (mirror of the server)', () => {
  it('keeps what /admin set and drops what is not a time', () => {
    const countdown = { mode: 'until', time: '20:30', until: '2026-12-24T23:59' };
    expect(mergeSettings({ countdown }).countdown).toEqual(countdown);
    expect(mergeSettings({ countdown: { mode: 'x', time: '9:00', until: 1 } }).countdown).toEqual({
      mode: 'daily',
      time: '00:00',
      until: '',
    });
  });
});
