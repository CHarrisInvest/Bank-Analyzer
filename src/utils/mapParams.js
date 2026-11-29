/**
 * The deposit map's settings as its link carries them ("?by=hc&inst=628"),
 * read and written in one place. No React, so the unit tests run it under
 * plain Node.
 */

import { COLORS, METRICS, SHADING_OPTIONS, SHAPES } from '../components/depositMap/metrics.js';
import { parseAreaKey } from './depositMarket.js';
import { SCHEMES, parseFilter } from './marketAdjust.js';
import { RADII, parsePoint } from './radius.js';

export const TOOLS = ['merger', 'radius'];

export const GEOS = ['state', 'msa', 'county'];

// Institutions shown on the map at once, each with its own marker
export const MAX_SELECTED = 5;
export const COLOR_KEYS = COLORS.map((c) => c.key);
export const SHAPE_KEYS = SHAPES.map((sh) => sh.key);
const SHADES = SHADING_OPTIONS.map((o) => o.value);

/** Selected institutions, in the order they were chosen ("inst=628,3510"). */
export function parseSelection(raw) {
  const ids = [];
  for (const id of String(raw || '').split(',')) {
    const v = id.trim();
    if (v && !ids.includes(v) && ids.length < MAX_SELECTED) ids.push(v);
  }
  return ids;
}

/**
 * Each selected institution's color ("colors=red,navy") or shape
 * ("shapes=circle,triangle"): the one asked for if it's valid and not taken,
 * otherwise the first free one in the default order. They're stored, not
 * derived from position, so taking one institution off the map never changes
 * the others' markers.
 */
export function assignKeys(sel, wanted, options) {
  const used = new Set();
  const keys = sel.map((_, i) => {
    const k = wanted?.[i];
    if (k && options.includes(k) && !used.has(k)) { used.add(k); return k; }
    return null;
  });
  return keys.map((k) => {
    if (k) return k;
    const free = options.find((o) => !used.has(o));
    used.add(free);
    return free;
  });
}

/**
 * The settings a link asks for, with defaults for anything it leaves out or
 * gets wrong. index is the year list (index.json), or null before it loads.
 */
export function readParams(sp, index) {
  const years = index?.years?.map((y) => y.year) || [];
  const y = Number(sp.get('year'));
  const geo = sp.get('geo');
  const metric = sp.get('metric');
  const sel = parseSelection(sp.get('inst'));
  const view = sp.get('view');
  const shade = sp.get('shade');
  return {
    year: years.includes(y) ? y : index?.latest ?? null,
    by: sp.get('by') === 'hc' ? 'hc' : 'bank',
    geo: GEOS.includes(geo) ? geo : 'state',
    area: parseAreaKey(sp.get('area')),
    sel,
    colors: assignKeys(sel, String(sp.get('colors') || '').split(','), COLOR_KEYS),
    shapes: assignKeys(sel, String(sp.get('shapes') || '').split(','), SHAPE_KEYS),
    // The institution whose profile the panel shows: one of the selected.
    // Older links say view=inst, meaning the first selected institution.
    view: view === 'inst' ? sel[0] || null : (view && sel.includes(view) ? view : null),
    shade: SHADES.includes(shade) ? shade : 'blue',
    metric: Object.hasOwn(METRICS, metric) ? metric : 'deposits',
    // Branches are off unless the link turns them on. A link that selects
    // institutions and says nothing about branches is an older one, from
    // when branches were on by default: it opens with them on. (Links now
    // say branches=on or branches=off whenever institutions are selected.)
    branches: sp.has('branches') ? sp.get('branches') === 'on' : sel.length > 0,
    others: sp.get('others') !== 'off',
    locked: sp.get('lock') === 'on',
    // Leave out single-office deposit concentrations ("excl=on")
    excl: sp.get('excl') === 'on',
    // Only one class of institution ("only=cls-n"), and branch dots colored
    // by a scheme ("color=size")
    only: parseFilter(sp.get('only'))?.value || null,
    color: Object.hasOwn(SCHEMES, sp.get('color')) ? sp.get('color') : null,
    // A tool in the panel ("tool=merger" screens the first two selected
    // institutions; "tool=radius" ranks the offices within r miles of a
    // point, "at=48_32.78_-96.8")
    tool: TOOLS.includes(sp.get('tool')) ? sp.get('tool') : null,
    at: parsePoint(sp.get('at'))?.value || null,
    r: RADII.includes(Number(sp.get('r'))) ? Number(sp.get('r')) : 10,
  };
}

/** The link for a set of settings: only what differs from the defaults. */
export function writeParams(p, index) {
  const out = new URLSearchParams();
  if (p.year && index && p.year !== index.latest) out.set('year', String(p.year));
  if (p.by === 'hc') out.set('by', 'hc');
  if (p.geo !== 'state') out.set('geo', p.geo);
  if (p.area) out.set('area', typeof p.area === 'string' ? p.area : p.area.key);
  const sel = parseSelection(p.sel.join(','));
  if (sel.length) out.set('inst', sel.join(','));
  // Markers only need saying when they differ from the defaults, in order
  const colors = assignKeys(sel, p.colors, COLOR_KEYS);
  if (colors.some((k, i) => k !== COLOR_KEYS[i])) out.set('colors', colors.join(','));
  const shapes = assignKeys(sel, p.shapes, SHAPE_KEYS);
  if (shapes.some((k, i) => k !== SHAPE_KEYS[i])) out.set('shapes', shapes.join(','));
  if (p.view && sel.includes(p.view)) out.set('view', p.view);
  if (p.shade !== 'blue') out.set('shade', p.shade);
  if (p.metric !== 'deposits') out.set('metric', p.metric);
  if (p.branches) out.set('branches', 'on');
  else if (sel.length) out.set('branches', 'off'); // (see readParams: without it, a selection means on)
  if (sel.length && !p.others) out.set('others', 'off'); // only means something with institutions selected
  if (p.locked) out.set('lock', 'on');
  if (p.excl) out.set('excl', 'on');
  if (p.only && parseFilter(p.only)) out.set('only', p.only);
  if (p.color && Object.hasOwn(SCHEMES, p.color)) out.set('color', p.color);
  if (TOOLS.includes(p.tool)) out.set('tool', p.tool);
  if (p.tool === 'radius' && parsePoint(p.at)) out.set('at', parsePoint(p.at).value);
  if (p.tool === 'radius' && p.r !== 10 && RADII.includes(p.r)) out.set('r', String(p.r));
  return out;
}

/**
 * Adding an institution to the map: it takes the first color and shape no
 * other one is using, and branches come on so its offices show. Null when
 * the map is already full or it's already there.
 */
export function withAdded(p, id) {
  if (p.sel.includes(id) || p.sel.length >= MAX_SELECTED) return null;
  const sel = [...p.sel, id];
  return {
    sel,
    colors: assignKeys(sel, p.colors, COLOR_KEYS),
    shapes: assignKeys(sel, p.shapes, SHAPE_KEYS),
    branches: true,
  };
}
