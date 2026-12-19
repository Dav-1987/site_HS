import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import GiftPromoSettingsEditor from './GiftPromoSettingsEditor.jsx';
import { defaultSettings } from '../../data/settings.js';

// 19 December, midday in Madrid.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-19T11:00:00Z'));
});
afterEach(() => vi.useRealTimers());

function Harness({ initial, onSettings }) {
  const [settings, setSettings] = useState(initial);
  const onChange = (update) =>
    setSettings((s) => {
      const next = update(s);
      onSettings(next);
      return next;
    });
  return <GiftPromoSettingsEditor settings={settings} onChange={onChange} />;
}

function setup(giftPromo) {
  const onSettings = vi.fn();
  render(<Harness initial={{ ...defaultSettings, giftPromo }} onSettings={onSettings} />);
  fireEvent.click(screen.getByRole('button', { name: /Акция с подарком в первом экране/ }));
  return { last: () => onSettings.mock.calls.at(-1)[0] };
}

describe('GiftPromoSettingsEditor', () => {
  it('says in the folded header until when the offer runs', () => {
    render(
      <GiftPromoSettingsEditor
        settings={{ ...defaultSettings, giftPromo: { enabled: true, until: '2026-12-20T23:59' } }}
        onChange={() => {}}
      />,
    );
    expect(
      screen.getByRole('button', {
        name: 'Акция с подарком в первом экране до 20.12.2026 23:59',
      }),
    ).toBeTruthy();
  });

  it('shows what the frame will print and how long is left', () => {
    setup({ enabled: true, until: '2026-12-20T23:59' });
    const status = screen.getByRole('status').textContent;
    expect(status).toContain('«20 DE DICIEMBRE»');
    expect(status).toContain('1 д 11 ч 59 мин');
  });

  it('switches the offer off and on', () => {
    const { last } = setup({ enabled: true, until: '2026-12-20T23:59' });
    fireEvent.click(screen.getByRole('switch'));
    expect(last().giftPromo).toMatchObject({ enabled: false, until: '2026-12-20T23:59' });
  });

  it('moves the end date', () => {
    const { last } = setup({ enabled: true, until: '2026-12-20T23:59' });
    fireEvent.change(screen.getByLabelText('До какого момента (время Мадрида)'), {
      target: { value: '2026-12-24T23:59' },
    });
    expect(last().giftPromo).toMatchObject({ enabled: true, until: '2026-12-24T23:59' });
  });

  it('sets and clears the picture for the mark on product photos', () => {
    const { last } = setup({ enabled: true, until: '2026-12-20T23:59', badgeImage: '' });
    fireEvent.change(screen.getByLabelText('Картинка для плашки на фото'), {
      target: { value: '/uploads/bow.png' },
    });
    expect(last().giftPromo).toMatchObject({ badgeImage: '/uploads/bow.png' });
    fireEvent.click(screen.getByRole('button', { name: /Убрать: Картинка для плашки/ }));
    expect(last().giftPromo).toMatchObject({ badgeImage: '' });
  });

  it('warns once the date is behind', () => {
    setup({ enabled: true, until: '2026-12-18T23:59' });
    expect(screen.getByRole('status').textContent).toContain('уже прошло');
    expect(screen.getByRole('button', { name: /срок прошёл/ })).toBeTruthy();
  });
});

describe('GiftPromoSettingsEditor — the piece and the section', () => {
  it('saves the section the gift goes with', () => {
    let saved = {
      giftPromo: {
        enabled: true,
        until: '2026-12-20T23:59',
        productId: 'Espejo-M-01',
        category: '',
      },
    };
    render(
      <GiftPromoSettingsEditor
        settings={saved}
        onChange={(fn) => (saved = fn(saved))}
        categories={[{ slug: 'tocadores', name: { es: 'Tocadores' } }]}
        allProducts={[]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Акция с подарком в первом экране/ }));
    fireEvent.change(screen.getByLabelText('Раздел'), { target: { value: 'tocadores' } });
    expect(saved.giftPromo).toMatchObject({ productId: 'Espejo-M-01', category: 'tocadores' });
  });
});
