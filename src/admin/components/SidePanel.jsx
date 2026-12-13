import { useEffect, useRef } from 'react';

/**
 * The frame the catalog opens a product or a category's settings in.
 *
 * Wide screens (`sheet` off): a column beside the list, held in view while the
 * page scrolls, so the list stays in reach — another product is one click
 * away, and the panel shows the one being edited without hiding which it is.
 * Narrower screens (`sheet` on): the whole screen, as a dialog, since there is
 * no room beside the list.
 *
 * `header` stays put, `children` scroll, `footer` stays at the bottom.
 *
 * The column also closes on a click on empty space outside it (`closeOnOutside`,
 * off for the full-page view, which has no outside). Not on a click on anything
 * that does something of its own — another row of the list opens that product,
 * «Сохранить» saves — and not while a menu or a modal is open: that click
 * belongs to them. Both the press and the release must be outside, so selecting
 * text from inside the panel and letting go beside it keeps it open.
 */
const ACTIVE =
  'a, button, input, select, textarea, label, summary, [role="button"], [role="switch"], [role="tab"], [contenteditable="true"]';

export default function SidePanel({
  sheet,
  labelledBy,
  onClose,
  header,
  footer,
  children,
  closeOnOutside = true,
}) {
  const ref = useRef(null);
  const asideRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (sheet || !closeOnOutside) return undefined;
    const isEmptyOutside = (target) =>
      target instanceof Element &&
      target.isConnected &&
      !asideRef.current?.contains(target) &&
      !target.closest(ACTIVE) &&
      !document.querySelector('[role="menu"], [aria-modal="true"]');
    let downOutside = false;
    const onDown = (e) => {
      downOutside = e.button === 0 && isEmptyOutside(e.target);
    };
    const onClick = (e) => {
      if (downOutside && e.button === 0 && isEmptyOutside(e.target)) closeRef.current();
      downOutside = false;
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('click', onClick);
    };
  }, [sheet, closeOnOutside]);

  useEffect(() => {
    if (!sheet) return undefined;
    ref.current?.focus();
    // The page behind a full-screen sheet must not scroll along with it.
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [sheet]);

  const body = (
    <>
      <div className="shrink-0 border-b border-primary/15">{header}</div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {footer && <div className="shrink-0 border-t border-primary/15">{footer}</div>}
    </>
  );

  if (!sheet) {
    return (
      <aside
        ref={asideRef}
        aria-labelledby={labelledBy}
        className="sticky top-24 flex max-h-[calc(100vh-7rem)] flex-col border border-primary/15 bg-background shadow-floating"
      >
        {body}
      </aside>
    );
  }

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      tabIndex={-1}
      onKeyDown={(e) => {
        // Escape belongs to an open "⋯" menu or photo window first, if any.
        if (e.key === 'Escape' && !ref.current?.querySelector('[role="menu"], [aria-modal="true"]'))
          onClose();
      }}
      className="fixed inset-0 z-40 flex flex-col bg-background outline-none"
    >
      {body}
    </div>
  );
}
