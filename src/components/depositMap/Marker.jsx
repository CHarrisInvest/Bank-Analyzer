import React, { useEffect, useId, useRef, useState } from 'react';
import { MARKERS, markerStyle } from './metrics.js';

/** A branch marker as the legend and panel show it: a dot, square or diamond. */
export function Marker({ color, shape = 'circle', className = '' }) {
  return <i className={`dm-marker dm-marker-${shape} ${className}`} style={{ background: color }} aria-hidden="true" />;
}

/**
 * A selected institution's marker, which opens a row of choices beneath it.
 * Choosing one another institution has trades the two. Renders the button and,
 * when open, the row as siblings, so the parent row wraps it onto a line of
 * its own.
 */
export function MarkerPicker({ marker, shade, name, usedBy, onPick }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const id = useId();

  // Close on Escape or a click elsewhere
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } };
    const onDown = (e) => { if (wrap.current && !wrap.current.parentElement.contains(e.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        ref={wrap}
        className="dm-marker-btn"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${name}: ${marker.name}. Change`}
        title="Change color"
        onClick={() => setOpen((o) => !o)}
      >
        <Marker color={marker.color} shape={marker.shape} />
      </button>
      {open && (
        <div className="dm-swatches" id={id} role="group" aria-label={`Markers for ${name}`}>
          {MARKERS.map((m) => {
            const s = markerStyle(m.key, shade);
            const other = usedBy.get(m.key);
            const current = m.key === marker.key;
            return (
              <button
                key={m.key}
                type="button"
                className={`dm-swatch${current ? ' is-current' : ''}`}
                aria-pressed={current}
                aria-label={`${s.name}${other ? ` (trade with ${other})` : ''}`}
                title={`${s.name}${other ? ` · trade with ${other}` : ''}`}
                onClick={() => { onPick(m.key); setOpen(false); }}
              >
                <Marker color={s.color} shape={s.shape} />
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
