import { study } from './interbank-study';
import { closingMatch } from '../src/businesses/transfer';
import { bankConfig, type BusinessTerms, type Instructions } from '@denovo/config';
import { createEngine, type DecisionPatch, type GameState } from '../src/index';
import { setup } from './servicing';
export const engine = createEngine(bankConfig, { checkInvariants: true });
export const line = 'correspondent_banking';
export const terms: BusinessTerms = {
  line,
  route: { mode: 'build', platformCents: 1000000, rampMonths: 3, producers: 1 },
  correspondent: {
    domestic: true,
    accepted: true,
    expires: 180,
    reviewed: true,
    limit: 10000000,
    placement: 5000000,
  },
};
export function sign(s: GameState, p: DecisionPatch) {
  const result = engine.submitDecisions(s, p);
  if (!result.ok) throw Error(JSON.stringify([p, result, s.businesses.cases]));
}
export const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
export const desk = (s: GameState) => s.entityBooks?.services?.desks[0];
export const row = (s: GameState) => desk(s)?.history.at(-1);
export function opening(t = terms) {
  const s = engine.newGame(setup);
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
export function notices(s: GameState, interbank: Instructions) {
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: desk(s)?.policy ?? bankConfig.service.defaults, interbank }],
    },
  });
  play(s);
}
export function example() {
  const s = opening();
  play(s, 12);
  const active = row(s);
  const reports = (['revenue', 'rwa'] as const).map((method) =>
    engine.profitability(s, { method, span: 'month' }).health.find((x) => x.name === line),
  );
  engine.load(engine.save(s));
  const methods = engine.businesses(s).cases[0]?.correspondent?.methods ?? [];
  const bases = methods.flatMap((x) => (x.model ? [x.model] : []));
  const grid = study(bases, {
    funds: s.rates.fedFunds,
    ftp: closingMatch(engine.catalog, s).overnight,
    deposit: 25000000,
    placement: 5000000,
    usage: 0.4,
    commitment: 10000000,
    fee: 1,
    months: 120,
    pace: 3,
  });
  const evidence = (['month', 'quarter', 'ytd', 'trailing'] as const).map((span) => {
    const { statement, health } = engine.profitability(s, { span });
    return { span, statement, line: health.find((x) => x.name === line) };
  });
  notices(s, {
    notices: [
      { id: 1, status: 'draw' },
      { id: 6, status: 'blocked' },
      { id: 3, status: 'withdraw' },
    ],
    recall: false,
  });
  const simultaneous = row(s);
  notices(s, { notices: [{ id: 6, status: 'failed' }], recall: true });
  const failure = row(s);
  sign(s, { business: { month: s.meta.monthIndex, id: 1, action: 'runoff' } });
  notices(s,{notices:[{id:6,status:'released'}],recall:false});
  notices(s, { notices: [], recall: true, successor: { name: 'successor', accepted: true } });
  const transfer = row(s);
  play(s, 18);
  engine.load(engine.save(s));
  const bands = bankConfig.correspondent.bands;
  const comparison = methods.map((m) => {
    const normal = m.curves?.find((x) => x.price === 'standard' && x.cost === 1);
    const units = normal?.first ?? null,
      months = normal?.cases.at(-1)?.payback ?? null;
    return {
      method: m.method,
      units,
      months,
      unitBand: units !== null && units >= bands.units[0] && units <= bands.units[1],
      timeBand: months !== null && months >= bands.months[0] && months <= bands.months[1],
    };
  });
  return {
    bands,
    comparison,
    active,
    reports,
    methods,
    evidence,
    grid,
    simultaneous,
    failure,
    transfer,
    exit: desk(s)?.completed,
    events: s.businesses.events,
  };
}
