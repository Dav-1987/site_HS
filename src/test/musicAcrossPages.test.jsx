import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsProvider } from '../settings/SettingsContext.jsx';
import { LanguageProvider } from '../i18n/LanguageContext.jsx';
import { CatalogProvider } from '../catalog/CatalogContext.jsx';
import App from '../App.jsx';

// The page tree remounts on every navigation (App's per-route ErrorBoundary).
// The music player must sit outside it, or each new page restarts the track.

beforeEach(() => {
  window.ym = vi.fn();
  window.fbq = vi.fn();
  localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  );
  vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockRejectedValue(
    new DOMException('blocked', 'NotAllowedError'),
  );
});

afterEach(() => {
  delete window.ym;
  delete window.fbq;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openSite(path) {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <SettingsProvider>
          <LanguageProvider>
            <CatalogProvider>
              <App />
            </CatalogProvider>
          </LanguageProvider>
        </SettingsProvider>
      </MemoryRouter>,
    );
  });
}

describe('background music across pages', () => {
  it('keeps the same player when the visitor moves to another page', async () => {
    await openSite('/');
    const player = document.querySelector('audio');
    expect(player).not.toBeNull();

    const link = document.querySelector('header a[href="/catalogo"], a[href="/catalogo"]');
    await act(async () => {
      fireEvent.click(link);
    });
    expect(await screen.findByRole('heading', { level: 1, name: /colecciones/i })).toBeTruthy();
    expect(document.querySelector('audio')).toBe(player);
  });

  it('stays out of the admin', async () => {
    await openSite('/admin');
    expect(document.querySelector('audio')).toBeNull();
  });
});
