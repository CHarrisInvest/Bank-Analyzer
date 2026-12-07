import { capitalConfig, coaConfig, cohortsConfig, depositProducts, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketStructureConfig, marketDynamicsConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, creditConfig, funnelConfig, prepaymentConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, tiersConfig, type MarketDynamicsConfig, type MarketStructureConfig } from '@denovo/config';
import { DEPOSIT_SEGMENTS, LOAN_MARKETS } from '@denovo/data-schema';
import { describe, expect, it } from 'vitest';
import {
  BANK,
  type BankConfig,
  bankMarketDeposits,
  buildIndustryModel, industryCreditParts,
  buildMarketModel,
  CHANNEL,
  countyDeposits,
  countyLoans,
  createDepositClearing,
  createEngine,
  createGuest,
  createIndustryMonth,
  createIndustryState,
  createLoanClearing,
  createLoanDemand,
  createMarketState,
  CREDIT_UNION,
  industryFailures,
  type IndustryState,
  marketFailures,
  type MarketModel,
  marketRatesFromMacro,
  marketsTable,
  type MarketState,
  marketStateProblem,
  marketTotals,
  money,
  type NewGameSetup,
  NO_CYCLE,
  packSave,
  readSaveHeader,
  SAVE_VERSION,
  SaveError,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { BANK_SEGMENT_SHARES, LOAN_FIXTURE, marketsFixture, OFFICES, POOLS, UNBANKED } from './markets-fixture';

const M = 1e6;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const industry = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
const banks = createIndustryState(industry, rates);
const build = (assets = marketsFixture(), config: MarketStructureConfig = marketStructureConfig): MarketModel => buildMarketModel(config, marketDynamicsConfig, industry, assets);
const model = build();
const state = createMarketState(model, industry, banks);
const S = DEPOSIT_SEGMENTS.length;
const LM = LOAN_MARKETS.length;
const segment = (id: (typeof DEPOSIT_SEGMENTS)[number]) => DEPOSIT_SEGMENTS.indexOf(id);
const market = (id: (typeof LOAN_MARKETS)[number]) => LOAN_MARKETS.indexOf(id);
const line = (s: IndustryState, bank: number, column: string) => s.sheet[bank * industry.sheet.count + industry.sheet.columns.indexOf(column)] as number;
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
/** The holder of a kind and owner in a county. */
const holder = (county: number, kind: number, owner: number): number => {
  for (let h = model.countyStart[county] as number; h < (model.countyStart[county + 1] as number); h++) if (model.holderKind[h] === kind && model.holderOwner[h] === owner) return h;
  throw new Error(`no holder ${kind}/${owner} in county ${county}`);
};
const held = (s: MarketState, h: number) => Array.from(s.deposits.subarray(h * S, (h + 1) * S));
const CORPORATE = model.channels.indexOf('corporate');
const DIGITAL = model.channels.indexOf('digital');
const CUSTODIAL = model.channels.indexOf('custodial');

describe('the layout of the county markets', () => {
  it('lists each county’s holders: its banks, its credit unions, then the channels', () => {
    expect(model.counties).toBe(3);
    expect(model.holders).toBe(2 + 1 + 3 + (2 + 1 + 3) + (2 + 1 + 3));
    expect(Array.from(model.countyStart)).toEqual([0, 6, 12, 18]);
    const listed = (county: number) => Array.from({ length: 6 }, (_, i) => `${model.holderKind[(model.countyStart[county] as number) + i]}:${model.holderOwner[(model.countyStart[county] as number) + i]}`);
    expect(listed(0)).toEqual([`${BANK}:0`, `${BANK}:1`, `${CREDIT_UNION}:0`, `${CHANNEL}:0`, `${CHANNEL}:1`, `${CHANNEL}:2`]);
    expect(listed(2)).toEqual([`${BANK}:1`, `${BANK}:3`, `${CREDIT_UNION}:1`, `${CHANNEL}:0`, `${CHANNEL}:1`, `${CHANNEL}:2`]);
  });

  it('counts full-service branches and limited offices, and adds up each holder’s deposits', () => {
    const alderLarch = holder(1, BANK, 0);
    expect([model.fullService[alderLarch], model.limited[alderLarch], model.startDeposits[alderLarch]]).toEqual([1, 1, 250 * M]);
    const birchMaple = holder(2, BANK, 1);
    expect([model.fullService[birchMaple], model.limited[birchMaple], model.startDeposits[birchMaple]]).toEqual([3, 0, 2800 * M]);
    // An administrative office holds deposits and gives no presence.
    const dogwood = holder(2, BANK, 3);
    expect([model.fullService[dogwood], model.limited[dogwood], model.startDeposits[dogwood]]).toEqual([0, 0, 50 * M]);
    const teachers = holder(0, CREDIT_UNION, 0);
    expect([model.fullService[teachers], model.startDeposits[teachers]]).toEqual([2, 100 * M]);
  });

  it('spreads a pool over the counties its channel reaches, by the channel’s weights', () => {
    // $1,500M through the digital channel everywhere, weights 1, 1 and 2.
    expect([0, 1, 2].map((county) => model.startDeposits[holder(county, CHANNEL, DIGITAL)])).toEqual([375 * M, 375 * M, 750 * M]);
    // $2,500M through the corporate channel in state 0 only, weights 3 and 1.
    expect([0, 1, 2].map((county) => model.startDeposits[holder(county, CHANNEL, CORPORATE)])).toEqual([1875 * M, 625 * M, 0]);
    expect(sum([0, 1, 2].map((county) => model.startDeposits[holder(county, CHANNEL, CUSTODIAL)] as number))).toBe(0);
    expect(Array.from(model.poolBank)).toEqual([1, 1]);
    expect(Array.from(model.poolChannel)).toEqual([DIGITAL, CORPORATE]);
  });

  it('numbers the bank and county pairs, and lists each bank’s', () => {
    expect(model.pairs).toBe(6);
    expect(Array.from(model.pairBank)).toEqual([0, 1, 0, 2, 1, 3]);
    expect(Array.from(model.pairCounty)).toEqual([0, 0, 1, 1, 2, 2]);
    const pairsOf = (bank: number) => Array.from(model.bankPairs.subarray(model.bankPairStart[bank] as number, model.bankPairStart[bank + 1] as number));
    expect([pairsOf(0), pairsOf(1), pairsOf(2), pairsOf(3)]).toEqual([[0, 2], [1, 4], [3], [5]]);
    expect(model.holderPair[holder(0, CREDIT_UNION, 0)]).toBe(-1);
    expect(model.holderPair[holder(2, BANK, 3)]).toBe(5);
  });

  it('sets each bank’s balance sheet deposits against its deposits in the markets', () => {
    // Birch's filing shows $7,500M of domestic deposits; its offices and pools hold $7,800M.
    expect(Array.from(model.depositScale)).toEqual([1, 7500 / 7800, 1, 1]);
  });

  it('refuses files that do not describe each other', () => {
    expect(() => build(marketsFixture({ offices: [...OFFICES, [7, 0, 11, 1]] }))).toThrow(/office 10 names bank 7/);
    expect(() => build(marketsFixture({ pools: [{ inst: 1, channel: 'corporate', amount: 5, states: [4] }] }))).toThrow(/reaches no county/);
    const assets = marketsFixture();
    expect(() => build({ ...assets, geo: { ...assets.geo, counties: assets.geo.counties.slice(0, 2) } })).toThrow(/3 and 3 counties and the map 2/);
    const { branch } = marketStructureConfig.deposits.affinity;
    const { commercial: _commercial, ...fewer } = branch;
    void _commercial;
    expect(() => build(assets, { ...marketStructureConfig, deposits: { ...marketStructureConfig.deposits, affinity: { ...marketStructureConfig.deposits.affinity, branch: fewer } } })).toThrow(/branch affinity no weight for commercial/);
    expect(() => build(assets, { ...marketStructureConfig, deposits: { ...marketStructureConfig.deposits, creditUnionSegments: { ...marketStructureConfig.deposits.creditUnionSegments, drafts: 'payroll' } } })).toThrow(/payroll for credit union drafts/);
  });
});

describe('the county markets at the start', () => {
  it('passes every check', () => {
    expect(marketFailures(model, industry, state, banks)).toEqual([]);
  });

  it('gives a credit union its own mix of shares, in the consumer segments only', () => {
    const teachers = held(state, holder(0, CREDIT_UNION, 0));
    expect(teachers[segment('consumerTransaction')]).toBeCloseTo(20 * M, 6);
    expect(teachers[segment('consumerSavings')]).toBeCloseTo(50 * M, 6);
    expect(teachers[segment('consumerTime')]).toBeCloseTo(30 * M, 6);
    expect(teachers[segment('commercial')]).toBe(0);
    // The second credit union's $40M in Larch splits as its whole book does: 10, 60 and 30 in 100.
    expect(held(state, holder(1, CREDIT_UNION, 1))[segment('consumerSavings')]).toBeCloseTo(24 * M, 6);
  });

  it('keeps every holder’s total exact and adds the holders up to the county’s segments', () => {
    for (let h = 0; h < model.holders; h++) expect(sum(held(state, h))).toBeCloseTo(model.startDeposits[h] as number, 3);
    for (let county = 0; county < 3; county++) {
      const bankDeposits = sum(Array.from({ length: 6 }, (_, i) => (model.countyStart[county] as number) + i).filter((h) => model.holderKind[h] !== CREDIT_UNION).map((h) => model.startDeposits[h] as number));
      DEPOSIT_SEGMENTS.forEach((id, s) => {
        const unions = sum(Array.from({ length: 6 }, (_, i) => (model.countyStart[county] as number) + i).filter((h) => model.holderKind[h] === CREDIT_UNION).map((h) => state.deposits[h * S + s] as number));
        // The file's total for the segment: the banks' part by the fixture's split, plus the credit unions' own.
        expect([id, state.segments[county * S + s]]).toEqual([id, expect.closeTo(bankDeposits * (BANK_SEGMENT_SHARES[s] as number) + unions, 2)]);
      });
    }
    expect(marketTotals(model, state).deposits).toBeCloseTo((650 + 7800 + 26 + 50 + 200) * M, 2);
    expect(marketTotals(model, state).unbanked).toBe(sum(UNBANKED));
  });

  it('leans each channel to the segments it serves', () => {
    const corporate = held(state, holder(0, CHANNEL, CORPORATE));
    const digital = held(state, holder(0, CHANNEL, DIGITAL));
    const branch = held(state, holder(0, BANK, 0));
    const share = (row: number[], id: (typeof DEPOSIT_SEGMENTS)[number]) => (row[segment(id)] as number) / sum(row);
    expect(share(corporate, 'commercial')).toBeGreaterThan(share(branch, 'commercial'));
    expect(share(digital, 'consumerSavings')).toBeGreaterThan(share(branch, 'consumerSavings'));
    expect(share(branch, 'consumerTransaction')).toBeGreaterThan(share(corporate, 'consumerTransaction'));
    // In Maple no deposits come through the corporate channel, so it holds nothing there.
    expect(sum(held(state, holder(2, CHANNEL, CORPORATE)))).toBe(0);
  });

  it('gives each pool its share of its channel, and each bank its deposits in the markets', () => {
    expect(Array.from(state.poolShare)).toEqual([1, 1]);
    const inMarkets = Array.from(bankMarketDeposits(model, state, new Float64Array(4)));
    [650, 7800, 26, 50].forEach((millions, bank) => expect(inMarkets[bank]).toBeCloseTo(millions * M, 2));
  });

  it('places each bank’s loans in the counties of its offices and the rest where no local bank lends', () => {
    const local = (pair: number, id: (typeof LOAN_MARKETS)[number]) => state.loanLocal[pair * LM + market(id)];
    expect([local(0, 'mortgage'), local(2, 'mortgage'), local(1, 'mortgage'), local(4, 'mortgage')]).toEqual([150 * M, 100 * M, 500 * M, 1000 * M]);
    // Alder's book is $300M and Birch's $2,000M: $50M and $500M are lent away from their offices.
    const away = (bank: number, id: (typeof LOAN_MARKETS)[number]) => state.remoteShare[bank * LM + market(id)];
    expect([away(0, 'mortgage'), away(1, 'mortgage'), away(2, 'mortgage')]).toEqual([50 / 550, 500 / 550, 0]);
    // Banks hold a fifth of each county's mortgages; what the local banks do not hold is 150, 200 and 200.
    const remote = [0, 1, 2].map((county) => state.loanRemote[county * LM + market('mortgage')] as number);
    [150, 200, 200].forEach((millions, county) => expect(remote[county]).toBeCloseTo(millions * M, 2));
    // In Maple the local bank already holds more business loans than banks' share of the county: nothing more is placed there.
    const business = [0, 1, 2].map((county) => state.loanRemote[county * LM + market('ci')] as number);
    expect(business[2]).toBe(0);
    expect(sum(business)).toBeCloseTo(500 * M, 2);
    expect((business[0] as number) / (business[1] as number)).toBeCloseTo(400 / 150, 6);
  });

  it('gives credit unions and other lenders their share of every county’s loans', () => {
    const at = (county: number) => county * LM + market('auto');
    expect(state.loanCreditUnions[at(0)]).toBeCloseTo(240 * M * 0.25, 2);
    expect(state.loanOther[at(0)]).toBeCloseTo(240 * M * 0.5, 2);
    expect(state.loanOther[2 * LM + market('card')]).toBe(0);
    const totals = marketTotals(model, state).loans;
    expect(totals[market('mortgage')]).toBeCloseTo(sum(LOAN_FIXTURE.mortgage?.stock ?? []), 0);
    expect(totals[market('farmland')]).toBe(0);
  });

  it('catches holders that do not add up, shares that do not add to one, and a bank whose markets are not its books', () => {
    const broken = (change: (copy: MarketState) => void, sheet: IndustryState = banks): string[] => {
      const copy = structuredClone(state);
      change(copy);
      return marketFailures(model, industry, copy, sheet);
    };
    const alder = holder(0, BANK, 0);
    expect(broken((copy) => (copy.deposits[alder * S] = (copy.deposits[alder * S] as number) + 5 * M))).toEqual([
      expect.stringMatching(/^county 0: holders of consumerTransaction deposits add up to \$.* and the market is \$/),
      expect.stringMatching(/^Alder Bank: deposits in the markets come to \$655000000.* and its balance sheet has \$650000000$/),
    ]);
    expect(broken((copy) => (copy.deposits[alder * S + 1] = -1))[0]).toBe('county 0: a holder has $-1 of consumerSavings deposits');
    expect(broken((copy) => (copy.poolShare[0] = 0.9))[0]).toBe('banks’ shares of the digital channel add up to 0.9'.replace('’', "'"));
    expect(broken((copy) => (copy.loanLocal[0 * LM + market('mortgage')] = 140 * M))).toEqual([expect.stringMatching(/^Alder Bank: mortgage loans in the markets come to \$290000000.* and its book is \$300000000$/)]);
    expect(broken((copy) => (copy.remoteShare[2 * LM + market('mortgage')] = 0.5))).toHaveLength(2);
    expect(broken((copy) => (copy.loanOther[market('auto')] = -3))[0]).toBe('county 0: a holder of auto loans is below zero');
    // The banks' own books moving without the markets is caught the same way.
    const grown = structuredClone(banks);
    grown.sheet[0 * industry.sheet.count + industry.sheet.columns.indexOf('depSavings')] = 90 * M;
    expect(broken(() => undefined, grown)[0]).toMatch(/^Alder Bank: deposits in the markets come to \$650000000.* and its balance sheet has \$660000000$/);
  });
});

describe('clearing a month of deposits', () => {
  const D = industry.sheet.deposits.length;
  const L = industry.sheet.count;
  const dynamics = marketDynamicsConfig;
  /** Every holder growing at one pace: banks, credit unions (3% in the fixture) and the counties. */
  const even: MarketDynamicsConfig = { ...dynamics, deposits: { ...dynamics.deposits, fallbackGrowth: 0.03 } };
  const fresh = (config: MarketDynamicsConfig = even, pace: number | null = 0.03) => {
    const sheets = createIndustryState(industry, rates);
    if (pace !== null) sheets.depositGrowth.fill(pace);
    const built = buildMarketModel(marketStructureConfig, config, industry, marketsFixture());
    return { sheets, built, held: createMarketState(built, industry, sheets), clearing: createDepositClearing(config, built, industry) };
  };
  const total = (s: MarketState, h: number) => sum(held(s, h));
  const lineAt = (column: string) => industry.sheet.deposits.findIndex((entry) => industry.sheet.columns[entry.line] === column);
  const need = { deposits: dynamics.deposits.fundingNeed, loans: dynamics.loans.fundingNeed };

  it('keeps every share where it is when nobody’s rate has moved and everyone grows alike', () => {
    const { sheets, built, held: s, clearing } = fresh();
    const before = Array.from(s.deposits);
    const factors = clearing.clear(s, sheets, null);
    // The pace is kept in single precision, so a month's growth is right to about seven digits.
    before.forEach((amount, i) => expect((s.deposits[i] as number) / (amount || 1)).toBeCloseTo(amount > 0 ? 1 + 0.03 / 12 : 0, 7));
    // Every domestic line of every bank grows with its deposits in the markets; deposits abroad at the bank's own pace.
    // A line the bank does not have stays empty.
    for (let bank = 0; bank < 4; bank++) industry.sheet.deposits.forEach((entry, line) => expect(factors[bank * D + line]).toBeCloseTo((sheets.sheet[bank * L + entry.line] as number) > 0 || entry.type === 'foreign' ? 1 + 0.03 / 12 : 1, 7));
    expect(Array.from(s.poolShare)).toEqual([1, 1]);
    expect(built.segments).toHaveLength(S);
  });

  it('grows each county by its own growth, whoever gains inside it', () => {
    const { sheets, held: s, clearing } = fresh(dynamics, null);
    const before = Array.from(s.segments);
    clearing.clear(s, sheets, [0.12, 0, -0.06]);
    [0.12, 0, -0.06].forEach((growth, county) => {
      for (let seg = 0; seg < S; seg++) expect(s.segments[county * S + seg]).toBeCloseTo((before[county * S + seg] as number) * (1 + growth / 12), 2);
    });
    // The holders of each county still add up to its segments, and nothing is below zero.
    for (let county = 0; county < 3; county++) {
      for (let seg = 0; seg < S; seg++) {
        const holders = Array.from({ length: 6 }, (_, i) => s.deposits[(county * 6 + i) * S + seg] as number);
        expect(sum(holders)).toBeCloseTo(s.segments[county * S + seg] as number, 3);
        expect(Math.min(...holders)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('gives a bank growing faster than its county more than its share of the money in motion', () => {
    const { sheets, held: s, clearing } = fresh();
    sheets.depositGrowth[0] = 0.15;
    const alder = holder(0, BANK, 0);
    const birch = holder(0, BANK, 1);
    const before = [total(s, alder), total(s, birch)];
    clearing.clear(s, sheets, null);
    const grew = [total(s, alder) / (before[0] as number) - 1, total(s, birch) / (before[1] as number) - 1];
    // Alder gains at close to the pace it means to keep; the rest of the county gives a little way.
    expect(grew[0] as number).toBeGreaterThan(0.1 / 12);
    expect(grew[0] as number).toBeLessThan(0.15 / 12);
    expect(grew[1] as number).toBeLessThan(0.03 / 12);
    expect(grew[1] as number).toBeGreaterThan(0);
  });

  it('moves money toward a bank that raises its rates, most where customers shop for rate, and with a lag', () => {
    const run = (premium: number, months: number) => {
      const made = fresh();
      made.sheets.depositPremium[0] = premium;
      for (let i = 0; i < months; i++) made.clearing.clear(made.held, made.sheets, null);
      return made.held;
    };
    const alder = holder(0, BANK, 0);
    const same = run(0, 1);
    const raised = run(0.005, 1);
    const cut = run(-0.005, 1);
    const gain = (s: MarketState, id: (typeof DEPOSIT_SEGMENTS)[number]) => (s.deposits[alder * S + segment(id)] as number) / (same.deposits[alder * S + segment(id)] as number) - 1;
    expect(gain(raised, 'consumerTime')).toBeGreaterThan(gain(raised, 'consumerSavings'));
    expect(gain(raised, 'consumerSavings')).toBeGreaterThan(gain(raised, 'consumerTransaction'));
    expect(gain(raised, 'consumerTransaction')).toBeGreaterThan(0);
    // Paying less loses more than paying more gains: customers leave faster, and fewer arrive.
    expect(-gain(cut, 'consumerTime')).toBeGreaterThan(gain(raised, 'consumerTime'));
    // Customers act on 60% of a change in the first month and most of it by the third.
    const seen = (s: MarketState) => (s.perceivedRate[0 * S + segment('consumerTime')] as number) - (same.perceivedRate[0 * S + segment('consumerTime')] as number);
    expect(seen(raised)).toBeCloseTo(0.005 * dynamics.deposits.partialAdjustment, 6);
    expect(seen(run(0.005, 3)) - (run(0, 3).perceivedRate[segment('consumerTime')] as number) + (same.perceivedRate[segment('consumerTime')] as number)).toBeCloseTo(0.005 * (1 - (1 - dynamics.deposits.partialAdjustment) ** 3), 6);
    // What a large bank has always paid less than a small one moves nobody.
    expect(same.habitRate[1 * S + segment('consumerTime')]).not.toBe(same.habitRate[0 * S + segment('consumerTime')]);
    expect(same.habitRate[0 * S + segment('consumerTime')]).toBe(same.perceivedRate[0 * S + segment('consumerTime')]);
    // Nor does a bank following the policy rate by its own habit: what it offers before anything added for its funding is what its customers expect of it.
    const habit = fresh();
    for (let d = 0; d < industry.sheet.deposits.length; d++) habit.sheets.depositOffered[0 * industry.sheet.deposits.length + d] = Math.max(0, (habit.sheets.depositOffered[d] as number) - 0.005);
    habit.clearing.clear(habit.held, habit.sheets, null);
    for (const id of ['consumerTime', 'consumerSavings', 'consumerTransaction'] as const) expect(gain(habit.held, id)).toBeCloseTo(0, 9);
    // Customers still see the lower rate, with the lag.
    expect(habit.held.perceivedRate[0 * S + segment('consumerTime')] as number).toBeLessThan(same.perceivedRate[0 * S + segment('consumerTime')] as number);
  });

  it('moves each bank’s deposit lines with the segments whose customers hold them, and keeps the bank tied to the markets', () => {
    const { sheets, built, held: s, clearing } = fresh();
    sheets.depositPremium[0] = 0.005;
    const factors = clearing.clear(s, sheets, null);
    // A higher rate draws time deposits and savings more than checking balances.
    expect(factors[lineAt('depTimeSmall')]).toBeGreaterThan(factors[lineAt('depSavings')] as number);
    expect(factors[lineAt('depSavings')]).toBeGreaterThan(factors[lineAt('depNoninterest')] as number);
    // Applied to the balance sheet, the lines come to the bank's deposits in the markets, by the scale between the two.
    const inMarkets = bankMarketDeposits(built, s, new Float64Array(4));
    for (const bank of [0, 1, 2, 3]) {
      let lines = 0;
      industry.sheet.deposits.forEach((entry, d) => {
        if (entry.type !== 'foreign') lines += (sheets.sheet[bank * L + entry.line] as number) * (factors[bank * D + d] as number);
      });
      expect(lines).toBeCloseTo((inMarkets[bank] as number) * (built.depositScale[bank] as number), 2);
    }
    // Deposits booked abroad are in no county: they grow at the bank's own pace.
    expect(factors[1 * D + lineAt('depForeign')]).toBeCloseTo(1 + 0.03 / 12, 8);
  });

  it('keeps banks and markets tied through two years of clearing, lending and moving rates', () => {
    const { sheets, built, held: s, clearing } = fresh(dynamics, null);
    const month = createIndustryMonth(industry);
    const lending = createLoanClearing(dynamics, built, industry);
    const up = { ...rates, fedFunds: rates.fedFunds + 0.01, prime: rates.prime + 0.01 };
    for (let i = 0; i < 24; i++) {
      const now = i % 7 < 3 ? up : rates;
      month.decide(sheets, now, need);
      const factors = clearing.clear(s, sheets, [0.05, 0.02, -0.01]);
      const left = month.runOff(sheets, { rates: now, cycle: NO_CYCLE });
      const lent = lending.clear(s, sheets, left.repaid, left.chargedOff, [0.06, 0.01, -0.02], i > 12 ? -0.05 : 0);
      month.resolve(sheets, { rates: now, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: i % 3 === 2, depositLineFactor: factors, loanOriginations: lent, loanRateDispersion: dynamics.loans.rateDispersion });
      expect(marketFailures(built, industry, s, sheets)).toEqual([]);
      expect(industryFailures(industry, sheets)).toEqual([]);
    }
  });

  it('has a bank whose loans outgrow its deposits offer more, up to a limit', () => {
    const { sheets } = fresh();
    const month = createIndustryMonth(industry);
    month.decide(sheets, rates, need);
    expect(sheets.depositPremium[0]).toBe(0);
    expect(sheets.loanPosture[0]).toBe(0);
    // Alder's loans grow by a tenth of its deposits.
    const mortgage = industry.books.find((book) => book.id === 'mortgage')?.line ?? 0;
    sheets.sheet[0 * L + mortgage] = (sheets.sheet[0 * L + mortgage] as number) + 65 * M;
    month.decide(sheets, rates, need);
    expect(sheets.depositPremium[0]).toBeCloseTo(need.deposits.adjustmentPerMonth * need.deposits.perLoanToDepositGap * 0.1, 7);
    expect(sheets.loanPosture[0]).toBeCloseTo(need.loans.adjustmentPerMonth * need.loans.perLoanToDepositGap * 0.1, 6);
    for (let i = 0; i < 40; i++) month.decide(sheets, rates, need);
    expect(sheets.depositPremium[0]).toBeCloseTo(need.deposits.perLoanToDepositGap * 0.1, 6);
    expect(sheets.loanPosture[0]).toBeCloseTo(need.loans.perLoanToDepositGap * 0.1, 5);
    sheets.sheet[0 * L + mortgage] = (sheets.sheet[0 * L + mortgage] as number) + 6500 * M;
    for (let i = 0; i < 40; i++) month.decide(sheets, rates, need);
    expect(sheets.depositPremium[0]).toBeCloseTo(need.deposits.maxPremium, 6);
    expect(sheets.loanPosture[0]).toBeCloseTo(need.loans.maxPosture, 4);
    // Without clearing, a bank's rates do not answer to its funding.
    const plain = createIndustryState(industry, rates);
    plain.sheet[0 * L + mortgage] = (plain.sheet[0 * L + mortgage] as number) + 65 * M;
    month.decide(plain, rates);
    expect(plain.depositPremium[0]).toBe(0);
  });

  it('refuses settings that name segments or deposit lines the data does not have', () => {
    const { consumerTime: _time, ...fewer } = dynamics.deposits.segments;
    void _time;
    expect(() => fresh({ ...dynamics, deposits: { ...dynamics.deposits, segments: fewer } })).toThrow(/no entry for the deposit segment consumerTime/);
    expect(() => fresh({ ...dynamics, deposits: { ...dynamics.deposits, segments: { ...dynamics.deposits.segments, yachtOwners: dynamics.deposits.segments.consumerTime as MarketDynamicsConfig['deposits']['segments'][string] } } })).toThrow(/yachtOwners/);
    expect(() => fresh({ ...dynamics, deposits: { ...dynamics.deposits, segments: { ...dynamics.deposits.segments, consumerTime: { ...(dynamics.deposits.segments.consumerTime as MarketDynamicsConfig['deposits']['segments'][string]), lines: { jumbo: 1 } } } } })).toThrow(/line type jumbo/);
  });
});

describe('clearing a month of lending', () => {
  const dynamics = marketDynamicsConfig;
  const B = industry.books.length;
  const L = industry.sheet.count;
  const bookOf = (id: (typeof LOAN_MARKETS)[number]) => industry.books.findIndex((book) => book.id === id);
  /** Banks at the pace of their counties, nothing charged off: what moves is only what a test moves. */
  const fresh = (pace = 0.04) => {
    const sheets = createIndustryState(industry, rates);
    sheets.loanGrowth.fill(pace);
    const built = buildMarketModel(marketStructureConfig, dynamics, industry, marketsFixture());
    return { sheets, built, held: createMarketState(built, industry, sheets), month: createIndustryMonth(industry), lending: createLoanClearing(dynamics, built, industry) };
  };
  const clearOnce = (made: ReturnType<typeof fresh>, growth: readonly number[] | null = null, shift = 0) => {
    const left = made.month.runOff(made.sheets, { rates, cycle: NO_CYCLE });
    const lent = made.lending.clear(made.held, made.sheets, left.repaid, left.chargedOff, growth, shift);
    return { left, lent };
  };
  const local = (s: MarketState, pair: number, id: (typeof LOAN_MARKETS)[number]) => s.loanLocal[pair * LM + market(id)] as number;
  const stockOf = (s: MarketState, county: number, id: (typeof LOAN_MARKETS)[number]) => countyLoans(model, s, county, market(id)).stock;

  it('keeps every lender’s share when nobody stands out, however fast each one’s loans are repaid', () => {
    const made = fresh();
    const before = structuredClone(made.held);
    const { left, lent } = clearOnce(made);
    const grown = 1 + 0.04 / 12;
    for (const id of ['mortgage', 'ci', 'auto', 'card'] as const) {
      for (let pair = 0; pair < 6; pair++) expect(local(made.held, pair, id) / (local(before, pair, id) || 1)).toBeCloseTo(local(before, pair, id) > 0 ? grown : 0, 7);
      for (let county = 0; county < 3; county++) {
        const at = county * LM + market(id);
        for (const part of ['loanRemote', 'loanCreditUnions', 'loanOther'] as const) expect((made.held[part][at] as number) / ((before[part][at] as number) || 1)).toBeCloseTo((before[part][at] as number) > 0 ? grown : 0, 7);
      }
    }
    // Each bank lends what it was repaid and its share of the growth: its book grows at the county's pace.
    const mortgage = bookOf('mortgage');
    expect(lent[0 * B + mortgage]).toBeCloseTo((left.repaid[0 * B + mortgage] as number) + (left.chargedOff[0 * B + mortgage] as number) + (300 * M * 0.04) / 12, -1);
    // Banks' loans are repaid at their own speed and other lenders' at the market's turnover; neither loses its place.
    expect((left.repaid[0 * B + mortgage] as number) / (300 * M)).not.toBeCloseTo(0.2 / 12, 4);
    // A book that is no county market is left to the bank.
    expect(lent[1 * B + industry.books.findIndex((book) => book.id === 'fundFinance')]).toBe(-1);
    expect(Array.from(made.held.remoteShare.subarray(0, LM))).toEqual(Array.from(before.remoteShare.subarray(0, LM)).map((share) => expect.closeTo(share, 9)));
  });

  it('grows each county’s loans by the county’s growth, and lets them shrink no faster than they are repaid', () => {
    const made = fresh();
    const before = [0, 1, 2].map((county) => stockOf(made.held, county, 'mortgage'));
    clearOnce(made, [0.12, 0, -6], 0.012);
    expect(stockOf(made.held, 0, 'mortgage') / (before[0] as number)).toBeCloseTo(1 + 0.132 / 12, 7);
    expect(stockOf(made.held, 1, 'mortgage') / (before[1] as number)).toBeCloseTo(1 + 0.012 / 12, 7);
    // A county losing half its loans in a month has no new lending at all: what is left is what was not repaid.
    const shrunk = stockOf(made.held, 2, 'mortgage') / (before[2] as number);
    expect(shrunk).toBeLessThan(1);
    expect(shrunk).toBeGreaterThan(0.95);
  });

  it('gives a bank that means to grow faster more of the new lending, and one that prices up less', () => {
    const lentBy = (change: (made: ReturnType<typeof fresh>) => void) => {
      const made = fresh();
      change(made);
      const { lent } = clearOnce(made);
      return { alder: lent[0 * B + bookOf('ci')] as number, birch: lent[1 * B + bookOf('ci')] as number, held: made.held };
    };
    const even = lentBy(() => undefined);
    const keen = lentBy((made) => (made.sheets.loanGrowth[0] = 0.16));
    expect(keen.alder).toBeGreaterThan(even.alder);
    expect(keen.birch).toBeLessThan(even.birch);
    // Asking half a dispersion more than it used to costs Alder nearly half its new lending; asking less wins it more.
    const dear = lentBy((made) => (made.sheets.loanPosture[0] = 0.5));
    const cheap = lentBy((made) => (made.sheets.loanPosture[0] = -0.5));
    expect(dear.alder / even.alder).toBeGreaterThan(Math.exp(-dynamics.loans.priceSensitivity * 0.5));
    expect(dear.alder / even.alder).toBeLessThan(0.75);
    expect(cheap.alder / even.alder).toBeGreaterThan(1.3);
    // What Alder does not lend, the county's other lenders do: the county's loans are the same.
    expect(stockOf(dear.held, 0, 'ci')).toBeCloseTo(stockOf(even.held, 0, 'ci'), 0);
  });

  it('prices a bank’s new loans by where it has moved its pricing', () => {
    const made = fresh();
    made.sheets.loanPosture[0] = 1;
    const { lent } = clearOnce(made);
    const mortgage = bookOf('mortgage');
    const start = (0 * B + mortgage) * industry.tiers * industry.buckets;
    const seasoned = made.sheets.loans.coupon[start + 3] as number;
    made.month.resolve(made.sheets, { rates: { ...rates, mortgage30y: 0.08 }, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false, loanOriginations: lent, loanRateDispersion: dynamics.loans.rateDispersion });
    // The youngest bucket blends in new loans at 8% plus one dispersion; older loans keep their coupon.
    expect(made.sheets.loans.coupon[start + 3]).toBeCloseTo(seasoned, 6);
    const added = lent[0 * B + mortgage] as number;
    expect(line(made.sheets, 0, 'loanMortgage')).toBeGreaterThan(300 * M * (1 - 0.02));
    expect(added).toBeGreaterThan(0);
    const youngest = made.sheets.loans.coupon[start] as number;
    expect(youngest).toBeGreaterThan(seasoned);
    expect(youngest).toBeLessThan(0.08 + dynamics.loans.rateDispersion + (industry.tierRateAdd[0] as number) + 1e-6);
    expect(L).toBe(59);
  });
  it('gives each loan market its own month: its shift, its season, and how hard other lenders pull', () => {
    const plain = fresh();
    const even = fresh();
    const { lent: lentPlain } = clearOnce(plain, null, 0.02);
    // The same shift for every market, the season and other lenders at rest: the month a single shift gives.
    const same = createLoanDemand(LM);
    same.shift.fill(0.02);
    const left = even.month.runOff(even.sheets, { rates, cycle: NO_CYCLE });
    expect(Array.from(even.lending.clear(even.held, even.sheets, left.repaid, left.chargedOff, null, same))).toEqual(Array.from(lentPlain));

    // A market in its season lends more that month, to every lender alike; the others are as they were.
    const seasonal = fresh();
    const inSeason = createLoanDemand(LM);
    inSeason.season[market('mortgage')] = 1.2;
    const leftSeasonal = seasonal.month.runOff(seasonal.sheets, { rates, cycle: NO_CYCLE });
    const lentSeasonal = seasonal.lending.clear(seasonal.held, seasonal.sheets, leftSeasonal.repaid, leftSeasonal.chargedOff, null, inSeason);
    const base = fresh();
    const { lent: lentBase } = clearOnce(base);
    const mortgage = bookOf('mortgage');
    const auto = bookOf('auto');
    for (let b = 0; b < base.sheets.loanGrowth.length; b++) {
      if ((lentBase[b * B + mortgage] as number) > 0) expect((lentSeasonal[b * B + mortgage] as number) / (lentBase[b * B + mortgage] as number)).toBeCloseTo(1.2, 9);
      expect(lentSeasonal[b * B + auto]).toBe(lentBase[b * B + auto]);
    }
    expect(stockOf(seasonal.held, 0, 'mortgage')).toBeGreaterThan(stockOf(base.held, 0, 'mortgage'));

    // Where other lenders compete harder, they take more of the month's lending and the banks less; the county lends the same.
    const contested = fresh();
    const harder = createLoanDemand(LM);
    harder.nonbank[market('mortgage')] = 1.5;
    const leftContested = contested.month.runOff(contested.sheets, { rates, cycle: NO_CYCLE });
    const lentContested = contested.lending.clear(contested.held, contested.sheets, leftContested.repaid, leftContested.chargedOff, null, harder);
    let banksBase = 0;
    let banksContested = 0;
    for (let b = 0; b < base.sheets.loanGrowth.length; b++) {
      banksBase += lentBase[b * B + mortgage] as number;
      banksContested += lentContested[b * B + mortgage] as number;
    }
    expect(banksContested).toBeLessThan(banksBase);
    for (let county = 0; county < 3; county++) {
      const cell = county * LM + market('mortgage');
      if ((base.held.loanOther[cell] as number) > 0) expect(contested.held.loanOther[cell]).toBeGreaterThan(base.held.loanOther[cell] as number);
      expect(stockOf(contested.held, county, 'mortgage')).toBeCloseTo(stockOf(base.held, county, 'mortgage'), 3);
      expect(contested.held.loanOther[county * LM + market('auto')]).toBe(base.held.loanOther[county * LM + market('auto')]);
    }
  });
});

describe('what a county’s markets look like', () => {
  it('ranks the holders of a county’s deposits, with shares that add to one', () => {
    const fir = countyDeposits(model, state, 0);
    expect(fir.held).toBeCloseTo((400 + 1000 + 100 + 375 + 1875) * M, 2);
    expect(fir.unbanked).toBe(UNBANKED[0]);
    expect(fir.holders.map((entry) => `${entry.kind}:${entry.owner}`)).toEqual(['channel:0', 'bank:1', 'bank:0', 'channel:1', 'creditUnion:0', 'channel:2']);
    expect(sum(fir.holders.map((entry) => entry.share))).toBeCloseTo(1, 12);
    expect(fir.holders[2]).toMatchObject({ kind: 'bank', owner: 0, fullService: 2, limited: 0 });
    expect(fir.hhi).toBeCloseTo(10_000 * sum([1875, 1000, 400, 375, 100].map((millions) => (millions / 3750) ** 2)), 6);
    expect(sum(fir.bySegment)).toBeCloseTo(fir.held, 2);
    // One segment alone: credit unions hold no commercial deposits.
    const commercial = countyDeposits(model, state, 0, segment('commercial'));
    expect(commercial.holders.find((entry) => entry.kind === 'creditUnion')?.deposits).toBe(0);
    expect(sum(commercial.holders.map((entry) => entry.share))).toBeCloseTo(1, 12);
    expect(() => countyDeposits(model, state, 3)).toThrow(/no county 3/);
    expect(() => countyDeposits(model, state, 0, 9)).toThrow(/no deposit segment 9/);
  });

  it('splits a county’s loans among local banks, banks from elsewhere, credit unions and other lenders', () => {
    const fir = countyLoans(model, state, 0, market('mortgage'));
    expect(fir.market).toBe('mortgage');
    expect(fir.stock).toBeCloseTo(4000 * M, 0);
    expect(fir.localBanks.map((row) => row.bank)).toEqual([1, 0]);
    expect(fir.localBanks[0]?.share).toBeCloseTo(500 / 4000, 9);
    expect(fir.remoteBanks).toBeCloseTo(150 / 4000, 9);
    expect(fir.creditUnions).toBeCloseTo(0.05, 9);
    expect(fir.other).toBeCloseTo(0.75, 9);
    expect(sum(fir.localBanks.map((row) => row.share)) + fir.remoteBanks + fir.creditUnions + fir.other).toBeCloseTo(1, 12);
    expect(() => countyLoans(model, state, 0, 99)).toThrow(/no loan market 99/);
  });

  it('lists every county with its deposits, loans and concentration, and the player’s place where it has one', () => {
    const rows = marketsTable(model, state);
    expect(rows.map((row) => row.county)).toEqual([0, 1, 2]);
    rows.forEach((row) => {
      const deposits = countyDeposits(model, state, row.county);
      expect(row.deposits).toBeCloseTo(deposits.held, 2);
      expect(row.hhi).toBeCloseTo(deposits.hhi, 6);
      expect(row.banks).toBe(deposits.holders.filter((holder) => holder.kind === 'bank').length);
      expect(row.offices).toBe(sum(deposits.holders.filter((holder) => holder.kind === 'bank').map((holder) => holder.fullService + holder.limited)));
      expect(row.creditUnionShare).toBeCloseTo(sum(deposits.holders.filter((holder) => holder.kind === 'creditUnion').map((holder) => holder.share)), 12);
      expect(row.channelShare).toBeCloseTo(sum(deposits.holders.filter((holder) => holder.kind === 'channel').map((holder) => holder.share)), 12);
      // Its loans are those of every loan market it has.
      expect(row.loans).toBeCloseTo(sum(model.loanMarkets.map((_, m) => countyLoans(model, state, row.county, m).stock)), 0);
      expect(row.player).toBeNull();
    });
    // A newcomer with a branch in Larch holding $20 million of deposits and $5 million of loans there.
    const guest = createGuest(1, DEPOSIT_SEGMENTS.length, model.loanMarkets.length);
    guest.deposits[0] = 20 * M;
    guest.loans[market('ci')] = 5 * M;
    const withGuest = marketsTable(model, state, guest);
    const larch = withGuest[1] as (typeof withGuest)[number];
    expect(larch.deposits).toBeCloseTo((rows[1]?.deposits ?? 0) + 20 * M, 2);
    expect(larch.banks).toBe((rows[1]?.banks ?? 0) + 1);
    expect(larch.offices).toBe((rows[1]?.offices ?? 0) + 1);
    expect(larch.player).toMatchObject({ deposits: 20 * M, loans: 5 * M, branches: 1, loanOffices: 0 });
    expect(larch.player?.depositShare).toBeCloseTo((20 * M) / larch.deposits, 12);
    expect(larch.player?.loanShare).toBeCloseTo((5 * M) / larch.loans, 12);
    expect(larch.hhi).toBeCloseTo(countyDeposits(model, state, 1, null, guest).hhi, 6);
    expect([withGuest[0]?.player, withGuest[2]?.player]).toEqual([null, null]);
  });
});

describe('a game with county markets', () => {
  const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
  const $ = money.fromDollars;
  const setup: NewGameSetup = { seed: 'MARKETS-1', bankName: 'Sycamore Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
  const engine = createEngine(config, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
  const banksOnly = createEngine(config, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture() } });
  const alone = createEngine(config, { checkInvariants: true, assets: { ...fixtureAssets(), markets: marketsFixture() } });
  const codeOf = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      return error instanceof SaveError ? error.code : String(error);
    }
    return 'no error';
  };
  const without = (header: ReturnType<typeof readSaveHeader>) => {
    const { stateHash: _hash, ...rest } = header;
    void _hash;
    return rest;
  };

  it('starts with the markets when it has the banks to put in them, and without when it has not', () => {
    expect(engine.markets?.holders).toBe(18);
    expect(engine.newGame(setup).markets?.deposits).toHaveLength(18 * S);
    expect(banksOnly.markets).toBeNull();
    expect(banksOnly.newGame(setup).markets).toBeNull();
    // Market data with no banks to hold the markets is not used.
    expect(alone.markets).toBeNull();
    expect(alone.newGame(setup).markets).toBeNull();
  });

  it('checks the markets at each month end, and the player’s own months do not depend on them', () => {
    const game = engine.newGame(setup);
    const plain = banksOnly.newGame(setup);
    engine.advance(game, { target: { months: 4 }, stopOn: [] });
    banksOnly.advance(plain, { target: { months: 4 }, stopOn: [] });
    expect(game.summaries).toEqual(plain.summaries);
    expect(engine.forecast(game, { months: 6 }).months).toEqual(banksOnly.forecast(plain, { months: 6 }).months);
    // A market knocked out of line with a bank's books stops the month.
    (game.markets as MarketState).loanLocal[market('mortgage')] = 1;
    expect(() => engine.advanceMonth(game)).toThrow(/markets\.holders-add-up-and-tie-to-the-banks/);
  });

  it('saves and opens a game with its markets exactly', () => {
    const game = engine.newGame(setup);
    engine.advance(game, { target: { months: 2 }, stopOn: [] });
    const bytes = engine.save(game);
    expect(readSaveHeader(bytes).saveVersion).toBe(SAVE_VERSION);
    const opened = engine.load(bytes);
    expect(engine.hash(opened)).toBe(engine.hash(game));
    engine.advanceMonth(game);
    engine.advanceMonth(opened);
    expect(engine.hash(opened)).toBe(engine.hash(game));
    // Without the market data, or with markets that do not tie, the save is refused.
    expect(codeOf(() => banksOnly.load(bytes))).toBe('incompatible');
    const untied = structuredClone(game);
    (untied.markets as MarketState).loanLocal[0] = 1;
    expect(codeOf(() => engine.load(packSave(without(readSaveHeader(engine.save(game))), untied)))).toBe('corrupt');
    expect(marketStateProblem(engine.markets as MarketModel, industry, { ...(game.markets as MarketState), segments: new Float64Array(2) })).toMatch(/different set of markets/);
  });

  it('gives a version 5 save its markets, and its banks too if it had none', () => {
    // A game played with the banks and no markets.
    const game = banksOnly.newGame(setup);
    banksOnly.advance(game, { target: { months: 3 }, stopOn: [] });
    const { markets: _none, ...tree } = game;
    void _none;
    const opened = engine.load(packSave({ ...without(readSaveHeader(banksOnly.save(game))), saveVersion: 5 }, tree));
    expect(opened.markets?.deposits).toHaveLength(18 * S);
    expect(opened.industry?.sheet).toHaveLength(4 * industry.sheet.count);
    engine.advanceMonth(opened);
    // A game that reached version 5 where there was no data for the banks.
    const bare = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
    const lone = bare.newGame(setup);
    bare.advance(lone, { target: { months: 3 }, stopOn: [] });
    const { markets: _gone, ...loneTree } = lone;
    void _gone;
    const old = packSave({ ...without(readSaveHeader(bare.save(lone))), saveVersion: 5 }, loneTree);
    const given = engine.load(old);
    expect(given.industry?.sheet).toHaveLength(4 * industry.sheet.count);
    expect(given.markets?.segments).toHaveLength(3 * S);
    engine.advanceMonth(given);
    expect(bare.load(old).markets).toBeNull();
  });
});

describe('the shipped market structure', () => {
  it('gives every kind of holder a weight for every deposit segment', () => {
    for (const weights of Object.values(marketStructureConfig.deposits.affinity)) expect(Object.keys(weights).sort()).toEqual([...DEPOSIT_SEGMENTS].sort());
    expect(POOLS).toHaveLength(2);
  });
});
