import React, { useEffect, useMemo, useState } from 'react';
import { Marker } from './Marker.jsx';
import { SearchBox } from './Controls.jsx';
import { Pager, SortHeader, downloadCsv } from './Panel.jsx';
import { SCREENS } from '../../utils/mergerScreen.js';
import { formatCount, formatShare, formatThousands, sortRows } from '../../utils/depositMarket.js';

const PAGE = 50;
export const LEVELS = [
  { key: 'county', label: 'Counties', single: 'County', one: 'county', many: 'counties' },
  { key: 'msa', label: 'Metro areas', single: 'Metro area', one: 'metro area', many: 'metro areas' },
  { key: 'state', label: 'States', single: 'State', one: 'state', many: 'states' },
];
const hhi = (v) => formatCount(Math.round(v));

/** The markets at one level where both institutions have offices, as the panel and the printout list them. */
export function mergerRows(result, level, areas, flaggedOnly) {
  const m = result?.levels[level];
  if (!m) return null;
  const list = [];
  for (const [code, r] of m) {
    const a = areas[level]?.get(code);
    if (!a) continue;
    if (flaggedOnly && !r.guidelines) continue;
    list.push({ key: a.key, level, code, name: a.name, ...r, screens: (r.guidelines ? 2 : 0) + (r.bank ? 1 : 0) });
  }
  return list;
}
const plural = (n, one, many) => `${formatCount(n)} ${n === 1 ? one : many}`;

/**
 * Indicative merger screen: two institutions (the first two on the map), and
 * every county, metro area and state where both have offices, with their
 * combined share and the market's HHI before and after. Markets are flagged
 * against the 2023 Merger Guidelines and the traditional bank screen.
 * Regulators apply those to Federal Reserve banking markets, which the map
 * doesn't use, so the panel says this is a screen, not a finding.
 */
export default function MergerPanel({
  pair, extra, result, areas, entity, institutions, onAdd, onRemove, onPickMarket, onClose, year, asOf, csvBase, levelsLoading,
  // The level, filter and sort are the page's, so its printout and picture list what the panel shows
  view: { level, flaggedOnly, sort }, setLevel, setFlaggedOnly, onSort,
}) {
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { setLimit(PAGE); }, [level, sort, flaggedOnly, result]);

  const counts = useMemo(() => {
    if (!result) return null;
    const out = {};
    for (const l of LEVELS) {
      const rows = result.levels[l.key];
      out[l.key] = rows ? {
        n: rows.size,
        guidelines: [...rows.values()].filter((r) => r.guidelines).length,
        bank: [...rows.values()].filter((r) => r.bank).length,
      } : null;
    }
    return out;
  }, [result]);

  const rows = useMemo(() => mergerRows(result, level, areas, flaggedOnly), [result, level, areas, flaggedOnly]);
  const sorted = useMemo(() => (rows ? sortRows(rows, sort.key, sort.dir) : []), [rows, sort]);

  const [A, B] = pair;
  const cols = [
    { key: 'name', label: LEVELS.find((l) => l.key === level).single, className: 'dm-col-name' },
    { key: 'share', label: 'Combined', num: true, title: 'The two institutions’ combined share of the market’s deposits' },
    { key: 'pre', label: 'HHI now', num: true },
    { key: 'post', label: 'After', num: true, title: 'HHI with the two combined' },
    { key: 'delta', label: 'Change', num: true },
    { key: 'screens', label: 'Screens', num: true, title: 'Screens the market exceeds' },
  ];

  const exportCsv = () => {
    downloadCsv(`merger-screen-${csvBase}-${level}.csv`,
      [cols[0].label, `${A.e.name} share (%)`, `${B.e.name} share (%)`, 'Combined share (%)', 'Market deposits ($000)',
        'HHI before', 'HHI after', 'Change in HHI', `Exceeds ${SCREENS.guidelines.label} screen`, `Exceeds ${SCREENS.bank.label}`],
      sorted.map((r) => [r.name, (r.shareA * 100).toFixed(2), (r.shareB * 100).toFixed(2), (r.share * 100).toFixed(2), r.deposits,
        Math.round(r.pre), Math.round(r.post), Math.round(r.delta), r.guidelines ? 'Yes' : 'No', r.bank ? 'Yes' : 'No']));
  };

  return (
    <div className="dm-tool-panel">
      <h2 className="dm-title" tabIndex={-1}>Merger screen</h2>
      <p className="dm-subtitle">
        {entity === 'bank' ? 'Banks' : 'Holding companies'} · FDIC Summary of Deposits{asOf ? `, ${asOf}` : ''}
      </p>

      <div className="dm-merger-pair">
        {[A, B].map((sl, k) => (sl ? (
          <div key={sl.e.id} className="dm-merger-party">
            <Marker marker={sl} />
            <span className="dm-merger-name">{sl.e.name}</span>
            <button type="button" className="dm-link-btn" onClick={() => onRemove(sl.e.id)} aria-label={`Remove ${sl.e.name}`}>Remove</button>
          </div>
        ) : (
          <div key={`pick-${k}`} className="dm-merger-party dm-merger-pick">
            <SearchBox
              places={[]}
              institutions={institutions}
              institutionLabel={entity === 'bank' ? 'Banks' : 'Holding companies'}
              onPick={(r) => onAdd(r.id)}
              placeholder={k === 0 ? 'First institution' : 'Second institution'}
            />
          </div>
        )))}
        {extra > 0 && <p className="dm-options-note">Screening the first two of the institutions on the map.</p>}
      </div>

      <p className="dm-merger-caveat">
        An indicative screen of counties and metro areas. Regulators apply these thresholds to Federal Reserve banking
        markets, which this map doesn’t use, so a flag here isn’t a regulatory finding.
      </p>

      {!A || !B ? (
        <p className="dm-empty">Choose two institutions to see every market where both have offices, and how concentrated each would become.</p>
      ) : !result || levelsLoading ? (
        <p className="dm-empty">Loading counties and metro areas…</p>
      ) : (
        <>
          <dl className="dm-stats">
            {LEVELS.slice(0, 2).map((l) => (
              <div key={l.key} className="dm-stat">
                <dt>Overlapping {l.many}</dt>
                <dd>{formatCount(counts[l.key]?.n || 0)}</dd>
              </div>
            ))}
            <div className="dm-stat">
              <dt>Above the 2023 screen</dt>
              <dd>
                {formatCount((counts.county?.guidelines || 0) + (counts.msa?.guidelines || 0))}
                <span className="dm-stat-note">
                  {plural(counts.county?.guidelines || 0, 'county', 'counties')}, {plural(counts.msa?.guidelines || 0, 'metro', 'metros')}
                </span>
              </dd>
            </div>
            <div className="dm-stat">
              <dt>Above the bank screen</dt>
              <dd>
                {formatCount((counts.county?.bank || 0) + (counts.msa?.bank || 0))}
                <span className="dm-stat-note">
                  {plural(counts.county?.bank || 0, 'county', 'counties')}, {plural(counts.msa?.bank || 0, 'metro', 'metros')}
                </span>
              </dd>
            </div>
          </dl>

          <p className="dm-merger-rule">
            A market is flagged when the combined institution would leave HHI above 1,800 and raise it by more than
            100 points (<strong>2023 Merger Guidelines</strong>) or more than 200 (<strong>traditional bank screen</strong>).
          </p>

          <div className="dm-tabs" role="tablist" aria-label="Markets screened">
            {LEVELS.map((l) => (
              <button
                key={l.key}
                type="button"
                role="tab"
                aria-selected={level === l.key}
                className={level === l.key ? 'is-active' : ''}
                onClick={() => setLevel(l.key)}
              >
                {l.label}
                {counts[l.key] && <span className="dm-tab-count">{formatCount(counts[l.key].n)}</span>}
              </button>
            ))}
          </div>

          {!rows ? <p className="dm-empty">Loading…</p>
            : !result.levels[level]?.size ? (
              <p className="dm-empty">
                {A.e.name} and {B.e.name} have no offices in the same {LEVELS.find((l) => l.key === level).one}, so
                combining them wouldn’t change concentration in any of them.
              </p>
            ) : (
              <div className="dm-table-block">
                <div className="dm-table-tools">
                  <label className="dm-merger-only">
                    <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} />
                    Only markets above the 2023 screen
                  </label>
                  <button type="button" className="dm-csv" onClick={exportCsv} title="Download this table as CSV">CSV</button>
                </div>
                {!sorted.length ? <p className="dm-empty">No {LEVELS.find((l) => l.key === level).many} are above the 2023 screen.</p> : (
                  <>
                    <div className="dm-table-scroll">
                      <table className="dm-table dm-table-merger">
                        <thead>
                          <tr>{cols.map((c) => <SortHeader key={c.key} col={c} sort={sort} onSort={onSort} />)}</tr>
                        </thead>
                        <tbody>
                          {sorted.slice(0, limit).map((r) => (
                            <tr key={r.key} onClick={() => onPickMarket(r)}>
                              <td className="dm-col-name">
                                <button type="button" className="dm-name" onClick={(e) => { e.stopPropagation(); onPickMarket(r); }}>{r.name}</button>
                                <span className="dm-sub">{formatShare(r.shareA)} + {formatShare(r.shareB)} of {formatThousands(r.deposits)}</span>
                              </td>
                              <td className="is-num">{formatShare(r.share)}</td>
                              <td className="is-num">{hhi(r.pre)}</td>
                              <td className="is-num">{hhi(r.post)}</td>
                              <td className="is-num"><strong>+{hhi(r.delta)}</strong></td>
                              <td className="is-num dm-col-screens">
                                {r.guidelines && <span className="dm-flag" title={`Above the ${SCREENS.guidelines.label} screen: HHI above 1,800 after, up more than 100`}>2023</span>}
                                {r.bank && <span className="dm-flag dm-flag-bank" title={`Above the ${SCREENS.bank.label}: HHI above 1,800 after, up more than 200`}>Bank</span>}
                                {!r.guidelines && !r.bank && <span className="dm-of">–</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pager
                      shown={Math.min(limit, sorted.length)}
                      total={sorted.length}
                      onMore={() => setLimit((l) => l + 100)}
                      onAll={() => setLimit(sorted.length)}
                    />
                  </>
                )}
              </div>
            )}
          {year && <p className="dm-merger-foot">States are listed for context; the screens are meant for local markets.</p>}
        </>
      )}
    </div>
  );
}
