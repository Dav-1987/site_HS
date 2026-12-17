import { useId } from 'react';

/** A rounded rectangle `inset` units in from the edges of a `w` × `h` box. */
function roundedRect(w, h, inset) {
  const r = 7;
  const [l, t, rt, b] = [inset, inset, w - inset, h - inset];
  return (
    `M${l + r},${t} H${rt - r} A${r},${r} 0 0 0 ${rt},${t + r} V${b - r} ` +
    `A${r},${r} 0 0 0 ${rt - r},${b} H${l + r} A${r},${r} 0 0 0 ${l},${b - r} ` +
    `V${t + r} A${r},${r} 0 0 0 ${l + r},${t} Z`
  );
}

/**
 * The gold frame of the hero: a double rim with rounded corners, a diamond on
 * each side and a slow glint on the top-left corner (see .gold-frame in
 * src/index.css). `width` × `height` is its viewBox; the box it sits in sets
 * its size. Used by the countdown and by the gift offer's date.
 */
export default function GoldFrame({ width, height }) {
  // Both home heroes are always in the page, so each frame needs its own id.
  const gold = `gold-frame-${useId().replace(/[^\w-]/g, '')}`;
  const mid = height / 2;
  const diamond = (x) =>
    `M${x},${mid - 4.5} L${x + 3.5},${mid} L${x},${mid + 4.5} L${x - 3.5},${mid} Z`;
  return (
    <>
      <svg className="gold-frame" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <defs>
          <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f6e3b6" />
            <stop offset="0.3" stopColor="#c9a15e" />
            <stop offset="0.55" stopColor="#f3d9a4" />
            <stop offset="0.8" stopColor="#a7803f" />
            <stop offset="1" stopColor="#e8cf98" />
          </linearGradient>
        </defs>
        <path
          className="gold-frame-fill"
          d={roundedRect(width, height, 1)}
          stroke={`url(#${gold})`}
          strokeWidth="1.5"
        />
        <path
          d={roundedRect(width, height, 5)}
          fill="none"
          stroke={`url(#${gold})`}
          strokeWidth="0.6"
          opacity="0.75"
        />
        <path d={`${diamond(1)} ${diamond(width - 1)}`} fill={`url(#${gold})`} />
      </svg>
      <span className="gold-frame-glint" aria-hidden="true">
        <i />
      </span>
    </>
  );
}
