/**
 * Framing and linking for the branch footprint on bank pages. No imports, so
 * the unit tests run it under plain Node.
 *
 * Points are in the deposit map's frame (1000 x 662, insets included), as
 * scripts/build-sod-data.mjs projects them.
 */

export const FRAME = [1000, 662];

/**
 * The part of the frame to show, as [x, y, width, height] at the given aspect
 * (width / height): every office, and the whole of each state holding a
 * sixth or more of them, so a small bank's dots sit in a recognizable place;
 * the whole of the lower 48 when the offices span much of it. The offices
 * keep to the top 88%, clear of the label in the corner.
 * @param {{points: number[], branches: number, states: {code: string, branches: number}[]}} fp
 * @param {Map<string, {bounds: number[][]}>} [stateShapes] - state outlines by FIPS code
 * @param {number} aspect
 */
export function fitView(fp, stateShapes, aspect) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (ax, ay, bx, by) => {
    x0 = Math.min(x0, ax); y0 = Math.min(y0, ay);
    x1 = Math.max(x1, bx); y1 = Math.max(y1, by);
  };
  const pts = fp.points;
  for (let i = 0; i < pts.length; i += 2) add(pts[i], pts[i + 1], pts[i], pts[i + 1]);
  const lead = fp.states.filter((s) => s.branches / fp.branches >= 1 / 6);
  if (!lead.length && fp.states.length) lead.push(fp.states[0]);
  for (const s of lead) {
    const b = stateShapes?.get(s.code)?.bounds;
    if (b) add(b[0][0], b[0][1], b[1][0], b[1][1]);
  }
  if (!Number.isFinite(x0)) return [0, 0, FRAME[0], FRAME[1]];
  // Coast to coast: show the whole of the lower 48, not a strip of it
  if (x1 - x0 > FRAME[0] * 0.45 && stateShapes) {
    for (const [code, shape] of stateShapes) {
      const n = Number(code);
      if (n > 56 || n === 2 || n === 15 || !shape?.bounds) continue;
      const b = shape.bounds;
      add(b[0][0], b[0][1], b[1][0], b[1][1]);
    }
  }

  let w = x1 - x0;
  let h = y1 - y0;
  const pad = Math.max(w, h * aspect) * 0.07;
  w += 2 * pad;
  h += 2 * pad;
  // Never closer than about three small states across
  w = Math.max(w, 80);
  h = Math.max(h, 80 / aspect);
  h /= 0.88;
  if (w / h < aspect) w = h * aspect;
  else h = w / aspect;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return [cx - w / 2, cy - 0.44 * h, w, h];
}

/**
 * The deposit map with only this company selected and its profile open: in
 * its home state, by county, when one state has most of its offices,
 * otherwise the whole country, with its branches showing. The selection starts locked, so
 * exploring the map (a tap near a branch, say) keeps the company on it.
 * @param {{id: string, home: string | null}} fp
 */
export function footprintMapPath(fp) {
  const q = new URLSearchParams();
  q.set('by', 'hc');
  if (fp.home) {
    q.set('geo', 'county');
    q.set('area', fp.home);
  }
  q.set('inst', fp.id);
  q.set('view', fp.id);
  q.set('branches', 'on');
  q.set('lock', 'on');
  return `/deposit-market-share?${q}`;
}
