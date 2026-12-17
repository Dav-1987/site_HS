import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import CountdownSettingsEditor from './CountdownSettingsEditor.jsx';
import { defaultSettings } from '../../data/settings.js';

afterEach(() => vi.useRealTimers());

function Harness({ initial, onSettings }) {
  const [settings, setSettings] = useState(initial);
  const onChange = (update) =>
    setSettings((s) => {
      const next = update(s);
      onSettings(next);
      return next;
    });
  return <CountdownSettingsEditor settings={settings} onChange={onChange} />;
}

function setup(patch = {}) {
  const onSettings = vi.fn();
  render(<Harness initial={{ ...defaultSettings, ...patch }} onSettings={onSettings} />);
  fireEvent.click(screen.getByRole('button', { name: /Таймер в первом экране/ }));
  const last = () => onSettings.mock.calls.at(-1)[0];
  return { last };
}

describe('CountdownSettingsEditor', () => {
  it('says in the folded header what the timer counts to', () => {
    render(
      <CountdownSettingsEditor
        // Switched on here, not taken from the defaults: those are the live
        // settings as of the last pull, and the owner turns the timer off.
        settings={{
          ...defaultSettings,
          blocks: { ...defaultSettings.blocks, heroCountdown: true },
          countdown: { mode: 'daily', time: '20:00' },
        }}
        onChange={() => {}}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Таймер в первом экране каждый день до 20:00' }),
    ).toBeTruthy();
  });

  it('switches the timer off through its home block', () => {
    const { last } = setup({ blocks: { ...defaultSettings.blocks, heroCountdown: true } });
    fireEvent.click(screen.getByRole('switch', { name: 'Показывать таймер на главной' }));
    expect(last().blocks.heroCountdown).toBe(false);
  });

  it('sets the daily time', () => {
    const { last } = setup();
    fireEvent.change(screen.getByLabelText('Время, до которого считает таймер каждый день'), {
      target: { value: '20:30' },
    });
    expect(last().countdown).toMatchObject({ mode: 'daily', time: '20:30' });
  });

  it('sets a fixed date and says how long is left', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-21T22:59:00+01:00'));
    const { last } = setup();
    fireEvent.change(screen.getByLabelText('Дата и время, до которых считает таймер'), {
      target: { value: '2026-12-24T23:59' },
    });
    expect(last().countdown).toMatchObject({ mode: 'until', until: '2026-12-24T23:59' });
    expect(screen.getByRole('status').textContent).toContain('осталось 3 д 1 ч');
  });

  it('warns when the fixed date has passed', () => {
    setup({ countdown: { mode: 'until', until: '2020-01-01T10:00' } });
    expect(screen.getByRole('status').textContent).toContain('уже прошло');
  });
});
