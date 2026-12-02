import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsProvider } from '../settings/SettingsContext.jsx';
import { LanguageProvider } from '../i18n/LanguageContext.jsx';
import { defaultSettings } from '../data/settings.js';
import { NAVIDAD_END } from '../data/navidad.js';
import BackgroundMusic, { MUSIC_PREF_KEY } from './BackgroundMusic.jsx';

const ON = 'Activar la música';
const OFF = 'Silenciar la música';

// jsdom has no media playback: play() and pause() are stubbed per test, and
// they fire the same play/pause events a browser would.
let allowAutoplay;
// Whether the browser counts the event being handled as a user activation.
let activated;
let playSpy;

beforeEach(() => {
  window.localStorage.removeItem(MUSIC_PREF_KEY);
  allowAutoplay = false;
  activated = false;
  playSpy = vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(function play() {
    if (!allowAutoplay && !activated && !this.dataset.gesture) {
      return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    }
    Object.defineProperty(this, 'paused', { configurable: true, value: false });
    this.dispatchEvent(new Event('play'));
    return Promise.resolve();
  });
  vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(function pause() {
    Object.defineProperty(this, 'paused', { configurable: true, value: true });
    this.dispatchEvent(new Event('pause'));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function renderMusic(music = {}) {
  const settings = { ...defaultSettings, music: { ...defaultSettings.music, ...music } };
  let utils;
  await act(async () => {
    utils = render(
      <MemoryRouter>
        <SettingsProvider initialSettings={settings}>
          <LanguageProvider>
            <BackgroundMusic />
          </LanguageProvider>
        </SettingsProvider>
      </MemoryRouter>,
    );
  });
  return utils;
}

/** A click anywhere on the page, which the browser counts as a gesture. */
async function gesture(target = document.body) {
  document.querySelector('audio').dataset.gesture = '1';
  await act(async () => {
    fireEvent.pointerDown(target);
  });
}

describe('BackgroundMusic', () => {
  it('waits for the first click when the browser blocks autoplay, then plays', async () => {
    await renderMusic();
    expect(screen.getByRole('button', { name: ON }).getAttribute('aria-pressed')).toBe('false');
    await gesture();
    expect(screen.getByRole('button', { name: OFF }).getAttribute('aria-pressed')).toBe('true');
  });

  it('starts at once where the browser allows it, at the admin volume', async () => {
    allowAutoplay = true;
    await renderMusic({ volume: 25 });
    expect(screen.getByRole('button', { name: OFF })).toBeTruthy();
    expect(document.querySelector('audio').volume).toBeCloseTo(0.25);
  });

  it('loops or not as the admin set it', async () => {
    await renderMusic({ loop: false });
    expect(document.querySelector('audio').loop).toBe(false);
  });

  it('mutes from the button and remembers it, so the next visit stays quiet', async () => {
    allowAutoplay = true;
    const { unmount } = await renderMusic();
    fireEvent.click(screen.getByRole('button', { name: OFF }));
    expect(screen.getByRole('button', { name: ON })).toBeTruthy();
    expect(window.localStorage.getItem(MUSIC_PREF_KEY)).toBe('off');
    unmount();

    playSpy.mockClear();
    await renderMusic();
    await gesture();
    expect(playSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: ON })).toBeTruthy();
  });

  it('a muted visitor turns it back on with the button', async () => {
    window.localStorage.setItem(MUSIC_PREF_KEY, 'off');
    await renderMusic();
    const button = screen.getByRole('button', { name: ON });
    document.querySelector('audio').dataset.gesture = '1';
    await act(async () => {
      fireEvent.click(button);
    });
    expect(screen.getByRole('button', { name: OFF })).toBeTruthy();
    expect(window.localStorage.getItem(MUSIC_PREF_KEY)).toBe('on');
  });

  it('a first click on the button itself turns the music on, not on and off again', async () => {
    await renderMusic();
    const button = screen.getByRole('button', { name: ON });
    await gesture(button);
    await act(async () => {
      fireEvent.click(button);
    });
    expect(screen.getByRole('button', { name: OFF })).toBeTruthy();
  });

  it('is absent when switched off or without a track', async () => {
    const { unmount } = await renderMusic({ enabled: false });
    expect(screen.queryByRole('button', { name: ON })).toBeNull();
    unmount();
    await renderMusic({ src: '' });
    expect(screen.queryByRole('button', { name: ON })).toBeNull();
    expect(document.querySelector('audio')).toBeNull();
  });

  it('on a phone: refused as the finger lands, starts when it lifts', async () => {
    await renderMusic();
    // A finger's pointerdown carries no activation yet: the try is refused…
    await act(async () => {
      fireEvent.pointerDown(document.body, { pointerType: 'touch' });
    });
    expect(screen.getByRole('button', { name: ON })).toBeTruthy();
    // …and the lift of the same tap is the one the browser accepts.
    activated = true;
    await act(async () => {
      fireEvent.pointerUp(document.body, { pointerType: 'touch' });
    });
    expect(screen.getByRole('button', { name: OFF })).toBeTruthy();
  });

  it('keeps trying after a refused tap, then stops listening once it plays', async () => {
    await renderMusic();
    for (const fire of [fireEvent.touchEnd, fireEvent.click]) {
      await act(async () => {
        fire(document.body);
      });
    }
    expect(screen.getByRole('button', { name: ON })).toBeTruthy();
    activated = true;
    await act(async () => {
      fireEvent.click(document.body);
    });
    expect(screen.getByRole('button', { name: OFF })).toBeTruthy();
    playSpy.mockClear();
    await act(async () => {
      fireEvent.click(document.body);
    });
    expect(playSpy).not.toHaveBeenCalled();
  });

  it('a scroll alone does not start it', async () => {
    await renderMusic();
    await act(async () => {
      fireEvent.scroll(window);
      fireEvent.wheel(document.body);
    });
    expect(screen.getByRole('button', { name: ON })).toBeTruthy();
  });

  it('is gone after 7 January', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NAVIDAD_END });
    await renderMusic();
    expect(screen.queryByRole('button', { name: ON })).toBeNull();
  });
});
