import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SidePanel from './SidePanel.jsx';

// A page around the panel: empty space, a button and a link of its own.
function renderPanel(props = {}) {
  const onClose = vi.fn();
  render(
    <div data-testid="page">
      <p data-testid="empty">Каталог</p>
      <button type="button">Сохранить</button>
      <a href="#other">Другой товар</a>
      <SidePanel
        sheet={false}
        labelledBy="t"
        onClose={onClose}
        header={<h2 id="t">Товар</h2>}
        {...props}
      >
        <p data-testid="inside">Поля товара</p>
      </SidePanel>
    </div>,
  );
  return onClose;
}

// A real click: press, release, click — on the same element unless told otherwise.
const clickOn = (el, releaseOn = el) => {
  fireEvent.mouseDown(el);
  fireEvent.mouseUp(releaseOn);
  fireEvent.click(releaseOn);
};

describe('SidePanel — click outside', () => {
  it('closes on a click on empty space beside it', () => {
    const onClose = renderPanel();
    clickOn(screen.getByTestId('empty'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open for a click inside it', () => {
    const onClose = renderPanel();
    clickOn(screen.getByTestId('inside'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves buttons and links outside to do their own thing', () => {
    const onClose = renderPanel();
    clickOn(screen.getByRole('button', { name: 'Сохранить' }));
    clickOn(screen.getByRole('link', { name: 'Другой товар' }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays open when a text selection started inside ends outside', () => {
    const onClose = renderPanel();
    fireEvent.mouseDown(screen.getByTestId('inside'));
    fireEvent.mouseUp(screen.getByTestId('empty'));
    fireEvent.click(screen.getByTestId('page'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('lets an open menu or modal have the click', () => {
    const onClose = renderPanel();
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    document.body.appendChild(menu);
    clickOn(screen.getByTestId('empty'));
    menu.remove();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not close the full-page view or the full-screen sheet', () => {
    const onClose = renderPanel({ closeOnOutside: false });
    clickOn(screen.getByTestId('empty'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores the right button', () => {
    const onClose = renderPanel();
    fireEvent.mouseDown(screen.getByTestId('empty'), { button: 2 });
    fireEvent.click(screen.getByTestId('empty'));
    expect(onClose).not.toHaveBeenCalled();
  });
});
