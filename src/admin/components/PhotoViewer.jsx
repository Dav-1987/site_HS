import { useEffect, useRef, useState } from 'react';
import { resolveImage } from '../../data/catalog.js';

/**
 * A product's photos, big, over the admin page: what the catalog list opens
 * when its thumbnail is clicked, to check a photo without opening the product.
 *
 * Not the site's Lightbox: that one speaks the shop's language (Spanish labels)
 * and pushes a history entry, which React's StrictMode in `npm run dev` pops
 * straight away. Here Esc, ✕ or a click beside the photo close it, ← / → and
 * ‹ › go through the photos. Focus moves into the dialog, stays in it, and goes
 * back to the thumbnail on close.
 */
export default function PhotoViewer({ photos, start = 0, title, onClose }) {
  const [index, setIndex] = useState(start);
  const ref = useRef(null);
  const multi = photos.length > 1;
  const go = (dir) => setIndex((i) => (i + dir + photos.length) % photos.length);

  // Read from the mount-only effect below without re-binding it.
  const live = useRef({});
  live.current = { multi, onClose, go };

  useEffect(() => {
    const opener = document.activeElement;
    const focusables = () => Array.from(ref.current?.querySelectorAll('button') ?? []);
    focusables()[0]?.focus();

    const onKey = (e) => {
      const { multi: m, onClose: close, go: step } = live.current;
      if (e.key === 'Escape') close();
      else if (m && e.key === 'ArrowRight') step(1);
      else if (m && e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'Tab') {
        const f = focusables();
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  const control =
    'flex items-center justify-center text-background/70 transition-colors hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={title ? `Фото: ${title}` : 'Фото товара'}
      onClick={onClose}
      // z-50: over the sticky header (z-30) and an open side panel (z-40).
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-primary/90 p-6"
    >
      <img
        src={resolveImage(photos[index], 2000)}
        alt={title || ''}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[82vh] max-w-[88vw] object-contain shadow-floating"
      />
      <p className="max-w-[88vw] truncate text-sm text-background/80">
        {title}
        {multi && (
          <span className="ml-3 tabular-nums text-background/60">
            {index + 1} / {photos.length}
          </span>
        )}
      </p>

      <button
        type="button"
        onClick={onClose}
        aria-label="Закрыть"
        className={`${control} absolute right-4 top-4 h-11 w-11 text-2xl`}
      >
        ✕
      </button>
      {multi && (
        <>
          <button
            type="button"
            aria-label="Предыдущее фото"
            onClick={(e) => {
              e.stopPropagation();
              go(-1);
            }}
            className={`${control} absolute left-3 top-1/2 h-14 w-12 -translate-y-1/2 text-4xl`}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Следующее фото"
            onClick={(e) => {
              e.stopPropagation();
              go(1);
            }}
            className={`${control} absolute right-3 top-1/2 h-14 w-12 -translate-y-1/2 text-4xl`}
          >
            ›
          </button>
        </>
      )}
    </div>
  );
}
