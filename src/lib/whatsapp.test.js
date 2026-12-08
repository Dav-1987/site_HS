import { describe, expect, it } from 'vitest';
import { reservationMessage, whatsappChatUrl, whatsappNumber } from './whatsapp.js';
import { translations } from '../i18n/translations.js';

const tr = (lang) => (key) => translations[lang][key] ?? key;
const URL_ = 'https://makeup-muebles.com/tocadores/Tocador-L-22';

describe('whatsappNumber', () => {
  it('reads the catalog link the shop ships with', () => {
    expect(whatsappNumber('https://wa.me/c/34614848301')).toBe('34614848301');
  });

  it('reads a plain chat link and the long form', () => {
    expect(whatsappNumber('https://wa.me/34614848301')).toBe('34614848301');
    expect(whatsappNumber('https://wa.me/34614848301?text=hola')).toBe('34614848301');
    expect(whatsappNumber('https://api.whatsapp.com/send?phone=+34614848301')).toBe('34614848301');
  });

  it('gives up on anything without a number', () => {
    expect(whatsappNumber('')).toBeNull();
    expect(whatsappNumber(undefined)).toBeNull();
    expect(whatsappNumber('not a url')).toBeNull();
    expect(whatsappNumber('https://wa.me/message/ABCDEF')).toBeNull();
    expect(whatsappNumber('https://instagram.com/34614848301')).toBeNull();
  });
});

describe('whatsappChatUrl', () => {
  it('opens a chat with the text typed in', () => {
    const href = whatsappChatUrl('34614848301', '¡Hola! 130 × 40 cm\nhttps://x.es/a');
    expect(href.startsWith('https://wa.me/34614848301?text=')).toBe(true);
    expect(decodeURIComponent(href.split('text=')[1])).toBe('¡Hola! 130 × 40 cm\nhttps://x.es/a');
  });
});

describe('whatsappChatUrl without a message', () => {
  it('opens an empty chat', () => {
    expect(whatsappChatUrl('34614848301', '')).toBe('https://wa.me/34614848301');
    expect(whatsappChatUrl('34614848301', false)).toBe('https://wa.me/34614848301');
  });
});

describe('reservationMessage', () => {
  const item = 'Tocador 130 × 40 × 160 cm';

  it('names the gift and the bulbs when the piece comes with both', () => {
    expect(
      reservationMessage({ t: tr('es'), item, gift: 'Estantería', bulbs: true, url: URL_ }),
    ).toBe(
      `¡Hola! Quiero hacer una reserva: Tocador 130 × 40 × 160 cm (con Estantería y bombillas LED de regalo)\n${URL_}`,
    );
  });

  it('names whichever one there is', () => {
    expect(reservationMessage({ t: tr('es'), item, gift: '', bulbs: true, url: URL_ })).toBe(
      `¡Hola! Quiero hacer una reserva: ${item} (con bombillas LED de regalo)\n${URL_}`,
    );
    expect(
      reservationMessage({ t: tr('es'), item, gift: '2 × Estantería', bulbs: false, url: URL_ }),
    ).toBe(`¡Hola! Quiero hacer una reserva: ${item} (con 2 × Estantería de regalo)\n${URL_}`);
  });

  it('adds no brackets when nothing comes free', () => {
    expect(reservationMessage({ t: tr('es'), item, gift: null, bulbs: false, url: URL_ })).toBe(
      `¡Hola! Quiero hacer una reserva: ${item}\n${URL_}`,
    );
  });

  it('speaks English on the English pages', () => {
    expect(
      reservationMessage({ t: tr('en'), item, gift: 'Shelving Unit', bulbs: true, url: URL_ }),
    ).toBe(
      `Hi! I’d like to make a reservation: ${item} (with Shelving Unit and LED bulbs as a gift)\n${URL_}`,
    );
  });
});

describe('reservationMessage link', () => {
  const item = 'Tocador 130 × 40 × 160 cm';
  const base = { item, gift: '', bulbs: false, url: URL_ };

  it('can leave the link out', () => {
    expect(reservationMessage({ t: tr('es'), ...base, withLink: false })).toBe(
      `¡Hola! Quiero hacer una reserva: ${item}`,
    );
  });

  it('drops the gifts bracket when the gifts are switched off', () => {
    expect(
      reservationMessage({
        t: tr('es'),
        ...base,
        gift: 'Estantería',
        bulbs: true,
        withGifts: false,
      }),
    ).toBe(`¡Hola! Quiero hacer una reserva: ${item}
${URL_}`);
  });

  it('leaves the bulbs out of the gifts when they are switched off', () => {
    expect(
      reservationMessage({
        t: tr('es'),
        ...base,
        gift: 'Estantería',
        bulbs: true,
        withBulbs: false,
      }),
    ).toBe(`¡Hola! Quiero hacer una reserva: ${item} (con Estantería de regalo)
${URL_}`);
    expect(reservationMessage({ t: tr('es'), ...base, bulbs: true, withBulbs: false })).toBe(
      `¡Hola! Quiero hacer una reserva: ${item}
${URL_}`,
    );
  });

  it('puts the link where the edited line says', () => {
    const t = (k) => (k === 'order.whatsapp.link' ? 'Mira: {url}' : tr('es')(k));
    expect(reservationMessage({ t, ...base })).toBe(
      `¡Hola! Quiero hacer una reserva: ${item}\nMira: ${URL_}`,
    );
  });
});
