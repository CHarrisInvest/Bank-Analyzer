/** saves.mts TREE [years] [eager]: shipped banks: every county's banks and agents hold at least what the county pays in commissions; then every third month saved, loaded and compared, through failures, starts and closings (`eager`: starts fifty times as likely, and a year's losses put on every seventh business). */
import { shipped } from './u37-bench.mts';
const tree = process.argv[2]!, years = Number(process.argv[3] ?? 5), eager = process.argv[4] === 'eager';
const b = await shipped(tree, (c) => (eager ? { ...c, industryBusinesses: { ...c.industryBusinesses, entry: { ...c.industryBusinesses.entry, pace: 1 } } } : c), { checkInvariants: true }), { engine, sim } = b, s = b.idle('FAILURES-1');
engine.advanceMonth(s);
const m = engine.markets, C = m.counties, F = sim.FAMILIES, book = s.industry.businesses, pool = b.config.service.pools.insurance, fees = m.assets.loanTam.meta.fees.find((f: any) => f.id === 'insurance'), paid = m.assets.loanTam.table.columns[fees.poolColumn];
let short = 0, none = 0; for (let c = 0; c < C; c++) { const k = paid[c] * pool.fee * 12 / 100 / pool.unit, out = book.outside[C + 1 + c]; if (out < k * 0.9 - 1e-6 * k) short++; if (Math.abs(out - k) < 1e-9 * k) none++; }
console.log(`COUNTIES ${C}: ${short} whose own agents hold under nine tenths of what it pays; ${none} where no bank filed the business and they hold it all`);
let loads = 0;
for (let i = 1; i < years * 12; i++) { if (eager && i % 12 === 6) for (let k = 0; k < book.earned.length; k += 7) if (s.industry.businesses.team[k] > 0 && [1, 2, 3].includes(k % F)) s.industry.businesses.earned[k] = -1; engine.advanceMonth(s); if (i % 3 === 0 || i % 12 === 6) { const t = engine.load(engine.save(s)); if (engine.hash(t) !== engine.hash(s)) throw Error('BAD reload differs'); loads++; } }
const v = engine.industryBusinesses(s); console.log(`SAVES ${loads} loaded over ${years} years, ${s.industry.failures.length} banks closed; ${v.families.map((f: any) => `${f.family} ${f.banks} (${f.starting} new, ${f.closing} closing)`).join('; ')}`); process.exit(0);
