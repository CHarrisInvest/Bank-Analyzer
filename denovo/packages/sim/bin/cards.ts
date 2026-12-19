import { serviceConfig, type BusinessTerms } from '@denovo/config';
import { engine, play, sign, setup } from './treasury';
import { cardStudy } from '../src/businesses/card-economics';
import { cardCAC, residual } from '../src/businesses/cards';
export const contract = { issuer: 'issuer', accepted: true, bps: 15, bounty: 7500, expires: 120 };
export const partner = {
  mode: 'partner',
  counterparty: 'issuer',
  bankShare: 0.0015,
  setupCents: 500000,
} as const;
export function application(route: BusinessTerms['route'] = partner, cards = contract) {
  const s = engine.newGame(setup);
  play(s);
  sign(s, { business: { month: 1, id: 1, action: 'launch', terms: { line: 'agentCards', route, cards } } });
  play(s, 9);
  if (route.mode !== 'partner') {
    if (s.businesses.cases[0]?.status !== 'expired') throw Error('Expected consent expiry');
    sign(s, { business: { month: 10, id: 1, action: 'renew' } });
  }
  play(s);
  return s;
}
export function launchCards() {
  const s = application();
  sign(s, { entityOrders: [{ month: 11, id: 1, action: 'commit', amount: partner.setupCents }] });
  play(s);
  sign(s, {
    modes: { marketing: 'manual' },
    marketing: {
      mode: 'advanced',
      lines: [
        { channel: 'partnership', target: 'cards', monthly: 500 },
        { channel: 'coBrand', target: 'cards', monthly: 1000 },
        { channel: 'search', target: 'cards', monthly: 500 },
      ],
    },
    service: { month: 12, lines: [{ id: 1, policy: { ...serviceConfig.defaults, growth: 150 } }] },
  });
  return s;
}
export function cardsExample() {
  const s = launchCards();
  play(s, 12);
  const view = engine.businesses(s);
  const reports = (['revenue', 'rwa'] as const).map((method) => {
    const report = engine.profitability(s, { span: 'trailing', method });
    return {
      method,
      company: report.totals,
      statement: report.statement.income.totals,
      line: report.health.find((l) => l.name === 'agentCards'),
    };
  });
  sign(s, { business: { month: 24, id: 1, action: 'runoff' } });
  play(s);
  for (const cost of [100000000000, 12000]) {
    sign(s, {
      cardTransfer: { month: s.meta.monthIndex, action: 'transfer', id: 1, counterparty: 'issuer', cost },
    });
    play(s);
  }
  play(s);
  const d = s.entityBooks?.services?.desks[0];
  return {
    study: cardStudy(engine.catalog.config),
    years: view.cases[0]?.cards?.years,
    million: [10, 15, 20].map((bp) => residual(100000000, bp)),
    cac: cardCAC(engine.catalog.config.cards, 3000000, 100),
    reports,
    economics: view.cases[0]?.economics,
    events: s.businesses.events,
    completed: d?.completed,
    closes: d?.history,
  };
}
