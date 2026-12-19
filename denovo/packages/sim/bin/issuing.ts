import { issueStudy } from '../src/businesses/issuing-economics';
import { type Processor, serviceConfig } from '@denovo/config';
import { engine, play, sign, setup } from './treasury';
import { launchCards } from './cards';

export const processor: Processor = {
  processor: 'processor',
  accepted: true,
  expires: 120,
  interchange: 0.02,
  processing: 0.002,
  businessShare: 0.2,
  policy: { tier: 4, line: 1, review: 'hold', spread: 0.13, annual: 0, reward: { kind: 'cash', rate: 0.01 } },
};
export const route = {
  mode: 'partner',
  counterparty: 'processor',
  bankShare: 0.9,
  setupCents: 500000,
} as const;
export function launchIssuing(convert = false, t = processor) {
  const s = convert ? launchCards() : engine.newGame(setup);
  play(s, convert ? 5 : 1);
  const id = s.businesses.next;
  const issuing = convert ? { ...t, conversion: { agent: 1, issuer: 'issuer', release: true as const } } : t;
  sign(s, {
    business: { action: 'launch', month: s.meta.monthIndex, id, terms: { line: 'ownCards', issuing, route } },
  });
  play(s, convert ? 6 : 10);
  sign(s, { entityOrders: [{ month: s.meta.monthIndex, id, action: 'commit', amount: route.setupCents }] });
  play(s);
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id, policy: { ...serviceConfig.defaults, growth: 150 } }],
    },
  });
  return s;
}
export function issuingExample() {
  const s = launchIssuing(true);
  play(s, 24);
  const id = 2;
  const view = engine.businesses(s).cases.find((b) => b.id === id);
  const reports = (['revenue', 'rwa'] as const).map((method) => {
    const r = engine.profitability(s, { method, span: 'trailing' });
    return { method, line: r.health.find((l) => l.name === 'ownCards'), totals: r.totals };
  });
  sign(s, { business: { month: s.meta.monthIndex, id, action: 'runoff' } });
  play(s, 72);
  const d = s.entityBooks?.services?.desks.find((d) => d.id === id);
  return {
    study: issueStudy(engine.catalog),
    reports,
    years: view?.issuing?.years,
    economics: view?.economics,
    completed: d?.completed,
    closes: d?.history,
  };
}
