import { describe, expect, it } from 'vitest';
import { mergeSettings } from './settings.js';
// The pulled snapshot of the admin settings: read from it, so a new campaign
// photo there does not fail the test.
import snapshot from '../src/data/settings.default.json';

describe('server Black Friday settings', () => {
  it('preserves both campaign images through the save normalization', () => {
    expect(mergeSettings({}).blackFridayHero).toEqual({
      image: snapshot.blackFridayHero.image,
      imageMobile: '',
    });
    expect(
      mergeSettings({
        blackFridayHero: { image: ' /uploads/desktop.jpg ', imageMobile: ' /uploads/mobile.jpg ' },
      }).blackFridayHero,
    ).toEqual({ image: '/uploads/desktop.jpg', imageMobile: '/uploads/mobile.jpg' });
  });

  // The server's merge is a whitelist too: a field it does not copy is dropped
  // on every save, and the photo chosen in /admin silently disappears.
  it('keeps the Christmas hero photos through the save normalization', () => {
    expect(mergeSettings({}).navidadHero).toEqual({ image: '', imageMobile: '' });
    expect(
      mergeSettings({
        navidadHero: { image: ' /uploads/table.jpg ', imageMobile: ' /uploads/table-m.jpg ' },
      }).navidadHero,
    ).toEqual({ image: '/uploads/table.jpg', imageMobile: '/uploads/table-m.jpg' });
  });
});
