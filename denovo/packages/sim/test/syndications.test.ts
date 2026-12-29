/**
 * Catalog 20, the agent side (Phase 9 stage 26): config and registration, the terms a credit is
 * led on, and the arithmetic of servicing the participants' parts. Expected figures are worked
 * out here by hand or with BigInt, never by calling the production formula again.
 */
import { bankConfig, businessCommandSchema, syndicationOrder, syndicationSchema } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildCatalog, createLoanBook, defaultMaterialSettings, formLoans, lendingLimits, money, parseSeed, participatedOut, PAYING } from '../src/index';
import { actOnLoans, createActionResults, type LeadDesk } from '../src/bank/material';
import { registerSyndications } from '../src/businesses/catalog';
import { allocate, held, leadTerms, mulDivCeil, mulDivFloor, others, service, shared, type AgentEvent, type Credit } from '../src/businesses/syndication-book';
import { derivedRng } from '../src/core/rng';

const config = bankConfig, q = config.syndications;
const catalog = buildCatalog(config);
const $ = money.fromDollars;
const T = catalog.tiers;
const at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const settings = defaultMaterialSettings(catalog);
const CAPITAL = $(30_000_000);
const LEGAL = $(4_500_000);
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
/** floor(a × b / c) by BigInt, written out here so the test does not lean on the code it checks. */
const floorOf = (a: number, b: number, c: number) => Number((BigInt(a) * BigInt(b)) / BigInt(c));

describe('the syndications config and its registration', () => {
  it('is strict, versioned and holds the catalog’s advice as advice', () => {
    expect(syndicationSchema.safeParse(q).success).toBe(true);
    expect(q.advice).toBe(300_000_000_000);
    for (const bad of [{ ...q, extra: 1 }, { ...q, schemaVersion: 2 }, { ...q, advice: q.advice + 1 }, { ...q, fees: [0.01, 0.005, 0.0025] }, { ...q, dependency: 'treasury' },
      { ...q, panel: { ...q.panel, ticket: q.panel.monthly + 1 } }, { ...q, panel: { ...q.panel, name: 'x' } }, { ...q, hold: { least: 0.6, standard: 0.5 } }, { ...q, skin: 0 }, { ...q, products: ['ci_term', 'ci_term'] },
      { ...q, study: { ...q.study, ramp: q.study.horizon } }, { ...q, bands: { ...q.bands, months: [72, 24] } }])
      expect(syndicationSchema.safeParse(bad).success).toBe(false);
    // The bands were written before any result: $30–120M placed a year, two to six years.
    expect(q.bands).toEqual({ annual: [3_000_000_000, 12_000_000_000], months: [24, 72] });
  });

  it('takes an order that does one thing, signed and whole', () => {
    const policy = { mode: 'manual', lead: true, hold: 0.5, fee: 0.005 } as const;
    expect(syndicationOrder.safeParse({ month: 3, id: 1, policy }).success).toBe(true);
    expect(syndicationOrder.safeParse({ month: 3, id: 1, renew: { panel: 'Panel', expires: 99, accepted: true } }).success).toBe(true);
    for (const bad of [{ month: 3, id: 1 }, { month: 3, id: 1, policy, renew: { panel: 'Panel', expires: 99, accepted: true } }, { month: 3, id: 1, renew: { panel: 'Panel', expires: 99, accepted: false } },
      { month: 3, id: 1, policy: { ...policy, hold: 0 } }, { month: 3, id: 1, policy: { ...policy, hold: 1.01 } }, { month: 3, id: 1, policy: { ...policy, fee: 0.06 } }, { month: 3, id: 1, policy: { ...policy, buy: true } },
      { month: -1, id: 1, policy }, { month: 3, id: 0, policy }, { month: 3.5, id: 1, policy }])
      expect(syndicationOrder.safeParse(bad).success).toBe(false);
  });

  it('registers one bank line with no legal gate, six turns to build and three with a partner, and fees on RI 5.l', () => {
    const [entry, ...rest] = registerSyndications(config, catalog.chart);
    expect(rest).toEqual([]);
    const line = entry?.line;
    expect(line).toMatchObject({ id: 'syndications', family: 'syndications', entity: 'bank', legalGates: [], approvals: [], licenses: [], volumeMetric: 'dollars' });
    // $3B is the catalog's recommendation and nothing else: no gate reads it.
    expect(line?.recommendation.minAssets).toBe(3_000_000_000);
    expect(Object.fromEntries(Object.entries(line?.launchModes ?? {}).map(([mode, m]) => [mode, m?.delayMonths]))).toEqual({ partner: 3, build: 6, liftout: 6, buy: 6 });
    const account = (code: string) => config.coa.accounts.find((a) => a.code === code);
    expect(line?.accounts).toMatchObject({ fees: '7187', custody: '2377', servicing: '7160' });
    expect(account('7187')).toMatchObject({ callReport: { line: 'RI 5.l' }, y9c: { line: 'HI 5.l' } });
    expect(account('2377')).toMatchObject({ callReport: { line: 'RC 20' }, y9c: { line: 'HC 20' } });
    // The two accounts are the chart's last, so that a game without a desk differs from the one before by two empty leaves.
    expect(config.coa.accounts.slice(-2).map((a) => a.code)).toEqual(['2377', '7187']);
    const profile = config.authority.profiles.find((p) => p.id === 'syndications');
    expect(profile).toMatchObject({ entity: 'bank', power: 'ordinary', modes: ['partner', 'build', 'liftout', 'buy'] });
    // The link from customer derivatives is advice: no prerequisite is registered.
    expect(profile && 'addonOf' in profile).toBe(false);
  });

  it('refuses to lead a product that draws after closing or is recovered through pooled collections', () => {
    const withProducts = (products: string[]) => () => registerSyndications({ ...config, syndications: { ...q, products } }, catalog.chart);
    expect(withProducts(['ci_term'])).not.toThrow();
    expect(withProducts(['ci_line'])).toThrow(/Unsupported syndicated product ci_line/);
    expect(withProducts(['land_development'])).toThrow(/Unsupported syndicated product/);
    expect(withProducts(['personal_installment'])).toThrow();
    for (const id of q.products) expect(catalog.materialSizes[at(id)], id).not.toBeNull();
  });

  it('needs the signed agreement on its own line and nowhere else', () => {
    const route = { mode: 'build', producers: 1, platformCents: 1_000_000, rampMonths: 2 } as const;
    const syndication = { panel: 'Participant panel', expires: 180, accepted: true, approved: true };
    const launch = (terms: unknown) => businessCommandSchema.safeParse({ action: 'launch', id: 1, month: 1, terms }).success;
    expect(launch({ line: 'syndications', route, syndication })).toBe(true);
    expect(launch({ line: 'syndications', route })).toBe(false);
    expect(launch({ line: 'syndications', route, syndication: { ...syndication, fee: 1 } })).toBe(false);
    expect(launch({ line: 'treasury', route, syndication })).toBe(false);
    expect(launch({ line: 'syndications', route: { ...route, producers: 501 }, syndication })).toBe(false);
  });
});

describe('the terms a credit is led on', () => {
  const limits = { legal: LEGAL, house: LEGAL, hold: 1, skin: 0.1, room: $(1_000_000_000), slots: 4 };

  it('leaves a credit the bank may and will hold as an ordinary loan', () => {
    expect(leadTerms(LEGAL, limits)).toEqual({ led: false, reason: 'Within the hold' });
    expect(leadTerms(1, limits)).toEqual({ led: false, reason: 'Within the hold' });
  });

  it('keeps exactly the limit and places the rest, which is no exposure of the bank’s', () => {
    expect(leadTerms(LEGAL + 1, limits)).toEqual({ led: true, retained: LEGAL, placed: 1 });
    // Ten times the legal limit: the piece kept is the limit itself, and nine limits are sold.
    expect(leadTerms(10 * LEGAL, limits)).toEqual({ led: true, retained: 450_000_000, placed: 4_050_000_000 });
  });

  it('accepts at the legal limit and refuses one cent above it', () => {
    // The agent keeps a tenth. Of $45,000,000.00 that is the limit; of $45,000,000.01 it is a cent more.
    expect(leadTerms(4_500_000_000, limits)).toMatchObject({ led: true, retained: LEGAL });
    expect(leadTerms(4_500_000_001, limits)).toEqual({ led: false, reason: 'Lending limit' });
    // And where the panel is a cent short of the rest, the bank would have to keep a cent over its limit.
    expect(leadTerms(10 * LEGAL, { ...limits, room: 9 * LEGAL })).toMatchObject({ led: true });
    expect(leadTerms(10 * LEGAL, { ...limits, room: 9 * LEGAL - 1 })).toEqual({ led: false, reason: 'Panel' });
  });

  it('holds less where the desk or the house says so, to the cent', () => {
    // Half the legal limit: $2,250,000.00 kept; a credit of $22,500,000.00 is the largest it can lead.
    const half = { ...limits, hold: 0.5 };
    expect(leadTerms(LEGAL, half)).toEqual({ led: true, retained: 225_000_000, placed: 225_000_000 });
    expect(leadTerms(2_250_000_000, half)).toEqual({ led: true, retained: 225_000_000, placed: 2_025_000_000 });
    expect(leadTerms(2_250_000_001, half)).toEqual({ led: false, reason: 'Lending limit' });
    // The bank's own limit binds where it is the lower.
    expect(leadTerms(LEGAL, { ...limits, house: $(1_000_000) })).toEqual({ led: true, retained: 100_000_000, placed: 350_000_000 });
    expect(leadTerms(LEGAL, { ...limits, hold: 0.5, house: $(3_000_000) })).toMatchObject({ retained: 225_000_000 });
    expect(leadTerms(2 * LEGAL, { ...limits, slots: 0 })).toEqual({ led: false, reason: 'Capacity' });
    expect(leadTerms(2 * LEGAL, { ...limits, legal: 0, house: 0 })).toEqual({ led: false, reason: 'Lending limit' });
  });

  it('never keeps more than the bank may or will hold, whatever is asked', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 5e12 }), fc.integer({ min: 0, max: 1e11 }), fc.double({ min: 0.1, max: 1, noNaN: true }), fc.double({ min: 0.01, max: 1, noNaN: true }),
      fc.integer({ min: 0, max: 5e12 }), fc.integer({ min: 1, max: 999_999 }), (asked, legal, houseShare, hold, room, skinPpm) => {
        const house = Math.floor(legal * houseShare), skin = skinPpm / 1e6;
        const terms = leadTerms(asked, { legal, house, hold, skin, room, slots: 1 });
        if (!terms.led) return;
        expect(terms.retained + terms.placed).toBe(asked);
        expect(terms.retained).toBeLessThanOrEqual(Math.min(house, legal));
        expect(terms.retained).toBeLessThanOrEqual(legal * hold);
        expect(terms.placed).toBeGreaterThan(0);
        expect(terms.placed).toBeLessThanOrEqual(room);
        // At least the agent's share of the whole, in exact arithmetic.
        expect(BigInt(terms.retained) * 1_000_000n >= BigInt(asked) * BigInt(skinPpm)).toBe(true);
      }));
  });
});

describe('leading as the month’s loans are made', () => {
  const p = at('ci_term');
  const closing = (amount: number) => {
    const volume = new Float64Array(catalog.loans.length * T);
    volume[p * T + 2] = amount;
    return { volume, risk: new Float64Array(volume.length) };
  };
  const lead = (over: Partial<LeadDesk> = {}): LeadDesk => ({ desk: 7, products: new Set([p]), hold: 0.5, skin: q.skin, room: $(200_000_000), slots: 4, led: [], ...over });
  const form = (asked: number, desk?: LeadDesk, own = settings, seed = 'LEAD-1') => {
    const book = createLoanBook(catalog).material;
    book.forming[p] = asked;
    const month = closing(asked);
    formLoans(catalog, book, month, CAPITAL, own, undefined, { counties: [7], weights: [1] }, $(500_000_000), 3, derivedRng(parseSeed(seed), 'credit', 2, 3), undefined, undefined, desk);
    return { book, lent: sum(month.volume) };
  };

  it('books only the piece kept, marks it as the agent’s and spends the panel’s room', () => {
    const desk = lead();
    const { book, lent } = form(4 * LEGAL, desk);
    // $18,000,000.00 asked at half the limit: $2,250,000.00 kept and $15,750,000.00 placed.
    expect(lent).toBe(225_000_000);
    expect(book.loans).toHaveLength(1);
    expect(book.loans[0]).toMatchObject({ agent: 7, lent: 225_000_000, participated: 1_575_000_000, balance: 225_000_000, stage: PAYING, share: 0.125, lead: '' });
    expect(desk.led).toEqual([{ loan: 1, asked: 1_800_000_000, retained: 225_000_000, placed: 1_575_000_000 }]);
    expect(desk.room).toBe($(200_000_000) - 1_575_000_000);
    expect(desk.slots).toBe(3);
    expect(book.month).toMatchObject({ participated: 1_575_000_000, overLimit: 0 });
    // The whole credit came out of the month's closings: the desk adds no demand of its own.
    expect(book.pending[p]).toBe(0);
  });

  it('makes the old overline where no desk leads, exactly as before', () => {
    const none = form(4 * LEGAL);
    expect(none.lent).toBe(LEGAL);
    expect(none.book.loans[0]).toMatchObject({ lent: LEGAL, participated: 3 * LEGAL, share: 0.25 });
    expect(none.book.loans[0] && 'agent' in none.book.loans[0]).toBe(false);
    // A desk that does not lead this product, or has no slot or room left, changes nothing at all.
    for (const idle of [lead({ products: new Set() }), lead({ slots: 0 }), lead({ room: 0 })]) {
      const same = form(4 * LEGAL, idle);
      expect(same.book).toEqual(none.book);
      expect(same.lent).toBe(none.lent);
      expect(idle.led).toEqual([]);
    }
  });

  it('accepts a credit at the legal limit and turns away one a cent above, sold parts apart', () => {
    const whole = lead({ hold: 1 });
    const fits = form(10 * LEGAL, whole);
    expect(fits.book.loans[0]).toMatchObject({ agent: 7, lent: LEGAL, balance: LEGAL, participated: 9 * LEGAL });
    expect(lendingLimits(config.material, CAPITAL, settings).legal).toBe(LEGAL);
    // A cent more and the agent's tenth is over the limit: a bank that sells no overline turns the borrower away.
    const strict = { ...settings, participate: false };
    const over = form(10 * LEGAL + 1, lead({ hold: 1 }), strict);
    expect(over.lent).toBe(0);
    expect(over.book.loans).toEqual([]);
    expect(over.book.month.overLimit).toBe(10 * LEGAL + 1);
    // A bank that does sell overlines makes the old one, with no agent and no fee.
    const old = form(10 * LEGAL + 1, lead({ hold: 1 }));
    expect(old.lent).toBe(LEGAL);
    expect(old.book.loans[0] && 'agent' in old.book.loans[0]).toBe(false);
  });

  it('keeps a record of a small piece kept, and never drops it for a larger loan', () => {
    // 2% of the legal limit, $90,000.00, is under the $150,000.00 a record otherwise needs.
    const small = form($(800_000), lead({ hold: 0.02 }));
    expect(small.book.loans[0]).toMatchObject({ agent: 7, lent: 9_000_000, participated: 71_000_000 });
    const few = buildCatalog({ ...config, material: { ...config.material, threshold: { ...config.material.threshold, most: 2 } } });
    const book = createLoanBook(few).material;
    const make = (asked: number, desk?: LeadDesk, month = 0) => {
      book.forming[p] = asked;
      formLoans(few, book, closing(asked), CAPITAL, settings, undefined, { counties: [], weights: [] }, $(500_000_000), month, derivedRng(parseSeed('TRIM-1'), 'credit', 2, month), undefined, undefined, desk);
    };
    make($(800_000), lead({ hold: 0.02 }));
    for (let month = 1; month <= 3; month++) make($(3_000_000), undefined, month);
    expect(book.loans).toHaveLength(2);
    expect(book.loans.some((loan) => loan.agent === 7 && loan.balance === 9_000_000)).toBe(true);
  });

  it('leaves a led credit out of the old servicing skim and refuses to sell the agent’s piece', () => {
    const { book } = form(4 * LEGAL, lead());
    const grid = createLoanBook(catalog).grid;
    const loan = book.loans[0];
    if (!loan) throw Error('no loan');
    // Next month the piece pays: the old product-level skim does not see it, though it would see an overline.
    expect(sum(participatedOut(book, new Float64Array(catalog.loans.length)))).toBe(0);
    const overline = form(4 * LEGAL).book;
    expect(sum(participatedOut(overline, new Float64Array(catalog.loans.length)))).toBe(3 * LEGAL);
    const before = structuredClone(book.loans);
    const done = actOnLoans(catalog, grid, book, settings, [{ loan: loan.id, action: 'sell' }, { loan: loan.id, action: 'participate', share: 0.5 }], 3, null, createActionResults(catalog.loans.length));
    expect(sum(done.sold)).toBe(0);
    expect(book.loans).toEqual(before);
  });
});

describe('what the participants hold and are paid', () => {
  // $2,500,000.00 kept; $10,000,000.01 placed in three parts.
  const parts = allocate(1_000_000_001, { members: 12, ticket: 500_000_000 });
  const credit: Credit = { loan: 5, borrower: 'Borrower', product: 1, tier: 1, opened: 3, asked: 1_250_000_001, retained: 250_000_000, placed: 1_000_000_001, parts, balance: 250_000_000, paying: true, rate: 0.06 };
  const FEE = 0.0025;

  it('splits what is placed into as few parts as the largest ticket allows', () => {
    expect(parts).toEqual([{ member: 1, original: 333_333_334 }, { member: 2, original: 333_333_334 }, { member: 3, original: 333_333_333 }]);
    expect(allocate(500_000_000, { members: 12, ticket: 500_000_000 })).toEqual([{ member: 1, original: 500_000_000 }]);
    expect(allocate(500_000_001, { members: 12, ticket: 500_000_000 }).map((x) => x.original)).toEqual([250_000_001, 250_000_000]);
    // More than the panel's tickets together still goes to every member, equally.
    expect(allocate(10, { members: 3, ticket: 1 }).map((x) => x.original)).toEqual([4, 3, 3]);
    expect(() => allocate(0, { members: 3, ticket: 1 })).toThrow();
  });

  it('passes a month of principal and interest through, to the cent', () => {
    const month = service(credit, [], { balance: 245_000_000, paying: true, rate: 0.06 }, FEE);
    // floor(1,000,000,001 × 245 / 250) = 980,000,000 held; 20,000,001 repaid.
    expect(month.outstanding).toBe(980_000_000);
    expect(month.principal).toBe(20_000_001);
    // (1,000,000,001 + 980,000,000) / 24 × 6% = 4,950,000.00; the borrower pays the agent 0.25% of the same base on top, 206,250.
    expect(month.interest).toBe(5_156_250);
    expect(month.skim).toBe(206_250);
    expect(month.holding).toEqual([326_666_667, 326_666_667, 326_666_666]);
    // Each part: 6,666,667 of principal and 1,650,000 of interest.
    expect(month.remitted).toEqual([8_316_667, 8_316_667, 8_316_667]);
    expect(sum(month.remitted)).toBe(month.principal + month.interest - month.skim);
    expect(month).toMatchObject({ loss: 0, proceeds: 0, inKind: 0, forgiven: 0, balance: 245_000_000, paying: true });
  });

  it('pays the participants off in full, with the last month’s interest, when the borrower pays off', () => {
    const open = { ...credit, balance: 245_000_000 };
    const month = service(open, [], { balance: 0, paying: false, rate: 0.06 }, FEE);
    expect(month.principal).toBe(980_000_000);
    expect(month.outstanding).toBe(0);
    // 980,000,000 / 24 × 6% = 2,450,000; fee 980,000,000 / 24 × 0.25% = 102,083.33.
    expect(month.interest).toBe(2_552_083);
    expect(month.skim).toBe(102_083);
    expect(sum(month.remitted)).toBe(980_000_000 + 2_450_000);
    expect(month.holding).toEqual([0, 0, 0]);
  });

  it('shares a default in proportion: the loss, then what the collateral brings, once each', () => {
    const late = { ...credit, balance: 245_000_000, paying: false };
    const events: AgentEvent[] = [
      { loan: 5, kind: 'charged', before: 245_000_000, amount: 98_000_000 },
      { loan: 5, kind: 'sold', before: 147_000_000, amount: 147_000_000 },
    ];
    const month = service(late, events, { balance: 0, paying: false, rate: 0.06 }, FEE);
    // floor(1,000,000,001 × 147 / 250) = 588,000,000 left after the write-down.
    expect(month.loss).toBe(392_000_000);
    expect(month.proceeds).toBe(588_000_000);
    expect(month).toMatchObject({ principal: 0, interest: 0, skim: 0, outstanding: 0, inKind: 0 });
    // Only cash is remitted: the loss is borne, not paid.
    expect(sum(month.remitted)).toBe(588_000_000);
    // With the month that paid 20,000,001 of principal, every cent placed is accounted for once.
    expect(20_000_001 + month.loss + month.proceeds).toBe(credit.placed);
  });

  it('gives participants their share of a property taken in kind, and of a workout’s forgiveness, with no cash', () => {
    const late = { ...credit, balance: 200_000_000, paying: false };
    const month = service(late, [
      { loan: 5, kind: 'charged', before: 200_000_000, amount: 50_000_000 },
      { loan: 5, kind: 'taken', before: 150_000_000, amount: 150_000_000 },
    ], { balance: 0, paying: false, rate: 0.06 }, FEE);
    expect(month.loss).toBe(800_000_000 - 600_000_000);
    expect(month.inKind).toBe(600_000_000);
    expect(sum(month.remitted)).toBe(0);
    const worked = service(late, [{ loan: 5, kind: 'forgiven', before: 200_000_000, amount: 20_000_000 }], { balance: 178_000_000, paying: true, rate: 0.06 }, FEE);
    // 800,000,000 → 720,000,000 forgiven, then 712,000,000 after the month's payments.
    expect(worked).toMatchObject({ forgiven: 80_000_000, principal: 8_000_000, interest: 0, outstanding: 712_000_000 });
    expect(sum(worked.remitted)).toBe(8_000_000);
  });

  it('pays what was missed when a loan catches up, and nothing while it is behind', () => {
    const late = { ...credit, balance: 245_000_000, paying: false };
    expect(service(late, [], { balance: 245_000_000, paying: false, rate: 0.06 }, FEE)).toMatchObject({ interest: 0, skim: 0, principal: 0, outstanding: 980_000_000 });
    const cured = service(late, [{ loan: 5, kind: 'cured', before: 245_000_000, amount: 0, months: 2, interest: 2_450_000 }], { balance: 245_000_000, paying: true, rate: 0.06 }, FEE);
    // Two months at 0.5% a month on 980,000,000; the fee on two months at 0.25% a year.
    expect(cured.interest).toBe(10_208_333);
    expect(cured.skim).toBe(408_333);
    expect(sum(cured.remitted)).toBe(9_800_000);
    // A loan that first misses a payment this month pays no interest this month.
    expect(service(credit, [], { balance: 250_000_000, paying: false, rate: 0.06 }, FEE)).toMatchObject({ interest: 0, skim: 0 });
  });

  it('charges the fee on top of any rate, and takes none of it from the participants', () => {
    const free = service({ ...credit, rate: 0 }, [], { balance: 245_000_000, paying: true, rate: 0 }, FEE);
    expect(free).toMatchObject({ interest: 206_250, skim: 206_250, principal: 20_000_001 });
    expect(sum(free.remitted)).toBe(20_000_001);
    const thin = service({ ...credit, rate: 0.001 }, [], { balance: 250_000_000, paying: true, rate: 0.001 }, FEE);
    // 1,000,000,001 / 12 at 0.1% and at 0.25%.
    expect(thin).toMatchObject({ skim: 208_333, interest: 83_333 + 208_333 });
    expect(sum(thin.remitted)).toBe(83_333);
  });

  it('refuses a path that cannot be: a piece that grew, or another loan’s event', () => {
    expect(() => service(credit, [], { balance: 250_000_001, paying: true, rate: 0.06 }, FEE)).toThrow();
    expect(() => service(credit, [{ loan: 6, kind: 'charged', before: 250_000_000, amount: 1 }], { balance: 249_999_999, paying: false, rate: 0.06 }, FEE)).toThrow();
    expect(() => service(credit, [{ loan: 5, kind: 'charged', before: 260_000_000, amount: 1 }], { balance: 249_999_999, paying: false, rate: 0.06 }, FEE)).toThrow();
    expect(() => others(credit, 250_000_001)).toThrow();
    expect(() => mulDivFloor(1.5, 1, 1)).toThrow();
    expect(() => mulDivCeil(1, 1, 0)).toThrow();
  });

  const shape = fc.record({ retained: fc.integer({ min: 1, max: 1e12 }), placed: fc.integer({ min: 1, max: 1e13 }), members: fc.integer({ min: 1, max: 12 }), ticket: fc.integer({ min: 1, max: 1e12 }) });
  const made = (x: { retained: number; placed: number; members: number; ticket: number }): Credit => ({ ...credit, retained: x.retained, placed: x.placed, asked: x.retained + x.placed, parts: allocate(x.placed, x), balance: x.retained });

  it('holds every part within a cent of its exact share at any balance', () => {
    fc.assert(fc.property(shape, fc.double({ min: 0, max: 1, noNaN: true }), (x, f) => {
      const c = made(x), balance = Math.floor(x.retained * f);
      const each = held(c, balance);
      expect(sum(each)).toBe(floorOf(x.placed, balance, x.retained));
      expect(sum(each)).toBe(others(c, balance));
      c.parts.forEach((part, j) => {
        const exact = BigInt(part.original) * BigInt(balance);
        const got = BigInt(each[j] as number) * BigInt(x.retained);
        // |held − original × balance / retained| < 1 cent, in exact arithmetic.
        expect(got - exact < BigInt(x.retained) && exact - got < BigInt(x.retained)).toBe(true);
        expect(each[j]).toBeGreaterThanOrEqual(0);
      });
      expect(held(c, x.retained)).toEqual(c.parts.map((part) => part.original));
      expect(sum(held(c, 0))).toBe(0);
      expect(sum(c.parts.map((part) => part.original))).toBe(x.placed);
    }));
  });

  it('shares any amount over the parts exactly', () => {
    fc.assert(fc.property(shape, fc.integer({ min: 0, max: 1e12 }), (x, amount) => {
      const each = shared(made(x), amount);
      expect(sum(each)).toBe(amount);
      for (const v of each) expect(v).toBeGreaterThanOrEqual(0);
    }));
  });

  const kinds = ['charged', 'sold', 'taken', 'forgiven'] as const;
  const path = fc.array(fc.record({ gap: fc.double({ min: 0, max: 1, noNaN: true }), cut: fc.double({ min: 0, max: 1, noNaN: true }), kind: fc.constantFrom(...kinds) }), { maxLength: 5 });

  it('accounts for every cent placed once, whatever happens to the credit and however the months fall', () => {
    fc.assert(fc.property(shape, path, fc.double({ min: 0, max: 0.2, noNaN: true }), fc.boolean(), (x, steps, rate, payoff) => {
      const c = made({ ...x }), start = { ...c, rate };
      // A random path: between events the borrower repays; an event writes down, sells, takes or forgives.
      let balance = x.retained;
      const events: AgentEvent[] = [];
      for (const s of steps) {
        const before = balance - Math.floor(balance * s.gap * 0.5);
        const amount = Math.floor(before * s.cut);
        if (amount <= 0) continue;
        events.push({ loan: c.loan, kind: s.kind, before, amount });
        balance = before - amount;
      }
      const end = payoff ? 0 : balance;
      const whole = service(start, events, { balance: end, paying: end > 0, rate }, FEE);
      const moved = whole.principal + whole.proceeds + whole.loss + whole.forgiven + whole.inKind;
      expect(moved).toBe(x.placed - floorOf(x.placed, end, x.retained));
      expect(whole.outstanding + moved).toBe(x.placed);
      expect(sum(whole.holding)).toBe(whole.outstanding);
      expect(whole.skim).toBeLessThanOrEqual(whole.interest);
      // Cash out is cash in less the fee: nothing is created and nothing kept but the fee.
      expect(sum(whole.remitted)).toBe(whole.principal + whole.proceeds + whole.interest - whole.skim);
      // The same events over two months move the same cents: what is held depends on the balance alone.
      const half = Math.floor(events.length / 2), mid = events[half]?.before ?? end;
      const first = service(start, events.slice(0, half), { balance: mid, paying: true, rate }, FEE);
      const second = service({ ...start, balance: first.balance, paying: first.paying }, events.slice(half), { balance: end, paying: end > 0, rate }, FEE);
      for (const key of ['loss', 'proceeds', 'forgiven', 'inKind'] as const) expect(first[key] + second[key]).toBe(whole[key]);
      expect(first.principal + second.principal).toBe(whole.principal);
      expect(second.holding).toEqual(whole.holding);
    }));
  });
});
