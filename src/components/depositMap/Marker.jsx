import React, { useEffect, useId, useRef, useState } from 'react';
import { COLOR_BY_KEY, COLOR_PICKER_ORDER, SHAPES, markerFor } from './metrics.js';

/**
 * A branch marker as the legend, panel and tooltips show it: the same shape
 * and colors the map draws (see metrics.js).
 */
export function Marker({ marker, color, className = '' }) {
  if (!marker) {
    // A plain dot, for ordinary branches
    return <i className={`dm-marker ${className}`} style={{ background: color }} aria-hidden="true" />;
  }
  return (
    <svg className={`dm-marker-svg ${className}`} viewBox="-1.35 -1.35 2.7 2.7" aria-hidden="true">
      <path d={marker.d} fill={marker.color} stroke={marker.edge} strokeWidth="0.22" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * A selected institution's marker, which opens its shape and color choices
 * beneath it. Choosing one another institution has trades the two. Renders
 * the button and, when open, the choices as siblings, so the parent row
 * wraps them onto a line of their own.
 */
export function MarkerPicker({ marker, shade, name, shapeUsedBy, colorUsedBy, onPickShape, onPickColor }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const id = useId();

  // Close on Escape or a click elsewhere
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); btn.current?.focus(); } };
    const onDown = (e) => { if (btn.current && !btn.current.parentElement.contains(e.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const trade = (other) => (other ? ` (trade with ${other})` : '');
  return (
    <>
      <button
        type="button"
        ref={btn}
        className="dm-marker-btn"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${name}: ${marker.name}. Change`}
        title="Change shape or color"
        onClick={() => setOpen((o) => !o)}
      >
        <Marker marker={marker} />
      </button>
      {open && (
        <div className="dm-picker" id={id}>
          <div className="dm-picker-row" role="group" aria-label={`Shape for ${name}`}>
            <span className="dm-picker-label" aria-hidden="true">Shape</span>
            <div className="dm-picker-options">
            {SHAPES.map((sh) => {
              const current = sh.key === marker.shapeKey;
              const other = shapeUsedBy.get(sh.key);
              return (
                <button
                  key={sh.key}
                  type="button"
                  className={`dm-swatch${current ? ' is-current' : ''}`}
                  aria-pressed={current}
                  aria-label={`${sh.name}${trade(other)}`}
                  title={`${sh.name}${trade(other)}`}
                  onClick={() => onPickShape(sh.key)}
                >
                  <Marker marker={markerFor(marker.colorKey, sh.key, shade)} />
                </button>
              );
            })}
            </div>
          </div>
          {shade === 'gray' ? (
            <p className="dm-picker-note">Colors are off in grayscale; shapes tell institutions apart.</p>
          ) : (
            <div className="dm-picker-row" role="group" aria-label={`Color for ${name}`}>
              <span className="dm-picker-label" aria-hidden="true">Color</span>
              <div className="dm-picker-options">
              {COLOR_PICKER_ORDER.map((key) => {
                const c = COLOR_BY_KEY.get(key);
                const current = key === marker.colorKey;
                const other = colorUsedBy.get(key);
                return (
                  <button
                    key={key}
                    type="button"
                    className={`dm-swatch${current ? ' is-current' : ''}`}
                    aria-pressed={current}
                    aria-label={`${c.name}${trade(other)}`}
                    title={`${c.name}${trade(other)}`}
                    onClick={() => onPickColor(key)}
                  >
                    <Marker marker={markerFor(key, marker.shapeKey, shade)} />
                  </button>
                );
              })}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
