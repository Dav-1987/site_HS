import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import * as api from '../api.js';
import AdminRoutes from '../AdminRoutes.jsx';

// The statistics section end to end — route, shell, section — with only the
// network mocked.
vi.mock('../api.js', () => ({
  fetchCatalog: vi.fn(),
  fetchSettings: vi.fn(),
  fetchOrders: vi.fn(),
  fetchRebuildStatus: vi.fn(),
  fetchStats: vi.fn(),
  fetchStatsVisit: vi.fn(),
}));

const at = (minutes) => new Date(Date.UTC(2026, 11, 4, 18, minutes)).toISOString();

const STATS = ({ from, to, tz }) => ({
  from,
  to,
  tz,
  clicks: [
    {
      id: 3,
      createdAt: at(9),
      kind: 'confirm',
      productId: 'T-01',
      productName: 'Tocador 100 × 40 cm',
      country: 'ES',
      outcome: 'sent',
      visitId: 7,
    },
    {
      id: 2,
      createdAt: at(6),
      kind: 'whatsapp',
      productId: 'T-01',
      productName: 'Tocador 100 × 40 cm',
      country: 'FR',
      outcome: null,
      visitId: 8,
    },
    {
      id: 1,
      createdAt: at(5),
      kind: 'reserve',
      productId: 'T-01',
      productName: 'Tocador 100 × 40 cm',
      country: 'ES',
      outcome: null,
      visitId: 7,
    },
  ],
  visits: {
    total: 2,
    list: [
      {
        id: 8,
        createdAt: at(2),
        lastAt: at(2),
        activeSeconds: 40,
        path: '/contact',
        label: 'Контакты',
        source: '',
        channel: 'Google',
        markers: [{ name: 'utm_source', value: 'google' }],
        country: 'FR',
        pages: 1,
        clicks: 1,
        visitNumber: 1,
        previousAt: null,
      },
      {
        id: 7,
        createdAt: at(0),
        lastAt: at(9),
        activeSeconds: 200,
        path: '/',
        label: 'Главная',
        source: 'instagram.com',
        channel: 'Meta Ads · Instagram — «dic»',
        markers: [
          { name: 'utm_source', value: 'ig' },
          { name: 'utm_campaign', value: 'dic' },
          { name: 'fbclid', value: 'есть' },
        ],
        country: 'ES',
        pages: 2,
        clicks: 2,
        visitNumber: 3,
        previousAt: at(-3 * 24 * 60),
      },
    ],
  },
});

beforeEach(() => {
  localStorage.clear();
  api.fetchCatalog.mockResolvedValue({ categories: [] });
  api.fetchSettings.mockResolvedValue({ settings: {} });
  api.fetchRebuildStatus.mockResolvedValue({ configured: false });
  api.fetchOrders.mockResolvedValue({ orders: [] });
  api.fetchStats.mockImplementation(async (range) => STATS(range));
  api.fetchStatsVisit.mockResolvedValue({
    visit: {
      id: 7,
      channel: 'Meta Ads · Instagram — «dic»',
      adDetail: 'conjunto-1 · anuncio-2 (paid)',
      markers: [
        { name: 'utm_source', value: 'ig' },
        { name: 'utm_campaign', value: 'dic' },
        { name: 'fbclid', value: 'есть' },
      ],
      referrer: 'https://l.instagram.com/',
      steps: [
        { type: 'page', at: at(0), path: '/', label: 'Главная' },
        { type: 'page', at: at(4), path: '/tocadores/T-01', label: 'Товар «Tocador»' },
        { type: 'click', at: at(5), kind: 'reserve', productId: 'T-01' },
        { type: 'click', at: at(9), kind: 'confirm', productId: 'T-01', outcome: 'sent' },
      ],
      others: [
        {
          id: 2,
          createdAt: at(-3 * 24 * 60),
          lastAt: at(-3 * 24 * 60),
          activeSeconds: 75,
          path: '/tocadores',
          label: 'Раздел «Tocadores»',
          pages: 4,
          clicks: 0,
          visitNumber: 2,
        },
      ],
    },
  });
});

function openStats(search = '') {
  render(
    <MemoryRouter initialEntries={[`/admin/stats${search}`]}>
      <Routes>
        <Route path="/admin/*" element={<AdminRoutes onLogout={() => {}} />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('/admin «Статистика»', () => {
  it('sums up the week: visits and the three presses', async () => {
    openStats();
    await screen.findByText('Посещения', { selector: 'dt' });
    const [{ from, to, tz }] = api.fetchStats.mock.calls.at(-1);
    expect((Date.parse(to) - Date.parse(from)) / 86_400_000).toBe(6);
    expect(tz).toBeTruthy();
    const card = (label) => screen.getByText(label, { selector: 'dt' }).parentElement;
    expect(within(card('Посещения')).getByText('2')).toBeTruthy();
    expect(within(card('«¡Reserve ahora!»')).getByText('1')).toBeTruthy();
    expect(within(card('«Confirmar pedido»')).getByText('заявок ушло: 1')).toBeTruthy();
  });

  it('opens a visit on its pages and presses', async () => {
    openStats();
    const row = await screen.findByRole('button', { name: /Главная.*Meta Ads · Instagram/ });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(await screen.findByText('Товар «Tocador»')).toBeTruthy();
    expect(screen.getByText('Нажал «¡Reserve ahora!»')).toBeTruthy();
    expect(screen.getByText('Нажал «Confirmar pedido» — заявка ушла')).toBeTruthy();
    expect(api.fetchStatsVisit).toHaveBeenCalledWith(7);
    // Where it came from, and what its link said.
    expect(screen.getByText('conjunto-1 · anuncio-2 (paid)', { exact: false })).toBeTruthy();
    const markers = screen.getByRole('list', { name: 'Метки ссылки' });
    expect(within(markers).getByText('dic')).toBeTruthy();
    expect(within(markers).getByText('fbclid:')).toBeTruthy();
  });

  it('lists the presses with date, time, product and country, filterable', async () => {
    openStats('?tab=clicks&from=2026-11-01&to=2026-12-04');
    await waitFor(() =>
      expect(api.fetchStats).toHaveBeenCalledWith(
        expect.objectContaining({ from: '2026-11-01', to: '2026-12-04' }),
      ),
    );
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).getByText('Франция')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^WhatsApp/ }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
  });

  it('shows each visit’s number and length, and the visitor’s other visits', async () => {
    openStats();
    const row = await screen.findByRole('button', { name: /Главная.*Meta Ads/ });
    expect(row.textContent).toContain('3-й визит');
    expect(row.textContent).toContain('3 мин 20 с');
    fireEvent.click(row);
    expect(await screen.findByText(/прошлый .*через 3 дн\./)).toBeTruthy();
    const other = screen.getByRole('button', { name: /2-й визит.*Раздел «Tocadores»/ });
    expect(other.textContent).toContain('1 мин 15 с');
    fireEvent.click(other);
    await waitFor(() => expect(api.fetchStatsVisit).toHaveBeenCalledWith(2));
  });

  it('filters the whole section, and sorts the list', async () => {
    openStats();
    await screen.findByText('Посещения', { selector: 'dt' });
    const card = (label) => screen.getByText(label, { selector: 'dt' }).parentElement;
    const rows = () =>
      within(screen.getByRole('region', { name: /Все посещения/ }))
        .getAllByRole('button')
        .map((b) => b.textContent);

    fireEvent.change(screen.getByLabelText('Сортировка'), { target: { value: 'long' } });
    expect(rows()[0]).toContain('Главная');

    fireEvent.change(screen.getByLabelText('Страна'), { target: { value: 'FR' } });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toContain('Контакты');
    expect(within(card('Посещения')).getByText('1')).toBeTruthy();
    expect(within(card('WhatsApp')).getByText('1')).toBeTruthy();
    expect(within(card('«¡Reserve ahora!»')).getByText('0')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Сбросить фильтры' }));
    expect(rows()).toHaveLength(2);
  });

  it('filters by a marker pressed in an opened visit, and keeps the visit open', async () => {
    openStats();
    const list = () => within(screen.getByRole('region', { name: /Все посещения/ }));
    const row = await screen.findByRole('button', { name: /Главная.*Meta Ads/ });
    fireEvent.click(row);
    const markers = await screen.findByRole('list', { name: 'Метки ссылки' });
    fireEvent.click(within(markers).getByRole('button', { name: /utm_source: ?ig/ }));

    expect(list().queryByRole('button', { name: /Контакты/ })).toBeNull();
    expect(screen.getByText('Отобрано посещений: 1 из 2')).toBeTruthy();
    expect(
      list()
        .getByRole('button', { name: /Главная.*Meta Ads/ })
        .getAttribute('aria-expanded'),
    ).toBe('true');
    expect(
      list()
        .getByRole('button', { name: /utm_source: ?ig/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Убрать фильтр utm_source: ig' }));
    expect(list().getByRole('button', { name: /Контакты/ })).toBeTruthy();
  });

  it('takes a marker filter from the address, and resets it', async () => {
    openStats('?m_utm_source=google');
    await screen.findByText('Отобрано посещений: 1 из 2');
    fireEvent.click(screen.getByRole('button', { name: 'Сбросить фильтры' }));
    expect(screen.queryByText(/Отобрано посещений/)).toBeNull();
  });

  it('asks for the dates picked, once they are whole', async () => {
    openStats('?from=2026-11-01&to=2026-11-10');
    await screen.findByText('Посещения', { selector: 'dt' });
    const from = screen.getByLabelText('с');
    const calls = api.fetchStats.mock.calls.length;
    fireEvent.change(from, { target: { value: '0002-11-03' } });
    expect(api.fetchStats.mock.calls.length).toBe(calls);
    fireEvent.change(from, { target: { value: '2026-11-20' } });
    await waitFor(() =>
      expect(api.fetchStats).toHaveBeenLastCalledWith(
        expect.objectContaining({ from: '2026-11-20', to: '2026-11-20' }),
      ),
    );
  });

  it('is in the admin’s navigation', async () => {
    openStats();
    await screen.findByText('Посещения', { selector: 'dt' });
    expect(screen.getAllByRole('link', { name: /Стат/ }).length).toBeGreaterThan(0);
  });
});
