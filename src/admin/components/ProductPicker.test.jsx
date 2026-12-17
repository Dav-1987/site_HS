import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ProductPicker from './ProductPicker.jsx';

const PRODUCTS = [
  { id: 'Tocador-L-01', name: 'Tocador | Lateral', reference: 'L-01', categoryName: 'Tocadores' },
  { id: 'Tocador-L-22', name: 'Tocador | Tiradores', reference: 'L-22', categoryName: 'Tocadores' },
  { id: 'Espejo-F-05', name: 'Espejo | Cuerpo entero', reference: 'F-05', categoryName: 'Espejos' },
];

const renderPicker = ({ value = [], excludeId, onChange = () => {} } = {}) => {
  render(
    <ProductPicker
      value={value}
      onChange={onChange}
      allProducts={PRODUCTS}
      excludeId={excludeId}
      emptyHint="Пусто"
    />,
  );
  return screen.getByRole('combobox', { name: 'Добавить товар' });
};
const offered = () => screen.getAllByRole('option').map((o) => o.getAttribute('aria-label'));

describe('ProductPicker — adding by search', () => {
  it('adds the product found by its article number to the end of the list', () => {
    const onChange = vi.fn();
    const field = renderPicker({ value: ['Tocador-L-01'], onChange });
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'l-22' } });
    fireEvent.click(screen.getByRole('option', { name: /L-22/ }));
    expect(onChange).toHaveBeenCalledWith(['Tocador-L-01', 'Tocador-L-22']);
    expect(field.value).toBe('');
  });

  it('offers neither the product itself nor one already in the list', () => {
    const field = renderPicker({ value: ['Tocador-L-01'], excludeId: 'Espejo-F-05' });
    fireEvent.focus(field);
    expect(offered()).toEqual(['Tocador | Tiradores · L-22 · Tocadores']);
  });

  it('says so and stays shut once everything is in the list', () => {
    const field = renderPicker({ value: PRODUCTS.map((p) => p.id) });
    expect(field.disabled).toBe(true);
    expect(field.placeholder).toBe('Нет доступных товаров');
  });
});
