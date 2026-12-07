/**
 * Read model for Lending > Loan sales (07_lending_and_credit.md §11; 19_ui_ux_spec.md §3):
 * the mortgages the bank makes to be sold, and what its loans would bring if it sold them out
 * of the portfolio today.
 */
import type { LoanFamily } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { loansApart } from '../bank/material';
import { benchmarkRate } from '../bank/market-rates';
import { heldForSale, mortgagePrice, noteDiscount, poolPrice } from '../bank/sales';
import { createLossRates, lossRates } from '../credit/losses';
import { LATE, LATE_SLOTS, lateIn } from '../kernels/loan-grid';
import type { RegionalModel } from '../regional/model';
import { createConditionsWork, playerConditions } from './credit';
import type { FranchiseModel } from './franchise';
import { saleMarketOf } from './sales';
import type { GameState } from './state';

const CENTS = 100;

/** A mortgage product that can be made for sale. Dollars. */
export interface MortgageSaleView {
  readonly id: string;
  readonly name: string;
  /** True where the bank offers the product, or is adding it. */
  readonly offered: boolean;
  /** The share of its new loans the bank makes to be sold. */
  readonly share: number;
  /** How many of the credit tiers, strongest first, buyers take; the rest stay on the bank's books. */
  readonly tiers: number;
  /** What a buyer would pay today for a loan made at the bank's rate, as a share of what is owed; and the margin in it. */
  readonly price: number;
  readonly margin: number;
  /** Held for sale now: what is owed, and what it is carried at. */
  readonly owed: number;
  readonly carried: number;
  /** Last month: made for sale, sold, the gain or loss on what was sold, the commissions paid, and what was written off loans still held (written back, below zero). */
  readonly month: { readonly made: number; readonly sold: number; readonly gain: number; readonly commission: number; readonly marked: number };
}

/** A loan product's paying loans, as a pool that could be sold. Dollars. */
export interface PoolSaleView {
  readonly id: string;
  readonly name: string;
  readonly family: LoanFamily;
  /** What can be sold: paying loans but for those kept one by one and those on modified terms. */
  readonly sellable: number;
  /** Their rate, the market's rate for new loans like them, and what a buyer would pay today as a share of what is owed. */
  readonly rate: number;
  readonly marketRate: number;
  readonly price: number;
  /** The share queued to be sold in the coming month; 0 where none. */
  readonly queued: number;
  /** Last month: sold, and what it brought. */
  readonly month: { readonly sold: number; readonly proceeds: number };
}

/** A loan product's loans in default, as they could be sold. Dollars. */
export interface NoteSaleView {
  readonly id: string;
  readonly name: string;
  /** Loans 90 days late, and loans written down and waiting for their collateral, but for those kept one by one; and what a buyer would pay for all of them today. */
  readonly overdue: number;
  readonly writtenDown: number;
  readonly brings: number;
  readonly queued: number;
  readonly month: { readonly sold: number; readonly proceeds: number };
}

export interface LoanSalesView {
  readonly mortgages: readonly MortgageSaleView[];
  readonly pools: readonly PoolSaleView[];
  readonly notes: readonly NoteSaleView[];
  /** The market today: the margin on a 30-year mortgage at the market's rate, what it is in ordinary times and its bounds; what every discount is multiplied by (1 in ordinary credit markets); the commission on a mortgage sold; and what a buyer takes off loans in default. */
  readonly market: { readonly margin: number; readonly ordinaryMargin: number; readonly lowestMargin: number; readonly highestMargin: number; readonly stress: number; readonly commission: number; readonly noteDiscount: number };
  /**
   * Forward sales (07 §16): the share of the mortgages made for sale that is sold forward as they are made, and what that costs as a share of what is sold.
   * Dollars: of the loans held for sale now, what is sold forward, and the price it will be delivered at as a share of what is owed (0 where none is).
   * Last month: sold forward, delivered, and what the forward sales brought over what the market paid on the day, less their cost (below zero: under).
   */
  readonly forward: { readonly share: number; readonly cost: number; readonly sold: number; readonly price: number; readonly month: { readonly sold: number; readonly delivered: number; readonly gain: number } };
  /** Dollars. Held for sale now; and last month: made for sale, sold, gains and losses on every kind of sale, and commissions. */
  readonly totals: { readonly heldForSale: number; readonly made: number; readonly sold: number; readonly gain: number; readonly commission: number; readonly poolSold: number; readonly poolGain: number; readonly noteSold: number; readonly noteChargedOff: number };
}

export function loanSalesView(catalog: Catalog, regional: RegionalModel | null, franchise: FranchiseModel | null, state: GameState): LoanSalesView {
  const { loans } = state.bank;
  const { grid, sales } = loans;
  const { settings, rates } = state;
  const config = catalog.config.sales;
  const market = saleMarketOf(catalog, state.macro);
  const dollars = (amount: number) => amount / CENTS;
  const { tiers, buckets, balance, coupon, late, modified } = grid;
  const perProduct = tiers * buckets;
  const middle = Math.floor(catalog.tiers / 2);

  const mortgages: MortgageSaleView[] = [];
  catalog.loans.forEach((product, p) => {
    const terms = catalog.loanSale[p];
    if (!terms) return;
    const offered = settings.loanOffered[p] === true || (settings.loanOpens[p] as number) >= 0;
    const held = (sales.par[p] as number) > 0;
    // A product the bank neither makes nor holds for sale has nothing to show.
    if (!offered && !held && (sales.month.sold[p] as number) === 0) return;
    const tierAdd = catalog.config.tiers[product.credit.tiers].rateAdd[middle] as number;
    const level = catalog.config.tiers.pricingLevels[(settings.loanPricingLevel[p] as number) - 1];
    const quote = benchmarkRate(rates, product.rate.benchmark) + product.rate.spread + tierAdd + (level?.dispersions ?? 0) * catalog.config.standin.loans.rateDispersion;
    mortgages.push({
      id: product.id,
      name: product.name,
      offered,
      share: settings.loanSales.mortgageShare[p] as number,
      tiers: terms.tiers,
      price: mortgagePrice(catalog, p, quote, tierAdd, rates, market),
      margin: market.margin * terms.margin,
      owed: dollars(sales.par[p] as number),
      carried: dollars((sales.cost[p] as number) - (sales.writtenDown[p] as number)),
      month: { made: dollars(sales.month.made[p] as number), sold: dollars(sales.month.sold[p] as number), gain: dollars(sales.month.gain[p] as number), commission: dollars(sales.month.commission[p] as number), marked: dollars(sales.month.marked[p] as number) },
    });
  });

  // What the month's credit conditions make of each cohort, as a buyer would reckon it.
  const loss = createLossRates(grid);
  lossRates(catalog.credit, grid, 0, playerConditions(catalog, regional, franchise, state, createConditionsWork(catalog), false), loss);
  const apart = loans.material.loans.length > 0 ? loansApart(grid, loans.material, state.meta.monthIndex, { paying: new Float64Array(grid.cells), late: new Float64Array(grid.cells * LATE_SLOTS) }) : null;
  const discount = noteDiscount(catalog, market);
  const queuedFor = (p: number, kind: 'paying' | 'defaulted') => settings.poolSales.find((sale) => sale.product === p && sale.kind === kind)?.share ?? 0;
  const pools: PoolSaleView[] = [];
  const notes: NoteSaleView[] = [];
  catalog.loans.forEach((product, p) => {
    let sellable = 0;
    let weighted = 0;
    let brings = 0;
    let overdue = 0;
    let written = 0;
    let waiting = 0;
    let noteBrings = 0;
    const forecloses = Boolean(catalog.loanProperty[p]);
    if (late && forecloses) for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) waiting += late[cell * LATE_SLOTS + LATE.liquidation] as number;
    const worth = forecloses && waiting > 0 ? Math.min(1, (loans.workouts.foreclosing[p] as number) / waiting) : 1;
    for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) {
      const held = balance[cell] as number;
      if (held === 0) continue;
      // Last month's new loans are a month old when the coming month's sale is made: they can be sold with the rest.
      const paying = held - (late ? lateIn(late, cell) : 0) - (apart ? (apart.paying[cell] as number) : 0) - (modified ? (modified[cell] as number) : 0);
      if (paying > 0) {
        sellable += paying;
        weighted += paying * (coupon[cell] as number);
        brings += paying * poolPrice(catalog, grid, cell, loss, rates, market);
      }
      if (!late) continue;
      const slot = cell * LATE_SLOTS;
      const late90 = Math.max(0, (late[slot + LATE.days90] as number) - (apart ? (apart.late[slot + LATE.days90] as number) : 0));
      const down = Math.max(0, (late[slot + LATE.liquidation] as number) - (apart ? (apart.late[slot + LATE.liquidation] as number) : 0));
      overdue += late90;
      written += down;
      noteBrings += late90 * Math.max(0, 1 - (loss.loss[cell] as number)) * (1 - discount) + down * worth * (1 - discount);
    }
    const tierAdd = catalog.config.tiers[product.credit.tiers].rateAdd[middle] as number;
    if (sellable > 0 || (sales.month.poolSold[p] as number) > 0) {
      pools.push({
        id: product.id,
        name: product.name,
        family: product.family,
        sellable: dollars(sellable),
        rate: sellable > 0 ? weighted / sellable : 0,
        marketRate: benchmarkRate(rates, product.rate.benchmark) + product.rate.spread + tierAdd,
        price: sellable > 0 ? brings / sellable : 0,
        queued: queuedFor(p, 'paying'),
        month: { sold: dollars(sales.month.poolSold[p] as number), proceeds: dollars(sales.month.poolProceeds[p] as number) },
      });
    }
    if (overdue + written > 0 || (sales.month.noteSold[p] as number) > 0) {
      notes.push({
        id: product.id,
        name: product.name,
        overdue: dollars(overdue),
        writtenDown: dollars(written),
        brings: dollars(noteBrings),
        queued: queuedFor(p, 'defaulted'),
        month: { sold: dollars(sales.month.noteSold[p] as number), proceeds: dollars(sales.month.noteProceeds[p] as number) },
      });
    }
  });
  const sum = (list: Float64Array) => {
    let total = 0;
    for (let i = 0; i < list.length; i++) total += list[i] as number;
    return total;
  };
  return {
    mortgages,
    pools,
    notes,
    market: { margin: market.margin, ordinaryMargin: config.mortgage.margin.ordinary, lowestMargin: config.mortgage.margin.lowest, highestMargin: config.mortgage.margin.highest, stress: market.stress, commission: config.mortgage.commission, noteDiscount: discount },
    forward: (() => {
      const { forward, forwardPrice, month } = state.bank.loans.sales;
      const total = (values: ArrayLike<number>) => Array.from(values).reduce((sum, value) => sum + value, 0);
      const sold = total(forward);
      const worth = Array.from(forward).reduce((sum, value, p) => sum + value * (forwardPrice[p] as number), 0);
      return { share: state.settings.mortgageForwardShare, cost: catalog.config.hedges.forwardSales.cost, sold: sold / CENTS, price: sold > 0 ? worth / sold : 0, month: { sold: total(month.forwardSold) / CENTS, delivered: total(month.forwardDelivered) / CENTS, gain: total(month.forwardGain) / CENTS } };
    })(),
    totals: {
      heldForSale: dollars(heldForSale(sales)),
      made: dollars(sum(sales.month.made)),
      sold: dollars(sum(sales.month.sold)),
      gain: dollars(sum(sales.month.gain) - sum(sales.month.marked)),
      commission: dollars(sum(sales.month.commission)),
      poolSold: dollars(sum(sales.month.poolSold)),
      poolGain: dollars(sum(sales.month.poolProceeds) - sum(sales.month.poolSold)),
      noteSold: dollars(sum(sales.month.noteSold)),
      noteChargedOff: dollars(sum(sales.month.noteSold) - sum(sales.month.noteProceeds)),
    },
  };
}
