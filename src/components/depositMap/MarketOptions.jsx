import React, { useState } from 'react';
import { Toggle } from './Controls.jsx';
import { FILTER_SCHEMES, SCHEMES } from '../../utils/marketAdjust.js';
import { formatShare, formatThousands } from '../../utils/depositMarket.js';

const EXCL_TITLE = 'Leave out offices that each hold at least half of a large bank’s deposits (online, card, brokerage and trust banks, and some head offices), and work out shares, ranks and HHI without them';

/**
 * What the ranking counts: one class of institution only (charter, size,
 * specialization or de novo), and whether single-office deposit
 * concentrations are left out. When either is on, a note says what it does;
 * the exclusion's note can list every office it leaves out.
 */
export default function MarketOptions({
  filter, onFilter, filterLabel, entity, excl, onExcl, excluded, rule, usDeposits, banks,
}) {
  const [listOpen, setListOpen] = useState(false);
  const total = (excluded || []).reduce((t, x) => t + x.deposits, 0);
  const minBank = `$${Math.round((rule?.minBankDeposits || 10_000_000) / 1e6)} billion`;
  const minShare = rule ? `${Math.round(rule.minShare * 100)}%` : '50%';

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
        {excluded?.length > 0 && (
          <Toggle small label="Exclude single-office deposit concentrations" pressed={excl} onChange={onExcl} title={EXCL_TITLE} />
        )}
      </div>

      {filter && (
        <p className="dm-options-note">
          Listing {filterLabel} only, ranked among all institutions here. The map shows the share of each market
          they hold.
          {entity === 'parent' && ' A holding company is classed by its largest bank and sized by its banks’ combined assets.'}
          {' '}<button type="button" className="dm-link-btn" onClick={() => onFilter('')}>Show all</button>
        </p>
      )}

      {excl && excluded?.length > 0 && (
        <div className="dm-options-note dm-excl-note">
          <p>
            Leaving out {excluded.length} offices that each hold at least {minShare} of the deposits of a bank with{' '}
            {minBank} or more ({formatThousands(total)}
            {usDeposits ? `, ${formatShare(total / usDeposits)} of U.S. deposits` : ''}), mostly online, card,
            brokerage and trust banks. Their other offices still count. Figures that change are marked{' '}
            <span className="dm-excl-mark dm-excl-mark-inline" aria-hidden="true">
              <svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.6" /><path d="M2.8 9.2l6.4-6.4" /></svg>
            </span>.
            {' '}
            <button type="button" className="dm-link-btn" aria-expanded={listOpen} onClick={() => setListOpen((o) => !o)}>
              {listOpen ? 'Hide the offices' : `Show the ${excluded.length} offices`}
            </button>
          </p>
          {listOpen && (
            <div className="dm-table-scroll">
              <table className="dm-table dm-table-compact dm-excl-table">
                <thead>
                  <tr>
                    <th scope="col">Bank</th>
                    <th scope="col">Office</th>
                    <th scope="col" className="is-num">Deposits</th>
                    <th scope="col" className="is-num" title="The office’s share of its bank’s deposits">Of bank</th>
                  </tr>
                </thead>
                <tbody>
                  {excluded.map((x) => (
                    <tr key={`${x.bank}-${x.county}-${x.deposits}`}>
                      <td>{banks?.[x.bank]?.name}</td>
                      <td>{x.city}, {x.st}</td>
                      <td className="is-num">{formatThousands(x.deposits)}</td>
                      <td className="is-num">{Math.round(x.shareOfBank * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
