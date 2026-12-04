// The visitor's country, from their IP, for /admin «Статистика». Looked up on
// this server in DB-IP's free country database (IP to Country Lite, CC BY 4.0
// — /admin credits it), so no address leaves the box, and only the two
// letters are kept: the IP itself is never written anywhere by the stats.
//
// The file is not in the repo (8 MB, new every month): geo-update.js fetches
// it to GEOIP_DB_PATH, by default /var/www/hs-muebles/geo/. Without it every
// country is simply unknown — nothing else breaks.

import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Reader } from 'mmdb-lib';

const __dirname = dirname(fileURLToPath(import.meta.url));

export const GEOIP_DB_PATH =
  process.env.GEOIP_DB_PATH || join(__dirname, '../geo/dbip-country-lite.mmdb');

// The monthly update replaces the file under a running API; look at its date
// this often and reload when it changed.
const RECHECK_MS = 60 * 60_000;

let reader = null;
let loadedMtime = 0;
let checkedAt = -Infinity;
let warned = false;

function currentReader(path, now) {
  if (now - checkedAt < RECHECK_MS) return reader;
  checkedAt = now;
  try {
    const { mtimeMs } = statSync(path);
    if (mtimeMs !== loadedMtime) {
      reader = new Reader(readFileSync(path));
      loadedMtime = mtimeMs;
      warned = false;
    }
  } catch (err) {
    if (!warned) console.error(`[geo] no country database at ${path}: ${err.message}`);
    warned = true;
    reader = null;
    loadedMtime = 0;
  }
  return reader;
}

/** For tests: forget the loaded file. */
export function resetGeo() {
  reader = null;
  loadedMtime = 0;
  checkedAt = -Infinity;
  warned = false;
}

/**
 * The ISO country code (`'ES'`) of an IP address, or null — unknown address,
 * private network, no database. Never throws.
 */
export function countryOf(ip, { path = GEOIP_DB_PATH, now = Date.now() } = {}) {
  if (typeof ip !== 'string' || !ip) return null;
  const db = currentReader(path, now);
  if (!db) return null;
  try {
    const code = db.get(ip)?.country?.iso_code;
    return typeof code === 'string' && /^[A-Z]{2}$/.test(code) ? code : null;
  } catch {
    return null; // not an IP address at all
  }
}
