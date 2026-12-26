import { applicationCosts } from '../src/game/applications';
import { auditAgency } from '../bin/agency-corrections';
import { it, expect, beforeAll } from 'vitest';
import fc from 'fast-check';
import {
  agencyContract,
  brokerageContract,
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
import {
  annuityRoute,
  creditFiles,
  insuranceClose,
  splitCents,
  type InsuranceInput,
} from '../src/businesses/agency';
import { insuranceCurves, agencyStudy } from '../src/businesses/agency-economics';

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
  openBroker(
    {
      ...example,
      annuity: {
        ...need(example.annuity),
        agencyId: 1,
        carrier: mandate.carrier,
        replacement: mandate.alternate?.carrier ?? 'other',
        arrangement: 'trail',
      },
    },
    s,
  );
  play(s, 10);
  const earlier = engine.save(s);
  play(s, 2);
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
  expect(last(s).queue).toBeGreaterThan(0);
  // Reserve enough cash for a clean transfer by exiting the earlier book.
  // Keep the separately tested unfunded tail on a later voluntary exit.
  const active = engine.load(earlier);
  const recovered = engine.load(engine.save(s));
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(desk(packet).history.length).toBeLessThan(desk(s).history.length);
  const before = engine.hash(s);
  expect(engine.forecast(packet, { months: 4 })).toEqual(engine.forecast(s, { months: 4 }));
  expect(engine.hash(s)).toBe(before);
  play(s, 3);
  play(recovered, 3);
  expect(engine.hash(s)).toBe(engine.hash(recovered));
  expect(last(s).queue).toBe(0);
  expect(statement(s).billed).toBeGreaterThan(0);
  expect(statement(active).inputs.annuity?.principal).toBeGreaterThan(0);
  sign(active, { business: { action: 'runoff', month: active.meta.monthIndex, id: 1 } });
  play(active);
  sign(active, {
    agencyTransfer: {
      month: active.meta.monthIndex,
      id: 1,
      action: 'transfer',
      cost: 12345,
      counterparty: 'successor',
      clientConsent: true,
      successorQualified: true,
    },
  });
  play(active);
  expect(statement(active).transferred).toBeGreaterThan(0);
  expect(statement(active).inputs.annuity?.principal).toBeGreaterThan(0);
  expect(statement(active).inputs.annuity?.gross).toBe(0);
  play(active, 2);
  expect(last(active).unpaid).toBe(0);
  expect(desk(active).completed).toBeDefined();
  expect(
    need(active.entityBooks?.services?.desks).filter(
      (d) => d.pool !== 'insurance' && need(d.history.at(-1)).stock > 0,
    ),
  ).toHaveLength(3);
  expect(engine.hash(engine.load(engine.save(active)))).toBe(engine.hash(active));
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

it('services signed protection on a deteriorated or exiting loan, then withholds renewal', () => {
  const s = start();
  const loan = need(
    s.bank.loans.material.loans.find((l) => !l.lead && l.balance > 0 && l.stage === -1 && !l.exit),
  );
  const policy = { ...tied, loans: [1, 2, 3, 4], mix: [{ product: 'credit' as const, share: 1 }] };
  s.bank.loans.material.loans = policy.loans.map((id) => ({ ...loan, id, county: 0 }));
  const files = creditFiles(s, policy);

  const a = insuranceClose(bankConfig, policy, period(1, 2), undefined, { ...facts(2), files }, 1);
  expect(a.accounts).toBe(4);
  // Files 1 and 2 deteriorate or enter an exit plan, 3 pays off, 4 stays current.
  need(s.bank.loans.material.loans[0]).stage = 0;
  need(s.bank.loans.material.loans[1]).exit = true;
  need(s.bank.loans.material.loans[2]).balance = 0;
  const retained = creditFiles(s, policy);
  expect(retained.map((f) => [f.id, f.eligible])).toEqual([
    [1, false],
    [2, false],
    [4, true],
  ]);
  const b = insuranceClose(
    bankConfig,
    policy,
    period(2, 0, 1.497),
    a,
    { ...facts(0, 1.497), files: retained },
    1,
  );
  expect(b.rows.map((r) => r.loan)).toEqual([1, 2, 4]);
  expect(b.terminatedLoans).toBe(1);
  expect(b.cancelled).toBeCloseTo(1.006);
  expect(b.refund).toBe(91667 + 3 * 183);
  expect(b.clawback).toBe(13750 + 3 * 28);
  // One contract on file 4 renews. No clawback on a natural lapse.
  const due = insuranceClose(
    bankConfig,
    policy,
    period(13, 0, 0.44411),
    b,
    { ...facts(0, 0.44411), files: retained },
    1,
  );
  expect(due.deniedRenewals).toBeCloseTo(1.996);
  expect(due.eligible).toBeCloseTo(0.998);
  expect(due.rows.map((r) => r.loan)).toEqual([4]);
  expect(due).toMatchObject({ placed: 88822, base: 13323, refund: 0, clawback: 0 });
  expect(due.lapsed + due.renewals).toBeCloseTo(b.accounts);
  const simultaneous = insuranceClose(
    bankConfig,
    policy,
    period(13, 0, 0.445),
    a,
    { ...facts(0, 0.445), files: retained },
    1,
  );
  expect(simultaneous).toMatchObject({ deniedRenewals: 3, eligible: 1, renewals: 0.89, placed: 89000 });
});
it('applies a separately signed replacement license with a single fee, wait and restart', () => {
  const s = openAgency({ ...mandate, expires: 31 }, { ...team, producers: 1 });
  play(s, 32 - s.meta.monthIndex);
  const evidence = { state: 'CA', licenses: mandate.licenses, expires: 100 };
  const request = { action: 'relicense' as const, id: 1, month: s.meta.monthIndex, evidence };
  for (const change of [{ state: 'NV' }, { licenses: ['life' as const] }, { expires: 36 }]) {
    expect(
      engine.submitDecisions(s, { business: { ...request, evidence: { ...evidence, ...change } } }).ok,
    ).toBe(false);
  }
  const restart = () => ({ business: { action: 'restart' as const, month: s.meta.monthIndex, id: 1 } });
  expect(engine.submitDecisions(s, restart()).ok).toBe(false);
  sign(s, { business: request });
  expect(engine.submitDecisions(s, { business: request }).ok).toBe(false);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  play(s);
  const r = need(s.businesses.cases[0]?.relicensing?.[0]);
  expect(r).toMatchObject({ filed: 32, due: 35, cost: 4500, granted: null });
  const entries = engine.applications(s).business.filter((x) => x.id === r.id);
  expect(entries).toHaveLength(1);
  expect(entries[0]?.cost).toBeGreaterThanOrEqual(4500);
  expect(engine.submitDecisions(s, restart()).ok).toBe(false);
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(packet, { months: 4 })).toEqual(engine.forecast(s, { months: 4 }));
  play(s, 3);
  expect(r.granted).toBe(true);
  expect(statement(s).billed).toBe(0);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(engine.businesses(s).cases[0]?.agency?.licenseExpiry).toBe(100);
  sign(s, restart());
  play(s, 3);
  expect(r.restarted).toBe(36);
  expect(statement(s).billed).toBeGreaterThan(0);
  expect(s.businesses.cases[0]?.terms.agency?.expires).toBe(31);
  const copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(engine.hash(s));
  need(copy.businesses.cases[0]?.relicensing?.[0]).evidence.expires++;
  expect(() => engine.load(engine.save(copy))).toThrow();
}, 30000);
it('allows a new reviewed and separately funded launch only after discharge', () => {
  const s = openAgency(single, partner);
  play(s, 6);
  const launch = () => ({
    business: {
      action: 'launch' as const,
      id: s.businesses.next,
      month: s.meta.monthIndex,
      terms: { line: 'agency', route: partner, agency: { ...single, carrier: 'newCarrier' } },
    },
  });
  sign(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } });
  play(s);
  expect(engine.submitDecisions(s, launch()).ok).toBe(false);
  play(s, 14);
  expect(desk(s).completed).toBeDefined();
  sign(s, launch());
  play(s);
  const second = need(s.businesses.cases.at(-1));
  expect(second.status).toBe('review');
  expect(second.reviews.some((r) => r.kind === 'license')).toBe(true);
  play(s, need(second.earliest) - s.meta.monthIndex + 1);
  expect(second.status).toBe('effective');
  expect(s.entityBooks?.services?.desks).toHaveLength(1);
  sign(s, { entityOrders: [{ action: 'capitalize', id: 2, month: s.meta.monthIndex, amount: 5000000 }] });
  play(s);
  sign(s, {
    entityOrders: [{ action: 'commit', id: 2, month: s.meta.monthIndex, amount: partner.setupCents }],
  });
  play(s, 4);
  expect(s.entityBooks?.services?.desks.at(-1)?.history.at(-1)?.agency?.premium).toBeGreaterThan(0);
  expect(statement(s).income).toBe(0);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
}, 30000);
it.each(['upfront', 'trail'] as const)(
  'removes failed carrier %s claims and assigns only new principal to the signed replacement',
  (arrangement) => {
    const failure = arrangement === 'trail' ? 43 : 41;
    const s = openAgency({ ...mandate, failure }, { ...team, producers: 1 });
    const annuity = {
      ...need(example.annuity),
      agencyId: 1,
      carrier: 'first',
      replacement: 'other',
      arrangement,
    };
    openBroker({ ...example, annuity }, s);
    play(s, failure - s.meta.monthIndex);
    const prior = statement(s);
    expect(prior.primaryAnnuityClaim).toBeGreaterThan(0);
    expect(prior.annuityClaim).toBe(prior.primaryAnnuityClaim);
    const old = need(prior.inputs.annuity);
    expect(old.principal).toBe(old.primaryPrincipal);
    const copy = engine.load(engine.save(s));
    play(s);
    play(copy);
    expect(engine.hash(s)).toBe(engine.hash(copy));
    const after = statement(s),
      flow = need(after.inputs.annuity);
    expect(after.annuityCredit).toBe(prior.annuityClaim);
    expect(after.annuityCollected).toBe(0);
    expect(after.primaryAnnuityClaim).toBe(0);
    expect(after.reversal).toBe(
      prior.annuityClaim +
        prior.primaryClaim +
        Math.round(0.01 * (prior.claim - prior.annuityClaim - prior.primaryClaim)),
    );
    expect(after.payout).toBe(Math.floor(((after.collected + after.immediate) * 35 + 50) / 100));
    expect(flow.placing).toBe('other');
    expect(flow.primaryPrincipal).toBeGreaterThan(0);
    expect(flow.primaryPrincipal + flow.premium).toBe(flow.principal);
    if (arrangement === 'trail') {
      expect(flow.premium).toBe(0);
      expect(flow.gross).toBe(0);
    } else expect(flow.premium).toBeGreaterThan(0);
    const w = need(s.entityBooks?.services?.desks.find((d) => d.brokerage)?.history.at(-1)?.wealth);
    expect(flow.gross).toBe(
      w.rows.reduce(
        (n, r) =>
          n +
          Math.round((r.lot?.premium ?? 0) * (arrangement === 'trail' ? (0.0025 * w.delivered) / 12 : 0.03)),
        0,
      ),
    );
    expect(w.insuranceIncome).toBe(0);
    expect(after.annuityIncome).toBe(flow.gross - prior.annuityClaim);
    expect(
      engine
        .statements(s, { scope: 'consolidated', span: 'month' })
        .schedules?.lines.find((r) => r.line === 'HI 5.d.(3)')?.amount,
    ).toBe(after.annuityIncome);
    play(s);
    expect(statement(s).annuityCollected).toBe(after.annuityClaim - Math.round(after.annuityClaim * 0.01));
    const next = need(statement(s).inputs.annuity);
    expect(next.premium).toBeGreaterThan(0);
    expect(next.gross).toBeGreaterThan(0);
    if (arrangement === 'trail') {
      expect(next.principal - next.primaryPrincipal).toBe(next.premium);
      const second = need(s.entityBooks?.services?.desks.find((d) => d.brokerage)?.history.at(-1)?.wealth);
      expect(next.gross).toBe(
        second.rows.reduce(
          (n, r) => n + Math.round(((r.lot?.premium ?? 0) * 0.0025 * second.delivered) / 12),
          0,
        ),
      );
    }
    need(statement(copy).inputs.annuity).primaryPrincipal++;
    expect(() => engine.load(engine.save(copy))).toThrow();
  },
  30000,
);

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: -815455, 172051, 20729, 2074540, -1048890, -1049155, -1049479, -1451903, -1452233, -1452638.
it('independently reconciles every quote and the actual cohort acquisition and closed costs', () => {
  const s = openAgency(mandate, { ...team, producers: 1 });
  play(s, 19);
  const v = auditAgency(s);
  expect(v.admitted).toBeCloseTo(19.90277778);
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 168813, 20318, 2072298,
  // -813213, -813213; with repair 1 alone 168819, 20317, 2072292, -813207, -813207.
  // 2026-12-26, Stage 34, on the owner’s word: the other banks’ fees now follow their own volume and not their size, so they spend and compete a little
  // differently. Was -813228, 2072313, 20321, 168826.
  expect(v).toMatchObject({
    perPolicy: 168918,
    paid25: 20323,
    closingCost: 2072318,
    closingCash: -813233,
    closingProfit: -813233,
  });
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was -1047583, -1450269, -1047266,
  // -1449873, -1047007, -1449548; with repair 1 alone each is $0.05 to $0.07 higher than that.
  // 2026-12-26, Stage 34, on the owner’s word: the line at the bank now bears its share of the bank’s common costs, and what a policy brings is told
  // after it; the company’s own result above does not move by it. The last few cents are the other banks’ fees by their own volume. Was -1047596,
  // -1450284, -1047279, -1449888, -1047019, -1449564.
  expect(v.audit.map((q) => q.contribution)).toEqual([
    -6087312, -7749930, -6086995, -7749533, -6086736, -7749209,
  ]);
  for (const q of v.audit) {
    expect(q.crossings).toEqual([]);
    expect(q.distance).toBeNull();
    expect(q.cases.every((k) => k.payback === null)).toBe(true);
  }
}, 30000);
it('brackets a paid personal book to the cent and rejects a transient recovery', () => {
  // All acquisitions paid, $30 per $1,500 policy, i.e. $40 per $2k unit.
  const h = last(start());
  const earned = insuranceClose(
    bankConfig,
    single,
    period(1, 3),
    undefined,
    { ...facts(3), media: 12000, leads: 3 },
    1,
  );
  const close = {
    ...h,
    month: 1,
    stock: 3,
    limit: 100,
    opening: 0,
    backlog: 0,
    prices: 1,
    growth: 25,
    policy: { ...h.policy, utilization: 1 },
    agency: earned,
  };
  const quote = insuranceCurves(
    bankConfig,
    { capacity: 100, current: 3, fixed: 0, share: 1, prices: 1, upfront: 300000, ramp: 1 },
    {
      t: single,
      h: close,
      active: true,
      expense: h.payout + h.unitCost + h.step + earned.administration + 12000,
      ftp: 0,
    },
  );
  const standard = need(quote.find((k) => k.price === 'standard' && k.cost === 1));
  expect(standard.acquisitionPerUnit).toBe(4000);
  expect(standard.crossings).toEqual([{ volume: 80, before: -705, after: 553 }]);
  expect(standard.distance).toBe(77);
  // Positive at 2, negative at 10, -$3,228.08 at 12 and -$145.16 at 24.
  // $1.50 service + 4/3 policies x 0.003 claims x $40 = $1.66 per unit.
  expect(standard.cases.at(-1)).toEqual({ volume: 100, pretax: 25691, payback: 25 });
});
it('charges each class once and never cures a departure through a pending application', () => {
  const s = openAgency({ ...mandate, expires: 30 }, { ...team, producers: 1 });
  play(s, 31 - s.meta.monthIndex);
  sign(s, {
    business: {
      action: 'relicense',
      month: s.meta.monthIndex,
      id: 1,
      evidence: { state: 'CA', licenses: mandate.licenses, expires: 120 },
    },
  });
  play(s);
  const r = need(s.businesses.cases[0]?.relicensing?.[0]);
  const fee = (m: number) =>
    applicationCosts(engine.catalog, s, m)?.oneTime?.[bankConfig.applications.line] ?? 0;
  expect(fee(31)).toBe(4500);
  expect(fee(32)).toBe(0);
  sign(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } });
  play(s, 4);
  expect(r.granted).toBe(false);
  expect(s.businesses.cases[0]?.status).toBe('runoff');
  expect(statement(s).income).toBeLessThanOrEqual(0);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
}, 30000);
it('refuses unnamed direct counterparties and reverses a failed $100 annuity fee in full', () => {
  const election = { ...need(example.annuity), agencyId: 1 };
  const direct = { ...election, carrier: mandate.carrier };
  expect(annuityRoute({ ...mandate, failure: 2 }, direct, 2)).toBeNull();
  expect(annuityRoute(mandate, { ...direct, replacement: 'wrong' }, 1)).toBeNull();
  expect(annuityRoute(mandate, { ...direct, carrier: 'wrong' }, 1)).toBeNull();
  const a = insuranceClose(
    bankConfig,
    mandate,
    period(1, 0),
    undefined,
    {
      ...facts(0),
      annuity: {
        source: 2,
        carrier: 'first',
        replacement: 'other',
        placing: 'first',
        premium: 333333,
        principal: 333333,
        primaryPrincipal: 333333,
        gross: 10000,
        primaryGross: 10000,
      },
    },
    1,
  );
  expect(a).toMatchObject({ immediate: 8000, primaryAnnuityClaim: 2000, claim: 2000, payout: 2800 });
  const b = insuranceClose(bankConfig, { ...mandate, failure: 2 }, period(2, 0), a, facts(0), 1);
  expect(b).toMatchObject({
    annuityCredit: 2000,
    annuityCollected: 0,
    reversal: 2000,
    claim: 0,
    annuityIncome: -2000,
    income: -2000,
    payout: 0,
    cash: 0,
  });
  expect(brokerageContract.safeParse({ ...example, annuity: election }).success).toBe(false);
  expect(
    brokerageContract.safeParse({
      ...example,
      annuity: { ...election, carrier: 'first', replacement: 'first' },
    }).success,
  ).toBe(false);
});
