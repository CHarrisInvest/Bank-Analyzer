import { capitalConfig, coaConfig, cohortsConfig, depositProducts, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketStructureConfig, newGameConfig, opexConfig, outlookConfig, playerDefaults, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig, type MarketStructureConfig } from '@denovo/config';
import { DEPOSIT_SEGMENTS, LOAN_MARKETS } from '@denovo/data-schema';
import { describe, expect, it } from 'vitest';
import {
  BANK,
  bankMarketDeposits,
  buildIndustryModel,
  buildMarketModel,
  CHANNEL,
  countyDeposits,
  countyLoans,
  createEngine,
  createIndustryState,
  createMarketState,
  CREDIT_UNION,
  marketFailures,
  marketRatesFromMacro,
  marketStateProblem,
  marketTotals,
  money,
  packSave,
  readSaveHeader,
  SAVE_VERSION,
  SaveError,
  type BankConfig,
  type IndustryState,
  type MarketModel,
  type MarketState,
  type NewGameSetup,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { BANK_SEGMENT_SHARES, LOAN_FIXTURE, marketsFixture, OFFICES, POOLS, UNBANKED } from './markets-fixture';

const M = 1e6;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const industry = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture());
const banks = createIndustryState(industry, rates);
const build = (assets = marketsFixture(), config: MarketStructureConfig = marketStructureConfig): MarketModel => buildMarketModel(config, industry, assets);
const model = build();
const state = createMarketState(model, industry);
const S = DEPOSIT_SEGMENTS.length;
const LM = LOAN_MARKETS.length;
const segment = (id: (typeof DEPOSIT_SEGMENTS)[number]) => DEPOSIT_SEGMENTS.indexOf(id);
const market = (id: (typeof LOAN_MARKETS)[number]) => LOAN_MARKETS.indexOf(id);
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
});

describe('a game with county markets', () => {
  const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig };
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
    (game.markets as MarketState).poolShare[0] = 0.5;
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
