import { treasuryStudy } from '../src/businesses/treasury-economics';
import { bankConfig, servicePools, serviceConfig, treasuryModules, type TreasuryTerms } from '@denovo/config';
import { createEngine, money, type GameState, type DecisionPatch } from '../src/index';
import { fixtureAssets } from '../test/macro-fixture';
import { industryFixture } from '../test/industry-fixture';
import { marketsFixture } from '../test/markets-fixture';
const markets = marketsFixture();
const industry = industryFixture();
markets.loanTam.meta.fees = servicePools.map((id) => ({
  id,
  label: id,
  unit: id === 'treasury' ? 'count' : 'dollars',
  poolColumn: id,
  national: 30000 * serviceConfig.pools[id].unit,
  nationalBanks: id === 'wealth' ? 3000 * 250000 : null,
  switchRate: 0.12,
}));
for (const id of servicePools)
  Object.assign(markets.loanTam.table.columns, {
    [id]: new Float64Array(3).fill(10000 * serviceConfig.pools[id].unit),
  });
export const engine = createEngine(bankConfig, {
  assets: { ...fixtureAssets(), industry, markets },
  checkInvariants: true,
});
const $ = money.fromDollars;
export const setup = {
  seed: 'APPLICATIONS-1',
  bankName: 'Example',
  homeState: 'CA',
  homeCounty: 0,
  countyDeposits: 2e9,
  commonStock: $(3e6),
  surplus: $(27e6),
  preOpeningCosts: $(1.5e6),
};
export const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
export const terms: TreasuryTerms = {
  adoption: 1,
  middle: 0.025,
  concession: 0.05,
  sweep: 'repo',
  fraction: 0.4,
  spread: -0.005,
};
export function sign(s: GameState, p: DecisionPatch) {
  const r = engine.submitDecisions(s, p);
  if (!r.ok)
    throw Error(
      JSON.stringify([
        s.meta.monthIndex,
        p,
        r,
        s.businesses.cases.map((b) => [b.terms.line, b.status]),
        s.businesses.events.at(-1),
      ]),
    );
}
export function launch() {
  const s = engine.newGame(setup);
  play(s);
  sign(s, {
    business: {
      month: 1,
      id: 1,
      action: 'launch',
      terms: {
        line: 'treasury',
        route: { mode: 'partner', counterparty: 'vendor', bankShare: 0.7, setupCents: 10000 },
      },
    },
  });
  play(s, 10);
  sign(s, { entityOrders: [{ month: 11, id: 1, action: 'commit', amount: 10000 }] });
  play(s);
  sign(s, {
    modes: { fees: 'manual' },
    features: { remoteDeposit: true },
    service: { month: 12, lines: [{ id: 1, policy: { ...serviceConfig.defaults, growth: 0 } }] },
  });
  const route = { mode: 'build', producers: 2, rampMonths: 1, platformCents: 10000 } as const;
  for (const [k, line] of treasuryModules.entries())
    sign(s, { business: { month: 12, action: 'launch', id: k + 2, terms: { line, route } } });
  play(s, 6);
  sign(s, {
    entityOrders: treasuryModules.map((_, k) => ({ month: 18, id: k + 2, action: 'commit', amount: 10000 })),
  });
  play(s);
  sign(s, { service: { month: 19, lines: [{ id: 1, policy: { ...serviceConfig.defaults, mode: 'policy' } }] } });
  return s;
}
export function treasuryExample() {
  const s = launch();
  const close = (t: TreasuryTerms) => {
    const month = s.meta.monthIndex;
    sign(s, { treasury: { month, id: 1, action: 'terms', terms: t } });
    play(s);
    const h = s.entityBooks?.services?.desks[0]?.history.at(-1);
    const report = engine.profitability(s, { span: 'month' });
    return {
      month,
      h,
      boxes: s.entityBooks?.boxes?.[0]?.history.at(-1),
      company: report.totals,
      lines: report.health.filter((l) => ['treasury', 'boxes', 'businessDeposits', 'alm'].includes(l.name)),
    };
  };
  sign(s, {
    treasury: {
      month: s.meta.monthIndex,
      action: 'boxes',
      terms: { mode: 'manual', rent: 1000, capacity: 100, office: 0 },
    },
  });
  const results = {
    study: treasuryStudy(engine.catalog),
    repo: close(terms),
    mmf: close({ ...terms, sweep: 'mmf' }),
    unwind: close({ ...terms, sweep: 'none', fraction: 0 }),
  };
  const economics = engine.businesses(s).cases[0]?.economics;
  sign(s, {
    business: { month: 22, action: 'runoff', id: 1 },
    treasury: { action: 'boxes', month: 22, terms: { office: 0, capacity: 0, mode: 'manual', rent: 1000 } },
  });
  play(s);
  sign(s, { treasury: { month: 23, action: 'transfer', id: 1, counterparty: 'replacement', cost: 12000 } });
  play(s, 2);
  const d = s.entityBooks?.services?.desks[0];
  const report = engine.profitability(s, { span: 'trailing' });
  return {
    ...results,
    economics,
    exit: d?.history.slice(-3),
    completed: d?.completed,
    company: report.totals,
    statement: report.statement.income.totals,
    line: report.health.find((l) => l.name === 'treasury'),
  };
}
