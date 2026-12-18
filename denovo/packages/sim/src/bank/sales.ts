/**
 * Selling loans (07_lending_and_credit.md §11), in integer cents.
 *
 * Mortgages made for sale. A share of the month's closings of a mortgage product is not put on
 * the books as loans: it is held for sale, at what it cost (what was lent less the fee taken),
 * and sold the month after to the agencies or an aggregator, servicing released. What a buyer
 * pays is what is owed plus a margin that widens when rates have fallen and thins when they
 * have risen, and more or less as the loans' rate stands above or below the market's on the day
 * of the sale: a loan priced a month or two before it is sold takes the move in rates between.
 * While they are held the loans are carried at the lower of cost and what they would bring. A
 * share of them can be sold forward on the day they are made (07 §11, §16): that share is then
 * delivered at the price of that day, whatever rates have done since, for a cost.
 *
 * Sales from the portfolio. A share of a product's paying loans is sold as a pool for the
 * present value of its loans at the market's yield for their credit, less what a buyer takes
 * off for liquidity and for losses the pool is expected to make beyond the ordinary. Loans in
 * default are sold for a share of what they should still bring.
 *
 * What the bank pays the partners who send it loans (07 §14) is kept here too: it is carried
 * against the loans and written off over their lives.
 */
import { credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { exp } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { monthlyHazard, type LossRates } from '../credit/losses';
import { probabilityAt } from '../credit/model';
import type { LoanGrid } from '../kernels/loan-grid';
import type { Catalog } from './catalog';
import { benchmarkRate, type MarketRates } from './market-rates';

/** The month's selling and dealing, by loan product, cents. */
export interface SalesMonth {
  /** Mortgages made for sale (what is owed on them), and mortgages sold: what was owed, and what they brought over or under what they were carried at. */
  readonly made: Float64Array;
  readonly sold: Float64Array;
  readonly gain: Float64Array;
  /** Loans held for sale written down to what they would bring (above zero), or back up. */
  readonly marked: Float64Array;
  /** Mortgages sold forward as they were made; those delivered into forward sales; and what the forward sales brought over what the market paid on the day, less their cost (below zero: under). */
  readonly forwardSold: Float64Array;
  readonly forwardDelivered: Float64Array;
  readonly forwardGain: Float64Array;
  /** Paying loans sold from the portfolio and what they brought; loans in default sold and what they brought. */
  readonly poolSold: Float64Array;
  readonly poolProceeds: Float64Array;
  readonly noteSold: Float64Array;
  readonly noteProceeds: Float64Array;
  /** Loans sent by partners, and what the partners were paid for them. */
  readonly partnerLent: Float64Array;
  readonly partnerFees: Float64Array;
  /** Parts of other banks' loans bought. */
  readonly bought: Float64Array;
  /** What the guarantors charged, and what other banks paid for the servicing of the parts of loans they hold. */
  readonly guaranteeFees: Float64Array;
  readonly servicingFees: Float64Array;
}

export interface Execution {
  product:number;
  adjustment:number;
  purchased:boolean;
}

export interface SalesBook {
  /** Agreed delivery terms survive suspension and policy changes. */
  execution?:Execution;
  /** Loans held for sale, by product: what is owed on them, what they cost, and how far they have been written down from that. */
  par: Float64Array;
  cost: Float64Array;
  writtenDown: Float64Array;
  /** Their rate, and what their borrowers' credit tiers add to the product's rate, each weighted by what is owed. */
  coupon: Float64Array;
  tierAdd: Float64Array;
  /** Interest they have earned, to be collected when they are sold. */
  accrued: Float64Array;
  /** What of them is sold forward (what is owed on it), and the price it is sold at, as a share of what is owed. */
  forward: Float64Array;
  forwardPrice: Float64Array;
  /** Fees paid to partners for loans of each product and not yet expensed. */
  deferredCosts: Float64Array;
  month: SalesMonth;
}

export function createSalesBook(products: number): SalesBook {
  const each = () => new Float64Array(products);
  return {
    par: each(),
    cost: each(),
    writtenDown: each(),
    coupon: each(),
    tierAdd: each(),
    accrued: each(),
    forward: each(),
    forwardPrice: each(),
    deferredCosts: each(),
    month: { made: each(), sold: each(), gain: each(), marked: each(), forwardSold: each(), forwardDelivered: each(), forwardGain: each(), poolSold: each(), poolProceeds: each(), noteSold: each(), noteProceeds: each(), partnerLent: each(), partnerFees: each(), bought: each(), guaranteeFees: each(), servicingFees: each() },
  };
}

/** Starts a month: nothing has been done yet. */
export function beginSalesMonth(book: SalesBook): void {
  for (const list of Object.values(book.month) as Float64Array[]) list.fill(0);
}

/** What loans held for sale are carried at, cents. */
export function heldForSale(book: SalesBook): number {
  let total = 0;
  for (let p = 0; p < book.cost.length; p++) total += (book.cost[p] as number) - (book.writtenDown[p] as number);
  return total;
}

/**
 * The market loans are sold into this month. `margin`: what a buyer pays over what is owed for
 * a 30-year mortgage at the market's rate. `stress`: what every discount is multiplied by, 1 in
 * ordinary credit markets.
 */
export interface SaleMarket {
  readonly margin: number;
  readonly stress: number;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * The market for loans where the mortgage rate has fallen by `rateFall` over a year (below zero
 * where it has risen) and the corporate bond spread stands `spread` over its usual level.
 */
export function saleMarket(catalog: Catalog, rateFall: number, spread: number): SaleMarket {
  const { margin } = catalog.config.sales.mortgage;
  return { margin: clamp(margin.ordinary * exp(margin.perRateFall * rateFall), margin.lowest, margin.highest), stress: creditStress(catalog, spread) };
}

/** How stressed credit markets are where the corporate bond spread stands `spread` over its usual level: 1 at rest, up to the highest. */
export function creditStress(catalog: Catalog, spread: number): number {
  const { spreadSensitivity, highestStress } = catalog.config.sales.market;
  return clamp(1 + spreadSensitivity * Math.max(0, spread), 1, highestStress);
}

/** Rates that have not moved and credit markets at rest. */
export function ordinarySaleMarket(catalog: Catalog): SaleMarket {
  return saleMarket(catalog, 0, 0);
}

/**
 * What a buyer pays for mortgages of a product made for sale, as a share of what is owed:
 * the month's margin for the product, and the points of price that the loans' rate above or
 * below the market's is worth. `tierAdd` is what the borrowers' credit tiers add to the
 * product's rate, which a buyer allows for.
 */
export function mortgagePrice(catalog: Catalog, product: number, coupon: number, tierAdd: number, rates: MarketRates, market: SaleMarket): number {
  const terms = catalog.loanSale[product];
  const p = catalog.loans[product];
  if (!terms || !p) throw new RangeError(`loan product ${product} is not made for sale`);
  const { price } = catalog.config.sales.mortgage;
  const marketRate = benchmarkRate(rates, p.rate.benchmark) + p.rate.spread + tierAdd;
  return clamp(1 + market.margin * terms.margin + terms.years * (coupon - marketRate), price.lowest, price.highest);
}

/** The month's closings by product × tier row, as `advancePipeline` leaves them: what is made for sale is taken out of `volume`. */
interface Closed {
  readonly volume: Float64Array;
  readonly coupon: Float64Array;
}

/**
 * Sells the loans held for sale: all of them, the month after they were made. The buyer pays
 * the month's price and the interest the loans have earned; what the price is over or under
 * what the loans were carried at is a gain or a loss on the sale. The loan officer's commission
 * was paid when the loan closed (`game/staffing.ts`).
 */
export function sellHeldForSale(catalog: Catalog, book: SalesBook, ledger: Ledger, period: number, rates: MarketRates, market: SaleMarket, retained?: {product:number; srp:number; value:number}): void {
  const { chart, roles } = catalog;
  let proceeds = 0;
  let carried = 0;
  let interest = 0;
  for (let p = 0; p < book.par.length; p++) {
    const par = book.par[p] as number;
    if (!(par > 0)) continue;
    // What was sold forward is delivered at its price, less what the forward sale cost; the rest brings the month's price.
    const price = deliveryPrice(catalog,book,p,rates,market);
    const forward = Math.min(par, book.forward[p] as number);
    const forwardCost = roundHalfAway(forward * catalog.config.hedges.forwardSales.cost);
    const brought = roundHalfAway(forward * (book.forwardPrice[p] as number) + (par - forward) * price) - forwardCost;
    if (forward > 0) {
      book.month.forwardDelivered[p] = forward;
      book.month.forwardGain[p] = brought - roundHalfAway(par * price);
    }
    const carrying = (book.cost[p] as number) - (book.writtenDown[p] as number);
    book.month.sold[p] = par;
    const replacement = retained?.product===p ? retained.value-retained.srp : 0;
    book.month.gain[p] = brought + replacement - carrying;
    proceeds += brought;
    carried += carrying;
    interest += book.accrued[p] as number;
    book.par[p] = 0;
    book.cost[p] = 0;
    book.writtenDown[p] = 0;
    book.coupon[p] = 0;
    book.tierAdd[p] = 0;
    book.accrued[p] = 0;
    book.forward[p] = 0;
    book.forwardPrice[p] = 0;
  }
  if(book.execution)delete book.execution;
  if (carried === 0 && proceeds === 0) return;
  const lines: PostingLine[] = [debit(roles.cash, cents(proceeds + interest - (retained?.srp??0))), credit(roles.loansHeldForSale, cents(carried))];
  if (interest > 0) lines.push(credit(roles.accruedInterestReceivable, cents(interest)));
  if(retained)lines.push(debit(catalog.config.authority.books.investment,cents(retained.value)));
  const gain = proceeds + (retained?retained.value-retained.srp:0) - carried;
  if (gain > 0) lines.push(credit(roles.loanSaleGains, cents(gain)));
  if (gain < 0) lines.push(debit(roles.loanSaleGains, cents(-gain)));
  post(chart, ledger, { period, phase: 'originations', source: 'loans.heldForSaleSold', lines });
}

/**
 * Takes the share of the month's closings that is made for sale out of `closing.volume` and
 * holds it for sale. `shares` is by product, 0 to 1; only the tiers buyers take are sold. The
 * loans are carried at what they cost: what was lent, less the fee taken on them, which so
 * comes into the gain when they are sold. With `forward`, that share of what is made is sold
 * forward at the day's price for loans of their rate.
 */
export function makeForSale(catalog: Catalog, book: SalesBook, ledger: Ledger, period: number, closing: Closed, shares: ArrayLike<number>, forward?: { readonly share: number; readonly rates: MarketRates; readonly market: SaleMarket;readonly execution?:Execution }): void {
  const { chart, roles, tiers } = catalog;
  let cost = 0;
  catalog.loans.forEach((product, p) => {
    const terms = catalog.loanSale[p];
    const share = Math.min(1, Math.max(0, shares[p] as number));
    if (!terms || !(share > 0)) return;
    const adds = catalog.config.tiers[product.credit.tiers].rateAdd;
    let made = 0;
    let rate = 0;
    let add = 0;
    for (let t = 0; t < terms.tiers; t++) {
      const row = p * tiers + t;
      const closed = closing.volume[row] as number;
      const taken = share >= 1 ? closed : Math.floor(closed * share);
      if (!(taken > 0)) continue;
      closing.volume[row] = closed - taken;
      made += taken;
      rate += taken * (closing.coupon[row] as number);
      add += taken * (adds[t] as number);
    }
    if (!(made > 0)) return;
    const termsOfSale=forward?.execution?.product===p?forward.execution:undefined;
    if(termsOfSale)book.execution=termsOfSale;
    const held = book.par[p] as number;
    book.coupon[p] = ((book.coupon[p] as number) * held + rate) / (held + made);
    book.tierAdd[p] = ((book.tierAdd[p] as number) * held + add) / (held + made);
    book.par[p] = held + made;
    const ahead = forward ? Math.min(1, Math.max(0, forward.share)) : 0;
    const sold = ahead >= 1 ? made : Math.floor(made * ahead);
    if (forward && sold > 0) {
      const before = book.forward[p] as number;
      const price = mortgagePrice(catalog, p, rate / made, add / made, forward.rates, forward.market)+(termsOfSale?.adjustment??0);
      book.forwardPrice[p] = ((book.forwardPrice[p] as number) * before + price * sold) / (before + sold);
      book.forward[p] = before + sold;
      book.month.forwardSold[p] = sold;
    }
    const paid = termsOfSale?.purchased ? made+roundHalfAway(made*catalog.config.mortgage.purchasePremium) : made - roundHalfAway(made * product.fees.upfront);
    book.cost[p] = (book.cost[p] as number) + paid;
    book.month.made[p] = made;
    cost += paid;
  });
  if (cost > 0) post(chart, ledger, { period, phase: 'originations', source: 'loans.madeForSale', lines: [debit(roles.loansHeldForSale, cents(cost)), credit(roles.cash, cents(cost))] });
}

/** Interest on the loans held for sale: half a month, a loan closing at any day of the month it is made in. It is collected when the loans are sold. */
export function accrueHeldForSale(catalog: Catalog, book: SalesBook, ledger: Ledger, period: number): void {
  const lines: PostingLine[] = [];
  let total = 0;
  catalog.loans.forEach((product, p) => {
    const interest = roundHalfAway(((book.month.made[p] as number) * (book.coupon[p] as number)) / (2 * MONTHS_PER_YEAR));
    if (!(interest > 0)) return;
    book.accrued[p] = (book.accrued[p] as number) + interest;
    lines.push(credit(product.ledger.interestIncome, cents(interest), { product: product.id, kind: 'heldForSale' }));
    total += interest;
  });
  if (total > 0) post(catalog.chart, ledger, { period, phase: 'accrual', source: 'loans.heldForSaleInterest', lines: [...lines, debit(catalog.roles.accruedInterestReceivable, cents(total))] });
}

function deliveryPrice(c:Catalog,b:SalesBook,p:number,rates:MarketRates,market:SaleMarket){
  return mortgagePrice(c,p,Number(b.coupon[p]),Number(b.tierAdd[p]),rates,market)+(b.execution?.product===p?b.execution.adjustment:0);
}

/** Month end: loans held for sale are carried at the lower of what they cost and what they would bring today. */
export function markHeldForSale(catalog: Catalog, book: SalesBook, ledger: Ledger, period: number, rates: MarketRates, market: SaleMarket): void {
  let change = 0;
  for (let p = 0; p < book.par.length; p++) {
    const par = book.par[p] as number;
    // What is sold forward will bring its price, whatever the market's is today.
    const forward = Math.min(par, book.forward[p] as number);
    const fair = par > 0 ? roundHalfAway(forward * (book.forwardPrice[p] as number) + (par - forward) * deliveryPrice(catalog,book,p,rates,market)) : 0;
    const short = Math.max(0, (book.cost[p] as number) - fair);
    const moved = short - (book.writtenDown[p] as number);
    if (moved === 0) continue;
    book.writtenDown[p] = short;
    book.month.marked[p] = (book.month.marked[p] as number) + moved;
    change += moved;
  }
  const { chart, roles } = catalog;
  if (change > 0) post(chart, ledger, { period, phase: 'accrual', source: 'loans.heldForSaleWrittenDown', lines: [debit(roles.loanSaleGains, cents(change)), credit(roles.loansHeldForSale, cents(change))] });
  if (change < 0) post(chart, ledger, { period, phase: 'accrual', source: 'loans.heldForSaleWrittenUp', lines: [debit(roles.loansHeldForSale, cents(-change)), credit(roles.loanSaleGains, cents(-change))] });
}

/**
 * The years a buyer reckons a cohort's loans will be owed, for what a difference in rate is
 * worth: shorter the less of the term is left and the faster the product's loans prepay, and
 * no longer than the time to a balloon.
 */
export function lifeYears(catalog: Catalog, product: number, bucket: number, remainingMonths: number): number {
  const smm = catalog.loanSmm[product] as number;
  const years = Math.max(1 / MONTHS_PER_YEAR, remainingMonths / MONTHS_PER_YEAR);
  const life = 1 / (2 / years + smm * MONTHS_PER_YEAR);
  const balloon = catalog.loanRules.balloonQuarter[product] as number;
  return balloon > 0 ? Math.min(life, Math.max(1, (balloon - bucket) * MONTHS_PER_QUARTER) / MONTHS_PER_YEAR) : life;
}

/**
 * What a buyer pays for the paying loans of one cohort, as a share of what is owed (07 §11):
 * the present value of the loans at the market's yield for their product and tier, less the
 * discount for liquidity, and less the losses the credit model now expects of the cohort beyond
 * what loans of its product, tier and age ordinarily lose, with a buyer's caution.
 */
export function poolPrice(catalog: Catalog, grid: LoanGrid, cell: number, loss: LossRates, rates: MarketRates, market: SaleMarket): number {
  const { tiers, buckets } = grid;
  const bucket = cell % buckets;
  const row = (cell - bucket) / buckets;
  const tier = row % tiers;
  const p = (row - tier) / tiers;
  const product = catalog.loans[p];
  if (!product) throw new RangeError(`no loan product for cell ${cell}`);
  const config = catalog.config.sales.portfolio;
  const model = catalog.credit;
  const marketRate = benchmarkRate(rates, product.rate.benchmark) + product.rate.spread + (catalog.config.tiers[product.credit.tiers].rateAdd[tier] as number);
  const life = lifeYears(catalog, p, bucket, grid.remTerm[cell] as number);
  const ordinary = monthlyHazard(probabilityAt((model.intercept[p * tiers + tier] as number) + (model.seasoning[p * buckets + bucket] as number))) * (model.ordinaryLoss[p * buckets + bucket] as number);
  const excess = Math.max(0, (loss.month[cell] as number) - ordinary) * MONTHS_PER_YEAR;
  const price = 1 + ((grid.coupon[cell] as number) - marketRate) * life - config.liquidityDiscount[product.family] * market.stress - config.lossCaution * excess * life;
  return clamp(price, config.price.lowest, config.price.highest);
}

/** The share a buyer of loans in default takes off what they should still bring. */
export function noteDiscount(catalog: Catalog, market: SaleMarket): number {
  return Math.min(catalog.config.sales.market.highestDiscount, catalog.config.sales.portfolio.nonperforming.discount * market.stress);
}
