/**
 * Branch footprints on bank pages: how the map is framed, where its link
 * goes, and that the committed footprint files agree with the year's data.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fitView, footprintMapPath } from '../../src/utils/footprintView.js';

const SOD = fileURLToPath(new URL('../../public/data/sod/', import.meta.url));
const readJson = (rel) => JSON.parse(readFileSync(SOD + rel, 'utf-8'));

const contains = (view, x, y) => x >= view[0] && x <= view[0] + view[2] && y >= view[1] && y <= view[1] + view[3];

test('the footprint view holds every office, at the asked-for shape', () => {
  const fp = {
    branches: 3,
    points: [100, 200, 400, 250, 640, 410],
    states: [{ code: '01', branches: 3 }],
  };
  for (const aspect of [1.6, 2, 1.5]) {
    const view = fitView(fp, null, aspect);
    assert.ok(Math.abs(view[2] / view[3] - aspect) < 1e-9);
    for (let i = 0; i < fp.points.length; i += 2) assert.ok(contains(view, fp.points[i], fp.points[i + 1]));
    // Offices stay out of the bottom strip, where the "Open map" label sits
    assert.ok(410 <= view[1] + 0.88 * view[3]);
  }
});

test('a small bank is shown within the whole of its home state', () => {
  const shapes = new Map([['50', { bounds: [[880, 120], [905, 170]] }], ['33', { bounds: [[900, 115], [925, 175]] }]]);
  const fp = {
    branches: 10,
    points: [890, 140, 891, 141],
    states: [{ code: '50', branches: 9 }, { code: '33', branches: 1 }],
  };
  const view = fitView(fp, shapes, 1.6);
  assert.ok(contains(view, 880, 120) && contains(view, 905, 170), 'home state in view');
  // A state with under a sixth of the offices doesn't widen the view; the
  // minimum width (about three small states) is what applies here
  assert.ok(view[2] >= 80 && view[2] < 120);
});

test('with nothing placed, the view is the whole frame', () => {
  assert.deepEqual(fitView({ branches: 0, points: [], states: [] }, null, 1.5), [0, 0, 1000, 662]);
});

test('the footprint link opens the map with only that company, locked, branches showing, in its home state when it has one', () => {
  const home = new URL(footprintMapPath({ id: 'h1114940', home: 's50' }), 'https://x');
  assert.equal(home.pathname, '/deposit-market-share');
  assert.equal(home.searchParams.get('by'), 'hc');
  assert.equal(home.searchParams.get('inst'), 'h1114940');
  assert.equal(home.searchParams.get('view'), 'h1114940');
  assert.equal(home.searchParams.get('area'), 's50');
  assert.equal(home.searchParams.get('geo'), 'county');
  assert.equal(home.searchParams.get('lock'), 'on', 'selection starts locked');
  assert.equal(home.searchParams.get('branches'), 'on', 'branches show from the start');

  const national = new URL(footprintMapPath({ id: 'h1039502', home: null }), 'https://x');
  assert.equal(national.searchParams.get('inst'), 'h1039502');
  assert.equal(national.searchParams.has('area'), false);
  assert.equal(national.searchParams.has('geo'), false);
  assert.equal(national.searchParams.get('branches'), 'on');
});

test('each BankSift filer (by CIK) links to one company, and its footprint matches it', { skip: !existsSync(`${SOD}footprints.json`) }, () => {
  const { year, cols, ciks } = readJson('footprints.json');
  const core = readJson(`${year}/core.json`);
  const col = Object.fromEntries(core.parentCols.map((c, i) => [c, i]));
  const byLink = new Map();
  for (const p of core.parents) {
    const link = p[col.link];
    if (!link) continue;
    assert.ok(!byLink.has(link), `${link} is linked to more than one company`);
    byLink.set(link, p);
  }
  assert.deepEqual([...byLink.keys()].sort(), Object.keys(ciks));
  const field = Object.fromEntries(cols.map((c, i) => [c, i]));
  const cikOf = Object.fromEntries(Object.entries(ciks).map(([cik, row]) => [row[field.ticker], cik]));
  for (const t of ['JPM', 'UNB', 'GOVB']) {
    const cik = cikOf[t];
    if (!cik) continue;
    const sum = ciks[cik];
    const p = byLink.get(cik);
    // The summary the bank page carries agrees with the year's data...
    assert.equal(sum[field.id], p[col.id]);
    assert.equal(sum[field.name], p[col.name]);
    assert.equal(sum[field.branches], p[col.branches]);
    assert.equal(sum[field.deposits], p[col.deposits]);
    // ...and with the company's own map file
    const fp = readJson(`${year}/footprints/${cik}.json`);
    assert.equal(fp.id, p[col.id]);
    assert.equal(fp.branches, p[col.branches]);
    assert.ok(fp.points.length / 2 <= fp.branches);
    const b = fp.stateCols.indexOf('branches');
    assert.equal(fp.states.reduce((s, r) => s + r[b], 0), fp.branches);
    assert.equal(fp.states.length, sum[field.states]);
    if (sum[field.states] === 1) assert.ok(sum[field.onlyState], 'a one-state company names its state');
  }
});

test('a footprint spanning much of the country shows all of the lower 48', () => {
  const shapes = new Map([
    ['53', { bounds: [[60, 20], [160, 90]] }], // Washington, top left
    ['12', { bounds: [[780, 440], [880, 560]] }], // Florida, bottom right
    ['02', { bounds: [[40, 520], [200, 650]] }], // Alaska, in its inset: left out
  ]);
  const fp = { branches: 2, points: [120, 300, 700, 300], states: [{ code: '06', branches: 1 }, { code: '36', branches: 1 }] };
  const view = fitView(fp, shapes, 1.6);
  assert.ok(contains(view, 60, 20) && contains(view, 880, 560), 'Washington to Florida in view');
  // A regional footprint isn't widened
  const regional = fitView({ ...fp, points: [600, 300, 700, 320] }, shapes, 1.6);
  assert.ok(!contains(regional, 60, 20));
});
