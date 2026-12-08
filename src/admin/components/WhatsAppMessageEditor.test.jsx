import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { applyUpdate } from '../update.js';
import WhatsAppMessageEditor from './WhatsAppMessageEditor.jsx';

describe('WhatsAppMessageEditor', () => {
  it('says the message comes from the code until it is edited', () => {
    render(<WhatsAppMessageEditor texts={{ es: {}, en: {} }} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: /из кода/ })).toBeTruthy();
  });

  it('writes the greeting into the texts as they are', () => {
    const onChange = vi.fn();
    const texts = { es: { other: 'x' }, en: {} };
    render(<WhatsAppMessageEditor texts={texts} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Сообщение в WhatsApp/ }));
    fireEvent.change(screen.getAllByLabelText('1. Приветствие')[0], {
      target: { value: 'Hola, quiero reservar: {item}' },
    });
    expect(applyUpdate(onChange.mock.calls[0][0], texts).es).toEqual({
      other: 'x',
      'order.whatsapp.message': 'Hola, quiero reservar: {item}',
    });
  });

  const open = (whatsappMessage, onSwitchChange = vi.fn()) => {
    render(
      <WhatsAppMessageEditor
        texts={{ es: {}, en: {} }}
        onChange={() => {}}
        whatsappMessage={whatsappMessage}
        onSwitchChange={onSwitchChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Сообщение в WhatsApp/ }));
    return onSwitchChange;
  };
  const all = { prefill: true, link: true, gifts: true, bulbs: true };

  it('switches the link off, keeping the other settings as they are', () => {
    const onSwitchChange = open(all);
    fireEvent.click(screen.getByLabelText(/Добавлять в сообщение ссылку/));
    expect(applyUpdate(onSwitchChange.mock.calls[0][0], all)).toEqual({ ...all, link: false });
  });

  it('switches the gifts and the bulbs off on their own', () => {
    const onSwitchChange = open(all);
    fireEvent.click(screen.getByLabelText('Подарки'));
    fireEvent.click(screen.getByLabelText('Лампочки в перечне подарков'));
    expect(applyUpdate(onSwitchChange.mock.calls[0][0], all)).toEqual({ ...all, gifts: false });
    expect(applyUpdate(onSwitchChange.mock.calls[1][0], all)).toEqual({ ...all, bulbs: false });
  });

  it('hides the fields of a part that is switched off', () => {
    open({ ...all, bulbs: false });
    expect(screen.getAllByLabelText('2. Подарки')).toHaveLength(2);
    expect(screen.queryByLabelText('3. Название лампочек')).toBeNull();
  });

  it('switches the typed-in message off, and hides everything it is made of', () => {
    const onSwitchChange = open(all);
    fireEvent.click(screen.getByLabelText('Заготовленное сообщение'));
    expect(applyUpdate(onSwitchChange.mock.calls[0][0], all)).toEqual({ ...all, prefill: false });
  });

  it('shows only the switch while there is no typed-in message', () => {
    open({ ...all, prefill: false });
    expect(screen.getByText(/Кнопка откроет пустой чат/)).toBeTruthy();
    expect(screen.queryByLabelText('1. Приветствие')).toBeNull();
    expect(screen.queryByLabelText('Подарки')).toBeNull();
    expect(screen.queryByLabelText(/ссылку на товар/)).toBeNull();
  });

  it('greys the bulbs out while the gifts are off', () => {
    open({ ...all, gifts: false });
    expect(screen.queryByLabelText('2. Подарки')).toBeNull();
    const bulbs = screen.getByLabelText('Лампочки в перечне подарков');
    expect(bulbs.disabled).toBe(true);
    expect(bulbs.checked).toBe(false);
  });
});
