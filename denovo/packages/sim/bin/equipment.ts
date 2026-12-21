import { allocatedStudy, compareBudget } from './lease-check';
import { leaseStudy } from '../src/businesses/lease-economics';
import { bankConfig, type BusinessTerms } from '@denovo/config';
import { createEngine, type DecisionPatch, type GameState } from '../src/index';
import { setup } from './servicing';
const l = bankConfig.standin.loans;
export const engine = createEngine(
  {
    ...bankConfig,
    standin: {
      ...bankConfig.standin,
      loans: {
        ...l,
        annualDemandShareOfDeposits: { ...l.annualDemandShareOfDeposits, equipment_lease: 0.02 },
      },
    },
  },
  { checkInvariants: true },
);
export const lease = {
  ticket: 12000000,
  months: 36,
  residual: 0.1,
  option: 'return',
  vendor: { name: 'dealer', share: 0.6, accepted: true, expires: 100, dispute: 0.02 },
} as const;
export const route = { mode: 'build', producers: 1, platformCents: 10000, rampMonths: 3 } as const;
export const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
export function sign(s: GameState, patch: DecisionPatch) {
  const result = engine.submitDecisions(s, patch);
  if (!result.ok)
    throw Error(JSON.stringify([patch, result, s.businesses.cases, s.businesses.events.at(-1)]));
}
export function openLease(terms: BusinessTerms = { line: 'equipment', lease, route }, opening?:DecisionPatch) {
  const s = engine.newGame(setup);
  if(opening)sign(s,opening);
  play(s);
  sign(s, { business: { month: 1, id: 1, action: 'launch', terms }, modes: { loanPricing: 'manual' } });
  play(s, 9);
  if (s.businesses.cases[0]?.status === 'expired')
    sign(s, { business: { id: 1, month: 10, action: 'renew' } });
  play(s);
  if (terms.line !== 'equipment') {
    sign(s, { entityOrders: [{ month: 11, id: 1, action: 'capitalize', amount: 50000000 }] });
    play(s);
  }
  sign(s, { entityOrders: [{ month: s.meta.monthIndex, id: 1, action: 'commit', amount: 10000 }] });
  play(s);
  sign(s, {
    lease: { month: s.meta.monthIndex, id: 1, policy: { review: true, utilization: 1, modify: true } },
  });
  return s;
}
export function leaseExample() {
  const s = openLease();
  play(s, 12);
  const d = s.entityBooks?.leases?.[0];
  const active = d?.history.at(-1);
  const economics = engine.businesses(s).cases[0]?.equipment;
  const study = leaseStudy(engine.catalog);
  const independent = economics?.methods.map((x) => compareBudget(engine.catalog, x.inputs, x.curves));
  const reports = (['revenue', 'rwa'] as const).map((method) =>
    engine.profitability(s, { method, span: 'month' }).health.find((x) => x.name === 'equipment'),
  );
  sign(s, { business: { month: s.meta.monthIndex, id: 1, action: 'runoff' } });
  play(s, 42);
  engine.load(engine.save(s));
  return {
    active,
    reports,
    methods: economics?.methods,
    study,
    independent,
    allocated: allocatedStudy(engine.catalog, study),
    history: s.entityBooks?.leases?.[0]?.history,
    exit: s.entityBooks?.leases?.[0]?.history.at(-1),
  };
}
