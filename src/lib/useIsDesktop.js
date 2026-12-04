import { useEffect, useState } from 'react';

// A computer: a mouse (or trackpad) and room for a form beside nothing else.
// Width alone would take a tablet held sideways for one; the pointer alone
// would take a phone with a mouse plugged in. Read live, so a window dragged
// narrower switches with it.
const MIN_WIDTH = 768;
const FINE_POINTER = '(hover: hover) and (pointer: fine)';

export function isDesktop() {
  if (typeof window === 'undefined') return false;
  return window.innerWidth >= MIN_WIDTH && Boolean(window.matchMedia?.(FINE_POINTER).matches);
}

export function useIsDesktop() {
  const [desktop, setDesktop] = useState(isDesktop);

  useEffect(() => {
    const update = () => setDesktop(isDesktop());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return desktop;
}
