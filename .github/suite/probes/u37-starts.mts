/** starts.mts TREE: on the shipped banks as a game's second month finds them: how many banks can start each business, and how many starts a January the odds give, all together and by how many banks file the line. */
import { shipped } from './u37-bench.mts';
const b = await shipped(process.argv[2]!), s = b.idle('FAILURES-1'), m = b.engine.industry; b.engine.advanceMonth(s);
const own = b.sim.createIndustryBusinesses(m, { config: b.config.industryBusinesses, service: b.config.service, markets: b.engine.markets, severanceMonths: 3 });
for (const [f, c] of [['trust', 'incFiduciary'], ['brokerageInsurance', 'incBrokerageInsurance'], ['mortgageBanking', 'incMortgageBanking']] as const) { let can = 0, sum = 0, files = 0; for (let k = 0; k < m.count; k++) { const o = own.odds(s.industry, k, f); if (o > 0) can++; sum += o; if (m.column(c)[k] > 0) files++; } console.log(`STARTS ${f}: ${files} banks file it, ${can} can start it, ${sum.toFixed(2)} expected a January`); }
process.exit(0);
