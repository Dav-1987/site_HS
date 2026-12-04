import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import Media from './Media.jsx';

describe('Media', () => {
  it('fetches an eager hero at once and at high priority', () => {
    const { container } = render(<Media id="/uploads/hero.jpg" alt="Hero" eager />);
    const img = container.querySelector('img');
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.getAttribute('fetchpriority')).toBe('high');
  });

  it('keeps an offstage hero lazy, so its hidden photo is never downloaded', () => {
    const { container } = render(
      <Media id="/uploads/hero.jpg" idMobile="/uploads/hero-m.jpg" alt="Hero" eager offstage />,
    );
    const img = container.querySelector('img');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.hasAttribute('fetchpriority')).toBe(false);
    // Same markup as an eager hero, whatever the date: no shimmer wrapper, same srcset.
    expect(container.firstChild.tagName).toBe('PICTURE');
    expect(img.getAttribute('srcset')).toContain('/uploads/hero_1600.webp 1600w');
  });
});
