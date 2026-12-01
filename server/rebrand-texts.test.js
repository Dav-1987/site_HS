// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

vi.mock('./db.js', () => ({ default: {} }));

const { excerpt, rebrandDatabase, rebrandText, rebrandValue } = await import('./rebrand-texts.js');

describe('rebrandText', () => {
  it.each([
    ['Mirage Muebles | Tu hogar', 'Makeup Muebles | Tu hogar'],
    ['Comparativa de tocadores Mirage: L-23', 'Comparativa de tocadores Makeup Muebles: L-23'],
    ['info@hsmuebles.es', 'info@makeup-muebles.com'],
    ['[ver](https://hsmuebles.es/envios)', '[ver](https://makeup-muebles.com/envios)'],
  ])('rewrites %s', (before, after) => {
    expect(rebrandText(before)).toBe(after);
  });

  // Addresses already indexed, social handles and the mailbox the ad accounts
  // are registered to must survive.
  it.each([
    '/guias/comparativa-tocadores-mirage',
    'https://www.instagram.com/mirage_muebles',
    'https://www.tiktok.com/@hsmuebles',
    'hs.muebles.es@gmail.com',
  ])('leaves %s alone', (text) => {
    expect(rebrandText(text)).toBe(text);
  });
});

describe('rebrandValue', () => {
  it('rewrites nested strings, keeps keys and other types, and lists the changes', () => {
    const stored = { es: { title: 'Mirage Muebles', faq: [{ q: '¿Mirage?' }] }, limit: 4 };
    const { value, changes } = rebrandValue(stored);

    expect(value).toEqual({
      es: { title: 'Makeup Muebles', faq: [{ q: '¿Makeup Muebles?' }] },
      limit: 4,
    });
    expect(changes.map((c) => c.path)).toEqual(['es.title', 'es.faq.0.q']);
    expect(stored.es.title).toBe('Mirage Muebles');
  });
});

describe('excerpt', () => {
  it('shows the surroundings of the first difference', () => {
    const before = `${'a '.repeat(100)}Mirage Muebles`;
    const { after } = excerpt({ before, after: rebrandText(before) }, 10);
    expect(after).toContain('Makeup');
    expect(after).toHaveLength(20);
  });
});

describe('rebrandDatabase', () => {
  const fakeClient = () => {
    const calls = [];
    return {
      calls,
      query: vi.fn(async (sql, params) => {
        calls.push([sql.split(' ')[0], params]);
        if (sql.includes('FROM site_settings')) {
          return { rows: [{ value: { seo: { title: 'Mirage Muebles' } } }] };
        }
        if (sql.includes('FROM guides')) {
          return {
            rows: [
              { id: 1, slug: 'a', data: { es: { title: 'Sin cambios' } } },
              { id: 2, slug: 'b', data: { es: { title: 'Mirage' } } },
            ],
          };
        }
        return { rows: [] };
      }),
    };
  };
  const verbs = (client) => client.calls.map(([verb]) => verb);

  it('writes nothing in a dry run', async () => {
    const client = fakeClient();
    const report = await rebrandDatabase(client);

    expect(report.map((r) => r.where)).toEqual(['settings', 'guides/b']);
    expect(verbs(client)).toEqual(['BEGIN', 'SELECT', 'SELECT', 'ROLLBACK']);
  });

  it('stores only the rows that changed when asked to apply', async () => {
    const client = fakeClient();
    await rebrandDatabase(client, { apply: true });

    expect(verbs(client)).toEqual(['BEGIN', 'SELECT', 'UPDATE', 'SELECT', 'UPDATE', 'COMMIT']);
    expect(client.calls[4][1]).toEqual([2, '{"es":{"title":"Makeup Muebles"}}']);
  });

  it('rolls everything back when a write fails', async () => {
    const client = fakeClient();
    const query = client.query.getMockImplementation();
    client.query.mockImplementation(async (sql, params) => {
      if (sql.startsWith('UPDATE guides')) throw new Error('disk full');
      return query(sql, params);
    });

    await expect(rebrandDatabase(client, { apply: true })).rejects.toThrow('disk full');
    expect(verbs(client).at(-1)).toBe('ROLLBACK');
  });
});
