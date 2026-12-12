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
  accountCharges,
  atmReimbursedPerAccount,
  chargeLeft,
  featureCost,
  incomeStatement,
  presetSchedule,
  shareUnder,
  interchangePerPurchase,
  ledgerBalance,
  money,
  normalCdf,
  stepInterchangeCoverage,
  type FeeMonth,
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
const preset = (id: string) => fees.presets.findIndex((entry) => entry.id === id);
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
/** Every family at a preset. */
const schedules = (id: string) => fees.families.map((_, f) => presetSchedule(catalog, f, preset(id)));
/** A month's fees on the schedules given, the economy at rest, the federal funds rate at 3.63%, nobody primary and nothing new. */
const month = (on: FeeMonth['schedules'], more: Partial<FeeMonth> = {}): FeeMonth => ({ schedules: on, features: fees.features.map(() => false), lines: lines(), economy: atRest, policyRate: 0.0363, primary: new Float64Array(S), newChecking: new Float64Array(S), users: 0, growth: 1, ...more });
const RATE = 0.0363;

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
  it('charges each family on its schedule and earns interchange on its cards, in cash, with the books tying', () => {
    const bank = town();
    const cash = cashBalance(catalog, bank);
    collectFees(catalog, bank.fees, bank.deposits, bank.ledger, 0, month(schedules('medium')));
    // A household's account at Medium: 2.4 overdrafts a year, 85% within the $500 limit, 65% over the $25 de minimis, 85% under a cap of three a day, at $25.
    const household$ = accountCharges(catalog, segment('consumerTransaction'), household, presetSchedule(catalog, household, preset('medium')), { policyRate: RATE, primary: 0, prices: 1 });
    expect(household$.overdraft).toBeCloseTo(2.4 * 0.85 * 0.65 * 0.85 * 25, 9);
    expect(household$.total).toBe(household$.overdraft);
    const business$ = accountCharges(catalog, segment('smallBusiness'), business, presetSchedule(catalog, business, preset('medium')), { policyRate: RATE, primary: 0, prices: 1 });
    expect(bank.fees.serviceCharges[household]).toBe(Math.round((1000 * household$.total * 100) / 12));
    expect(bank.fees.serviceCharges[business]).toBe(Math.round((100 * business$.total * 100) / 12));
    expect(Array.from(bank.fees.accounts)).toEqual([expect.closeTo(1000, 9), expect.closeTo(100, 9)]);
    // Three quarters of a card for each household account and half for each business's, 24 purchases a month, 52 cents each.
    expect(bank.fees.cards).toBeCloseTo(800, 9);
    expect(bank.fees.purchases).toBeCloseTo(19_200, 6);
    expect(bank.fees.interchange).toBe($(19_200 * 0.52));
    // Seventeen cents a purchase to the networks and the processor, and 7 basis points of $47 to fraud.
    expect(bank.fees.cardCosts).toBe($(19_200 * (0.17 + 0.0007 * 47)));
    expect(bank.fees.networkFees).toBe(0);
    expect([bank.fees.reimbursed, bank.fees.bonuses, bank.fees.features]).toEqual([0, 0, 0]);
    const net = (bank.fees.serviceCharges[household] as number) + (bank.fees.serviceCharges[business] as number) + bank.fees.interchange - bank.fees.cardCosts;
    expect(cashBalance(catalog, bank) - cash).toBe(net);
    expect(-ledgerBalance(catalog, bank.ledger, catalog.roles.serviceCharges)).toBe((bank.fees.serviceCharges[household] as number) + (bank.fees.serviceCharges[business] as number));
    expect(-ledgerBalance(catalog, bank.ledger, catalog.roles.interchangeIncome)).toBe(bank.fees.interchange);
    expect(ledgerBalance(catalog, bank.ledger, catalog.roles.cardCosts)).toBe(bank.fees.cardCosts);
    close(bank);
    expect(checkBank(catalog, bank)).toEqual([]);
    const income = incomeStatement(catalog.chart, bank.ledger, 0, 0).totals;
    expect(income.noninterestIncome).toBe((bank.fees.serviceCharges[household] as number) + (bank.fees.serviceCharges[business] as number) + bank.fees.interchange);
  });

  it('charges nothing at None, and a household’s account about $9, $28 and $85 a year from Low to High, and no preset changes what cards earn', () => {
    // Customers primary at the reference share: High's monthly charge is waived for them.
    const primary = new Float64Array(S).fill(bankConfig.customers.relationship.primaryReference);
    const charged = (id: string) => {
      const bank = town();
      collectFees(catalog, bank.fees, bank.deposits, bank.ledger, 0, month(schedules(id), { primary }));
      return bank.fees;
    };
    expect(Array.from(charged('none').serviceCharges)).toEqual([0, 0]);
    const perAccount = (id: string) => ((charged(id).serviceCharges[household] as number) * 12) / 1000 / 100;
    expect(perAccount('low')).toBeCloseTo(9.45, 1);
    expect(perAccount('medium')).toBeCloseTo(28.2, 1);
    expect(perAccount('high')).toBeCloseTo(84.5, 0);
    expect(charged('none').interchange).toBe(charged('high').interchange);
  });

  it('waives a monthly charge over a balance as the accounts’ balances spread, and for primary customers by relationship', () => {
    const s = segment('consumerTransaction');
    const { averageBalance, balanceSigma } = catalog.depositSegments[s] ?? { averageBalance: 0, balanceSigma: 0 };
    const base = { ...presetSchedule(catalog, household, preset('none')), maintenanceFee: 10 };
    const at = (schedule: typeof base, primary: number) => accountCharges(catalog, s, household, schedule, { policyRate: RATE, primary, prices: 1 }).maintenance;
    expect(at(base, 0.4)).toBe(120);
    // Under a lognormal of the kind's spread, the share under $1,500: what pays.
    const under = shareUnder(1500, averageBalance, balanceSigma);
    expect(under).toBeGreaterThan(0.2);
    expect(under).toBeLessThan(0.5);
    expect(at({ ...base, waiver: 'balance', waiverBalance: 1500 }, 0.4)).toBeCloseTo(120 * under, 9);
    expect(at({ ...base, waiver: 'relationship' }, 0.4)).toBeCloseTo(120 * 0.6, 9);
    expect(at({ ...base, waiver: 'either', waiverBalance: 1500 }, 0.4)).toBeCloseTo(120 * 0.6 * under, 9);
    // Prices rise and balances with them: fewer accounts sit under the same dollar threshold.
    expect(accountCharges(catalog, s, household, { ...base, waiver: 'balance', waiverBalance: 1500 }, { policyRate: RATE, primary: 0, prices: 1.2 }).maintenance).toBeLessThan(120 * under);
  });

  it('sets a business’s earnings credit against its analysis charges as their balances spread, more as rates rise', () => {
    // E[max(0, K - X)] for a lognormal X, against a sum over its quantiles.
    const numeric = (charge: number, mean: number, sigma: number) => {
      let sum = 0;
      const n = 20_000;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        // The inverse of the normal, by bisection on the engine's own.
        let lo = -9;
        let hi = 9;
        for (let k = 0; k < 60; k++) {
          const mid = (lo + hi) / 2;
          if (normalCdf(mid) < u) lo = mid;
          else hi = mid;
        }
        const x = mean * Math.exp(sigma * lo - (sigma * sigma) / 2);
        sum += Math.max(0, charge - x);
      }
      return sum / n;
    };
    for (const [charge, mean, sigma] of [[8, 38, 1.8], [64, 1450, 0.95], [16, 5, 1.2]] as const) expect(chargeLeft(charge, mean, sigma)).toBeCloseTo(numeric(charge, mean, sigma), 1);
    expect(chargeLeft(10, 0, 1)).toBe(10);
    expect(chargeLeft(0, 50, 1)).toBe(0);
    expect(chargeLeft(10, 4, 0)).toBe(6);
    const s = segment('smallBusiness');
    const schedule = { ...presetSchedule(catalog, business, preset('none')), analysisFee: 20, earningsCredit: 0.5 };
    const at = (policyRate: number) => accountCharges(catalog, s, business, schedule, { policyRate, primary: 0, prices: 1 }).analysis;
    expect(at(0)).toBe(240);
    expect(at(0.02)).toBeLessThan(at(0.01));
    expect(at(0.05)).toBeLessThan(at(0.02));
    // A larger business uses eight times the services, and keeps far more in checking.
    expect(accountCharges(catalog, segment('commercial'), business, schedule, { policyRate: 0, primary: 0, prices: 1 }).analysis).toBe(240 * 8);
  });

  it('reimburses ATM fees up to its limit as an exponential spread of what users are charged, and pays opening bonuses and features, each to its expense line', () => {
    const mean = fees.atm.feesPerUser;
    const atm = (limit: number) => atmReimbursedPerAccount(catalog, { ...presetSchedule(catalog, household, preset('none')), atmReimbursement: limit }, 1);
    expect(atm(0)).toBe(0);
    expect(atm(10)).toBeCloseTo(fees.atm.users * mean * (1 - Math.exp(-10 / mean)), 9);
    expect(atm(fees.atm.unlimited)).toBeCloseTo(fees.atm.users * mean, 12);
    const bank = town();
    const generous = schedules('none').map((schedule, f) => (f === household ? { ...schedule, atmReimbursement: 25, openingBonus: 200 } : schedule));
    const newChecking = new Float64Array(S);
    newChecking[segment('consumerTransaction')] = $(90_000);
    const bought = fees.features.map((_, i) => i === 0);
    collectFees(catalog, bank.fees, bank.deposits, bank.ledger, 0, month(generous, { newChecking, features: bought, users: 5000, growth: 1 }));
    expect(bank.fees.reimbursed).toBe(Math.round(1000 * atm(25) * 100));
    // $90,000 come into checking: ten accounts at $9,000, 60% of them earning $200.
    expect(bank.fees.opened[household]).toBeCloseTo(10, 9);
    expect(bank.fees.bonuses).toBe($(10 * 0.6 * 200));
    expect(bank.fees.features).toBe(Math.round(featureCost(catalog, bought, 5000, 1) * 100));
    const account = (line: string) => bankConfig.opex.lines.find((entry) => entry.id === line)?.account ?? '';
    expect(ledgerBalance(catalog, bank.ledger, account('other'))).toBe(bank.fees.reimbursed);
    expect(ledgerBalance(catalog, bank.ledger, account('marketing'))).toBe(bank.fees.bonuses);
    expect(ledgerBalance(catalog, bank.ledger, account('dataProcessing'))).toBe(bank.fees.features);
    close(bank);
    expect(checkBank(catalog, bank)).toEqual([]);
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
    collectFees(catalog, state, bank.deposits, bank.ledger, 0, month(schedules('medium')));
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

  it('earns in proportion to the balances it is counted on, and never less at a higher preset', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 50_000_000 }), fc.integer({ min: 0, max: 50_000_000 }), fc.integer({ min: 0, max: fees.presets.length - 2 }), fc.double({ min: 0, max: 0.08, noNaN: true }), (households, businesses, at, policyRate) => {
        const bank = funded([['dda_consumer', 'consumerTransaction', households], ['dda_business', 'smallBusiness', businesses]]);
        const charge = (presetAt: number) => {
          const copy = structuredClone(bank);
          collectFees(catalog, copy.fees, copy.deposits, copy.ledger, 0, month(fees.families.map((_, f) => presetSchedule(catalog, f, presetAt)), { policyRate }));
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

  it('opens a consumer bank at Low, earns from its first month, and shows what its accounts and cards bring', () => {
    const game = engine.newGame(setup);
    expect(game.settings.feeSchedules).toEqual(schedules('low'));
    expect(engine.newGame({ ...setup, businessModel: 'commercial' }).settings.feeSchedules).toEqual(schedules('medium'));
    const before = engine.deposits(game).fees;
    expect(before.families.map((family) => family.preset)).toEqual(['low', 'low']);
    expect(before.netLastMonth).toBe(0);
    engine.advance(game, { target: { months: 12 }, stopOn: [] });
    const view = engine.deposits(game).fees;
    expect(view.presets.map((entry) => entry.id)).toEqual(['none', 'low', 'medium', 'high']);
    const [households, businesses] = view.families;
    expect(households?.accounts).toBeGreaterThan(0);
    expect(businesses?.accounts).toBeGreaterThan(0);
    expect(households?.byPreset.map((entry) => Math.round(entry.perAccountPerYear))).toEqual([0, 9, 28, 84]);
    // Fees under the market's please customers and draw them; over it, the reverse.
    expect(households?.byPreset.map((entry) => entry.satisfaction > 0)).toEqual([true, true, false, false]);
    expect(households?.byPreset[3]?.satisfaction).toBeLessThan(-3);
    expect(households?.byPreset[2]?.appeal).toBeCloseTo(1, 12);
    expect(households?.chargedLastMonth).toBeCloseTo(((households?.accounts ?? 0) * (households?.effect.perAccountPerYear ?? 0)) / 12, -1);
    expect(view.interchange.covered).toBe(false);
    expect(view.interchange.earnedLastMonth).toBeGreaterThan(view.interchange.costLastMonth);
    expect(view.netLastMonth).toBeCloseTo((households?.chargedLastMonth ?? 0) + (businesses?.chargedLastMonth ?? 0) + view.interchange.earnedLastMonth - view.interchange.costLastMonth, 6);
    // A purchase earns a little more than 52 cents once prices have risen.
    expect(view.interchange.earnedPerPurchase).toBeGreaterThanOrEqual(0.52);
    expect(view.interchange.earnedPerPurchase).toBeLessThan(0.6);
  });

  it('keeps fewer of the customers it charges more, and more of those it charges nothing', () => {
    const medium = played(36, { feeLevels: all('medium') });
    const high = played(36, { feeLevels: all('high') });
    const none = played(36, { feeLevels: all('none') });
    for (const who of ['consumerTransaction', 'smallBusiness']) {
      expect(held(high, who)).toBeLessThan(held(medium, who) * 0.95);
      expect(held(none, who)).toBeGreaterThan(held(medium, who) * 1.03);
    }
    // Savers belong to no family, but they are the same households: what checking costs them moves how satisfied they are, and so their savings too (11 §2.3).
    expect(held(high, 'consumerSavings')).toBeLessThan(held(medium, 'consumerSavings'));
    expect(held(none, 'consumerSavings')).toBeGreaterThan(held(medium, 'consumerSavings'));
    expect(engine.satisfaction(high).scores[0]?.score).toBeLessThan(engine.satisfaction(medium).scores[0]?.score ?? 0);
    const charged = (game: GameState) => engine.deposits(game).fees.families.reduce((sum, family) => sum + family.chargedLastMonth, 0);
    expect(charged(none)).toBe(0);
    expect(charged(high)).toBeGreaterThan(charged(medium) * 1.5);
    // Free accounts still carry cards: more accounts, more interchange.
    expect(engine.deposits(none).fees.interchange.earnedLastMonth).toBeGreaterThan(engine.deposits(medium).fees.interchange.earnedLastMonth);
  });

  it('checks a preset and each control, lists the change under fees, and keeps fees apart from deposit pricing', () => {
    const game = engine.newGame(setup);
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
    expect(refused({ feeLevels: { household: 'steep' } })).toEqual(['feeLevels.household: unknown']);
    expect(refused({ feeLevels: { savers: 'high' } })).toEqual(['feeLevels.savers: unknown']);
    expect(refused({ feeSchedules: { household: { overdraftFee: 99 } } })).toEqual(['feeSchedules.household.overdraftFee: outOfRange']);
    expect(refused({ feeSchedules: { business: { overdraftFee: 20 } } })).toEqual(['feeSchedules.business.overdraftFee: notAllowed']);
    expect(refused({ feeSchedules: { household: { dailyCap: 2.5 } } })).toEqual(['feeSchedules.household.dailyCap: notWholeNumber']);
    expect(refused({ feeSchedules: { household: { waiver: 'never' as never } } })).toEqual(['feeSchedules.household.waiver: unknown']);
    expect(refused({ features: { teleportation: true } })).toEqual(['features.teleportation: unknown']);
    engine.advanceMonth(game);
    expect(engine.submitDecisions(game, { feeLevels: { household: 'high' } }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    expect(turn.changes).toContainEqual(expect.objectContaining({ area: 'fees', mode: 'manual', control: 'feeLevel.household', from: 'low', to: 'high', unit: 'text' }));
    // A preset is told as the preset, not control by control.
    expect(turn.changes.filter((change) => change.control.startsWith('fee.'))).toEqual([]);
    expect(game.decisions?.feeSchedules[household]).toEqual(presetSchedule(catalog, household, preset('high')));
    // A control set by hand makes the schedule the player's own, told control by control.
    expect(engine.submitDecisions(game, { feeSchedules: { household: { overdraftFee: 30, atmReimbursement: 25 } }, features: { earlyDirectDeposit: true } }).ok).toBe(true);
    const custom = engine.advanceMonth(game);
    expect(custom.changes).toContainEqual(expect.objectContaining({ control: 'feeLevel.household', from: 'high', to: 'custom' }));
    expect(custom.changes).toContainEqual(expect.objectContaining({ control: 'fee.household.overdraftFee', from: 3500, to: 3000, unit: 'cents' }));
    expect(custom.changes).toContainEqual(expect.objectContaining({ control: 'fee.household.atmReimbursement', from: 0, to: 2500 }));
    expect(custom.changes).toContainEqual(expect.objectContaining({ control: 'feature.earlyDirectDeposit', from: false, to: true, unit: 'flag' }));
    expect(engine.deposits(game).fees.families[household]).toMatchObject({ preset: 'custom', presetInForce: 'custom' });
    // Handed to a department head, deposit pricing leaves fees as the player set them: fees are an area of their own (Phase 7 stage 9), here run by policy.
    expect(engine.submitDecisions(game, { modes: { depositPricing: 'delegated' } }).ok).toBe(true);
    const handed = engine.advanceMonth(game);
    expect(handed.changes.filter((change) => change.control.startsWith('fee'))).toEqual([]);
    expect(game.decisions?.feeSchedules[household]?.overdraftFee).toBe(30);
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
