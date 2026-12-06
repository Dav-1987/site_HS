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
    fireEvent.change(screen.getAllByLabelText('Приветствие')[0], {
      target: { value: 'Hola, quiero reservar: {item}' },
    });
    expect(applyUpdate(onChange.mock.calls[0][0], texts).es).toEqual({
      other: 'x',
      'order.whatsapp.message': 'Hola, quiero reservar: {item}',
    });
  });
});
