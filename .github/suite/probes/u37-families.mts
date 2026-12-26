/** families.mts TREE [months] [seed]: every filed dollar placed once at the opening, then each business year by year, its contests tied, on the shipped banks. */
import { shipped, switched } from './u37-bench.mts';
const tree = process.argv[2]!, months = Number(process.argv[3] ?? 24), seed = process.argv[4] ?? 'FAILURES-1';
const line: any[] = []; const b = await shipped(tree, switched(true), { checkInvariants: true, observeIndustry: (x: any) => { line[x.bank] = x; } }), { engine, sim } = b, s = b.idle(seed), model = engine.industry, n = model.count;
const parts = { config: b.config.industryBusinesses, service: b.config.service, markets: engine.markets, severanceMonths: b.config.staffing.hiring.severanceMonths }, own = sim.createIndustryBusinesses(model, parts);
let worst = 0, off = 0; const F = sim.FAMILIES;
for (let k = 0; k < n; k++) { const all = own.placed(k), filed = all.reduce((t: number, x: any) => t + x.filed, 0), direct = model.config.income.noninterestIncome.reduce((t: number, c: string) => t + model.column(c)[k], 0); worst = Math.max(worst, Math.abs(filed - direct)); let r = own.rest[k]; for (let f = 0; f < F; f++) r += own.rates[k * F + f]; off = Math.max(off, Math.abs(r - model.rates.noninterestIncome[k])); }
console.log(`PLACED ${n} banks: the most any is off by $${worst}, and of its yield ${off}`);
const show = () => { const v = engine.industryBusinesses(s)!; const T = (x: number) => (x / 1e9).toFixed(2); let fees = 0, cost = 0, ni = 0; for (const x of line) if (x && s.industry.closed[x.bank] < 0) { fees += x.fees; cost += x.expense; ni += x.net; }
  console.log(`PLAY month ${s.meta.monthIndex}: ${v.families.map((f: any) => `${f.family} ${f.banks}${f.starting || f.closing ? ` (${f.starting} new, ${f.closing} closing)` : ''} $${T(f.income)}B paid ${T(f.paid)} people ${T(f.people)}${f.share === null ? '' : ` share ${(f.share * 100).toFixed(2)}%`}`).join('; ')}; rest $${T(v.rest)}B; month x12: fees ${T(fees * 12)} costs ${T(cost * 12)} net ${T(ni * 12)}`); };
for (let m = 1; m <= months; m++) { engine.advanceMonth(s); if (m <= 3 || m % 12 === 0) show(); }
process.exit(0);
