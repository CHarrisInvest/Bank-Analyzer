import React from 'react';
import { METRICS, METRIC_ORDER, NO_DATA, NON_METRO } from './metrics.js';
import { Toggle } from './Controls.jsx';

/**
 * Stepped legend for the choropleth. Each class is a swatch; the break values
 * sit on the boundaries between swatches. In footprint mode the metric picker
 * gives way to the institution's name and a way out. When office dots are on
 * the map, a key says what each dot is; with an institution in focus, a switch
 * shows or hides every other institution's offices.
 */
export default function Legend({
  title,
  ramp,
  breaks,
  format,
  metric,
  onMetric,
  focusName,
  onClearFocus,
  showNonMetro,
  dotKeys,
  othersToggle,
}) {
  return (
    <div className="dm-legend">
      <div className="dm-legend-head">
        {focusName ? (
          <>
            <span className="dm-legend-title">
              <span className="dm-legend-focus">{focusName}</span>
              <span className="dm-legend-sub">share of deposits</span>
            </span>
            <button type="button" className="dm-legend-clear" onClick={onClearFocus} aria-label={`Stop showing ${focusName}`}>
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
            </button>
          </>
        ) : (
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
        {!focusName && <span className="dm-visually-hidden">{title}</span>}
      </div>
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
        <span><i style={{ background: NO_DATA }} />{focusName ? 'No offices' : 'No FDIC-insured offices'}</span>
        {showNonMetro && !focusName && <span><i style={{ background: NON_METRO }} className="dm-key-outline" />Outside metro areas</span>}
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
