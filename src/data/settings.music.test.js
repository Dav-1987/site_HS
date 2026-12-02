import { describe, expect, it } from 'vitest';
import { mergeSettings as mergeClient } from './settings.js';
import { mergeSettings as mergeServer } from '../../server/settings.js';
import snapshot from './settings.default.json';

// The client and the server each sanitize settings; a field one keeps and the
// other drops would vanish on save. Both are checked against the same cases.
describe.each([
  ['client', mergeClient],
  ['server', mergeServer],
])('mergeSettings — music (%s)', (_, merge) => {
  it('falls back to the bundled track, on and looping', () => {
    expect(merge({}).music).toEqual(snapshot.music);
    expect(snapshot.music.src).toMatch(/^\/uploads\/[0-9a-f]{32}\.mp3$/);
  });

  it('keeps what the admin saved', () => {
    const music = { enabled: false, src: '/uploads/abc.mp3', volume: 65, loop: false };
    expect(merge({ music }).music).toEqual(music);
  });

  it('keeps a removed track removed rather than restoring the default', () => {
    expect(merge({ music: { src: '' } }).music.src).toBe('');
  });

  it('clamps and rounds the volume, ignoring junk', () => {
    expect(merge({ music: { volume: 140 } }).music.volume).toBe(100);
    expect(merge({ music: { volume: -5 } }).music.volume).toBe(0);
    expect(merge({ music: { volume: 33.6 } }).music.volume).toBe(34);
    expect(merge({ music: { volume: 'loud' } }).music.volume).toBe(snapshot.music.volume);
  });

  it('only takes real booleans for the switches', () => {
    const music = merge({ music: { enabled: 'no', loop: 0 } }).music;
    expect(music.enabled).toBe(true);
    expect(music.loop).toBe(true);
  });
});
