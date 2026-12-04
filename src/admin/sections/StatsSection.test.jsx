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

const STATS = (days) => ({
  days,
  clicks: [
    {
      id: 3,
      createdAt: at(9),
      kind: 'confirm',
      productId: 'T-01',
      productName: 'Tocador 100 × 40 cm',
      country: 'ES',
      outcome: 'sent',
    },
    {
      id: 2,
      createdAt: at(6),
      kind: 'whatsapp',
      productId: 'T-01',
      productName: 'Tocador 100 × 40 cm',
      country: 'FR',
      outcome: null,
    },
    {
      id: 1,
      createdAt: at(5),
      kind: 'reserve',
      productId: 'T-01',
      productName: 'Tocador 100 × 40 cm',
      country: 'ES',
      outcome: null,
    },
  ],
  visits: {
    total: 2,
    byDay: [{ day: '2026-12-04', count: 2 }],
    byCountry: [{ country: 'ES', count: 2 }],
    byPath: [{ path: '/', label: 'Главная', count: 2 }],
    bySource: [{ channel: 'Meta Ads · Instagram — «dic»', count: 2 }],
    list: [
      {
        id: 7,
        createdAt: at(0),
        lastAt: at(9),
        path: '/',
        label: 'Главная',
        source: 'instagram.com',
        channel: 'Meta Ads · Instagram — «dic»',
        country: 'ES',
        pages: 2,
        clicks: 2,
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
  api.fetchStats.mockImplementation(async (days) => STATS(days));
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
    expect(api.fetchStats).toHaveBeenCalledWith(7);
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
    openStats('?tab=clicks&days=30');
    await waitFor(() => expect(api.fetchStats).toHaveBeenCalledWith(30));
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).getByText('Франция')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^WhatsApp/ }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
  });

  it('is in the admin’s navigation', async () => {
    openStats();
    await screen.findByText('Посещения', { selector: 'dt' });
    expect(screen.getAllByRole('link', { name: /Стат/ }).length).toBeGreaterThan(0);
  });
});
