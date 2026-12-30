/**
 * What may be sold of securities that secure what the bank owes: no sale, of the player's or of the
 * funding step's, leaves a lender or a secured deposit without what it takes. Each lender is
 * reckoned here from the holdings themselves, class by class, and not by the engine's own position.
 */
import { bankConfig, SECURED_LENDERS } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  buildCatalog,
  buySecurities,
  capitalize,
  classMarketValue,
  collateralPosition,
  collateralRequired,
  createEngine,
  createPlayerBank,
  fillSecurityOrders,
  fundBank,
  houseFundingPlan,
  loanCollateral,
  marketRatesFromMacro,
  money,
  ORDINARY_STANDING,
  securedBorrowing,
  securitiesCost,
  type Catalog,
  type GameState,
  type PlayerBank,
  type SecurityOrder,
} from '../src/index';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const at = (id: string) => catalog.securities.findIndex((c) => c.id === id);
const note = at('ust_note');
const corporate = at('corp_ig');
const classes = catalog.securities.map((_, i) => i);
const CENTS_LOST = 40; // What the rounding of each holding to a cent may come to.

/** The share of the bank's securities that all it owes takes, each lender a slice of the whole across every class: 1 or less where a slice for each can be cut. `lost` is let off each sum, for rounding. */
function taken(c: Catalog, bank: PlayerBank, lost = CENTS_LOST): number {
  const worth = classes.map((i) => classMarketValue(c, bank.securities, rates, i, 'afs') + classMarketValue(c, bank.securities, rates, i, 'htm'));
  const all = worth.reduce((sum, value) => sum + value, 0);
  const loans = loanCollateral(c, bank.loans);
  const owed = securedBorrowing(bank);
  const beyond = { homeLoanBank: owed.advances - loans.homeLoanBank, discountWindow: owed.discountWindow - loans.discountWindow, repurchase: owed.repurchase + (bank.borrowings.customerRepo ?? 0) };
  const required = collateralRequired(c, bank.deposits);
  let share = required > 0 ? (required - lost) / all : 0;
  SECURED_LENDERS.forEach((lender, l) => {
    const short = beyond[lender] - lost;
    if (short > 0) share += short / worth.reduce((sum, value, i) => sum + value * ((c.securityLendable[l] as Float64Array)[i] as number), 0);
  });
  return share;
}

type Held = readonly [classIndex: number, designation: 'afs' | 'htm', dollars: number];
function made(held: readonly Held[], owed: { readonly advances?: number; readonly repurchase?: number; readonly discountWindow?: number; readonly publicFunds?: number; readonly mortgages?: number }): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(50_000_000), surplus: $(450_000_000), preOpeningCosts: $(0) });
  for (const [classIndex, designation, dollars] of held) if (dollars > 0) buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex, designation, maturityMonths: (catalog.securities[classIndex] as Catalog['securities'][number]).maxMaturityMonths, amount: $(dollars) });
  // What is owed is set beside the books: only what it takes is asked about here.
  bank.borrowings.overnightAdvances = $(owed.advances ?? 0);
  bank.borrowings.repurchase = $(owed.repurchase ?? 0);
  bank.borrowings.discountWindow = $(owed.discountWindow ?? 0);
  const secured = catalog.depositCollateral.findIndex((multiple) => multiple > 0);
  bank.deposits.balance[secured] = $(owed.publicFunds ?? 0);
  const { grid } = bank.loans;
  grid.balance[catalog.loans.findIndex((p) => p.id === 'res_1st_fixed30') * grid.tiers * grid.buckets] = $(owed.mortgages ?? 0);
  return bank;
}
const sell = (classIndex: number, share = 1, designation: 'afs' | 'htm' = 'afs'): SecurityOrder => ({ kind: 'sell', classIndex, share, designation });
const value = (bank: PlayerBank, classIndex: number) => classMarketValue(catalog, bank.securities, rates, classIndex, 'afs') + classMarketValue(catalog, bank.securities, rates, classIndex, 'htm');

describe('selling securities a lender’s loan rests on', () => {
  it('keeps the notes an advance rests on, though corporate bonds the Home Loan Bank does not take are held beside them', () => {
    // The review's bank: $8M of notes held to maturity, $9M of corporate bonds, and $3.19M owed to the Home Loan Bank.
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const game = engine.newGame({ seed: 'P', bankName: 'P', homeState: 'CA', countyDeposits: 2e9, commonStock: $(3e6), surplus: $(27e6), preOpeningCosts: $(1.5e6), style: 'handsOn', rates });
    const play = (g: GameState, patch: Parameters<typeof engine.submitDecisions>[1]) => {
      expect(engine.submitDecisions(g, patch).issues).toEqual([]);
      return engine.advanceMonth(g);
    };
    engine.submitDecisions(game, { homeLoanBank: true, modes: { funding: 'manual', securities: 'manual' } });
    while (!game.bank.borrowings.member) engine.advanceMonth(game);
    const months = (i: number) => (engine.catalog.securities[i] as Catalog['securities'][number]).maxMaturityMonths;
    play(game, { orders: [{ kind: 'buy', classIndex: note, designation: 'htm', maturityMonths: 24, amount: $(8e6) }, { kind: 'buy', classIndex: corporate, designation: 'afs', maturityMonths: months(corporate), amount: $(9e6) }] });
    play(game, { advanceOrders: [{ amount: Math.floor(collateralPosition(engine.catalog, game.bank, game.rates).room.advances * 0.6), termMonths: 24 }] });
    const owed = securedBorrowing(game.bank).advances;
    expect(owed).toBeGreaterThan($(2_000_000));
    const orders = [sell(note, 1, 'htm'), sell(note)];
    const queue = engine.securityQueue(game, orders);
    const turn = play(game, { orders });
    // What the mortgages it has made do not secure.
    const rests = owed - loanCollateral(engine.catalog, game.bank.loans).homeLoanBank;
    expect(rests).toBeGreaterThan($(2_000_000));
    const lent = ((engine.catalog.securityLendable[SECURED_LENDERS.indexOf('homeLoanBank')] as Float64Array)[note] as number) * value(game.bank, note);
    expect(lent).toBeGreaterThanOrEqual(rests - CENTS_LOST);
    // No more is kept back than the advance needs, and the ticket said so.
    expect(lent).toBeLessThan(rests + $(1_000));
    const raised = turn.changes.filter((change) => change.control === 'securities.sold.ust_note').reduce((sum, change) => sum + Number(change.to), 0);
    expect(raised).toBeGreaterThan($(3_000_000));
    // Within what the month itself does to the loans that secure the rest.
    expect(Math.abs(queue.fills.reduce((sum, fill) => sum + fill.raised, 0) / (raised / 100) - 1)).toBeLessThan(0.05);
    expect(engine.hash(engine.load(engine.save(game)))).toBe(engine.hash(game));
  });

  it('leaves every lender and every secured deposit covered, whatever is held, owed and sold, and in whatever order', () => {
    const dollars = (most: number) => fc.integer({ min: 0, max: most });
    const seen = { cut: 0, whole: 0, nothing: 0 };
    fc.assert(
      fc.property(
        fc.array(fc.record({ classIndex: fc.constantFrom(...classes), designation: fc.constantFrom('afs' as const, 'htm' as const), dollars: dollars(20_000_000) }), { minLength: 1, maxLength: 6 }),
        fc.record({ advances: dollars(12_000_000), repurchase: dollars(8_000_000), discountWindow: dollars(8_000_000), publicFunds: dollars(8_000_000), mortgages: fc.constantFrom(0, 0, 5_000_000) }),
        fc.array(fc.record({ pick: fc.nat(5), share: fc.constantFrom(1, 1, 1, 0.5, 0.9) }), { minLength: 1, maxLength: 8 }),
        (held, owed, sales) => {
          const bank = made(held.map((h) => [h.classIndex, h.designation, h.dollars] as const), owed);
          fc.pre(taken(catalog, bank) <= 1);
          for (const { pick, share } of sales) {
            const { classIndex, designation } = held[pick % held.length] as (typeof held)[number];
            const there = classMarketValue(catalog, bank.securities, rates, classIndex, designation);
            const { fills } = fillSecurityOrders(catalog, bank, 0, rates, [sell(classIndex, share, designation)], 0);
            const raised = fills[0]?.raised ?? 0;
            expect(taken(catalog, bank)).toBeLessThanOrEqual(1);
            if (there === 0) continue;
            if (raised >= there * share - CENTS_LOST) seen.whole += 1;
            else {
              seen[raised > 0 ? 'cut' : 'nothing'] += 1;
              // It stopped where it had to: a thousand dollars more of the class would leave somebody short.
              if (there - raised > $(2_000)) {
                const more = structuredClone(bank);
                const { ladder } = more.securities;
                for (const l of [2 * classIndex, 2 * classIndex + 1]) {
                  const start = ladder.offsets[l] as number;
                  const all = value(more, classIndex);
                  for (let k = 0; k < (ladder.months[l] as number); k++) ladder.balance[start + k] = Math.floor((ladder.balance[start + k] as number) * (1 - $(1_000) / all));
                }
                expect(taken(catalog, more, 0)).toBeGreaterThan(1 - 1e-6);
              }
            }
          }
        },
      ),
      { numRuns: 300 },
    );
    for (const [what, many] of Object.entries(seen)) expect(many, what).toBeGreaterThan(10);
  });

  it('holds the funding step to the same, where what is for sale is unlike what is held to maturity', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 15_000_000 }), { minLength: 5, maxLength: 5 }), fc.record({ advances: fc.integer({ min: 0, max: 12_000_000 }), publicFunds: fc.integer({ min: 0, max: 8_000_000 }) }), fc.integer({ min: 0, max: 60_000_000 }), ([notes, bonds, pools, held, heldNotes], owed, short) => {
        const bank = made([[note, 'afs', notes ?? 0], [corporate, 'afs', bonds ?? 0], [at('agency_mbs_30'), 'afs', pools ?? 0], [corporate, 'htm', held ?? 0], [note, 'htm', heldNotes ?? 0]], { publicFunds: owed.publicFunds });
        // Owed for a term, so that the step does not repay it.
        bank.borrowings.advances.balance[23] = $(owed.advances);
        fc.pre(taken(catalog, bank) <= 1);
        const cash = bank.ledger.balances[catalog.chart.leafByCode.get(catalog.roles.cash) as number] as number;
        const plan = houseFundingPlan(catalog, cash + $(short));
        const result = fundBank(catalog, bank, 0, rates, ORDINARY_STANDING, { ...plan, steps: plan.steps.map(({ step }) => ({ step, use: step === 'sellSecurities' })) });
        expect(taken(catalog, bank)).toBeLessThanOrEqual(1);
        expect(result.soldProceeds).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 200 },
    );
  });

  it('keeps what customers’ repurchase sweeps rest on', () => {
    const bank = made([[note, 'afs', 6_000_000], [corporate, 'afs', 5_000_000]], {});
    bank.borrowings.customerRepo = $(4_000_000);
    const worth = value(bank, note) + value(bank, corporate);
    const { fills } = fillSecurityOrders(catalog, bank, 0, rates, [sell(note), sell(corporate)], 0);
    const raised = fills.reduce((sum, fill) => sum + fill.raised, 0);
    expect(taken(catalog, bank)).toBeLessThanOrEqual(1);
    // Four million, and what lenders take off corporate bonds, stay behind.
    expect(worth - raised).toBeGreaterThan($(4_000_000));
    expect(worth - raised).toBeLessThan($(4_600_000));
    // The funding step’s even sale keeps them too.
    const even = made([[note, 'afs', 6_000_000], [corporate, 'afs', 5_000_000]], {});
    even.borrowings.customerRepo = $(4_000_000);
    expect(collateralPosition(catalog, even, rates).freeToSell).toBeLessThan(worth - $(4_000_000));
  });

  it('sells all where what is owed rests on loans alone', () => {
    const bank = made([[note, 'afs', 6_000_000], [corporate, 'afs', 5_000_000]], { advances: 3_000_000, mortgages: 20_000_000 });
    expect(loanCollateral(catalog, bank.loans).homeLoanBank).toBeGreaterThan($(3_000_000));
    const { freeToSell, availableForSale } = collateralPosition(catalog, bank, rates);
    expect(freeToSell).toBe(availableForSale);
    fillSecurityOrders(catalog, bank, 0, rates, [sell(note), sell(corporate)], 0);
    expect(securitiesCost(catalog, bank.securities)).toEqual({ afs: 0, htm: 0 });
  });
});

describe('lending on what the securities could raise', () => {
  it('lends no further than the month’s funding can go, where securities are sold before the Home Loan Bank is asked', () => {
    // The review's bank (30 December 2026): notes for sale, corporate bonds held to maturity, an advance for a term resting on the notes, and the sale of securities ahead of the
    // Home Loan Bank. It was told it could lend on notes the sale had taken, and a month later had $1.47M less cash than none.
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const c = engine.catalog;
    const game = engine.newGame({ seed: 'P', bankName: 'P', homeState: 'CA', countyDeposits: 25e9, commonStock: $(3e6), surplus: $(37e6), preOpeningCosts: $(1.5e6), style: 'handsOn', rates });
    const set = (patch: Parameters<typeof engine.submitDecisions>[1]) => expect(engine.submitDecisions(game, patch).issues).toEqual([]);
    const buy = (classIndex: number, designation: 'afs' | 'htm', dollars: number): SecurityOrder => ({ kind: 'buy', classIndex, designation, maturityMonths: 60, amount: $(dollars) });
    game.plan = null; // Its business plan holds a new bank's growth: not what this is about.
    set({ homeLoanBank: true });
    while (!game.bank.borrowings.member) engine.advanceMonth(game);
    set({ orders: [buy(note, 'afs', 9e6), buy(corporate, 'htm', 14e6)] });
    engine.advanceMonth(game);
    set({ advanceOrders: [{ amount: Math.floor(collateralPosition(c, game.bank, game.rates).room.advances * 0.55), termMonths: 36 }] });
    engine.advanceMonth(game);
    const first = ['sellSecurities', 'homeLoanBankOvernight'] as const;
    const others = game.settings.waterfall.map((entry) => entry.step).filter((step) => !(first as readonly string[]).includes(step));
    set({ waterfall: [...first.map((step) => ({ step, use: true })), ...others.map((step) => ({ step, use: false }))] });
    // No loan the Home Loan Bank would take: what it lends rests on securities alone.
    const offered = c.loans.filter((_, i) => game.settings.loanOffered[i]);
    set({ loanOffered: Object.fromEntries(offered.map((p) => [p.id, c.loanLender[c.loans.indexOf(p)] !== 0])) });
    const kept = offered.filter((p) => c.loanLender[c.loans.indexOf(p)] !== 0).map((p) => p.id);
    const own = c.deposits.filter((_, i) => game.settings.depositOffered[i]);
    set({ loanPricingLevel: Object.fromEntries(kept.map((id) => [id, 1])), loanStandardsLevel: Object.fromEntries(kept.map((id) => [id, 1])), depositRates: Object.fromEntries(own.filter((p) => p.type !== 'nib').map((p) => [p.id, 0])) });
    let turnedAway = 0;
    for (let k = 0; k < 12; k++) {
      if (k === 4) set({ depositOffered: Object.fromEntries(own.map((p) => [p.id, false])) });
      set({ orders: k < 5 ? [buy(corporate, 'htm', 200e6)] : [] });
      const turn = engine.advanceMonth(game);
      expect(game.status, `month ${String(turn.summary.month)}`).toBe('active');
      turnedAway += turn.alerts.filter((alert) => alert.kind === 'loansTurnedAway').length;
    }
    expect(turnedAway).toBeGreaterThan(0);
  });
});
