/**
 * What the bank's charter costs and holds (10_capital_and_regulation.md §1, §11): its supervisor's
 * assessments, and a member of the Federal Reserve's Reserve Bank stock (5.6.1). Who examines it
 * is `supervision.ts`'s (`examinerOf`), and a conversion to another charter an application
 * (`applications.ts`).
 *
 * The operating cost lines hold the assessments of the config's standard charter (a state's): a
 * national bank pays the difference between its schedule and that one over them. A national or a
 * state member bank subscribes for Reserve Bank stock of a share of its capital stock and surplus
 * and pays in half, settled every month against what its charter calls for, so that a conversion
 * buys or redeems it; the stock earns its dividend month by month, weighs nothing in risk-weighted
 * assets, and is redeemed at par.
 */
import type { Charter } from '@denovo/config';
import { credit, debit, post } from '../accounting/ledger';
import { ledgerBalance, type PlayerBank } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { benchmarkRate, type MarketRates } from '../bank/market-rates';
import { totalAssets } from '../bank/measures';
import type { AddedCosts } from '../bank/opex';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { priceLevel } from './compliance';
import type { GameState } from './state';

const CENTS = 100;

/** A charter's assessments a year on assets of `assets` dollars, dollars. */
export function charterFees(catalog: Catalog, charter: Charter, assets: number): number {
  const schedule = catalog.config.charters.fees[charter];
  let fees = schedule.fixed;
  let floor = 0;
  for (const tier of schedule.tiers) {
    const top = tier.upTo ?? Number.POSITIVE_INFINITY;
    fees += Math.max(0, Math.min(assets, top) - floor) * tier.rate;
    if (assets <= top) break;
    floor = top;
  }
  return fees;
}

/** What the bank's charter costs a year beyond the operating cost lines, on its assets as the last month ended: dollars at opening prices. */
export function charterCosts(catalog: Catalog, state: GameState, month: number): AddedCosts | undefined {
  const { standard, line } = catalog.config.charters;
  if (state.setup.charter === standard) return undefined;
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  const beyond = charterFees(catalog, state.setup.charter, assets) - charterFees(catalog, standard, assets);
  return beyond === 0 ? undefined : { annual: { [line]: beyond / priceLevel(catalog, month) }, oneTime: {} };
}

/** True where a bank of this charter is a member of the Federal Reserve. */
export const reserveMember = (catalog: Catalog, charter: Charter): boolean => catalog.config.charters.reserveBankStock.charters.includes(charter);

/** The Reserve Bank stock a bank of `charter` holds paid in, cents: a share of its capital stock and surplus, half of the subscription. */
export function reserveStockRequired(catalog: Catalog, bank: PlayerBank, charter: Charter): number {
  if (!reserveMember(catalog, charter)) return 0;
  const rule = catalog.config.charters.reserveBankStock;
  const { roles } = catalog;
  const capitalStock = -(ledgerBalance(catalog, bank.ledger, roles.commonStock) + ledgerBalance(catalog, bank.ledger, roles.surplus));
  return Math.max(0, roundHalfAway(capitalStock * rule.subscription * rule.paidIn));
}

/** The Reserve Bank stock the bank holds, cents. */
export const reserveStockHeld = (catalog: Catalog, bank: PlayerBank): number => ledgerBalance(catalog, bank.ledger, catalog.roles.reserveBankStock);

/** Brings the Reserve Bank stock to what the charter calls for, bought and redeemed at par in cash. Returns the cash paid; below zero where stock was redeemed. */
export function settleReserveStock(catalog: Catalog, bank: PlayerBank, period: number, charter: Charter): number {
  const change = reserveStockRequired(catalog, bank, charter) - reserveStockHeld(catalog, bank);
  if (change === 0) return 0;
  const { roles } = catalog;
  const amount = cents(Math.abs(change));
  post(catalog.chart, bank.ledger, { period, phase: 'funding', source: change > 0 ? 'reserveBank.stockBought' : 'reserveBank.stockRedeemed', lines: change > 0 ? [debit(roles.reserveBankStock, amount), credit(roles.cash, amount)] : [debit(roles.cash, amount), credit(roles.reserveBankStock, amount)] });
  return change;
}

/** The dividend Reserve Bank stock pays a year: the config's, or at a large bank the lesser of it and the benchmark's yield. */
export function reserveDividendRate(catalog: Catalog, rates: MarketRates, assets: number): number {
  const rule = catalog.config.charters.reserveBankStock;
  return assets > rule.largeBankAssets * CENTS ? Math.max(0, Math.min(rule.dividend, benchmarkRate(rates, rule.largeBankBenchmark))) : rule.dividend;
}

/** The month's dividend on the Reserve Bank stock held, paid in cash. Returns it, cents. */
export function payReserveDividend(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates): number {
  const held = reserveStockHeld(catalog, bank);
  if (!(held > 0)) return 0;
  const dividend = roundHalfAway((held * reserveDividendRate(catalog, rates, totalAssets(catalog, bank.ledger.balances))) / MONTHS_PER_YEAR);
  if (dividend > 0) post(catalog.chart, bank.ledger, { period, phase: 'funding', source: 'reserveBank.dividend', lines: [debit(catalog.roles.cash, cents(dividend)), credit(catalog.roles.reserveBankDividends, cents(dividend))] });
  return dividend;
}
