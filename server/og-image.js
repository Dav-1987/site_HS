// The link-preview copy of an uploaded photo: `<base>_og.jpg`.
//
// Every page already names its photos for Open Graph, but as the WebP
// variants the site itself shows — and WhatsApp skips WebP in a preview and
// falls back to the site's icon. The originals are JPEG, but nothing ever
// sized them: one cover is a 3.5 MB PNG, and a preview that heavy is skipped
// too. So each photo gets one JPEG made for the job: 1200 px wide, the width
// Facebook and WhatsApp render a large preview at, and small enough to load.
//
// Derived from the original's name like the WebP variants, so the stray-upload
// sweep never looks at it (it only considers originals) and it is removed
// together with its original. src/data/catalog.js names the same file.

export const OG_WIDTH = 1200;

export function ogImageName(base) {
  return `${base}_og.jpg`;
}

/**
 * Write the copy. `sharp` is passed in so the one-off backfill and the upload
 * route share this without either importing the other's setup.
 * Transparent PNGs are laid on white — JPEG has no alpha, and sharp would
 * otherwise fill it black.
 */
export function writeOgImage(sharp, srcPath, outPath) {
  // No .rotate(): the WebP variants the site shows are made without it, and
  // the preview should look like the page it leads to.
  return sharp(srcPath)
    .resize(OG_WIDTH, null, { withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 80, mozjpeg: true })
    .toFile(outPath);
}
