/**
 * One-off: make the link-preview JPEG (`<base>_og.jpg`, see og-image.js) for
 * every photo uploaded before uploads started making it. Run on the server
 * after the API that makes it is deployed and BEFORE the site is rebuilt —
 * the rebuilt pages name these files in og:image.
 *
 *   node /var/www/hs-muebles/server/migrate-og.js
 *
 * Safe to run again: files that already have their copy are skipped.
 */
import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { isOriginalUpload } from './uploads-cleanup.js';
import { ogImageName, writeOgImage } from './og-image.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = join(__dirname, '../uploads');
const PHOTO = /\.(jpe?g|png|webp|avif)$/i;

const files = await readdir(UPLOADS_DIR);
const photos = files.filter((f) => isOriginalUpload(f) && PHOTO.test(f));

console.log(`Processing ${photos.length} photos…`);
let ok = 0;
let skip = 0;
let fail = 0;

for (const filename of photos) {
  const out = join(UPLOADS_DIR, ogImageName(filename.replace(/\.[^.]+$/, '')));
  if (existsSync(out)) {
    skip++;
    continue;
  }
  try {
    await writeOgImage(sharp, join(UPLOADS_DIR, filename), out);
    ok++;
  } catch (err) {
    console.error(`  ✗ ${filename} — ${err.message}`);
    fail++;
  }
}

console.log(`Done. generated=${ok} skipped=${skip} errors=${fail}`);
