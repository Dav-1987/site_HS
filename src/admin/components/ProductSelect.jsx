import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { INPUT, INPUT_BASE, LABEL } from '../ui.js';
import { productOptionLabel } from '../productLabel.js';
import { matchesSearch } from '../catalogView.js';

// The list's max-h-80 (20rem at the admin's 16px root), in px.
const LIST_HEIGHT = 320;

// One product out of the whole catalog, found by typing. A native <select>
// showed all 120-odd rows at once, and most of them begin with the same
// "Tocador | Blanco con espejo y bombillas…": finding L-22 meant reading the
// list. Here the field is the search box — "l-22", "estant", "doble cajonera"
// narrow it the way the catalog search does (same matcher, accents ignored).
//
// The ARIA 1.2 combobox: focus stays in the input, the arrows move through the
// list, Enter takes the row, Escape leaves the choice as it was.
//
// `products` are `{ id, name, reference, categoryName, hidden }`, the shape
// useCatalogEditor builds for every picker.
//
// Also an "add" control (`value` left empty): the related-products list and the
// article toolbar take the pick, and the field is empty again for the next one —
// `placeholder` then says what a pick does. `hideLabel` keeps `label` for screen
// readers only, where the field sits under a heading of its own or in a toolbar.
export default function ProductSelect({
  label,
  value,
  onChange,
  products,
  placeholder = '— выберите товар —',
  hideLabel = false,
  disabled = false,
  className = '',
}) {
  // null — closed, the field shows the choice; a string — what is typed so far.
  const [query, setQuery] = useState(null);
  const [active, setActive] = useState(0);
  const listId = useId();
  const open = query !== null;

  const selected = products.find((p) => p.id === value);
  // A product deleted since it was chosen still has its id written down; say
  // so rather than show an empty field that looks like nothing was chosen.
  // Article number first: a long name runs past the end of the field, and the
  // number is the part that tells two "Tocador | Blanco con espejo…" apart.
  const selectedLabel = selected
    ? productOptionLabel({
        ...selected,
        name: [selected.reference, selected.name].filter(Boolean).join(' · '),
        reference: '',
      })
    : value
      ? `${value} (удалён?)`
      : '';
  const rows = open ? products.filter((p) => matchesSearch(p, query)) : [];
  const optionId = (i) => `${listId}-${i}`;

  const show = () => {
    if (open) return;
    setQuery('');
    // Opens on the current choice, so the rows around it are the ones in view.
    setActive(
      Math.max(
        0,
        products.findIndex((p) => p.id === value),
      ),
    );
  };
  const close = () => setQuery(null);
  const pick = (p) => {
    if (p.id !== value) onChange(p.id);
    close();
  };

  // Where the list opens. A field near the bottom of the side panel (the
  // «Похожие» tab is short) had its list cut off by the panel's edge after one
  // row, so it opens upwards when the box it scrolls in has more room above.
  // Measured once per opening, before paint: the field doesn't move meanwhile.
  const wrapRef = useRef(null);
  const [up, setUp] = useState(false);
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!open || !wrap) return;
    const field = wrap.getBoundingClientRect();
    let top = 0;
    let bottom = window.innerHeight;
    for (let el = wrap.parentElement; el; el = el.parentElement) {
      if (/(auto|scroll|hidden)/.test(getComputedStyle(el).overflowY)) {
        const box = el.getBoundingClientRect();
        top = Math.max(top, box.top);
        bottom = Math.min(bottom, box.bottom);
        break;
      }
    }
    const below = bottom - field.bottom;
    const above = field.top - top;
    setUp(below < LIST_HEIGHT && above > below);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
    // optionId is derived from listId, which never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active]);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return show();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => Math.min(Math.max(i + step, 0), Math.max(rows.length - 1, 0)));
    } else if (e.key === 'Enter' && open) {
      // Inside a form, Enter would otherwise submit it with the old choice.
      e.preventDefault();
      if (rows[active]) pick(rows[active]);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <label className="block">
        <span className={hideLabel ? 'sr-only' : LABEL}>{label}</span>
        <input
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && rows[active] ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          className={hideLabel ? INPUT_BASE : INPUT}
          disabled={disabled}
          value={open ? query : selectedLabel}
          placeholder={open ? 'Название или артикул: «L-22», «estantería»…' : placeholder}
          onFocus={show}
          onClick={show}
          onBlur={close}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
      </label>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          // z-10: over the fields next to it inside the panel. max-h-80 is
          // LIST_HEIGHT, the room the opening direction is decided by.
          className={`absolute inset-x-0 z-10 max-h-80 overflow-y-auto border border-primary/15 bg-background py-1 shadow-floating ${
            up ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {rows.map((p, i) => (
            <li
              key={p.id}
              id={optionId(i)}
              role="option"
              aria-selected={p.id === value}
              // mousedown would blur the input first and close the list under
              // the pointer before the click lands.
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(p)}
              // Read out as the one line the other pickers use; laid out in
              // columns, because in the narrow side panel a long name wraps and
              // took the article number with it ("L-" / "02"). The number is
              // what the owner scans for, so it gets a column of its own.
              aria-label={productOptionLabel(p)}
              className={`flex min-h-11 cursor-pointer items-baseline gap-2 px-3 py-2 text-base text-primary sm:min-h-0 sm:text-sm ${
                i === active ? 'bg-surface' : ''
              }`}
            >
              <span className="w-3 shrink-0 text-accent-text" aria-hidden="true">
                {p.id === value ? '✓' : ''}
              </span>
              <span className="w-16 shrink-0 whitespace-nowrap font-medium">{p.reference}</span>
              <span className="min-w-0 flex-1">
                <span className="block">{p.name}</span>
                <span className="block text-xs text-primary/75">
                  {p.categoryName}
                  {p.hidden && <span className="text-accent-text"> · скрыт</span>}
                </span>
              </span>
            </li>
          ))}
          {rows.length === 0 && (
            <li className="px-3 py-2 text-sm text-primary/75">Ничего не нашлось</li>
          )}
        </ul>
      )}
    </div>
  );
}
