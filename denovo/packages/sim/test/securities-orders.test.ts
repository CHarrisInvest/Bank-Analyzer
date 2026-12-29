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
  marketRatesFromMacro,
  markSecurities,
  money,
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
