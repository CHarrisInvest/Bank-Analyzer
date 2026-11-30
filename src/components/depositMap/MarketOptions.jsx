import React from 'react';
import { FILTER_SCHEMES, SCHEMES } from '../../utils/marketAdjust.js';

/**
 * What the ranking counts: one class of institution only (charter, size,
 * specialization or de novo). When a class is picked, a note says what it does.
 */
export default function MarketOptions({ filter, onFilter, filterLabel, entity }) {
  return (
    <div className="dm-options">
      <div className="dm-options-row">
        <label className="dm-option-select">
          <span>Show</span>
          <select value={filter || ''} onChange={(e) => onFilter(e.target.value)} aria-label="Which institutions to show">
            <option value="">All institutions</option>
            {FILTER_SCHEMES.map((scheme) => (
              <optgroup key={scheme} label={SCHEMES[scheme].label}>
                {(scheme === 'denovo' ? SCHEMES[scheme].classes.slice(0, 1) : SCHEMES[scheme].classes).map((c) => (
                  <option key={c.key} value={`${scheme}-${c.key}`}>{c.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      {filter && (
        <p className="dm-options-note">
          Listing {filterLabel} only, ranked among all institutions here. The map shows the share of each market
          they hold.
          {entity === 'parent' && ' A holding company is classed by its largest bank and sized by its banks’ combined assets.'}
          {' '}<button type="button" className="dm-link-btn" onClick={() => onFilter('')}>Show all</button>
        </p>
      )}
    </div>
  );
}
