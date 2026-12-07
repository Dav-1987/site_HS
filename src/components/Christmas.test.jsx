import { readFileSync, statSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsProvider } from '../settings/SettingsContext.jsx';
import { LanguageProvider } from '../i18n/LanguageContext.jsx';
import { ChristmasGifts, ChristmasHero } from './Christmas.jsx';

function renderWith(settings, ui) {
  return render(
    <MemoryRouter>
      <SettingsProvider initialSettings={settings}>
        <LanguageProvider>{ui}</LanguageProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
}

describe('ChristmasHero', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: false })),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('says the offer over a countdown to midnight and links nowhere', () => {
    const { container } = renderWith({}, <ChristmasHero />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'LOS MEJORES REGALOS PARA NAVIDAD Y REYES',
    );
    expect(screen.getByRole('timer', { name: '¡Reserve su pedido hoy!' })).toBeTruthy();
    // The subtitle under the title is gone; the countdown took its place.
    expect(container.querySelector('.xmas-hero-text')).toBeNull();
    // The "Ver colección" button and the perks strip are gone.
    expect(container.querySelector('a')).toBeNull();
    expect(container.querySelector('ul')).toBeNull();
  });

  it('drops the countdown when it is switched off in /admin', () => {
    renderWith({ blocks: { heroCountdown: false } }, <ChristmasHero />);
    expect(screen.queryByRole('timer')).toBeNull();
  });

  it('keeps the original picture while no photo is set', () => {
    const { container } = renderWith({}, <ChristmasHero />);
    const stage = container.querySelector('.xmas-hero-stage');
    expect(stage.classList.contains('xmas-hero-custom')).toBe(false);
    expect(stage.getAttribute('style')).toBeNull();
    expect(container.querySelector('.xmas-hero-tree')).toBeNull();
  });

  it('lays the photos from /admin under the panel and the tree', () => {
    const { container } = renderWith(
      { navidadHero: { image: '/uploads/table.jpg', imageMobile: '/uploads/table-m.jpg' } },
      <ChristmasHero />,
    );
    const stage = container.querySelector('.xmas-hero-stage');
    expect(stage.classList.contains('xmas-hero-custom')).toBe(true);
    expect(stage.style.getPropertyValue('--xmas-photo')).toBe('url("/uploads/table_1600.webp")');
    expect(stage.style.getPropertyValue('--xmas-photo-m')).toBe('url("/uploads/table-m_800.webp")');
    expect(container.querySelector('.xmas-hero-tree')).not.toBeNull();
  });

  it('uses the computer photo on a phone when no phone photo is set', () => {
    const { container } = renderWith(
      { navidadHero: { image: '/uploads/table.jpg', imageMobile: '' } },
      <ChristmasHero />,
    );
    const stage = container.querySelector('.xmas-hero-stage');
    expect(stage.style.getPropertyValue('--xmas-photo-m')).toBe('url("/uploads/table_800.webp")');
  });

  const preloads = () =>
    [...document.head.querySelectorAll('link[rel="preload"][as="image"]')].map((link) => [
      link.getAttribute('href'),
      link.getAttribute('media'),
      link.getAttribute('fetchpriority'),
    ]);

  it('asks for the panel first, then the photo, then the tree, each for its screen size', () => {
    const { unmount } = renderWith(
      { navidadHero: { image: '/uploads/table.jpg', imageMobile: '/uploads/table-m.jpg' } },
      <ChristmasHero shown />,
    );
    expect(preloads()).toEqual([
      ['/images/navidad/hero-panel.webp', '(min-width: 1024px)', 'high'],
      ['/uploads/table_1600.webp', '(min-width: 1024px)', 'high'],
      ['/uploads/table-m_800.webp', '(max-width: 1023px)', 'high'],
      ['/images/navidad/hero-tree.webp', null, 'high'],
    ]);
    unmount();
  });

  it('preloads the original picture while no photo is set', () => {
    const { unmount } = renderWith({}, <ChristmasHero shown />);
    expect(preloads()).toEqual([
      ['/images/navidad/hero.webp', '(min-width: 1024px)', 'high'],
      ['/images/navidad/hero-mobile.webp', '(max-width: 1023px)', 'high'],
    ]);
    unmount();
  });

  it('fetches nothing early once the season is over', () => {
    const { unmount } = renderWith(
      { navidadHero: { image: '/uploads/table.jpg' } },
      <ChristmasHero shown={false} />,
    );
    expect(preloads()).toEqual([]);
    unmount();
  });
});

describe('ChristmasHero panel placeholder', () => {
  it('stays small enough for Vite to inline it, so it arrives with the styles', () => {
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toContain("url('./assets/navidad/hero-panel-lqip.webp')");
    // Vite inlines assets under build.assetsInlineLimit (4 KB by default); a
    // separate request would arrive no sooner than the panel itself.
    expect(statSync('src/assets/navidad/hero-panel-lqip.webp').size).toBeLessThan(4096);
  });
});

describe('ChristmasGifts', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: false })),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('carries the new copy and no button', () => {
    const { container } = renderWith({}, <ChristmasGifts />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
      'REGALOS QUE ILUMINAN ESTA NAVIDAD',
    );
    expect(container.textContent).toContain(
      'Diseño, elegancia y detalles especiales para sorprender a quienes más quiere',
    );
    expect(container.querySelector('a')).toBeNull();
  });
});
