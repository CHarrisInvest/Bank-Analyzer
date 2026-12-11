/**
 * Customers (11_customers_satisfaction_marketing.md §1, §1.1; OWNER_DECISIONS.md 7.P3): counted from
 * balances, worked by hand; won, lost and sold to as the flows say; what relationships do to
 * attrition and to a rate gap; the money customers bring drawn by the bank's pull in a county,
 * deposits and loans; a business borrower's deposit relationship; and in a game, customers kept in a
 * save, the stand-in's attrition slowed and the view's counties adding up to its kinds.
 */
import { bankConfig, CUSTOMER_KINDS, HOLDINGS, marketDynamicsConfig, type CustomerKind, type Holding } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  applyDepositFlows,
  beginDepositMonth,
  buildCatalog,
  closePeriod,
  createCustomersState,
  createEngine,
  customersStateProblem,
  customerTerms,
  DEPOSIT_MARKET,
  DM,
  guestDepositGain,
  guestDepositPull,
  guestLending,
  guestLoanPull,
  holdersOf,
  LMK,
  LOAN_MARKET,
  marketRatesFromMacro,
  money,
  primaryCardSpending,
  recordCustomers,
  relationshipEffects,
  segmentTerms,
  plainDepositTerms,
  type GameState,
  type NewGameSetup,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const config = bankConfig.customers;
const S = catalog.depositSegments.length;
const H = HOLDINGS.length;
const kind = (id: CustomerKind) => CUSTOMER_KINDS.indexOf(id);
const holding = (id: Holding) => HOLDINGS.indexOf(id);
const product = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
const loan = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const segment = (id: string) => catalog.depositSegments.findIndex((entry) => entry.id === id);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'CUST-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, style: 'handsOn' };
const engine = createEngine(bankConfig, { checkInvariants: true });
const fresh = () => engine.newGame(setup);
/** A game's deposits put on its books: `[product, segment, dollars]`. */
function deposit(state: GameState, holdings: readonly (readonly [string, string, number])[]): Float64Array {
  const inflow = new Float64Array(catalog.deposits.length * S);
  for (const [id, who, dollars] of holdings) inflow[product(id) * S + segment(who)] = $(dollars);
  beginDepositMonth(catalog, state.bank.deposits, state.bank.ledger, 0, new Float64Array(catalog.deposits.length));
  applyDepositFlows(catalog, state.bank.deposits, state.bank.ledger, 0, inflow, new Float64Array(catalog.deposits.length * S));
  return inflow;
}

describe('customers counted from balances', () => {
  it('counts each kind of account at its segment’s average balance and each loan at a typical loan, so many to a holder', () => {
    const state = fresh();
    deposit(state, [['dda_consumer', 'consumerTransaction', 900_000], ['savings', 'consumerSavings', 1_500_000], ['dda_business', 'smallBusiness', 450_000]]);
    const loans = new Float64Array(catalog.loans.length);
    loans[loan('auto_direct')] = $(1_800_000);
    loans[loan('ci_term')] = $(2_500_000);
    const held = holdersOf(catalog, state.bank.deposits, loans, 1);
    const at = (who: CustomerKind, what: Holding) => held[kind(who) * H + holding(what)] as number;
    // $900,000 of household checking at $9,000 an account, 1.1 accounts to a holder.
    expect(at('households', 'checking')).toBeCloseTo(900_000 / 9_000 / config.accountsPerHolder.checking, 9);
    expect(at('households', 'savings')).toBeCloseTo(1_500_000 / 15_000 / config.accountsPerHolder.savings, 9);
    expect(at('smallBusinesses', 'checking')).toBeCloseTo(450_000 / 45_000 / config.accountsPerHolder.checking, 9);
    // Auto loans are households', business term loans larger businesses'.
    expect(at('households', 'consumer')).toBeCloseTo(1_800_000 / config.averageLoan.consumer / config.accountsPerHolder.consumer, 9);
    expect(at('commercial', 'commercial')).toBeCloseTo(2_500_000 / config.averageLoan.commercial / config.accountsPerHolder.commercial, 9);
    // Prices since opening: the same balances in dearer dollars are fewer accounts.
    expect(holdersOf(catalog, state.bank.deposits, loans, 1.25)[kind('households') * H + holding('checking')]).toBeCloseTo(at('households', 'checking') / 1.25, 9);
  });

  it('wins customers with new money at their products at opening, loses them with all they hold, and sells the rest more', () => {
    const state = fresh();
    state.staff.headcount.fill(10);
    const inflow = deposit(state, [['dda_consumer', 'consumerTransaction', 900_000], ['savings', 'consumerSavings', 600_000]]);
    const closed = new Float64Array(catalog.loans.length);
    const decided = state.settings;
    recordCustomers(catalog, state, decided, { inflow, closed, prices: 1 });
    const c = kind('households');
    const customers = state.customers;
    const checking = 900_000 / 9_000 / config.accountsPerHolder.checking;
    const savings = 600_000 / 15_000 / config.accountsPerHolder.savings;
    const opening = config.kinds.households.atOpening;
    // Every new account came with a new customer, at the products a new customer opens with.
    expect(customers.won[c]).toBeCloseTo((checking + savings) / opening, 9);
    expect(customers.products[c]).toBeCloseTo(opening, 12);
    expect(customers.count[c]).toBeCloseTo(Math.max(checking, (checking + savings) / opening), 9);
    expect(customers.lost[c]).toBe(0);
    // Sold for the coming month: those who lack a product the bank offers them, at the kind's pace and the bank's capacity to sell.
    const lacking = (customers.count[c] as number) - savings;
    expect(customers.sold[c * H + holding('savings')]).toBeCloseTo(lacking * config.kinds.households.crossSell.savings * (customers.capacity[c] as number), 9);
    expect(customers.capacity[c]).toBe(config.capacity.highest);
    // What they will bring: the accounts sold at the segment's average balance.
    const toSavings = (customers.sold[c * H + holding('savings')] as number) * config.accountsPerHolder.savings * 15_000;
    expect(customers.bringDeposits[segment('consumerSavings')]).toBeCloseTo(toSavings, 6);
    // Nothing is sold of what the bank does not offer them: a household of the stand-in borrows no home equity line here.
    expect(customers.sold[c * H + holding('cre')]).toBe(0);
    // The next month half the savings close, and nothing new comes: the customers who left take their products with them.
    const before = customers.count[c] as number;
    const out = new Float64Array(catalog.deposits.length * S);
    out[product('savings') * S + segment('consumerSavings')] = $(300_000);
    closePeriod(catalog.chart, state.bank.ledger);
    beginDepositMonth(catalog, state.bank.deposits, state.bank.ledger, 1, new Float64Array(catalog.deposits.length));
    applyDepositFlows(catalog, state.bank.deposits, state.bank.ledger, 1, new Float64Array(catalog.deposits.length * S), out);
    recordCustomers(catalog, state, decided, { inflow: new Float64Array(catalog.deposits.length * S), closed, prices: 1 });
    expect(customers.won[c]).toBe(0);
    expect(customers.lost[c]).toBeCloseTo(savings / 2 / opening, 9);
    expect(customers.products[c]).toBeCloseTo(opening, 12);
    // As many customers as hold what most of them hold, at least: here its checking accounts.
    expect(customers.count[c]).toBeCloseTo(Math.max(checking, (checking + savings / 2) / opening), 9);
    expect(customers.count[c]).toBeLessThanOrEqual(before);
    expect(Array.from(customers.lostYear).reduce((a, b) => a + b, 0)).toBeCloseTo(customers.lost[c] as number, 12);
  });

  it('brings a business borrower’s checking money where its terms require a deposit relationship', () => {
    const state = fresh();
    const terms = state.settings.loanTerms;
    const at = catalog.terms.findIndex((term) => term.id === 'depositRelationship');
    const compensating = bankConfig.funnel.terms[at]?.options.findIndex((option) => option.id === 'compensating') ?? -1;
    const p = loan('ci_term');
    expect(catalog.terms[at]?.applies[p]).toBe(true);
    expect(catalog.terms[at]?.applies[loan('auto_direct')]).toBe(false);
    const chosen = Float64Array.from(terms);
    chosen[p * catalog.terms.length + at] = compensating;
    const closed = new Float64Array(catalog.loans.length);
    closed[p] = $(1_000_000);
    recordCustomers(catalog, state, { ...state.settings, loanTerms: Array.from(chosen) }, { inflow: new Float64Array(catalog.deposits.length * S), closed, prices: 1 });
    // A larger business's checking money: 15% of what it borrowed, and an account for each loan.
    expect(state.customers.bringDeposits[segment('commercial')]).toBeCloseTo(150_000, 6);
    // Its accounts are counted as every account is, at the segment's average balance, and are sold to a customer the bank already has.
    expect(state.customers.sold[kind('commercial') * H + holding('checking')]).toBeGreaterThanOrEqual(150_000 / 1_200_000 / config.accountsPerHolder.checking - 1e-12);
  });
});

describe('what relationships do', () => {
  it('slows attrition and softens a rate gap where customers hold more than the reference, within the bounds', () => {
    const customers = createCustomersState(catalog);
    const c = kind('households');
    // No customers yet: nothing changes.
    expect(relationshipEffects(catalog, customers, c)).toEqual({ attrition: 1, sensitivity: 1 });
    const r = config.relationship;
    customers.count[c] = 100;
    customers.products[c] = r.reference;
    customers.primary[c] = r.primaryReference;
    expect(relationshipEffects(catalog, customers, c).attrition).toBeCloseTo(1, 12);
    customers.products[c] = 2 * r.reference;
    // The engine's powers are its own (core/dmath.ts): set beside the platform's to twelve places.
    const doubled = relationshipEffects(catalog, customers, c);
    expect(doubled.attrition).toBeCloseTo(Math.max(r.lowest, 2 ** -r.attrition), 12);
    expect(doubled.sensitivity).toBeCloseTo(Math.max(r.lowest, 2 ** -r.sensitivity), 12);
    customers.products[c] = 1;
    customers.primary[c] = 0;
    expect(relationshipEffects(catalog, customers, c).attrition).toBe(r.highest);
    // Customers for whom the bank is primary spend more on its cards.
    customers.primary[c] = r.primaryReference;
    expect(primaryCardSpending(catalog, customers)).toBeCloseTo(1, 12);
    customers.primary[c] = r.primaryReference + 0.2;
    expect(primaryCardSpending(catalog, customers)).toBeCloseTo(1 + r.primaryInterchange * 0.2, 12);
  });

  it('reaches the clearing’s terms for each segment', () => {
    const state = fresh();
    const customers = state.customers;
    const c = kind('households');
    customers.count[c] = 100;
    customers.products[c] = 1;
    customers.primary[c] = 0.4;
    customers.bringDeposits[segment('consumerSavings')] = 50_000;
    const weights = new Float64Array(catalog.deposits.length).fill(1);
    const plain = segmentTerms(catalog, state.bank.deposits, plainDepositTerms(catalog), weights, []);
    const before = plain.map((entry) => entry.attrition);
    // Outside the county markets nothing is drawn.
    const told = customerTerms(catalog, customers, plain, null);
    const savers = segment('consumerSavings');
    expect(told[savers]?.attrition).toBeCloseTo((before[savers] as number) * relationshipEffects(catalog, customers, c).attrition, 12);
    expect(told[savers]?.sensitivity).toBe(relationshipEffects(catalog, customers, c).sensitivity);
    expect(told[savers]?.bring).toBe(0);
    // In them, what customers bring is drawn as the bank's balances across its counties stand.
    const guest = { counties: [3, 7], deposits: new Array<number>(2 * catalog.marketSegments).fill(0) } as unknown as Parameters<typeof customerTerms>[3];
    (guest as { deposits: number[] }).deposits[savers] = 1e6;
    (guest as { deposits: number[] }).deposits[catalog.marketSegments + savers] = 3e6;
    const inMarkets = customerTerms(catalog, customers, segmentTerms(catalog, state.bank.deposits, plainDepositTerms(catalog), weights, []), guest);
    expect(inMarkets[savers]).toMatchObject({ bring: 50_000, bringBase: 4e6 });
  });
});

describe('what customers bring, in a county', () => {
  it('draws the money they bring from what is in motion, at the market’s price, and no more than half of it', () => {
    const dynamics = marketDynamicsConfig;
    const faced = new Array<number>(DEPOSIT_MARKET.length).fill(0);
    faced[DM.moving] = 10e6;
    faced[DM.pulls] = 400e6;
    faced[DM.total] = 400e6;
    faced[DM.branchHeld] = 300e6;
    faced[DM.presence] = 3;
    faced[DM.localRate] = 0.02;
    faced[DM.dispersion] = 0.01;
    const plain = { rateShare: 0, attrition: 1, matched: 0, newMoney: 0, appeal: 1 };
    const gain = (terms: Parameters<typeof guestDepositPull>[8]) => {
      const own = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 50e6, 0.02, 1, 300e6, terms);
      return guestDepositGain(faced, 0, 50e6, own);
    };
    const base = gain(plain);
    // A quarter of the bank's balances in the segment are in this county: a quarter of what its customers bring is drawn here.
    expect(gain({ ...plain, bring: 400_000, bringBase: 200e6 }) - base).toBeCloseTo(100_000, 0);
    // Paid over the market, it comes for the rate in the same share as the rest, and more of it comes.
    const own = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 50e6, 0.025, 1, 300e6, { ...plain, bring: 400_000, bringBase: 200e6 });
    expect(own.drawn).toBe(guestDepositPull(dynamics, 'consumerSavings', faced, 0, 50e6, 0.025, 1, 300e6, plain).drawn);
    expect(guestDepositGain(faced, 0, 50e6, own) - guestDepositGain(faced, 0, 50e6, guestDepositPull(dynamics, 'consumerSavings', faced, 0, 50e6, 0.025, 1, 300e6, plain))).toBeGreaterThan(100_000);
    // Never more than half of what moves: what left the county's holders, and the bank's own leaving.
    const lost = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 50e6, 0.02, 1, 300e6, plain).lost;
    expect(gain({ ...plain, bring: 1e12, bringBase: 50e6 })).toBeCloseTo(0.5 * (10e6 + lost), 0);
  });

  it('asks the bank for the loans its customers want, as its price stands to the market’s', () => {
    const dynamics = marketDynamicsConfig;
    const faced = new Array<number>(LOAN_MARKET.length).fill(0);
    faced[LMK.demand] = 8e6;
    faced[LMK.pulls] = 50e6;
    faced[LMK.stock] = 500e6;
    faced[LMK.localStock] = 400e6;
    faced[LMK.presence] = 3;
    faced[LMK.turnover] = 1.2;
    const asked = (posture: number, bring: number) => guestLending(faced, 0, 10e6, guestLoanPull(dynamics, faced, 0, 10e6, posture, 1, 0, 400e6, bring));
    expect(asked(0, 100_000) - asked(0, 0)).toBeCloseTo(100_000, 0);
    // Priced a dispersion over the market, fewer of them take it.
    const over = asked(1, 100_000) - asked(1, 0);
    expect(over).toBeLessThan(100_000);
    expect(over).toBeCloseTo(100_000 * Math.exp(-dynamics.loans.priceSensitivity), -2);
  });
});

describe('customers in a game', () => {
  it('grows with the bank, is kept in a save, and slows the stand-in’s attrition by the relationships', () => {
    const state = fresh();
    for (let i = 0; i < 18; i++) engine.advanceMonth(state);
    const view = engine.customers(state);
    const households = view.kinds.find((entry) => entry.id === 'households');
    expect(households?.customers).toBeGreaterThan(100);
    expect(households?.productsEach).toBeGreaterThanOrEqual(1);
    expect(households?.wonYear).toBeGreaterThan(0);
    expect(households?.valueEach).not.toBeNull();
    // Outside the county markets there are no counties to split them over, and nothing is drawn.
    expect(view.counties).toBeNull();
    const reopened = engine.load(engine.save(state));
    expect(reopened.customers).toEqual(state.customers);
    expect(customersStateProblem(catalog, { ...state.customers, holders: new Float64Array(3) })).toMatch(/another shape/);
    expect(customersStateProblem(catalog, undefined)).toMatch(/no record/);
    engine.advance(state, { target: { months: 3 }, stopOn: [] });
    engine.advance(reopened, { target: { months: 3 }, stopOn: [] });
    expect(engine.hash(reopened)).toBe(engine.hash(state));
  });

  it('counts the bank’s customers by county in the county markets, beside the other banks’', () => {
    const among = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
    // The engine with the starting data takes its rates from it.
    const game = among.newGame({ seed: setup.seed, bankName: setup.bankName, homeState: 'CA', commonStock: setup.commonStock, surplus: setup.surplus, preOpeningCosts: setup.preOpeningCosts, style: 'handsOn', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000 });
    game.plan = null; // A test of customers: the de novo plan's gates are enforcement.test.ts's.
    for (let i = 0; i < 12; i++) among.advanceMonth(game);
    const view = among.customers(game);
    expect(view.counties).not.toBeNull();
    const counties = view.counties ?? [];
    CUSTOMER_KINDS.forEach((_, c) => {
      const split = counties.reduce((total, county) => total + (county.customers[c] as number), 0);
      const deposits = view.kinds[c]?.holdings.slice(0, 3).reduce((total, entry) => total + entry.holders, 0) ?? 0;
      if (deposits > 0) expect(split).toBeCloseTo(view.kinds[c]?.customers ?? 0, 6);
    });
    expect(counties[0]?.others[kind('households')]).toBeGreaterThan(counties[0]?.customers[kind('households')] ?? 0);
    // What its customers bring is drawn through its pull: the markets still tie (the invariants ran every month).
    expect(view.bring.deposits.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });
});
