import { describe, expect, it } from 'vitest';
import { mergeSettings } from './settings.js';

describe('server settings — home catalog', () => {
  it('keeps the new block enabled for older settings and persists its switch', () => {
    expect(mergeSettings({}).blocks.homeCatalog).toBe(true);
    expect(mergeSettings({}).blocks.homeCatalogDesktop).toBe(true);
    expect(mergeSettings({ blocks: { homeCatalog: false } }).blocks.homeCatalog).toBe(false);
    expect(mergeSettings({ blocks: { homeCatalogDesktop: false } }).blocks.homeCatalogDesktop).toBe(
      false,
    );
  });

  it('keeps the edited section title', () => {
    const texts = { es: { 'section.homeCatalog.title': 'Ofertas' }, en: {} };
    expect(mergeSettings({ texts }).texts.es['section.homeCatalog.title']).toBe('Ofertas');
  });

  it('persists the chosen product order without duplicate ids', () => {
    expect(mergeSettings({}).homeCatalogOrder).toEqual([]);
    expect(mergeSettings({ homeCatalogOrder: [' B ', 'A', 'B', null] }).homeCatalogOrder).toEqual([
      'B',
      'A',
    ]);
  });
});

describe('server settings — home navigation', () => {
  it('persists independently enabled scroll links and keeps old settings unchanged', () => {
    expect(mergeSettings({}).homeNavigation).toEqual({
      catalogScroll: false,
      contactsScroll: false,
    });
    expect(
      mergeSettings({ homeNavigation: { catalogScroll: true, contactsScroll: true } })
        .homeNavigation,
    ).toEqual({ catalogScroll: true, contactsScroll: true });
    expect(
      mergeSettings({ homeNavigation: { catalogScroll: 'true' } }).homeNavigation.catalogScroll,
    ).toBe(false);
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

describe('server settings — hero countdown', () => {
  it('counts to midnight every day for settings saved before the field existed', () => {
    expect(mergeSettings({}).countdown).toEqual({ mode: 'daily', time: '00:00', until: '' });
  });

  it('persists the mode, the daily time and the fixed date', () => {
    const countdown = { mode: 'until', time: '20:30', until: '2026-12-24T23:59' };
    expect(mergeSettings({ countdown }).countdown).toEqual(countdown);
  });

  it('drops values that are not a time or a date', () => {
    const out = mergeSettings({
      countdown: { mode: 'weekly', time: '24:00', until: 'mañana' },
    }).countdown;
    expect(out).toEqual({ mode: 'daily', time: '00:00', until: '' });
  });
});

describe('server settings — gift offer in the hero', () => {
  it('runs until 20 December for settings saved before the field existed', () => {
    expect(mergeSettings({}).giftPromo).toMatchObject({ enabled: true, until: '2026-12-20T23:59' });
  });

  it('persists the switch and the end date, an empty date included', () => {
    const giftPromo = { enabled: false, until: '2026-12-24T23:59' };
    expect(mergeSettings({ giftPromo }).giftPromo).toMatchObject(giftPromo);
    expect(mergeSettings({ giftPromo: { enabled: true, until: '' } }).giftPromo).toMatchObject({
      enabled: true,
      until: '',
    });
  });

  it('drops values that are not a switch or a date', () => {
    expect(mergeSettings({ giftPromo: { enabled: 1, until: 'mañana' } }).giftPromo).toMatchObject({
      enabled: true,
      until: '2026-12-20T23:59',
    });
  });
});

describe('server settings — the gift offer’s piece and section', () => {
  it('keeps them, trimmed, and falls back on the default for anything else', async () => {
    const { mergeSettings } = await import('./settings.js');
    expect(
      mergeSettings({ giftPromo: { productId: ' X-1 ', category: 'espejos' } }).giftPromo,
    ).toMatchObject({
      productId: 'X-1',
      category: 'espejos',
    });
    expect(mergeSettings({ giftPromo: { productId: 5 } }).giftPromo).toMatchObject({
      productId: 'Espejo-M-01',
      category: 'tocadores',
    });
    expect(mergeSettings({ giftPromo: { productId: '' } }).giftPromo.productId).toBe('');
  });

  it('keeps the picture for the mark, an emptied one included', async () => {
    const { mergeSettings } = await import('./settings.js');
    expect(
      mergeSettings({ giftPromo: { badgeImage: '/uploads/x.png' } }).giftPromo.badgeImage,
    ).toBe('/uploads/x.png');
    expect(mergeSettings({ giftPromo: { badgeImage: '' } }).giftPromo.badgeImage).toBe('');
    expect(mergeSettings({}).giftPromo.badgeImage).toMatch(/^\/uploads\//);
  });
});

describe('server settings — hero banner switches', () => {
  it('keeps the phone and wide-screen switches apart, off by default', () => {
    expect(mergeSettings({}).hero).toMatchObject({
      imageOnlyMobile: false,
      imageOnlyDesktop: false,
    });
    const hero = { imageOnlyMobile: true, imageOnlyDesktop: false };
    expect(mergeSettings({ hero }).hero).toMatchObject(hero);
    expect(mergeSettings({ hero: { imageOnlyMobile: 1 } }).hero.imageOnlyMobile).toBe(false);
  });

  it('turns the old single switch into both', () => {
    expect(mergeSettings({ hero: { imageOnly: true } }).hero).toMatchObject({
      imageOnlyMobile: true,
      imageOnlyDesktop: true,
    });
  });
});
