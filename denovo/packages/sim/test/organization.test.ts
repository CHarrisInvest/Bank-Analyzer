import { applicationsConfigSchema, bankConfig, CAMELS_COMPONENTS, CRA_RATINGS, ENFORCEMENT_ACTIONS } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createEngine, credit, debit, impactBetween, marketRatesFromMacro, money, post, type GameState, type NewGameSetup } from '../src/index';
import { fhcEligibility, standalone } from '../src/corporate/organization';
import { leafOf } from '../src/accounting/coa';
import { priceLevel } from '../src/game/compliance';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'APPLICATIONS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
const file = (s: GameState, kind: 'bhc' | 'fhc') => engine.submitDecisions(s, { filings: { [kind]: true } }).ok;
const reload = (s: GameState) => {
  const copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(engine.hash(s));
  return copy;
};
function required<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) throw Error('Missing fixture value');
  return value;
}
function formed() {
  const s = engine.newGame(setup);
  expect(file(s, 'bhc')).toBe(true);
  play(s, 4);
  expect(engine.organization(s).structure).toBe('bhc');
  return s;
}
function rated(s: GameState) {
  s.supervision.ratings.fill(2);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('satisfactory') + 1;
}
const management = CAMELS_COMPONENTS.indexOf('management');

describe('private common and Fed review', () => {
  it('opens with one bank and keeps it independent without a player instruction', () => {
    const s = engine.newGame(setup);
    const view = engine.organization(s);
    expect(view).toMatchObject({ issuer: 1, structure: 'standalone', listing: 'private', books: null, entities: [
      { id: 1, shares: 3_000_000, owners: [{ holder: 'organizers', shares: 750000 }, { holder: 'local', shares: 2100000 }, { holder: 'community', shares: 150000 }] },
    ] });
    view.entities.splice(0);
    expect(file(s, 'fhc')).toBe(false);
    play(s, 12);
    expect(s.organization.parent).toBeNull();
    expect(s.organization.entities).toHaveLength(1);
    expect(s.organization.cases).toEqual([]);
  });

  it('ties arbitrary whole common shares at par, including rounding residues', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 1e9 }), n => {
      const holders = standalone(catalog, $(n)).entities[0]?.owners ?? [];
      expect(holders.reduce((sum,o) => sum + o.shares, 0)).toBe(n);
      expect(holders.every(o => o.shares >= 0 && Number.isInteger(o.shares))).toBe(true);
    }));
  });

  it('rejects a shortened statutory notice and negative fees', () => {
    const rules = bankConfig.applications;
    for (const patch of [{ noticeDays: 30 }, { formationCost: -1 }])
      expect(applicationsConfigSchema.safeParse({ ...rules, organization: { ...rules.organization, ...patch } }).success).toBe(false);
  });

  it('uses the existing PCA and order gates, management odds and informal delay', () => {
    const s = engine.newGame(setup);
    play(s);
    const odds = engine.organization(s).bhc.odds;
    s.supervision.ratings[management] = 3;
    expect(engine.organization(s).bhc.odds).toBeLessThan(odds);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('informal');
    expect(engine.organization(s).bhc.months).toBe(3);
    for (const action of ['formal','consent'] as const) {
      s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf(action);
      expect(file(s, 'bhc')).toBe(false);
    }
    s.enforcement.action = 0;
    Object.assign(required(s.bank.capital), { category: 'undercapitalized', wellCapitalized: false });
    expect(file(s, 'bhc')).toBe(false);
  });

  it('retains denial, expenses once and waits to refile', () => {
    const s = engine.newGame(setup);
    expect(file(s,'bhc')).toBe(true);
    play(s,2);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
    play(s);
    const denied = reload(s);
    expect(denied.organization.cases[0]).toMatchObject({ status: 'denied', odds: 0, closingCents: 0 });
    denied.enforcement.action = 0;
    expect(file(denied,'bhc')).toBe(false);
    play(denied,bankConfig.applications.reapplyMonths - 1);
    expect(file(denied,'bhc')).toBe(true);
    expect(denied.bank.ledger.journal.filter(e => e.source.startsWith('bhc.'))).toHaveLength(1);
  });

  it('rechecks a binding restriction after approval, with no second fee or exchange', () => {
    const s = engine.newGame(setup);
    file(s,'bhc');
    play(s,3);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent');
    play(s);
    expect(reload(s).organization.cases[0]?.status).toBe('lapsed');
    expect(s.organization.parent).toBeNull();
  });
});

describe('exchange and continuation', () => {
  it('replays queued, pending, approved and effective states, carrying investment and each equity component once', () => {
    let s = engine.newGame(setup);
    const owners = structuredClone(s.organization.entities[0]?.owners);
    const identity = structuredClone(s.setup);
    expect(file(s,'bhc')).toBe(true);
    expect(file(s,'bhc')).toBe(true); // replacing a draft is idempotent
    for (const status of ['pending','pending','approved','effective','effective']) {
      const copy = reload(s);
      play(copy);
      play(s);
      expect(engine.hash(copy)).toBe(engine.hash(s));
      s = copy;
      expect(s.organization.cases).toHaveLength(1);
      expect(s.organization.cases[0]?.status).toBe(status);
      if (status !== 'effective') expect(s.organization.parent).toBeNull();
      expect(file(s,'bhc')).toBe(false);
    }
    const view = engine.organization(s);
    expect(s.setup).toEqual(identity);
    expect(view.entities[0]?.owners).toEqual([{ holder: 2, shares: 3_000_000 }]);
    expect(view.entities[1]?.owners).toEqual(owners);
    expect(view.issuer).toBe(2);
    const p = required(s.organization.parent).ledger;
    expect(p.balances.buffer).not.toBe(s.bank.ledger.balances.buffer);
    expect(p.journal.filter(e => e.source === 'parent.exchange')).toHaveLength(1);
    const fees = s.bank.ledger.journal.filter(e => e.source.startsWith('bhc.'));
    expect(fees.map(e => [e.period, e.lines[0]?.amount])).toEqual([[0,$(25000)],[3,$(50000 * priceLevel(catalog,3))]]);
    expect(view.books?.consolidated).toEqual(view.books?.bank);
    expect(view.books?.parent.cash).toBe(0);
    expect(view.books?.investment).toBe(view.books?.bank.equity);
    expect(p.periods[0]?.period).toBe(2);
    for (const a of catalog.chart.leaves.filter(a => a.class === 'equity'))
      expect(p.periods[0]?.closing[a.leaf]).toBe(s.bank.ledger.periods[3]?.closing[a.leaf]);
  });

  it('preserves the entire operating bank and capital when isolating the exchange from both fees', () => {
    const free = structuredClone(bankConfig);
    free.applications.organization.formationCost = 0;
    free.applications.kinds.bhc.cost = 0;
    const paired = createEngine(free, { checkInvariants: true });
    const a = paired.newGame(setup);
    const b = paired.newGame(setup);
    for (let month = 0; month < 12; month++) {
      if (month === 4) expect(paired.submitDecisions(a,{ filings: { bhc: true } }).ok).toBe(true);
      paired.advanceMonth(a);
      paired.advanceMonth(b);
      expect(a.bank.capital).toEqual(b.bank.capital);
    }
    expect(paired.organization(a).structure).toBe('bhc');
    expect(a.summaries).toEqual(b.summaries);
    expect(a.bank.tax).toEqual(b.bank.tax);
    expect(a.bank.ledger).toEqual(b.bank.ledger);
    expect(paired.organization(a).books?.consolidated).toEqual(paired.organization(a).books?.bank);
  });

  it('projects the decision and both fees from a detached packet, including an already formed parent', () => {
    const s = engine.newGame(setup);
    const h = engine.hash(s);
    const proposed = engine.loadForecast(engine.forecastPacket(s));
    expect(file(proposed,'bhc')).toBe(true);
    const before = engine.forecast(s,{ months: 6 });
    const after = engine.forecast(proposed,{ months: 6 });
    expect(after.organization.map(m => m.status)).toEqual(['pending','pending','approved','effective','effective','effective']);
    expect(impactBetween(before,after,3).organization.changed?.structure).toBe('standalone');
    expect(impactBetween(before,after).organization.changed?.structure).toBe('bhc');
    expect(impactBetween(before,after).netIncome).toBeLessThan(-70000);
    expect(engine.hash(s)).toBe(h);
    const group = formed();
    play(group,38);
    const copy = engine.loadForecast(engine.forecastPacket(group));
    expect(copy.organization.parent?.ledger.periods).toHaveLength(1);
    expect(engine.forecast(copy,{ months: 3 })).toEqual(engine.forecast(group,{ months: 3 }));
    expect(reload(group).organization.parent?.ledger.periods).toHaveLength(40);
  });

  it('keeps payments on the bank return, routes settlement through the parent once and continues after journal trimming', () => {
    const s = formed();
    play(s, 56);
    const p = required(s.organization.parent);
    const bank = s.bank.ledger.journal.filter(e => e.source === 'tax.paid' || e.source === 'tax.refund');
    const receipts = p.ledger.journal.filter(e => e.source.startsWith('agent.from.'));
    const payments = p.ledger.journal.filter(e => e.source.startsWith('agent.to.'));
    const amounts = (entries: typeof bank) => entries.map(e => [e.period, e.lines.find(l => l.amount > 0)?.amount]);
    expect(bank.length).toBeGreaterThan(0);
    expect(amounts(receipts)).toEqual(amounts(bank));
    expect(amounts(payments)).toEqual(amounts(bank));
    expect(p.ledger.journalOffset).toBeGreaterThan(0);
    const copy = reload(s);
    play(s, 3);
    play(copy, 3);
    expect(engine.hash(copy)).toBe(engine.hash(s));
  });

  it('rejects altered shares, missing filings, repeated events, phantom cash and moved opening balances', () => {
    const s = formed();
    for (const edit of [
      (g: GameState) => required(g.organization.entities[0]).shares++,
      (g: GameState) => g.organization.cases.pop(),
      (g: GameState) => g.organization.cases.push(required(g.organization.cases[0])),
      (g: GameState) => required(g.organization.parent).ledger.balances[leafOf(catalog.chart,catalog.roles.cash)] = 1,
      (g: GameState) => required(required(g.organization.parent).ledger.periods[0]).closing[catalog.chart.aoci] = 1,
    ]) {
      const broken = structuredClone(s);
      edit(broken);
      expect(() => engine.load(engine.save(broken))).toThrow();
    }
  });

  it('cannot rescue an insolvent bank on the exchange date or reopen its failed save', () => {
    const s = engine.newGame(setup);
    file(s,'bhc');
    play(s,3);
    post(catalog.chart,s.bank.ledger,{ period: 3, phase: 'opex',source: 'test.loss',
      lines: [debit('8390',$(40e6)),credit(catalog.roles.cash,$(40e6))] });
    play(s);
    expect(s.failure).toEqual({month:3,reason:'capital'});
    expect(engine.organization(s).books?.parent.cash).toBe(0);
    expect(() => engine.advanceMonth(reload(s))).toThrow(/game is over/);
  });
});

describe('financial holding company notice and remediation', () => {
  it('requires satisfactory or better at every insured bank and never treats unrated as well managed', () => {
    const good = { id: 1, wellCapitalized: true, composite: 1, management: 2, cra: 'outstanding', restricted: false } as const;
    expect(fhcEligibility([]).eligible).toBe(false);
    expect(fhcEligibility([good]).eligible).toBe(true);
    for (const bad of [{management:0},{management:3},{composite:3},{cra:null},{cra:'needsToImprove' as const},{wellCapitalized:false},{restricted:true}])
      expect(fhcEligibility([good,{ ...good, id:2,...bad }]).eligible).toBe(false);
  });

  it('keeps restrictions in force after the cure deadline and escalates only once', () => {
    const s = formed();
    rated(s);
    file(s, 'fhc');
    play(s, 2);
    expect(s.organization.cases.at(-1)?.day).toBe(2); // November
    s.supervision.nextExam = 99;
    s.supervision.reportDue = -1;
    s.supervision.ratings[management] = 4;
    play(s);
    const copy = reload(s);
    play(copy, bankConfig.applications.organization.cureMonths);
    expect(engine.organization(copy)).toMatchObject({ reviewDue: true, newFinancialActivities: false, structure: 'restrictedFhc' });
    expect(copy.alerts.some(a => a.kind === 'organization' && a.policy?.includes('expired'))).toBe(true);
    play(copy);
    expect(copy.alerts.some(a => a.kind === 'organization')).toBe(false);
    expect(engine.organization(copy).reviewDue).toBe(true);
  });

  it('counts 31 elapsed days from February 1, rechecks at effectiveness and restricts until cured', () => {
    const s = formed();
    expect(file(s,'fhc')).toBe(false);
    play(s,3);
    rated(s);
    expect(file(s,'fhc')).toBe(true);
    play(s);
    const pending = reload(s);
    expect(pending.organization.cases.at(-1)).toMatchObject({ filed:7, effective:8, day:4, status:'pending' });
    expect(engine.forecast(pending,{months:1}).organization[0]?.structure).toBe('fhc');
    pending.supervision.ratings[management] = 3;
    play(pending);
    expect(reload(pending).organization.cases.at(-1)?.status).toBe('denied');
    play(s);
    expect(engine.organization(reload(s)).newFinancialActivities).toBe(true);
    expect(file(s,'fhc')).toBe(false);
    s.cra.ratings[0] = CRA_RATINGS.indexOf('needsToImprove') + 1;
    play(s);
    expect(engine.organization(s)).toMatchObject({ structure:'restrictedFhc', newFinancialActivities:false, cureDue:null });
    s.supervision.ratings[management] = 3;
    play(s);
    expect(engine.organization(s).cureDue).toBe(10 + bankConfig.applications.organization.cureMonths);
    rated(s);
    play(s);
    expect(engine.organization(reload(s))).toMatchObject({ structure:'fhc', restrictedSince:null, cureDue:null });
  });
});
