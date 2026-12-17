import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OrderModal from './OrderModal.jsx';
import { trackGa4Event, trackGoogleAdsLead, trackPixel } from '../lib/track.js';
import { recordClick } from '../lib/siteStats.js';
import { useIsDesktop } from '../lib/useIsDesktop.js';
import { LanguageProvider } from '../i18n/LanguageContext.jsx';
import { SettingsProvider } from '../settings/SettingsContext.jsx';

// The form talks to four ad platforms on open and on submit. None of that is
// what these tests are about, and left real it fires network calls from jsdom.
vi.mock('../lib/track.js', () => ({
  trackPixel: vi.fn(),
  trackGa4Event: vi.fn(),
  setPixelUserData: vi.fn(),
  buildUserData: vi.fn(() => ({})),
  getFbCookies: vi.fn(() => ({})),
  trackGoogleAdsLead: vi.fn(),
  trackGa4Lead: vi.fn(),
  buildGoogleUserData: vi.fn(() => ({})),
  setGoogleAdsUserData: vi.fn(),
  pushDataLayer: vi.fn(),
}));
vi.mock('../lib/attribution.js', () => ({ getAttribution: vi.fn(() => ({})) }));
vi.mock('../lib/siteStats.js', () => ({ recordClick: vi.fn() }));
// A phone unless a test says otherwise: jsdom's 1024px window and its stubbed
// matchMedia would otherwise read as a computer.
vi.mock('../lib/useIsDesktop.js', () => ({ useIsDesktop: vi.fn(() => false) }));

const product = {
  id: 'Tocador-T-01',
  name: 'Tocador | blanco',
  price: 479,
  oldPrice: 600,
  subtitle: '100 × 40 × 160 cm',
  perks: 'bulbs',
};

function renderModal({
  isOpen = true,
  onClose = () => {},
  gift = null,
  settings,
  path = '/tocadores/Tocador-T-01',
} = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SettingsProvider initialSettings={settings}>
        <LanguageProvider>
          <OrderModal product={product} gift={gift} isOpen={isOpen} onClose={onClose} />
        </LanguageProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
}

// What the browser does on Back: lands on the entry below and fires popstate.
// Dispatched by hand rather than history.back(): jsdom shares one stack per
// file and pops it asynchronously, so the real call tests jsdom's emulation
// more than it tests this dialog.
function pressBack(state = null) {
  act(() => {
    history.replaceState(state, '');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

describe('OrderModal — the Back button', () => {
  // One jsdom document means one history stack shared by the whole file, so a
  // dialog that pushed an entry leaves it behind for the next test.
  beforeEach(() => history.replaceState(null, ''));

  it('pushes nothing while it is closed', () => {
    renderModal({ isOpen: false });
    expect(history.state?.orderModal).toBeFalsy();
  });

  // The half-filled form is the whole point: Back used to carry someone off
  // the product page in the middle of ordering.
  it('closes on Back instead of leaving the page', () => {
    const onClose = vi.fn();
    renderModal({ onClose });
    expect(history.state?.orderModal).toBe(true);

    pressBack();
    expect(onClose).toHaveBeenCalled();
  });

  it('takes its entry back off when dismissed any other way', () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    const { unmount } = renderModal();
    expect(history.state?.orderModal).toBe(true);

    // The X, the backdrop or Escape: the entry has to come off too, or the
    // next Back would be swallowed doing nothing visible.
    unmount();
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  it('leaves the stack alone when Back is what closed it', () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    const { unmount } = renderModal();

    pressBack();
    unmount();

    // Already gone — popping again would step past the page behind it.
    expect(back).not.toHaveBeenCalled();
    back.mockRestore();
  });
});

describe('OrderModal — Google Shopping test orders', () => {
  const STOREBOT =
    'Mozilla/5.0 (X11; Linux x86_64; Storebot-Google/1.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36';

  beforeEach(() => {
    history.replaceState(null, '');
    vi.clearAllMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) })),
    );
  });

  async function submitAs(userAgent) {
    const ua = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    const { container } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: /Prefiero dejar mis datos/i }));
    const set = (name, value) =>
      fireEvent.change(container.querySelector(`[name="${name}"]`), { target: { value } });
    set('name', 'Lucía Pérez');
    set('phone', '612345678');
    set('postalCode', '28001');
    fireEvent.submit(container.querySelector('form'));
    // The success screen replaces the form — Storebot must see it too.
    await waitFor(() => expect(container.querySelector('form')).toBeNull());
    // SettingsProvider fetches too, so look for the order call by URL.
    expect(fetch).toHaveBeenCalledWith('/api/order', expect.anything());
    ua.mockRestore();
  }

  it('fires the Lead conversions for a real customer', async () => {
    await submitAs(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 347.0.0.21.95',
    );
    expect(trackPixel).toHaveBeenCalledWith('Lead', expect.anything(), expect.anything());
    expect(trackGoogleAdsLead).toHaveBeenCalledTimes(1);
  });

  it('shows Storebot the success screen but sends no Lead anywhere', async () => {
    await submitAs(STOREBOT);
    expect(trackPixel).not.toHaveBeenCalledWith('Lead', expect.anything(), expect.anything());
    expect(trackGoogleAdsLead).not.toHaveBeenCalled();
  });
});

describe('OrderModal — WhatsApp', () => {
  beforeEach(() => {
    history.replaceState(null, '');
    vi.clearAllMocks();
  });

  // The message switches as a test of the message needs them — not as the
  // defaults have them: those are the live settings as of the last pull, and
  // the owner turned the prepared message off in /admin (2026-12-17).
  const MESSAGE_ON = { whatsappMessage: { prefill: true, link: true, gifts: true, bulbs: true } };
  const waLink = () => screen.getByRole('link', { name: /Reservar por WhatsApp/i });
  const message = () => decodeURIComponent(new URL(waLink().href).searchParams.get('text'));

  it('opens on a chat with the shop, the reservation already written', () => {
    const { container } = renderModal({
      gift: { name: 'Estantería 20 × 40 cm', shortName: 'Estantería' },
      settings: MESSAGE_ON,
    });
    expect(container.querySelector('form')).toBeNull();
    // The catalog link in /admin carries the number; the chat needs it bare.
    expect(waLink().href.startsWith('https://wa.me/34614848301?text=')).toBe(true);
    expect(waLink().target).toBe('_blank');
    expect(message()).toBe(
      '¡Hola! Quiero hacer una reserva: Tocador 100 × 40 × 160 cm (con Estantería y bombillas LED de regalo)\n' +
        'https://makeup-muebles.com/tocadores/Tocador-T-01',
    );
  });

  it('opens an empty chat when /admin switched the message off', () => {
    renderModal({ settings: { whatsappMessage: { prefill: false } } });
    expect(waLink().href).toBe('https://wa.me/34614848301');
    expect(screen.queryByText(/WhatsApp se abrirá con el mensaje preparado/)).toBeNull();
  });

  it('says the message is ready only when there is one', () => {
    renderModal({ settings: MESSAGE_ON });
    expect(screen.getByText(/WhatsApp se abrirá con el mensaje preparado/)).toBeTruthy();
  });

  it('counts a tap as Contact, never as a Lead', () => {
    renderModal();
    fireEvent.click(waLink());
    expect(trackPixel).toHaveBeenCalledWith(
      'Contact',
      expect.objectContaining({ content_ids: ['Tocador-T-01'] }),
    );
    expect(trackGa4Event).toHaveBeenCalledWith(
      'whatsapp_click',
      expect.objectContaining({ item_id: 'Tocador-T-01' }),
    );
    expect(trackPixel).not.toHaveBeenCalledWith('Lead', expect.anything(), expect.anything());
    expect(trackGoogleAdsLead).not.toHaveBeenCalled();
  });

  it('keeps the form one tap away, and starts it at the first field', () => {
    const { container } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: /Prefiero dejar mis datos/i }));
    expect(container.querySelector('form')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /WhatsApp/i })).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('input[name="name"]'));
  });

  // Someone who opened the form and changed their mind.
  const backToWhatsApp = () => screen.getByRole('button', { name: /Reservar por WhatsApp/i });
  const openForm = () =>
    fireEvent.click(screen.getByRole('button', { name: /Prefiero dejar mis datos/i }));

  it('goes back to WhatsApp from the form, keeping what was typed', () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    const { container } = renderModal();
    openForm();
    fireEvent.change(container.querySelector('[name="name"]'), { target: { value: 'Lucía' } });

    fireEvent.click(backToWhatsApp());
    expect(container.querySelector('form')).toBeNull();
    expect(document.activeElement).toBe(waLink());
    // The form's history entry comes off with it.
    expect(back).toHaveBeenCalledTimes(1);

    openForm();
    expect(container.querySelector('[name="name"]').value).toBe('Lucía');
    back.mockRestore();
  });

  it('steps Back from the form to WhatsApp, and only then out of the dialog', () => {
    const onClose = vi.fn();
    const { container } = renderModal({ onClose });
    openForm();
    expect(history.state).toEqual({ orderModal: true, orderForm: true });

    pressBack({ orderModal: true });
    expect(container.querySelector('form')).toBeNull();
    expect(waLink()).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    pressBack();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('takes both entries off at once when closed with the form open', () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    const go = vi.spyOn(history, 'go').mockImplementation(() => {});
    const { unmount } = renderModal();
    openForm();

    unmount();
    expect(go).toHaveBeenCalledWith(-2);
    expect(back).not.toHaveBeenCalled();
    back.mockRestore();
    go.mockRestore();
  });

  it('has no way back to WhatsApp when there is no WhatsApp', () => {
    renderModal({ settings: { contact: { whatsapp: '' } } });
    expect(screen.queryByRole('button', { name: /Reservar por WhatsApp/i })).toBeNull();
  });

  it('shows the form alone when /admin has no WhatsApp number', () => {
    const { container } = renderModal({ settings: { contact: { whatsapp: '' } } });
    expect(container.querySelector('form')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /WhatsApp/i })).toBeNull();
  });
});

describe('OrderModal — on a computer', () => {
  beforeEach(() => {
    history.replaceState(null, '');
    vi.clearAllMocks();
    useIsDesktop.mockReturnValue(true);
  });
  afterEach(() => useIsDesktop.mockReturnValue(false));

  it('opens with WhatsApp on top and the form already open under it', () => {
    const { container } = renderModal();
    const title = screen.getByText('Reserva por WhatsApp');
    const link = screen.getByRole('link', { name: /Reservar por WhatsApp/i });
    const between = screen.getByText('o haz tu pedido directamente');
    const form = container.querySelector('form');
    expect(form).toBeTruthy();
    // In that order, top to bottom.
    const follows = (a, b) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(title, link) && follows(link, between) && follows(between, form)).toBe(true);
    // Nothing to reveal and nothing to go back to: both are on screen.
    expect(screen.queryByRole('button', { name: /Prefiero dejar mis datos/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Reservar por WhatsApp/i })).toBeNull();
    expect(document.activeElement).toBe(link);
    // The form has no history entry of its own here: Back closes the dialog.
    expect(history.state).toEqual({ orderModal: true });
  });

  it('shows the form alone when /admin has no WhatsApp number', () => {
    const { container } = renderModal({ settings: { contact: { whatsapp: '' } } });
    expect(container.querySelector('form')).toBeTruthy();
    expect(screen.queryByText('Reserva por WhatsApp')).toBeNull();
    expect(screen.queryByText('o haz tu pedido directamente')).toBeNull();
  });
});

describe('OrderModal — click statistics', () => {
  beforeEach(() => {
    history.replaceState(null, '');
    vi.clearAllMocks();
  });

  it('records the open as a «Reserve ahora» click, once', () => {
    const { rerender } = renderModal();
    expect(recordClick).toHaveBeenCalledWith('reserve', 'Tocador-T-01');
    rerender(
      <MemoryRouter initialEntries={['/tocadores/Tocador-T-01']}>
        <SettingsProvider>
          <LanguageProvider>
            <OrderModal product={product} isOpen onClose={() => {}} />
          </LanguageProvider>
        </SettingsProvider>
      </MemoryRouter>,
    );
    expect(recordClick).toHaveBeenCalledTimes(1);
  });

  it('records the WhatsApp tap', () => {
    renderModal();
    fireEvent.click(screen.getByRole('link', { name: /Reservar por WhatsApp/i }));
    expect(recordClick).toHaveBeenCalledWith('whatsapp', 'Tocador-T-01');
  });

  it('records a «Confirmar pedido» that stopped at the fields', () => {
    const { container } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: /Prefiero dejar mis datos/i }));
    fireEvent.submit(container.querySelector('form'));
    expect(recordClick).toHaveBeenCalledWith('confirm', 'Tocador-T-01', 'invalid');
  });

  async function submitFilled(response) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response),
    );
    const { container } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: /Prefiero dejar mis datos/i }));
    const set = (name, value) =>
      fireEvent.change(container.querySelector(`[name="${name}"]`), { target: { value } });
    set('name', 'Lucía Pérez');
    set('phone', '612345678');
    set('postalCode', '28001');
    fireEvent.submit(container.querySelector('form'));
  }

  it('records a «Confirmar pedido» that went through', async () => {
    await submitFilled({ ok: true, json: async () => ({ ok: true }) });
    await waitFor(() =>
      expect(recordClick).toHaveBeenCalledWith('confirm', 'Tocador-T-01', 'sent'),
    );
    vi.unstubAllGlobals();
  });

  it('records a «Confirmar pedido» the server refused', async () => {
    await submitFilled({ ok: false, json: async () => ({ error: 'nope' }) });
    await waitFor(() =>
      expect(recordClick).toHaveBeenCalledWith('confirm', 'Tocador-T-01', 'error'),
    );
    vi.unstubAllGlobals();
  });
});
