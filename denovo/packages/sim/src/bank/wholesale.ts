/**
 * Deposits a bank raises in Treasury (08_deposits_funding_liquidity.md §4, §6): certificates
 * sold through brokers and rate boards, local governments' deposits won by bid and secured by
 * securities, and large customers' balances placed through a reciprocal network so that all of
 * them are insured. Brokered deposits are open only to a bank with the capital for them, and a
 * bank that is not well capitalized may pay no more than the national cap on any deposit
 * (10_capital_and_regulation.md §4.1; 12 CFR 337.6 and 337.7).
 */
import { PCA_CATEGORIES } from '@denovo/config';
import { lendersCategory } from './borrowing';
import { classTotal } from './measures';
import { apportion, roundHalfAway } from '../core/money';
import type { PlayerBank } from './bank';
import type { CapitalPosition } from './capital';
import type { Catalog } from './catalog';
import { marketDepositRate, type DepositPlan } from './demand';
import { treasuryYield, type MarketRates } from './market-rates';

const CENTS = 100;

/** What the player has set for the money raised in Treasury. */
export interface WholesaleSettings {
  /** By certificate raised in Treasury, by product id: the term new ones are sold for, months, and whether those that come due are sold again. */
  certificates: Record<string, { termMonths: number; renew: boolean }>;
  /** Whether the bank bids for local governments' deposits, and its bid over (below zero: under) the federal funds rate. */
  publicFunds: { bid: boolean; spread: number };
  /** True where large customers' balances over the insurance limit are placed through a reciprocal network. */
  reciprocal: boolean;
}

/** Certificates to sell in the coming month: a product raised in Treasury, by id, and cents. */
export interface DepositOrder {
  readonly product: string;
  readonly amount: number;
}

export function defaultWholesaleSettings(catalog: Catalog): WholesaleSettings {
  return {
    certificates: Object.fromEntries(catalog.certificates.map(({ terms }) => [terms.product, { termMonths: terms.standardMonths, renew: false }])),
    publicFunds: { bid: false, spread: catalog.config.wholesale.publicFunds.houseSpread },
    reciprocal: false,
  };
}

/** What a certificate raised in Treasury pays today for a term: the Treasury yield and the market's spread, with the placement fee carried in the rate. */
export function certificateRate(catalog: Catalog, rates: MarketRates, certificate: number, termMonths: number): number {
  const entry = catalog.certificates[certificate];
  if (!entry) throw new RangeError(`no certificate ${certificate}`);
  return Math.min(catalog.config.player.maxDepositRate, Math.max(0, treasuryYield(rates, termMonths) + entry.terms.spread) + entry.terms.placementFeePerYear);
}

/** The rate a bid for public funds comes to: the federal funds rate and the bank's spread, never less than nothing. */
export function publicFundsBid(catalog: Catalog, rates: MarketRates, spread: number): number {
  return Math.min(catalog.config.player.maxDepositRate, Math.max(0, rates.fedFunds + spread));
}

/**
 * The most a bank that is not well capitalized may pay on a product (12 CFR 337.7): a margin over
 * the higher of the national rate and, for a certificate, a multiple of the Treasury yield for
 * its term; for an account without a term, the federal funds rate. A significantly
 * undercapitalized bank (`prevailing`) may pay no more than the market's rate.
 */
export function depositRateCap(catalog: Catalog, rates: MarketRates, product: number, termMonths?: number, prevailing = false): number {
  const p = catalog.deposits[product];
  if (!p) throw new RangeError(`no deposit product ${product}`);
  if (p.type === 'nib') return 0;
  const rule = catalog.config.wholesale.rateCap;
  const term = termMonths ?? p.termMonths ?? 1;
  const other = p.type === 'time' ? rule.treasuryMultiple * treasuryYield(rates, term) : rates.fedFunds;
  // A significantly undercapitalized bank may pay no more than the prevailing rate (12 U.S.C. 1831o(f)(2)(C)): the market's, with no margin.
  if (prevailing) return marketDepositRate(catalog, rates, product, p.type === 'time' ? term : undefined);
  return Math.max(marketDepositRate(catalog, rates, product, p.type === 'time' ? term : undefined), other) + rule.over;
}

/**
 * True where the bank, on its capital as last measured, may sell and renew brokered deposits: a
 * well-capitalized bank, or an adequately capitalized one holding the FDIC's waiver (12 U.S.C.
 * 1831f). A bank not yet measured has just been capitalized.
 */
export function brokeredAllowed(catalog: Catalog, capital: CapitalPosition | null, waiver = false): boolean {
  if (!capital) return true;
  const least = catalog.config.wholesale.brokered.leastCategory;
  const allowed = least === 'wellCapitalized' ? capital.wellCapitalized : PCA_CATEGORIES.indexOf(capital.category) <= PCA_CATEGORIES.indexOf(least);
  return allowed || (waiver && lendersCategory(capital) === 'adequatelyCapitalized');
}

/** What the rules count as brokered, cents (08 §4). */
export interface BrokeredPosition {
  /** Certificates sold through brokers. */
  readonly certificates: number;
  /** Deposits placed through a reciprocal network, and what of them may be left out of brokered deposits: the lesser of an amount and a share of liabilities at a well-capitalized bank, nothing at any other. */
  readonly reciprocal: number;
  readonly reciprocalLeftOut: number;
  /** Brokered certificates and the reciprocal deposits that count. */
  readonly brokered: number;
}

/** `composite` is the bank's last report's (0 before the first): reciprocal deposits are left out of brokered deposits only at a bank rated well enough. */
export function brokeredPosition(catalog: Catalog, bank: PlayerBank, composite = 0): BrokeredPosition {
  let certificates = 0;
  catalog.deposits.forEach((p, i) => {
    if (p.source === 'brokered') certificates += bank.deposits.balance[i] as number;
  });
  const reciprocal = catalog.reciprocal >= 0 ? (bank.deposits.balance[catalog.reciprocal] as number) : 0;
  const rule = catalog.config.wholesale.reciprocal.notBrokeredUpTo;
  const wellCapitalized = bank.capital ? bank.capital.wellCapitalized : true;
  const liabilities = classTotal(catalog, bank.ledger.balances, 'liability');
  const room = wellCapitalized && !(composite > rule.mostComposite) ? Math.max(0, Math.min(rule.amount * CENTS, Math.floor(liabilities * rule.shareOfLiabilities))) : 0;
  const leftOut = Math.min(reciprocal, room);
  const sweep=bank.deposits.sweepUninsured===undefined?0:Number(bank.deposits.balance[catalog.deposits.findIndex(p=>p.id==='sweep_brokerage')]);
  return { certificates, reciprocal, reciprocalLeftOut: leftOut, brokered: certificates + reciprocal - leftOut+sweep+Object.values(bank.deposits.programs??{}).reduce((v,p)=>v+p.brokered,0) };
}

/** The most the market takes of one of the bank's certificates in a month, cents. */
export function certificateDepth(catalog: Catalog, certificate: number, totalAssets: number): number {
  const most = catalog.certificates[certificate]?.terms.mostPerMonth;
  if (!most) throw new RangeError(`no certificate ${certificate}`);
  return Math.max(Math.round(most.atLeast * CENTS), Math.floor(Math.max(0, totalAssets) * most.shareOfAssets));
}

/** Where the bank stands when the month's wholesale deposits are planned. */
export interface WholesaleStanding {
  readonly brokeredAllowed: boolean;
  readonly wellCapitalized: boolean;
  /** What its securities are worth as collateral, and its total assets, cents. */
  readonly collateralValue: number;
  readonly totalAssets: number;
  /** The most certificates it may sell this month, cents, where its growth is held (enforcement, prompt corrective action, its business plan); no limit where left out. */
  readonly room?: number;
}

/** What came of the month's plan. Cents. */
export interface WholesaleOutcome {
  /** By certificate of the catalog: what is sold this month. */
  readonly sold: number[];
  /** Brokered certificates asked for, or coming due to be sold again, that the bank's capital does not allow. */
  refused: number;
  /** Secured deposits that leave because the bank has no securities to pledge for them, and new ones turned away for the same reason. */
  unsecured: number;
  turnedAway: number;
}

/**
 * Adds to the month's deposit plan what is raised in Treasury. Certificates: those asked for are
 * sold, as far as the market takes them, at the term set; those coming due are sold again or paid
 * out; brokered ones only while the bank's capital allows. Secured deposits: no more are taken
 * than the bank's securities can secure, and what they no longer secure leaves. Reciprocal
 * deposits: the part of large customers' balances that is over the insurance limit moves, a step
 * each month, into the network's accounts, and back when the bank leaves it or loses the standing
 * for it. `weights` is how strongly each product on offer draws money of its kind. Call after the
 * month's flows and shifts among the bank's own customers are planned.
 */
export function planWholesale(catalog: Catalog, bank: PlayerBank, settings: WholesaleSettings, orders: readonly DepositOrder[], plan: DepositPlan, standing: WholesaleStanding, weights: ArrayLike<number>): WholesaleOutcome {
  const S = catalog.depositSegments.length;
  const P = catalog.deposits.length;
  const book = bank.deposits;
  const outcome: WholesaleOutcome = { sold: catalog.certificates.map(() => 0), refused: 0, unsecured: 0, turnedAway: 0 };
  let room = standing.room ?? Number.POSITIVE_INFINITY;

  catalog.certificates.forEach(({ product, terms }, c) => {
    const p = catalog.deposits[product];
    const setting = settings.certificates[terms.product];
    if (!p || !setting) return;
    const allowed = p.source !== 'brokered' || standing.brokeredAllowed;
    book.issueTerm[product] = setting.termMonths;
    plan.renewalShare[product] = setting.renew && allowed ? 1 : 0;
    plan.rateRenewalShare[product] = plan.renewalShare[product] as number;
    plan.breakRate[product] = terms.holdersMayWithdraw ? (book.rate[product] as number) : 0;
    let asked = 0;
    for (const order of orders) if (order.product === terms.product) asked += order.amount;
    const sold = allowed ? Math.min(asked, certificateDepth(catalog, c, standing.totalAssets), Math.floor(room)) : 0;
    room -= sold;
    for (let s = 0; s < S; s++) {
      plan.inflow[product * S + s] = s === catalog.wholesaleSegment ? sold : 0;
      plan.inflowRate[product * S + s] = 0;
    }
    outcome.sold[c] = sold;
    if (!allowed) {
      // What comes due this month is the first step of the ladder.
      const ladder = catalog.ladderOf[product] as number;
      const due = setting.renew ? (book.ladder.balance[book.ladder.offsets[ladder] as number] as number) : 0;
      outcome.refused += asked + due;
    }
  });

  // Secured deposits: what the bank's securities can secure, the products sharing it in the catalog's order.
  let spare = standing.collateralValue;
  for (let i = 0; i < P; i++) {
    const multiple = catalog.depositCollateral[i] as number;
    if (!(multiple > 0)) continue;
    const row = i * S;
    let staying = 0;
    let arriving = 0;
    const kept = new Array<number>(S);
    for (let s = 0; s < S; s++) {
      kept[s] = Math.max(0, (book.segmentBalance[row + s] as number) - (plan.outflow[row + s] as number) - (plan.shiftOut[row + s] as number));
      staying += kept[s] as number;
      arriving += (plan.inflow[row + s] as number) + (plan.shiftInto[row + s] as number);
    }
    const room = Math.max(0, Math.floor(spare / multiple));
    const over = staying + arriving - room;
    if (over > 0) {
      // New money is turned away first; then what is already there and can no longer be secured leaves.
      const away = Math.min(over, arriving);
      const lessIn = away - apportion(away, plan.inflow, row, S, plan.inflow, row, -1, true);
      for (let s = 0; s < S; s++) plan.inflowRate[row + s] = Math.min(plan.inflowRate[row + s] as number, plan.inflow[row + s] as number);
      outcome.turnedAway += lessIn;
      arriving -= lessIn;
      const leaving = Math.min(Math.max(0, staying + arriving - room), staying);
      if (leaving > 0) {
        apportion(leaving, kept, 0, S, plan.outflow, row, 1, true);
        outcome.unsecured += leaving;
        staying -= leaving;
      }
    }
    spare -= Math.ceil((staying + arriving) * multiple);
  }

  // Reciprocal deposits: each kind of large customer places the part of its balances that is over the limit.
  const r = catalog.reciprocal;
  if (r >= 0) {
    const rule = catalog.config.wholesale.reciprocal;
    // A bank adequately capitalized places them only with the waiver, and all of them are then brokered.
    const placing = settings.reciprocal && (standing.wellCapitalized || standing.brokeredAllowed);
    const left = (i: number, s: number) => Math.max(0, (book.segmentBalance[i * S + s] as number) - (plan.outflow[i * S + s] as number) - (plan.shiftOut[i * S + s] as number));
    const from = new Array<number>(P);
    const into = new Array<number>(P);
    const parts = new Array<number>(P);
    for (let s = 0; s < catalog.marketSegments; s++) {
      if (!catalog.depositServes[r * S + s]) continue;
      const placed = left(r, s);
      let pool = placed;
      for (let i = 0; i < P; i++) {
        from[i] = catalog.reciprocalFrom[i] ? left(i, s) : 0;
        pool += from[i] as number;
      }
      const wanted = placing ? roundHalfAway(pool * rule.takeUp * (catalog.uninsuredShare[s] as number)) : 0;
      const gap = wanted - placed;
      // A step of the way each month; the last cents in one go.
      const step = Math.abs(gap) <= rule.adjustmentMonths ? gap : roundHalfAway(gap / rule.adjustmentMonths);
      if (step > 0) {
        parts.fill(0);
        const moved = step - apportion(step, from, 0, P, parts, 0, 1, true);
        for (let i = 0; i < P; i++) plan.shiftOut[i * S + s] = (plan.shiftOut[i * S + s] as number) + (parts[i] as number);
        plan.shiftInto[r * S + s] = (plan.shiftInto[r * S + s] as number) + moved;
      } else if (step < 0) {
        // Back to the accounts it came from, among those the bank offers its owners; out of the bank where it offers them none.
        let any = false;
        for (let i = 0; i < P; i++) {
          into[i] = catalog.reciprocalFrom[i] && catalog.depositServes[i * S + s] ? (weights[i] as number) : 0;
          any ||= (into[i] as number) > 0;
        }
        const back = Math.min(-step, placed);
        if (any) {
          parts.fill(0);
          apportion(back, into, 0, P, parts, 0);
          plan.shiftOut[r * S + s] = (plan.shiftOut[r * S + s] as number) + back;
          for (let i = 0; i < P; i++) plan.shiftInto[i * S + s] = (plan.shiftInto[i * S + s] as number) + (parts[i] as number);
        } else {
          plan.outflow[r * S + s] = (plan.outflow[r * S + s] as number) + back;
        }
      }
    }
  }
  return outcome;
}
