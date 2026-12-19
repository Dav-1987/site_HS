import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mergeSettings } from '../../data/settings.js';
import HeroSettingsEditor from './HeroSettingsEditor.jsx';

function renderEditor(initial) {
  const state = { settings: mergeSettings(initial) };
  const onChange = (update) => {
    state.settings = update(state.settings);
  };
  const view = render(<HeroSettingsEditor settings={state.settings} onChange={onChange} />);
  const rerender = () =>
    view.rerender(<HeroSettingsEditor settings={state.settings} onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: /Главный экран/ }));
  return { state, rerender };
}

describe('«Только картинка» switches of the home hero', () => {
  it('switches the banner on phones and on wider screens apart', () => {
    const { state, rerender } = renderEditor({});
    expect(screen.getByText(/Фоновое видео/)).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Только картинка на телефоне' }));
    expect(state.settings.hero).toMatchObject({ imageOnlyMobile: true, imageOnlyDesktop: false });
    rerender();
    // Only the phone field asks for the tall banner; the desktop one is still a background.
    expect(screen.getByText(/Соотношение 2:3, рекомендуем 1080 × 1620 px/)).toBeTruthy();
    expect(screen.getByText('Фоновое изображение (ПК)')).toBeTruthy();
    // The usual hero still shows on wider screens, so its video stays settable.
    expect(screen.getByText(/Фоновое видео/)).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Только картинка на ПК' }));
    expect(state.settings.hero).toMatchObject({ imageOnlyMobile: true, imageOnlyDesktop: true });
    rerender();
    expect(screen.getByText('Картинка для ПК')).toBeTruthy();
    expect(screen.getByText(/Соотношение 12:5, рекомендуем 2400 × 1000 px/)).toBeTruthy();
    // The banner is never cropped on the site, so the previews show it whole.
    expect(screen.getAllByText(/видна целиком, без обрезки/)).toHaveLength(2);
    expect(screen.queryByText(/обрезается по/)).toBeNull();
    // The video never plays with the banner on both, so its field is out of the way.
    expect(screen.queryByText(/Фоновое видео/)).toBeNull();
  });

  it('shows the switch saved as one (`imageOnly`) as both ticked', () => {
    renderEditor({ hero: { imageOnly: true } });
    expect(screen.getByRole('checkbox', { name: 'Только картинка на ПК' }).checked).toBe(true);
    expect(screen.getByRole('checkbox', { name: 'Только картинка на телефоне' }).checked).toBe(
      true,
    );
  });
});

describe('hero banner switches in settings', () => {
  it('are off for settings saved before they existed', () => {
    expect(mergeSettings({}).hero).toMatchObject({
      imageOnlyMobile: false,
      imageOnlyDesktop: false,
    });
  });

  it('turn the old single switch into both, and an explicit value wins over it', () => {
    expect(mergeSettings({ hero: { imageOnly: true } }).hero).toMatchObject({
      imageOnlyMobile: true,
      imageOnlyDesktop: true,
    });
    expect(
      mergeSettings({ hero: { imageOnly: true, imageOnlyDesktop: false } }).hero,
    ).toMatchObject({ imageOnlyMobile: true, imageOnlyDesktop: false });
    expect(mergeSettings({ hero: { imageOnlyMobile: 'yes' } }).hero.imageOnlyMobile).toBe(false);
    expect(mergeSettings({ hero: { imageOnly: true } }).hero.imageOnly).toBeUndefined();
  });
});
