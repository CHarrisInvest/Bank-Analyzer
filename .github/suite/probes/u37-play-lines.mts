/** play-lines.mts TREE seed [months]: random play on five invented banks: how they are liked, short of capital or not, capital lost so that they close, businesses started and wound down, an agency of the player's hiring, pricing and winding down; every month the contests tied by a reckoning of its own, saved and loaded. */
import { random } from './probe.mts';
const tree = process.argv[2]!, seed = Number(process.argv[3] ?? 1), months = Number(process.argv[4] ?? 36), R = tree + '/packages/sim/';
const L = await import(R + 'bin/industry-lines.ts'), A = await import(R + 'bin/agency.ts'), sim = await import(R + 'src/index.ts');
const base = L.switched(true), engine = L.bench({ ...base, industryBusinesses: { ...base.industryBusinesses, entry: { ...base.industryBusinesses.entry, pace: 1 } } }, {}, seed % 2 === 0), model = engine.industry, n = model.count, F = sim.FAMILIES, C = engine.markets.counties, W = model.sheet.count;
const start = A.openAgency(undefined, undefined, undefined, engine);
let z = seed * 7919 + 17; const u = () => { z = (z * 48271) % 2147483647; return z / 2147483647; };
const total = (s: any, k: number, j: number) => { const b = s.industry.businesses; let t = 0; for (let i = 0; i < n; i++) t += b.stock[i * F + k]; for (let p = 0; p <= C; p++) t += b.outside[j * (C + 1) + p]; return t; };
const held = (s: any, pool: string) => new Map<number, number>((s.entityBooks?.services?.markets ?? []).filter((p: any) => p.pool === pool).map((p: any) => [p.county, p.awards.reduce((t: number, w: any) => t + w.stock, 0)]));
let last: any = null, checked = 0, closed = 0;
const snap = (s: any) => ({ trust: total(s, 1, 0), offices: total(s, 2, 1), wealth: held(s, 'wealth'), insurance: held(s, 'insurance'), closed: s.industry.failures.length });
const play = (s: any, k = 1) => { for (let i = 0; i < k && s.status === 'active'; i++) engine.advanceMonth(s); };
let opened = 0, ended = 0; const sales: Record<string, number> = {}; let was: any = null;
const standing = (book: any, at: number) => (book.ramp[at] > 0 ? 'growing' : book.closing[at] > 0 ? 'closing' : book.team[at] > 0 ? 'has it' : 'none');
const disturb = (s: any) => { const i = s.industry, book = i.businesses;
  // A year's losses where the dice say: with a config a hundred times as eager, the engine's own Januaries start and close.
  if (u() < 0.6) { const at = Math.floor(u() * n) * F + 1 + Math.floor(u() * 3); if (book.team[at] > 0 && !(book.ramp[at] > 0)) book.earned[at] = -1e9; }
  if (u() < 0.3) { const b = Math.floor(u() * n); i.satisfaction[b] = Math.round(u() * 60 - 30); i.brand[b] = u() - 0.5; }
  // Every bank kept rich enough to buy, whatever its size, one of them barred by an action, and one failing now and then.
  for (let b = 0; b < n; b++) if (i.closed[b] < 0 && model.filed[b] === 1) { i.camels.fill(2, b * 7, b * 7 + 7); i.enforcement[b] = u() < 0.3 ? 5 : 0; const assets = model.sheet.assetSign.reduce((t: number, g: number, l: number) => t + g * i.sheet[b * W + l], 0); if (assets < 3e9) { i.sheet[b * W + model.sheet.retainedEarnings] += 3e9; i.sheet[b * W + model.sheet.cash] += 3e9; } }
  if (u() < 0.08) { const b = Math.floor(u() * n); if (i.closed[b] < 0 && model.filed[b] === 1) { const at = b * W, eq = model.sheet.equity.reduce((t: number, l: number) => t + i.sheet[at + l], 0) + 1e6, cash = at + model.sheet.cash, plug = at + model.sheet.plugBorrowing; i.sheet[at + model.sheet.retainedEarnings] -= eq; i.sheet[cash] -= eq; if (i.sheet[cash] < 0) { i.sheet[plug] -= i.sheet[cash]; i.sheet[cash] = 0; } } } };
const orders = { quiet: () => ({}), runoff: (s: any) => (u() < 0.05 ? { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } } : {}), premium: () => ({ loanOffered: {} }) };
random({ engine, play }, start, orders as any, { seed, months, chance: 0.3, after: (s: any) => {
  const now = snap(s);
  if (last && now.closed === last.closed) { // A closing moves clients between columns and off the list; the months without one are reckoned here.
    const g = (c: number) => (s.regional ? s.regional.growth[c] / 12 : 0), rates = Array.from({ length: C }, (_, c) => g(c)), low = 1 + Math.min(0, ...rates), high = 1 + Math.max(0, ...rates);
    const won = (pool: 'wealth' | 'insurance', each: number) => { let t = 0; for (const [c, q] of now[pool]) t += (q - (last[pool].get(c) ?? 0) * (1 + g(c))) * each; return t; };
    const cfg = engine.catalog.config.service.pools;
    for (const [name, key, w] of [['trust', 'trust', won('wealth', cfg.wealth.unit)], ['brokerage and insurance', 'offices', won('insurance', cfg.insurance.fee * 12 / 100)]] as const) { const got = (now as any)[key] + w, was = (last as any)[key]; if (got < was * low - 1 || got > was * high + 1) throw Error(`${name} does not tie: ${was} became ${(now as any)[key]} with ${w} won`); checked++; }
  } else if (last) closed += now.closed - last.closed;
  opened = Math.max(opened, s.industry.businesses.ramp.reduce((t: number, v: number) => t + (v > 0 ? 1 : 0), 0)); ended = Math.max(ended, s.industry.businesses.closing.reduce((t: number, v: number) => t + (v > 0 ? 1 : 0), 0));
  // What each whole bank sold brought to what its buyer had, as the month before left them.
  if (was) for (const f of s.industry.failures.slice(was.failures)) if (f.kind === 'wholeBank') for (let k = 1; k < 4; k++) { const key = `${standing(was.book, f.bank * F + k)} to ${standing(was.book, f.buyer * F + k)}`; if (!key.startsWith('none')) sales[key] = (sales[key] ?? 0) + 1; }
  const bad = [...sim.businessFailures(model, engine.catalog.config.industryBusinesses, s.industry), ...sim.industryFailures(model, s.industry)]; if (bad.length) throw Error(bad.join('; '));
  disturb(s); last = snap(s); was = { failures: s.industry.failures.length, book: structuredClone(s.industry.businesses) };
} });
console.log('SOLD', JSON.stringify(sales)); console.log(`PLAY seed ${seed}: ${checked} contests tied, ${closed} banks closed, at most ${opened} growing and ${ended} winding down at once`); process.exit(0);
