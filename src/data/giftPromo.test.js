import { describe, expect, it } from 'vitest';
import { activeGiftPromo, giftPromoDate, giftPromoLeft, giftPromoOver } from './giftPromo.js';
import { categoryHasGift, giftedWith, productGift } from './catalog.js';
import { sanitizeGiftPromo } from './settings.js';

describe('giftPromoDate', () => {
  it('prints the day of the end date, in capitals, in the page language', () => {
    expect(giftPromoDate('2026-12-20T23:59')).toBe('20 DE DICIEMBRE');
    expect(giftPromoDate('2026-12-20T23:59', 'es')).toBe('20 DE DICIEMBRE');
    expect(giftPromoDate('2027-01-06T23:59', 'en')).toBe('6 JANUARY');
  });

  it('follows the written date, whatever the time zone of the reader', () => {
    // 00:30 on the 21st is still the 21st, not the 20th in UTC.
    expect(giftPromoDate('2026-12-21T00:30')).toBe('21 DE DICIEMBRE');
  });

  it('is empty without a real date', () => {
    expect(giftPromoDate('')).toBe('');
    expect(giftPromoDate('2026-02-30T10:00')).toBe('');
    expect(giftPromoDate(undefined)).toBe('');
  });
});

describe('giftPromoOver / giftPromoLeft', () => {
  const until = '2026-12-20T23:59'; // 22:59 UTC in winter

  it('counts to the end date on Madrid’s clock', () => {
    expect(giftPromoOver(until, Date.parse('2026-12-20T22:58:00Z'))).toBe(false);
    expect(giftPromoLeft(until, Date.parse('2026-12-20T22:58:00Z'))).toBe(60_000);
    expect(giftPromoOver(until, Date.parse('2026-12-20T22:59:00Z'))).toBe(true);
    expect(giftPromoLeft(until, Date.parse('2026-12-21T08:00:00Z'))).toBe(0);
  });

  it('never ends without a date', () => {
    expect(giftPromoOver('', Date.parse('2030-01-01T00:00:00Z'))).toBe(false);
  });
});

describe('sanitizeGiftPromo', () => {
  it('runs until 20 December unless /admin says otherwise', () => {
    expect(sanitizeGiftPromo(undefined)).toMatchObject({
      enabled: true,
      until: '2026-12-20T23:59',
    });
  });

  it('keeps what /admin set, an empty date included', () => {
    expect(sanitizeGiftPromo({ enabled: false, until: '2026-12-24T23:59' })).toMatchObject({
      enabled: false,
      until: '2026-12-24T23:59',
    });
    expect(sanitizeGiftPromo({ enabled: true, until: '' })).toMatchObject({
      enabled: true,
      until: '',
    });
  });

  it('takes the mark’s picture from /admin, the default one when never saved', () => {
    expect(sanitizeGiftPromo(undefined).badgeImage).toMatch(/^\/uploads\/.+\.png$/);
    expect(sanitizeGiftPromo({ badgeImage: ' /uploads/x.png ' }).badgeImage).toBe('/uploads/x.png');
    expect(sanitizeGiftPromo({ badgeImage: '' }).badgeImage).toBe('');
  });

  it('falls back on the default for anything else', () => {
    expect(sanitizeGiftPromo({ enabled: 'yes', until: 'mañana' })).toMatchObject({
      enabled: true,
      until: '2026-12-20T23:59',
    });
  });
});

describe('the gift offer added to a section', () => {
  const mirror = {
    id: 'Espejo-M-01',
    name: 'Espejo | Hollywood',
    subtitle: '60 × 80 cm',
    price: 199,
    image: '/m.webp',
    visibility: 'public',
  };
  const shelf = {
    id: 'E-002',
    name: 'Estantería',
    price: 110,
    image: '/e.webp',
    visibility: 'unlisted',
  };
  const withShelf = {
    id: 'A-02',
    name: 'Tocador A-02',
    gift: { mode: 'own', source: 'catalog', productId: 'E-002', qty: 2 },
  };
  const giftOff = { id: 'B-01', name: 'Tocador B-01', gift: { mode: 'off' } };
  const withMirror = {
    id: 'A-01',
    name: 'Tocador A-01',
    gift: { mode: 'own', source: 'catalog', productId: 'Espejo-M-01' },
  };
  const tocadores = {
    slug: 'tocadores',
    name: { es: 'Tocadores' },
    gift: {},
    products: [withShelf, giftOff, withMirror, shelf],
  };
  const espejos = { slug: 'espejos', name: { es: 'Espejos' }, gift: {}, products: [mirror] };
  const cats = [tocadores, espejos];
  const promo = { enabled: true, until: '', productId: 'Espejo-M-01', category: 'tocadores' };

  it('adds the piece in front of the product’s own gift, names and values together', () => {
    const gift = productGift(cats, withShelf, tocadores, 'es', promo);
    expect(gift.name).toBe('Espejo 60 × 80 cm y 2 × Estantería');
    expect(gift.shortName).toBe('Espejo + 2 × Estantería');
    expect(gift.price).toBe(199 + 220);
    expect(gift.images).toEqual(['/m.webp', '/e.webp']);
    expect(gift.badgeImage).toBe('/m.webp');
    expect(gift.promo).toBe(true);
  });

  it('keeps the product’s own picture for the mark, when it has one', () => {
    const drawn = { ...withShelf, gift: { ...withShelf.gift, badgeImage: '/uploads/bow.png' } };
    const gift = productGift(cats, drawn, tocadores, 'es', promo);
    expect(gift.badgeImage).toBe('/uploads/bow.png');
    expect(gift.images).toEqual(['/m.webp', '/e.webp']);
    expect(gift.shortName).toBe('Espejo + 2 × Estantería');
    const blank = { ...withShelf, gift: { ...withShelf.gift, badgeImage: '  ' } };
    expect(productGift(cats, blank, tocadores, 'es', promo).badgeImage).toBe('/m.webp');
  });

  it('shows the offer’s own picture on every product of the section', () => {
    const drawn = { ...promo, badgeImage: '/uploads/mirror-bow.png' };
    const ownCrop = { ...withShelf, gift: { ...withShelf.gift, badgeImage: '/uploads/shelf.png' } };
    for (const product of [withShelf, ownCrop, giftOff, withMirror]) {
      expect(productGift(cats, product, tocadores, 'es', drawn).badgeImage).toBe(
        '/uploads/mirror-bow.png',
      );
    }
    // A crop drawn for the very same piece on the product itself still wins.
    const mirrorCrop = { ...withMirror, gift: { ...withMirror.gift, badgeImage: '/uploads/a.png' } };
    expect(productGift(cats, mirrorCrop, tocadores, 'es', drawn).badgeImage).toBe('/uploads/a.png');
    // Once the offer is over each product shows its own picture again.
    expect(productGift(cats, ownCrop, tocadores, 'es', null).badgeImage).toBe('/uploads/shelf.png');
  });

  it('gives it to a product whose own gift is switched off', () => {
    expect(productGift(cats, giftOff, tocadores, 'es', promo)?.shortName).toBe('Espejo');
  });

  it('does not give the same piece twice', () => {
    expect(productGift(cats, withMirror, tocadores, 'es', promo)).toMatchObject({
      shortName: 'Espejo',
      promo: true,
    });
  });

  it('leaves unlisted pieces, other sections, and every product once it is over', () => {
    expect(productGift(cats, shelf, tocadores, 'es', promo)).toBeNull();
    expect(productGift(cats, mirror, espejos, 'es', promo)).toBeNull();
    expect(productGift(cats, giftOff, tocadores, 'es', null)).toBeNull();
    expect(productGift(cats, withShelf, tocadores, 'es', null)?.shortName).toBe('2 × Estantería');
  });

  it('writes "and" in English', () => {
    expect(productGift(cats, withShelf, tocadores, 'en', promo)?.name).toMatch(/ and 2 × /);
  });

  it('marks the section and says on the piece’s page what it comes with', () => {
    expect(categoryHasGift(cats, { ...tocadores, products: [giftOff] }, promo)).toBe(true);
    expect(categoryHasGift(cats, { ...tocadores, products: [giftOff] }, null)).toBe(false);
    expect(giftedWith(cats, mirror, 'es', promo)).toEqual({
      name: 'Tocadores',
      href: '/tocadores',
    });
  });

  it('activeGiftPromo: on and not past its end, else null', () => {
    const now = Date.parse('2026-12-19T11:00:00Z');
    expect(activeGiftPromo({ ...promo, until: '2026-12-20T23:59' }, now)).toBeTruthy();
    expect(activeGiftPromo({ ...promo, until: '2026-12-18T23:59' }, now)).toBeNull();
    expect(activeGiftPromo({ ...promo, enabled: false }, now)).toBeNull();
    expect(activeGiftPromo(null, now)).toBeNull();
  });
});
