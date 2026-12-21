/**
 * Catalog 20, the purchase side (Phase 9 stage 26; 07 §15, 4.10.1, 9.P1d): parts of other
 * banks' loans bought under the desk's purchase rule. The marketplace's counterparties are
 * made up here. Expected figures are worked out from counted populations and whole-number
 * arithmetic, not from the engine's own formulas.
 */
import { bankConfig, DECISION_AREAS, purchaseRule, syndicationOrder, syndicationSchema } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { assembleDecisions, buyParticipations, createClosings, createEngine, createPlayerBank, createProgramsState, defaultMaterialSettings, derivedRng, offerParticipations, parseSeed, purchaseRisk, relationshipWith, type GameState, type ParticipationOffer, type PurchaseResults } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { capOf, concentrationLimit, houseRule, judgeOrders, proposeTerms, ruleInForce, type BuyBounds, type BuyFacts, type BuyRule, type KnownOffer } from '../src/agents/syndication-policy';
import { registerSyndications } from '../src/businesses/catalog';
import { partsOutstanding, purchaseBounds } from '../src/businesses/syndications';
import { setup } from '../bin/servicing';
import { desk, engine, last, need, openDesk, play, sign } from './syndication-fixture';

const c = engine.catalog, q = c.config.syndications, market = c.config.programs.participations;
const leaf = (code: string) => leafOf(c.chart, code);
const CASH = leaf(c.roles.cash), REVIEW = leaf(c.roles.loanReview);
const BOUGHT = c.loans.findIndex((l) => l.id === 'participation_purchased_ci');
const PROPERTY = c.loans.findIndex((l) => l.id === 'participation_purchased_cre');
const T = c.tiers;
const clone = (s: GameState) => engine.load(engine.save(s));
const LEVEL = { none: 0, standard: 1, thorough: 2 } as const;
/** The dollars a look costs, as the marketplace's config has had them since Phase 4: read here so the test says what it assumes. */
const COST = { none: 0, standard: 600_000, thorough: 1_800_000 } as const;
const WIDE = { amount: 1, grade: 4, diligence: 'none', concentration: 2 } as const;

/** A part on offer, made up: an overline of a business loan from a nearby bank the bank has never dealt with. */
function part(over: Partial<ParticipationOffer> & { id: number }): ParticipationOffer {
  return { kind: 1, lead: 'nearby:0', borrower: 'Invented Borrower ' + over.id, industry: 0, product: BOUGHT, tier: 2, amount: 100_000_000, share: 0.25, spread: 0.03, expires: 999, odds: 0.12, lemon: false, ...over };
}
function put(s: GameState, offers: ParticipationOffer[]) {
  s.programs.participations.offers = offers;
  s.programs.participations.nextId = Math.max(s.programs.participations.nextId, ...offers.map((x) => x.id + 1));
}
const legalOf = (s: GameState) => Number((BigInt(need(s.bank.capital).totalCapital) * 15n) / 100n);
/** What the books say the bank holds of parts bought: the two products' balance accounts, not the loan grid. */
const held = (s: GameState) => [BOUGHT, PROPERTY].reduce((n, p) => n + Number(s.bank.ledger.balances[leaf(need(c.loans[p]).ledger.balance)]), 0);
const looks = (s: GameState, month: number) => s.bank.ledger.journal.filter((e) => e.period === month && e.source === 'loans.diligence');
/** What the month's journal put on the books for parts bought: the debit to their balance account as the month's loans were made. */
const originated = (s: GameState, month: number) => s.bank.ledger.journal.filter((e) => e.period === month && e.phase === 'originations').flatMap((e) => e.lines)
  .filter((l) => l.account === leaf(need(c.loans[BOUGHT]).ledger.balance) && l.amount > 0).reduce((n, l) => n + l.amount, 0);
const month = (s: GameState) => s.meta.monthIndex;
const purchase = (s: GameState) => need(last(s).purchase);
const view = (s: GameState) => need(need(engine.businesses(s).cases.find((x) => x.id === 1)).syndications?.purchase);
const order = (s: GameState, o: object) => sign(s, { syndications: { month: month(s), id: 1, ...o } as never });
const buy = (s: GameState, orders: { offer: number; amount: number; diligence?: string }[]) => sign(s, { participationOrders: orders });

// One invented bank whose desk was funded at month 11. Its mode follows the Balanced style: a department head's.
const opened = openDesk();
/** The desk by hand with a rule of the player's own, locked: a game at the month after the rule was signed. */
function byHand(rule: object = WIDE) {
  const s = clone(opened);
  sign(s, { modes: { staffing: 'manual' } });
  put(s, []);
  order(s, { rule });
  play(s);
  return s;
}
const hand = byHand();

describe('the purchase rule’s config and orders', () => {
  it('holds the house’s four bounds, frozen, and refuses any that cannot be', () => {
    expect(q.purchase).toEqual({ amount: { standard: 0.25, most: 0.5 }, grade: { standard: 2, most: 3 }, diligence: { standard: 'standard', least: 'standard' }, concentration: { standard: 0.25, most: 0.5 } });
    expect(purchaseBounds(c)).toEqual({ amount: { standard: 0.25, most: 0.5 }, grade: { standard: 2, most: 3 }, diligence: { standard: 1, least: 1 }, concentration: { standard: 0.25, most: 0.5 } });
    const bad = (purchase: object) => syndicationSchema.safeParse({ ...q, purchase: { ...q.purchase, ...purchase } }).success;
    expect(bad({})).toBe(true);
    for (const wrong of [{ amount: { standard: 0.6, most: 0.5 } }, { amount: { standard: 0, most: 0.5 } }, { amount: { standard: 0.25, most: 1.5 } }, { grade: { standard: 3, most: 2 } }, { grade: { standard: 1.5, most: 3 } },
      { diligence: { standard: '', least: 'standard' } }, { concentration: { standard: 0.6, most: 0.5 } }, { concentration: { standard: 0.25, most: 0.5, extra: 1 } }, { extra: 1 }])
      expect(bad(wrong)).toBe(false);
    // Bounds that name a look or a tier the game does not have stop the catalog from being built.
    const withBuy = (purchase: object) => () => registerSyndications({ ...bankConfig, syndications: { ...q, purchase: { ...q.purchase, ...purchase } } }, c.chart);
    expect(withBuy({})).not.toThrow();
    expect(withBuy({ diligence: { standard: 'standard', least: 'psychic' } })).toThrow(/Unsupported purchase rule bounds/);
    expect(withBuy({ diligence: { standard: 'none', least: 'standard' } })).toThrow(/Unsupported purchase rule bounds/);
    expect(withBuy({ grade: { standard: 2, most: 5 } })).toThrow(/Unsupported purchase rule bounds/);
  });

  it('takes a rule as one signed order of the month and never together with another', () => {
    expect(purchaseRule.safeParse(WIDE).success).toBe(true);
    for (const wrong of [{ ...WIDE, amount: 0 }, { ...WIDE, amount: 1.01 }, { ...WIDE, grade: -1 }, { ...WIDE, grade: 1.5 }, { ...WIDE, diligence: '' }, { ...WIDE, concentration: -0.1 }, { ...WIDE, buy: true }, { amount: 1, grade: 4, diligence: 'none' }])
      expect(purchaseRule.safeParse(wrong).success).toBe(false);
    const policy = { mode: 'manual', lead: true, hold: 0.5, fee: 0.005 };
    expect(syndicationOrder.safeParse({ month: 3, id: 1, rule: WIDE }).success).toBe(true);
    expect(syndicationOrder.safeParse({ month: 3, id: 1, rule: WIDE, policy }).success).toBe(false);
    expect(syndicationOrder.safeParse({ month: 3, id: 1, rule: WIDE, renew: { panel: 'Panel', expires: 99, accepted: true } }).success).toBe(false);
    // No order of the desk can carry a purchase: the schema has no place for one.
    for (const smuggled of [{ buys: [{ offer: 1, amount: 1 }] }, { participationOrders: [{ offer: 1, amount: 1 }] }, { rule: { ...WIDE, orders: [{ offer: 1, amount: 1 }] } }])
      expect(syndicationOrder.safeParse({ month: 3, id: 1, ...smuggled }).success).toBe(false);
    const s = clone(opened);
    const send = (o: object) => engine.submitDecisions(s, { syndications: { month: month(s), id: 1, ...o } as never }).ok;
    expect(send({ rule: { ...WIDE, diligence: 'psychic' } })).toBe(false);
    expect(send({ rule: { ...WIDE, grade: T } })).toBe(false);
    expect(engine.submitDecisions(s, { syndications: { month: month(s) + 1, id: 1, rule: WIDE } }).ok).toBe(false);
    expect(send({ rule: WIDE })).toBe(true);
    // A second order in the month is refused: the first stands, whole.
    expect(send({ rule: { ...WIDE, grade: 0 } })).toBe(false);
    expect(desk(s).pending).toEqual({ month: month(s), id: 1, rule: WIDE });
    expect(desk(s).rule).toBeUndefined();
    play(s);
    expect(desk(s).rule).toEqual(WIDE);
    expect(last(s).order).toEqual({ month: month(s) - 1, id: 1, rule: WIDE });
  });
});

describe('the rule itself, on what the bank knows', () => {
  const bounds: BuyBounds = { amount: { standard: 0.25, most: 0.5 }, grade: { standard: 2, most: 3 }, diligence: { standard: 1, least: 1 }, concentration: { standard: 0.25, most: 0.5 } };
  // A bank with $26,000,000.00 of capital: a legal limit of $3,900,000.00, which is also its own.
  const facts: BuyFacts = { month: 20, legal: 390_000_000, house: 390_000_000, capital: 2_600_000_000, outstanding: 0, open: '' };
  const house = houseRule(bounds);
  const offer = (id: number, tier: number, amount: number, expires = 20): KnownOffer => ({ id, tier, amount, expires });

  it('keeps the player’s figures by hand, holds a policy inside the house’s bounds and gives a department head the house’s own', () => {
    const own: BuyRule = { amount: 0.9, grade: 4, diligence: 0, concentration: 3 };
    expect(house).toEqual({ amount: 0.25, grade: 2, diligence: 1, concentration: 0.25 });
    expect(ruleInForce('manual', own, bounds)).toEqual(own);
    expect(ruleInForce('policy', own, bounds)).toEqual({ amount: 0.5, grade: 3, diligence: 1, concentration: 0.5 });
    expect(ruleInForce('delegated', own, bounds)).toEqual(house);
    // A tighter rule than the house's is kept as it is under a policy: the bounds are limits, not targets.
    const tight: BuyRule = { amount: 0.1, grade: 0, diligence: 2, concentration: 0.05 };
    expect(ruleInForce('policy', tight, bounds)).toEqual(tight);
    expect(ruleInForce('manual', tight, bounds)).toEqual(tight);
    // Each bound at its edge under a policy: on it is kept, past it is brought back to it.
    expect(ruleInForce('policy', { ...tight, amount: 0.5 }, bounds).amount).toBe(0.5);
    expect(ruleInForce('policy', { ...tight, amount: 0.5000001 }, bounds).amount).toBe(0.5);
    expect(ruleInForce('policy', { ...tight, grade: 3 }, bounds).grade).toBe(3);
    expect(ruleInForce('policy', { ...tight, grade: 4 }, bounds).grade).toBe(3);
    expect(ruleInForce('policy', { ...tight, diligence: 1 }, bounds).diligence).toBe(1);
    expect(ruleInForce('policy', { ...tight, diligence: 0 }, bounds).diligence).toBe(1);
    expect(ruleInForce('policy', { ...tight, concentration: 0.5 }, bounds).concentration).toBe(0.5);
    expect(ruleInForce('policy', { ...tight, concentration: 0.51 }, bounds).concentration).toBe(0.5);
    // Where the player never set a rule the house's stands in every mode.
    for (const mode of ['manual', 'policy', 'delegated'] as const) expect(ruleInForce(mode, undefined, bounds)).toEqual(house);
  });

  it('proposes no more of a part than the rule’s share of the legal limit, the amount on offer or the bank’s own limit', () => {
    // A quarter of $3,900,000.00 is $975,000.00.
    expect(capOf(house, facts, 500_000_000)).toBe(97_500_000);
    expect(capOf(house, facts, 97_500_000)).toBe(97_500_000);
    expect(capOf(house, facts, 97_499_999)).toBe(97_499_999);
    expect(capOf(house, { ...facts, house: 50_000_000 }, 500_000_000)).toBe(50_000_000);
    expect(capOf(house, { ...facts, legal: 0, house: 0 }, 500_000_000)).toBe(0);
    // An odd legal limit: a quarter of $3,900,000.03 is $975,000.00 and three quarters of a cent, never rounded up.
    expect(capOf(house, { ...facts, legal: 390_000_003 }, 500_000_000)).toBe(97_500_000);
    expect(capOf(house, { ...facts, legal: 390_000_004 }, 500_000_000)).toBe(97_500_001);
    expect(concentrationLimit(house, facts)).toBe(650_000_000);
    expect(concentrationLimit(house, { ...facts, capital: 2_600_000_003 })).toBe(650_000_000);
    expect(concentrationLimit(house, { ...facts, capital: 2_600_000_004 })).toBe(650_000_001);
  });

  it('proposes terms inside every bound, each proposal using up the room of the next', () => {
    const offers = [offer(4, 2, 500_000_000), offer(1, 0, 60_000_000), offer(2, 3, 80_000_000), offer(3, 2, 200_000_000, 19), offer(5, 1, 900_000_000)];
    // $6,500,000.00 in all, of which $5,000,000.00 is already held: $1,500,000.00 of room.
    const got = proposeTerms(house, { ...facts, outstanding: 500_000_000 }, offers);
    expect(got).toEqual([
      // In the order the offers were made; the one that lapsed last month is not among them.
      { offer: 1, tier: 0, offered: 60_000_000, cap: 60_000_000, room: 150_000_000, amount: 60_000_000, diligence: 1, reason: '' },
      { offer: 2, tier: 3, offered: 80_000_000, cap: 80_000_000, room: 90_000_000, amount: 0, diligence: 1, reason: 'Grade' },
      { offer: 4, tier: 2, offered: 500_000_000, cap: 97_500_000, room: 90_000_000, amount: 90_000_000, diligence: 1, reason: '' },
      { offer: 5, tier: 1, offered: 900_000_000, cap: 97_500_000, room: 0, amount: 0, diligence: 1, reason: 'Concentration' },
    ]);
    expect(got.reduce((n, x) => n + x.amount, 0) + 500_000_000).toBeLessThanOrEqual(650_000_000);
    // Closed, it proposes nothing and says why; with no limit to lend, nothing either.
    expect(proposeTerms(house, { ...facts, open: 'runoff' }, offers).map((x) => [x.amount, x.reason])).toEqual([[0, 'runoff'], [0, 'runoff'], [0, 'runoff'], [0, 'runoff']]);
    expect(proposeTerms(house, { ...facts, legal: 0, house: 0 }, [offer(1, 0, 60_000_000)])).toMatchObject([{ amount: 0, reason: 'Amount' }]);
  });

  it('judges a signed order at the edge of each bound: on it is filled as signed, a step past it not at all', () => {
    const offers = [offer(1, 2, 500_000_000), offer(2, 3, 500_000_000), offer(3, 2, 97_500_000)];
    const reason = (o: { offer: number; amount: number; diligence: number }, f: BuyFacts = facts, rule = house) => judgeOrders(rule, f, [o], offers)[0]?.reason;
    // Amount: $975,000.00 and one cent more.
    expect(reason({ offer: 1, amount: 97_500_000, diligence: 1 })).toBe('');
    expect(reason({ offer: 1, amount: 97_500_001, diligence: 1 })).toBe('Amount');
    // Grade: the third tier (2) and the fourth (3).
    expect(reason({ offer: 2, amount: 1, diligence: 2 })).toBe('Grade');
    expect(reason({ offer: 2, amount: 1, diligence: 2 }, facts, { ...house, grade: 3 })).toBe('');
    // Diligence: the standard look, a lighter one and a harder one.
    expect(reason({ offer: 1, amount: 1, diligence: 0 })).toBe('Diligence');
    expect(reason({ offer: 1, amount: 1, diligence: 1 })).toBe('');
    expect(reason({ offer: 1, amount: 1, diligence: 2 })).toBe('');
    // Concentration: $6,500,000.00 in all; with $5,525,000.00 held there is room for exactly $975,000.00.
    expect(reason({ offer: 1, amount: 97_500_000, diligence: 1 }, { ...facts, outstanding: 552_500_000 })).toBe('');
    expect(reason({ offer: 1, amount: 97_500_000, diligence: 1 }, { ...facts, outstanding: 552_500_001 })).toBe('Concentration');
    // Orders are judged in the order signed, and one filled uses up the room of the next.
    const two = judgeOrders(house, { ...facts, outstanding: 500_000_000 }, [{ offer: 1, amount: 97_500_000, diligence: 1 }, { offer: 3, amount: 52_500_001, diligence: 1 }, { offer: 3, amount: 52_500_000, diligence: 1 }], offers);
    expect(two.map((x) => x.reason)).toEqual(['', 'Concentration', 'Offer']);
    expect(judgeOrders(house, { ...facts, outstanding: 500_000_000 }, [{ offer: 1, amount: 97_500_000, diligence: 1 }, { offer: 3, amount: 52_500_000, diligence: 1 }], offers).map((x) => x.reason)).toEqual(['', '']);
    // No such part, more than is on offer, nothing at all, or a rule that is closed.
    expect(reason({ offer: 9, amount: 1, diligence: 1 })).toBe('Offer');
    expect(reason({ offer: 3, amount: 97_500_001, diligence: 1 })).toBe('Offer');
    expect(reason({ offer: 3, amount: 0, diligence: 1 })).toBe('Offer');
    expect(reason({ offer: 1, amount: 1, diligence: 1 }, { ...facts, open: 'Capital' })).toBe('Capital');
  });

  it('reads nothing of an offer that the seller’s file does not show', () => {
    // Two parts alike in every figure the file shows: one a loan the seller would rather not keep.
    const s = clone(hand);
    put(s, [part({ id: 500, lemon: false, odds: 0.12 }), part({ id: 501, lemon: true, odds: 0.99 })]);
    const [good, bad] = view(s).proposed;
    expect({ ...need(bad), offer: 0, room: 0 }).toEqual({ ...need(good), offer: 0, room: 0 });
    expect(JSON.stringify(view(s))).not.toMatch(/lemon|odds|health/);
    expect(JSON.stringify(engine.participations(s))).not.toMatch(/"lemon"|"odds"/);
  });
});

describe('adverse selection (R6)', () => {
  it('offers a stranger twelve bad parts in a hundred, and a bank it has dealt with five times three', () => {
    // 07 §15 as configured since Phase 4: 12% of what is offered is bad; each purchase from a lead cuts that by 15%, to 75% at most.
    expect(market.lemons.share).toBe(0.12);
    expect(market.relationship).toEqual({ perPurchase: 0.15, most: 0.75 });
    const run = (known: boolean) => {
      const programs = createProgramsState(c);
      if (known) for (const [kind, count] of Object.entries(market.leads)) for (let n = 0; n < count; n++) programs.participations.bought.push({ lead: kind + ':' + n, count: 5 });
      const offers: ParticipationOffer[] = [];
      for (let m = 0; m < 1200; m++) {
        offerParticipations(c, programs, m, derivedRng(parseSeed('ADVERSE-1'), 'credit', 7, m));
        offers.push(...programs.participations.offers.filter((x) => x.expires === m + market.offerMonths));
      }
      return offers;
    };
    const strangers = run(false), friends = run(true);
    expect(strangers.every((x) => x.odds === 0.12)).toBe(true);
    for (const x of friends) expect(x.odds).toBeCloseTo(0.03, 12);
    expect(relationshipWith(c, { ...createProgramsState(c), participations: { offers: [], nextId: 1, bought: [{ lead: 'nearby:0', count: 4 }], month: { diligence: 0, declined: 0 } } }, 'nearby:0')).toBeCloseTo(0.6, 12);
    // A count of bad parts inside four standard deviations of the binomial at each rate.
    const within = (offers: ParticipationOffer[], p: number) => {
      const n = offers.length, bad = offers.filter((x) => x.lemon).length, sd = Math.sqrt(n * p * (1 - p));
      expect(n).toBeGreaterThan(1500);
      expect(Math.abs(bad - n * p)).toBeLessThan(4 * sd);
      return bad / n;
    };
    const cold = within(strangers, 0.12), warm = within(friends, 0.03);
    expect(warm).toBeLessThan(cold / 2);
  });

  it('carries the uplift in the cohort bought, and less than a third of it from a lead the bank knows well', () => {
    // 10,000 parts offered by strangers hold 1,200 bad ones, each e^1.5 times as likely to default: bought unlooked-at,
    // the cohort's hazard is 1 + 0.12 × (e^1.5 − 1) times a clean cohort's. From a well-known lead 300 are bad.
    expect(market.lemons.health).toBe(1.5);
    const multiple = (bad: number, bought: number) => 1 + (bad / bought) * (Math.exp(1.5) - 1);
    const stranger = Math.log(multiple(1_200, 10_000)), friend = Math.log(multiple(300, 10_000));
    expect(stranger).toBeCloseTo(0.349108, 6);
    expect(friend).toBeCloseTo(0.099348, 6);
    expect(friend).toBeLessThan(stranger / 3);
    const s = clone(hand);
    // One part from each, in different tiers so that each is a cohort of its own. The odds are those the market made them with.
    put(s, [part({ id: 600, tier: 1, lead: 'nearby:0', odds: 0.12, amount: 40_000_000 }), part({ id: 601, tier: 2, lead: 'nearby:1', odds: 0.03, amount: 40_000_000 })]);
    s.programs.participations.bought = [{ lead: 'nearby:1', count: 5 }];
    expect(relationshipWith(c, s.programs, 'nearby:0')).toBe(0);
    expect(relationshipWith(c, s.programs, 'nearby:1')).toBe(0.75);
    buy(s, [{ offer: 600, amount: 40_000_000, diligence: 'none' }, { offer: 601, amount: 40_000_000, diligence: 'none' }]);
    const before = held(s);
    play(s);
    expect(purchase(s)).toMatchObject({ bought: 80_000_000, diligence: 0, declined: 0 });
    const { grid } = s.bank.loans;
    const risk = (tier: number) => {
      const cells = Array.from({ length: grid.buckets }, (_, b) => (BOUGHT * T + tier) * grid.buckets + b).filter((cell) => Number(grid.balance[cell]) > 0);
      expect(cells).toHaveLength(1);
      return Number(need(grid.risk)[need(cells[0])]);
    };
    expect(risk(1)).toBeCloseTo(stranger, 6);
    expect(risk(2)).toBeCloseTo(friend, 6);
    // Each purchase deepens the relationship with its seller by one.
    expect(s.programs.participations.bought).toEqual([{ lead: 'nearby:1', count: 6 }, { lead: 'nearby:0', count: 1 }]);
    expect(relationshipWith(c, s.programs, 'nearby:0')).toBeCloseTo(0.15, 12);
    // What was bought is on the books once, in the product for parts bought: what was paid, less the first month's repayments.
    expect(before).toBe(0);
    expect(held(s)).toBeGreaterThan(79_000_000);
    expect(held(s)).toBeLessThanOrEqual(80_000_000);
    expect(originated(s, month(s) - 1)).toBe(80_000_000);
  });
});

describe('diligence (R7)', () => {
  it('leaves fewer hidden bad parts among those bought the more is spent looking', () => {
    expect(market.diligence.map((x) => [x.id, x.cost * 100, x.catches])).toEqual([['none', COST.none, 0], ['standard', COST.standard, 0.5], ['thorough', COST.thorough, 0.85]]);
    // Of 10,000 parts 1,200 are bad. No look buys them all. A standard look finds 600 and buys 9,400 with 600 bad.
    // A thorough one finds 1,020 and buys 8,980 with 180 bad.
    const counted = [{ level: 0, bad: 1_200, bought: 10_000 }, { level: 1, bad: 600, bought: 9_400 }, { level: 2, bad: 180, bought: 8_980 }];
    const hidden = counted.map((x) => x.bad / x.bought);
    expect(hidden[0]).toBe(0.12);
    expect(hidden[1]).toBeCloseTo(0.0638298, 7);
    expect(hidden[2]).toBeCloseTo(0.0200445, 7);
    for (const [i, x] of counted.entries()) expect(purchaseRisk(c, 0.12, need(market.diligence[x.level]).catches)).toBeCloseTo(Math.log(1 + need(hidden[i]) * (Math.exp(1.5) - 1)), 12);
    // The same, counted: 3,000 parts at each level, 360 of them bad, looked into and bought one by one.
    const outcome = (level: number) => {
      const programs = createProgramsState(c), bank = createPlayerBank(c, 'Invented Bank');
      const rng = derivedRng(parseSeed('DILIGENCE-1'), 'credit', level, 0);
      const out: PurchaseResults = { bought: 0, byProduct: new Float64Array(c.loans.length), diligence: 0, declined: 0, overLimit: 0, unfunded: 0 };
      let bad = 0, bought = 0;
      for (let n = 1; n <= 3000; n++) {
        const lemon = n % 25 < 3;
        programs.participations.offers = [part({ id: n, lemon, amount: 10_000 })];
        programs.participations.nextId = n + 1;
        const before = out.bought;
        buyParticipations(c, programs, bank.loans.material, [{ offer: n, amount: 10_000, diligence: level }], createClosings(c), need(setup.rates), 3_000_000_000, defaultMaterialSettings(c), 1e12, 0, rng, [], out);
        if (out.bought > before) { bought += 1; if (lemon) bad += 1; }
      }
      // Every look was paid for once, whether or not it found anything.
      expect(out.diligence).toBe(3000 * need([COST.none, COST.standard, COST.thorough][level]));
      expect(out.declined + out.bought).toBe(3000 * 10_000);
      return { bad, bought, share: bad / bought };
    };
    const got = [0, 1, 2].map(outcome);
    expect(got[0]).toMatchObject({ bad: 360, bought: 3000 });
    for (const [i, x] of got.entries()) {
      const p = need(hidden[i]), sd = Math.sqrt((p * (1 - p)) / x.bought);
      expect(Math.abs(x.share - p)).toBeLessThan(4 * sd + 1e-12);
    }
    expect(need(got[2]).share).toBeLessThan(need(got[1]).share);
    expect(need(got[1]).share).toBeLessThan(need(got[0]).share);
  });

  it('pays for each look once, in the month it is made, and never for an order the rule refused', () => {
    const s = byHand({ amount: 1, grade: 2, diligence: 'none', concentration: 2 });
    put(s, [part({ id: 700, amount: 30_000_000 }), part({ id: 701, amount: 20_000_000 }), part({ id: 702, tier: 3, amount: 20_000_000 })]);
    buy(s, [{ offer: 700, amount: 30_000_000, diligence: 'thorough' }, { offer: 701, amount: 20_000_000, diligence: 'standard' }, { offer: 702, amount: 20_000_000, diligence: 'thorough' }]);
    const at = month(s), cash = Number(s.bank.ledger.balances[CASH]);
    play(s);
    // $18,000.00 and $6,000.00: one entry, to loan review expense, out of cash. The part the rule refused was never looked into.
    expect(purchase(s).signed.map((x) => x.reason)).toEqual(['', '', 'Grade']);
    expect(looks(s, at).map((e) => e.lines.map((l) => [l.account, l.amount]))).toEqual([[[REVIEW, 2_400_000], [CASH, -2_400_000]]]);
    expect(purchase(s)).toMatchObject({ bought: 50_000_000, diligence: 2_400_000, declined: 0 });
    expect(held(s)).toBeGreaterThan(0);
    expect(cash).toBeGreaterThan(0);
    // The parts bought are gone from the market: there is nothing left to look into a second time.
    expect(s.programs.participations.offers.some((x) => x.id === 700 || x.id === 701)).toBe(false);
    expect(s.programs.participations.offers.some((x) => x.id === 702)).toBe(true);
    expect(s.settings.participationOrders).toEqual([]);
    play(s, 3);
    for (let m = at + 1; m <= at + 3; m++) expect(looks(s, m)).toEqual([]);
    expect(desk(s).history.reduce((n, h) => n + (h.purchase?.diligence ?? 0), 0)).toBe(2_400_000);
  });

  it('pays for a look that finds a bad part, buys nothing of it and cannot look again', () => {
    // An invented certainty: a thorough look finds every bad part.
    const sure = createEngine({ ...bankConfig, programs: { ...bankConfig.programs, participations: { ...market, diligence: market.diligence.map((x) => (x.id === 'thorough' ? { ...x, catches: 1 } : x)) } } }, { checkInvariants: true });
    const s = clone(hand);
    put(s, [part({ id: 710, amount: 30_000_000, lemon: true })]);
    buy(s, [{ offer: 710, amount: 30_000_000, diligence: 'thorough' }]);
    const at = month(s), before = held(s);
    sure.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(purchase(s)).toMatchObject({ bought: 0, diligence: 1_800_000, declined: 30_000_000 });
    expect(looks(s, at).map((e) => e.lines.map((l) => [l.account, l.amount]))).toEqual([[[REVIEW, 1_800_000], [CASH, -1_800_000]]]);
    expect(held(s)).toBe(before);
    expect(s.programs.participations.offers.some((x) => x.id === 710)).toBe(false);
    expect(s.programs.participations.bought).toEqual([]);
    expect(engine.submitDecisions(s, { participationOrders: [{ offer: 710, amount: 30_000_000, diligence: 'thorough' }] }).ok).toBe(false);
    sure.advance(s, { target: { months: 2 }, stopOn: [] });
    expect(looks(s, at + 1)).toEqual([]);
    expect(looks(s, at + 2)).toEqual([]);
  });
});

describe('each bound of the rule in the game, at the cent (R8)', () => {
  /** Signs the orders in a copy of a game by hand under `rule`, plays the month and returns what the rule made of them. */
  function month1(rule: object, offers: ParticipationOffer[], orders: (s: GameState) => { offer: number; amount: number; diligence?: string }[]) {
    const s = byHand(rule);
    put(s, offers);
    const signed = orders(s);
    buy(s, signed);
    const at = month(s), before = held(s);
    play(s);
    return { s, at, signed, bought: held(s) - before, p: purchase(s) };
  }

  it('amount: a part of exactly the rule’s share of the legal limit is bought, and one a cent larger is not', () => {
    const rule = { amount: 0.25, grade: 4, diligence: 'none', concentration: 2 };
    const cap = (s: GameState) => Number(BigInt(legalOf(s)) / 4n);
    const on = month1(rule, [part({ id: 800, amount: 900_000_000 })], (s) => [{ offer: 800, amount: cap(s), diligence: 'none' }]);
    expect(on.p).toMatchObject({ legal: legalOf(byHand(rule)), bought: need(on.signed[0]).amount, signed: [{ offer: 800, reason: '' }] });
    expect(on.p.legal).toBe(Math.floor(on.p.capital * c.config.material.lendingLimit.shareOfCapital));
    expect(need(on.signed[0]).amount).toBe(Number(BigInt(on.p.legal) / 4n));
    expect(originated(on.s, on.at)).toBe(need(on.signed[0]).amount);
    const over = month1(rule, [part({ id: 800, amount: 900_000_000 })], (s) => [{ offer: 800, amount: cap(s) + 1, diligence: 'none' }]);
    expect(over.p).toMatchObject({ bought: 0, diligence: 0, signed: [{ offer: 800, reason: 'Amount' }] });
    expect(over.bought).toBe(0);
    expect(originated(over.s, over.at)).toBe(0);
    // The refused part is still on offer: refusing it took nothing from the market.
    expect(over.s.programs.participations.offers.some((x) => x.id === 800)).toBe(true);
  });

  it('grade: a credit of the rule’s weakest tier is bought, and one a tier weaker is not', () => {
    const got = month1({ amount: 1, grade: 2, diligence: 'none', concentration: 2 }, [part({ id: 810, tier: 2, amount: 25_000_000 }), part({ id: 811, tier: 3, amount: 25_000_000 })],
      () => [{ offer: 810, amount: 25_000_000, diligence: 'none' }, { offer: 811, amount: 25_000_000, diligence: 'none' }]);
    expect(got.p.signed.map((x) => [x.offer, x.tier, x.reason])).toEqual([[810, 2, ''], [811, 3, 'Grade']]);
    expect(got.p.bought).toBe(25_000_000);
    const { grid } = got.s.bank.loans;
    const inTier = (tier: number) => Array.from({ length: grid.buckets }, (_, b) => Number(grid.balance[(BOUGHT * T + tier) * grid.buckets + b])).reduce((a, b) => a + b, 0);
    expect(inTier(2)).toBeGreaterThan(0);
    expect(inTier(3)).toBe(0);
  });

  it('diligence: the rule’s least look or a harder one is accepted, and a lighter one is not', () => {
    const got = month1({ amount: 1, grade: 4, diligence: 'standard', concentration: 2 }, [part({ id: 820, amount: 20_000_000 }), part({ id: 821, amount: 20_000_000 }), part({ id: 822, amount: 20_000_000 })],
      () => [{ offer: 820, amount: 20_000_000, diligence: 'none' }, { offer: 821, amount: 20_000_000, diligence: 'standard' }, { offer: 822, amount: 20_000_000, diligence: 'thorough' }]);
    expect(got.p.signed.map((x) => [x.offer, x.diligence, x.reason])).toEqual([[820, LEVEL.none, 'Diligence'], [821, LEVEL.standard, ''], [822, LEVEL.thorough, '']]);
    expect(got.p).toMatchObject({ bought: 40_000_000, diligence: COST.standard + COST.thorough });
    expect(looks(got.s, got.at).flatMap((e) => e.lines.map((l) => l.amount))).toEqual([COST.standard + COST.thorough, -(COST.standard + COST.thorough)]);
  });

  it('concentration: parts bought may come to exactly the rule’s share of capital, and not a cent more', () => {
    // An eighth of capital in all: less than the legal limit on one borrower, so one part can reach it.
    const rule = { amount: 1, grade: 4, diligence: 'none', concentration: 0.125 };
    const limit = (s: GameState) => Number(BigInt(need(s.bank.capital).totalCapital) / 8n);
    const offers = [part({ id: 830, amount: 900_000_000 }), part({ id: 831, amount: 900_000_000, lead: 'nearby:2' })];
    const on = month1(rule, offers, (s) => [{ offer: 830, amount: limit(s), diligence: 'none' }]);
    expect(on.p).toMatchObject({ outstanding: 0, signed: [{ reason: '' }], bought: need(on.signed[0]).amount });
    expect(need(on.signed[0]).amount).toBeLessThan(on.p.legal);
    const over = month1(rule, offers, (s) => [{ offer: 830, amount: limit(s) + 1, diligence: 'none' }]);
    expect(over.p).toMatchObject({ signed: [{ reason: 'Concentration' }], bought: 0 });
    // Two orders that fit one at a time and not together: the first is filled, the second is not.
    const both = month1(rule, offers, (s) => [{ offer: 830, amount: limit(s) - 10_000_000, diligence: 'none' }, { offer: 831, amount: 10_000_001, diligence: 'none' }]);
    expect(both.p.signed.map((x) => x.reason)).toEqual(['', 'Concentration']);
    // Capital fell in the month and the limit with it: the bank now holds more than the rule allows, and not a cent more is bought.
    const full = clone(on.s);
    expect(limit(full) - held(full)).toBeLessThan(0);
    buy(full, [{ offer: 831, amount: 1, diligence: 'none' }]);
    play(full);
    expect(purchase(full)).toMatchObject({ signed: [{ reason: 'Concentration' }], bought: 0 });
    expect(purchase(full).proposed.every((x) => x.amount === 0 && x.reason === 'Concentration')).toBe(true);
    // Half the limit bought. A month on, the room is what the limit leaves over what the books hold of parts bought: that much and not a cent more.
    const half = month1(rule, offers, (s) => [{ offer: 830, amount: Math.floor(limit(s) / 2), diligence: 'none' }]);
    const next = (extra: number) => {
      const s = clone(half.s);
      const room = limit(s) - held(s);
      expect(room).toBeGreaterThan(0);
      expect(partsOutstanding(c, s)).toBe(held(s));
      buy(s, [{ offer: 831, amount: room + extra, diligence: 'none' }]);
      play(s);
      return { p: purchase(s), room };
    };
    const fits = next(0);
    expect(fits.p).toMatchObject({ signed: [{ reason: '' }], bought: fits.room });
    expect(fits.p.outstanding + fits.room).toBe(Number(BigInt(fits.p.capital) / 8n));
    expect(next(1).p).toMatchObject({ signed: [{ reason: 'Concentration' }], bought: 0 });
  });
});

describe('recommendations and authority in every mode (R9)', () => {
  const offers = () => [part({ id: 900, tier: 0, amount: 60_000_000 }), part({ id: 901, tier: 2, amount: 900_000_000 }), part({ id: 902, tier: 3, amount: 900_000_000 }), part({ id: 903, tier: 4, amount: 50_000_000 }), part({ id: 904, tier: 1, amount: 2_000_000_000, lead: 'largest:3', kind: 0 })];
  const expected = { manual: { amount: 1, grade: 4, diligence: 0, concentration: 2 }, policy: { amount: 0.5, grade: 3, diligence: 1, concentration: 0.5 }, delegated: { amount: 0.25, grade: 2, diligence: 1, concentration: 0.25 } } as const;
  /** A desk in `mode` that holds the player's widest rule, with five parts on offer and nothing signed. */
  function inMode(mode: 'manual' | 'policy' | 'delegated') {
    const s = clone(hand);
    sign(s, { modes: { staffing: mode } });
    put(s, offers());
    return s;
  }

  for (const mode of ['manual', 'policy', 'delegated'] as const) {
    it(mode + ': proposes inside the rule in force, and buys nothing the player has not signed for', () => {
      const s = inMode(mode);
      expect(desk(s).policy.mode).toBe(mode);
      expect(desk(s).rule).toEqual(WIDE);
      const v = view(s), rule = expected[mode], legal = legalOf(s), capital = need(s.bank.capital).totalCapital;
      expect(v.rule).toEqual(rule);
      expect(v.own).toEqual(WIDE);
      // Every proposal is inside the four bounds, each alone and all together.
      const cap = Math.floor(legal * rule.amount), limit = Math.floor(capital * rule.concentration);
      const proposed = v.proposed.filter((x) => !x.reason);
      expect(v.proposed).toHaveLength(5);
      expect(proposed.length).toBeGreaterThan(0);
      for (const x of v.proposed) {
        expect(x.amount).toBeLessThanOrEqual(Math.min(cap, x.offered, legal));
        expect(x.diligence).toBeGreaterThanOrEqual(rule.diligence);
        if (x.tier > rule.grade) expect(x).toMatchObject({ amount: 0, reason: 'Grade' });
        else if (!x.reason) expect(x.amount).toBeGreaterThan(0);
      }
      expect(proposed.reduce((n, x) => n + x.amount, 0) + held(s)).toBeLessThanOrEqual(limit);
      expect(v.proposed.filter((x) => x.reason === 'Grade').map((x) => x.offer)).toEqual(mode === 'manual' ? [] : mode === 'policy' ? [903] : [902, 903]);
      // No order was signed: the month buys nothing, looks into nothing and takes nothing off the market.
      const at = month(s), before = engine.hash(clone(s));
      expect(s.settings.participationOrders).toEqual([]);
      const twin = clone(s);
      play(s);
      expect(engine.hash(twin)).toBe(before);
      expect(purchase(s)).toMatchObject({ rule, signed: [], bought: 0, diligence: 0, declined: 0 });
      // What the lock recorded is what the view proposed beforehand, on the same knowledge.
      expect(purchase(s).proposed).toEqual(v.proposed);
      expect(held(s)).toBe(0);
      expect(looks(s, at)).toEqual([]);
      expect(s.programs.participations.bought).toEqual([]);
      expect(s.changes.filter((x) => x.month === at && x.control.startsWith('participation.'))).toEqual([]);
      expect(need(s.decisions).participationOrders).toEqual([]);
      for (const id of [900, 901, 902, 903, 904]) expect(s.programs.participations.offers.some((x) => x.id === id)).toBe(true);
      // The proposal is in the month's change list under the desk's mode, and says it is no order.
      const noted = need(s.changes.find((x) => x.month === at && x.control === 'business.syndications.1.purchases'));
      expect(noted).toMatchObject({ area: 'corporate', mode, kind: 'action' });
      expect(noted.to).toMatch(/Nothing is bought without the player’s order/);
      // Signed for one part on the terms proposed, that part is bought and no other.
      const pick = need(view(s).proposed.find((x) => x.offer === 901));
      buy(s, [{ offer: 901, amount: pick.amount, diligence: need(market.diligence[pick.diligence]).id }]);
      play(s);
      expect(purchase(s)).toMatchObject({ signed: [{ offer: 901, amount: pick.amount, reason: '' }], bought: pick.amount });
      expect(s.programs.participations.bought).toEqual([{ lead: 'nearby:0', count: 1 }]);
      expect(s.changes.filter((x) => x.month === at + 1 && x.control === 'participation.bought')).toHaveLength(1);
      // The signature was for that month only: the next month buys nothing more.
      expect(s.settings.participationOrders).toEqual([]);
      const mark = held(s);
      play(s);
      expect(purchase(s)).toMatchObject({ signed: [], bought: 0 });
      expect(held(s)).toBeLessThanOrEqual(mark);
    });

    it(mode + ': a signed order outside the rule in force is refused whole, and no automation signs one', () => {
      const s = inMode(mode);
      const rule = expected[mode], legal = legalOf(s);
      // Signed for the weakest credit on offer at the lightest look: inside the player's own rule, outside the house's.
      buy(s, [{ offer: 903, amount: 50_000_000, diligence: 'none' }, { offer: 904, amount: Math.floor(legal * rule.amount) + (mode === 'manual' ? 0 : 1), diligence: 'thorough' }]);
      const at = month(s);
      play(s);
      expect(purchase(s).signed.map((x) => x.reason)).toEqual(mode === 'manual' ? ['', ''] : ['Grade', 'Amount']);
      if (mode !== 'manual') {
        expect(purchase(s)).toMatchObject({ bought: 0, diligence: 0 });
        expect(held(s)).toBe(0);
        expect(looks(s, at)).toEqual([]);
        // Cause and effect are in the business log and the change list.
        const refused = s.businesses.events.filter((e) => e.month === at && /refused by the purchase rule/.test(e.message));
        expect(refused.map((e) => /: (\w+)\./.exec(e.message)?.[1])).toEqual(['Grade', 'Amount']);
        expect(engine.businesses(s).digest.some((x) => x.month === at && x.control === 'business.syndications.1.purchases' && /Signed 2, refused 2/.test(x.to as string))).toBe(true);
      } else {
        expect(purchase(s).bought).toBe(50_000_000 + legal);
        expect(s.businesses.events.some((e) => e.month === at && /Bought \d+ cents of parts the player signed for/.test(e.message))).toBe(true);
      }
      // Nothing but the player's own order of the month reaches the month's decisions, whatever the mode of any area.
      const settings = { ...s.settings, participationOrders: [{ offer: 902, amount: 1, diligence: 0 }] };
      for (const all of ['manual', 'policy', 'delegated'] as const) {
        const modes = Object.fromEntries(DECISION_AREAS.map((k) => [k, all])) as typeof s.settings.modes;
        const decided = assembleDecisions(c, { ...settings, modes }, s.rates, month(s), null, s.automation);
        expect(decided.participationOrders).toEqual([{ offer: 902, amount: 1, diligence: 0 }]);
        expect(assembleDecisions(c, { ...s.settings, modes }, s.rates, month(s), null, s.automation).participationOrders).toEqual([]);
      }
    });
  }

  it('grants no authority through a style, a set-all, a rule, a forecast, a preview or last month’s decisions', () => {
    const s = inMode('delegated');
    const before = () => ({ held: held(s), bought: s.programs.participations.bought.length });
    const start = before();
    // Each of these is played for a month with proposals standing and nothing signed.
    const tries: (() => void)[] = [
      () => sign(s, { style: 'chair' }),
      () => sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) }),
      () => order(s, { rule: WIDE }),
      () => order(s, { policy: { mode: 'delegated', lead: true, hold: 0.5, fee: 0.005 } }),
      // An order written into last month's decisions and never signed: the month's decisions are made afresh from the player's settings.
      () => { (need(s.decisions) as { participationOrders: unknown }).participationOrders = [{ offer: 901, amount: 1_000_000, diligence: 0 }]; },
    ];
    for (const attempt of tries) {
      put(s, offers());
      attempt();
      expect(view(s).proposed.some((x) => !x.reason)).toBe(true);
      const at = month(s);
      play(s);
      expect(purchase(s)).toMatchObject({ signed: [], bought: 0, diligence: 0 });
      expect(before()).toEqual(start);
      expect(looks(s, at)).toEqual([]);
    }
    // A forecast and a preview buy nothing and change nothing.
    put(s, offers());
    const hash = engine.hash(s);
    const ahead = engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 3 });
    for (const m of ahead.businesses) expect(m.find((x) => x.id === 1)?.syndications?.purchase).toMatchObject({ signed: [], bought: 0, diligence: 0 });
    const preview = engine.previewSyndications(s, { month: month(s), id: 1, rule: { amount: 1, grade: 4, diligence: 'none', concentration: 5 } }, { months: 2 });
    expect(preview.result.ok).toBe(true);
    for (const m of need(preview.forecast).businesses) expect(m.find((x) => x.id === 1)?.syndications?.purchase).toMatchObject({ signed: [], bought: 0 });
    expect(engine.hash(s)).toBe(hash);
    expect(desk(s).pending).toBeUndefined();
    // With the player's signature the same forecast shows the purchase, and still changes nothing in the game.
    sign(s, { modes: { staffing: 'manual' } });
    buy(s, [{ offer: 900, amount: 60_000_000, diligence: 'none' }]);
    const signed = engine.hash(s);
    const withOrder = engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 });
    expect(need(withOrder.businesses[0]).find((x) => x.id === 1)?.syndications?.purchase).toMatchObject({ signed: [{ offer: 900, reason: '' }], bought: 60_000_000 });
    expect(need(withOrder.businesses[1]).find((x) => x.id === 1)?.syndications?.purchase).toMatchObject({ signed: [], bought: 0 });
    expect(engine.hash(s)).toBe(signed);
    expect(held(s)).toBe(0);
  });

  it('closes buying while the bank is short of capital under a department head, and whenever the desk has no authority', () => {
    // An invented weakness: the bank as last reported is not well capitalized. The lock reads that report.
    const short = (mode: 'manual' | 'delegated') => {
      const g = inMode(mode);
      buy(g, [{ offer: 900, amount: 1_000_000, diligence: 'thorough' }]);
      (need(g.bank.capital) as { wellCapitalized: boolean }).wellCapitalized = false;
      return g;
    };
    const weak = short('delegated');
    expect(view(weak).proposed.every((x) => x.amount === 0 && x.reason === 'Capital')).toBe(true);
    const then = month(weak);
    play(weak);
    expect(purchase(weak)).toMatchObject({ open: 'Capital', signed: [{ offer: 900, reason: 'Capital' }], bought: 0, diligence: 0 });
    expect(looks(weak, then)).toEqual([]);
    // By hand the same bank's rule is its player's own: the order stands.
    const own = short('manual');
    expect(view(own).proposed.some((x) => !x.reason)).toBe(true);
    play(own);
    expect(purchase(own)).toMatchObject({ open: '', signed: [{ offer: 900, reason: '' }], bought: 1_000_000, diligence: COST.thorough });
    // A desk told to run off stops buying with its other intake.
    const leaving = inMode('manual');
    sign(leaving, { business: { month: month(leaving), id: 1, action: 'runoff' } });
    buy(leaving, [{ offer: 900, amount: 1_000_000, diligence: 'none' }]);
    const at = month(leaving);
    play(leaving);
    expect(need(leaving.businesses.cases[0]).status).toBe('runoff');
    expect(purchase(leaving)).toMatchObject({ open: 'runoff', signed: [{ offer: 900, reason: 'runoff' }], bought: 0, diligence: 0 });
    expect(purchase(leaving).proposed.every((x) => x.amount === 0 && x.reason === 'runoff')).toBe(true);
    expect(looks(leaving, at)).toEqual([]);
  });

  it('saves a month’s buying with its rule and refuses a close whose buying does not follow from it', () => {
    const s = byHand({ amount: 1, grade: 2, diligence: 'none', concentration: 2 });
    put(s, [part({ id: 950, amount: 30_000_000 }), part({ id: 951, tier: 3, amount: 30_000_000 })]);
    buy(s, [{ offer: 950, amount: 30_000_000, diligence: 'standard' }, { offer: 951, amount: 30_000_000, diligence: 'none' }]);
    // Saved between the signature and the month, and played: the same as never saved.
    const interrupted = clone(s);
    play(s);
    play(interrupted);
    expect(engine.hash(interrupted)).toBe(engine.hash(s));
    expect(purchase(s)).toMatchObject({ bought: 30_000_000, diligence: COST.standard, signed: [{ reason: '' }, { reason: 'Grade' }] });
    const bytes = engine.save(s);
    const broken = (change: (g: GameState) => void) => () => {
      const g = engine.load(bytes);
      change(g);
      engine.load(engine.save(g));
    };
    type Loose = { bought: number; diligence: number; signed: { reason: string; amount: number }[]; proposed: { amount: number }[]; rule: { grade: number; amount: number }; outstanding: number };
    const p = (g: GameState) => purchase(g) as unknown as Loose;
    expect(broken(() => undefined)).not.toThrow();
    expect(broken((g) => { need(p(g).signed[1]).reason = ''; })).toThrow();
    expect(broken((g) => { need(p(g).signed[0]).reason = 'Grade'; })).toThrow();
    expect(broken((g) => { p(g).diligence = 0; })).toThrow();
    expect(broken((g) => { p(g).diligence += 1; })).toThrow();
    expect(broken((g) => { p(g).bought = 30_000_001; })).toThrow();
    expect(broken((g) => { p(g).rule.grade = 3; })).toThrow();
    expect(broken((g) => { p(g).rule.amount = 2; })).toThrow();
    expect(broken((g) => { need(p(g).proposed[0]).amount += 1; })).toThrow();
    expect(broken((g) => { desk(g).rule = { amount: 1, grade: T, diligence: 'none', concentration: 2 }; })).toThrow();
    expect(broken((g) => { desk(g).rule = { amount: 1, grade: 2, diligence: 'psychic', concentration: 2 }; })).toThrow();
  });
});
