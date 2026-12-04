import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { SettingsProvider } from '../settings/SettingsContext.jsx';
import { LanguageProvider } from '../i18n/LanguageContext.jsx';
import { defaultSettings } from '../data/settings.js';
import CookieBanner from '../components/CookieBanner.jsx';
import Footer from '../components/Footer.jsx';

// Anything in the shared shell that renders differently in the browser than in
// the prerendered HTML makes React throw the whole page away (#418) and rebuild
// it over the grey RouteFallback skeleton — the layout shift Clarity measured.
// These render a piece on the "server", change what only a browser can know
// (stored choices, today's date) and hydrate it, which must not fail.

const tree = (children) => (
  <MemoryRouter initialEntries={['/catalogo']}>
    <SettingsProvider initialSettings={defaultSettings}>
      <LanguageProvider>{children}</LanguageProvider>
    </SettingsProvider>
  </MemoryRouter>
);

async function hydrateAfter(node, changeBrowser) {
  const container = document.createElement('div');
  container.innerHTML = renderToString(tree(node));
  document.body.appendChild(container);
  changeBrowser();
  const onRecoverableError = vi.fn();
  let root;
  await act(async () => {
    root = hydrateRoot(container, tree(node), { onRecoverableError });
  });
  return { container, onRecoverableError, unmount: () => act(() => root.unmount()) };
}

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  document.body.innerHTML = '';
});

describe('the shared shell hydrates for every visitor', () => {
  it('does not rebuild the page for a visitor who already dismissed the cookie banner', async () => {
    const { container, onRecoverableError, unmount } = await hydrateAfter(<CookieBanner />, () =>
      window.localStorage.setItem('hs-cookie-banner-dismissed', '1'),
    );

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await unmount();
  });

  it('still shows the banner to a first-time visitor once the page is live', async () => {
    const { container, onRecoverableError, unmount } = await hydrateAfter(
      <CookieBanner />,
      () => {},
    );

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    await unmount();
  });

  it('does not rebuild the page when the snapshot was built last year', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T12:00:00Z'));
    const { container, onRecoverableError, unmount } = await hydrateAfter(<Footer />, () =>
      vi.setSystemTime(new Date('2027-01-02T12:00:00Z')),
    );

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.textContent).toContain('© 2026');
    await unmount();
  });
});
