import React from 'react';
import { METRICS, METRIC_ORDER } from './metrics.js';
import { LOCK_TITLE, Toggle } from './Controls.jsx';
import { Marker, MarkerPicker } from './Marker.jsx';

/**
 * Stepped legend for the choropleth. Each class is a swatch; the break values
 * sit on the boundaries between swatches. With institutions selected, the
 * metric picker gives way to their names (each with its branch marker, which
 * can be changed once two or more are selected, and a way to take it off the
 * map). When office dots are on the map, a key says what each dot is, and
 * with institutions selected a switch shows or hides every other
 * institution's offices. With shading off there is no scale. Over a whole
 * state or the nation, a hint says to zoom in before the dots can be
 * pointed at. With a filter, the scale is the share of each market its class
 * holds; branches can be colored by class; a note says when single-office
 * concentrations are left out.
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
  onPickColor,
  onPickShape,
  shade,
  theme,
  showNonMetro,
  dotKeys,
  othersToggle,
  lockToggle,
  hint,
  groupTitle,
  selectionTitle,
  colorBy,
  excluding,
}) {
  const locked = !!lockToggle?.on;
  const selecting = selection?.length > 0;
  const one = selection?.length === 1 ? selection[0] : null;
  const usedBy = (id, field) => new Map(selection.filter((s) => s.id !== id).map((s) => [s.marker[field], s.name]));
  return (
    <div className="dm-legend">
      <div className="dm-legend-head">
        {one && (
          <>
            <span className="dm-legend-title">
              <span className="dm-legend-focus">{one.name}</span>
              <span className="dm-legend-sub">{ramp ? 'share of deposits' : 'shading off'}</span>
            </span>
            {!locked && (
              <button type="button" className="dm-legend-clear" onClick={onClearSelection} aria-label={`Remove ${one.name} from the map`} title="Remove">
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
              </button>
            )}
          </>
        )}
        {selecting && !one && (
          <>
            <span className="dm-legend-title">
              <span className="dm-legend-focus">{ramp ? selectionTitle || 'Combined share of deposits' : 'Selected institutions'}</span>
            </span>
            {!locked && (
              <button type="button" className="dm-legend-clear" onClick={onClearSelection} aria-label="Remove all from the map" title="Remove all">
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
              </button>
            )}
          </>
        )}
        {!selecting && !ramp && (
          <span className="dm-legend-title">
            <span className="dm-legend-focus">Shading off</span>
          </span>
        )}
        {!selecting && ramp && groupTitle && (
          <span className="dm-legend-title">
            <span className="dm-legend-focus">{groupTitle}</span>
          </span>
        )}
        {!selecting && ramp && !groupTitle && (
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
              <MarkerPicker
                marker={s.marker}
                shade={shade}
                name={s.name}
                shapeUsedBy={usedBy(s.id, 'shapeKey')}
                colorUsedBy={usedBy(s.id, 'colorKey')}
                onPickShape={(key) => onPickShape(s.id, key)}
                onPickColor={(key) => onPickColor(s.id, key)}
              />
              <span>{s.name}</span>
              {!locked && (
                <button type="button" className="dm-legend-remove" onClick={() => onRemove(s.id)} aria-label={`Remove ${s.name} from the map`} title="Remove">
                  <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {ramp && (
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
      )}
      <div className="dm-legend-keys">
        {ramp && (
          <span><i style={{ background: theme.noData }} className="dm-key-outline" />{selecting ? 'No offices' : 'No FDIC-insured offices'}</span>
        )}
        {ramp && showNonMetro && !selecting && (
          <span><i style={{ background: theme.nonMetro }} className="dm-key-outline" />Outside metro areas</span>
        )}
        {colorBy && (
          <label className="dm-legend-color">
            <span>Color branches by</span>
            <select value={colorBy.value || ''} onChange={(e) => colorBy.onChange(e.target.value || null)}>
              <option value="">None</option>
              {colorBy.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        )}
        {dotKeys?.map((k) => <span key={k.label}><Marker marker={k.marker} color={k.color} />{k.label}</span>)}
        {othersToggle && (
          <Toggle
            small
            label={<><Marker color={othersToggle.color} />Other branches</>}
            pressed={othersToggle.on}
            onChange={othersToggle.onChange}
            title={othersToggle.on ? 'Hide other institutions’ branches' : 'Show other institutions’ branches'}
          />
        )}
        {lockToggle && (
          <Toggle small label="Lock selections" pressed={lockToggle.on} onChange={lockToggle.onChange} title={LOCK_TITLE} />
        )}
        {excluding && <span className="dm-legend-note">Single-office concentrations left out</span>}
        {hint && (
          <span className="dm-legend-hint">
            <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14M7 5v4M5 7h4" /></svg>
            {hint}
          </span>
        )}
      </div>
    </div>
  );
}
