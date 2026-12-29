/**
 * Orders for the bank's securities, from the ticket to the month's end: what a transfer moves, what is
 * amortized, what a sale out of held to maturity takes, and what a queue of orders can spend.
 */
import { bankConfig } from '@denovo/config';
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
const passThrough = at('agency_mbs_30');

type Engine = ReturnType<typeof createEngine>;
const CHECKS = [['on', true], ['off', false]] as const;
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'BOND-1', bankName: 'Ladder Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), style: 'handsOn', ...over });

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
