import { study } from './warehouse-study';
import { closingMatch } from '../src/businesses/transfer';
import { bankConfig, type BusinessTerms, type WarehouseOrders } from '@denovo/config';
import { createEngine, type DecisionPatch, type GameState } from '../src/index';
import { setup, markets as template } from './treasury';
import { fixtureAssets } from '../test/macro-fixture';
import { industryFixture } from '../test/industry-fixture';
const markets = structuredClone(template);
markets.loanTam.meta.mortgage.national = { purchase: 2e9, refinance: 1e9, governmentShare: 0.2 };
for (const p of markets.loanTam.meta.nationalPools) if (p.id === 'mortgageWarehouse') p.banks = 120e6;
export const engine = createEngine(bankConfig, { assets: { ...fixtureAssets(), industry: industryFixture(), markets }, checkInvariants: true });
export const line = 'warehouse_lending';
export const contract = { independent: true, closed: true, perfected: true, reviewed: true, accepted: true, limit: 100000000, advance: 0.95, expires: 180 } as const;
export const terms: BusinessTerms = { line, route: { mode: 'build', platformCents: 1000000, rampMonths: 3, producers: 1 }, warehouse: contract };
export function sign(s: GameState, p: DecisionPatch) {
  const result = engine.submitDecisions(s, p);
  if (!result.ok) throw Error(JSON.stringify([p, result, s.businesses.cases]));
}
export const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
export const desk = (s: GameState) => s.entityBooks?.services?.desks[0];
export const row = (s: GameState) => desk(s)?.history.at(-1);
export function opening(t = terms, retainCash = true) {
  const s = engine.newGame(setup);
  if (retainCash) sign(s, { modes: { securities: "manual" } });
  play(s);
  sign(s, { business: { month: 1, id: 1, action: 'launch', terms: t } });
  play(s, 9);
  if (s.businesses.cases[0]?.status === 'expired') sign(s, { business: { month: 10, id: 1, action: 'renew' } });
  play(s);
  const r = t.route;
  if (r.mode !== 'buy' && s.businesses.cases[0]?.status === 'effective') {
    sign(s, {
      entityOrders: [
        {
          month: 11,
          id: 1,
          action: 'commit',
          amount:
            r.mode === 'build'
              ? r.platformCents
              : r.mode === 'partner'
                ? r.setupCents
                : r.signingCents + r.guaranteesCents,
        },
      ],
    });
    play(s);
  }
  return s;
}
export function notices(s: GameState, warehouse: WarehouseOrders) {
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: desk(s)?.policy ?? bankConfig.service.defaults, warehouse }],
    },
  });
  play(s);
}

export function example() {
  const s = opening();
  play(s, 10);
  const active = row(s), x = active?.warehouse;
  if (!x?.balance || !active) throw Error('Missing warehouse draw');
  engine.load(engine.save(s));
  const report = engine.businesses(s).cases[0]?.warehouse;
  const methods = report?.methods ?? [];
  const grid = study(methods.flatMap(m => m.model ? [m.model] : []), {
    limit: contract.limit, advance: contract.advance, sofr: s.rates.sofr, ftp: closingMatch(engine.catalog, s).overnight,
    growth: active.growth, utilization: active.policy.utilization, months: 12, live: x
  });
  const evidence = (['month', 'quarter', 'ytd', 'trailing'] as const).flatMap(span =>
    (['revenue', 'rwa'] as const).map(method => {
      const { statement, health } = engine.profitability(s, { span, method });
      return { span, method, statement, line: health.find(x => x.name === line) };
    }));
  const bands = bankConfig.warehouse.bands;
  const comparison = methods.map(m => {
    const normal = m.curves?.find(r => r.price === 'standard' && r.cost === 1);
    const units = normal?.first ?? null, months = normal?.cases.at(-1)?.payback ?? null;
    return {
      method: m.method, units, months, unitBand: units !== null && units >= bands.units[0] && units <= bands.units[1],
      timeBand: months !== null && months >= bands.months[0] && months <= bands.months[1]
    };
  });
  notices(s, { notices: [{ id: 1, status: 'delay' }, { id: 2, status: 'hold' }, { id: 3, status: 'missed' }] });
  const adverse = row(s);
  notices(s, { notices: [{ id: 2, status: 'failed' }, { id: 3, status: 'cure' }] });
  const failure = row(s);
  sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
  notices(s, { notices: [{ id: 2, status: 'discharge', verified: true, failedAt: 23 }] });
  const recovery = row(s);
  notices(s, { notices: [], successor: { name: 'successor', accepted: true, consent: true } });
  const transfer = row(s);
  play(s, 18);
  engine.load(engine.save(s));
  return { bands, comparison, active, report, grid, evidence, adverse, failure, recovery, transfer, completed: desk(s)?.completed, final: row(s) };
}
