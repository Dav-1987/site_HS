import { describe, expect, it } from 'vitest';
import { render, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsProvider } from '../settings/SettingsContext.jsx';
import { LanguageProvider } from '../i18n/LanguageContext.jsx';
import { CatalogProvider } from '../catalog/CatalogContext.jsx';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import { defaultSettings } from '../data/settings.js';
import { handleFromUrl } from '../lib/contact.js';

const catalog = [
  {
    slug: 'espejos',
    name: { es: 'Espejos', en: 'Mirrors' },
    products: [{ id: 'mirror-1', name: 'Espejo', onHomeCatalog: true, visibility: 'listed' }],
  },
];

function renderNavigation(route = '/', settings = {}) {
  const view = render(
    <MemoryRouter initialEntries={[route]}>
      <SettingsProvider initialSettings={settings}>
        <LanguageProvider>
          <CatalogProvider initialCatalog={catalog}>
            <Header />
            <Footer />
          </CatalogProvider>
        </LanguageProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
  const [desktop, mobile] = view.container.querySelectorAll('header nav');
  const footer = view.container.querySelector('footer');
  return { ...view, desktop, mobile, footer };
}

describe('home navigation and contacts', () => {
  it('shows every contact in the homepage footer', () => {
    const { footer } = renderNavigation();
    expect(footer.id).toBe('home-contacts');
    // The values are the pulled snapshot of the admin settings, so they are read
    // from it: a rename there must not fail the rebuild.
    const { instagram, tiktok, email } = defaultSettings.contact;
    for (const url of [instagram, tiktok]) {
      expect(within(footer).getByText(handleFromUrl(url)).closest('a').href).toBe(url);
    }
    expect(within(footer).getByText('WhatsApp').parentElement.querySelector('a').href).toContain(
      'wa.me',
    );
    expect(within(footer).getByText('+34 614 848 301').closest('a').getAttribute('href')).toBe(
      'tel:+34614848301',
    );
    expect(within(footer).getByRole('button', { name: email })).toBeTruthy();
    expect(within(footer).queryByText('Lun–Vie · 9:00–18:00')).toBeNull();
  });

  it('retains the existing catalog menu and contact page by default', () => {
    const { desktop, mobile } = renderNavigation();
    expect(within(desktop).getByText('Catálogo').closest('a').getAttribute('href')).toBe(
      '/catalogo',
    );
    expect(within(mobile).getByRole('button', { name: /Catálogo/ })).toBeTruthy();
    expect(within(desktop).getByText('Contacto').closest('a').getAttribute('href')).toBe(
      '/contacto',
    );
  });

  it('scrolls both nav items on home and removes the catalog menus when enabled', () => {
    const { desktop, mobile } = renderNavigation('/', {
      homeNavigation: { catalogScroll: true, contactsScroll: true },
    });
    expect(within(desktop).getByText('Catálogo').closest('a').getAttribute('href')).toBe(
      '/#home-catalog',
    );
    expect(within(mobile).getByText('Catálogo').closest('a').getAttribute('href')).toBe(
      '/#home-catalog',
    );
    expect(within(mobile).queryByRole('button', { name: /Catálogo/ })).toBeNull();
    expect(within(desktop).queryByText('Espejos')).toBeNull();
    expect(within(desktop).getByText('Contacto').closest('a').getAttribute('href')).toBe(
      '/#home-contacts',
    );
    expect(within(mobile).getByText('Contacto').closest('a').getAttribute('href')).toBe(
      '/#home-contacts',
    );
  });

  it('leads «Catálogo» to the home catalog from every page', () => {
    const { desktop, mobile } = renderNavigation('/tocadores', {
      homeNavigation: { catalogScroll: true, contactsScroll: true },
    });
    expect(within(desktop).getByText('Catálogo').closest('a').getAttribute('href')).toBe(
      '/#home-catalog',
    );
    expect(within(mobile).getByText('Catálogo').closest('a').getAttribute('href')).toBe(
      '/#home-catalog',
    );
    expect(within(mobile).queryByRole('button', { name: /Catálogo/ })).toBeNull();
    // The contacts link still scrolls on the home page only.
    expect(within(desktop).getByText('Contacto').closest('a').getAttribute('href')).toBe(
      '/contacto',
    );
  });

  it('keeps contacts regular off home and avoids a hidden catalog section', () => {
    const settings = {
      homeNavigation: { catalogScroll: true, contactsScroll: true },
      blocks: { homeCatalog: true, homeCatalogDesktop: false },
    };
    const home = renderNavigation('/', settings);
    expect(within(home.desktop).getByText('Catálogo').closest('a').getAttribute('href')).toBe(
      '/catalogo',
    );
    expect(within(home.mobile).getByText('Catálogo').closest('a').getAttribute('href')).toBe(
      '/#home-catalog',
    );
    home.unmount();
    const other = renderNavigation('/catalogo', settings);
    // Desktop has no catalog on the home page here, so it keeps the catalog page.
    expect(within(other.desktop).getByText('Catálogo').closest('a').getAttribute('href')).toBe(
      '/catalogo',
    );
    expect(within(other.mobile).getByText('Catálogo').closest('a').getAttribute('href')).toBe(
      '/#home-catalog',
    );
    expect(within(other.desktop).getByText('Contacto').closest('a').getAttribute('href')).toBe(
      '/contacto',
    );
    expect(other.footer.id).toBe('');
  });
});
