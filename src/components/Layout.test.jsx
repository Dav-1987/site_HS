import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState } from 'react';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SettingsProvider } from '../settings/SettingsContext.jsx';
import { LanguageProvider } from '../i18n/LanguageContext.jsx';
import { CatalogProvider } from '../catalog/CatalogContext.jsx';
import Layout from './Layout.jsx';

/** A page whose #late section shows up only after a while, like the home
 *  catalog does when /#home-catalog is opened from another page. */
function SlowPage() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 600);
    return () => clearTimeout(id);
  }, []);
  return ready ? <section id="late">catalog</section> : <p>loading</p>;
}

describe('Layout hash scrolling', () => {
  let scrolled;
  beforeEach(() => {
    scrolled = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: false })),
    );
    // Reduced motion: no Lenis, so the plain scrollIntoView path runs.
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {} })),
    );
    Element.prototype.scrollIntoView = function scrollIntoView() {
      scrolled.push(this.id);
    };
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete Element.prototype.scrollIntoView;
  });

  it('waits for a target that renders late instead of giving up after a frame', async () => {
    render(
      <MemoryRouter initialEntries={['/#late']}>
        <SettingsProvider>
          <LanguageProvider>
            <CatalogProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route path="/" element={<SlowPage />} />
                </Route>
              </Routes>
            </CatalogProvider>
          </LanguageProvider>
        </SettingsProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(scrolled).toContain('late'), { timeout: 2000 });
  });
});
