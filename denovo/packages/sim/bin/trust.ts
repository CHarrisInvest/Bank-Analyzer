import { trustStudy } from '../src/businesses/trust-economics';
import type { TrustContract, BusinessTerms } from '@denovo/config';
import { engine, play, sign, setup } from './treasury';
import type { GameState } from '../src/index';

export const contract: TrustContract = {
  engagement: 'qualified',
  schedule: 'tiered',
  custodyBps: 4,
  equity: 0.6,
  expires: 240,
};
export const build = { mode: 'build', platformCents: 10000000, producers: 2, rampMonths: 6 } as const;
export function applyTrust(terms = contract, route: BusinessTerms['route'] = build) {
  const s = engine.newGame(setup);
  play(s);
  sign(s, { business: { action: 'launch', month: 1, id: 1, terms: { line: 'trust', route, trust: terms } } });
  play(s, 10);
  return s;
}
export function openTrust() {
  const s = applyTrust();
  sign(s, { business: { action: 'renew', id: 1, month: s.meta.monthIndex } });
  play(s, 2);
  sign(s, {
    entityOrders: [{ action: 'commit', id: 1, amount: build.platformCents, month: s.meta.monthIndex }],
  });
  play(s);
  if (!s.entityBooks?.services) throw Error(JSON.stringify(s.businesses.events.at(-1)));
  return s;
}
export function attach(s: GameState, line: string) {
  const id = s.businesses.next;
  const route = { ...build, producers: 1, platformCents: 100000 };
  sign(s, { business: { action: 'launch', month: s.meta.monthIndex, id, terms: { line, route } } });
  do {
    play(s);
  } while (['building', 'review'].includes(s.businesses.cases.at(-1)?.status ?? ''));
  sign(s, {
    entityOrders: [{ action: 'commit', id, month: s.meta.monthIndex, amount: route.platformCents }],
  });
  play(s);
}
export function trustExample() {
  const s = openTrust();
  for (const line of ['estate', 'custody', 'institutional', 'retirement', 'collective']) attach(s, line);
  play(s, 12);
  const view = engine.businesses(s).cases[0];
  const reports = (['revenue', 'rwa'] as const).map((method) => {
    const r = engine.profitability(s, { method, span: 'trailing' });
    return { method, line: r.health.find((l) => l.name === 'trust'), totals: r.totals };
  });
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  play(s, 72);
  const d = s.entityBooks?.services?.desks[0];
  return {
    study: trustStudy(engine.catalog.config),
    view,
    reports,
    completed: d?.completed,
    closes: d?.history,
  };
}
