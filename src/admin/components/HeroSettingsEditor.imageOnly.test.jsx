import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mergeSettings } from '../../data/settings.js';
import HeroSettingsEditor from './HeroSettingsEditor.jsx';

describe('«Только картинка» switch of the home hero', () => {
  it('turns the hero into one picture and asks for a tall phone picture', () => {
    let settings = mergeSettings({});
    const view = render(
      <HeroSettingsEditor
        settings={settings}
        onChange={(update) => {
          settings = update(settings);
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Главный экран/ }));
    expect(screen.getByText(/Фоновое видео/)).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox', { name: /Только картинка/ }));
    expect(settings.hero.imageOnly).toBe(true);

    view.rerender(<HeroSettingsEditor settings={settings} onChange={() => {}} />);
    expect(screen.getByText(/Соотношение 9:16, рекомендуем 1080 × 1920 px/)).toBeTruthy();
    expect(screen.getByText(/Соотношение 16:9, рекомендуем 2400 × 1350 px/)).toBeTruthy();
    // The video never plays in this mode, so its field is out of the way.
    expect(screen.queryByText(/Фоновое видео/)).toBeNull();
  });
});

describe('hero.imageOnly in settings', () => {
  it('is off for settings saved before the switch existed, and only true turns it on', () => {
    expect(mergeSettings({}).hero.imageOnly).toBe(false);
    expect(mergeSettings({ hero: { imageOnly: 'yes' } }).hero.imageOnly).toBe(false);
    expect(mergeSettings({ hero: { imageOnly: true } }).hero.imageOnly).toBe(true);
  });
});
