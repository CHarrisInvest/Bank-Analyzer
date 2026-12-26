/** sales.mts TREE seed [months]: thirty invented banks that file, start, lose money on and wind down businesses, one of them failing every other month and others rich enough to buy it: every month saved, loaded and compared, and what was sold to whom counted by the state of the business on both sides. */
const tree = process.argv[2]!, seed = Number(process.argv[3] ?? 1), months = Number(process.argv[4] ?? 60), R = tree + '/packages/sim/';
const L = await import(R + 'bin/industry-lines.ts'), T = await import(R + 'bin/treasury.ts'), sim = await import(R + 'src/index.ts');
let z = seed * 7919 + 17; const u = () => { z = (z * 48271) % 2147483647; return z / 2147483647; };
const M = 1e6, plain = L.BANKS[4].values, lines = [{}, { incFiduciary: 1 * M }, { incBrokerageInsurance: 1 * M }, { incMortgageBanking: 2 * M }, { incFiduciary: 1 * M, incBrokerageInsurance: 0.5 * M, incMortgageBanking: 1 * M }];
const banks = [...L.BANKS.slice(0, 4), ...Array.from({ length: 30 }, (_, i) => ({ name: `Small ${i}`, values: { ...plain, incMortgageBanking: 0, incServiceCharges: i % 2 ? 0.5 * M : 0, ...lines[i % 5] } }))];
const base = L.switched(true), config = { ...base, industryBusinesses: { ...base.industryBusinesses, entry: { ...base.industryBusinesses.entry, pace: 1 } } };
const engine = sim.createEngine(config, { checkInvariants: true, assets: L.assets(false, banks, banks.map((b: any) => (b.values.incFiduciary ? 200 * M : 0))) }), m = engine.industry, n = m.count, F = sim.FAMILIES, W = m.sheet.count;
const s = engine.newGame({ ...T.setup, seed: `SALES-${seed}` }), sales: Record<string, number> = {}; let loads = 0, whole = 0, other = 0;
const add = (b: number, amount: number) => { const i = s.industry; for (const l of [m.sheet.retainedEarnings, m.sheet.cash]) i.sheet[b * W + l] += amount; const c = b * W + m.sheet.cash; if (i.sheet[c] < 0) { i.sheet[b * W + m.sheet.plugBorrowing] -= i.sheet[c]; i.sheet[c] = 0; } };
const of = (book: any, at: number) => (book.ramp[at] > 0 ? 'growing' : book.closing[at] > 0 ? 'closing' : book.losing[at] > 0 ? 'losing' : book.team[at] > 0 ? 'standing' : 'none');
const equity = (b: number) => m.sheet.equity.reduce((t: number, l: number) => t + s.industry.sheet[b * W + l], 0), pick = () => { const open = Array.from({ length: n }, (_, b) => b).filter((b) => b > 3 && s.industry.closed[b] < 0); return open[Math.floor(u() * open.length)]!; };
engine.advanceMonth(s);
for (let k = 1; k < months; k++) {
  const i = s.industry, book = i.businesses, open = i.closed.reduce((t: number, c: number) => t + (c < 0 ? 1 : 0), 0);
  for (let at = 0; at < book.team.length; at++) if (at % F > 0 && at % F < 4 && book.team[at] > 0 && !book.ramp[at] && u() < 0.5) book.earned[at] = -1e9;
  for (let b = 0; b < n; b++) if (i.closed[b] < 0 && m.filed[b] === 1) { i.camels.fill(2, b * 7, b * 7 + 7); i.enforcement[b] = b < 4 ? 5 : 0; }
  if (k > 6 && open > 8 && u() < 0.5) { const failing = pick(); let buyer = pick(); while (buyer === failing) buyer = pick(); if (equity(buyer) < 3e9) add(buyer, 3e9); if (equity(failing) < 1e9) add(failing, -equity(failing) - 20 * M); }
  const before = { failures: i.failures.length, book: structuredClone(book) };
  engine.advanceMonth(s);
  for (const f of s.industry.failures.slice(before.failures)) { if (f.kind === 'wholeBank') whole++; else other++; if (f.buyer >= 0) for (let j = 1; j < 4; j++) { const key = `${of(before.book, f.bank * F + j)} to ${of(before.book, f.buyer * F + j)}`; sales[key] = (sales[key] ?? 0) + 1; } }
  try { if (engine.hash(engine.load(engine.save(s))) !== engine.hash(s)) throw Error('reload differs'); loads++; } catch (e: any) { console.log(`BAD seed ${seed} month ${k}: ${e.message}`); process.exit(1); }
}
console.log(`PLAY seed ${seed}: ${loads} saves loaded, ${whole} whole banks sold, ${other} closed otherwise`, JSON.stringify(sales)); process.exit(0);
