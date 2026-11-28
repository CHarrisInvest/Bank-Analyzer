import React from 'react';
import { METRICS, METRIC_ORDER, NO_DATA, NON_METRO } from './metrics.js';
import { Toggle } from './Controls.jsx';

/**
 * Stepped legend for the choropleth. Each class is a swatch; the break values
 * sit on the boundaries between swatches. With institutions selected, the
 * metric picker gives way to their names (each with its branch-dot color and
 * a way to take it off the map). When office dots are on the map, a key says
 * what each dot is, and with institutions selected a switch shows or hides
 * every other institution's offices.
 */
export default function Legend({
  title,
  ramp,
  breaks,
  format,
  metric,
  onMetric,
  selection,
  onRemove,
  onClearSelection,
  showNonMetro,
  dotKeys,
  othersToggle,
}) {
  const selecting = selection?.length > 0;
  const one = selection?.length === 1 ? selection[0] : null;
  return (
    <div className="dm-legend">
      <div className="dm-legend-head">
        {one && (
          <>
            <span className="dm-legend-title">
              <span className="dm-legend-focus">{one.name}</span>
              <span className="dm-legend-sub">share of deposits</span>
            </span>
            <button type="button" className="dm-legend-clear" onClick={onClearSelection} aria-label={`Stop showing ${one.name}`}>
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
            </button>
          </>
        )}
        {selecting && !one && (
          <>
            <span className="dm-legend-title">
              <span className="dm-legend-focus">Combined share of deposits</span>
            </span>
            <button type="button" className="dm-legend-clear" onClick={onClearSelection} aria-label="Stop showing these institutions">
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
            </button>
          </>
        )}
        {!selecting && (
          <label className="dm-legend-metric">
            <span className="dm-visually-hidden">Shade the map by</span>
            <select value={metric} onChange={(e) => onMetric(e.target.value)}>
              {METRIC_ORDER.map((m) => (
                <option key={m} value={m}>{METRICS[m].legend}</option>
              ))}
            </select>
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" /></svg>
          </label>
        )}
        {!selecting && <span className="dm-visually-hidden">{title}</span>}
      </div>
      {selecting && !one && (
        <ul className="dm-legend-sel">
          {selection.map((s) => (
            <li key={s.id}>
              <i style={{ background: s.color }} className="dm-key-dot" aria-hidden="true" />
              <span>{s.name}</span>
              <button type="button" onClick={() => onRemove(s.id)} aria-label={`Take ${s.name} off the map`}>
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="dm-legend-scale">
        <div className="dm-legend-swatches">
          {ramp.map((c, i) => <span key={c} style={{ background: c }} data-i={i} />)}
        </div>
        <div className="dm-legend-ticks">
          {breaks.map((b, i) => (
            <span key={`${b}-${i}`} style={{ left: `${((i + 1) / ramp.length) * 100}%` }}>{format(b)}</span>
          ))}
        </div>
      </div>
      <div className="dm-legend-keys">
        <span><i style={{ background: NO_DATA }} />{selecting ? 'No offices' : 'No FDIC-insured offices'}</span>
        {showNonMetro && !selecting && <span><i style={{ background: NON_METRO }} className="dm-key-outline" />Outside metro areas</span>}
        {dotKeys?.map((k) => <span key={k.label}><i style={{ background: k.color }} className="dm-key-dot" />{k.label}</span>)}
        {othersToggle && (
          <Toggle
            small
            label={<><i style={{ background: othersToggle.color }} className="dm-key-dot" />Other branches</>}
            pressed={othersToggle.on}
            onChange={othersToggle.onChange}
            title={othersToggle.on ? 'Hide other institutions’ branches' : 'Show other institutions’ branches'}
          />
        )}
      </div>
    </div>
  );
}
