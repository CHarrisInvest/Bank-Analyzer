import { authority, authoritySchema, bankConfig, businessCommandSchema, CAMELS_COMPONENTS, CRA_RATINGS,
  ENFORCEMENT_ACTIONS, MANAGEMENT_STYLES, type BusinessCase, type BusinessCommand, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createEngine, marketRatesFromMacro, money, type GameState, type NewGameSetup } from '../src/index';
import { exposure, powers, profile, readiness, schedule } from '../src/businesses/powers';
import { applicationCosts } from '../src/game/applications';
import { recheck } from '../src/businesses/lifecycle';
import type { RegionalModel } from '../src/regional/model';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'APPLICATIONS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const partner = { mode: 'partner', counterparty: 'vendor', bankShare: 0.25, setupCents: 100 } as const;
const build = { mode: 'build', producers: 2, rampMonths: 6, platformCents: 0 } as const;
const buy = { mode: 'buy', priceCents: 5000, incomingBookCents: 4000, integrationCents: 200, integrationRisk: 0.2, seller: 'seller' } as const;
function play(s: GameState, months = 1) {
  engine.advance(s, { target: { months }, stopOn: [] });
}
function open(over: Partial<NewGameSetup> = {}) {
  const s = engine.newGame({ ...setup, ...over });
  play(s);
  return s;
}
function record(s: GameState, at = 0) {
  const c = s.businesses.cases[at];
  if (!c) throw Error('Missing case');
  return c;
}
function launch(s: GameState, line = 'treasury', route: BusinessTerms['route'] = partner) {
  return { id: s.businesses.next, month: s.meta.monthIndex, action: 'launch', terms: { line, route } } as const;
}
const submit = (s: GameState, business: BusinessCommand) => engine.submitDecisions(s, { business }).ok;
function order(s: GameState, action: Exclude<BusinessCommand['action'],'launch'|'convert'|'offer'|'relicense'|'extend'>, id = 1) {
  return submit(s, { id, action, month: s.meta.monthIndex });
}
const reload = (s: GameState) => engine.load(engine.save(s));
const formed = () => {
  const s = engine.newGame(setup);
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, 4);
  expect(s.organization.parent).toBeTruthy();
  return s;
};

describe('authority contracts', () => {
  it.each([{ newMonths: 5 }, { shortMonths: 4 }, { planMonths: 1 }, { noticeMonths: 4 }, { grant: true },
    { profiles: authority.profiles.slice(1) }, { profiles: authority.profiles.concat(authority.profiles) }])('rejects invalid config %#', patch => {
    expect(authoritySchema.safeParse({ ...authority, ...patch }).success).toBe(false);
  });
  it.each([{ ...partner, bankShare: 1 }, { ...partner, mode: 'buy' }, { ...build, approval: true },
    { ...buy, incomingBookCents: -1 }, { ...build, platformCents: 0.001 }])('rejects invalid or injected terms %#', route => {
    expect(businessCommandSchema.safeParse({ month: 1, id: 1, action: 'launch', terms: { line: 'treasury', route } }).success).toBe(false);
  });
  it('uses parallel filings and adds the entire lead time independently of timing and scale', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 120 }), fc.boolean(), fc.boolean(), (month, extended, outsource) => {
      const route = outsource ? partner : build;
      const a = schedule(catalog, profile(catalog,'treasury'), { line: 'treasury', route }, month, extended);
      const review = month < 36 ? (extended ? 3 : 2) : 0;
      expect(a.earliest).toBe(month + review + (outsource ? 3 : 6));
      const b = schedule(catalog, profile(catalog,'agency'), { line: 'agency', route: build }, month, extended);
      expect(b.earliest).toBe(month + (extended ? 4 : 3) + 6);
      expect(b.filings.map(x => x.kind)).toEqual(month < 36 ? ['plan','notice','license'] : ['notice','license']);
    }));
  });
  it('keeps lift-out guarantees, attrition and dispute risk separate from readiness', () => {
    const route = { mode: 'liftout', producers: 3, rampMonths: 6, signingCents: 101, guaranteesCents: 300,
      portableClients: 2, disputeRisk: 0.2, attrition: 0.1 } as const;
    const s = open();
    expect(submit(s, launch(s,'treasury',route))).toBe(true);
    const c = record(s);
    const evidence = { operational: true, producers: 3, capacity: 1, funded: true };
    expect(exposure(route)).toBe(401);
    expect(readiness(c, 401, evidence).intake).toBe(false);
    const active: BusinessCase = { ...c, status: 'effective', effective: 10 };
    expect(readiness(active, 401, evidence).intake).toBe(true);
    expect(readiness(active, 400, evidence).intake).toBe(false);
    for (const e of [{ operational: false }, { producers: 2 }, { capacity: 0 }, { funded: false }])
      expect(readiness(active, 401, { ...evidence, ...e }).intake).toBe(false);
  });
  it('requires an evidenced charter and a positive small-place proxy below 5,000', () => {
    const s = open({ charter: 'national', homeCounty: 0 });
    const check = (population: number) => powers(catalog, { start: { population: [population] } } as unknown as RegionalModel,
      s, profile(catalog,'localAgency'));
    expect(check(4999)).toEqual([]);
    for (const n of [5000, 0, NaN]) expect(check(n)).not.toEqual([]);
    expect(submit(s, launch(s,'localAgency',build))).toBe(false);
    s.setup.charter = 'stateMember';
    expect(check(4999)).not.toEqual([]);
  });
});

describe('authority in the monthly engine', () => {
  it.each(MANAGEMENT_STYLES)('requires an explicit signed command for %s', style => {
    const s = open({ style });
    expect(order(s,'restart')).toBe(false);
    expect(submit(s, launch(s,'lockbox'))).toBe(false);
    const cmd = launch(s);
    expect(submit(s, cmd)).toBe(true);
    expect(submit(s, cmd)).toBe(false);
    expect(submit(s, launch(s))).toBe(false);
    play(s,5);
    expect(record(s)).toMatchObject({ earliest: 6, effective: null, status: 'building' });
    play(s);
    expect(record(s).effective).toBe(6);
    expect(engine.businesses(s).digest[0]?.mode).toBe('manual');
    expect(submit(s,launch(s,'lockbox',build))).toBe(true);
    play(s,3);
    expect(record(s,1)).toMatchObject({ earliest: 10, reviews: [], effective: null });
    play(s);
    expect(record(s,1).effective).toBe(10);
    expect(order(s,'runoff')).toBe(true);
    play(s);
    expect(record(s,1).status).toBe('suspended');
    expect(engine.businesses(s).cases.every(c => !c.constraints.intake && c.constraints.serviceExisting)).toBe(true);
  });
  it('does not silently extend consent and preserves one launch after an interrupted write', () => {
    const s = open();
    const cmd = launch(s,'treasury',build);
    const old = engine.save(s);
    expect(submit(s,cmd)).toBe(true);
    const restored = engine.load(old);
    expect(submit(restored,cmd)).toBe(true);
    const copy = reload(restored);
    expect(submit(copy,cmd)).toBe(false);
    play(s,9);
    play(copy,9);
    expect(engine.hash(copy)).toBe(engine.hash(s));
    expect(record(s).status).toBe('expired');
    expect(order(s,'renew')).toBe(true);
    expect(order(s,'renew')).toBe(false);
    const again = reload(s);
    play(s,3);
    play(again,3);
    expect(engine.hash(s)).toBe(engine.hash(again));
    expect(record(s).effective).toBe(10);
    expect(order(s,'cancel')).toBe(false);
    expect(s.businesses.events.filter(e => e.message.includes('authority effective'))).toHaveLength(1);
    expect(engine.businesses(s).cases[0]?.constraints.intake).toBe(false);
  });
  it('projects conditional authority and one filing fee on a private copy', () => {
    const s = open();
    const before = engine.hash(s);
    const cmd = launch(s);
    const preview = engine.previewBusiness(s, cmd, { months: 7 });
    expect(preview.forecast?.businesses[5]?.[0]?.status).toBe('effective');
    expect(preview.baseline?.businesses.flat()).toEqual([]);
    expect(preview.forecast?.months[0]?.netIncome).toBeLessThan(preview.baseline?.months[0]?.netIncome ?? 0);
    expect(engine.hash(s)).toBe(before);
    submit(s,cmd);
    play(s);
    expect(applicationCosts(catalog,s,1)?.oneTime.professional).toBe(25000);
    expect(applicationCosts(catalog,s,2)).toBeUndefined();
    const packet = engine.forecastPacket(s);
    expect(() => engine.load(packet)).toThrow();
    const bounded = engine.loadForecast(packet);
    expect(engine.forecast(bounded,{ months: 8 })).toEqual(engine.forecast(s,{ months: 8 }));
    expect(record(s).reviews[0]?.granted).toBeNull();
  });
  it('preserves overlapping application IDs, cancels only the signed scope and keeps sunk costs', () => {
    const s = open();
    expect(engine.submitDecisions(s,{ business: launch(s), filings: { planAmendment: { assets: 1.1 } } }).ok).toBe(true);
    expect(submit(s,launch(s,'leasing',build))).toBe(true);
    play(s);
    expect([s.applications.pending[0]?.id,...s.businesses.cases.map(c => c.reviews[0]?.id)]).toEqual([1,2,3]);
    expect(order(s,'cancel',2)).toBe(true);
    const copy = reload(s);
    play(copy,5);
    expect(record(copy,1).status).toBe('cancelled');
    expect(record(copy,1).reviews[0]?.granted).toBeNull();
    expect(engine.businessPlan(copy).businessGrants).toEqual([{ id: 1, line: 'treasury' }]);
    expect(reload(copy).applications.decided.some(a => a.id === 1)).toBe(true);
  });
  it('rejects changed terms and missing evidence at recovery', () => {
    const s = open();
    submit(s,launch(s));
    play(s,6);
    for (const corrupt of [
      (x: GameState) => { record(x).terms.route = { ...partner, bankShare: 0.5 }; },
      (x: GameState) => { record(x).reviews = []; },
      (x: GameState) => { record(x).effective = 5; },
      (x: GameState) => { x.governance.minutes = []; },
      (x: GameState) => { x.businesses.cases.push(record(x)); },
    ]) {
      const copy = structuredClone(s);
      corrupt(copy);
      expect(() => reload(copy)).toThrow();
    }
  });
  it('bars expansion under PCA, a formal agreement or consent order and requires a restart after cure', () => {
    const s = open();
    submit(s,launch(s));
    play(s,6);
    for (const action of ['formal','consent'] as const) {
      s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf(action);
      recheck(catalog,null,s);
      expect(record(s).status).toBe('suspended');
      expect(order(s,'restart')).toBe(false);
    }
    s.enforcement.action = 0;
    const capital = s.bank.capital;
    if (!capital) throw Error('Missing capital');
    s.bank.capital = { ...capital, category: 'undercapitalized' };
    expect(order(s,'restart')).toBe(false);
    s.bank.capital = capital;
    play(s);
    expect(record(s).status).toBe('suspended');
    expect(order(s,'restart')).toBe(true);
    const copy = reload(s);
    play(copy);
    expect(record(reload(copy))).toMatchObject({ effective: 6, status: 'effective' });
  });
  it('keeps a refused plan out of coverage through the reapplication wait', () => {
    const s = open();
    submit(s,launch(s));
    play(s,2);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
    play(s);
    expect(record(s).status).toBe('refused');
    s.enforcement.action = 0;
    expect(submit(s,launch(s))).toBe(false);
    expect(engine.businessPlan(s).businessGrants).toEqual([]);
    play(s,5);
    expect(submit(s,launch(s))).toBe(true);
  });
  it('requires an actual FHC, evidence and board approval, and reviews concurrent notices and licenses', () => {
    const s = formed();
    expect(submit(s,launch(s,'agency',build))).toBe(false);
    s.supervision.ratings.fill(2);
    s.cra.ratings[0] = CRA_RATINGS.indexOf('satisfactory') + 1;
    expect(engine.submitDecisions(s,{ filings: { fhc: true } }).ok).toBe(true);
    play(s,2);
    const cmd = launch(s,'agency',build);
    const sentiment = s.governance.sentiment;
    s.governance.sentiment = 0;
    expect(submit(s,cmd)).toBe(false);
    expect(s.governance.minutes.at(-1)?.proposal.kind).toBe('fhcActivity');
    s.governance.sentiment = sentiment;
    s.cra.ratings[0] = 0;
    expect(submit(s,cmd)).toBe(false);
    s.cra.ratings[0] = CRA_RATINGS.indexOf('satisfactory') + 1;
    expect(submit(s,cmd)).toBe(true);
    play(s);
    expect(record(s).reviews.map(r => [r.kind,r.due])).toEqual([['plan',8],['notice',8],['license',9]]);
    s.supervision.ratings[CAMELS_COMPONENTS.indexOf('management')] = 4;
    play(s,2);
    expect(record(s).status).toBe('refused');
  });
  it('requires a public acquisition vote and never settles the purchase', () => {
    const s = open();
    const publicCopy = structuredClone(s);
    publicCopy.organization.listing = 'otc';
    expect(submit(publicCopy,launch(publicCopy,'treasury',buy))).toBe(true);
    expect(publicCopy.governance.minutes.at(-1)?.vote?.passed).toBe(true);
    expect(submit(s,launch(s,'treasury',buy))).toBe(true);
    play(s,9);
    expect(order(s,'renew')).toBe(true);
    play(s);
    expect(record(s)).toMatchObject({ status: 'marketplace', effective: null });
    expect(engine.businesses(s).cases[0]?.acquisition).toMatchObject({incoming:4000,cost:5200,settled:0,available:false});
    expect(engine.businesses(s).cases[0]?.constraints.intake).toBe(false);
  });
});

it('allows fresh consent on the first eligible turn and validates compacted renewal history', () => {
  const s = open();
  expect(submit(s,launch(s,'treasury',build))).toBe(true);
  play(s,8);
  expect(record(s).effective).toBeNull();
  expect(order(s,'renew')).toBe(true);
  const copy = reload(s);
  play(copy);
  expect(record(copy).effective).toBe(9);
  const bounded = engine.loadForecast(engine.forecastPacket(copy));
  expect(engine.forecast(bounded,{ months: 2 })).toEqual(engine.forecast(copy,{ months: 2 }));
  copy.governance.minutes = copy.governance.minutes.filter(m => m.month !== 1);
  expect(() => reload(copy)).toThrow();
});

it('rejects stale or mixed invalid instructions, permits cancellation before filing and charges nothing', () => {
  const s = open();
  const cmd = launch(s);
  expect(submit(s,{ ...cmd, month: 0 })).toBe(false);
  expect(engine.submitDecisions(s, { business: cmd, creditLimit: -1 }).ok).toBe(false);
  expect(s.businesses.cases).toEqual([]);
  expect(submit(s,cmd)).toBe(true);
  expect(order(s,'cancel')).toBe(true);
  play(s);
  expect(record(s)).toMatchObject({ status: 'cancelled', filed: null });
  expect(applicationCosts(catalog,s,1)).toBeUndefined();
  expect(submit(s,cmd)).toBe(false);
  expect(submit(s,launch(s,'treasury',build))).toBe(true);
  play(s,2);
  expect(engine.applications(reload(s)).business).toMatchObject([{ caseId: 2, outcome: 'pending', due: 4 }]);
});

it('does not grant new FHC activities during CRA or capital restrictions, even with sound management', () => {
  const s = formed();
  s.supervision.ratings.fill(2);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('satisfactory') + 1;
  expect(engine.submitDecisions(s,{ filings: { fhc: true } }).ok).toBe(true);
  play(s,2);
  const cmd = launch(s,'agency',build);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('needsToImprove') + 1;
  expect(submit(s,cmd)).toBe(false);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('satisfactory') + 1;
  if (!s.bank.capital) throw Error('Missing evidence');
  s.bank.capital = { ...s.bank.capital, wellCapitalized: false };
  expect(submit(s,cmd)).toBe(false);
});

it('retains duties and keeps a parent restriction after an insured bank cures management', () => {
  const s = formed();
  s.supervision.ratings.fill(1);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('outstanding') + 1;
  s.supervision.nextExam = 99;
  s.supervision.reportDue = -1;
  expect(engine.submitDecisions(s,{ filings: { fhc: true } }).ok).toBe(true);
  play(s,2);
  expect(submit(s,launch(s,'agency',build))).toBe(true);
  play(s,9);
  expect(engine.applications(s).business.map(r => r.outcome)).toEqual(['granted','granted','granted']);
  expect(order(s,'renew')).toBe(true);
  play(s);
  expect(record(s).status).toBe('effective');
  s.supervision.ratings[CAMELS_COMPONENTS.indexOf('management')] = 3;
  play(s);
  expect(record(s).status).toBe('suspended');
  expect(engine.businesses(s).cases[0]?.constraints.serviceExisting).toBe(true);
  s.supervision.ratings.fill(2);
  play(s);
  expect(record(s).status).toBe('suspended');
  expect(s.organization.parent?.review?.restricted).toBe(true);
  expect(engine.businesses(s).cases[0]?.bars).toContain('Parent restricted');
  expect(order(s,'restart')).toBe(false);
  expect(record(reload(s)).status).toBe('suspended');
});

it('keeps a three-month informal plan review separate from a BHC notice and preserves the one-month boundary', () => {
  const s = formed();
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('informal');
  expect(submit(s,launch(s,'processing',build))).toBe(true);
  play(s);
  expect(record(s).reviews.map(r => [r.kind, r.due])).toEqual([['plan',7],['notice',7]]);
  const shorter = { ...catalog, config: { ...bankConfig, authority: { ...authority, noticeMonths: 1 } } };
  const result = schedule(shorter, profile(catalog,'processing'), record(s).terms, 36, false);
  expect(result).toEqual({ filings: [{kind: 'notice', due: 37, cost: 0}], earliest: 43 });
});
