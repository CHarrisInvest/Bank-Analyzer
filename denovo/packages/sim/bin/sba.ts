import { bankConfig, type BusinessTerms } from '@denovo/config';
import { createEngine, type GameState, type DecisionPatch } from '../src/index';
import { sweep } from '../src/businesses/sba-economics';
import { setup } from './servicing';

const l = bankConfig.standin.loans;
export const engine = createEngine(
  {
    ...bankConfig,
    standin: {
      ...bankConfig.standin,
      loans: { ...l, annualDemandShareOfDeposits: { ...l.annualDemandShareOfDeposits, sba_7a: 0.18 } },
    },
  },
  { checkInvariants: true },
);
export const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
export function sign(s: GameState, patch: DecisionPatch) {
  const r = engine.submitDecisions(s, patch);
  if (!r.ok) throw Error(JSON.stringify([s.meta.monthIndex, r, s.businesses.cases, s.programs.approvals]));
}
export function launch(
  route: BusinessTerms['route'] = { mode: 'build', producers: 1, platformCents: 10000, rampMonths: 2 },
) {
  const s = engine.newGame(setup);
  sign(s, { approvals: ['sbaLender'] });
  play(s);
  sign(s, {
    business: { id: 1, month: 1, action: 'launch', terms: { line: 'sba', route } },
    modes: { loanPricing: 'manual' },
  });
  play(s, 9);
  if (s.businesses.cases[0]?.status === 'expired')
    sign(s, { business: { id: 1, month: 10, action: 'renew' } });
  play(s);
  sign(s, {
    entityOrders: [{ action: 'commit', id: 1, amount: 10000, month: 11 }],
    loanOffered: { sba_7a: true },
  });
  play(s);
  sign(s, { sba: { month: 12, id: 1, policy: { share: 1, fee: 0.0125, utilization: 1 } } });
  return s;
}
export function sbaExample() {
  const s = launch();
  play(s, 18);
  sign(s, { business: { id: 1, month: 30, action: 'runoff' } });
  play(s);
  const h = s.entityBooks?.sba?.[0]?.history.at(-1);
  if (h?.stock && !h.late && !h.claim) {
    sign(s, { sba: { month: 31, id: 1, transfer: true } });
    play(s);
  }
  const live = engine.profitability(s, { span: 'trailing' });
  for (let m = 0; m < 240 && s.status === 'active'; m++) {
    const last = s.entityBooks?.sba?.[0]?.history.at(-1);
    if (!last?.held && !last?.claim && !last?.stock) break;
    play(s);
  }
  const lifetime = s.management.history.map(({ month }) => {
    const r = engine.profitability(s, { span: 'month', to: month });
    const line = r.health.find((x) => x.name === 'sba');
    return {
      month,
      pretax: line?.pretax ?? 0,
      net: r.totals.net,
      statement: r.statement.income.totals.netIncome,
    };
  });
  return {
    lifetime,
    basis: 'Invented cents. Incremental stand-in demand only.',
    curves: sweep(engine.catalog),
    history: s.entityBooks?.sba?.[0]?.history,
    line: live.health.find((x) => x.name === 'sba'),
    company: live.totals,
    statement: live.statement.income.totals,
  };
}
