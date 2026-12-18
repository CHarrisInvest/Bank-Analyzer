import { bankConfig, servicePools } from '@denovo/config';
import { curves, indication, acquisition } from '../src/businesses/economics';
import { allocate, fact } from '../src/businesses/profit';
import { contribution } from '../src/businesses/health';
import { transferRate } from '../src/businesses/transfer';
import { serviceCosts } from '../src/businesses/service';

/** Invented current-month facts in cents. Keep the hand bounds independent
 * of observed profitability. No agency launch authority implied by a quote. */
export function profitExample() {
  const { profit, service } = bankConfig;
  const rates = {
    fedFunds: 0.04,
    sofr: 0.04,
    iorb: 0.04,
    prime: 0.07,
    mortgage30y: 0.06,
    curveMonths: [3, 12],
    curveYields: [0.041, 0.05],
  };
  const ftp = transferRate(rates, 12, 0.001, 0.0035);
  const rows = [
    {
      ...fact('loans'),
      balance: 12000000,
      interestIncome: 90000,
      ftp: -Math.round((12000000 * ftp) / 12),
      provision: 7500,
      expected: 2000,
      rwa: 12000000,
      capital: 1200000,
    },
    { ...fact('deposits'), balance: 12000000, interestExpense: 20000, ftp: 41000 },
    { ...fact('alm'), ftp: 12500 },
    { ...fact('shared'), driver: 'overhead' as const, noninterestExpense: 10000 },
    { ...fact('tax'), incomeTax: 14175 },
  ];
  const paths = (['revenue', 'rwa'] as const).map((method) => {
    const lines = allocate(rows, method);
    return { method, lines, totals: contribution(lines, 1, 0.12) };
  });
  const templates = servicePools.map((pool) => {
    const t = service.pools[pool],
      wealth = pool === 'wealth';
    const model = {
      fixed: wealth ? 3860000 : pool === 'treasury' ? 160000 : 120000,
      capacity: wealth ? 240 : 200,
      prices: 1,
      share: t.bankShare ?? 1,
      current: 10,
      ramp: wealth ? 6 : 1,
      upfront: 10000,
    };
    const scenarios = curves(bankConfig, pool, model);
    const [low, high] = profit.bands[pool],
      first = scenarios[2]?.first ?? null;
    if (first === null ? model.capacity >= low : first < low || first > high)
      throw Error('Investigate ' + pool + ' crossing');
    return { pool, model, low, high, annualFeeDollars: (t.fee * 12) / 100, ticket: t.unit, scenarios };
  });
  const builds = (['treasury', 'insurance'] as const).map((pool) => {
    const t = service.pools[pool];
    const model = {
      fixed: 1000000 + t.fixed + service.sharedCents,
      capacity: t.capacity,
      prices: 1,
      share: 1,
      current: 10,
      ramp: 3,
      upfront: 10000,
    };
    const scenarios = curves(bankConfig, pool, model);
    const [low, high] = profit.buildBands[pool],
      first = scenarios[2]?.first ?? null;
    if (first === null ? model.capacity >= low : first < low || first > high)
      throw Error('Investigate ' + pool + ' build crossing');
    return { pool, model, low, high, scenarios };
  });
  const run = serviceCosts(service, service.pools.treasury, 9, 1, 10, 1, 'standard', 1);
  const newReferrals = serviceCosts(service, service.pools.treasury, 1, 0, 10, 0.7, 'standard', 1);
  return {
    illustration:
      'Invented figures in cents. No marketplace settlement. Wealth is a build, agency outsourcing a hypothetical cost test.',
    ftp,
    paths,
    templates,
    builds,
    runoff: { opening: 10, lost: 1, run, termination: 500000 },
    newReferrals,
    sale: {
      normal: indication(profit, 10000, 2000, 0.8, 0.1, false),
      stress: indication(profit, 10000, 2000, 0.8, 0.1, true),
      proceeds: 0,
    },
    buy: acquisition({
      mode: 'buy',
      seller: 'vendor',
      priceCents: 9000,
      incomingBookCents: 12000,
      integrationCents: 500,
      integrationRisk: 0.25,
    }),
  };
}
