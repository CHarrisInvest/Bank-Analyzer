import { bankConfig } from '@denovo/config';
import { createEngine, marketRatesFromMacro, money } from '../src/index';

/** Invented bank and quote. Demonstrate review, elapsed launch months,
 * player renewal, continuation and runoff without touching shipped data. */
export function businessAuthority() {
  const engine = createEngine(bankConfig, { checkInvariants: true });
  const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675,
    mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421,
    treasury10y: 0.0447, treasury30y: 0.0495 });
  const $ = money.fromDollars;
  let s = engine.newGame({ seed: 'APPLICATIONS-1', bankName: 'Example', homeState: 'CA', countyDeposits: 2_000_000_000,
    commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates });
  const play = () => engine.advance(s, { target: { months: 1 }, stopOn: [] });
  play();
  const terms = { line: 'treasury', route: { mode: 'build' as const, producers: 2, platformCents: $(10_000), rampMonths: 6 } };
  const rows = [];
  for (let month = 1; month <= 11; ++month) {
    const business = month === 1 ? { id: 1, month, action: 'launch' as const, terms } :
      month === 10 ? { id: 1, month, action: 'renew' as const } : month === 11 ? { id: 1, month, action: 'runoff' as const } : null;
    if (business && !engine.submitDecisions(s, { business }).ok) throw Error('Invalid instruction in month ' + month);
    if (business) s = engine.load(engine.save(s));
    play();
    const { cases, digest } = engine.businesses(s);
    const c = cases[0];
    if (!c || c.constraints.intake || (month < 10 && c.effective !== null) ||
      (month === 9 && c.status !== 'expired') || (month >= 10 && c.effective !== 10)) throw Error('Unexpected authority in month ' + month);
    rows.push({ month, status: c.status, reviews: c.reviews, earliest: c.earliest, effective: c.effective, constraints: c.constraints, digest });
  }
  return rows;
}
