import React, { Suspense, lazy, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { footprintSummary } from '../data/depositFootprint.js';
import { formatCount } from '../utils/depositMarket.js';
import { footprintMapPath } from '../utils/footprintView.js';
import ChunkErrorBoundary from './ChunkErrorBoundary.jsx';

const BranchFootprintMap = lazy(() => import('./BranchFootprintMap.jsx'));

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
 * and how many offices, states and counties. Deposits are left to the rest
 * of the page, which gives the company's own (SEC) figures; the FDIC adds up
 * the company it reports, which can be a parent above it (a mutual holding
 * company, a trust).
 * The figures are part of the page's code, so the card appears at once at
 * its final size; only the map fills in, once it's near the screen.
 * Renders nothing for companies without offices in the data.
 */
export default function BranchFootprint({ ticker, name }) {
  const fp = useMemo(() => footprintSummary(ticker), [ticker]);
  const mapRef = useRef(null);
  const near = useNearViewport(mapRef, Boolean(fp));
  const titleId = useId();

  if (!fp) return null;

  const to = footprintMapPath(fp);
  const statesLabel = fp.territories ? 'States & terr.' : fp.states === 1 ? 'State' : 'States';
  // The link's name starts with its visible words, for voice control
  const label = `See branches on deposit share map: ${name || fp.name}`;

  return (
    <section className="info-card footprint-card" aria-labelledby={titleId}>
      <div className="footprint-head">
        <h3 id={titleId}>Branch Footprint</h3>
        <p className="footprint-source">FDIC Summary of Deposits · {formatAsOf(fp.asOf)}</p>
      </div>

      <div className="footprint-body">
        {/* The picture is a second way to the same place: kept out of the tab
            order and from screen readers, which get the text link below */}
        <Link to={to} className="footprint-map" ref={mapRef} tabIndex={-1} aria-hidden="true" title={label}>
          {near && (
            <ChunkErrorBoundary fallback={null}>
              <Suspense fallback={null}>
                <BranchFootprintMap fp={fp} />
              </Suspense>
            </ChunkErrorBoundary>
          )}
          <span className="footprint-open" aria-hidden="true">
            Open map
            <svg viewBox="0 0 12 12"><path d="M4.5 2.5H9.5V7.5M9.5 2.5L3 9" /></svg>
          </span>
        </Link>
        <Link to={to} className="footprint-link" aria-label={label}>
          See branches on deposit share map
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6h7M6.5 3l3 3-3 3" /></svg>
        </Link>

        <dl className="footprint-stats">
          <div>
            <dt>Branches</dt>
            <dd>{formatCount(fp.branches)}</dd>
          </div>
          <div>
            <dt>{statesLabel}</dt>
            <dd>{fp.states === 1 && fp.onlyState ? fp.onlyState : formatCount(fp.states)}</dd>
          </div>
          <div>
            <dt>Counties</dt>
            <dd>{formatCount(fp.counties)}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
