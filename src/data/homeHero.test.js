import { describe, expect, it } from 'vitest';
import { shownHomeHeroes } from './homeHero.js';

describe('shownHomeHeroes', () => {
  it('shows only the Christmas hero during the Christmas season', () => {
    expect(shownHomeHeroes(Date.parse('2026-12-05T12:00:00+01:00'))).toEqual({
      navidad: true,
      blackFriday: false,
      regular: false,
    });
  });

  it('shows the regular hero once both seasons are over', () => {
    expect(shownHomeHeroes(Date.parse('2027-01-08T00:00:00+01:00'))).toEqual({
      navidad: false,
      blackFriday: false,
      regular: true,
    });
  });

  it('keeps the regular hero hidden while Black Friday runs', () => {
    const heroes = shownHomeHeroes(Date.parse('2026-11-28T12:00:00+01:00'));
    expect(heroes.blackFriday).toBe(true);
    expect(heroes.regular).toBe(false);
  });
});
