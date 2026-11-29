import React from 'react';
import { Segmented } from './Controls.jsx';
import { InstitutionTable, Stats, concentrationNote } from './Panel.jsx';
import { RADII } from '../../utils/radius.js';
import { formatCount, formatThousands } from '../../utils/depositMarket.js';

/**
 * Radius markets: the institutions with offices within 5, 10 or 25 miles of
 * a point on the map, ranked by their deposits there. The point is placed by
 * clicking the map; the link keeps it.
 */
export default function RadiusPanel({
  radius, onRadius, point, result, status, onClose, tableProps, entity, excluding,
}) {
  return (
    <div className="dm-tool-panel">
      <h2 className="dm-title" tabIndex={-1}>
        {point && result ? `Within ${radius} miles` : 'Radius market'}
      </h2>
      <p className="dm-subtitle">
        {point && result?.place ? `Of a point in ${result.place} · ` : ''}
        Ranked by {entity === 'bank' ? 'bank' : 'holding company'}
      </p>

      <div className="dm-radius-row">
        <Segmented
          label="Radius"
          options={RADII.map((r) => ({ value: r, label: `${r} miles`, short: `${r} mi` }))}
          value={radius}
          onChange={onRadius}
        />
        <span className="dm-radius-hint">{point ? 'Click the map to move the point' : ''}</span>
      </div>

      {!point ? (
        <p className="dm-empty dm-radius-start">
          Click anywhere on the map to rank the institutions with offices within {radius} miles of that point.
          Zoom in first to place it precisely. From the keyboard, move to an area with the arrow keys and press
          Enter to place it at the area’s center.
        </p>
      ) : status === 'error' ? (
        <p className="dm-empty">There are no offices near enough to that point to place it. Try a point nearer a town.</p>
      ) : !result ? (
        <p className="dm-empty">Finding the offices within {radius} miles…</p>
      ) : !result.offices ? (
        <p className="dm-empty">No FDIC-insured offices within {radius} miles of this point.</p>
      ) : (
        <>
          <Stats items={[
            { label: 'Deposits', value: formatThousands(result.deposits) },
            { label: 'Offices', value: formatCount(result.offices) },
            { label: entity === 'bank' ? 'Banks' : 'Holding cos.', value: formatCount(result.n) },
            { label: 'HHI', value: result.hhi == null ? '–' : formatCount(Math.round(result.hhi)), note: concentrationNote(result.hhi) },
          ]} />
          <p className="dm-merger-rule">
            Counts every office whose location is within {radius} miles in a straight line, across county and state
            lines{excluding ? ', except single-office deposit concentrations, which are left out' : ''}. Shares are of
            the deposits held in those offices.
          </p>
          <InstitutionTable {...tableProps} />
        </>
      )}
    </div>
  );
}
