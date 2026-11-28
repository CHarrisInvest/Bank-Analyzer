import React, { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadFootprint } from '../data/depositFootprint.js';
import { footprintMapPath } from '../utils/footprintView.js';
import { formatCount, formatShare, formatThousands } from '../utils/depositMarket.js';

const BranchFootprintMap = lazy(() => import('./BranchFootprintMap.jsx'));

const TOP = 5;

function formatAsOf(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** True once the element is within a screen or so of the viewport. */
function useNearViewport(ref, ready) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (near || !ready || !el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setNear(true);
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, near, ready]);
  return near;
}

/**
 * Where a bank's offices are, from the FDIC Summary of Deposits: a map of
 * them that opens the deposit market share map with the company selected,
 * the counts, and the states (or, for a one-state bank, the markets) where it
 * holds the most deposits. Renders nothing for companies without offices in
 * the data.
 */
export default function BranchFootprint({ ticker }) {
  const [fp, setFp] = useState(null);
  const mapRef = useRef(null);
  const near = useNearViewport(mapRef, Boolean(fp));
  const titleId = useId();

  useEffect(() => {
    let live = true;
    setFp(null);
    loadFootprint(ticker)
      .then((f) => { if (live) setFp(f); })
      .catch(() => { if (live) setFp(null); });
    return () => { live = false; };
  }, [ticker]);

  if (!fp) return null;

  const to = footprintMapPath(fp);
  const multiState = fp.states.length > 1;
  const rows = (multiState ? fp.states : fp.markets).slice(0, TOP);
  const placeLabel = multiState ? 'State' : 'Market';
  const territories = fp.states.some((s) => Number(s.code) > 56);
  const where = fp.home
    ? fp.states.find((s) => `s${s.code}` === fp.home)?.name
    : null;

  return (
    <section className="info-card footprint-card" aria-labelledby={titleId}>
      <div className="footprint-head">
        <h3 id={titleId}>Branch Footprint</h3>
        <p className="footprint-source">FDIC Summary of Deposits · {formatAsOf(fp.asOf)}</p>
      </div>

      <div className="footprint-body">
        <div className="footprint-view">
          <Link
            to={to}
            className="footprint-map"
            ref={mapRef}
            aria-label={`Open the deposit market share map with ${fp.name} selected${where ? `, in ${where}` : ''}`}
          >
            {near && (
              <Suspense fallback={null}>
                <BranchFootprintMap fp={fp} />
              </Suspense>
            )}
            <span className="footprint-open" aria-hidden="true">
              Open map
              <svg viewBox="0 0 12 12"><path d="M4.5 2.5H9.5V7.5M9.5 2.5L3 9" /></svg>
            </span>
          </Link>
          <Link to={to} className="footprint-link">
            See branches on deposit share map
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6h7M6.5 3l3 3-3 3" /></svg>
          </Link>
        </div>

        <div className="footprint-details">
          <dl className="footprint-stats">
            <div>
              <dt>Branches</dt>
              <dd>{formatCount(fp.branches)}</dd>
            </div>
            <div>
              <dt>{territories ? 'States & terr.' : fp.states.length === 1 ? 'State' : 'States'}</dt>
              <dd>{fp.states.length === 1 ? fp.states[0].abbr : formatCount(fp.states.length)}</dd>
            </div>
            <div>
              <dt>Counties</dt>
              <dd>{formatCount(fp.counties)}</dd>
            </div>
            <div>
              <dt>Deposits</dt>
              <dd>{formatThousands(fp.deposits)}</dd>
            </div>
          </dl>

          <h4 className="footprint-subhead">
            {multiState ? 'Largest states' : 'Largest markets'}
            <span> by deposits</span>
          </h4>
          <table className="footprint-table">
            <thead>
              <tr>
                <th scope="col">{placeLabel}</th>
                <th scope="col">Branches</th>
                <th scope="col" className="fp-col-deposits">Deposits</th>
                <th scope="col"><abbr title="Share of all deposits in the market">Share</abbr></th>
                <th scope="col"><abbr title="Rank by deposits among banking companies in the market">Rank</abbr></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code || r.key}>
                  <th scope="row" title={r.name}>{r.name}</th>
                  <td>{formatCount(r.branches)}</td>
                  <td className="fp-col-deposits">{formatThousands(r.deposits)}</td>
                  <td>{formatShare(r.share)}</td>
                  <td>
                    #{formatCount(r.rank)}
                    <span className="fp-of"> of {formatCount(r.of)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="footprint-note">
            Deposits at U.S. offices. Share and rank are among all banking companies with offices in each
            {multiState ? ' state' : ' market'}.
            {multiState && fp.states.length > TOP && ` ${formatCount(fp.states.length - TOP)} more states on the map.`}
          </p>
        </div>
      </div>
    </section>
  );
}
