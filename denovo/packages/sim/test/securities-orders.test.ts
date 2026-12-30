/**
 * Orders for the bank's securities, from the ticket to the month's end: what a transfer moves, what is
 * amortized, what a sale out of held to maturity takes, and what a queue of orders can spend.
 */
import { bankConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  beginSecuritiesMonth,
  buildCatalog,
  buySecurities,
  capitalize,
  checkBank,
  closePeriod,
  createEngine,
  createPlayerBank,
  fedFundsSoldRate,
  fillSecurityOrders,
  collateralPosition,
  heldToMaturityOpen,
  securitiesCost,
  marketRatesFromMacro,
  markSecurities,
  money,
  operatingMinimum,
  holdingPrice,
  securityYield,
  sellSecurities,
  shiftRates,
  transferToHeldToMaturity,
  type EngineAssets,
  type GameState,
  type MarketRates,
  type NewGameSetup,
  type PlayerBank,
  type SecurityOrder,
} from '../src/index';
import { shipped } from '../bin/loan-market-filings';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const rates: MarketRates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const at = (id: string) => catalog.securities.findIndex((c) => c.id === id);
const note = at('ust_note');
const bill = at('ust_bill');
const agency = at('agency_debt');
const passThrough = at('agency_mbs_30');

type Engine = ReturnType<typeof createEngine>;
const CHECKS = [['on', true], ['off', false]] as const;
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'BOND-1', bankName: 'Ladder Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), style: 'handsOn', ...over });

const accounts = catalog.config.securities.ledger;
const balanceOf = (bank: PlayerBank, code: string) => bank.ledger.balances[catalog.chart.leafByCode.get(code) as number] as number;

function newBank(): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
}
const begin = (bank: PlayerBank, month: number, now: MarketRates = rates) => beginSecuritiesMonth(catalog, bank.securities, bank.ledger, month, { rates: now, economy: null, monthOfYear: (month % 12) + 1 });
function end(bank: PlayerBank, month: number, now: MarketRates = rates) {
  markSecurities(catalog, bank.securities, bank.ledger, month, now);
  const record = closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
  return record;
}

/** Orders trades for the coming month and plays it. */
function play(engine: Engine, game: GameState, ...orders: SecurityOrder[]) {
  expect(engine.submitDecisions(game, { orders }).issues).toEqual([]);
  return engine.advanceMonth(game);
}
/** The game as it stands opens from a save and as a forecast's packet, and the copy goes on as the game does. */
function opensAndGoesOn(engine: Engine, game: GameState): void {
  expect(checkBank(engine.catalog, game.bank)).toEqual([]);
  const reopened = engine.load(engine.save(game));
  expect(engine.hash(reopened)).toBe(engine.hash(game));
  const packet = engine.loadForecast(engine.forecastPacket(game));
  expect(engine.forecast(packet, { months: 3 }).months).toEqual(engine.forecast(game, { months: 3 }).months);
  engine.advanceMonth(reopened);
  engine.advanceMonth(game);
  expect(engine.hash(reopened)).toBe(engine.hash(game));
}

describe('moving a pool into held to maturity', () => {
  const buy = (amount: number): SecurityOrder => ({ kind: 'buy', classIndex: passThrough, designation: 'afs', maturityMonths: 360, amount: $(amount) });
  const hold = (share: number): SecurityOrder => ({ kind: 'transfer', to: 'htm', classIndex: passThrough, share });

  it('leaves nothing behind, whatever its size, its age and what of it moved before', () => {
    // About one full transfer in eleven left a trace of what was bought in a cell that held nothing.
    for (let i = 0; i < 300; i++) {
      const bank = newBank();
      const age = 1 + (i % 7);
      begin(bank, 0);
      buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: passThrough, designation: 'afs', maturityMonths: 360, amount: $(30_000 + i * 60_000) });
      end(bank, 0);
      for (let m = 1; m <= age; m++) {
        begin(bank, m);
        if (m === age) {
          const made = bank.securities.made.reduce((sum, value) => sum + value, 0);
          // One in three moves in two parts: some of it, then the rest.
          if (i % 3 === 2) transferToHeldToMaturity(catalog, bank.securities, bank.ledger, m, rates, passThrough, 0.25 + (i % 5) * 0.15);
          transferToHeldToMaturity(catalog, bank.securities, bank.ledger, m, rates, passThrough, 1);
          if (i % 3 !== 2) expect(bank.securities.made.reduce((sum, value) => sum + value, 0)).toBe(made);
        }
        end(bank, m);
      }
    }
  });

  it.each(CHECKS)('opens from a save and forecasts afterwards, the bank and the figures of the review, checks %s', (_name, checkInvariants) => {
    const assets = shipped();
    const markets = assets.markets as NonNullable<EngineAssets['markets']>;
    const engine = createEngine(bankConfig, { checkInvariants, assets });
    const homeCounty = markets.geo.counties.findIndex((county) => county.fips === '06037');
    const game = engine.newGame(setup({ seed: 'DE-NOVO', homeCounty, countyName: markets.geo.counties[homeCounty]?.name ?? '', countyDeposits: markets.depositTam.table.columns.tamDeposits?.[homeCounty] ?? 0, businessModel: 'consumer', charter: 'stateNonmember', volatility: 'historical' }));
    play(engine, game, buy(18_030_000));
    play(engine, game, hold(1));
    expect(engine.securities(game).lots.map((lot) => [lot.classId, lot.designation, lot.par])).toEqual([['agency_mbs_30', 'htm', 17_993_900.52]]);
    opensAndGoesOn(engine, game);
  }, 120_000);

  it.each(CHECKS)('in part and then the rest, opens and goes on, checks %s', (_name, checkInvariants) => {
    const engine = createEngine(bankConfig, { checkInvariants });
    // The first two are sizes that left a trace.
    for (const amount of [5_510_000, 6_530_000, 12_345_678.9]) {
      const game = engine.newGame(setup({ rates }));
      play(engine, game, buy(amount));
      play(engine, game, hold(0.25));
      play(engine, game, hold(1));
      expect(engine.securities(game).lots.map((lot) => lot.designation)).toEqual(['htm']);
      opensAndGoesOn(engine, game);
    }
  });
});

describe('what is frozen of securities moved into held to maturity', () => {
  /** What is frozen, holding by holding, adds to its total, to its account and, with the mark on what is for sale, to equity. */
  function ties(bank: PlayerBank): void {
    const book = bank.securities;
    const total = book.frozen.reduce((sum, value) => sum + value, 0);
    expect(book.frozenTotal).toBe(total);
    expect(balanceOf(bank, accounts.transferred)).toBe(total);
    // Equity stands in the ledger as a credit.
    expect(balanceOf(bank, '3310') + book.unrealized + total).toBe(0);
  }

  it('is amortized holding by holding where a gain and a loss add to nothing', () => {
    // The review's two bills: ten dollars of loss on the one due in three months, ten of gain on the one due in twelve.
    const bank = newBank();
    const book = bank.securities;
    const shifted = shiftRates(rates, 0.00005);
    begin(bank, 0);
    for (const months of [3, 12]) {
      const coupon = securityYield(catalog, rates, bill, months);
      const price = holdingPrice(catalog, shifted, bill, coupon, months - 2, 0, 0);
      buySecurities(catalog, book, bank.ledger, 0, rates, { classIndex: bill, designation: 'afs', maturityMonths: months, amount: $(Math.round(10 / Math.abs(price - 1))) });
    }
    end(bank, 0);
    begin(bank, 1, shifted);
    transferToHeldToMaturity(catalog, book, bank.ledger, 1, shifted, bill, 1);
    end(bank, 1, shifted);
    const frozen = () => Array.from(book.frozen).filter((value) => value !== 0);
    expect(frozen()).toEqual([-1000, 1000]);
    expect(book.frozenTotal).toBe(0);
    ties(bank);
    const totals: number[] = [];
    for (let m = 2; m <= 12; m++) {
      begin(bank, m, shifted);
      end(bank, m, shifted);
      ties(bank);
      totals.push(book.frozenTotal);
    }
    // The loss runs off in two months and the gain in eleven, a like part each month.
    expect(totals.slice(0, 3)).toEqual([-500 + 909, 818, 727]);
    expect(totals.at(-1)).toBe(0);
  });

  it('is amortized in the month its holding comes due, with others that offset it', () => {
    const bank = newBank();
    const book = bank.securities;
    begin(bank, 0);
    for (const months of [2, 14]) buySecurities(catalog, book, bank.ledger, 0, rates, { classIndex: months === 2 ? bill : note, designation: 'htm', maturityMonths: months === 2 ? 3 : 14, amount: $(1_000_000) });
    end(bank, 0);
    // Set by hand: what is frozen on a holding with a month to run, against the rest.
    const { offsets } = book.ladder;
    begin(bank, 1);
    book.frozen[(offsets[2 * bill + 1] as number) + 1] = 700;
    book.frozen[(offsets[2 * note + 1] as number) + 12] = -700;
    end(bank, 1);
    for (let m = 2; m <= 14; m++) {
      begin(bank, m);
      end(bank, m);
      ties(bank);
    }
    expect(book.frozenTotal).toBe(0);
  });

  it('adds to its total, its account and equity at every close, whatever was bought, moved and sold', () => {
    const trade = fc.record({ month: fc.integer({ min: 0, max: 6 }), kind: fc.constantFrom('buy' as const, 'hold' as const, 'sell' as const), pick: fc.constantFrom(bill, note, passThrough), months: fc.integer({ min: 1, max: 12 }), amount: fc.integer({ min: 1, max: 300_000_000 }), share: fc.double({ min: 0, max: 1, noNaN: true }), designation: fc.constantFrom('afs' as const, 'htm' as const) });
    fc.assert(
      fc.property(fc.array(trade, { minLength: 1, maxLength: 14 }), fc.array(fc.integer({ min: -150, max: 150 }), { minLength: 20, maxLength: 20 }), (trades, moves) => {
        const bank = newBank();
        const book = bank.securities;
        for (let m = 0; m < 20; m++) {
          const now = shiftRates(rates, (moves[m] as number) / 10_000);
          begin(bank, m, now);
          for (const { month, kind, pick, months, amount, share, designation } of trades) {
            if (month !== m) continue;
            const c = catalog.securities[pick] as (typeof catalog.securities)[number];
            const maturityMonths = pick === passThrough ? c.maxMaturityMonths : Math.min(c.maxMaturityMonths, Math.max(c.minMaturityMonths, months + (pick === note ? 12 : 0)));
            if (kind === 'buy') buySecurities(catalog, book, bank.ledger, m, now, { classIndex: pick, designation, maturityMonths, amount });
            else if (kind === 'hold') transferToHeldToMaturity(catalog, book, bank.ledger, m, now, pick, share);
            else sellSecurities(catalog, book, bank.ledger, m, now, pick, share, { designation });
          }
          end(bank, m, now);
          ties(bank);
        }
      }),
      { numRuns: 80 },
    );
  });
});

describe('selling out of held to maturity', () => {
  const buy = (designation: 'afs' | 'htm', amount: number, maturityMonths = 60, classIndex = note): SecurityOrder => ({ kind: 'buy', classIndex, designation, maturityMonths, amount: $(amount) });
  const sell = (designation: 'afs' | 'htm', share: number, over: { classIndex?: number; dueFrom?: number; dueTo?: number } = {}): SecurityOrder => ({ kind: 'sell', classIndex: note, share, designation, ...over });
  const lots = (engine: Engine, game: GameState) => engine.securities(game).lots.map((lot) => [lot.classId, lot.designation, lot.monthsLeft, lot.par]);
  const news = (turn: ReturnType<Engine['advanceMonth']>) => turn.changes.filter((change) => change.area === 'securities').map((change) => [change.control, change.to]);
  const activity = (game: GameState, code: string) => game.bank.ledger.periods.at(-1)?.activity[catalog.chart.leafByCode.get(code) as number] ?? 0;
  /** A bank with securities just bought, in the middle of its second month: what it owes under repurchase agreements says what is pledged. */
  function holding(owed: number, ...orders: SecurityOrder[]): PlayerBank {
    const bank = newBank();
    begin(bank, 0);
    fillSecurityOrders(catalog, bank, 0, rates, orders, 0);
    end(bank, 0);
    begin(bank, 1);
    bank.borrowings.repurchase = $(owed);
    return bank;
  }

  it.each(CHECKS)('sells the holding named and leaves the one for sale beside it alone, checks %s', (_name, checkInvariants) => {
    const engine = createEngine(bankConfig, { checkInvariants });
    const game = engine.newGame(setup({ rates }));
    engine.advanceMonth(game);
    play(engine, game, buy('afs', 9_000_000), buy('htm', 1_000_000));
    const turn = play(engine, game, sell('htm', 1));
    expect(lots(engine, game)).toEqual([['ust_note', 'afs', 58, 9_000_000]]);
    expect(news(turn)).toEqual([['securities.sold.ust_note', expect.any(Number)]]);
    const raised = news(turn)[0]?.[1] as number;
    expect(Math.abs(raised - $(1_000_000))).toBeLessThan($(1_000));
    // The gain is one on securities held to maturity; none was realized on those for sale.
    expect(activity(game, accounts.realizedGainsHeldToMaturity)).toBe($(1_000_000) - raised);
    expect(activity(game, accounts.realizedGains)).toBe(0);
    // Nothing was left to reclassify, but the promise is broken.
    expect(turn.alerts.find((alert) => alert.kind === 'heldToMaturityTainted')).toMatchObject({ amount: 0 });
    expect(engine.securities(game).heldToMaturity).toMatchObject({ open: false, opensMonth: 2 + 1 + 24 });
    opensAndGoesOn(engine, game);
  });

  it.each(CHECKS)('makes what is left available for sale, in every class, checks %s', (_name, checkInvariants) => {
    const engine = createEngine(bankConfig, { checkInvariants });
    const game = engine.newGame(setup({ rates }));
    engine.advanceMonth(game);
    play(engine, game, buy('afs', 5_000_000), buy('htm', 2_000_000), buy('htm', 1_000_000, 36), buy('htm', 3_000_000, 24, agency));
    const turn = play(engine, game, sell('htm', 0.25, { dueFrom: 61, dueTo: 61 }));
    expect(lots(engine, game)).toEqual([['ust_note', 'afs', 34, 1_000_000], ['ust_note', 'afs', 58, 6_500_000], ['agency_debt', 'afs', 22, 3_000_000]]);
    expect(news(turn).map(([control]) => control)).toEqual(['securities.sold.ust_note', 'securities.reclassified']);
    expect(news(turn)[1]?.[1]).toBe($(5_500_000));
    expect(turn.alerts.find((alert) => alert.kind === 'heldToMaturityTainted')).toMatchObject({ amount: $(5_500_000) });
    opensAndGoesOn(engine, game);
  });

  it('fills a second order from the holdings it names, though the first gave up held to maturity', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const game = engine.newGame(setup({ rates }));
    engine.advanceMonth(game);
    play(engine, game, buy('afs', 4_000_000), buy('htm', 1_000_000), buy('htm', 2_000_000, 36), buy('afs', 3_000_000, 36));
    // The five-year notes held to maturity, then half of the three-year ones; what is then bought to hold is bought for sale, and nothing moves in; and last, all the three-year notes for sale, but not those just made so.
    const turn = play(engine, game, sell('htm', 1, { dueFrom: 61, dueTo: 61 }), sell('htm', 0.5, { dueFrom: 37, dueTo: 37 }), buy('htm', 500_000, 24), { kind: 'transfer', to: 'htm', classIndex: note, share: 1 }, sell('afs', 1, { dueFrom: 37, dueTo: 37 }));
    expect(lots(engine, game)).toEqual([['ust_note', 'afs', 23, 500_000], ['ust_note', 'afs', 34, 1_000_000], ['ust_note', 'afs', 58, 4_000_000]]);
    expect(news(turn).map(([control]) => control)).toEqual(['securities.sold.ust_note', 'securities.sold.ust_note', 'securities.bought.ust_note', 'securities.sold.ust_note', 'securities.reclassified']);
    expect(turn.alerts.filter((alert) => alert.kind === 'heldToMaturityTainted')).toHaveLength(1);
    opensAndGoesOn(engine, game);
  });

  it('gives up held to maturity on its own order, before or after a sale out of it', () => {
    for (const giveUpFirst of [true, false]) {
      const bank = holding(0, buy('afs', 4_000_000), buy('htm', 2_000_000));
      const giveUp: SecurityOrder = { kind: 'transfer', to: 'afs' };
      const { fills, reclassified } = fillSecurityOrders(catalog, bank, 1, rates, giveUpFirst ? [giveUp, sell('htm', 0.5)] : [sell('htm', 0.5), giveUp], 0);
      expect(fills.map((fill) => fill.gaveUp)).toEqual([true, false]);
      expect(reclassified).toBe($(1_000_000));
      expect(securitiesCost(catalog, bank.securities)).toEqual({ afs: $(5_000_000), htm: 0 });
      bank.borrowings.repurchase = 0;
      end(bank, 1);
    }
  });

  it('sells no more than the pledges leave, and keeps every pledge whole', () => {
    // What is pledged is reckoned on all the bank's securities together: ten million here, a little under eight and a half of it held for the lender.
    const bank = holding(8_200_000, buy('afs', 7_000_000), buy('htm', 3_000_000));
    const { spare } = collateralPosition(catalog, bank, rates);
    expect(spare).toBeGreaterThan($(500_000));
    expect(spare).toBeLessThan($(3_000_000));
    const { fills, reclassified } = fillSecurityOrders(catalog, bank, 1, rates, [sell('htm', 1)], 0);
    expect(fills[0]?.gaveUp).toBe(true);
    expect(spare - (fills[0]?.raised ?? 0)).toBeGreaterThanOrEqual(0);
    expect(spare - (fills[0]?.raised ?? 0)).toBeLessThan(10);
    expect(collateralPosition(catalog, bank, rates).spare).toBeGreaterThanOrEqual(0);
    const left = securitiesCost(catalog, bank.securities);
    expect(left).toEqual({ afs: $(7_000_000) + (reclassified ?? 0), htm: 0 });
  });

  it('gives nothing up where nothing could be sold', () => {
    const bank = holding(60_000_000, buy('afs', 7_000_000), buy('htm', 3_000_000));
    const before = bank.securities.heldToMaturityFrom;
    const { fills, reclassified } = fillSecurityOrders(catalog, bank, 1, rates, [sell('htm', 1), sell('htm', 0)], 0);
    expect(fills.map((fill) => [fill.raised, fill.gaveUp])).toEqual([[0, false], [0, false]]);
    expect(reclassified).toBeNull();
    expect(bank.securities.heldToMaturityFrom).toBe(before);
    expect(heldToMaturityOpen(bank.securities, 1)).toBe(true);
    expect(securitiesCost(catalog, bank.securities)).toEqual({ afs: $(7_000_000), htm: $(3_000_000) });
  });

  it('sells what a bank holds to maturity where it holds nothing else', () => {
    const free = holding(0, buy('htm', 3_000_000));
    expect(fillSecurityOrders(catalog, free, 1, rates, [sell('htm', 1)], 0).fills[0]?.gaveUp).toBe(true);
    expect(securitiesCost(catalog, free.securities)).toEqual({ afs: 0, htm: 0 });
    // With a part of it pledged, the rest.
    const pledged = holding(1_000_000, buy('htm', 3_000_000));
    const { spare } = collateralPosition(catalog, pledged, rates);
    expect(spare).toBeGreaterThan($(1_500_000));
    expect(Math.abs(spare - (fillSecurityOrders(catalog, pledged, 1, rates, [sell('htm', 1)], 0).fills[0]?.raised ?? 0))).toBeLessThan(10);
  });

  it('rounds each part down where a pledge limits a sale, so that no more is taken than the pledge leaves', () => {
    const ladder: SecurityOrder = { kind: 'ladder', classIndex: note, designation: 'htm', stepMonths: 6, longestMonths: 120, amount: $(9_000_000) + 7 };
    for (let i = 0; i < 12; i++) {
      const bank = holding(1_000_000 + i * 333_333.33, ladder);
      const { spare, heldToMaturity } = collateralPosition(catalog, bank, rates);
      const share = spare / heldToMaturity;
      expect(share).toBeLessThan(1);
      const start = bank.securities.ladder.offsets[2 * note + 1] as number;
      const parts = Array.from({ length: bank.securities.ladder.months[2 * note + 1] as number }, (_, k) => Math.floor((bank.securities.ladder.balance[start + k] as number) * share));
      const { fills, reclassified } = fillSecurityOrders(catalog, bank, 1, rates, [sell('htm', 1)], 0);
      expect(fills[0]?.raised).toBeGreaterThan(0);
      expect($(9_000_000) + 7 - (reclassified ?? 0)).toBe(parts.reduce((sum, part) => sum + part, 0));
      expect(collateralPosition(catalog, bank, rates).spare).toBeGreaterThanOrEqual(0);
    }
  });

  it('gives nothing up where nothing is held to maturity', () => {
    const bank = holding(0, buy('afs', 4_000_000));
    const { fills, reclassified } = fillSecurityOrders(catalog, bank, 1, rates, [{ kind: 'transfer', to: 'afs' }, buy('htm', 1_000_000)], 0);
    expect(fills[0]?.gaveUp).toBe(false);
    expect(reclassified).toBeNull();
    expect(heldToMaturityOpen(bank.securities, 1)).toBe(true);
    expect(securitiesCost(catalog, bank.securities).htm).toBe($(1_000_000));
  });

  it('takes what was frozen on the notes sold out of equity with them, and the rest as they are made available for sale', () => {
    const up = shiftRates(rates, 0.01);
    const bank = newBank();
    begin(bank, 0);
    fillSecurityOrders(catalog, bank, 0, rates, [buy('afs', 4_000_000), buy('afs', 1_000_000, 36)], 0);
    end(bank, 0, up);
    begin(bank, 1, up);
    fillSecurityOrders(catalog, bank, 1, up, [{ kind: 'transfer', to: 'htm', classIndex: note, share: 0.5 }], 0);
    end(bank, 1, up);
    begin(bank, 2, up);
    const frozen = bank.securities.frozenTotal;
    expect(frozen).toBeLessThan(0);
    const { fills, reclassified } = fillSecurityOrders(catalog, bank, 2, up, [sell('htm', 1, { dueFrom: 60, dueTo: 60 })], 0);
    expect(reclassified).toBe($(500_000));
    // The whole loss against cost is realized: none of it stays behind in equity.
    expect(fills[0]?.gain).toBe((fills[0]?.raised ?? 0) - $(2_000_000));
    expect(fills[0]?.gain).toBeLessThan($(-70_000));
    expect(bank.securities.frozenTotal).toBe(0);
    end(bank, 2, up);
    expect(balanceOf(bank, accounts.transferred)).toBe(0);
    expect(balanceOf(bank, '3310') + bank.securities.unrealized).toBe(0);
  });
});

describe('buying with the cash there is', () => {
  const buy = (amount: number, designation: 'afs' | 'htm' = 'htm', maturityMonths = 60): SecurityOrder => ({ kind: 'buy', classIndex: note, designation, maturityMonths, amount: $(amount) });
  const sell = (share = 1): SecurityOrder => ({ kind: 'sell', classIndex: note, share });
  const news = (turn: ReturnType<Engine['advanceMonth']>, area = 'securities') => turn.changes.filter((change) => change.area === area).map((change): [string, number] => [change.control, Number(change.to)]);
  /** A bank run by hand, in its third month, with nine million of notes for sale. */
  function third(engine: Engine, over: Partial<NewGameSetup> = {}): GameState {
    const game = engine.newGame(setup({ rates, ...over }));
    engine.advanceMonth(game);
    play(engine, game, buy(9_000_000, 'afs'));
    return game;
  }

  /** Nothing left to chance: a forecast draws no incidents and no findings, which the game may, and a bank of consumer loans makes none one at a time. */
  function calmEngine(): Engine {
    const { incidents, compliance } = bankConfig;
    const calm = { ...incidents, base: { ...incidents.base, noise: 0 }, kinds: Object.fromEntries(Object.entries(incidents.kinds).map(([id, kind]) => [id, { ...kind, annual: 0, ...('largest' in kind ? { largest: 0 } : {}) }])) as unknown as typeof incidents.kinds };
    const sure = { ...compliance, programs: Object.fromEntries(Object.entries(compliance.programs).map(([id, program]) => [id, { ...program, findingOdds: 0 }])) as typeof compliance.programs };
    return createEngine({ ...bankConfig, incidents: calm, compliance: sure }, { checkInvariants: true });
  }

  it.each(CHECKS)('raises cash once from four sales of one lot, and buys no more than it has, checks %s', (_name, checkInvariants) => {
    const engine = createEngine(bankConfig, { checkInvariants });
    const game = third(engine);
    const twin = engine.load(engine.save(game));
    const packet = engine.forecast(engine.loadForecast(engine.forecastPacket(game)), { months: 1 });
    expect(packet.months).toHaveLength(1);
    const orders = [sell(), sell(), sell(), sell(), buy(48_000_000)];
    const queue = engine.securityQueue(game, orders);
    const turn = play(engine, game, ...orders);
    const [first, second, , , bought, cut] = news(turn);
    expect(first?.[1]).toBeGreaterThan($(9_000_000));
    expect(second).toEqual(['securities.sold.ust_note', 0]);
    expect(bought?.[0]).toBe('securities.bought.ust_note');
    expect(cut).toEqual(['securities.cut.ust_note', $(48_000_000) - (bought?.[1] as number)]);
    expect(engine.securities(game).totals.par).toBe((bought?.[1] as number) / 100);
    // The purchase is what an order for the cash there would have been, and what is borrowed is the month's costs that follow it, no part of the forty-eight million.
    play(engine, twin, sell(), buy((bought?.[1] as number) / 100));
    expect(twin.bank.ledger.balances).toEqual(game.bank.ledger.balances);
    const borrowed = news(turn, 'funding').reduce((sum, [, amount]) => sum + amount, 0);
    expect(borrowed).toBeLessThan(turn.summary.noninterestExpense);
    // The ticket reckoned it by the same rule: the sale once, then nothing; and the most of the purchase cut.
    expect(queue.fills.map((fill) => fill.raised > 0)).toEqual([true, false, false, false, false]);
    expect(queue.fills.at(-1)?.bought).toBeCloseTo((bought?.[1] as number) / 100, -6);
    expect(queue.fills.at(-1)?.free).toBeCloseTo(0, 1);
    opensAndGoesOn(engine, game);
  });

  it('keeps the operating minimum out of a purchase', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const game = third(engine);
    expect(engine.submitDecisions(game, { minimumCashShareOfDeposits: 1 }).ok).toBe(true);
    const deposits = game.summaries.at(-1)?.deposits ?? 0;
    expect(deposits).toBeGreaterThan(0);
    const queue = engine.securityQueue(game, [buy(48_000_000)]);
    expect(queue.minimumCash).toBeCloseTo(deposits / 100, 0);
    expect(queue.fills[0]?.bought).toBeCloseTo(queue.free, 2);
    const twin = engine.load(engine.save(game));
    engine.submitDecisions(twin, { minimumCashShareOfDeposits: 0 });
    const most = (g: GameState) => news(play(engine, g, buy(48_000_000)))[0]?.[1] as number;
    expect(most(twin) - most(game)).toBeGreaterThan(deposits / 2);
  });

  it('keeps the house’s minimum under a department head, on the ticket and in the month', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const game = third(engine);
    const deposits = game.summaries.at(-1)?.deposits ?? 0;
    const queue = (mode: 'manual' | 'delegated') => {
      expect(engine.submitDecisions(game, { modes: { funding: mode }, minimumCashShareOfDeposits: 1 }).issues).toEqual([]);
      return engine.securityQueue(game, [buy(48_000_000)]);
    };
    expect(queue('manual').minimumCash).toBeCloseTo(deposits / 100, 0);
    const house = queue('delegated');
    expect(house.minimumCash).toBeCloseTo((deposits / 100) * bankConfig.player.minimumCashShareOfDeposits, 0);
    // The month keeps the same: with the player's own share in force it would have left the whole of its deposits in cash.
    const own = engine.load(engine.save(game));
    engine.submitDecisions(own, { modes: { funding: 'manual' }, minimumCashShareOfDeposits: 1 });
    const most = (g: GameState) => news(play(engine, g, buy(48_000_000)))[0]?.[1] as number;
    expect(most(game) - most(own)).toBeGreaterThan(deposits / 2);
  });

  it('keeps back what is promised to borrowers and not yet paid out', () => {
    const bank = newBank();
    const plain = operatingMinimum(catalog, bank, 0.03);
    const { grid } = bank.loans;
    const promised = { ...grid, interbank: { earmarked: 1 }, ndfi: { pending: 20 }, abl: { pending: 300 }, warehouse: { pending: 4_000 } } as unknown as typeof grid;
    expect(operatingMinimum(catalog, { ...bank, loans: { ...bank.loans, grid: promised } }, 0.03)).toBe(plain + 4_321);
  });

  it('reckons the ticket as the month opens: what comes due is cash, and no longer there to sell', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const game = engine.newGame(setup({ rates }));
    engine.advanceMonth(game);
    const billed = (share: number): SecurityOrder => ({ kind: 'sell', classIndex: bill, share });
    play(engine, game, { kind: 'buy', classIndex: bill, designation: 'afs', maturityMonths: 3, amount: $(5_000_000) });
    engine.advanceMonth(game);
    engine.advanceMonth(game);
    const [due] = engine.securities(game).lots;
    expect(due).toMatchObject({ dueMonth: game.meta.monthIndex, par: 5_000_000 });
    const queue = engine.securityQueue(game, [billed(1)]);
    expect(queue.fills[0]?.raised).toBe(0);
    const cash = (game.summaries.at(-1)?.cash as number) / 100;
    expect(queue.free + queue.minimumCash).toBeGreaterThanOrEqual(cash + 5_000_000);
    expect(news(play(engine, game, billed(1)))).toEqual([['securities.sold.ust_bill', 0]]);
  });

  it('cuts a ladder evenly, and buys nothing with no cash left', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const game = engine.newGame(setup({ rates }));
    engine.advanceMonth(game);
    const ladder: SecurityOrder = { kind: 'ladder', classIndex: note, designation: 'afs', stepMonths: 24, longestMonths: 120, amount: $(60_000_000) };
    const turn = play(engine, game, ladder, buy(1_000_000));
    expect(news(turn).map(([control]) => control)).toEqual(['securities.bought.ust_note', 'securities.cut.ust_note', 'securities.cut.ust_note']);
    expect(news(turn)[2]?.[1]).toBe($(1_000_000));
    const rungs = engine.securities(game).lots.map((lot) => lot.par);
    expect(rungs).toHaveLength(5);
    expect(Math.max(...rungs) - Math.min(...rungs)).toBeLessThan(0.05);
    expect(rungs.reduce((sum, par) => sum + par, 0)).toBeCloseTo((news(turn)[0]?.[1] as number) / 100, 2);
  });

  it('buys with borrowed money where the advance, or the certificates, are ordered', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const base = engine.newGame(setup({ rates }));
    engine.submitDecisions(base, { homeLoanBank: true });
    while (!base.bank.borrowings.member) engine.advanceMonth(base);
    // Collateral for the advance.
    play(engine, base, buy(9_000_000, 'afs'));
    const most = (patch: Parameters<Engine['submitDecisions']>[1]) => {
      const game = engine.load(engine.save(base));
      expect(engine.submitDecisions(game, patch).issues).toEqual([]);
      const turn = play(engine, game, buy(48_000_000));
      return { bought: news(turn)[0]?.[1] as number, funding: news(turn, 'funding').map(([control]) => control) };
    };
    const own = most({});
    const advance = most({ advanceOrders: [{ amount: $(3_000_000), termMonths: 24 }] });
    expect(advance.funding).toContain('funding.advanceTaken');
    // The advance less the stock the lender has its members hold against it.
    expect(advance.bought - own.bought).toBeGreaterThan($(2_800_000));
    expect(advance.bought - own.bought).toBeLessThanOrEqual($(3_000_000));
    base.plan = null; // Its approved business plan holds what is raised in its first years: not what this is about.
    const plain = most({});
    const sold = most({ depositOrders: [{ product: 'brokered_cd', amount: $(2_000_000) }] });
    expect(sold.funding.some((control) => control.startsWith('deposits.sold.'))).toBe(true);
    expect(sold.bought - plain.bought).toBeGreaterThan($(1_900_000));
  });

  it('tells the ticket what is ordered in Funding: an advance, certificates, and both together', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const game = third(engine);
    const ordered = (advances: readonly number[], certificates: readonly number[]) => {
      const patch = { homeLoanBank: true, advanceOrders: advances.map((amount) => ({ amount: $(amount), termMonths: 24 })), depositOrders: certificates.map((amount) => ({ product: 'brokered_cd', amount: $(amount) })) };
      expect(engine.submitDecisions(game, patch).issues).toEqual([]);
      return engine.securityQueue(game, [buy(1_000_000)]).ordered;
    };
    expect(ordered([], [])).toBe(0);
    expect(ordered([3_000_000], [])).toBe(3_000_000);
    expect(ordered([], [2_000_000])).toBe(2_000_000);
    expect(ordered([3_000_000, 500_000], [2_000_000])).toBe(5_500_000);
  });

  it('prices the queue in order, again without an order taken out of it, and leaves the game as it was', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true });
    const game = third(engine);
    const before = engine.hash(game);
    const all = engine.securityQueue(game, [sell(0.5), sell(0.5), buy(25_000_000)]);
    const [half, quarter, purchase] = all.fills;
    expect((quarter?.raised ?? 0) / (half?.raised ?? 1)).toBeCloseTo(0.5, 3);
    expect(purchase?.cut).toBe(0);
    // Without the sales the purchase no longer has its cash.
    const alone = engine.securityQueue(game, [buy(25_000_000)]);
    expect(alone.fills[0]?.cut).toBeCloseTo(25_000_000 - alone.free, 1);
    expect(alone.free).toBe(all.free);
    expect(all.fills.at(-1)?.free).toBeCloseTo(all.free + (half?.raised ?? 0) + (quarter?.raised ?? 0) - 25_000_000, 1);
    expect(() => engine.securityQueue(game, [{ kind: 'sell', classIndex: 99, share: 1 }])).toThrow(RangeError);
    expect(engine.hash(game)).toBe(before);
  });

  describe('with its spare cash lent overnight', () => {
    /** The bank in its fifth month, most of its cash lent to other banks and little beside the minimum. */
    function lender(engine: Engine, over: Partial<NewGameSetup> = {}): GameState {
      const game = third(engine, over);
      const patch = { modes: { funding: 'manual', securities: 'manual', rateRisk: 'manual' }, spareCash: 'fedFundsSold', securitiesPolicy: { targetCashShareOfAssets: 0.05 } } as const;
      expect(engine.submitDecisions(game, patch).issues).toEqual([]);
      engine.advanceMonth(game);
      engine.advanceMonth(game);
      expect(game.bank.borrowings.fedFundsSold).toBeGreaterThan($(12_000_000));
      return game;
    }

    it.each(CHECKS)('buys with it and borrows nothing for it, checks %s', (_name, checkInvariants) => {
      const engine = createEngine(bankConfig, { checkInvariants });
      const game = lender(engine);
      const lent = game.bank.borrowings.fedFundsSold;
      const queue = engine.securityQueue(game, [buy(10_000_000)]);
      expect(queue.lentOvernight).toBe(lent / 100);
      expect(game.bank.borrowings.fedFundsSold).toBe(lent);
      expect(queue.fills[0]).toMatchObject({ bought: 10_000_000, cut: 0 });
      // The bank's own cash above its minimum went first.
      expect(queue.fills[0]?.lentOvernight).toBeCloseTo(queue.free - 10_000_000, 1);
      const turn = play(engine, game, buy(10_000_000));
      expect(news(turn)).toEqual([['securities.bought.ust_note', $(10_000_000)]]);
      expect(news(turn, 'funding').map(([control]) => control)).toEqual(['funding.lentOvernightReturned', 'funding.lentOvernightReturned']);
      expect(turn.changes.filter((change) => change.area === 'funding').map((change) => change.mode)).toEqual(['manual', 'manual']);
      expect(game.bank.borrowed).toBe(0);
      expect(game.bank.borrowings.fedFundsSold).toBeGreaterThan(0);
      opensAndGoesOn(engine, game);
    });

    it('spends no more than cash and overnight money above the minimum, and holds cash at the minimum until the funding step', () => {
      const engine = createEngine(bankConfig, { checkInvariants: true });
      const bank = structuredClone(lender(engine).bank);
      const book = bank.borrowings;
      const minimum = $(500_000);
      const period = bank.ledger.periods.at(-1)?.period as number;
      const cash = () => bank.ledger.balances[catalog.chart.leafByCode.get(catalog.roles.cash) as number] as number;
      const all = cash() + book.fedFundsSold;
      const lent = book.fedFundsSold;
      begin(bank, period + 1);
      const came = cash() + book.fedFundsSold - all;
      const { fills, calledBack, free } = fillSecurityOrders(catalog, bank, period + 1, rates, [buy(48_000_000), buy(1)], minimum);
      expect(free).toBe(all + came - minimum);
      expect(fills.map((fill) => fill.bought)).toEqual([free, 0]);
      expect(cash()).toBe(minimum);
      expect(book.fedFundsSold).toBe(0);
      expect(calledBack).toBe(lent);
    });

    it('earns the month’s interest on what was lent as it opened and what is still lent as it ends', () => {
      const engine = createEngine(bankConfig, { checkInvariants: true });
      const game = lender(engine);
      const opened = game.bank.borrowings.fedFundsSold;
      play(engine, game, buy(10_000_000));
      const { fedFundsSold, month } = game.bank.borrowings;
      expect(fedFundsSold).toBeLessThan(opened - $(7_000_000));
      expect(month.fedFundsSoldInterest).toBe(Math.round(((opened + fedFundsSold) * fedFundsSoldRate(catalog, game.rates)) / 24));
    });

    it('is forecast as it is then played', () => {
      const engine = calmEngine();
      const game = lender(engine, { businessModel: 'consumer' });
      expect(engine.submitDecisions(game, { orders: [buy(10_000_000)] }).ok).toBe(true);
      const seen = engine.forecast(engine.loadForecast(engine.forecastPacket(game)), { months: 1 }).months[0];
      const played = engine.advanceMonth(game).summary;
      expect(seen).toMatchObject({ securities: played.securities, cash: played.cash, netIncome: played.netIncome });
    });
  });

  it('is forecast as it is then played, from a packet and from the game', () => {
    const engine = calmEngine();
    const game = third(engine, { businessModel: 'consumer' });
    expect(engine.submitDecisions(game, { orders: [sell(), sell(), buy(48_000_000)], modes: { rateRisk: 'manual' } }).ok).toBe(true);
    const seen = engine.forecast(engine.loadForecast(engine.forecastPacket(game)), { months: 1 }).months[0];
    expect(engine.project(game, 1)[0]).toMatchObject({ securities: seen?.securities, cash: seen?.cash });
    const played = engine.advanceMonth(game).summary;
    expect(played.securities).toBeLessThan($(48_000_000));
    expect(seen).toMatchObject({ securities: played.securities, cash: played.cash });
  });
});
