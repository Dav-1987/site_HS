// The glyphs on a side panel's square header buttons (BTN_PANEL_ICON in
// ../ui.js) — the product's ↑ ↓ to the neighbouring product, the category's
// ↑ ↓ to move it, and both panels' ✕.

export function Chevron({ up }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <path
        d={up ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
    </svg>
  );
}

/** Arrows out to the corners — or, with `collapse`, back in from them. */
export function ExpandIcon({ collapse = false }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <path
        d={
          collapse
            ? 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7'
            : 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7'
        }
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
