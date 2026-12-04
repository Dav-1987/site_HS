/**
 * Fetches this month's DB-IP country database (IP to Country Lite, CC BY 4.0)
 * for geo.js. DB-IP publishes a new file at the start of each month; the
 * previous month's is tried when this month's is not out yet. Run monthly by
 * cron on the VPS (DEPLOY.md):
 *
 *   node /var/www/hs-muebles/server/geo-update.js
 *
 * The file is written beside the old one and renamed over it, so the running
 * API never reads half a file; it notices the new date within the hour.
 */

import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { Reader } from 'mmdb-lib';
import { GEOIP_DB_PATH } from './geo.js';

const BASE = 'https://download.db-ip.com/free';

/** `dbip-country-lite-2026-12.mmdb.gz`, for the month `date` is in (UTC). */
export function fileName(date) {
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `dbip-country-lite-${date.getUTCFullYear()}-${month}.mmdb.gz`;
}

/** This month, then last month. */
export function candidateUrls(now = new Date()) {
  const previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return [fileName(now), fileName(previous)].map((name) => `${BASE}/${name}`);
}

export async function updateGeoDatabase({ path = GEOIP_DB_PATH, now = new Date() } = {}) {
  for (const url of candidateUrls(now)) {
    const res = await fetch(url);
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const mmdb = gunzipSync(Buffer.from(await res.arrayBuffer()));
    // A file that does not open, or does not know Spain, is not installed.
    const probe = new Reader(mmdb).get('88.26.1.1')?.country?.iso_code;
    if (probe !== 'ES') throw new Error(`${url}: unexpected content (probe gave ${probe})`);
    await mkdir(dirname(path), { recursive: true });
    const tmp = `${path}.tmp`;
    await writeFile(tmp, mmdb);
    await rename(tmp, path);
    return { url, bytes: mmdb.length };
  }
  throw new Error('No DB-IP file for this month or the last');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  updateGeoDatabase()
    .then(({ url, bytes }) => console.log(`[geo] installed ${url} (${bytes} bytes)`))
    .catch((err) => {
      console.error(`[geo] update failed: ${err.message}`);
      process.exit(1);
    });
}
