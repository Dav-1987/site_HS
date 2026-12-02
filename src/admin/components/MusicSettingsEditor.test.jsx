import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import MusicSettingsEditor from './MusicSettingsEditor.jsx';
import { defaultSettings } from '../../data/settings.js';

afterEach(() => vi.restoreAllMocks());

function Harness({ initial, onSettings }) {
  const [settings, setSettings] = useState(initial);
  const onChange = (update) =>
    setSettings((s) => {
      const next = update(s);
      onSettings(next);
      return next;
    });
  return <MusicSettingsEditor settings={settings} onChange={onChange} />;
}

function setup(music = defaultSettings.music) {
  const onSettings = vi.fn();
  render(<Harness initial={{ ...defaultSettings, music }} onSettings={onSettings} />);
  fireEvent.click(screen.getByRole('button', { name: /Музыка на сайте/ }));
  const last = () => onSettings.mock.calls.at(-1)[0].music;
  return { onSettings, last };
}

describe('MusicSettingsEditor', () => {
  it('says in the folded header whether music is on', () => {
    render(<MusicSettingsEditor settings={defaultSettings} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Музыка на сайте включена' })).toBeTruthy();
  });

  it('turns the music off and on', () => {
    const { last } = setup();
    fireEvent.click(screen.getByRole('switch', { name: 'Музыка на сайте' }));
    expect(last().enabled).toBe(false);
  });

  it('sets the volume in percent', () => {
    const { last } = setup();
    fireEvent.change(screen.getByLabelText(/Громкость/), { target: { value: '70' } });
    expect(last().volume).toBe(70);
    expect(screen.getByText('Громкость: 70%')).toBeTruthy();
  });

  it('switches looping', () => {
    const { last } = setup();
    fireEvent.click(screen.getByRole('switch', { name: 'Повторять по кругу' }));
    expect(last().loop).toBe(false);
  });

  it('uploads a new track and keeps the other settings', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ url: '/uploads/new.mp3' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const { last } = setup({ ...defaultSettings.music, volume: 55 });
    const input = document.querySelector('input[type="file"]');
    const file = new File(['x'], 'villancico.mp3', { type: '' });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
    expect(fetch).toHaveBeenCalledWith(
      '/api/upload',
      expect.objectContaining({ headers: { 'content-type': 'audio/mpeg' } }),
    );
    expect(last()).toMatchObject({ src: '/uploads/new.mp3', volume: 55 });
  });

  it('removes the track', () => {
    const { last } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Удалить' }));
    expect(last().src).toBe('');
    expect(screen.getByText('Трек не загружен — музыка не играет.')).toBeTruthy();
  });
});
