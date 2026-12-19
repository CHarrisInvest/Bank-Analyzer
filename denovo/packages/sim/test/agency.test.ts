import { it, expect, beforeAll } from 'vitest';
import fc from 'fast-check';
import {
  agencyContract,
  agencySchema,
  bankConfig,
  businessCommandSchema,
  DECISION_AREAS,
  serviceConfig,
  type AgencyContract,
} from '@denovo/config';
import { engine, play, sign } from '../bin/treasury';
import { openAgency, mandate } from '../bin/agency';
import { openWealth, partner, team } from '../bin/wealth';
import { example, openBroker } from '../bin/brokerage';
import { contract, build } from '../bin/trust';
import type { GameState } from '../src/index';
import { insuranceClose, splitCents, type InsuranceInput } from '../src/businesses/agency';
import { agencyStudy } from '../src/businesses/agency-economics';

function need<T>(value: T | null | undefined) {
  if (value === null || value === undefined) throw Error('Missing observation');
  return value;
}
const desk = (s: GameState) => need(s.entityBooks?.services?.desks.find((d) => d.pool === 'insurance'));
const last = (s: GameState) => need(desk(s).history.at(-1));
const statement = (s: GameState) => need(last(s).agency);
let saved: ReturnType<typeof engine.save>;
beforeAll(() => {
  const s = openAgency();
  play(s, 12);
  saved = engine.save(s);
});
const start = () => engine.load(saved);
const single: AgencyContract = {
  state: 'CA',
  carrier: 'one',
  licenses: ['casualty'],
  expires: 100,
  appointmentEnd: 100,
  consent: true,
  disclosures: true,
  accepted: true,
  mix: [{ product: 'personal', share: 1 }],
};
const tied: AgencyContract = {
  ...single,
  licenses: ['credit', 'contract'],
  loans: [1, 2],
  mix: [
    { product: 'credit', share: 0.5 },
    { product: 'debt', share: 0.5 },
  ],
};
it('limits powers, consent, license classes and duplicate elections', () => {
  const valid = (line: string, agency: unknown) =>
    businessCommandSchema.safeParse({
      action: 'launch',
      month: 0,
      id: 1,
      terms: { agency, line, route: team },
    }).success;
  expect(valid('protection', tied)).toBe(true);
  expect(valid('limitedAgency', { ...tied, mix: [{ product: 'credit', share: 1 }] })).toBe(true);
  expect(valid('limitedAgency', tied)).toBe(false);
  expect(valid('protection', mandate)).toBe(false);
  expect(valid('localAgency', tied)).toBe(false);
  expect(valid('agency', mandate)).toBe(true);
  for (const patch of [
    { state: null },
    { licenses: ['life'] },
    { consent: false },
    { mix: [...single.mix, ...single.mix] },
    { float: 1 },
  ])
    expect(agencyContract.safeParse({ ...single, ...patch }).success).toBe(false);
  expect(agencySchema.safeParse({ ...bankConfig.agency, payout: 0.41 }).success).toBe(false);
});
function period(month: number, won: number, stock = won) {
  return {
    month,
    price: 'standard' as const,
    prices: 1,
    operational: true,
    funding: true,
    staffing: true,
    authority: true,
    backlog: 0,
    limit: 600,
    fixed: 300000,
    won,
    served: stock,
    stock,
    referrals: 0,
    cross: 0,
  };
}
const facts = (won: number, stock = won): InsuranceInput => ({
  files: [],
  counties: [{ county: 0, won, stock }],
  interrupted: false,
  media: 0,
  leads: 0,
  annuity: null,
});
it('settles personal premium, override, share, producer, claim and withdrawal to cents', () => {
  const a = insuranceClose(bankConfig, single, period(1, 150), undefined, facts(150), 0.35);
  expect(a).toMatchObject({
    accounts: 200,
    placed: 30000000,
    base: 4050000,
    bonus: 150000,
    billed: 1470000,
    immediate: 1176000,
    claim: 294000,
    payout: 411600,
  });
  const b = insuranceClose(bankConfig, single, period(2, 0, 149.7), a, facts(0, 149.7), 0.35);
  expect(b).toMatchObject({
    collected: 291060,
    reversal: 2940,
    placed: 0,
    refund: 55000,
    clawback: 2599,
    claim: 0,
  });
  expect(b.cash - b.due).toBe(b.income);
  expect(splitCents(21950, 0.35)).toBe(7683);
});
it('limits consent to actual retained files and cancels both contracts when loans leave', () => {
  const files = tied.loans?.map((id) => ({ id, county: 0, eligible: true, balance: 10000000 })) ?? [];
  const a = insuranceClose(bankConfig, tied, period(1, 0.5), undefined, { ...facts(0.5), files }, 1);
  expect(a).toMatchObject({ base: 13500, premium: 100000, accounts: 1.5 });
  const b = insuranceClose(bankConfig, tied, period(2, 0), a, facts(0), 1);
  expect(b).toMatchObject({ terminatedLoans: 1.5, refund: 91668, clawback: 12376, premium: 0, accounts: 0 });
  expect(b.rows).toEqual([]);
});
it('reverses unpaid primary fees, leaves alternate accounts and replaces only at anniversary', () => {
  const a = insuranceClose(bankConfig, mandate, period(1, 100), undefined, facts(100), 1);
  const b = insuranceClose(
    bankConfig,
    { ...mandate, failure: 2 },
    period(2, 0, 24.95),
    a,
    facts(0, 24.95),
    1,
  );
  expect(b.reversal).toBeGreaterThanOrEqual(a.primaryClaim);
  expect(b.primaryVolume).toBe(0);
  expect(b.refund).toBeGreaterThan(0);
  const r = insuranceClose(bankConfig, { ...mandate, withdrawal: 13 }, period(13, 0, 89), a, facts(0, 89), 1);
  expect(r.replaced).toBeCloseTo(0.75 * a.accounts * 0.89, 4);
  expect(r.renewals).toBeCloseTo(0.89 * a.accounts, 4);
  expect(r.placed).toBe(17800000);
});
it('conserves grouped commissions and collections over the share range', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 500 }), fc.integer({ min: 1, max: 100 }), (n, pct) => {
      const a = insuranceClose(bankConfig, mandate, period(1, n), undefined, facts(n), pct / 100);
      const b = insuranceClose(bankConfig, mandate, period(2, 0, 0), a, facts(0), pct / 100);
      expect(a.placed).toBe(n * 200000);
      expect(a.immediate + a.claim).toBe(a.billed);
      expect(a.cash + b.cash).toBe(a.income + b.income);
      expect(a.payout).toBe(Math.round((a.immediate * 35) / 100));
    }),
  );
});
it('opens a funded agency, charges licensed classes once and reports only consolidated commissions', () => {
  const s = start();
  play(s, 7);
  const d = desk(s),
    x = statement(s);
  expect(s.businesses.cases[0]?.reviews.find((r) => r.kind === 'license')?.cost).toBe(4500);
  expect(x.renewals).toBeGreaterThan(0);
  expect(new Set(x.rows.map((r) => r.product)).size).toBe(5);
  expect(d.history[0]?.won).toBe(0);
  expect(x.premium).toBeCloseTo(last(s).stock * 200000, -2);
  expect(
    engine
      .statements(s, { span: 'month', scope: 'bank' })
      .schedules?.lines.some((l) => l.line === 'RI 5.d.(5)'),
  ).toBe(false);
  expect(
    engine
      .statements(s, { span: 'month', scope: 'consolidated' })
      .schedules?.lines.find((l) => l.line === 'HI 5.d.(5)')?.amount,
  ).toBe(x.income);
  for (const method of ['revenue', 'rwa'] as const) {
    const health = engine.profitability(s, { span: 'month', method }).health.find((r) => r.name === 'agency');
    expect(health?.fees).toBe(x.income);
    expect(health?.rwa).toBe(x.claim);
    expect(health?.operational).toBeGreaterThan(0);
  }
  expect(engine.businesses(s).cases[0]?.economics?.curves.every((r) => r.first === null)).toBe(true);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('switches styles and set-all, forecasts an override in isolation and queues unsupported work', () => {
  const s = start();
  sign(s, { style: 'chair' });
  play(s);
  expect(last(s).policy.mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) });
  play(s);
  expect(last(s).policy.mode).toBe('policy');
  const service = {
    month: s.meta.monthIndex,
    lines: [{ id: 1, policy: { ...serviceConfig.defaults, producers: 0 } }],
  };
  const hash = engine.hash(s),
    draft = engine.previewService(s, service, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service });
  expect(engine.forecast(s, { months: 2 })).toEqual(draft.forecast);
  play(s);
  expect(last(s).queue).toBeGreaterThan(0);
  expect(statement(s).score).toBeLessThan(bankConfig.satisfaction.start);
  expect(statement(s).billed).toBe(0);
  expect(statement(s).complaints).toBeGreaterThan(0);
});
it('retains duties on interruption, then requires explicit restart and ends fees on expiry', () => {
  const s = openAgency({ ...mandate, interruption: { start: 31, end: 33 }, expires: 36 });
  play(s, 34 - s.meta.monthIndex);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(statement(s).billed).toBe(0);
  sign(s, { business: { month: 34, id: 1, action: 'restart' } });
  play(s);
  expect(last(s).authority).toBe(true);
  expect(
    engine.businesses(s).cases[0]?.economics?.curves.every((x) => x.cases.every((k) => k.payback === null)),
  ).toBe(true);
  play(s, 3);
  expect(statement(s).billed).toBe(0);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
});
it('terminates partner service once and runs the retained book down to zero', () => {
  const s = openAgency({ ...single, withdrawal: 30 }, partner);
  play(s, 46 - s.meta.monthIndex);
  expect(desk(s).history.filter((h) => h.termination)).toHaveLength(1);
  expect(desk(s).completed).toBeDefined();
  expect(statement(s).premium).toBe(0);
});
it('reserves obligations, pays a consented successor once and discharges the next close', () => {
  const s = start();
  sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
  play(s);
  const transfer = {
    month: s.meta.monthIndex,
    id: 1,
    action: 'transfer',
    cost: 12345,
    counterparty: 'new',
    clientConsent: true,
    successorQualified: true,
  } as const;
  expect(
    engine.submitDecisions(s, {
      agencyTransfer: { ...transfer, clientConsent: false } as unknown as typeof transfer,
    }).ok,
  ).toBe(false);
  sign(s, { agencyTransfer: transfer });
  play(s);
  expect(last(s).handoff?.cost).toBe(12345);
  expect(statement(s).transferred).toBeGreaterThan(0);
  expect(statement(s).refund).toBe(0);
  play(s);
  expect(desk(s).completed).toBeDefined();
});
it('rejects changed policy, receivable or score evidence', () => {
  for (const k of ['premium', 'income', 'score', 'claim'] as const) {
    const s = start();
    statement(s)[k]++;
    expect(() => engine.load(engine.save(s))).toThrow();
  }
});
it('retains independent W8 brackets, crossings and misses', () => {
  const a = agencyStudy(bankConfig);
  const base = a.paths.find(
    (p) =>
      p.annual === 20000000 &&
      p.share === 1 &&
      p.rate === 0.14 &&
      p.retention === 0.89 &&
      p.payout === 0.35 &&
      p.stress === 1,
  );
  expect(base?.crossings).toEqual([{ units: 1242, before: -477, after: 930 }]);
  expect(base?.recovery).toBe(23);
  expect(a).toMatchObject({ crossings: 162, unattainable: 270, recovered: 93 });
  expect(a.paths.every((p) => p.crossings.every((x) => x.before < 0 !== x.after < 0))).toBe(true);
});
it('continues a bounded projection and a full save identically after years of history', () => {
  const s = start();
  play(s, 43);
  const copy = engine.load(engine.save(s)),
    hash = engine.hash(s);
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(desk(packet).history.length).toBeLessThan(desk(s).history.length);
  expect(engine.forecast(packet, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  expect(engine.hash(s)).toBe(hash);
  play(s, 2);
  play(copy, 2);
  expect(engine.hash(s)).toBe(engine.hash(copy));
}, 30000);
it('serves simultaneous trust, wealth, brokerage and insurance, carving annuities out exactly once', () => {
  const s = openAgency(mandate, { ...team, producers: 1 });
  const id = s.businesses.next;
  sign(s, {
    business: {
      action: 'launch',
      id,
      month: s.meta.monthIndex,
      terms: { line: 'trust', trust: contract, route: build },
    },
  });
  play(s);
  const b = need(s.businesses.cases.at(-1));
  play(s, need(b.earliest) - s.meta.monthIndex);
  if (s.meta.monthIndex >= b.consent + 8)
    sign(s, { business: { id, month: s.meta.monthIndex, action: 'renew' } });
  play(s);
  sign(s, {
    entityOrders: [{ id, month: s.meta.monthIndex, action: 'commit', amount: build.platformCents }],
  });
  play(s);
  openWealth('privateBanking', s);
  openBroker({ ...example, annuity: { ...need(example.annuity), agencyId: 1, arrangement: 'trail' } }, s);
  play(s, 12);
  const desks = need(s.entityBooks?.services?.desks);
  expect(desks.filter((d) => need(d.history.at(-1)).stock > 0)).toHaveLength(4);
  const w = need(desks.find((d) => d.brokerage)?.history.at(-1)?.wealth);
  const x = statement(s);
  expect(w.insuranceIncome).toBe(0);
  expect(x.inputs.annuity?.principal).toBe(w.broker?.annuity);
  expect(x.inputs.annuity?.gross).toBeGreaterThan(0);
  expect(desks.filter((d) => d.bank && d.history.at(-1)?.shared)).toHaveLength(1);
  const copy = engine.load(engine.save(s));
  s.incidents.tail = 1;
  play(s);
  play(copy);
  expect(statement(s).billed).toBe(0);
  expect(statement(copy).billed).toBeGreaterThan(0);
}, 30000);
it('keeps insufficiently funded standalone expenses in arrears through runoff', () => {
  const s = start();
  play(s, 7);
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  play(s, 16);
  expect(desk(s).completed).toBeUndefined();
  expect(last(s).unpaid).toBeGreaterThan(0);
  expect(last(s).stock).toBe(0);
});
it('binds the protection quote to retained bank borrowers', () => {
  const s = start();
  const loans = s.bank.loans.material.loans
    .filter((l) => l.balance > 0 && l.stage === -1 && !l.lead && !l.exit && l.county === 0)
    .map((l) => l.id);
  expect(loans.length).toBeGreaterThan(0);
  const id = s.businesses.next;
  const proposal = {
    action: 'launch' as const,
    month: s.meta.monthIndex,
    id,
    terms: { line: 'protection', agency: { ...tied, loans }, route: partner },
  };
  expect(
    engine.submitDecisions(s, {
      business: { ...proposal, terms: { ...proposal.terms, agency: { ...tied, loans: [999999] } } },
    }).ok,
  ).toBe(false);
  sign(s, { business: proposal });
  play(s);
  play(s, need(s.businesses.cases.at(-1)?.earliest) - s.meta.monthIndex + 1);
  sign(s, { entityOrders: [{ action: 'commit', id, month: s.meta.monthIndex, amount: partner.setupCents }] });
  play(s, 4);
  const rows = need(s.entityBooks?.services?.desks.find((d) => d.id === id)?.history.at(-1)?.agency?.rows);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((r) => loans.includes(need(r.loan)))).toBe(true);
});
it('submits a priced buy proposal without a book or purchase proceeds', () => {
  const s = openAgency(mandate, {
    mode: 'buy',
    seller: 'outside',
    priceCents: 25000000,
    incomingBookCents: 10000000,
    integrationCents: 100000,
    integrationRisk: 0.1,
  });
  const view = engine.businesses(s).cases[0];
  expect(view?.status).toBe('marketplace');
  expect(view?.agency?.proposal?.multiple).toBe(2.5);
  expect(view?.acquisition?.settled).toBe(0);
  expect(view?.desk).toBeNull();
});
it('tenders portable business once and requires a separate review to convert to a partner', () => {
  const s = openAgency(mandate, {
    mode: 'liftout',
    producers: 1,
    rampMonths: 1,
    signingCents: 100000,
    guaranteesCents: 200000,
    portableClients: 10,
    attrition: 0.25,
    disputeRisk: 0.2,
  });
  play(s, 7);
  expect(
    desk(s)
      .history.filter((h) => h.portable)
      .map((h) => h.portable),
  ).toEqual([6]);
  sign(s, {
    business: {
      action: 'convert',
      id: 1,
      month: s.meta.monthIndex,
      counterparty: 'referral',
      bankShare: 0.35,
      setupCents: 1000,
    },
  });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('runoff');
  expect(s.businesses.cases[1]?.status).toBe('review');
  expect(s.entityBooks?.services?.desks).toHaveLength(1);
  expect(statement(s).billed).toBe(0);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('rejects an unevidenced state and confines limited BHC review to credit insurance', () => {
  const s = start();
  const loans = s.bank.loans.material.loans
    .filter((l) => l.balance > 0 && l.stage === -1 && !l.lead && !l.exit && l.county === 0)
    .map((l) => l.id);
  const agency: AgencyContract = {
    ...tied,
    licenses: ['credit'],
    mix: [{ product: 'credit', share: 1 }],
    loans,
  };
  const id = s.businesses.next;
  const terms = { line: 'limitedAgency', route: partner, agency };
  const command = { action: 'launch' as const, id, month: s.meta.monthIndex, terms };
  expect(
    engine.submitDecisions(s, {
      business: { ...command, terms: { ...terms, agency: { ...agency, state: 'NV' } } },
    }).ok,
  ).toBe(false);
  sign(s, { business: command });
  play(s);
  expect(s.businesses.cases.at(-1)?.reviews.map((r) => r.kind)).toContain('notice');
  expect(s.businesses.cases.at(-1)?.reviews.map((r) => r.kind)).toContain('license');
  expect(
    engine.submitDecisions(s, {
      business: { ...command, id: id + 1, month: s.meta.monthIndex, terms: { ...terms, line: 'protection' } },
    }).ok,
  ).toBe(false);
});
it('retains signed tickets through a price edit, financial interruption and delivery failure', () => {
  const s = start(),
    before = statement(s);
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: { ...serviceConfig.defaults, pricing: 'premium' } }],
    },
  });
  play(s);
  expect(statement(s).rows.some((r) => r.ticket === 150000)).toBe(true);
  expect(statement(s).rows.some((r) => r.ticket === 165000)).toBe(true);
  const prev = statement(s);
  s.incidents.tail = 1;
  play(s);
  expect(statement(s).reversal).toBe(prev.claim);
  expect(statement(s).accounts).toBeGreaterThan(0);
  expect(statement(s).score).toBeLessThan(before.score);
  expect(statement(s).billed).toBe(0);
});
