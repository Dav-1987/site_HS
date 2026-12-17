import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FeaturedCardsEditor from './FeaturedCardsEditor.jsx';
import { applyUpdate } from '../update.js';

const PRODUCTS = [
  { id: 'Espejo-F-01', name: 'Espejo', reference: 'F-01', categoryName: 'Espejos' },
];
const CARD = { productId: 'Espejo-F-01', cover: '', video: '' };

const renderWith = (blocks, cards = []) =>
  render(
    <FeaturedCardsEditor
      value={cards}
      onChange={() => {}}
      allProducts={PRODUCTS}
      blocks={blocks}
    />,
  );
const fold = () => screen.getByRole('button', { name: /^Избранное/ });

describe('FeaturedCardsEditor — where the carousel shows', () => {
  it('says it is switched off when it shows nowhere', () => {
    renderWith({ featured: false, featuredDesktop: false }, [CARD]);
    expect(fold().textContent).toContain('выключено на сайте');
    fireEvent.click(fold());
    expect(screen.getByRole('status').textContent).toMatch(/нет на сайте/);
  });

  it('names the one layout it shows on', () => {
    renderWith({ featured: true, featuredDesktop: false });
    expect(fold().textContent).toContain('подбирается автоматически · только на мобильных');
  });

  it('reads saved settings without the flags as phones only', () => {
    renderWith(undefined, [CARD, CARD]);
    expect(fold().textContent).toContain('2 карточки · только на мобильных');
  });

  it('finds a card’s product by typing, among those no other card has', () => {
    const products = [
      ...PRODUCTS,
      {
        id: 'Espejo-F-05',
        name: 'Espejo de cuerpo entero',
        reference: 'F-05',
        categoryName: 'Espejos',
      },
    ];
    const cards = [CARD, { productId: '', cover: '', video: '' }];
    const onChange = vi.fn();
    render(
      <FeaturedCardsEditor
        value={cards}
        onChange={onChange}
        allProducts={products}
        blocks={{ featured: true, featuredDesktop: true }}
      />,
    );
    fireEvent.click(fold());
    const field = screen.getAllByRole('combobox', { name: 'Товар (ссылка, название и цена)' })[1];
    fireEvent.focus(field);
    // F-01 is the first card's already.
    expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-label'))).toEqual([
      'Espejo de cuerpo entero · F-05 · Espejos',
    ]);
    fireEvent.change(field, { target: { value: 'cuerpo' } });
    fireEvent.click(screen.getByRole('option', { name: /F-05/ }));
    expect(applyUpdate(onChange.mock.calls[0][0], cards)[1].productId).toBe('Espejo-F-05');
  });

  it('says only the cards when it shows everywhere, with no warning inside', () => {
    renderWith({ featured: true, featuredDesktop: true }, [CARD]);
    expect(fold().textContent).toContain('1 карточка');
    expect(fold().textContent).not.toContain('только');
    fireEvent.click(fold());
    expect(screen.queryByRole('status')).toBeNull();
  });
});
