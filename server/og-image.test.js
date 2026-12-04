import { afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { OG_WIDTH, ogImageName, writeOgImage } from './og-image.js';
import { isOriginalUpload } from './uploads-cleanup.js';
import { resolveOgImage } from '../src/data/catalog.js';

const dir = mkdtempSync(join(tmpdir(), 'og-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the link-preview copy', () => {
  it('is named where the pages look for it', () => {
    const base = '617a11b4aa9012577e24f0c4da627c61';
    expect(`/uploads/${ogImageName(base)}`).toBe(resolveOgImage(`/uploads/${base}.jpg`));
  });

  // The stray-upload sweep only ever looks at originals; a derived file it
  // mistook for one would be deleted as unreferenced.
  it('is never taken for an original by the sweep', () => {
    expect(isOriginalUpload(ogImageName('617a11b4aa9012577e24f0c4da627c61'))).toBe(false);
  });

  it('is a JPEG at most 1200 px wide, transparency laid on white', async () => {
    const src = join(dir, 'big.png');
    await sharp({
      create: {
        width: 2400,
        height: 3000,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toFile(src);
    const out = join(dir, 'big_og.jpg');
    await writeOgImage(sharp, src, out);

    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.width).toBe(OG_WIDTH);
    expect(meta.height).toBe(1500);
    const { data } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    expect([data[0], data[1], data[2]]).toEqual([255, 255, 255]);
  });

  it('never enlarges a small photo', async () => {
    const src = join(dir, 'small.jpg');
    await sharp({ create: { width: 600, height: 800, channels: 3, background: '#c4a265' } })
      .jpeg()
      .toFile(src);
    const out = join(dir, 'small_og.jpg');
    await writeOgImage(sharp, src, out);
    expect((await sharp(out).metadata()).width).toBe(600);
  });
});
