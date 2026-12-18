import { bankConfig } from '@denovo/config';
import {
  createEngine,
  marketRatesFromMacro,
  money,
  type GameState,
  type NewGameSetup,
  type DecisionPatch,
} from '../src/index';
import { servicingQuote } from '../src/businesses/servicing-economics';
const $ = money.fromDollars;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
export const setup: NewGameSetup = {
  seed: 'APPLICATIONS-1',
  bankName: 'Test Bank',
  homeState: 'CA',
  countyDeposits: 2_000_000_000,
  commonStock: $(3_000_000),
  surplus: $(27_000_000),
  preOpeningCosts: $(1_500_000),
  rates,
};
export const engine = createEngine(bankConfig, { checkInvariants: true });
export const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
const product = 'res_1st_fixed30';
export function sign(s: GameState, patch: DecisionPatch) {
  const result = engine.submitDecisions(s, patch);
  if (!result.ok) throw Error(JSON.stringify([s.meta.monthIndex, patch, result, s.businesses.cases]));
}
export function funded(fairValue = false, partner = false) {
  const s = engine.newGame(setup);
  play(s);
  const route = { mode: 'build', producers: 2, rampMonths: 2, platformCents: 10000 } as const;
  sign(s, {
    business: {
      action: 'launch',
      month: 1,
      id: 1,
      terms: { line: 'mortgage', mortgage: { product, agency: 'aggregator', rural: false }, route },
    },
    modes: { mortgageSales: 'manual' },
    loanSales: { mortgageShare: { [product]: 1 } },
  });
  play(s);
  sign(s, {
    business: {
      action: 'launch',
      month: 2,
      id: 2,
      terms: {
        line: 'servicing',
        servicing: { government: false, fairValue },
        route: partner
          ? { mode: 'partner', counterparty: 'operator', setupCents: 10000, bankShare: 0.6 }
          : route,
      },
    },
  });
  play(s, 8);
  sign(s, { business: { action: 'renew', id: 1, month: 10 } });
  play(s);
  sign(s, {
    ...(!partner ? { business: { action: 'renew' as const, id: 2, month: 11 } } : {}),
    entityOrders: [{ action: 'commit', id: 1, amount: 10000, month: 11 }],
  });
  play(s);
  sign(s, { entityOrders: [{ action: 'commit', id: 2, amount: 10000, month: 12 }] });
  play(s);
  sign(s, { servicing: { id: 2, month: 13, policy: { retain: true, limit: 640000000, utilization: 1 } } });
  return s;
}
export function exit(s: GameState) {
  for (const id of [1, 2]) {
    sign(s, { business: { action: 'runoff', id, month: s.meta.monthIndex } });
    play(s);
  }
  sign(s, { servicing: { id: 2, month: s.meta.monthIndex, transfer: true } });
  play(s, 4);
}
export function servicingExample() {
  const s = funded();
  play(s, 9);
  exit(s);
  const profit = engine.profitability(s, { span: 'trailing' });
  return {
    basis: 'Invented cents, bank servicing, transfer without sale',
    curves: servicingQuote(bankConfig.servicing),
    deliveries: s.mortgages?.[0]?.history,
    servicing: s.entityBooks?.servicing?.[0]?.history,
    lifetime: s.management.history.map(({ month }) => {
      const report = engine.profitability(s, { to: month, span: 'month' });
      return {
        month,
        lines: report.health
          .filter((x) => ['mortgage', 'servicing'].includes(x.name))
          .map((x) => ({ name: x.name, pretax: x.pretax, net: x.net })),
        net: report.totals.net,
        statement: report.statement.income.totals.netIncome,
      };
    }),
    lines: profit.health.filter((x) => ['mortgage', 'servicing'].includes(x.name)),
    company: profit.totals,
    statement: profit.statement.income.totals,
  };
}
