/** five.mts TREE [years] [on|off] [seed]: the five banks of the fee concentration (by number), their group, and what each business of theirs earns and costs, year by year. */
import { shipped, switched } from './u37-bench.mts';
const [tree, years = '20', mode = 'on', seed = 'FAILURES-4'] = process.argv.slice(2) as [string, string, string, string];
const FIVE = [4152, 2931, 1025, 2851, 2544], acc = new Map<number, any>();
const zero = () => ({ fees: 0, expense: 0, net: 0, dividends: 0, assets: 0, by: [0, 0, 0, 0, 0], paid: 0, people: 0 });
const b = await shipped(tree, switched(mode === 'on'), { checkInvariants: false, observeIndustry: (x: any) => { const r = acc.get(x.bank) ?? zero(); acc.set(x.bank, r); for (const k of ['fees', 'expense', 'net', 'dividends'] as const) r[k] += x[k]; r.assets += x.assets / 12; if (x.business) { x.business.fees.forEach((v: number, k: number) => { r.by[k] += v; }); r.paid += x.business.paid; r.people += x.business.people; } } });
const { engine } = b, model = engine.industry, s = b.idle(seed), M = (x: number) => (x / 1e6).toFixed(1);
for (let y = 1; y <= Number(years); y++) {
  acc.clear(); for (let m = 0; m < 12; m++) engine.advanceMonth(s);
  if (y > 1 && y % 5) continue;
  const group = [...acc].filter(([k]) => model.peerGroup[k] === 3), of = (f: (r: any) => number) => group.reduce((n, [, r]) => n + f(r), 0), five = FIVE.reduce((n, k) => n + (acc.get(k)?.fees ?? 0), 0), ranked = [...group].sort((p, q) => q[1].fees - p[1].fees), top = ranked.slice(0, 5);
  const all = [...acc.values()], returns = [...acc].filter(([, r]) => r.assets > 0 && r.net / r.assets > 0.03).length;
  console.log(`PLAY YEAR ${y} ${mode}: group of ${group.length} earns fees $${M(of((r) => r.fees))}M on $${M(of((r) => r.assets))}M, return ${(100 * of((r) => r.net) / of((r) => r.assets)).toFixed(3)}%; the five ${(100 * five / of((r) => r.fees)).toFixed(3)}%; the largest five now ${top.map(([k]) => k).join()} ${(100 * top.reduce((n, [, r]) => n + r.fees, 0) / of((r) => r.fees)).toFixed(3)}%; all banks return ${(100 * all.reduce((n, r) => n + r.net, 0) / all.reduce((n, r) => n + r.assets, 0)).toFixed(3)}%; ${returns} banks over 3%`);
  if (y === 1 || y % 10 === 0) for (const k of FIVE) { const r = acc.get(k); if (r) console.log(`PLAY   BANK ${k}: assets $${M(r.assets)}M fees ${M(r.fees)} = accounts, trust, brokerage, homes, trading ${r.by.map(M).join(' ')} rest ${M(r.fees - r.by.reduce((n: number, v: number) => n + v, 0))}; costs ${M(r.expense)} of them paid away ${M(r.paid)} people ${M(r.people)}; net ${M(r.net)} dividends ${M(r.dividends)}`); }
}
process.exit(0);
