import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { resolveImage } from '../../data/catalog.js';
import PhotoViewer from './PhotoViewer.jsx';

// The hover preview's size: 4:5 like the admin thumbnails, big enough to judge
// the photo without opening it.
const PREVIEW_W = 224;
const PREVIEW_H = 280;
const EDGE = 8;

/**
 * A thumbnail's big copy while the pointer is on it. Drawn in <body>, fixed to
 * the window, not where the thumbnail is: the list sits in an overflow-x-auto
 * box (narrow windows) and the side panel scrolls, and either would cut off
 * whatever leaves it. It opens beside the thumbnail, centred on it, pushed back
 * inside the window near its edges; it grows out of the thumbnail (transform +
 * opacity only) and never takes the pointer. z-[45]: over the side panel, also
 * as a full-screen sheet (z-40), under menus and the photo window (z-50).
 */
function ZoomPreview({ anchor, src }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const left = Math.max(EDGE, Math.min(anchor.left, window.innerWidth - PREVIEW_W - EDGE));
  const top = Math.max(
    EDGE,
    Math.min(anchor.top + anchor.height / 2 - PREVIEW_H / 2, window.innerHeight - PREVIEW_H - EDGE),
  );
  return createPortal(
    <span
      aria-hidden="true"
      data-zoom-preview
      style={{
        left,
        top,
        width: PREVIEW_W,
        height: PREVIEW_H,
        transformOrigin: `${anchor.left - left}px ${anchor.top + anchor.height / 2 - top}px`,
        transform: shown ? 'none' : `scale(${anchor.width / PREVIEW_W})`,
        opacity: shown ? 1 : 0,
      }}
      className="pointer-events-none fixed z-[45] overflow-hidden border border-primary/10 bg-surface shadow-floating transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none"
    >
      <img src={src} alt="" className="h-full w-full object-cover" />
    </span>,
    document.body,
  );
}

/**
 * Where the preview is anchored, or null while it is hidden. It is pinned to
 * the window, so it goes as soon as anything scrolls or the window resizes.
 */
function useHoverAnchor() {
  const [anchor, setAnchor] = useState(null);
  useEffect(() => {
    if (!anchor) return undefined;
    const hide = () => setAnchor(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [anchor]);
  return {
    anchor,
    hide: () => setAnchor(null),
    hover: {
      onMouseEnter: (e) => setAnchor(e.currentTarget.getBoundingClientRect()),
      onMouseLeave: () => setAnchor(null),
    },
  };
}

/**
 * A thumbnail that only grows under the pointer: for places where the click
 * already does something else (a list row is the link to its product).
 * `photo` is the stored path; without one, `children` stay as they are.
 */
export function HoverZoom({ photo, className = '', children }) {
  const { anchor, hover } = useHoverAnchor();
  if (!photo) return children;
  return (
    <span {...hover} className={className}>
      {children}
      {anchor && <ZoomPreview anchor={anchor} src={resolveImage(photo, 400)} />}
    </span>
  );
}

/**
 * A thumbnail that grows under the pointer and opens all of `photos` in
 * PhotoViewer on a click. `label` names the product for the button
 * («Открыть фото M-05»), `title` captions the window. No `title` attribute on
 * the button: its tooltip would sit on top of the preview.
 */
export function PhotoZoomButton({ photos, label, title, className = '', children }) {
  const [open, setOpen] = useState(false);
  const { anchor, hide, hover } = useHoverAnchor();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          hide();
          setOpen(true);
        }}
        {...hover}
        aria-label={`Открыть фото ${label}`}
        className={`cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${className}`}
      >
        {children}
      </button>
      {anchor && !open && <ZoomPreview anchor={anchor} src={resolveImage(photos[0], 400)} />}
      {open && <PhotoViewer photos={photos} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}
