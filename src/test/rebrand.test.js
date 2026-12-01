// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_HOST, SITE_NAME } from '../data/site.js';

// After the move to Makeup Muebles the old name and domain may stay only where
// they are meant to: redirects' side of the code and notes about it.
const OLD = /mirage|hsmuebles/i;

// Walked as they are in the repo. src/data/*.json are snapshots of the database
// (npm run data:pull), rewritten there by server/rebrand-texts.js.
const ROOTS = [
  'src',
  'server',
  'scripts',
  'public',
  '.github',
  'index.html',
  'package.json',
  'vite.config.js',
];
const SKIP = /node_modules|\.test\.jsx?$|^src\/data\/guide-articles\/|\.default\.json$|\.png$/;

// file → lines of it that may carry the old values.
const ALLOWED = {
  'src/data/site.js': /OWN_DOMAINS = /,
  'server/rebrand-texts.js': /./,
};

function files(path) {
  if (!existsSync(path)) return [];
  let entries;
  try {
    entries = readdirSync(path, { withFileTypes: true });
  } catch {
    return [path];
  }
  return entries.flatMap((entry) => files(join(path, entry.name).replaceAll('\\', '/')));
}

describe('the move to the new name and domain', () => {
  it('uses the new values', () => {
    expect(SITE_NAME).toBe('Makeup Muebles');
    expect(SITE_HOST).toBe('makeup-muebles.com');
  });

  it('leaves the old name and domain nowhere else', () => {
    const leftovers = ROOTS.flatMap(files)
      .filter((file) => !SKIP.test(file))
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split('\n')
          .map((line, i) => ({ file, line, at: `${file}:${i + 1}` }))
          .filter(({ line }) => OLD.test(line) && !ALLOWED[file]?.test(line)),
      )
      // The address of this article is indexed and stays.
      .filter(({ line }) => OLD.test(line.replaceAll('comparativa-tocadores-mirage', '')))
      .map(({ at }) => at);

    expect(leftovers).toEqual([]);
  });

  it('serves the icons and the logo under their new names', () => {
    for (const name of ['logo', 'favicon', 'apple-touch-icon']) {
      expect(existsSync(`public/${name}-makeup.png`)).toBe(true);
      // Old links stay alive: shared previews and browser caches point at them.
      expect(existsSync(`public/${name}-mirage.png`)).toBe(true);
    }
  });
});
