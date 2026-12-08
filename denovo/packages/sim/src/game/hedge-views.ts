/**
 * Read model for Treasury > Hedges (09_securities_alm_irr.md §6, §7; 19_ui_ux_spec.md §3): the
 * swaps, caps and floors the bank holds and what each is worth, what a dealer would write a new
 * one at, what there is to hedge and how much of it is, the cash the dealer holds, and what the
 * hedges have put into income. Dollars.
 */
import { HEDGE_INSTRUMENTS, HEDGED_ITEMS, type HedgedItem, type HedgeInstrument } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { closeValue, collateralRate, collateralRequired, dealerSpread, HEDGE_ACCOUNTING, HEDGE_ITEM, hedgeSettlement, hedgeTotals, hedgingOpen, quoteHedge } from '../bank/hedges';
import { benchmarkRate } from '../bank/market-rates';
import { roundHalfAway } from '../core/money';
import { totalAssets } from '../bank/measures';
import { hedgedItems } from '../bank/rate-positions';
import { MONTHS_PER_YEAR } from '../core/time';
import type { HedgeOrder } from './decisions';
import { gamePositions } from './rate-risk-views';
import { fundingStandingOf } from './sales';
import type { GameState } from './state';

const CENTS = 100;
/** The terms a quote is given for, months: each instrument shows those it is written for. */
const QUOTED_MONTHS = [12, 24, 36, 60, 84, 120];
/** The notional a quote is reckoned on, cents: a premium is shown as a share of it. */
const QUOTED_NOTIONAL = 100_000_000;

export interface HedgeView {
  readonly id: number;
  readonly instrument: HedgeInstrument;
  readonly name: string;
  readonly accounting: 'fairValue' | 'cashFlow';
  readonly item: HedgedItem;
  readonly notional: number;
  /** The fixed rate of a swap; the strike of a cap or a floor. */
  readonly rate: number;
  readonly termMonths: number;
  /** Monthly settlements still to come, and the month of the game in which the last is made. */
  readonly monthsLeft: number;
  readonly endsMonth: number;
  /** What it is carried at, and what closing it in the coming month would bring at today's rates (below zero: cost). */
  readonly value: number;
  readonly closeValue: number;
  /** What an option cost, and what of that has not yet been taken to income. */
  readonly premium: number;
  readonly premiumLeft: number;
  /** What it paid the bank in the last month it settled (below zero: cost it), and what it would pay over a year with the index where it is, an option's premium for the year taken off. */
  readonly settled: number;
  readonly yearAtTodaysRates: number;
  /** The share of its notional still accounted for as a hedge (1 until it outgrows what it hedges), and what the rest is worth: its gains and losses go to income. */
  readonly designated: number;
  readonly outside: number;
}

export interface HedgeInstrumentView {
  readonly id: HedgeInstrument;
  readonly name: string;
  readonly accounting: 'fairValue' | 'cashFlow';
  readonly item: HedgedItem;
  readonly shortestMonths: number;
  readonly longestMonths: number;
  /** Notional of what the bank holds of it. */
  readonly held: number;
  /** What a dealer would write one at today, by term: a swap's fixed rate; an option's strike where the bank names none, and its premium as a share of the notional (and as a rate a year over its life). */
  readonly quotes: readonly { readonly termMonths: number; readonly rate: number; readonly premiumShare: number; readonly premiumPerYear: number }[];
}

export interface HedgedItemView {
  readonly id: HedgedItem;
  /** What there is to hedge, what it earns or pays a year by balance, the notional set against it, and what more could be. */
  readonly amount: number;
  readonly rate: number;
  readonly hedged: number;
  readonly room: number;
  readonly beyond: boolean;
}

export interface HedgesView {
  /** False while no dealer will write the bank a new hedge, on its capital. */
  readonly open: boolean;
  /** The rate the floating side of every hedge follows, and where it stands. */
  readonly index: { readonly id: string; readonly rate: number };
  /** What a dealer takes a year from a bank of this size; the smallest hedge it writes; and the most hedges a bank holds. */
  readonly dealerSpread: number;
  readonly smallestNotional: number;
  readonly mostHedges: number;
  readonly instruments: readonly HedgeInstrumentView[];
  readonly items: readonly HedgedItemView[];
  readonly hedges: readonly HedgeView[];
  /** What hedges closed early brought (below zero: cost) and is still to be taken to income, by the months that is spread over. */
  readonly deferred: readonly { readonly instrument: HedgeInstrument; readonly accounting: 'fairValue' | 'cashFlow'; readonly amount: number; readonly monthsLeft: number }[];
  readonly totals: {
    readonly notional: number;
    /** Hedges with a gain and with a loss, and the one less the other. */
    readonly gains: number;
    readonly losses: number;
    readonly value: number;
    /** What fair-value hedges have added to what the hedged loans are carried at (below zero: taken off); and what cash-flow hedges hold in accumulated other comprehensive income, before tax. */
    readonly adjustment: number;
    readonly otherComprehensiveIncome: number;
    /** Cash the dealer holds, what it now requires, and what the cash earns a year. */
    readonly collateral: number;
    readonly collateralRequired: number;
    readonly collateralRate: number;
    /** What the hedges would put into income over a year with the index where it is. */
    readonly yearAtTodaysRates: number;
  };
  /** Last month: interest the hedges received less paid, premiums and what hedges closed early left taken to income, interest on the cash posted; and the notional struck, closed and ended, the premiums paid and what closing brought. */
  readonly month: { readonly interest: number; readonly premiumExpensed: number; readonly released: number; readonly collateralInterest: number; readonly opened: number; readonly closed: number; readonly ended: number; readonly premiumsPaid: number; readonly closeProceeds: number };
  /** The orders queued for the coming month. */
  readonly orders: readonly HedgeOrder[];
}

/**
 * The game with its book of hedges as it would stand had `orders` been filled today, on today's
 * terms and with no limit: for showing what a hedge would do to the measures of interest-rate
 * risk before it is ordered (09 §6). Nothing is posted and the game itself is untouched. A hedge
 * struck is carried at what was paid for it, as on the day it is struck; one closed leaves what
 * it would bring.
 */
export function withHedgeOrders<S extends Pick<GameState, 'bank' | 'rates' | 'meta'>>(catalog: Catalog, state: S, orders: readonly HedgeOrder[]): S {
  const { bank, rates } = state;
  const assets = totalAssets(catalog, bank.ledger.balances);
  const book = structuredClone(bank.hedges);
  for (const order of orders) {
    if (order.kind === 'close') {
      const at = book.held.findIndex((hedge) => hedge.id === order.hedge);
      const hedge = book.held[at];
      if (!hedge) continue;
      book.held.splice(at, 1);
      const proceeds = closeValue(catalog, rates, assets, hedge);
      // As closing books it: the part no longer accounted for as a hedge has gone to income.
      const kept = proceeds - hedge.outside - (hedge.designated === 1 ? 0 : roundHalfAway((proceeds - hedge.value) * (1 - hedge.designated)));
      const left = HEDGE_ACCOUNTING[hedge.instrument] === 'fairValue' ? kept : kept - hedge.premiumLeft;
      if (left !== 0) book.deferred.push({ instrument: hedge.instrument, amount: left, left: hedge.left });
    } else {
      const quote = quoteHedge(catalog, rates, assets, order.instrument, order.notional, order.termMonths, order.strike);
      book.held.push({ id: book.nextId, instrument: order.instrument, notional: order.notional, rate: quote.rate, termMonths: order.termMonths, left: order.termMonths, opened: state.meta.monthIndex, premium: quote.premium, premiumLeft: quote.premium, value: quote.premium, settled: 0, designated: 1, outside: 0 });
      book.nextId += 1;
    }
  }
  return { ...state, bank: { ...bank, hedges: book } };
}

export function hedgesView(catalog: Catalog, state: Pick<GameState, 'bank' | 'rates' | 'settings' | 'decisions' | 'meta' | 'macro' | 'runs'>): HedgesView {
  const config = catalog.config.hedges;
  const { bank, rates } = state;
  const book = bank.hedges;
  const assets = totalAssets(catalog, bank.ledger.balances);
  const index = benchmarkRate(rates, config.index);
  const totals = hedgeTotals(book);
  const items = hedgedItems(catalog, bank, gamePositions(catalog, state));
  /** What a hedge pays over a year with the index where it is, less a year of its premium, cents. */
  const year = (hedge: (typeof book.held)[number]) => hedgeSettlement(hedge, index) * MONTHS_PER_YEAR - (hedge.premium / hedge.termMonths) * MONTHS_PER_YEAR;
  const hedges = book.held.map((hedge): HedgeView => ({
    id: hedge.id,
    instrument: hedge.instrument,
    name: config.instruments[hedge.instrument].name,
    accounting: HEDGE_ACCOUNTING[hedge.instrument],
    item: HEDGE_ITEM[hedge.instrument],
    notional: hedge.notional / CENTS,
    rate: hedge.rate,
    termMonths: hedge.termMonths,
    monthsLeft: hedge.left,
    endsMonth: state.meta.monthIndex + hedge.left - 1,
    value: hedge.value / CENTS,
    closeValue: closeValue(catalog, rates, assets, hedge) / CENTS,
    premium: hedge.premium / CENTS,
    premiumLeft: hedge.premiumLeft / CENTS,
    settled: hedge.settled / CENTS,
    yearAtTodaysRates: year(hedge) / CENTS,
    designated: hedge.designated,
    outside: hedge.outside / CENTS,
  }));
  const month = book.month;
  return {
    open: hedgingOpen(catalog, fundingStandingOf(catalog, state)),
    index: { id: config.index, rate: index },
    dealerSpread: dealerSpread(catalog, assets),
    smallestNotional: config.smallestNotional,
    mostHedges: config.mostHedges,
    instruments: HEDGE_INSTRUMENTS.map((id): HedgeInstrumentView => {
      const terms = config.instruments[id];
      return {
        id,
        name: terms.name,
        accounting: HEDGE_ACCOUNTING[id],
        item: HEDGE_ITEM[id],
        shortestMonths: terms.shortestMonths,
        longestMonths: terms.longestMonths,
        held: book.held.reduce((sum, hedge) => sum + (hedge.instrument === id ? hedge.notional : 0), 0) / CENTS,
        quotes: QUOTED_MONTHS.filter((months) => months >= terms.shortestMonths && months <= terms.longestMonths).map((termMonths) => {
          const quote = quoteHedge(catalog, rates, assets, id, QUOTED_NOTIONAL, termMonths);
          const premiumShare = quote.premium / QUOTED_NOTIONAL;
          return { termMonths, rate: quote.rate, premiumShare, premiumPerYear: (premiumShare / termMonths) * MONTHS_PER_YEAR };
        }),
      };
    }),
    items: HEDGED_ITEMS.map((id, at): HedgedItemView => {
      const amount = items.amounts[at] as number;
      const hedged = totals.notional[at] as number;
      return { id, amount: amount / CENTS, rate: items.rates[at] as number, hedged: hedged / CENTS, room: Math.max(0, amount - hedged) / CENTS, beyond: hedged > amount };
    }),
    hedges,
    deferred: book.deferred.map((entry) => ({ instrument: entry.instrument, accounting: HEDGE_ACCOUNTING[entry.instrument], amount: entry.amount / CENTS, monthsLeft: entry.left })),
    totals: {
      notional: totals.notional.reduce((sum, amount) => sum + amount, 0) / CENTS,
      gains: totals.gains / CENTS,
      losses: totals.losses / CENTS,
      value: (totals.gains - totals.losses) / CENTS,
      adjustment: totals.adjustment / CENTS,
      otherComprehensiveIncome: totals.oci / CENTS,
      collateral: book.collateral / CENTS,
      collateralRequired: collateralRequired(catalog, book) / CENTS,
      collateralRate: collateralRate(catalog, rates),
      yearAtTodaysRates: book.held.reduce((sum, hedge) => sum + year(hedge), 0) / CENTS,
    },
    month: { interest: (month.assetInterest + month.fundingInterest) / CENTS, premiumExpensed: month.premiumExpensed / CENTS, released: month.released / CENTS, collateralInterest: month.collateralInterest / CENTS, opened: month.opened / CENTS, closed: month.closed / CENTS, ended: month.ended / CENTS, premiumsPaid: month.premiumsPaid / CENTS, closeProceeds: month.closeProceeds / CENTS },
    orders: state.settings.hedgeOrders.map((order) => ({ ...order })),
  };
}
