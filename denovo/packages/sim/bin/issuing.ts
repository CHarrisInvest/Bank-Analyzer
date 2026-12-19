import { issueStudy } from '../src/businesses/issuing-economics';
import { type Processor, serviceConfig } from '@denovo/config';
import { engine, play, sign, setup, openTreasury } from './treasury';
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

export function feeExit(expiry: boolean) {
  const s = launchIssuing(false, {
    ...processor,
    expires: expiry ? 14 : processor.expires,
    policy: { ...processor.policy, annual: 5000 },
  });
  play(s, 2);
  if (!expiry) sign(s, { business: { month: 14, id: 1, action: 'runoff' } });
  play(s, 12);
  return s;
}

export function payablesFixture(mixed = false) {
  const s = openTreasury();
  play(s, 5);
  sign(s, {
    business: {
      action: 'launch',
      month: 17,
      id: 2,
      terms: { line: 'ownCards', route, issuing: { ...processor, businessShare: 0.01 } },
    },
  });
  play(s, 6);
  sign(s, { entityOrders: [{ month: 23, action: 'commit', id: 2, amount: route.setupCents }] });
  play(s, 2);
  const lines = mixed ? ['integratedPayables', 'achOrigin'] : ['integratedPayables'];
  for (const [i, line] of lines.entries())
    sign(s, { business: { action: 'launch', month: 25, id: i + 3, terms: { line, route } } });
  play(s, 6);
  sign(s, {
    entityOrders: lines.map((_, i) => ({ month: 31, action: 'commit', id: i + 3, amount: route.setupCents })),
  });
  play(s, 2);
  return s;
}

export function issuingCorrections() {
  const renewals = [true, false].map((expiry) => {
    const s = feeExit(expiry);
    const charges = s.entityBooks?.services?.desks[0]?.history.map((h) => ({
      month: h.month,
      annual: h.issuing?.annual,
      settled: h.issuing?.settled,
      authority: h.authority,
    }));
    const report = engine.profitability(s, { span: 'trailing' });
    return {
      expiry,
      charges,
      pretax: report.health.find((r) => r.name === 'ownCards')?.pretax,
      net: report.totals.net,
    };
  });
  const payables = [false, true].map((mixed) => {
    const s = payablesFixture(mixed);
    const h = s.entityBooks?.services?.desks[0]?.history.at(-1);
    const report = engine.profitability(s, { span: 'month' });
    return { mixed, cards: h?.commercialCards, invoice: h?.treasury, net: report.totals.net };
  });
  const s = launchIssuing();
  play(s, 4);
  const saved = engine.save(s);
  const continuation = [false, true].map((eraseGrace) => {
    const copy = engine.load(saved);
    if (eraseGrace) for (const row of Object.values(copy.bank.loans.grid.issuing ?? {})) row.grace.fill(0);
    let restored;
    try {
      restored = engine.load(engine.save(copy));
    } catch (error) {
      if (!eraseGrace || !(error instanceof Error) || error.name !== 'SaveError') throw error;
      return { eraseGrace, rejected: true };
    }
    play(restored);
    const books = restored.entityBooks?.services?.desks[0]?.history.at(-1)?.issuing?.books;
    return {
      eraseGrace,
      rejected: false,
      interest: books?.reduce((n, b) => n + b.interest, 0),
      payments: books?.reduce((n, b) => n + b.payments, 0),
    };
  });
  return { renewals, payables, continuation };
}
