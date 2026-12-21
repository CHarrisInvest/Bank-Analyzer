/**
 * Catalog 20, the purchase side (Phase 9 stage 26; 07 §15, 4.10.1, 9.P1d): parts of other
 * banks' loans, and the desk's purchase rule. The rule advises: it proposes terms inside its
 * four limits and says where an order the player signed lies outside them; it buys nothing, and
 * it neither refuses nor changes the player's own order in any mode. The marketplace's
 * counterparties are made up here. Expected figures are worked out from counted populations and
 * whole-number arithmetic, not from the engine's own formulas.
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
    // The rule reads a look's place in the list as how hard it looks (a harder look is a later one). A list that is not in that order stops the catalog too.
    const looks = market.diligence, withLooks = (diligence: typeof looks) => () => registerSyndications({ ...bankConfig, programs: { ...bankConfig.programs, participations: { ...market, diligence } } }, c.chart);
    expect(looks.map((x) => x.catches)).toEqual([0, 0.5, 0.85]);
    expect(withLooks(looks)).not.toThrow();
    expect(withLooks([need(looks[0]), need(looks[2]), need(looks[1])])).toThrow(/from the lightest to the hardest/);
    expect(withLooks([need(looks[1]), need(looks[0]), need(looks[2])])).toThrow(/from the lightest to the hardest/);
    // Two looks that find the same share are in order either way.
    expect(withLooks([need(looks[0]), need(looks[1]), { ...need(looks[2]), catches: 0.5 }])).not.toThrow();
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

  it('says at the edge of each bound whether a signed order is inside the rule: on it inside, a step past it outside', () => {
    const offers = [offer(1, 2, 500_000_000), offer(2, 3, 500_000_000), offer(3, 2, 97_500_000)];
    const outside = (o: { offer: number; amount: number; diligence: number }, f: BuyFacts = facts, rule = house) => judgeOrders(rule, f, [o], offers)[0]?.outside;
    // Amount: $975,000.00 and one cent more.
    expect(outside({ offer: 1, amount: 97_500_000, diligence: 1 })).toBe('');
    expect(outside({ offer: 1, amount: 97_500_001, diligence: 1 })).toBe('Amount');
    // Grade: the third tier (2) and the fourth (3).
    expect(outside({ offer: 2, amount: 1, diligence: 2 })).toBe('Grade');
    expect(outside({ offer: 2, amount: 1, diligence: 2 }, facts, { ...house, grade: 3 })).toBe('');
    // Diligence: the standard look, a lighter one and a harder one.
    expect(outside({ offer: 1, amount: 1, diligence: 0 })).toBe('Diligence');
    expect(outside({ offer: 1, amount: 1, diligence: 1 })).toBe('');
    expect(outside({ offer: 1, amount: 1, diligence: 2 })).toBe('');
    // Concentration: $6,500,000.00 in all; with $5,525,000.00 held there is room for exactly $975,000.00.
    expect(outside({ offer: 1, amount: 97_500_000, diligence: 1 }, { ...facts, outstanding: 552_500_000 })).toBe('');
    expect(outside({ offer: 1, amount: 97_500_000, diligence: 1 }, { ...facts, outstanding: 552_500_001 })).toBe('Concentration');
    // Orders are read in the order signed, and each uses up the room of the next.
    const two = judgeOrders(house, { ...facts, outstanding: 500_000_000 }, [{ offer: 1, amount: 97_500_000, diligence: 1 }, { offer: 3, amount: 52_500_001, diligence: 1 }, { offer: 3, amount: 52_500_000, diligence: 1 }], offers);
    expect(two.map((x) => x.outside)).toEqual(['', 'Concentration', 'Offer']);
    expect(judgeOrders(house, { ...facts, outstanding: 500_000_000 }, [{ offer: 1, amount: 97_500_000, diligence: 1 }, { offer: 3, amount: 52_500_000, diligence: 1 }], offers).map((x) => x.outside)).toEqual(['', '']);
    // An order outside the rule is bought all the same, so it too uses the room: after a weaker credit of $975,000.00, $525,000.00 is left and a cent more is outside.
    const after = (amount: number) => judgeOrders(house, { ...facts, outstanding: 500_000_000 }, [{ offer: 2, amount: 97_500_000, diligence: 1 }, { offer: 3, amount, diligence: 1 }], offers).map((x) => x.outside);
    expect(after(52_500_000)).toEqual(['Grade', '']);
    expect(after(52_500_001)).toEqual(['Grade', 'Concentration']);
    // The rule changes no order: what was signed is told back as signed, with the seller's grade and what is on offer.
    expect(judgeOrders(house, facts, [{ offer: 2, amount: 400_000_000, diligence: 0 }], offers)).toEqual([{ offer: 2, tier: 3, offered: 500_000_000, amount: 400_000_000, diligence: 0, outside: 'Grade' }]);
    // No such part, or nothing at all: the marketplace passes the order over. More than is on offer is filled up to the offer, and read as that.
    expect(outside({ offer: 9, amount: 1, diligence: 1 })).toBe('Offer');
    expect(outside({ offer: 3, amount: 0, diligence: 1 })).toBe('Offer');
    expect(outside({ offer: 3, amount: 97_500_001, diligence: 1 })).toBe('');
    expect(outside({ offer: 1, amount: 900_000_000, diligence: 1 })).toBe('Amount');
    // In a month the rule proposes nothing, every signed order is outside it, and says why.
    expect(outside({ offer: 1, amount: 1, diligence: 1 }, { ...facts, open: 'Capital' })).toBe('Capital');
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

  it('pays for each look once, in the month it is made, for every part signed for and for no other', () => {
    const s = byHand({ amount: 1, grade: 2, diligence: 'none', concentration: 2 });
    put(s, [part({ id: 700, amount: 30_000_000 }), part({ id: 701, amount: 20_000_000 }), part({ id: 702, tier: 3, amount: 20_000_000 }), part({ id: 703, amount: 20_000_000 })]);
    buy(s, [{ offer: 700, amount: 30_000_000, diligence: 'thorough' }, { offer: 701, amount: 20_000_000, diligence: 'standard' }, { offer: 702, amount: 20_000_000, diligence: 'thorough' }]);
    const at = month(s), cash = Number(s.bank.ledger.balances[CASH]);
    play(s);
    // $18,000.00, $6,000.00 and $18,000.00: one entry, to loan review expense, out of cash. The third part is weaker than the rule's grade:
    // the rule says so and the look is made and paid for all the same, because the player signed for it.
    expect(purchase(s).signed.map((x) => x.outside)).toEqual(['', '', 'Grade']);
    expect(looks(s, at).map((e) => e.lines.map((l) => [l.account, l.amount]))).toEqual([[[REVIEW, 4_200_000], [CASH, -4_200_000]]]);
    expect(purchase(s)).toMatchObject({ bought: 70_000_000, diligence: 4_200_000, declined: 0 });
    expect(held(s)).toBeGreaterThan(0);
    expect(cash).toBeGreaterThan(0);
    // The parts bought are gone from the market: there is nothing left to look into a second time. The part nobody signed for was not looked into.
    expect(s.programs.participations.offers.filter((x) => x.id >= 700 && x.id <= 703).map((x) => x.id)).toEqual([703]);
    expect(s.settings.participationOrders).toEqual([]);
    play(s, 3);
    for (let m = at + 1; m <= at + 3; m++) expect(looks(s, m)).toEqual([]);
    expect(desk(s).history.reduce((n, h) => n + (h.purchase?.diligence ?? 0), 0)).toBe(4_200_000);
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
  /** Signs the orders in a copy of a game by hand under `rule`, plays the month and returns what the rule proposed, what it said of the orders, and what was bought. */
  function month1(rule: object, offers: ParticipationOffer[], orders: (s: GameState) => { offer: number; amount: number; diligence?: string }[]) {
    const s = byHand(rule);
    put(s, offers);
    const proposed = view(s).proposed;
    const signed = orders(s);
    buy(s, signed);
    const judged = view(s).judged;
    const at = month(s), before = held(s);
    play(s);
    // What the lock recorded is what the view said beforehand, of the proposals and of the orders.
    expect(purchase(s).proposed).toEqual(proposed);
    expect(purchase(s).signed).toEqual(judged);
    return { s, at, signed, proposed, bought: held(s) - before, p: purchase(s) };
  }
  const outsideLog = (s: GameState, at: number) => s.businesses.events.filter((e) => e.month === at && /lies outside the purchase rule in force/.test(e.message)).map((e) => /in force: ([\w ]+)\./.exec(e.message)?.[1]);

  it('amount: the rule proposes exactly its share of the legal limit of one part, and says a cent more is outside it', () => {
    const rule = { amount: 0.25, grade: 4, diligence: 'none', concentration: 2 };
    const cap = (s: GameState) => Number(BigInt(legalOf(s)) / 4n);
    const on = month1(rule, [part({ id: 800, amount: 900_000_000 })], (s) => [{ offer: 800, amount: cap(s), diligence: 'none' }]);
    expect(on.p.legal).toBe(Math.floor(on.p.capital * c.config.material.lendingLimit.shareOfCapital));
    // The recommendation, at its edge: a quarter of the legal limit to the cent, of $9,000,000.00 on offer.
    expect(on.proposed).toMatchObject([{ offer: 800, offered: 900_000_000, cap: Number(BigInt(on.p.legal) / 4n), amount: Number(BigInt(on.p.legal) / 4n), reason: '' }]);
    expect(need(on.signed[0]).amount).toBe(Number(BigInt(on.p.legal) / 4n));
    expect(on.p).toMatchObject({ bought: need(on.signed[0]).amount, signed: [{ offer: 800, outside: '' }] });
    expect(originated(on.s, on.at)).toBe(need(on.signed[0]).amount);
    expect(outsideLog(on.s, on.at)).toEqual([]);
    // A cent more: the rule says so, and the player's order is carried out as signed.
    const over = month1(rule, [part({ id: 800, amount: 900_000_000 })], (s) => [{ offer: 800, amount: cap(s) + 1, diligence: 'none' }]);
    expect(over.p).toMatchObject({ bought: need(on.signed[0]).amount + 1, diligence: 0, signed: [{ offer: 800, amount: need(on.signed[0]).amount + 1, outside: 'Amount' }] });
    expect(originated(over.s, over.at)).toBe(need(on.signed[0]).amount + 1);
    expect(outsideLog(over.s, over.at)).toEqual(['Amount']);
    expect(over.s.programs.participations.offers.some((x) => x.id === 800)).toBe(false);
  });

  it('grade: the rule proposes a credit of its weakest tier and none a tier weaker, and says the weaker one signed for is outside it', () => {
    const got = month1({ amount: 1, grade: 2, diligence: 'none', concentration: 2 }, [part({ id: 810, tier: 2, amount: 25_000_000 }), part({ id: 811, tier: 3, amount: 25_000_000 })],
      () => [{ offer: 810, amount: 25_000_000, diligence: 'none' }, { offer: 811, amount: 25_000_000, diligence: 'none' }]);
    expect(got.proposed.map((x) => [x.offer, x.tier, x.amount, x.reason])).toEqual([[810, 2, 25_000_000, ''], [811, 3, 0, 'Grade']]);
    expect(got.p.signed.map((x) => [x.offer, x.tier, x.outside])).toEqual([[810, 2, ''], [811, 3, 'Grade']]);
    // Both were signed for, and both are bought.
    expect(got.p.bought).toBe(50_000_000);
    const { grid } = got.s.bank.loans;
    const inTier = (tier: number) => Array.from({ length: grid.buckets }, (_, b) => Number(grid.balance[(BOUGHT * T + tier) * grid.buckets + b])).reduce((a, b) => a + b, 0);
    expect(inTier(2)).toBeGreaterThan(0);
    expect(inTier(3)).toBeGreaterThan(0);
    expect(outsideLog(got.s, got.at)).toEqual(['Grade']);
  });

  it('diligence: the rule proposes its least look, and says a lighter one signed for is outside it', () => {
    const got = month1({ amount: 1, grade: 4, diligence: 'standard', concentration: 2 }, [part({ id: 820, amount: 20_000_000 }), part({ id: 821, amount: 20_000_000 }), part({ id: 822, amount: 20_000_000 })],
      () => [{ offer: 820, amount: 20_000_000, diligence: 'none' }, { offer: 821, amount: 20_000_000, diligence: 'standard' }, { offer: 822, amount: 20_000_000, diligence: 'thorough' }]);
    expect(got.proposed.map((x) => [x.offer, x.diligence, x.reason])).toEqual([[820, LEVEL.standard, ''], [821, LEVEL.standard, ''], [822, LEVEL.standard, '']]);
    expect(got.p.signed.map((x) => [x.offer, x.diligence, x.outside])).toEqual([[820, LEVEL.none, 'Diligence'], [821, LEVEL.standard, ''], [822, LEVEL.thorough, '']]);
    // All three are bought, each after the look its order named: none, $6,000.00 and $18,000.00.
    expect(got.p).toMatchObject({ bought: 60_000_000, diligence: COST.standard + COST.thorough });
    expect(looks(got.s, got.at).flatMap((e) => e.lines.map((l) => l.amount))).toEqual([COST.standard + COST.thorough, -(COST.standard + COST.thorough)]);
    expect(outsideLog(got.s, got.at)).toEqual(['Diligence']);
  });

  it('concentration: the rule proposes parts up to exactly its share of capital and not a cent more, and says what is signed past it is outside', () => {
    // An eighth of capital in all: less than the legal limit on one borrower, so one part can reach it.
    const rule = { amount: 1, grade: 4, diligence: 'none', concentration: 0.125 };
    const limit = (s: GameState) => Number(BigInt(need(s.bank.capital).totalCapital) / 8n);
    const offers = [part({ id: 830, amount: 900_000_000 }), part({ id: 831, amount: 900_000_000, lead: 'nearby:2' })];
    const on = month1(rule, offers, (s) => [{ offer: 830, amount: limit(s), diligence: 'none' }]);
    // The recommendation, at its edge: the first part up to the whole limit, and nothing of the second.
    expect(on.proposed.map((x) => [x.offer, x.amount, x.reason])).toEqual([[830, Number(BigInt(on.p.capital) / 8n), ''], [831, 0, 'Concentration']]);
    expect(on.p).toMatchObject({ outstanding: 0, signed: [{ outside: '' }], bought: need(on.signed[0]).amount });
    expect(need(on.signed[0]).amount).toBeLessThan(on.p.legal);
    const over = month1(rule, offers, (s) => [{ offer: 830, amount: limit(s) + 1, diligence: 'none' }]);
    expect(over.p).toMatchObject({ signed: [{ outside: 'Concentration' }], bought: need(on.signed[0]).amount + 1 });
    // Two orders that fit one at a time and not together: the second is outside the rule, and both are bought.
    const both = month1(rule, offers, (s) => [{ offer: 830, amount: limit(s) - 10_000_000, diligence: 'none' }, { offer: 831, amount: 10_000_001, diligence: 'none' }]);
    expect(both.p.signed.map((x) => x.outside)).toEqual(['', 'Concentration']);
    expect(both.p.bought).toBe(need(on.signed[0]).amount + 1);
    expect(outsideLog(both.s, both.at)).toEqual(['Concentration']);
    // Capital fell in the month and the limit with it: the bank now holds more than the rule allows. The rule proposes nothing more, and says a cent more is outside it.
    const full = clone(on.s);
    expect(limit(full) - held(full)).toBeLessThan(0);
    expect(view(full).proposed.every((x) => x.amount === 0 && x.reason === 'Concentration')).toBe(true);
    buy(full, [{ offer: 831, amount: 1, diligence: 'none' }]);
    play(full);
    expect(purchase(full)).toMatchObject({ signed: [{ outside: 'Concentration' }], bought: 1 });
    expect(purchase(full).proposed.every((x) => x.amount === 0 && x.reason === 'Concentration')).toBe(true);
    // Half the limit bought. A month on, the rule's room is what the limit leaves over what the books hold of parts bought: it proposes that much and not a cent more.
    const half = month1(rule, offers, (s) => [{ offer: 830, amount: Math.floor(limit(s) / 2), diligence: 'none' }]);
    const next = (extra: number) => {
      const s = clone(half.s);
      const room = limit(s) - held(s);
      expect(room).toBeGreaterThan(0);
      expect(partsOutstanding(c, s)).toBe(held(s));
      expect(need(view(s).proposed.find((x) => x.offer === 831))).toMatchObject({ room, amount: room, reason: '' });
      buy(s, [{ offer: 831, amount: room + extra, diligence: 'none' }]);
      play(s);
      return { p: purchase(s), room };
    };
    const fits = next(0);
    expect(fits.p).toMatchObject({ signed: [{ outside: '' }], bought: fits.room });
    expect(fits.p.outstanding + fits.room).toBe(Number(BigInt(fits.p.capital) / 8n));
    const past = next(1);
    expect(past.p).toMatchObject({ signed: [{ outside: 'Concentration' }], bought: past.room + 1 });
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
      expect(noted.to).toMatch(/The rule advises: nothing is bought without the player’s order/);
      // Signed for one part on the terms proposed, that part is bought and no other.
      const pick = need(view(s).proposed.find((x) => x.offer === 901));
      buy(s, [{ offer: 901, amount: pick.amount, diligence: need(market.diligence[pick.diligence]).id }]);
      play(s);
      expect(purchase(s)).toMatchObject({ signed: [{ offer: 901, amount: pick.amount, outside: '' }], bought: pick.amount });
      expect(s.programs.participations.bought).toEqual([{ lead: 'nearby:0', count: 1 }]);
      expect(s.changes.filter((x) => x.month === at + 1 && x.control === 'participation.bought')).toHaveLength(1);
      // The signature was for that month only: the next month buys nothing more.
      expect(s.settings.participationOrders).toEqual([]);
      const mark = held(s);
      play(s);
      expect(purchase(s)).toMatchObject({ signed: [], bought: 0 });
      expect(held(s)).toBeLessThanOrEqual(mark);
    });

    it(mode + ': a signed order outside the rule in force is carried out as signed and said to be outside it, and no automation signs one', () => {
      const s = inMode(mode);
      const rule = expected[mode], legal = legalOf(s);
      // Signed for the weakest credit on offer at the lightest look, and for a cent more of one part than the rule in force allows: inside the player's own rule, outside the house's.
      const second = Math.floor(legal * rule.amount) + (mode === 'manual' ? 0 : 1);
      buy(s, [{ offer: 903, amount: 50_000_000, diligence: 'none' }, { offer: 904, amount: second, diligence: 'thorough' }]);
      // Before the month the view says where each order stands beside the rule: information, not a gate.
      expect(view(s).judged.map((x) => x.outside)).toEqual(mode === 'manual' ? ['', ''] : ['Grade', 'Amount']);
      expect(view(s).authority).toMatch(/It refuses nothing: an order the player signs outside the rule is carried out as signed/);
      const at = month(s);
      play(s);
      expect(purchase(s).signed.map((x) => [x.offer, x.amount, x.diligence, x.outside])).toEqual([[903, 50_000_000, LEVEL.none, mode === 'manual' ? '' : 'Grade'], [904, second, LEVEL.thorough, mode === 'manual' ? '' : 'Amount']]);
      // In every mode the player's signature is carried out whole: both parts bought for what was signed, after the one look paid for.
      expect(purchase(s)).toMatchObject({ bought: 50_000_000 + second, diligence: COST.thorough, declined: 0 });
      expect(originated(s, at)).toBe(50_000_000 + second);
      expect(looks(s, at).map((e) => e.lines.map((l) => [l.account, l.amount]))).toEqual([[[REVIEW, COST.thorough], [CASH, -COST.thorough]]]);
      expect(s.programs.participations.offers.some((x) => x.id === 903 || x.id === 904)).toBe(false);
      expect(s.businesses.events.some((e) => e.month === at && /Bought \d+ cents of parts the player signed for/.test(e.message))).toBe(true);
      // Cause and effect are in the business log and the change list: which limit, and that the order stood.
      const told = s.businesses.events.filter((e) => e.month === at && /lies outside the purchase rule in force/.test(e.message));
      expect(told.map((e) => /in force: (\w+)\./.exec(e.message)?.[1])).toEqual(mode === 'manual' ? [] : ['Grade', 'Amount']);
      for (const e of told) expect(e.message).toMatch(/It is the player’s own and is carried out as signed/);
      expect(engine.businesses(s).digest.some((x) => x.month === at && x.control === 'business.syndications.1.purchases' && new RegExp('The player signed 2, of which ' + (mode === 'manual' ? 0 : 2) + ' outside the rule').test(x.to as string))).toBe(true);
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
    expect(need(withOrder.businesses[0]).find((x) => x.id === 1)?.syndications?.purchase).toMatchObject({ signed: [{ offer: 900, outside: '' }], bought: 60_000_000 });
    expect(need(withOrder.businesses[1]).find((x) => x.id === 1)?.syndications?.purchase).toMatchObject({ signed: [], bought: 0 });
    expect(engine.hash(s)).toBe(signed);
    expect(held(s)).toBe(0);
  });

  it('proposes nothing while the bank is short of capital under a department head or the desk has no authority, and still carries out what the player signs', () => {
    // An invented weakness: the bank as last reported is not well capitalized. The lock reads that report.
    const short = (mode: 'manual' | 'delegated') => {
      const g = inMode(mode);
      buy(g, [{ offer: 900, amount: 1_000_000, diligence: 'thorough' }]);
      (need(g.bank.capital) as { wellCapitalized: boolean }).wellCapitalized = false;
      return g;
    };
    const weak = short('delegated');
    expect(view(weak).proposed.every((x) => x.amount === 0 && x.reason === 'Capital')).toBe(true);
    expect(view(weak).judged).toMatchObject([{ offer: 900, outside: 'Capital' }]);
    const then = month(weak);
    play(weak);
    // The department head recommends nothing. The order is the player's own (4.10.1): it is looked into and bought as signed.
    expect(purchase(weak)).toMatchObject({ open: 'Capital', signed: [{ offer: 900, outside: 'Capital' }], bought: 1_000_000, diligence: COST.thorough });
    expect(purchase(weak).proposed.every((x) => x.amount === 0 && x.reason === 'Capital')).toBe(true);
    expect(looks(weak, then)).toHaveLength(1);
    expect(need(weak.changes.find((x) => x.month === then && x.control === 'business.syndications.1.purchases')).to).toMatch(/^The rule proposes nothing: Capital\./);
    // By hand the same bank's rule is its player's own figures: it goes on proposing.
    const own = short('manual');
    expect(view(own).proposed.some((x) => !x.reason)).toBe(true);
    play(own);
    expect(purchase(own)).toMatchObject({ open: '', signed: [{ offer: 900, outside: '' }], bought: 1_000_000, diligence: COST.thorough });
    // A desk told to run off proposes nothing, in every mode; a desk suspended likewise. Neither stands between the player and the marketplace.
    for (const mode of ['manual', 'policy', 'delegated'] as const) {
      const leaving = inMode(mode);
      sign(leaving, { business: { month: month(leaving), id: 1, action: 'runoff' } });
      buy(leaving, [{ offer: 903, amount: 1_000_000, diligence: 'none' }]);
      const at = month(leaving);
      play(leaving);
      expect(need(leaving.businesses.cases[0]).status).toBe('runoff');
      expect(purchase(leaving)).toMatchObject({ open: 'runoff', signed: [{ offer: 903, outside: 'runoff' }], bought: 1_000_000, diligence: 0 });
      expect(purchase(leaving).proposed.every((x) => x.amount === 0 && x.reason === 'runoff')).toBe(true);
      expect(originated(leaving, at)).toBe(1_000_000);
      const stopped = inMode(mode);
      need(stopped.businesses.cases[0]).status = 'suspended';
      buy(stopped, [{ offer: 903, amount: 1_000_000, diligence: 'standard' }]);
      expect(view(stopped).proposed.every((x) => x.amount === 0 && x.reason === 'suspended')).toBe(true);
      play(stopped);
      expect(purchase(stopped)).toMatchObject({ open: 'suspended', signed: [{ offer: 903, outside: 'suspended' }], bought: 1_000_000, diligence: COST.standard });
    }
  });

  it('treats a signed order exactly as a bank with no desk does, whatever the desk’s mode or standing', () => {
    // The same orders for the same two parts: the weakest credit there is at no look at all, which no rule of the house's would propose, and a sound one at a standard look.
    const parts = () => [part({ id: 960, tier: 4, amount: 50_000_000 }), part({ id: 961, tier: 1, amount: 30_000_000, lead: 'nearby:2' })];
    const orders = [{ offer: 960, amount: 50_000_000, diligence: 'none' }, { offer: 961, amount: 30_000_000, diligence: 'standard' }];
    const outcome = (s: GameState, run: typeof engine = engine) => {
      put(s, parts());
      sign(s, { participationOrders: orders });
      const at = month(s);
      run.advance(s, { target: { months: 1 }, stopOn: [] });
      return { looks: looks(s, at).map((e) => e.lines.map((l) => [l.account, l.amount])), bought: originated(s, at), left: s.programs.participations.offers.filter((x) => x.id === 960 || x.id === 961).map((x) => x.id),
        dealt: s.programs.participations.bought, notes: s.changes.filter((x) => x.month === at && x.control.startsWith('participation.')).map((x) => [x.control, x.to, x.mode]),
        month: s.programs.participations.month };
    };
    // A bank that never opened a desk: the Phase 4 marketplace alone, which checks the offer, the bank's limit on one borrower and its cash, and nothing else.
    const none = engine.newGame(setup);
    sign(none, { modes: { securities: 'manual', funding: 'manual' }, spareCash: 'reserves', securitiesPolicy: { targetCashShareOfAssets: 0.25 } });
    play(none, month(hand));
    expect(none.entityBooks?.syndications).toBeUndefined();
    const plain = outcome(none);
    expect(plain).toMatchObject({ bought: 80_000_000, left: [], looks: [[[REVIEW, COST.standard], [CASH, -COST.standard]]], dealt: [{ lead: 'nearby:0', count: 1 }, { lead: 'nearby:2', count: 1 }] });
    expect(plain.notes).toEqual([['participation.bought', 'Invented Borrower 960', 'manual'], ['participation.bought', 'Invented Borrower 961', 'manual']]);
    // The same with a desk, in each mode and with the desk suspended or running off: not one figure differs.
    for (const mode of ['manual', 'policy', 'delegated'] as const) for (const standing of ['effective', 'suspended', 'runoff'] as const) {
      const s = inMode(mode);
      if (standing === 'suspended') need(s.businesses.cases[0]).status = 'suspended';
      if (standing === 'runoff') sign(s, { business: { month: month(s), id: 1, action: 'runoff' } });
      expect(outcome(s)).toEqual(plain);
      expect(purchase(s)).toMatchObject({ bought: 80_000_000, diligence: COST.standard, signed: [{ offer: 960, amount: 50_000_000 }, { offer: 961, amount: 30_000_000, offered: 30_000_000 }] });
      // More than is on offer cannot be signed for at all, with a desk or without: the marketplace's own check at the signature.
      expect(engine.submitDecisions(inMode(mode), { participationOrders: [{ offer: 901, amount: 900_000_001, diligence: 'none' }] }).ok).toBe(false);
    }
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
    expect(purchase(s)).toMatchObject({ bought: 60_000_000, diligence: COST.standard, signed: [{ outside: '' }, { outside: 'Grade' }] });
    const bytes = engine.save(s);
    const broken = (change: (g: GameState) => void) => () => {
      const g = engine.load(bytes);
      change(g);
      engine.load(engine.save(g));
    };
    type Loose = { bought: number; diligence: number; signed: { outside: string; amount: number }[]; proposed: { amount: number }[]; rule: { grade: number; amount: number }; outstanding: number };
    const p = (g: GameState) => purchase(g) as unknown as Loose;
    expect(broken(() => undefined)).not.toThrow();
    expect(broken((g) => { need(p(g).signed[1]).outside = ''; })).toThrow();
    expect(broken((g) => { need(p(g).signed[0]).outside = 'Grade'; })).toThrow();
    // An order the rule is said to have taken away, or one it is said to have added: the rule does neither.
    expect(broken((g) => { p(g).signed.pop(); })).toThrow();
    expect(broken((g) => { p(g).signed.push({ ...need(p(g).signed[0]) }); })).toThrow();
    expect(broken((g) => { p(g).diligence = 0; })).toThrow();
    expect(broken((g) => { p(g).diligence += 1; })).toThrow();
    expect(broken((g) => { p(g).bought = 60_000_001; })).toThrow();
    expect(broken((g) => { p(g).rule.grade = 3; })).toThrow();
    expect(broken((g) => { p(g).rule.amount = 2; })).toThrow();
    expect(broken((g) => { need(p(g).proposed[0]).amount += 1; })).toThrow();
    expect(broken((g) => { desk(g).rule = { amount: 1, grade: T, diligence: 'none', concentration: 2 }; })).toThrow();
    expect(broken((g) => { desk(g).rule = { amount: 1, grade: 2, diligence: 'psychic', concentration: 2 }; })).toThrow();
  });
});
