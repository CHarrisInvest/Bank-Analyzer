import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

/** A row of mutually exclusive buttons (radio semantics). */
export function Segmented({ label, options, value, onChange, className = '' }) {
  return (
    <div className={`dm-seg ${className}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'is-active' : ''}
          onClick={() => value !== o.value && onChange(o.value)}
          title={o.title}
        >
          <span className="dm-seg-long">{o.label}</span>
          {o.short && <span className="dm-seg-short" aria-hidden="true">{o.short}</span>}
        </button>
      ))}
    </div>
  );
}

/** What locking selections does, for the lock switches' tooltips */
export const LOCK_TITLE = 'Keep the institutions on the map as they are: clicks on branches, checkboxes and names won’t add or remove any';

/** An on/off switch with a visible label (button with aria-pressed). */
export function Toggle({ label, pressed, onChange, title, small = false }) {
  return (
    <button
      type="button"
      className={`dm-toggle${small ? ' dm-toggle-sm' : ''}${pressed ? ' is-on' : ''}`}
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
      title={title}
    >
      <span className="dm-toggle-track" aria-hidden="true"><span className="dm-toggle-knob" /></span>
      {label}
    </button>
  );
}

const normalize = (s) => String(s || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '') // Añasco finds Anasco and the reverse
  .replace(/\s+/g, ' ')
  .toLowerCase();

function score(name, q) {
  const n = normalize(name);
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  const i = n.indexOf(` ${q}`);
  if (i >= 0) return 2 + i / 1000;
  const j = n.indexOf(q);
  if (j >= 0) return 3 + j / 1000;
  return -1;
}

/**
 * How well an item matches: by name, or by its BankSift ticker (exactly, the
 * best match of all, or by its start). A one-letter query only finds a
 * ticker of that one letter.
 */
function scoreItem(item, q) {
  let best = q.length >= 2 ? score(item.name, q) : -1;
  for (const alias of item.aliases || []) {
    const s = q.length >= 2 ? score(alias, q) : -1;
    if (s >= 0 && (best < 0 || s < best)) best = s;
  }
  for (const t of item.tickers || []) {
    const n = t.toLowerCase();
    const s = n === q ? 0 : q.length >= 2 && n.startsWith(q) ? 1.5 : -1;
    if (s >= 0 && (best < 0 || s < best)) best = s;
  }
  return best;
}

/**
 * Find a place or an institution. Places cover states, metro areas and
 * counties; institutions follow the bank / holding company toggle, and
 * those listed on BankSift can also be found by ticker.
 */
export function SearchBox({ places, institutions, institutionLabel, onPick, onOpen, placeholder }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listId = useId();

  const results = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return [];
    const rank = (items, limit) => items
      .map((item) => ({ item, s: scoreItem(item, q) }))
      .filter((r) => r.s >= 0)
      .sort((a, b) => a.s - b.s || (b.item.weight || 0) - (a.item.weight || 0))
      .slice(0, limit)
      .map((r) => r.item);
    return [
      ...rank(places, 6).map((p) => ({ ...p, group: 'Places' })),
      ...rank(institutions, 6).map((p) => ({ ...p, group: institutionLabel })),
    ];
  }, [query, places, institutions, institutionLabel]);

  useEffect(() => { setActive(0); }, [query]);

  const pick = (r) => {
    onPick(r);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]); }
    else if (e.key === 'Escape') { setQuery(''); setOpen(false); }
  };

  let lastGroup = null;
  return (
    <div className="dm-search">
      <svg className="dm-search-icon" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" />
      </svg>
      <input
        ref={inputRef}
        type="search"
        value={query}
        placeholder={placeholder || 'Place, bank or ticker'}
        aria-label={placeholder ? `${placeholder}: find an institution by name or ticker` : 'Find a state, metro area, county, institution or ticker'}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => { setOpen(true); onOpen?.(); }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
      />
      {open && results.length > 0 && (
        <ul className="dm-search-results" id={listId} role="listbox">
          {results.map((r, i) => {
            const header = r.group !== lastGroup ? r.group : null;
            lastGroup = r.group;
            return (
              <React.Fragment key={`${r.type}:${r.id}`}>
                {header && <li className="dm-search-group" role="presentation">{header}</li>}
                <li
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={i === active ? 'is-active' : ''}
                  onMouseDown={(e) => { e.preventDefault(); pick(r); }}
                  onMouseEnter={() => setActive(i)}
                >
                  <span className="dm-search-name">{r.name}</span>
                  {r.tickers?.length > 0 && <span className="dm-search-ticker">{r.tickers.join(' · ')}</span>}
                  <span className="dm-search-meta">{r.meta}</span>
                </li>
              </React.Fragment>
            );
          })}
        </ul>
      )}
    </div>
  );
}
