import { installed } from '../bin/warehouse-corrections';
import { expect, it } from 'vitest';
import { warehouseOrders, type WarehouseOrders } from '@denovo/config';
import { desk, engine, notices, opening, play, row, sign } from '../bin/warehouse';
import type { GameState } from '../src/index';
import { hashString, hex64 } from '../src/core/hash';

function required<T>(x: T | undefined) {
  if (x === undefined) throw Error('Missing warehouse evidence');
  return x;
}
let saved: ReturnType<typeof engine.save> | undefined;
function active() {
  if (!saved) {
    const s = opening();
    play(s, 10);
    saved = engine.save(s);
  }
  return engine.load(saved);
}
const current = (s: GameState) => required(row(s)?.warehouse);
function service(s: GameState, warehouse: WarehouseOrders) {
  return { month: s.meta.monthIndex, lines: [{ id: 1, policy: required(desk(s)).policy, warehouse }] };
}
const renewal: WarehouseOrders = { notices: [{ id: 1, status: 'renew' }] };
it.each(['runoff', 'convert'] as const)('rejects renewal with %s atomically in every signing order', action => {
  const s = active();
  play(s, 5);
  const business = action === 'runoff' ? { action, month: 27, id: 1 } :
    { action, month: 27, id: 1, counterparty: 'provider', setupCents: 10000, bankShare: 0.7 };
  const edit = { service: service(s, renewal) };
  for (const first of [null, edit, { business }]) {
    const t = engine.load(engine.save(s));
    if (first) sign(t, first);
    const before = engine.hash(t);
    expect(engine.submitDecisions(t, !first ? { ...edit, business } : first === edit ? { business } : edit).ok).toBe(false);
    expect(engine.hash(t)).toBe(before);
    const copy = engine.load(engine.save(t));
    expect(engine.forecast(engine.loadForecast(engine.forecastPacket(copy)), { months: 1 })).toEqual(engine.forecast(t, { months: 1 }));
    play(t); play(copy);
    expect(engine.hash(t)).toBe(engine.hash(copy));
    if (first && first !== edit) expect(current(t).renewed).toBe(0);
  }
  sign(s, { business });
  required(desk(s)).warehouseOrders = renewal;
  expect(() => engine.load(engine.save(s))).toThrow();
});
it.each([-0.2, 0.5])('retains dated instructions through interruption and runoff with overlay %s', overlay => {
  const s = active();
  notices(s, { notices: [{ id: 2, status: 'hold' }] });
  notices(s, { notices: [{ id: 2, status: 'failed' }] });
  sign(s, { modes: { allowance: 'manual' }, allowance: { overlay }, business: { month: 24, id: 1, action: 'runoff' } });
  const release: WarehouseOrders = { notices: [{ id: 2, status: 'discharge', failedAt: 23, verified: true }] };
  s.incidents.tail = 1;
  notices(s, release);
  const x = current(s);
  expect(x).toMatchObject({ frozen: 39404244, queued: 39404244, discharged: 0, recovered: 0, estate: 60595756 });
  expect(row(s)?.reserves?.unused).toBe(39404244 + Math.round((x.reserve - 39404244) * (1 + overlay)));
  expect(engine.submitDecisions(s, { service: service(s, release) }).ok).toBe(false);
  s.incidents.tail = 1;
  play(s);
  const file = required(current(s).book.lines.find(f => f.id === 2)?.parcels[0]);
  expect(file.releaseAt).toBe(24);
  file.releaseAt = 25;
  expect(() => engine.load(engine.save(s))).toThrow();
  file.releaseAt = 24;
  s.incidents.tail = 0;
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
  play(copy); play(s);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(current(s)).toMatchObject({ frozen: 0, queued: 0, discharged: 39404244, recovered: 54536180 });
  play(s);
  expect(current(s)).toMatchObject({ discharged: 0, recovered: 0 });
});
it('keeps stale collateral inside unused beyond expiry until verified withdrawal', () => {
  const s = active();
  for (let i = 1; i <= 5; i++) {
    notices(s, { notices: [{ id: 2, status: 'hold' }] });
    const tender = required(current(s).book.lines.find(f => f.id === 2)?.parcels.find(p => p.pending));
    expect(tender.waiting).toBe(30 * i);
    if (i >= 3) expect(current(s).pendingDeficiency).toBe(39404244);
  }
  sign(s, { business: { month: 27, id: 1, action: 'runoff' } });
  play(s, 8);
  const x = current(s);
  expect(x).toMatchObject({ pending: 39404244, unused: 39404244, pendingBase: 0, late: 0, frozen: 0, draw: 0, fees: 0, interest: 0 });
  expect(x.reserve).toBeGreaterThan(0);
  expect(desk(s)?.completed).toBeUndefined();
  const id = '1/2/22/0';
  const withdraw = (parcel: string): WarehouseOrders => ({ notices: [{ id: 2, status: 'withdraw', parcel, verified: true }] });
  expect(warehouseOrders.safeParse({ notices: [{ id: 2, status: 'withdraw', parcel: id }] }).success).toBe(false);
  expect(engine.submitDecisions(s, { service: service(s, withdraw('1/3/22/0')) }).ok).toBe(false);
  s.incidents.tail = 1;
  notices(s, withdraw(id));
  expect(current(s).queued).toBe(39404244);
  s.incidents.tail = 0;
  const copy = engine.load(engine.save(s));
  play(copy);
  expect(current(copy)).toMatchObject({ discharged: 39404244, unused: 0, pending: 0, reserve: 0, fees: 0, interest: 0 });
  expect(desk(copy)?.completed).toBeUndefined();
  play(copy);
  expect(desk(copy)?.completed).toBe(37);
  engine.load(engine.save(copy));
});
it('rechecks eligibility and current marked advance before remittance', () => {
  const s = active();
  s.incidents.tail = 1; play(s);
  s.incidents.tail = 0;
  expect(current(s).book.lines.flatMap(f => f.parcels.filter(p => p.pending && p.id.endsWith('/20'))).map(p => p.waiting)).toEqual([10, 10, 10, 10, 10]);
  const pending = current(s).pending;
  const denied = engine.load(engine.save(s));
  notices(denied, { notices: [{ id: 2, status: 'ineligible' }] });
  play(denied);
  expect(current(denied).tape.find(p => p.id === '1/2/22/0')).toMatchObject({ action: 'deficient', fee: 0, interest: 0 });
  play(s);
  const x = current(s);
  expect(x.curtailed).toBe(146923);
  expect(x.draw + x.curtailed).toBe(pending);
  expect(x.unused + x.balance).toBe(13e8);
  for (const p of x.tape.filter(p => p.action === 'draw' || p.action === 'turn')) {
    expect(p.amount).toBeLessThanOrEqual(Math.floor(Math.round(p.face * (1 - 0.15 * x.input.stress)) * 95 / 100));
    expect(p.fee).toBe(Math.round(p.amount / 800));
  }
});
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 739526311.
it('rejects changed lock and capacity even with a refreshed input check and no change in awards', () => {
  const s = active();
  const x = current(s), u = x.input;
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 739526311; with repair 1 alone
  // 739636607. The bank has earned $5,073 more cash by month 20: interest that borrowers behind on their loans now pay when they catch up, and a little
  // less tax on what it sets aside for losses.
  expect(u.cash).toBe(740033613);
=======
  expect(u.cash).toBe(689499424);
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
  for (const field of ['cash', 'capital', 'leverage', 'cet1', 'total', 'aggregate', 'single'] as const) {
    const v = u[field];
    u[field] = field === 'cash' ? 0 : v + 1;
    x.inputCheck = hex64(hashString(JSON.stringify(u)));
    expect(() => engine.load(engine.save(s))).toThrow();
    u[field] = v;
  }
  u.underwriting.netCash++;
  u.cash++;
  x.inputCheck = hex64(hashString(JSON.stringify(u)));
  expect(() => engine.load(engine.save(s))).toThrow();
  const t = active();
  required(desk(t)?.history[4]?.warehouse).input.underwriting.equity++;
  expect(() => engine.load(engine.save(t))).toThrow();
  const packet = active();
  current(packet).input.leverage = 0;
  expect(() => engine.loadForecast(engine.forecastPacket(packet))).toThrow();
});
// 2026-12-23, 9.27: the other banks now sell loans to one another, which moves the desk's allocated costs by up to $0.60.
// With their listings off, the pins before stand: [139903990, 142573247] and [113559007, 116378106].
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
// 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 1320664230 [135291412,
// 138249825], 51555981 [134830931, 134830931], 1219644026 [139903930, 142573188], 1219123723 [113558954, 116378052]; with repair 1 alone 1320664103
// [135290268, 138248679], 51555694 [134828963, 134828963], 1219643757 [139900952, 142570588], 1219123637 [113559474, 116378674]. The third moves most,
// by about $8,000: at the staffing review of month 48 the bank's last twelve months now read a profit of $5,626 where they read a loss of $20,297, so
// for a quarter it does not run lean and the desk carries its share of the staff.
it.each([
  { replace: false, competing: false, retain: true, stock: 13, peak: 1320664219, losses: [135283881, 138249664] },
  { replace: false, competing: false, retain: false, stock: 0, peak: 51555710, losses: [134829038, 134829038] },
  { replace: true, competing: false, retain: true, stock: 12, peak: 1219645101, losses: [140705545, 143358356] },
  { replace: true, competing: true, retain: true, stock: 12, peak: 1219124458, losses: [113559315, 116384880] }
=======
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: peaks 1320664230, 51555981, 1219644026, 1219123723;
// losses [135291412, 138249825], [134830931, 134830931], [139903930, 142573188], [113558954, 116378052]. In the third the bank no longer runs lean when the desk hires, and it takes both lenders at once.
it.each([
  { replace: false, competing: false, retain: true, stock: 13, peak: 1320611885, losses: [134922015, 137907857] },
  { replace: false, competing: false, retain: false, stock: 0, peak: 51502227, losses: [134569687, 134569687] },
  { replace: true, competing: false, retain: true, stock: 12, peak: 1227239582, losses: [159794253, 162451960] },
  { replace: true, competing: true, retain: true, stock: 12, peak: 1219061192, losses: [114485766, 117300348] }
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
])('ties actual installation, replacement $replace, competing $competing, retain $retain', args => {
  const x = installed(args.replace, args.competing, args.retain);
  expect(x.peak).toBe(args.peak);
  expect(x.blocked).toBe(args.retain ? null : 12);
  expect(x.months.at(-1)?.stock).toBe(args.stock);
  expect(Math.max(...x.months.map(h => h.claims))).toBe(args.competing ? 271349583 : 0);
  expect(x.results.map(h => -h.cumulative)).toEqual(args.losses);
  for (const h of x.results) expect(h).toMatchObject({ crossings: [], reversalsAndRecoveries: [], fundedRecovery: null });
});
