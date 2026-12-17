import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../i18n/LanguageContext.jsx';
import { SettingsProvider } from '../settings/SettingsContext.jsx';
import Countdown from './Countdown.jsx';

function ui(route = '/', settings = {}) {
  return (
    <MemoryRouter initialEntries={[route]}>
      <SettingsProvider initialSettings={settings}>
        <LanguageProvider>
          <Countdown />
        </LanguageProvider>
      </SettingsProvider>
    </MemoryRouter>
  );
}

const digits = () => screen.getByRole('timer').querySelector('.countdown-digits').textContent;

describe('Countdown', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: false })),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('puts no numbers in the static HTML, so the page never mismatches', () => {
    const html = renderToString(ui());
    expect(html).toContain('--');
    expect(html).toContain('¡Reserve su pedido hoy!');
    expect(html).not.toMatch(/\d\d<\/span>/);
  });

  it('counts down to midnight in Madrid, one second at a time', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-08T22:30:00+01:00'));
    render(ui());
    expect(digits()).toBe('01:30:00');
    act(() => vi.advanceTimersByTime(1020));
    expect(digits()).toBe('01:29:59');
  });

  it('starts over from 24 hours at midnight', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-08T23:59:59+01:00'));
    render(ui());
    expect(digits()).toBe('00:00:01');
    act(() => vi.advanceTimersByTime(1020));
    expect(digits()).toBe('24:00:00');
  });

  it('is named by its tab, in the visitor’s language and as edited in /admin', () => {
    render(ui('/en'));
    expect(screen.getByRole('timer', { name: 'Place your order today!' })).toBeTruthy();
  });

  it('uses the text set in /admin', () => {
    render(ui('/', { texts: { es: { 'hero.countdown': '¡Solo hoy!' } } }));
    expect(screen.getByRole('timer', { name: '¡Solo hoy!' }).textContent).toContain('¡Solo hoy!');
  });

  it('counts to the hour set in /admin instead of midnight', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-17T18:30:00+01:00'));
    render(ui('/', { countdown: { mode: 'daily', time: '20:00' } }));
    expect(digits()).toBe('01:30:00');
  });

  it('counts to a fixed date and leaves the page once it has passed', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-24T23:58:59+01:00'));
    render(ui('/', { countdown: { mode: 'until', until: '2026-12-24T23:59' } }));
    expect(digits()).toBe('00:00:01');
    act(() => vi.advanceTimersByTime(1020));
    expect(screen.queryByRole('timer')).toBe(null);
  });
});
