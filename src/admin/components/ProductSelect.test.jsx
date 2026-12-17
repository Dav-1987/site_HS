import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ProductSelect from './ProductSelect.jsx';

const products = [
  {
    id: 'Tocador-L-22',
    name: 'Tocador | Blanco con espejo',
    reference: 'L-22',
    categoryName: 'Tocadores',
  },
  {
    id: 'Tocador-T-04-3',
    name: 'Tocador | Nogal con Espejo LED',
    reference: 'T-04-3',
    categoryName: 'Tocadores',
  },
  {
    id: 'Estanteria-E-002',
    name: 'Estantería | blanca',
    reference: 'E-002',
    categoryName: 'Tocadores',
    hidden: true,
  },
];

function renderSelect({ value = '', onChange = () => {} } = {}) {
  render(<ProductSelect label="Что дарим" value={value} onChange={onChange} products={products} />);
  return screen.getByRole('combobox', { name: 'Что дарим' });
}

const rows = () => screen.getAllByRole('option').map((o) => o.getAttribute('aria-label'));

describe('ProductSelect', () => {
  it('shows the chosen product, list closed', () => {
    const field = renderSelect({ value: 'Tocador-T-04-3' });
    expect(field.value).toBe('T-04-3 · Tocador | Nogal con Espejo LED · Tocadores');
    expect(field.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('opens on the whole catalog, with the current choice marked', () => {
    const field = renderSelect({ value: 'Tocador-T-04-3' });
    fireEvent.focus(field);
    expect(field.value).toBe('');
    expect(rows()).toHaveLength(3);
    expect(screen.getByRole('option', { selected: true }).getAttribute('aria-label')).toContain(
      'T-04-3',
    );
  });

  it('finds by article number', () => {
    const field = renderSelect();
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'l-22' } });
    expect(rows()).toEqual(['Tocador | Blanco con espejo · L-22 · Tocadores']);
  });

  it('finds by name with the accent left off', () => {
    const field = renderSelect();
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'estanteria' } });
    expect(rows()).toEqual(['Estantería | blanca · E-002 · Tocadores — скрыт']);
  });

  it('says so when nothing matches', () => {
    const field = renderSelect();
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'sofá' } });
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('Ничего не нашлось')).toBeTruthy();
  });

  it('takes a row on click and closes', () => {
    const onChange = vi.fn();
    const field = renderSelect({ onChange });
    fireEvent.focus(field);
    fireEvent.click(screen.getByRole('option', { name: /E-002/ }));
    expect(onChange).toHaveBeenCalledWith('Estanteria-E-002');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('takes a row from the keyboard', () => {
    const onChange = vi.fn();
    const field = renderSelect({ onChange });
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'tocador' } });
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    expect(field.getAttribute('aria-activedescendant')).toBe(
      screen.getByRole('option', { name: /T-04-3/ }).id,
    );
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('Tocador-T-04-3');
  });

  it('leaves the choice alone on Escape and on leaving the field', () => {
    const onChange = vi.fn();
    const field = renderSelect({ value: 'Tocador-L-22', onChange });
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'nogal' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(field.value).toContain('L-22');
    fireEvent.click(field);
    fireEvent.blur(field);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not report picking what is already chosen', () => {
    const onChange = vi.fn();
    const field = renderSelect({ value: 'Tocador-L-22', onChange });
    fireEvent.focus(field);
    fireEvent.click(screen.getByRole('option', { name: /L-22/ }));
    expect(onChange).not.toHaveBeenCalled();
  });

  // The «Похожие» tab is short: its field sits at the bottom of the panel, and
  // a list opening downwards there was cut off by the panel after one row.
  it('opens upwards near the bottom of the box it scrolls in', () => {
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function box() {
        return this.dataset.box === 'panel'
          ? { top: 0, bottom: 760, left: 0, right: 600, width: 600, height: 760 }
          : { top: 700, bottom: 740, left: 0, right: 600, width: 600, height: 40 };
      });
    try {
      render(
        <div data-box="panel" style={{ overflowY: 'auto' }}>
          <ProductSelect label="Что дарим" value="" onChange={() => {}} products={products} />
        </div>,
      );
      fireEvent.focus(screen.getByRole('combobox', { name: 'Что дарим' }));
      expect(screen.getByRole('listbox').className).toContain('bottom-full');
    } finally {
      rect.mockRestore();
    }
  });

  it('opens downwards when there is room below', () => {
    const field = renderSelect();
    fireEvent.focus(field);
    expect(screen.getByRole('listbox').className).toContain('top-full');
  });

  // A gift whose product was deleted still names it by id: an empty field
  // would look like nothing had ever been chosen.
  it('names a chosen product that no longer exists', () => {
    const field = renderSelect({ value: 'Tocador-L-99' });
    expect(field.value).toBe('Tocador-L-99 (удалён?)');
  });
});
