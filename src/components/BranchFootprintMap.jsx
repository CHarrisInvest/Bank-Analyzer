import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadStateGeometry } from '../data/depositData.js';
import { loadFootprintMap } from '../data/depositFootprint.js';
import { fitView } from '../utils/footprintView.js';

/**
 * A still map of one company's offices for its bank page: the states it's in
 * tinted, every office a dot, framed on the states that hold most of them.
 * Loaded on its own so the bank page doesn't carry the map's geometry code.
 */

/** Dots get smaller as they get more numerous, so a national bank reads as a pattern. */
function dotSize(n) {
  if (n <= 40) return 7;
  if (n <= 200) return 5.5;
  if (n <= 1000) return 4;
  return 3;
}

/**
 * Every office as a filled circle of radius r (frame units), in one path.
 * Circles rather than zero-length round-capped lines, which Safari doesn't draw.
 */
function dotsPath(pts, r) {
  const rr = Math.round(r * 1000) / 1000;
  const arc = `a${rr} ${rr} 0 1 0 ${2 * rr} 0a${rr} ${rr} 0 1 0 ${-2 * rr} 0`;
  let d = '';
  for (let i = 0; i < pts.length; i += 2) d += `M${(pts[i] - rr).toFixed(2)} ${pts[i + 1]}${arc}`;
  return d;
}

const NONE = { points: [], states: [], branches: 0 };

export default function BranchFootprintMap({ fp: summary }) {
  const [geo, setGeo] = useState(null);
  const [offices, setOffices] = useState(null);
  const [failed, setFailed] = useState(false);
  const [box2, setBox2] = useState({ w: 0, aspect: 1.5 });
  const { aspect } = box2;
  const box = useRef(null);

  useEffect(() => {
    let live = true;
    loadStateGeometry().then((g) => { if (live) setGeo(g); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  // The company's offices, from its own small file
  useEffect(() => {
    let live = true;
    setOffices(null);
    setFailed(false);
    loadFootprintMap(summary).then((o) => { if (live) setOffices(o); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [summary]);
  const fp = offices || NONE;

  // Frame the view to the box the page gives the map
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setBox2({ w: Math.round(width), aspect: Math.round((width / height) * 100) / 100 });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view = useMemo(() => (geo && offices ? fitView(fp, geo.states, aspect) : null), [fp, geo, offices, aspect]);
  const inFootprint = useMemo(() => new Set(fp.states.map((s) => s.code)), [fp]);
  // Dot size is set in screen pixels, so it's converted to frame units for the view
  const dots = useMemo(() => {
    if (!view || !box2.w) return '';
    const px = dotSize(fp.points.length / 2);
    return dotsPath(fp.points, (px / 2) * (view[2] / box2.w));
  }, [fp, view, box2.w]);
  // An inset's frame only where it holds some of the offices
  const insets = useMemo(() => (geo?.insets || []).filter(({ box }) => {
    const pts = fp.points;
    for (let i = 0; i < pts.length; i += 2) {
      if (pts[i] >= box[0] && pts[i] <= box[2] && pts[i + 1] >= box[1] && pts[i + 1] <= box[3]) return true;
    }
    return false;
  }), [geo, fp]);

  return (
    <div className="footprint-svg" ref={box}>
      {view && (
        <svg viewBox={view.join(' ')} preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
          {[...geo.states.values()].map((s) => (
            <path key={s.code} d={s.d} className={inFootprint.has(s.code) ? 'fp-state fp-state-in' : 'fp-state'} />
          ))}
          <path d={geo.stateBorders} className="fp-borders" />
          {insets.map((inset) => (
            <rect
              key={inset.id}
              className="fp-inset"
              x={inset.box[0]}
              y={inset.box[1]}
              width={inset.box[2] - inset.box[0]}
              height={inset.box[3] - inset.box[1]}
              rx="3"
            />
          ))}
          {dots && <path d={dots} className="fp-dots" />}
        </svg>
      )}
      {failed && <p className="footprint-map-error">The map couldn’t load.</p>}
    </div>
  );
}
