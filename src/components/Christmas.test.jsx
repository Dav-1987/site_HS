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

  it('says the reservation offer and links nowhere', () => {
    const { container } = renderWith({}, <ChristmasHero />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'LOS MEJORES REGALOS PARA NAVIDAD Y REYES',
    );
    expect(container.textContent).toContain('Haga su reserva hoy');
    expect(container.textContent).toContain('y consiga envío y montaje gratis');
    // The "Ver colección" button and the perks strip are gone.
    expect(container.querySelector('a')).toBeNull();
    expect(container.querySelector('ul')).toBeNull();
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
