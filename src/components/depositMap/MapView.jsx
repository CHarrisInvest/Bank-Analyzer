import React, {
  forwardRef, memo, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState,
} from 'react';
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import { easeCubicInOut } from 'd3-ease';
import 'd3-transition';

const DURATION = 750;

/**
 * Office dot diameter in screen pixels for a zoom of k pixels per frame unit:
 * 1.5 px for the whole country on a phone, 2 px on a desktop, growing gently
 * to 4 px close in. Dots are drawn in frame units and resized on every zoom
 * frame, so they change size smoothly and never balloon with the map.
 */
const dotDiameter = (k) => Math.min(4, Math.max(1.5, 2 + 0.5 * Math.log2(k)));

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
 * Office marks, drawn on a canvas above the map's shapes. Ordinary branches
 * are filled dots in one flat color; a selected institution's are its marker
 * (shape and color), larger and on top. Both are redrawn on every zoom frame
 * at a fixed size on screen. A canvas rather than SVG: zero-length stroked
 * lines (the usual SVG dot) don't draw in Safari, and a canvas stays quick
 * with many thousands of dots.
 */
const MARK_SIZE = 1.6; // selected markers, in dot diameters
const TAU = Math.PI * 2;
const shapePaths = new Map();
const shapePath = (d) => {
  if (!shapePaths.has(d)) shapePaths.set(d, new Path2D(d));
  return shapePaths.get(d);
};

function drawDots(canvas, dots, t) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const dpr = Number(canvas.dataset.dpr) || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!dots?.layers?.length) return;
  const w = canvas.width / dpr;
  const h = canvas.height / dpr;
  const diam = dotDiameter(t.k);
  for (const layer of dots.layers) {
    const xy = layer.xy;
    if (!layer.marker) {
      const r = diam / 2;
      // Tiny dots, or many on screen: written straight into the pixels,
      // many times quicker than a path of tens of thousands of circles (the
      // ordinary dots come first, onto a clear canvas, so nothing beneath is
      // lost). A few at a time get smooth, antialiased circles instead.
      let visible = 0;
      for (let i = 0; i < xy.length && visible <= 3000; i += 2) {
        const x = xy[i] * t.k + t.x;
        const y = xy[i + 1] * t.k + t.y;
        if (x >= -r && y >= -r && x <= w + r && y <= h + r) visible++;
      }
      if (diam <= 2.2 || visible > 3000) {
        stampDots(ctx, canvas.width, canvas.height, xy, t, diam * dpr, dpr, layer.color);
        continue;
      }
      // One path for every dot, filled once
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      for (let i = 0; i < xy.length; i += 2) {
        const x = xy[i] * t.k + t.x;
        const y = xy[i + 1] * t.k + t.y;
        if (x < -r || y < -r || x > w + r || y > h + r) continue;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TAU);
      }
      ctx.fill();
      continue;
    }
    // A selected institution's marker is drawn once, as a small image, and
    // stamped at each of its offices: one call each instead of a shape to
    // build, fill and outline thousands of times a frame
    const m = layer.marker;
    const sprite = markerSprite(m, (diam * MARK_SIZE * dpr) / 2);
    const half = sprite.width / 2;
    const reach = half / dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < xy.length; i += 2) {
      const x = xy[i] * t.k + t.x;
      const y = xy[i + 1] * t.k + t.y;
      if (x < -reach || y < -reach || x > w + reach || y > h + reach) continue;
      ctx.drawImage(sprite, Math.round(x * dpr - half), Math.round(y * dpr - half));
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** A CSS color as [r, g, b, a] bytes, read once through a 1px canvas. */
const colorBytes = new Map();
function rgba(color) {
  let v = colorBytes.get(color);
  if (!v) {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = color;
    g.fillRect(0, 0, 1, 1);
    v = g.getImageData(0, 0, 1, 1).data;
    colorBytes.set(color, v);
  }
  return v;
}

/**
 * For a dot `side` device pixels across, the [from, to) columns it covers in
 * each of its rows: a square up to 2 px, a disc beyond.
 */
const discs = new Map();
function discSpans(side) {
  let spans = discs.get(side);
  if (!spans) {
    spans = [];
    const c = side / 2;
    for (let y = 0; y < side; y++) {
      if (side <= 2) { spans.push([0, side]); continue; }
      const dy = y + 0.5 - c;
      const half = Math.sqrt(Math.max(0, (c + 0.15) ** 2 - dy * dy));
      spans.push([Math.max(0, Math.round(c - half)), Math.min(side, Math.round(c + half))]);
    }
    discs.set(side, spans);
  }
  return spans;
}

/**
 * Dots of one color, `size` device pixels across, written into a pixel buffer
 * and put on the canvas in one go. Replaces what's on the canvas, so it's
 * only used for the first layer drawn.
 */
let pixels = null;
function stampDots(ctx, width, height, xy, t, size, dpr, color) {
  if (!pixels || pixels.width !== width || pixels.height !== height) pixels = new ImageData(width, height);
  const buf = new Uint32Array(pixels.data.buffer);
  buf.fill(0);
  const [r, g, b, a] = rgba(color);
  // ImageData is RGBA in memory; on little-endian machines (all browsers in use) that's ABGR as a 32-bit word
  const word = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  const side = Math.max(1, Math.round(size));
  const spans = discSpans(side);
  const off = side / 2;
  for (let i = 0; i < xy.length; i += 2) {
    const x0 = Math.round((xy[i] * t.k + t.x) * dpr - off);
    const y0 = Math.round((xy[i + 1] * t.k + t.y) * dpr - off);
    if (x0 >= width || y0 >= height || x0 + side <= 0 || y0 + side <= 0) continue;
    for (let j = 0; j < side; j++) {
      const y = y0 + j;
      if (y < 0 || y >= height) continue;
      const xa = Math.max(0, x0 + spans[j][0]);
      const xb = Math.min(width, x0 + spans[j][1]);
      if (xb > xa) buf.fill(word, y * width + xa, y * width + xb);
    }
  }
  ctx.putImageData(pixels, 0, 0);
}

/**
 * A marker drawn at a scale (device pixels per marker unit; a circle's radius
 * is one unit) on its own small canvas, kept for reuse. Scales are rounded to
 * quarter pixels so a zoom reuses the same few images.
 */
const sprites = new Map();
function markerSprite(m, scale) {
  const q = Math.max(1, Math.round(scale * 4) / 4);
  const key = `${m.d}|${m.color}|${m.edge}|${q}`;
  let c = sprites.get(key);
  if (!c) {
    if (sprites.size > 96) sprites.clear();
    // Shapes span -1.3..1.3 units, plus half the outline
    const box = Math.ceil(q * 2.9) + 2;
    c = document.createElement('canvas');
    c.width = box;
    c.height = box;
    const g = c.getContext('2d');
    g.setTransform(q, 0, 0, q, box / 2, box / 2);
    g.fillStyle = m.color;
    g.strokeStyle = m.edge;
    g.lineWidth = 0.22;
    g.lineJoin = 'round';
    const path = shapePath(m.d);
    g.fill(path);
    g.stroke(path);
    sprites.set(key, c);
  }
  return c;
}

/** How many offices a set of dots draws. */
const dotCount = (dots) => (dots?.layers || []).reduce((n, l) => n + l.xy.length / 2, 0);

// Past this many offices, a zoom in motion moves a snapshot of the dots
// rather than redrawing them every frame; they're redrawn when it settles
const HEAVY = 4000;

/** The shape whose center is nearest a point (frame units). */
function nearestShape(shapes, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const sh of shapes) {
    if (!sh.bounds) continue;
    const cx = (sh.bounds[0][0] + sh.bounds[1][0]) / 2;
    const cy = (sh.bounds[0][1] + sh.bounds[1][1]) / 2;
    const d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bestD) { bestD = d; best = sh.key; }
  }
  return best;
}

// ── Export: the map as an image ─────────────────────────────────────────

const SVG_STYLE = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity',
  'stroke-linejoin', 'stroke-linecap', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'display', 'visibility',
];

/**
 * An SVG layer of the map as a self-contained image at `scale` times its
 * size on screen: each element's styles (from the page's stylesheet) are
 * written onto it, and lines drawn at a fixed width on screen are given
 * that width in map units at the current zoom k, so they look as they do
 * on screen. Leaves out the outline under the pointer.
 */
function svgImage(svg, w, h, scale, k) {
  const clone = svg.cloneNode(true);
  const src = svg.querySelectorAll('*');
  const dst = clone.querySelectorAll('*');
  for (let i = 0; i < src.length; i++) {
    const el = dst[i];
    if (src[i].classList.contains('dm-hover')) { el.remove(); continue; }
    const cs = getComputedStyle(src[i]);
    let style = SVG_STYLE.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(';');
    if (cs.getPropertyValue('vector-effect') === 'non-scaling-stroke') {
      style += `;stroke-width:${parseFloat(cs.strokeWidth) / k}`;
      // Dashes drawn in screen pixels too (the radius circle's outline)
      const dash = cs.getPropertyValue('stroke-dasharray');
      if (dash && dash !== 'none') {
        style += `;stroke-dasharray:${dash.split(/[\s,]+/).filter(Boolean).map((d) => parseFloat(d) / k).join(' ')}`;
        style += `;stroke-dashoffset:${(parseFloat(cs.getPropertyValue('stroke-dashoffset')) || 0) / k}`;
      }
    }
    el.setAttribute('style', style);
    el.removeAttribute('class');
  }
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
  clone.setAttribute('width', String(Math.round(w * scale)));
  clone.setAttribute('height', String(Math.round(h * scale)));
  clone.removeAttribute('style');
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  return img.decode().then(() => img);
}

/**
 * The map as drawn on screen, as one canvas `pixelWidth` pixels wide: the
 * shapes, the branch dots (drawn afresh at that resolution), the outlines
 * over them and the labels. Controls, tooltips and notices are left out.
 */
async function renderMapImage({ wrap, svg, overlay, labels, dots, t, pixelWidth }) {
  const { width: w, height: h } = wrap.getBoundingClientRect();
  const scale = pixelWidth / w;
  const out = document.createElement('canvas');
  out.width = Math.round(w * scale);
  out.height = Math.round(h * scale);
  const ctx = out.getContext('2d');
  const [base, over] = await Promise.all([svgImage(svg, w, h, scale, t.k), svgImage(overlay, w, h, scale, t.k)]);
  ctx.drawImage(base, 0, 0, out.width, out.height);
  const dotCanvas = document.createElement('canvas');
  dotCanvas.width = out.width;
  dotCanvas.height = out.height;
  dotCanvas.dataset.dpr = String(scale);
  drawDots(dotCanvas, dots, t);
  ctx.drawImage(dotCanvas, 0, 0);
  ctx.drawImage(over, 0, 0, out.width, out.height);
  // Labels, with the light halo they have on screen
  const origin = wrap.getBoundingClientRect();
  ctx.lineJoin = 'round';
  for (const el of labels?.children || []) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || Number(cs.opacity) < 0.5) continue;
    const r = el.getBoundingClientRect();
    if (r.right < origin.left || r.left > origin.right || r.bottom < origin.top || r.top > origin.bottom) continue;
    const size = parseFloat(cs.fontSize) * scale;
    ctx.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(parseFloat(cs.letterSpacing) || 0) * scale}px`;
    ctx.textBaseline = 'middle';
    const center = cs.textAlign === 'center';
    ctx.textAlign = center ? 'center' : 'left';
    const x = ((center ? r.left + r.width / 2 : r.left) - origin.left) * scale;
    const y = (r.top + r.height / 2 - origin.top) * scale;
    const text = el.innerText;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 3 * scale;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = cs.color;
    ctx.fillText(text, x, y);
  }
  return { canvas: out, width: w, height: h };
}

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
  resetKey = 0,
  mode,
  onDotsLive,
  pickPoint,
  onMapPoint,
  circle,
  describeArea,
  children,
}, ref) {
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
  const kbHelpId = useId();
  const [fw, fh] = frame;

  const baseScale = size.w ? Math.min(size.w / fw, size.h / fh) * 0.97 : 1;

  // Office dots, on the canvas at a fixed size on screen. A light set is
  // redrawn every zoom frame. A heavy one (the whole country, a big state)
  // is drawn into a snapshot; while the map moves, the snapshot moves with
  // it, and the dots are drawn afresh when the motion settles or the
  // snapshot has drifted far from them.
  const canvasRef = useRef(null);
  const overRef = useRef(null);
  const dotsNow = useRef(dots);
  const heavy = useRef(false);
  if (dotsNow.current !== dots) {
    dotsNow.current = dots;
    heavy.current = dotCount(dots) > HEAVY;
  }
  const snapshot = useRef(null); // { canvas, t }
  const moving = useRef(false);
  const lastFull = useRef(0);
  const sizeDots = useCallback((t, inMotion = false) => {
    const c = canvasRef.current;
    if (!c || !c.width) return;
    const dpr = Number(c.dataset.dpr) || 1;
    const ctx = c.getContext('2d');
    if (!heavy.current) {
      snapshot.current = null;
      drawDots(c, dotsNow.current, t);
      return;
    }
    const snap = snapshot.current;
    if (inMotion && snap && snap.canvas.width === c.width && snap.canvas.height === c.height) {
      const r = t.k / snap.t.k;
      const dx = t.x - snap.t.x * r;
      const dy = t.y - snap.t.y * r;
      // Close enough to move the snapshot (no more than about 1.5x scaled,
      // a third of the map shifted), or redrawn at most every 120 ms
      const near = Math.abs(Math.log(r)) < 0.4 && Math.abs(dx) < c.width / dpr / 3 && Math.abs(dy) < c.height / dpr / 3;
      if (near || performance.now() - lastFull.current < 120) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.setTransform(r, 0, 0, r, dx * dpr, dy * dpr);
        ctx.drawImage(snap.canvas, 0, 0);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        return;
      }
    }
    let canvas = snap?.canvas;
    if (!canvas || canvas.width !== c.width || canvas.height !== c.height) {
      canvas = document.createElement('canvas');
      canvas.width = c.width;
      canvas.height = c.height;
    }
    canvas.dataset.dpr = String(dpr);
    drawDots(canvas, dotsNow.current, t);
    snapshot.current = { canvas, t };
    lastFull.current = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(canvas, 0, 0);
  }, []);
  // The hovered dot, read by the zoom handler without re-subscribing
  const hoverRef = useRef(null);
  const shapeByKeyRef = useRef(shapeByKey);
  shapeByKeyRef.current = shapeByKey;

  // Whether the dots answer the pointer at this zoom (over a whole state or
  // the nation they wait until zoomed in), told to the page as it changes
  const onLiveRef = useRef(onDotsLive);
  onLiveRef.current = onDotsLive;
  const liveRef = useRef(null);
  const reportLive = useCallback((t) => {
    const from = dotsNow.current?.interactiveFrom;
    const kFit = fitRef.current?.kFit;
    const live = !from || !kFit || t.k >= kFit * from * 0.98;
    if (live !== liveRef.current) {
      liveRef.current = live;
      onLiveRef.current?.(live);
    }
  }, []);

  const calloutRef = useRef(null);
  // On a narrow (phone-sized) map, a state's label shows only where the
  // state is wide and tall enough on screen to hold it at this zoom
  const narrowRef = useRef(false);
  const placeLabels = useCallback((t) => {
    const layer = labelRef.current;
    if (!layer) return;
    const k0 = fitRef.current?.k0 || t.k;
    const hidden = t.k > k0 * 1.25;
    layer.classList.toggle('dm-labels-hidden', hidden);
    calloutRef.current?.classList.toggle('dm-labels-hidden', hidden);
    const narrow = narrowRef.current;
    for (const el of layer.children) {
      const x = Number(el.dataset.x) * t.k + t.x;
      const y = Number(el.dataset.y) * t.k + t.y;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      if (el.dataset.fw) {
        const fits = Number(el.dataset.fw) * t.k >= el.textContent.length * 7 + 6 && Number(el.dataset.fh) * t.k >= 14;
        el.classList.toggle('dm-label-off', narrow && !fits);
      }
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
        const tf = event.transform.toString();
        gRef.current?.setAttribute('transform', tf);
        overRef.current?.setAttribute('transform', tf);
        sizeDots(event.transform, moving.current);
        placeLabels(event.transform);
        reportLive(event.transform);
        // The map moved under a still pointer: a dot's tooltip would name
        // whatever office slid beneath it, so it goes until the pointer moves
        if (hoverRef.current?.dot != null) setHover(null);
        // A keyboard-focused area's tooltip follows it
        const h = hoverRef.current;
        const sh = h?.kb ? shapeByKeyRef.current?.get(h.key) : null;
        if (sh?.bounds) {
          const t = event.transform;
          setHover({ ...h, x: ((sh.bounds[0][0] + sh.bounds[1][0]) / 2) * t.k + t.x, y: ((sh.bounds[0][1] + sh.bounds[1][1]) / 2) * t.k + t.y });
        }
      })
      .on('start', () => { moving.current = true; })
      // Settled: the dots drawn afresh where they now are
      .on('end', (event) => {
        moving.current = false;
        sizeDots(event.transform);
      });
    svg.call(zoom).on('dblclick.zoom', null);
    svg.style('touch-action', 'pan-x pan-y');
    zoomRef.current = zoom;
    return () => {
      svg.on('.zoom', null);
      clearTimeout(hintTimer.current);
    };
  }, [placeLabels, sizeDots, reportLive]);

  const fit = useCallback((bounds, fill) => {
    const k0 = baseScale;
    if (!bounds) {
      return zoomIdentity.translate((size.w - fw * k0) / 2, (size.h - fh * k0) / 2).scale(k0);
    }
    const [[x0, y0], [x1, y1]] = bounds;
    const dx = Math.max(x1 - x0, 0.5);
    const dy = Math.max(y1 - y0, 0.5);
    // On a small map (a phone, or a tablet's short, wide one) a county or
    // metro area fills more of it, so its offices spread out rather than
    // piling up; neighbors still show at the edges
    const f = Math.min(size.w, size.h) < 620 && fill < 0.8 ? Math.min(0.8, fill * 3) : fill;
    const k = Math.max(k0, Math.min(k0 * 48, f * Math.min(size.w / dx, size.h / dy)));
    return zoomIdentity
      .translate(size.w / 2 - (k * (x0 + x1)) / 2, size.h / 2 - (k * (y0 + y1)) / 2)
      .scale(k);
  }, [baseScale, size.w, size.h, fw, fh]);

  // Move to the target whenever it (or the viewport) changes. The key
  // includes the bounds, so a target whose geometry arrives late still moves.
  // A Reset re-frames the map even when its market (the nation) hasn't changed
  let targetKey = `us:${resetKey}`;
  if (target?.pending) targetKey = `pending:${target.key}`;
  else if (target?.bounds) targetKey = `${target.key}:${target.bounds.flat().map((v) => v.toFixed(1)).join(',')}`;
  const lastSize = useRef(null);
  useEffect(() => {
    if (!size.w || !zoomRef.current) return;
    const zoom = zoomRef.current;
    const k0 = baseScale;
    fitRef.current = { k0, kFit: fitRef.current?.kFit ?? k0 };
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
    fitRef.current.kFit = t.k; // the view's own zoom, for when dots answer the pointer
    svg.interrupt();
    if (resized || prefersReducedMotion()) {
      svg.call(zoom.transform, t);
    } else {
      svg.transition().duration(DURATION).ease(easeCubicInOut).call(zoom.transform, t);
    }
    setHover(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey, size.w, size.h]);

  narrowRef.current = !!size.w && size.w < 620;
  useEffect(() => { placeLabels(tRef.current); }, [labels, placeLabels, size.w]);

  // The canvas matches the map at the screen's pixel density
  useLayoutEffect(() => {
    const c = canvasRef.current;
    if (!c || !size.w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = Math.round(size.w * dpr);
    c.height = Math.round(size.h * dpr);
    c.dataset.dpr = String(dpr);
    sizeDots(tRef.current);
  }, [size.w, size.h, sizeDots]);
  useLayoutEffect(() => {
    sizeDots(tRef.current);
    reportLive(tRef.current);
  }, [dots, sizeDots, reportLive]);

  // The page asks for the map as an image (Download, Print)
  useImperativeHandle(ref, () => ({
    toImage: (pixelWidth) => renderMapImage({
      wrap: wrapRef.current,
      svg: svgRef.current,
      overlay: overRef.current?.ownerSVGElement,
      labels: labelRef.current,
      dots: dotsNow.current,
      t: tRef.current,
      pixelWidth,
    }),
  }), []);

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
    if (!dots?.n) return -1;
    const t = tRef.current;
    // Over a whole state or the nation, dots are only looked at, not
    // pointed at, until zoomed in; a click there opens the market
    if (dots.interactiveFrom && t.k < (fitRef.current?.kFit || t.k) * dots.interactiveFrom * 0.98) return -1;
    const fx = (px - t.x) / t.k;
    const fy = (py - t.y) / t.k;
    const reach = (reachPx * MARK_SIZE) / t.k;
    let best = -1;
    let bestD = Infinity;
    const xy = dots.xy;
    const own = dots.own;
    for (let i = 0; i < dots.n; i++) {
      const ddx = xy[2 * i] - fx;
      const ddy = xy[2 * i + 1] - fy;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 > reach * reach) continue;
      const score = own?.[i] ? d2 / (MARK_SIZE * MARK_SIZE) : d2;
      if (score < bestD && (own?.[i] || d2 <= (reachPx / t.k) ** 2)) { bestD = score; best = i; }
    }
    return best;
  };
  const lastPointer = useRef('mouse');
  hoverRef.current = hover;

  // New dots (a selection changed, others shown or hidden): a dot tooltip
  // still points into the old list, so look again under the pointer, before
  // the browser paints the stale one
  const lastMove = useRef(null);
  const prevDots = useRef(dots);
  useLayoutEffect(() => {
    if (prevDots.current === dots) return;
    prevDots.current = dots;
    const h = hoverRef.current;
    if (h?.dot == null) return;
    const best = lastMove.current && !h.touch ? dotAt(lastMove.current.x, lastMove.current.y, 7) : -1;
    setHover(best >= 0 ? { dot: best, x: h.x, y: h.y } : null);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerMove = (event) => {
    // A finger's tooltip comes from taps (onClick), not movement
    if (event.pointerType === 'touch') return;
    if (event.buttons) {
      if (hover) setHover(null);
      return;
    }
    const rect = wrapRef.current.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    lastMove.current = { x: px, y: py };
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
    // Placing a point (the radius tool): the click's place on the map, in
    // frame units, and the market under it
    if (pickPoint && onMapPoint) {
      const rect = wrapRef.current.getBoundingClientRect();
      const t = tRef.current;
      onMapPoint((event.clientX - rect.left - t.x) / t.k, (event.clientY - rect.top - t.y) / t.k);
      return;
    }
    // An office dot takes the click before the market under it (a finger
    // gets a little more reach than a mouse)
    if (onDotClick) {
      // Hit-tested where the click landed, with the same reach as the
      // tooltip, so a click acts on the office the tooltip names
      const rect = wrapRef.current.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const mouse = lastPointer.current === 'mouse';
      const i = dotAt(px, py, mouse ? 7 : 11);
      if (i >= 0) {
        // A finger has no hover: the first tap on a branch shows its
        // tooltip, a second tap on the same branch acts
        if (!mouse && !(hover?.touch && hover.dot === i)) {
          setHover({ dot: i, x: px, y: py, touch: true });
          return;
        }
        if (!mouse) setHover(null);
        onDotClick(i);
        return;
      }
      if (!mouse && hover?.touch) setHover(null);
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

  // ── Keyboard: arrow keys move between areas, Enter opens one ──────────
  // The focused area shows as if hovered (its outline and tooltip, at its
  // center), and is announced to screen readers.
  const [announce, setAnnounce] = useState('');
  const kbKey = hover?.kb ? hover.key : null;
  const centerOf = (sh) => [(sh.bounds[0][0] + sh.bounds[1][0]) / 2, (sh.bounds[0][1] + sh.bounds[1][1]) / 2];
  const focusArea = (key) => {
    const sh = shapeByKey.get(key);
    if (!sh?.bounds) return;
    const t = tRef.current;
    const [cx, cy] = centerOf(sh);
    let x = cx * t.k + t.x;
    let y = cy * t.k + t.y;
    // Off screen: bring it into view
    if (x < 0 || y < 0 || x > size.w || y > size.h) {
      select(svgRef.current).transition().duration(prefersReducedMotion() ? 0 : 300)
        .call(zoomRef.current.translateTo, cx, cy);
      x = size.w / 2;
      y = size.h / 2;
    }
    setHover({ key, x, y, kb: true });
    setAnnounce(describeArea ? describeArea(key) : '');
  };
  // The nearest area in an arrow's direction, from the focused one's center
  const stepFrom = (key, dx, dy) => {
    const from = shapeByKey.get(key);
    if (!from?.bounds) return null;
    const [fx, fy] = centerOf(from);
    let best = null;
    let bestScore = Infinity;
    for (const sh of shapes) {
      if (sh.key === key || !sh.bounds) continue;
      const [x, y] = centerOf(sh);
      const vx = x - fx;
      const vy = y - fy;
      const along = vx * dx + vy * dy;
      if (along <= 0) continue;
      const across = Math.abs(vx * dy - vy * dx);
      if (across > along * 1.7) continue; // within about 60 degrees
      const score = along + across * 2;
      if (score < bestScore) { bestScore = score; best = sh.key; }
    }
    return best;
  };
  const onKeyDown = (event) => {
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (dirs[event.key]) {
      event.preventDefault();
      const start = kbKey || target?.key;
      const startShape = start && shapeByKey.get(start) ? start : null;
      if (!startShape) {
        // Nothing focused yet: the area nearest the middle of the view
        const t = tRef.current;
        const mx = (size.w / 2 - t.x) / t.k;
        const my = (size.h / 2 - t.y) / t.k;
        const first = nearestShape(shapes, mx, my);
        if (first) focusArea(first);
        return;
      }
      const next = stepFrom(startShape, ...dirs[event.key]);
      if (next) focusArea(next);
    } else if ((event.key === 'Enter' || event.key === ' ') && kbKey) {
      event.preventDefault();
      // Placing a point (the radius tool): at the focused area's center
      const sh = shapeByKey.get(kbKey);
      if (pickPoint && onMapPoint && sh?.bounds) onMapPoint(...centerOf(sh));
      else onAreaClick(kbKey);
    } else if (event.key === '+' || event.key === '=') {
      zoomBy(1.6);
    } else if (event.key === '-' || event.key === '_') {
      zoomBy(1 / 1.6);
    }
  };

  const hoverShape = hover?.key ? shapeByKey.get(hover.key) : null;
  const tip = hover ? (hover.key ? tooltipFor(hover.key) : dotTooltip?.(hover.dot, hover.touch)) : null;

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
        className={`dm-svg${pickPoint ? ' dm-svg-point' : onDotClick && hover?.dot != null ? ' dm-svg-pick' : ''}`}
        width={size.w || undefined}
        height={size.h || undefined}
        role="group"
        aria-label={ariaLabel}
        aria-describedby={`${kbHelpId}`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => { if (hoverRef.current?.kb) setHover(null); }}
        onPointerMove={onPointerMove}
        onPointerDown={(e) => { lastPointer.current = e.pointerType || 'mouse'; }}
        onPointerLeave={(e) => { if (e.pointerType !== 'touch') setHover(null); }}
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
        </g>
      </svg>

      <canvas className="dm-dot-canvas" ref={canvasRef} aria-hidden="true" />

      {/* Outlines above the dots: the selected market, and the one under the pointer */}
      <svg className="dm-overlay" width={size.w || undefined} height={size.h || undefined} aria-hidden="true" focusable="false">
        <g ref={overRef} transform={tRef.current.toString()}>
          {selected && (
            <g className="dm-selected">
              <path className="dm-selected-halo" d={selected} />
              <path className="dm-selected-line" d={selected} />
            </g>
          )}
          {hoverShape && <path className="dm-hover" d={hoverShape.d} />}
          {/* The radius tool's circle */}
          {circle && (
            <g className="dm-circle">
              <circle cx={circle.cx} cy={circle.cy} r={circle.r} className="dm-circle-area" />
              <circle cx={circle.cx} cy={circle.cy} r={circle.r} className="dm-circle-line" />
            </g>
          )}
          {/* Leader lines from small states to their labels in the Atlantic */}
          <g className="dm-callouts" ref={calloutRef}>
            {labels?.filter((l) => l.callout).map((l) => (
              <path key={l.key} d={`M${l.callout[0]} ${l.callout[1]}L${l.x - 3} ${l.y}`} />
            ))}
          </g>
        </g>
      </svg>

      <div className="dm-labels" ref={labelRef} aria-hidden="true">
        {labels?.map((l) => (
          <span
            key={l.key}
            className={`dm-label${l.inset ? ' dm-label-inset' : ''}${l.callout ? ' dm-label-callout' : ''}${l.small ? ' dm-label-small' : ''}`}
            data-x={l.x}
            data-y={l.y}
            data-fw={l.fit ? l.fit[0] : undefined}
            data-fh={l.fit ? l.fit[1] : undefined}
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
      <p id={kbHelpId} className="dm-visually-hidden">
        Use the arrow keys to move between areas, Enter to open one, Escape to go back up, and plus or minus to zoom.
      </p>
      <p className="dm-visually-hidden" aria-live="polite">{announce}</p>
      {children}
    </div>
  );
}

export default memo(forwardRef(MapView));
