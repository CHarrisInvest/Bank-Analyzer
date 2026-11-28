import React, { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import { easeCubicInOut } from 'd3-ease';
import 'd3-transition';

const DURATION = 750;

/**
 * Office dot diameter in screen pixels for a zoom of k pixels per frame unit:
 * 2 px when zoomed out, growing gently to 4 px close in. Dots are drawn in
 * frame units and resized on every zoom frame, so they change size smoothly
 * and never balloon with the map.
 */
const dotDiameter = (k) => Math.min(4, Math.max(2, 2 + 0.5 * Math.log2(k)));

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Filled market shapes. Memoized: hover and tooltip updates never touch it,
 * only a change of shapes or colors does.
 */
const AreaLayer = memo(function AreaLayer({ shapes, fills, muted }) {
  return (
    <g className="dm-areas">
      {shapes.map((s) => (
        <path
          key={s.key}
          d={s.d}
          data-key={s.key}
          fill={fills.get(s.key) || muted}
        />
      ))}
    </g>
  );
});

/**
 * Office marks. Ordinary branches are round-capped zero-length lines in one
 * flat color. A selected institution's branches are one invisible line
 * through all of them with an SVG marker (its shape and color) at every
 * vertex; markers scale with the stroke width, which follows the zoom, so
 * they stay the same size on screen. Selected layers come last, on top.
 */
const MARK_SIZE = 1.6; // selected markers, in dot diameters
const DotLayer = memo(function DotLayer({ dots, idBase }) {
  if (!dots) return null;
  const marks = dots.layers.filter((l) => l.marker);
  return (
    <>
      {marks.length > 0 && (
        <defs>
          {marks.map((l) => (
            <marker
              key={l.key}
              id={`${idBase}-${l.key}`}
              viewBox="-1.35 -1.35 2.7 2.7"
              markerUnits="strokeWidth"
              markerWidth={MARK_SIZE * 1.35}
              markerHeight={MARK_SIZE * 1.35}
              refX="0"
              refY="0"
              orient="0"
              overflow="visible"
            >
              <path d={l.marker.d} fill={l.marker.color} stroke={l.marker.edge} strokeWidth="0.22" strokeLinejoin="round" />
            </marker>
          ))}
        </defs>
      )}
      {dots.layers.map((l) => (l.marker ? (
        <path
          key={l.key}
          className="dm-marks"
          d={l.d}
          markerStart={`url(#${idBase}-${l.key})`}
          markerMid={`url(#${idBase}-${l.key})`}
          markerEnd={`url(#${idBase}-${l.key})`}
        />
      ) : (
        <path key={l.key} className="dm-dot" d={l.d} stroke={l.color} strokeLinecap="round" />
      )))}
    </>
  );
});

/**
 * The map. Shapes are pre-projected into frame units; d3-zoom maps frame units
 * to screen pixels, and every selection change animates the zoom from where
 * the map is to where it needs to be (van Wijk smooth zoom).
 */
function MapView({
  frame,
  insets,
  shapes,
  shapeByKey,
  fills,
  muted,
  innerBorders,
  stateBorders,
  nation,
  selected,
  spotlight,
  target,
  dots,
  labels,
  tooltipFor,
  dotTooltip,
  onAreaClick,
  onDotClick,
  onBackgroundClick,
  busy,
  ariaLabel,
  mode,
  children,
}) {
  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const gRef = useRef(null);
  const labelRef = useRef(null);
  const zoomRef = useRef(null);
  const tRef = useRef(zoomIdentity);
  const fitRef = useRef(null);
  const hintTimer = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState(null);
  const [hint, setHint] = useState(false);
  const [fw, fh] = frame;

  const baseScale = size.w ? Math.min(size.w / fw, size.h / fh) * 0.97 : 1;

  // Dot size follows the zoom: set on the dot group every frame, in frame units
  const dotsRef = useRef(null);
  const markerId = `dm-mk${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const sizeDots = useCallback((t) => {
    const g = dotsRef.current;
    if (!g) return;
    g.setAttribute('stroke-width', String(dotDiameter(t.k) / t.k));
  }, []);

  const placeLabels = useCallback((t) => {
    const layer = labelRef.current;
    if (!layer) return;
    const k0 = fitRef.current?.k0 || t.k;
    layer.classList.toggle('dm-labels-hidden', t.k > k0 * 1.25);
    for (const el of layer.children) {
      const x = Number(el.dataset.x) * t.k + t.x;
      const y = Number(el.dataset.y) * t.k + t.y;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }, []);

  // Size
  useLayoutEffect(() => {
    const el = wrapRef.current;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) => (Math.abs(s.w - width) < 1 && Math.abs(s.h - height) < 1 ? s : { w: width, h: height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Zoom behaviour, created once
  useEffect(() => {
    const svg = select(svgRef.current);
    const zoom = d3zoom()
      .filter((event) => {
        if (event.type === 'wheel') {
          // Plain scrolling keeps scrolling the page; Ctrl/⌘ (and trackpad pinch) zooms
          if (event.ctrlKey || event.metaKey) return true;
          setHint(true);
          clearTimeout(hintTimer.current);
          hintTimer.current = setTimeout(() => setHint(false), 1400);
          return false;
        }
        if (event.type === 'touchstart') return event.touches.length > 1; // one finger scrolls the page
        if (event.type === 'dblclick') return false;
        return !event.button;
      })
      .clickDistance(5)
      .on('zoom', (event) => {
        tRef.current = event.transform;
        gRef.current?.setAttribute('transform', event.transform.toString());
        sizeDots(event.transform);
        placeLabels(event.transform);
      });
    svg.call(zoom).on('dblclick.zoom', null);
    svg.style('touch-action', 'pan-x pan-y');
    zoomRef.current = zoom;
    return () => {
      svg.on('.zoom', null);
      clearTimeout(hintTimer.current);
    };
  }, [placeLabels, sizeDots]);

  const fit = useCallback((bounds, fill) => {
    const k0 = baseScale;
    if (!bounds) {
      return zoomIdentity.translate((size.w - fw * k0) / 2, (size.h - fh * k0) / 2).scale(k0);
    }
    const [[x0, y0], [x1, y1]] = bounds;
    const dx = Math.max(x1 - x0, 0.5);
    const dy = Math.max(y1 - y0, 0.5);
    const k = Math.max(k0, Math.min(k0 * 48, fill * Math.min(size.w / dx, size.h / dy)));
    return zoomIdentity
      .translate(size.w / 2 - (k * (x0 + x1)) / 2, size.h / 2 - (k * (y0 + y1)) / 2)
      .scale(k);
  }, [baseScale, size.w, size.h, fw, fh]);

  // Move to the target whenever it (or the viewport) changes. The key
  // includes the bounds, so a target whose geometry arrives late still moves.
  let targetKey = 'us';
  if (target?.pending) targetKey = `pending:${target.key}`;
  else if (target?.bounds) targetKey = `${target.key}:${target.bounds.flat().map((v) => v.toFixed(1)).join(',')}`;
  const lastSize = useRef(null);
  useEffect(() => {
    if (!size.w || !zoomRef.current) return;
    const zoom = zoomRef.current;
    const k0 = baseScale;
    fitRef.current = { k0 };
    zoom
      .scaleExtent([k0 * 0.85, k0 * 60])
      .translateExtent([[-fw * 0.3, -fh * 0.3], [fw * 1.3, fh * 1.3]]);
    const svg = select(svgRef.current);
    const resized = !lastSize.current || lastSize.current.w !== size.w || lastSize.current.h !== size.h;
    lastSize.current = size;
    // A market whose data or outline is still loading: stay put rather than
    // flying out to the nation and back (on first paint, show the nation).
    if (target?.pending && !resized) return;
    const t = fit(target?.pending ? null : target?.bounds, target?.fill ?? 0.9);
    svg.interrupt();
    if (resized || prefersReducedMotion()) {
      svg.call(zoom.transform, t);
    } else {
      svg.transition().duration(DURATION).ease(easeCubicInOut).call(zoom.transform, t);
    }
    setHover(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey, size.w, size.h]);

  useEffect(() => { placeLabels(tRef.current); }, [labels, placeLabels]);
  useLayoutEffect(() => { sizeDots(tRef.current); }, [dots, sizeDots]);

  const zoomBy = (factor) => {
    select(svgRef.current).transition().duration(300).call(zoomRef.current.scaleBy, factor);
  };
  const recenter = () => {
    if (target?.pending) return;
    const t = fit(target?.bounds, target?.fill ?? 0.9);
    select(svgRef.current).transition().duration(DURATION).ease(easeCubicInOut).call(zoomRef.current.transform, t);
  };

  // Hover: nearest office dot first (when shown), then the shape under the pointer
  // The office dot nearest a point on screen, within reach (in pixels). A
  // selected institution's marker is drawn larger and on top, so it counts
  // as nearer than an ordinary dot at the same distance.
  const dotAt = (px, py, reachPx) => {
    if (!dots?.points?.length) return -1;
    const t = tRef.current;
    const fx = (px - t.x) / t.k;
    const fy = (py - t.y) / t.k;
    const reach = (reachPx * MARK_SIZE) / t.k;
    let best = -1;
    let bestD = Infinity;
    const pts = dots.points;
    const own = dots.own;
    for (let i = 0; i < pts.length; i++) {
      const ddx = pts[i][0] - fx;
      const ddy = pts[i][1] - fy;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 > reach * reach) continue;
      const score = own?.[i] ? d2 / (MARK_SIZE * MARK_SIZE) : d2;
      if (score < bestD && (own?.[i] || d2 <= (reachPx / t.k) ** 2)) { bestD = score; best = i; }
    }
    return best;
  };
  const lastPointer = useRef('mouse');

  const onPointerMove = (event) => {
    if (event.pointerType === 'touch' || event.buttons) {
      if (hover) setHover(null);
      return;
    }
    const rect = wrapRef.current.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const best = dotAt(px, py, 7);
    if (best >= 0) {
      setHover({ dot: best, x: px, y: py });
      return;
    }
    const key = event.target?.getAttribute?.('data-key');
    if (!key) {
      if (hover) setHover(null);
      return;
    }
    setHover({ key, x: px, y: py });
  };

  const onClick = (event) => {
    // An office dot takes the click before the market under it (a finger
    // gets a little more reach than a mouse)
    if (onDotClick) {
      // With a mouse, the click acts on the dot its tooltip names
      const rect = wrapRef.current.getBoundingClientRect();
      const mouse = lastPointer.current === 'mouse';
      const i = mouse && hover?.dot != null ? hover.dot
        : dotAt(event.clientX - rect.left, event.clientY - rect.top, mouse ? 7 : 11);
      if (i >= 0) {
        onDotClick(i);
        return;
      }
    }
    const key = event.target?.getAttribute?.('data-key');
    if (key) {
      // A second click on the selected market (say, the end of a double-click
      // that stopped the zoom mid-flight) finishes framing it
      if (key === target?.key) recenter();
      onAreaClick(key);
      return;
    }
    const insetId = event.target?.getAttribute?.('data-inset');
    const inset = insetId && insets?.find((i) => i.id === insetId);
    if (inset) {
      // Open water inside an inset box: zoom into the box so its islands are clickable
      const [x0, y0, x1, y1] = inset.box;
      const t = fit([[x0, y0], [x1, y1]], 0.9);
      select(svgRef.current).transition().duration(DURATION).ease(easeCubicInOut).call(zoomRef.current.transform, t);
      return;
    }
    onBackgroundClick?.();
  };

  // Island territories are specks at national zoom and their shapes have
  // water between the islands. Each shape inside an inset gets a padded,
  // invisible target under the real shapes, so a click near it still lands.
  const hitTargets = useMemo(() => {
    if (!insets?.length) return [];
    const inInset = (x, y) => insets.some(({ box }) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]);
    const out = [];
    for (const s of shapes) {
      if (!s.bounds) continue;
      const [[x0, y0], [x1, y1]] = s.bounds;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      if (!inInset(cx, cy)) continue;
      const w = Math.max(x1 - x0 + 4, 12);
      const h = Math.max(y1 - y0 + 4, 12);
      out.push({ key: s.key, x: cx - w / 2, y: cy - h / 2, w, h });
    }
    return out.sort((a, b) => b.w * b.h - a.w * a.h); // smaller targets on top
  }, [shapes, insets]);

  const hoverShape = hover?.key ? shapeByKey.get(hover.key) : null;
  const tip = hover ? (hover.key ? tooltipFor(hover.key) : dotTooltip?.(hover.dot)) : null;

  // Place the tooltip by its measured size: above-right of the pointer,
  // flipping and clamping so it never leaves the map. Runs before paint.
  const tipRef = useRef(null);
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el || !hover) return;
    const pad = 8;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = hover.x + 14;
    if (left + w > size.w - pad) left = hover.x - 14 - w;
    left = Math.max(pad, Math.min(left, size.w - pad - w));
    let top = hover.y - h - 12;
    if (top < pad) top = hover.y + 18;
    top = Math.max(pad, Math.min(top, size.h - pad - h));
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  });

  return (
    <div
      className={`dm-map dm-mode-${mode}${busy ? ' dm-map-busy' : ''}${size.w && size.w < 620 ? ' dm-map-narrow' : ''}`}
      ref={wrapRef}
      style={{ '--dm-muted': muted }}
    >
      <svg
        ref={svgRef}
        className={`dm-svg${onDotClick && hover?.dot != null ? ' dm-svg-pick' : ''}`}
        width={size.w || undefined}
        height={size.h || undefined}
        role="group"
        aria-label={ariaLabel}
        onPointerMove={onPointerMove}
        onPointerDown={(e) => { lastPointer.current = e.pointerType || 'mouse'; }}
        onPointerLeave={() => setHover(null)}
        onClick={onClick}
      >
        <g ref={gRef}>
          {nation && <path className="dm-nation" d={nation} />}
          {insets?.map((inset) => (
            <rect
              key={`zoom-${inset.id}`}
              className="dm-hit"
              data-inset={inset.id}
              x={inset.box[0]}
              y={inset.box[1]}
              width={inset.box[2] - inset.box[0]}
              height={inset.box[3] - inset.box[1]}
            />
          ))}
          {hitTargets.map((t) => (
            <rect key={`hit-${t.key}`} className="dm-hit" data-key={t.key} x={t.x} y={t.y} width={t.w} height={t.h} />
          ))}
          <AreaLayer shapes={shapes} fills={fills} muted={muted} />
          {innerBorders && <path className="dm-inner-borders" d={innerBorders} />}
          {stateBorders && <path className="dm-state-borders" d={stateBorders} />}
          {insets?.map((inset) => (
            <rect
              key={inset.id}
              className="dm-inset"
              x={inset.box[0]}
              y={inset.box[1]}
              width={inset.box[2] - inset.box[0]}
              height={inset.box[3] - inset.box[1]}
              rx="3"
            />
          ))}
          <path
            className={`dm-spotlight${spotlight ? ' is-on' : ''}`}
            d={`M${-fw * 2},${-fh * 2}H${fw * 3}V${fh * 3}H${-fw * 2}Z${spotlight || ''}`}
            fillRule="evenodd"
          />
          <g className="dm-dots" ref={dotsRef} aria-hidden="true">
            <DotLayer dots={dots} idBase={markerId} />
          </g>
          {selected && (
            <g className="dm-selected">
              <path className="dm-selected-halo" d={selected} />
              <path className="dm-selected-line" d={selected} />
            </g>
          )}
          {hoverShape && <path className="dm-hover" d={hoverShape.d} />}
        </g>
      </svg>

      <div className="dm-labels" ref={labelRef} aria-hidden="true">
        {labels?.map((l) => (
          <span
            key={l.key}
            className={`dm-label${l.dark ? ' dm-label-light' : ''}${l.inset ? ' dm-label-inset' : ''}`}
            data-x={l.x}
            data-y={l.y}
          >
            {l.text}
          </span>
        ))}
      </div>

      {tip && (
        <div className="dm-tooltip" ref={tipRef} aria-hidden="true">
          {tip}
        </div>
      )}

      <div className="dm-zoom-controls">
        <button type="button" onClick={() => zoomBy(1.6)} aria-label="Zoom in">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
        </button>
        <button type="button" onClick={() => zoomBy(1 / 1.6)} aria-label="Zoom out">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" /></svg>
        </button>
        <button type="button" onClick={recenter} aria-label="Re-center on the selection">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3" /><circle cx="8" cy="8" r="3.5" /></svg>
        </button>
      </div>

      <div className={`dm-hint${hint ? ' is-on' : ''}`} aria-hidden={!hint}>
        Hold {typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} and scroll to zoom the map
      </div>

      {busy && <div className="dm-progress" aria-hidden="true" />}
      {children}
    </div>
  );
}

export default memo(MapView);
