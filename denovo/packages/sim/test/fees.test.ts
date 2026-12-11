import { bankConfig, feesConfig as fees } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accrueDepositInterest,
  applyDepositFlows,
  beginDepositMonth,
  buildCatalog,
  capitalize,
  cardEconomy,
  cashBalance,
  checkBank,
  checkingAccounts,
  closePeriod,
  collectFees,
  costPerPurchase,
  createEngine,
  createPlayerBank,
  feePerAccountPerYear,
  incomeStatement,
  interchangePerPurchase,
  ledgerBalance,
  money,
  stepInterchangeCoverage,
  type GameState,
  type NewGameSetup,
  type PlayerBank,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const S = catalog.depositSegments.length;
const P = catalog.deposits.length;
const K = catalog.depositKinds.length;
const product = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
const segment = (id: string) => catalog.depositSegments.findIndex((entry) => entry.id === id);
const level = (id: string) => fees.levels.findIndex((entry) => entry.id === id);
const household = fees.families.findIndex((family) => family.id === 'household');
const business = fees.families.findIndex((family) => family.id === 'business');
const atRest = { purchasesPerCard: fees.interchange.purchasesPerCardPerMonth, prices: 1 };
const lines = () => Float64Array.from(catalog.segmentLines);

/** A bank holding deposits: `[product, segment, dollars, dollars of it that came for the rate]`. */
function funded(holdings: readonly (readonly [string, string, number, number?])[]): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  const inflow = new Float64Array(P * S);
  const rateIn = new Float64Array(P * S);
  for (const [id, who, dollars, forRate] of holdings) {
    inflow[product(id) * S + segment(who)] = $(dollars);
    rateIn[product(id) * S + segment(who)] = $(forRate ?? 0);
  }
  beginDepositMonth(catalog, bank.deposits, bank.ledger, 0, new Float64Array(P));
  applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, new Float64Array(P * S), { rateIn });
  return bank;
}
const close = (bank: PlayerBank) => {
  accrueDepositInterest(catalog, bank.deposits, bank.ledger, 0);
  closePeriod(catalog.chart, bank.ledger);
};
/** A thousand households with $9,000 each in checking and a hundred small businesses with $45,000. */
const town = () => funded([['dda_consumer', 'consumerTransaction', 5_400_000], ['checking_interest', 'consumerTransaction', 3_600_000], ['dda_business', 'smallBusiness', 4_500_000], ['mmda', 'smallBusiness', 3_000_000], ['savings', 'consumerSavings', 2_000_000]]);
const levels = (id: string) => fees.families.map(() => level(id));

describe('the checking accounts a bank’s balances come to', () => {
  it('counts an account for each average balance kept in checking, by kind of depositor', () => {
    const accounts = checkingAccounts(catalog, town().deposits, lines(), new Float64Array(S));
    expect(accounts[segment('consumerTransaction')]).toBeCloseTo(1000, 9);
    // A small business's checking account holds the average of its kind; its money market balances are other accounts.
    expect(accounts[segment('smallBusiness')]).toBeCloseTo(100, 9);
    // Savers have no checking account, and money of no county none.
    expect(accounts[segment('consumerSavings')]).toBe(0);
    expect(accounts[segment('wholesale')]).toBe(0);
  });

  it('leaves out money that came for the rate, and keeps its count as rates move money out of checking', () => {
    const shopped = funded([['checking_interest', 'consumerTransaction', 9_000_000, 2_700_000]]);
    expect(checkingAccounts(catalog, shopped.deposits, lines(), new Float64Array(S))[segment('consumerTransaction')]).toBeCloseTo(700, 9);
    // A tenth of households' checking money has moved to savings: the same accounts, each holding a tenth less.
    const moved = funded([['dda_consumer', 'consumerTransaction', 8_100_000], ['savings', 'consumerTransaction', 900_000]]);
    const shiftedLines = lines();
    const s = segment('consumerTransaction');
    const kind = (id: string) => catalog.depositKinds.indexOf(id as (typeof catalog.depositKinds)[number]);
    shiftedLines[s * K + kind('nib')] = (shiftedLines[s * K + kind('nib')] as number) * 0.9;
    shiftedLines[s * K + kind('ib_transaction')] = (shiftedLines[s * K + kind('ib_transaction')] as number) * 0.9;
    shiftedLines[s * K + kind('savings')] = 0.1;
    expect(checkingAccounts(catalog, moved.deposits, shiftedLines, new Float64Array(S))[s]).toBeCloseTo(1000, 9);
  });
});

describe('service charges and interchange', () => {
  it('charges each family at its level and earns interchange on its cards, in cash, with the books tying', () => {
    const bank = town();
    const cash = cashBalance(catalog, bank);
    collectFees(catalog, bank.fees, bank.deposits, bank.ledger, 0, levels('medium'), lines(), atRest);
    // A thousand household accounts at $25 an overdraft, once a year; a hundred businesses at $5 a month.
    expect(feePerAccountPerYear(catalog, household, level('medium'))).toBe(25);
    expect(feePerAccountPerYear(catalog, business, level('medium'))).toBe(60);
    expect(bank.fees.serviceCharges[household]).toBe($((1000 * 25) / 12));
    expect(bank.fees.serviceCharges[business]).toBe($(500));
    expect(Array.from(bank.fees.accounts)).toEqual([expect.closeTo(1000, 9), expect.closeTo(100, 9)]);
    // Three quarters of a card for each household account and half for each business's, 24 purchases a month, 52 cents each.
    expect(bank.fees.cards).toBeCloseTo(800, 9);
    expect(bank.fees.purchases).toBeCloseTo(19_200, 6);
    expect(bank.fees.interchange).toBe($(19_200 * 0.52));
    // Seventeen cents a purchase to the networks and the processor, and 7 basis points of $47 to fraud.
    expect(bank.fees.cardCosts).toBe($(19_200 * (0.17 + 0.0007 * 47)));
    expect(bank.fees.networkFees).toBe(0);
    const net = (bank.fees.serviceCharges[household] as number) + (bank.fees.serviceCharges[business] as number) + bank.fees.interchange - bank.fees.cardCosts;
    expect(cashBalance(catalog, bank) - cash).toBe(net);
    expect(-ledgerBalance(catalog, bank.ledger, catalog.roles.serviceCharges)).toBe($((1000 * 25) / 12) + $(500));
    expect(-ledgerBalance(catalog, bank.ledger, catalog.roles.interchangeIncome)).toBe(bank.fees.interchange);
    expect(ledgerBalance(catalog, bank.ledger, catalog.roles.cardCosts)).toBe(bank.fees.cardCosts);
    close(bank);
    expect(checkBank(catalog, bank)).toEqual([]);
    const income = incomeStatement(catalog.chart, bank.ledger, 0, 0).totals;
    expect(income.noninterestIncome).toBe((bank.fees.serviceCharges[household] as number) + (bank.fees.serviceCharges[business] as number) + bank.fees.interchange);
  });

  it('charges nothing at the lowest level and appendix B’s $70 an account at the highest, and no level changes what cards earn', () => {
    const charged = (id: string) => {
      const bank = town();
      collectFees(catalog, bank.fees, bank.deposits, bank.ledger, 0, levels(id), lines(), atRest);
      return bank.fees;
    };
    expect(Array.from(charged('none').serviceCharges)).toEqual([0, 0]);
    expect(charged('high').serviceCharges[household]).toBe($((1000 * 70) / 12));
    expect(charged('low').serviceCharges[household]).toBe($((1000 * 9) / 12));
    expect(charged('none').interchange).toBe(charged('high').interchange);
    // The house's level neither keeps nor costs a customer.
    for (const family of fees.families) expect(family.levels[level(fees.houseLevel)]).toMatchObject({ attrition: 1, appeal: 1 });
  });

  it('is capped for a bank whose assets were $10 billion at a year end, from the July after and until the July after one below it', () => {
    const bank = town();
    const { fees: state } = bank;
    expect(interchangePerPurchase(catalog, false, 1)).toBe(0.52);
    expect(interchangePerPurchase(catalog, true, 1)).toBeCloseTo(0.21 + 0.0005 * 47 + 0.01, 12);
    state.yearEndAssets = $(10_000_000_000);
    for (const month of [1, 2, 3, 4, 5, 6]) {
      stepInterchangeCoverage(catalog, state, month);
      expect(state.covered).toBe(false);
    }
    stepInterchangeCoverage(catalog, state, 7);
    expect(state.covered).toBe(true);
    collectFees(catalog, state, bank.deposits, bank.ledger, 0, levels('medium'), lines(), atRest);
    expect(state.interchange).toBe($(19_200 * 0.2435));
    // Back under the threshold at the next year end: covered until the July after.
    state.yearEndAssets = $(9_999_999_999);
    stepInterchangeCoverage(catalog, state, 1);
    expect(state.covered).toBe(true);
    stepInterchangeCoverage(catalog, state, 7);
    expect(state.covered).toBe(false);
  });

  it('follows consumer prices and the output gap: more is spent on a card in a boom, within its range, and a purchase and its fees rise with prices', () => {
    const bank = town();
    const { at, count } = catalog.macro.layout;
    const economy = (gap: number, prices: number) => {
      const values = new Float64Array(count);
      values[at.outputGap] = gap;
      values[at.consumerPriceIndex] = prices;
      return values;
    };
    bank.fees.priceReference = 320;
    expect(cardEconomy(catalog, bank.fees, null)).toEqual(atRest);
    expect(cardEconomy(catalog, bank.fees, economy(0, 320))).toEqual(atRest);
    const boom = cardEconomy(catalog, bank.fees, economy(0.02, 352));
    expect(boom.purchasesPerCard).toBeCloseTo(24 * Math.exp(fees.interchange.purchasesPerOutputGap * 0.02), 9);
    expect(boom.prices).toBeCloseTo(1.1, 12);
    expect(cardEconomy(catalog, bank.fees, economy(-0.5, 320)).purchasesPerCard).toBe(fees.interchange.purchasesRange.lowest);
    expect(cardEconomy(catalog, bank.fees, economy(0.5, 320)).purchasesPerCard).toBe(fees.interchange.purchasesRange.highest);
    // The networks' fee and the costs rise with prices; of the cap, only the share of the purchase does.
    expect(interchangePerPurchase(catalog, false, 1.1)).toBeCloseTo(0.572, 12);
    expect(interchangePerPurchase(catalog, true, 1.1)).toBeCloseTo(0.21 + 0.0005 * 47 * 1.1 + 0.01, 12);
    expect(costPerPurchase(catalog, 1.1)).toBeCloseTo((0.17 + 0.0007 * 47) * 1.1, 12);
  });

  it('earns in proportion to the balances it is counted on, and never less at a higher level', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 50_000_000 }), fc.integer({ min: 0, max: 50_000_000 }), fc.integer({ min: 0, max: fees.levels.length - 2 }), (households, businesses, at) => {
        const bank = funded([['dda_consumer', 'consumerTransaction', households], ['dda_business', 'smallBusiness', businesses]]);
        const charge = (levelAt: number) => {
          const copy = structuredClone(bank);
          collectFees(catalog, copy.fees, copy.deposits, copy.ledger, 0, fees.families.map(() => levelAt), lines(), atRest);
          return copy.fees;
        };
        const lower = charge(at);
        const higher = charge(at + 1);
        for (let f = 0; f < fees.families.length; f++) expect(higher.serviceCharges[f] as number).toBeGreaterThanOrEqual(lower.serviceCharges[f] as number);
        expect(lower.interchange).toBe(higher.interchange);
        expect(Math.abs(lower.interchange - (households / 9000) * 0.75 * 24 * 52 - (businesses / 45_000) * 0.5 * 24 * 52)).toBeLessThanOrEqual(1);
        expect(lower.cardCosts).toBeLessThan(lower.interchange + 1);
      }),
      { numRuns: 60 },
    );
  });
});

describe('fees in a game, with the bank in its counties’ markets', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
  const setup: NewGameSetup = { seed: 'FEES-1', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'consumer', style: 'handsOn' };
  const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1]) => {
    const game = engine.newGame(setup);
    if (patch) expect(engine.submitDecisions(game, patch).issues).toEqual([]);
    engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };
  const held = (game: GameState, id: string) => engine.deposits(game).segments.find((entry) => entry.id === id)?.balance ?? 0;
  const all = (id: string) => Object.fromEntries(fees.families.map((family) => [family.id, id]));

  it('opens at the house’s level, earns from its first month, and shows what its accounts and cards bring', () => {
    const game = engine.newGame(setup);
    expect(game.settings.feeLevels).toEqual(fees.families.map(() => level(fees.houseLevel)));
    const before = engine.deposits(game).fees;
    expect(before.families.map((family) => family.level)).toEqual(['medium', 'medium']);
    expect(before.netLastMonth).toBe(0);
    engine.advance(game, { target: { months: 12 }, stopOn: [] });
    const view = engine.deposits(game).fees;
    expect(view.levels.map((entry) => entry.id)).toEqual(['none', 'low', 'medium', 'high']);
    const [households, businesses] = view.families;
    expect(households?.accounts).toBeGreaterThan(0);
    expect(businesses?.accounts).toBeGreaterThan(0);
    expect(households?.byLevel.map((entry) => entry.perAccountPerYear)).toEqual([0, 9, 25, 70]);
    expect(households?.chargedLastMonth).toBeCloseTo(((households?.accounts ?? 0) * 25) / 12, -1);
    expect(view.interchange.covered).toBe(false);
    expect(view.interchange.earnedLastMonth).toBeGreaterThan(view.interchange.costLastMonth);
    expect(view.netLastMonth).toBeCloseTo((households?.chargedLastMonth ?? 0) + (businesses?.chargedLastMonth ?? 0) + view.interchange.earnedLastMonth - view.interchange.costLastMonth, 6);
    // A purchase earns a little more than 52 cents once prices have risen.
    expect(view.interchange.earnedPerPurchase).toBeGreaterThanOrEqual(0.52);
    expect(view.interchange.earnedPerPurchase).toBeLessThan(0.6);
  });

  it('keeps fewer of the customers it charges more, and more of those it charges nothing', () => {
    const medium = played(36);
    const high = played(36, { feeLevels: all('high') });
    const none = played(36, { feeLevels: all('none') });
    for (const who of ['consumerTransaction', 'smallBusiness']) {
      expect(held(high, who)).toBeLessThan(held(medium, who) * 0.95);
      expect(held(none, who)).toBeGreaterThan(held(medium, who) * 1.03);
    }
    // Savers belong to no family: what the bank charges on checking moves them only as the same households hold both (their relationships and what is sold to them: Phase 7 stage 3), within a few points.
    expect(Math.abs(held(high, 'consumerSavings') / held(medium, 'consumerSavings') - 1)).toBeLessThan(0.03);
    const charged = (game: GameState) => engine.deposits(game).fees.families.reduce((sum, family) => sum + family.chargedLastMonth, 0);
    expect(charged(none)).toBe(0);
    expect(charged(high)).toBeGreaterThan(charged(medium) * 1.5);
    // Free accounts still carry cards: more accounts, more interchange.
    expect(engine.deposits(none).fees.interchange.earnedLastMonth).toBeGreaterThan(engine.deposits(medium).fees.interchange.earnedLastMonth);
  });

  it('checks a level, lists the change, and leaves a department head the house’s level', () => {
    const game = engine.newGame(setup);
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
    expect(refused({ feeLevels: { household: 'steep' } })).toEqual(['feeLevels.household: unknown']);
    expect(refused({ feeLevels: { savers: 'high' } })).toEqual(['feeLevels.savers: unknown']);
    engine.advanceMonth(game);
    expect(engine.submitDecisions(game, { feeLevels: { household: 'high' } }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    expect(turn.changes).toContainEqual(expect.objectContaining({ area: 'depositPricing', mode: 'manual', control: 'feeLevel.household', from: 'medium', to: 'high', unit: 'text' }));
    expect(game.decisions?.feeLevels).toEqual([level('high'), level('medium')]);
    // Handed to a department head, fees go back to the house's; taken back, they start from there.
    expect(engine.submitDecisions(game, { modes: { depositPricing: 'delegated' } }).ok).toBe(true);
    const handed = engine.advanceMonth(game);
    expect(handed.changes).toContainEqual(expect.objectContaining({ mode: 'delegated', control: 'feeLevel.household', from: 'high', to: 'medium' }));
    expect(engine.deposits(game).fees.families[household]).toMatchObject({ level: 'high', levelInForce: 'medium' });
    expect(engine.submitDecisions(game, { modes: { depositPricing: 'manual' } }).ok).toBe(true);
    expect(game.settings.feeLevels).toEqual(fees.families.map(() => level('medium')));
  });

  it('tells the player in the month the cap on interchange first covers the bank, and not after', () => {
    const game = played(11);
    // A bank whose assets were over the threshold last December 31 is covered from July.
    game.bank.fees.yearEndAssets = $(12_000_000_000);
    const told: string[] = [];
    for (let month = 0; month < 3; month++) {
      engine.advanceMonth(game);
      told.push(...game.alerts.filter((alert) => alert.kind === 'interchangeCapped').map((alert) => `${alert.month}:${alert.amount ?? 0}`));
    }
    expect(game.bank.fees.covered).toBe(true);
    // Eleven months played, the twelfth is June 2027 and the thirteenth July.
    expect(told).toEqual([`12:${$(12_000_000_000)}`]);
  });

  it('is part of the forecast, and of a save', () => {
    const game = played(18, { feeLevels: { household: 'high', business: 'low' } });
    const opened = engine.load(engine.save(game));
    expect(engine.hash(opened)).toBe(engine.hash(game));
    expect(opened.bank.fees).toEqual(game.bank.fees);
    // What a forecast earns in its first month is what the game then earns, but for what is random in the month.
    const ahead = engine.forecast(game, { months: 1 }).months[0];
    engine.advanceMonth(game);
    expect(Math.abs((ahead?.deposits ?? 0) / (game.summaries.at(-1)?.deposits ?? 1) - 1)).toBeLessThan(0.02);
    const cheaper = engine.load(engine.save(game));
    expect(engine.submitDecisions(cheaper, { feeLevels: all('none') }).ok).toBe(true);
    const income = (state: GameState) => engine.forecast(state, { months: 12 }).months.reduce((sum, month) => sum + month.pretaxIncome, 0);
    expect(income(cheaper)).toBeLessThan(income(game));
  });
});
