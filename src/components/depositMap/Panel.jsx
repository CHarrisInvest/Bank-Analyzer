import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LOCK_TITLE, Toggle } from './Controls.jsx';
import {
  concentration, formatCount, formatShare, formatThousands, sortRows,
} from '../../utils/depositMarket.js';
import { tickerForCik, secNameForCik } from '../../data/depositFootprint.js';

const PAGE = 50;

const CHARTER = {
  N: 'National bank',
  NM: 'State-chartered bank, not a Fed member',
  SM: 'State-chartered bank, Fed member',
  SB: 'Savings bank',
  SL: 'State savings association',
  OI: 'Insured U.S. branch of a foreign bank',
};

function downloadCsv(filename, header, rows) {
  const esc = (v) => {
    let s = v == null ? '' : String(v);
    // A text cell starting with = + @ would run as a formula in a spreadsheet
    if (typeof v === 'string' && /^[=+@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // The byte-order mark makes Excel read the file as UTF-8 (Doña Ana, Añasco)
  const text = `\uFEFF${[header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Marks an institution or market whose figures leave out single-office
 * deposit concentrations, with what was left out in its tooltip.
 */
export function ExcludedMark({ text }) {
  return (
    <span className="dm-excl-mark" title={text} role="img" aria-label={text}>
      <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" /><path d="M2.8 9.2l6.4-6.4" /></svg>
    </span>
  );
}

/** "Deposits at its largest office excluded: $637.7B" */
export function excludedText(x, market = false) {
  if (!x) return '';
  if (market) {
    return `Leaves out ${formatThousands(x.deposits)} at ${x.offices === 1 ? 'a single-office concentration' : `${x.offices} single-office concentrations`}`;
  }
  return `Deposits at its ${x.offices === 1 ? 'largest office' : `${x.offices} largest offices`} excluded: ${formatThousands(x.deposits)}`;
}

function SortHeader({ col, sort, onSort }) {
  const active = sort.key === col.key;
  const dir = active ? sort.dir : null;
  return (
    <th
      scope="col"
      className={`${col.num ? 'is-num' : ''} ${col.className || ''}`}
      aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button type="button" onClick={() => onSort(col)} title={col.title}>
        {col.label}
        <span className={`dm-sort${active ? ` is-${dir}` : ''}`} aria-hidden="true" />
      </button>
    </th>
  );
}

function useSort(initial) {
  const [sort, setSort] = useState(initial);
  const onSort = (col) => {
    setSort((s) => (s.key === col.key
      ? { key: col.key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
      : { key: col.key, dir: col.firstDir || (col.num ? 'desc' : 'asc') }));
  };
  return [sort, onSort, setSort];
}

function Pager({ shown, total, onMore, onAll }) {
  if (shown >= total) return null;
  return (
    <div className="dm-pager">
      <span>Showing {formatCount(shown)} of {formatCount(total)}</span>
      <button type="button" onClick={onMore}>Show {formatCount(Math.min(100, total - shown))} more</button>
      {total - shown > 100 && <button type="button" onClick={onAll}>Show all</button>}
    </div>
  );
}

/**
 * Institutions in a market, ranked. Clicking a row or name opens that
 * institution's profile: with nothing on the map it becomes the selection,
 * otherwise it joins the others (never replacing them). The checkbox beside
 * it adds or removes it without opening anything (up to maxSelected, each
 * with its own marker). With selections locked the checkboxes are off and
 * only the institutions already shown open.
 */
export function InstitutionTable({
  rows, entityLabel, isUs, selection, canAdd, maxSelected, onToggle, onFocus, locked, onLock, csvName, emptyText, resetOn,
  excluding = false,
}) {
  const [sort, onSort, setSort] = useSort({ key: 'share', dir: 'desc' });
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(PAGE);

  // Back to the first page for a new market, filter or sort; not when the
  // same rows are merely recomputed
  useEffect(() => { setLimit(PAGE); }, [resetOn, filter, sort]);

  const cols = useMemo(() => [
    { key: 'rank', label: '#', num: true, firstDir: 'asc', title: 'Rank by deposits in this market', className: 'dm-col-rank' },
    { key: 'name', label: entityLabel, className: 'dm-col-name' },
    { key: 'share', label: 'Share', num: true, title: 'Share of the market’s deposits' },
    { key: 'deposits', label: 'Deposits', num: true, title: isUs ? 'Total deposits' : 'Deposits in offices in this market' },
    { key: 'branches', label: 'Offices', num: true, title: isUs ? 'Offices' : 'Offices in this market' },
    ...(isUs ? [] : [{ key: 'totalDeposits', label: 'Total deposits', num: true, title: 'Total deposits, all markets' }]),
  ], [entityLabel, isUs]);

  // The compact sort menu mirrors the column headers, including whatever
  // order a header click produced
  const sortOptions = useMemo(() => {
    const opts = [
      { value: 'share:desc', label: 'Share, high to low' },
      { value: 'deposits:desc', label: 'Deposits, high to low' },
      { value: 'branches:desc', label: 'Offices, most first' },
      ...(isUs ? [] : [{ value: 'totalDeposits:desc', label: 'Total deposits, high to low' }]),
      { value: 'name:asc', label: 'Name, A to Z' },
      { value: 'share:asc', label: 'Share, low to high' },
    ];
    const value = `${sort.key}:${sort.dir}`;
    if (!opts.some((o) => o.value === value)) {
      const col = cols.find((c) => c.key === sort.key);
      const way = sort.key === 'name' ? (sort.dir === 'asc' ? 'A to Z' : 'Z to A')
        : sort.key === 'rank' ? (sort.dir === 'asc' ? 'largest first' : 'smallest first')
          : sort.dir === 'asc' ? 'low to high' : 'high to low';
      const name = sort.key === 'rank' ? 'Rank' : col?.label || sort.key;
      opts.push({ value, label: `${name}, ${way}` });
    }
    return opts;
  }, [sort, isUs, cols]);

  const sorted = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q ? rows.filter((r) => r.name.toLowerCase().includes(q) || (r.city || '').toLowerCase().includes(q)) : rows;
    const key = sort.key === 'rank' ? 'share' : sort.key;
    const dir = sort.key === 'rank' ? (sort.dir === 'asc' ? 'desc' : 'asc') : sort.dir;
    return sortRows(list, key, dir);
  }, [rows, filter, sort]);

  const exportCsv = () => {
    downloadCsv(`${csvName}.csv`,
      ['Rank', entityLabel, 'City', 'State', 'Share of market (%)', 'Deposits in market ($000)', 'Offices in market', 'Total deposits ($000)',
        ...(excluding ? ['Excluded concentration deposits ($000)'] : [])],
      sorted.map((r) => [r.rank, r.name, r.city, r.st, (r.share * 100).toFixed(4), r.deposits, r.branches, r.totalDeposits,
        ...(excluding ? [r.excluded?.deposits || 0] : [])]));
  };

  if (!rows.length) return <p className="dm-empty">{emptyText}</p>;

  const shown = selection?.size || 0;
  return (
    <div className="dm-table-block">
      <div className="dm-table-sel">
        <span className="dm-table-sel-note">
          {locked
            ? `Selections locked${shown ? ` · ${shown} on the map` : ''}`
            : shown ? `${shown} of ${maxSelected} on the map` : `Tick up to ${maxSelected} to compare on the map`}
        </span>
        <Toggle small label="Lock selections" pressed={!!locked} onChange={onLock} title={LOCK_TITLE} />
      </div>
      <div className="dm-table-tools">
        <input
          type="search"
          className="dm-filter"
          placeholder={`Filter ${formatCount(rows.length)} ${entityLabel === 'Bank'
            ? (rows.length === 1 ? 'bank' : 'banks')
            : (rows.length === 1 ? 'holding company' : 'holding companies')}`}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter the table by name"
        />
        <label className="dm-sort-select">
          <span>Sort</span>
          <select
            value={`${sort.key}:${sort.dir}`}
            onChange={(e) => { const [key, dir] = e.target.value.split(':'); setSort({ key, dir }); }}
          >
            {sortOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <button type="button" className="dm-csv" onClick={exportCsv} title="Download this table as CSV">CSV</button>
      </div>
      <div className="dm-table-scroll">
        <table className="dm-table">
          <thead>
            <tr>{cols.map((c) => <SortHeader key={c.key} col={c} sort={sort} onSort={onSort} />)}</tr>
          </thead>
          <tbody>
            {sorted.slice(0, limit).map((r) => {
              const color = selection?.get(r.id);
              return (
              <tr
                key={r.id}
                data-id={r.id}
                className={`${color ? 'is-focus' : ''}${locked && !color ? ' is-locked' : ''}`}
                style={color ? { '--sel': color } : undefined}
                onClick={() => (!locked || color) && onFocus(r.id)}
              >
                <td className="is-num dm-col-rank">{r.rank}</td>
                <td className="dm-col-name">
                  <div className="dm-name-cell">
                    {/* The label widens the checkbox's hit area; a click on
                        it stays off the row */}
                    <label className="dm-check-hit" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        className="dm-check"
                        checked={!!color}
                        disabled={locked || (!color && !canAdd)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => onToggle(r.id)}
                        aria-label={color ? `Remove ${r.name} from the map` : `Add ${r.name} to the map`}
                        title={locked ? 'Selections are locked' : !color && !canAdd ? `Up to ${maxSelected} at a time` : undefined}
                      />
                    </label>
                    <div>
                      {locked && !color ? (
                        <span className="dm-name dm-name-plain">
                          {r.name}
                          {r.excluded && <ExcludedMark text={excludedText(r.excluded)} />}
                        </span>
                      ) : (
                        <button type="button" className="dm-name" onClick={(e) => { e.stopPropagation(); onFocus(r.id); }}>
                          {r.name}
                          {r.excluded && <ExcludedMark text={excludedText(r.excluded)} />}
                        </button>
                      )}
                      <span className="dm-sub">
                        {[r.city, r.st].filter(Boolean).join(', ')}
                        {r.banks > 1 && <> · {r.banks} banks</>}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="is-num dm-col-share">
                  <span className="dm-share-val">{formatShare(r.share)}</span>
                  <span className="dm-share-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, r.share * 100)}%` }} /></span>
                </td>
                <td className="is-num">{formatThousands(r.deposits)}</td>
                <td className="is-num">{formatCount(r.branches)}</td>
                {!isUs && <td className="is-num">{formatThousands(r.totalDeposits)}</td>}
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sorted.length === 0 && <p className="dm-empty">No {entityLabel === 'Bank' ? 'banks' : 'holding companies'} match “{filter}”.</p>}
      <Pager
        shown={Math.min(limit, sorted.length)}
        total={sorted.length}
        onMore={() => setLimit((l) => l + 100)}
        onAll={() => setLimit(sorted.length)}
      />
    </div>
  );
}

/** Sub-markets of the selection: states, metro areas or counties. */
export function MarketsTable({ rows, levelLabel, levelPlural, parentLabel, onPick, currentKey, csvName, resetOn }) {
  const [sort, onSort] = useSort({ key: 'deposits', dir: 'desc' });
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(PAGE);
  // Back to the first page for a new market, filter or sort; not when the
  // same rows are merely recomputed
  useEffect(() => { setLimit(PAGE); }, [resetOn, filter, sort]);

  const cols = [
    { key: 'name', label: levelLabel, className: 'dm-col-name' },
    { key: 'deposits', label: 'Deposits', num: true },
    { key: 'share', label: `Share of ${parentLabel}`, num: true },
    { key: 'n', label: 'Institutions', num: true, title: 'Institutions with offices here' },
    { key: 'hhi', label: 'HHI', num: true, title: 'Herfindahl-Hirschman index of deposit shares' },
    { key: 'leaderName', label: 'Largest', className: 'dm-col-leader' },
  ];

  const sorted = useMemo(() => {
    if (!rows) return []; // still loading
    const q = filter.trim().toLowerCase();
    const list = q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows;
    return sortRows(list, sort.key, sort.dir);
  }, [rows, filter, sort]);

  const exportCsv = () => {
    downloadCsv(`${csvName}.csv`,
      [levelLabel, 'Deposits ($000)', `Share of ${parentLabel} (%)`, 'Offices', 'Institutions', 'HHI', 'Largest institution', 'Largest share (%)'],
      sorted.map((r) => [r.name, r.deposits, (r.share * 100).toFixed(4), r.branches, r.n, r.hhi == null ? '' : Math.round(r.hhi), r.leaderName, r.leaderShare == null ? '' : (r.leaderShare * 100).toFixed(2)]));
  };

  if (!rows) return <p className="dm-empty">Loading markets…</p>;
  if (!rows.length) return <p className="dm-empty">No {levelPlural.toLowerCase()} with offices here.</p>;

  return (
    <div className="dm-table-block">
      <div className="dm-table-tools">
        <input
          type="search"
          className="dm-filter"
          placeholder={`Filter ${formatCount(rows.length)} ${(rows.length === 1 ? levelLabel : levelPlural).toLowerCase()}`}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label={`Filter the list of ${levelPlural.toLowerCase()}`}
        />
        <button type="button" className="dm-csv" onClick={exportCsv} title="Download this table as CSV">CSV</button>
      </div>
      <div className="dm-table-scroll">
        <table className="dm-table dm-table-markets">
          <thead>
            <tr>{cols.map((c) => <SortHeader key={c.key} col={c} sort={sort} onSort={onSort} />)}</tr>
          </thead>
          <tbody>
            {sorted.slice(0, limit).map((r) => (
              <tr key={r.key} className={r.key === currentKey ? 'is-focus' : ''} onClick={() => onPick(r)}>
                <td className="dm-col-name">
                  <button type="button" className="dm-name" onClick={(e) => { e.stopPropagation(); onPick(r); }}>
                    {r.name}
                    {r.excluded && <ExcludedMark text={excludedText(r.excluded, true)} />}
                  </button>
                  {r.note && <span className="dm-sub">{r.note}</span>}
                </td>
                <td className="is-num">{formatThousands(r.deposits)}</td>
                <td className="is-num">{formatShare(r.share)}</td>
                <td className="is-num">{formatCount(r.n)}</td>
                <td className="is-num">{r.hhi == null ? '–' : formatCount(r.hhi)}</td>
                <td className="dm-col-leader">
                  <span className="dm-leader-name">{r.leaderName}</span>
                  {r.leaderShare != null && <span className="dm-sub">{formatShare(r.leaderShare)}</span>}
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
    </div>
  );
}

export function Stats({ items }) {
  return (
    <dl className="dm-stats">
      {items.map((s) => (
        <div key={s.label} className="dm-stat">
          <dt>{s.label}</dt>
          <dd>
            {s.value}
            {s.note && <span className="dm-stat-note">{s.note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Breadcrumbs({ crumbs, onPick }) {
  return (
    <nav className="dm-crumbs" aria-label="Selected market">
      <ol>
        {crumbs.map((c, i) => (
          <li key={c.key}>
            {i < crumbs.length - 1
              ? <button type="button" onClick={() => onPick(c)}>{c.label}</button>
              : <span aria-current="location">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function concentrationNote(h) {
  const c = concentration(h);
  return c ? c.label : null;
}

/** One institution: what it is and where its deposits sit. */
export function InstitutionProfile({
  inst, entity, nationalRank, nationalCount, usDeposits, markets, levelLabel, levelPlural, banks, onPickMarket,
  onBack, backLabel, onClear, year, currentKey, excluded, offices, marketName, isUs,
}) {
  const [sort, onSort] = useSort({ key: 'deposits', dir: 'desc' });
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { setLimit(PAGE); }, [markets, sort]);

  const sorted = useMemo(() => (markets ? sortRows(markets, sort.key, sort.dir) : []), [markets, sort]);
  const isHc = entity === 'parent' && inst.isHc;
  const rssd = isHc ? inst.id.slice(1) : null;
  const cert = entity === 'bank' ? inst.cert : (!inst.isHc ? inst.id.slice(1) : null);

  const cols = [
    { key: 'name', label: levelLabel, className: 'dm-col-name' },
    { key: 'deposits', label: 'Deposits', num: true },
    { key: 'share', label: 'Share', num: true },
    { key: 'rank', label: 'Rank', num: true, firstDir: 'asc' },
    { key: 'branches', label: 'Offices', num: true },
  ];

  const exportCsv = () => {
    downloadCsv(`${slug(inst.name)}-${levelLabel.toLowerCase()}-${year}.csv`,
      [levelLabel, 'Deposits ($000)', 'Share (%)', 'Rank', 'Competitors', 'Offices'],
      sorted.map((m) => [m.name, m.deposits, (m.share * 100).toFixed(4), m.rank, m.n, m.branches]));
  };

  const secName = entity === 'parent' && inst.link ? secNameForCik(inst.link) : null;

  let type;
  if (entity === 'bank') type = CHARTER[inst.cls] || 'Bank';
  else if (inst.isHc) type = inst.banks > 1 ? `Holding company · ${inst.banks} insured banks` : 'Holding company · 1 insured bank';
  else type = 'Bank with no holding company';

  return (
    <div className="dm-profile">
      <div className="dm-profile-nav">
        <button type="button" className="dm-back" onClick={onBack}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5L4 6l3.5 3.5" /></svg>
          {backLabel}
        </button>
        {onClear && <button type="button" className="dm-link-btn" onClick={onClear} aria-label={`Remove ${inst.name} from the map`}>Remove</button>}
      </div>
      {/* A BankSift filer the FDIC reports under another name (its mutual
          holding company, a trust, a controlling LLC): the filer's name,
          with the FDIC's under it */}
      <h2 className="dm-title" tabIndex={-1}>{secName || inst.name}</h2>
      {secName && <p className="dm-subtitle dm-fdic-name">FDIC reports it as {inst.name}</p>}
      <p className="dm-subtitle">
        {[inst.city, inst.st].filter(Boolean).join(', ')}
        {type && <> · {type}</>}
      </p>
      <Stats items={[
        { label: 'Total deposits', value: formatThousands(inst.deposits), note: nationalRank ? `#${formatCount(nationalRank)} of ${formatCount(nationalCount)} nationally` : null },
        { label: 'Share of U.S. deposits', value: formatShare(inst.deposits / usDeposits) },
        { label: 'Offices', value: formatCount(inst.branches) },
        { label: `${levelPlural} with offices`, value: markets ? formatCount(markets.length) : '…' },
      ]} />
      {excluded && (
        <p className="dm-excl-line">
          <ExcludedMark text={excludedText(excluded)} />
          {excludedText(excluded)}
        </p>
      )}
      <p className="dm-links">
        {inst.link && <Link to={`/bank/${encodeURIComponent(tickerForCik(inst.link))}`}>BankSift profile ({tickerForCik(inst.link)})</Link>}
        {cert && <a href={`https://banks.data.fdic.gov/bankfind-suite/bankfind/details/${cert}`} target="_blank" rel="noopener noreferrer">FDIC BankFind</a>}
        {rssd && <a href={`https://www.ffiec.gov/npw/Institution/Profile/${rssd}`} target="_blank" rel="noopener noreferrer">FFIEC NIC</a>}
      </p>

      {banks && banks.length > 1 && (
        <section className="dm-section">
          <h3>Insured banks</h3>
          <ul className="dm-banklist">
            {banks.map((b) => (
              <li key={b.cert}>
                <span>{b.name}<span className="dm-sub">{b.city}, {b.st}</span></span>
                <span className="is-num">{formatThousands(b.deposits)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <OfficeList
        offices={offices}
        isUs={isUs}
        marketName={marketName}
        showBank={entity === 'parent' && inst.banks > 1}
        csvName={`${slug(inst.name)}-offices-${slug(marketName || 'us')}-${year}`}
      />

      <section className="dm-section">
        <div className="dm-section-head">
          <h3>Deposits by {levelLabel.toLowerCase()}</h3>
          {sorted.length > 0 && <button type="button" className="dm-csv" onClick={exportCsv}>CSV</button>}
        </div>
        {!markets ? <p className="dm-empty">Loading…</p> : (
          <>
            <div className="dm-table-scroll">
              <table className="dm-table dm-table-compact">
                <thead>
                  <tr>{cols.map((c) => <SortHeader key={c.key} col={c} sort={sort} onSort={onSort} />)}</tr>
                </thead>
                <tbody>
                  {sorted.slice(0, limit).map((m) => (
                    <tr key={m.key} className={m.key === currentKey ? 'is-focus' : ''} onClick={() => onPickMarket(m)}>
                      <td className="dm-col-name">
                        <button type="button" className="dm-name" onClick={(e) => { e.stopPropagation(); onPickMarket(m); }}>{m.name}</button>
                      </td>
                      <td className="is-num">{formatThousands(m.deposits)}</td>
                      <td className="is-num">{formatShare(m.share)}</td>
                      <td className="is-num">{m.rank}<span className="dm-of"> of {m.n}</span></td>
                      <td className="is-num">{formatCount(m.branches)}</td>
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
      </section>
    </div>
  );
}

/**
 * An institution's offices in the market on screen: name, address, deposits,
 * main office and limited-service tags, and the year established; sortable,
 * and downloadable as CSV. Over the whole country it asks for a market first.
 */
function OfficeList({ offices, isUs, marketName, showBank, csvName }) {
  const [sort, onSort] = useSort({ key: 'deposits', dir: 'desc' });
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { setLimit(PAGE); }, [offices, sort]);
  const list = Array.isArray(offices) ? offices : null;
  const sorted = useMemo(() => (list ? sortRows(list, sort.key, sort.dir) : []), [list, sort]);
  const cols = [
    { key: 'name', label: 'Office', className: 'dm-col-name' },
    { key: 'deposits', label: 'Deposits', num: true },
    { key: 'established', label: 'Est.', num: true, title: 'Year the office was established', firstDir: 'asc' },
  ];
  const exportCsv = () => {
    downloadCsv(`${csvName}.csv`,
      ['Office', ...(showBank ? ['Bank'] : []), 'Address', 'City', 'State', 'County', 'Deposits ($000)', 'Main office', 'Limited service', 'Established', 'Left out of shares'],
      sorted.map((o) => [o.name, ...(showBank ? [o.bank] : []), o.address, o.city, o.st, o.county || '', o.deposits,
        o.main ? 'Yes' : '', o.limited ? 'Yes' : '', o.established ?? '', o.excluded ? 'Yes' : '']));
  };
  return (
    <section className="dm-section">
      <div className="dm-section-head">
        <h3>Offices{marketName && !isUs ? ` in ${marketName}` : ''}{list ? <span className="dm-of"> · {formatCount(list.length)}</span> : null}</h3>
        {list?.length > 0 && <button type="button" className="dm-csv" onClick={exportCsv}>CSV</button>}
      </div>
      {isUs ? <p className="dm-empty">Choose a state, metro area or county to list its offices there.</p>
        : !list ? <p className="dm-empty">Loading offices…</p>
          : !list.length ? <p className="dm-empty">No offices here.</p> : (
            <>
              <div className="dm-table-scroll">
                <table className="dm-table dm-table-compact dm-table-offices">
                  <thead>
                    <tr>{cols.map((c) => <SortHeader key={c.key} col={c} sort={sort} onSort={onSort} />)}</tr>
                  </thead>
                  <tbody>
                    {sorted.slice(0, limit).map((o) => (
                      <tr key={o.key}>
                        <td className="dm-col-name">
                          <span className="dm-office-name">
                            {o.name}
                            {o.excluded && <ExcludedMark text="Left out of shares: a single-office deposit concentration" />}
                          </span>
                          <span className="dm-sub">
                            {o.address}, {o.city}, {o.st}
                            {showBank ? ` · ${o.bank}` : ''}
                          </span>
                          {(o.main || o.limited) && (
                            <span className="dm-office-tags">
                              {o.main && <span className="dm-tag">Main office</span>}
                              {o.limited && <span className="dm-tag">Limited service</span>}
                            </span>
                          )}
                        </td>
                        <td className="is-num">{formatThousands(o.deposits)}</td>
                        <td className="is-num">{o.established === undefined ? '…' : o.established ?? '–'}</td>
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
    </section>
  );
}

export { slug, SortHeader, useSort, Pager, downloadCsv };
