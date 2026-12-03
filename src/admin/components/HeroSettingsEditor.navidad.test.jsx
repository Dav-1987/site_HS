import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mergeSettings } from '../../data/settings.js';
import HeroSettingsEditor from './HeroSettingsEditor.jsx';

describe('Christmas hero photo controls', () => {
  it('keeps separate desktop and mobile photos of the table in settings', () => {
    let settings = mergeSettings({});
    render(
      <HeroSettingsEditor
        settings={settings}
        onChange={(update) => {
          settings = update(settings);
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Рождество — фото стола/ }));
    // The sizes the owner asked for are written next to the fields.
    expect(screen.getByText(/1920 × 1080 px \(16:9\)/)).toBeTruthy();
    expect(screen.getByText(/1200 × 1050 px \(8:7\)/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Фото стола для ПК'), {
      target: { value: '/uploads/table.jpg' },
    });
    fireEvent.change(screen.getByLabelText('Фото стола для мобильных'), {
      target: { value: '/uploads/table-m.jpg' },
    });

    expect(settings.navidadHero).toEqual({
      image: '/uploads/table.jpg',
      imageMobile: '/uploads/table-m.jpg',
    });
  });
});
