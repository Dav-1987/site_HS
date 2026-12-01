/**
 * One-off, for the day of the move: put the new name and domain into the texts
 * stored in the database — the settings and the «Guías» articles. The catalog
 * holds neither. Nothing is written without --apply.
 *
 *   cd /var/www/hs-muebles
 *   node --env-file=.env server/rebrand-texts.js           # show the changes
 *   node --env-file=.env server/rebrand-texts.js --apply   # make them
 *
 * Back up the database first, and do not save anything in /admin meanwhile.
 *
 * The match is case-sensitive on «Mirage», so article addresses
 * (comparativa-tocadores-mirage) and social handles (mirage_muebles) stay as
 * they are; the Instagram and TikTok links are changed by hand in /admin.
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pool from './db.js';
import { SITE_HOST, SITE_NAME } from '../src/data/site.js';

export function rebrandText(text) {
  return text
    .replace(/Mirage Muebles/g, SITE_NAME)
    .replace(/\bMirage\b/g, SITE_NAME)
    .replace(/hsmuebles\.es/gi, SITE_HOST);
}

/**
 * A copy of a stored value with every string rewritten; keys are left alone.
 * `changes` lists what moved: the path to the string, before and after.
 */
export function rebrandValue(value, path = '') {
  const changes = [];
  const walk = (node, at) => {
    if (typeof node === 'string') {
      const after = rebrandText(node);
      if (after !== node) changes.push({ path: at, before: node, after });
      return after;
    }
    if (Array.isArray(node)) return node.map((item, i) => walk(item, `${at}.${i}`));
    if (node && typeof node === 'object') {
      return Object.fromEntries(
        Object.entries(node).map(([key, item]) => [key, walk(item, at ? `${at}.${key}` : key)]),
      );
    }
    return node;
  };
  return { value: walk(value, path), changes };
}

// The part of a long text around its first difference, for a readable report.
export function excerpt({ before, after }, width = 50) {
  let at = 0;
  while (before[at] === after[at]) at += 1;
  const cut = (text) => text.slice(Math.max(0, at - width), at + width).replace(/\s+/g, ' ');
  return { before: cut(before), after: cut(after) };
}

/**
 * Read, rewrite and (with `apply`) store both tables in one transaction.
 * Only strings change; rows with nothing to replace are not touched, so their
 * articles keep their dates.
 */
export async function rebrandDatabase(client, { apply = false } = {}) {
  const report = [];
  await client.query('BEGIN');
  try {
    const settings = await client.query(
      "SELECT value FROM site_settings WHERE key = 'settings' FOR UPDATE",
    );
    if (settings.rows[0]) {
      const { value, changes } = rebrandValue(settings.rows[0].value);
      if (changes.length) {
        report.push({ where: 'settings', changes });
        if (apply) {
          await client.query("UPDATE site_settings SET value = $1::jsonb WHERE key = 'settings'", [
            JSON.stringify(value),
          ]);
        }
      }
    }

    const guides = await client.query('SELECT id, slug, data FROM guides ORDER BY id FOR UPDATE');
    for (const row of guides.rows) {
      const { value, changes } = rebrandValue(row.data);
      if (!changes.length) continue;
      report.push({ where: `guides/${row.slug}`, changes });
      if (apply) {
        await client.query('UPDATE guides SET data = $2::jsonb, updated_at = NOW() WHERE id = $1', [
          row.id,
          JSON.stringify(value),
        ]);
      }
    }

    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
  return report;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const client = await pool.connect();
  try {
    const report = await rebrandDatabase(client, { apply });
    let total = 0;
    for (const { where, changes } of report) {
      for (const change of changes) {
        total += 1;
        const { before, after } = excerpt(change);
        console.log(`${where} ${change.path}\n  - ${before}\n  + ${after}`);
      }
    }
    console.log(
      `\n${total} texts in ${report.length} rows ${apply ? 'changed' : 'would change (dry run; add --apply)'}`,
    );
  } finally {
    client.release();
    await pool.end();
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
