import { investmentGrade } from '../corporate/scorecard';
import { ratings as agency } from '@denovo/config';
/**
 * Read model for Treasury > Funding, the deposits side (08_deposits_funding_liquidity.md §4, §6;
 * 19_ui_ux_spec.md §3): certificates sold through brokers and rate boards, the bid for local
 * governments' deposits and the securities pledged for them, the reciprocal network, what the
 * rules count as brokered, and what the bank's capital lets it do. Dollars.
 */
import type { DepositSource } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { marketDepositRate } from '../bank/demand';
import { paidRate } from '../bank/deposit-book';
import { classTotal, totalAssets, totalDeposits } from '../bank/measures';
import { collateralPosition } from '../bank/pledging';
import { RATING_SLOTS } from '../bank/camels';
import { brokeredAllowed, brokeredPosition, certificateDepth, certificateRate, depositRateCap, publicFundsBid } from '../bank/wholesale';
import { DEPOSIT_MARKET, DM } from '../markets/guest';
import { monthChanges } from './kept';
import type { GameState } from './state';

const CENTS = 100;
/** The terms a certificate's rate is quoted at, where the product allows them. */
const QUOTED_TERMS = [3, 6, 12, 18, 24, 36, 48, 60];

export interface WholesaleCertificateView {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly source: DepositSource;
  readonly balance: number;
  /** What those outstanding pay on average; and what one sold today would, at the term set and at each term quoted. */
  readonly paid: number;
  readonly rateToday: number;
  readonly quotes: readonly { readonly termMonths: number; readonly rate: number }[];
  /** The term new ones are sold for, and the shortest and longest the product allows. */
  readonly termMonths: number;
  readonly shortestMonths: number;
  readonly longestMonths: number;
  /** True where those that come due are sold again. */
  readonly renew: boolean;
  /** False where the bank's capital does not let it sell or renew them. */
  readonly allowed: boolean;
  /** The most the market would take in the coming month, what is queued to be sold in it, and what was sold last month. */
  readonly mostThisMonth: number;
  readonly queued: number;
  readonly soldLastMonth: number;
  /** What comes due in each of the coming months, the first being the coming month; and in the coming twelve together. */
  readonly due: readonly number[];
  readonly dueWithinYear: number;
}

export interface WholesaleView {
  /** On the bank's capital as last measured. */
  readonly wellCapitalized: boolean;
  readonly brokeredAllowed: boolean;
  readonly deposits: number;
  /** What the rules count as brokered: brokered certificates and the reciprocal deposits over what is left out; and its share of deposits (null while the bank has none). */
  readonly brokered: number;
  readonly brokeredShare: number | null;
  /** Deposits raised in Treasury altogether, with public funds, and their share of deposits. */
  readonly wholesale: number;
  readonly wholesaleShare: number | null;
  readonly certificates: readonly WholesaleCertificateView[];
  /** Null where the catalog has no such product. */
  readonly publicFunds: {
    readonly restrictedShare: number;
    readonly eligibleForRestricted: boolean;
    readonly id: string;
    readonly name: string;
    readonly bidding: boolean;
    /** The bid over the federal funds rate, the limits it may be set between, and the rate it comes to today. */
    readonly spread: number;
    readonly lowestSpread: number;
    readonly highestSpread: number;
    readonly rate: number;
    /** What local governments are paid in the bank's counties, by what each county's hold; the national figure for a bank in no county market. */
    readonly marketRate: number;
    readonly balance: number;
    /** The worth of securities that must be pledged for each dollar held, what is pledged now, and how much more the bank's securities could secure. */
    readonly collateralMultiple: number;
    readonly pledged: number;
    readonly room: number;
  } | null;
  readonly reciprocal: {
    readonly id: string;
    readonly name: string;
    readonly placing: boolean;
    readonly balance: number;
    readonly rate: number;
    /** What the network charges a year, and what it charged last month. */
    readonly networkFee: number;
    readonly feeLastMonth: number;
    /** What may be left out of brokered deposits, and what of the balance counts as brokered. */
    readonly notBrokeredUpTo: number;
    readonly countedAsBrokered: number;
    /** What its large customers hold over the insurance limit, which the network could take. */
    readonly uninsuredOfItsCustomers: number;
  } | null;
  /** Securities at market value against what secured deposits require. */
  readonly collateral: { readonly required: number; readonly availableForSale: number; readonly heldToMaturity: number; readonly freeToSell: number; readonly spare: number };
  /** The most the bank may pay on each product while it is not well capitalized; null while it is. */
  readonly rateCaps: readonly { readonly id: string; readonly cap: number }[] | null;
}

/** What local governments are paid where the bank competes: each county's rate by what it holds there. */
function publicFundsMarket(catalog: Catalog, state: Pick<GameState, 'franchise' | 'rates'>, product: number): number {
  const guest = state.franchise;
  const s = catalog.depositSegments.findIndex((segment, at) => catalog.depositServes[product * catalog.depositSegments.length + at] === 1 && segment.market);
  if (!guest || s < 0) return marketDepositRate(catalog, state.rates, product);
  const S = catalog.marketSegments;
  let held = 0;
  let weighted = 0;
  guest.counties.forEach((_, k) => {
    const at = (k * S + s) * DEPOSIT_MARKET.length;
    const total = guest.depositMarket[at + DM.total] as number;
    held += total;
    weighted += total * (guest.depositMarket[at + DM.localRate] as number);
  });
  return held > 0 ? weighted / held : marketDepositRate(catalog, state.rates, product);
}

export function wholesaleView(catalog: Catalog, state: Pick<GameState, 'bank' | 'settings' | 'decisions' | 'rates' | 'franchise' | 'changes' | 'supervision' | 'applications' | 'meta'>): WholesaleView {
  const { bank, settings, rates } = state;
  const book = bank.deposits;
  const S = catalog.depositSegments.length;
  const deposits = totalDeposits(catalog, bank.ledger.balances);
  const assets = totalAssets(catalog, bank.ledger.balances);
  const position = brokeredPosition(catalog, bank, state.supervision.ratings[RATING_SLOTS - 1] as number);
  const collateral = collateralPosition(catalog, bank, rates);
  const wellCapitalized = bank.capital ? bank.capital.wellCapitalized : true;
  const allowed = brokeredAllowed(catalog, bank.capital, state.applications.waiverUntil > state.meta.monthIndex);
  let wholesale = 0;
  catalog.deposits.forEach((_, i) => {
    if (catalog.depositFunding[i]) wholesale += book.balance[i] as number;
  });
  const certificates = catalog.certificates.map(({ product, terms }, c): WholesaleCertificateView => {
    const p = catalog.deposits[product];
    const setting = settings.wholesale.certificates[terms.product] ?? { termMonths: terms.standardMonths, renew: false };
    const ladder = catalog.ladderOf[product] as number;
    const start = book.ladder.offsets[ladder] as number;
    const length = book.ladder.months[ladder] as number;
    const due: number[] = [];
    let last = -1;
    for (let k = 0; k < length; k++) {
      due.push((book.ladder.balance[start + k] as number) / CENTS);
      if ((book.ladder.balance[start + k] as number) > 0) last = k;
    }
    due.length = last + 1;
    const longest = p?.termMonths ?? terms.standardMonths;
    const sold = monthChanges(state).find((change) => change.control === `deposits.sold.${terms.product}`);
    return {
      id: terms.product,
      name: p?.name ?? terms.product,
      description: p?.description ?? '',
      source: p?.source ?? 'brokered',
      balance: (book.balance[product] as number) / CENTS,
      paid: paidRate(catalog, book, product),
      rateToday: certificateRate(catalog, rates, c, setting.termMonths),
      quotes: QUOTED_TERMS.filter((term) => term >= terms.shortestMonths && term <= longest).map((termMonths) => ({ termMonths, rate: certificateRate(catalog, rates, c, termMonths) })),
      termMonths: setting.termMonths,
      shortestMonths: terms.shortestMonths,
      longestMonths: longest,
      renew: setting.renew,
      allowed: p?.source !== 'brokered' || allowed,
      mostThisMonth: certificateDepth(catalog, c, assets) / CENTS,
      queued: settings.depositOrders.reduce((sum, order) => sum + (order.product === terms.product ? order.amount : 0), 0) / CENTS,
      soldLastMonth: typeof sold?.to === 'number' ? sold.to / CENTS : 0,
      due,
      dueWithinYear: due.slice(0, 12).reduce((sum, amount) => sum + amount, 0),
    };
  });
  const pf = catalog.publicFunds;
  const r = catalog.reciprocal;
  const multiple = pf >= 0 ? (catalog.depositCollateral[pf] as number) : 0;
  let uninsuredOfItsCustomers = 0;
  if (r >= 0) {
    for (let s = 0; s < catalog.marketSegments; s++) {
      if (!catalog.depositServes[r * S + s]) continue;
      for (let i = 0; i < catalog.deposits.length; i++) {
        if (catalog.reciprocalFrom[i]) uninsuredOfItsCustomers += Math.round((book.segmentBalance[i * S + s] as number) * (catalog.uninsuredShare[s] as number));
      }
    }
  }
  return {
    wellCapitalized,
    brokeredAllowed: allowed,
    deposits: deposits / CENTS,
    brokered: position.brokered / CENTS,
    brokeredShare: deposits > 0 ? position.brokered / deposits : null,
    wholesale: wholesale / CENTS,
    wholesaleShare: deposits > 0 ? wholesale / deposits : null,
    certificates,
    publicFunds:
      pf >= 0
        ? {
            id: catalog.deposits[pf]?.id ?? '',
            name: catalog.deposits[pf]?.name ?? '',
            bidding: settings.wholesale.publicFunds.bid,
            restrictedShare: agency.municipalShare,
            eligibleForRestricted: investmentGrade(bank.borrowings.grade??0),
            spread: settings.wholesale.publicFunds.spread,
            lowestSpread: catalog.config.wholesale.publicFunds.spreadRange.lowest,
            highestSpread: catalog.config.wholesale.publicFunds.spreadRange.highest,
            rate: publicFundsBid(catalog, rates, settings.wholesale.publicFunds.spread),
            marketRate: publicFundsMarket(catalog, state, pf),
            balance: (book.balance[pf] as number) / CENTS,
            collateralMultiple: multiple,
            pledged: Math.ceil((book.balance[pf] as number) * multiple) / CENTS,
            room: multiple > 0 ? Math.max(0, Math.floor(collateral.spare / multiple)) / CENTS : 0,
          }
        : null,
    reciprocal:
      r >= 0
        ? {
            id: catalog.deposits[r]?.id ?? '',
            name: catalog.deposits[r]?.name ?? '',
            placing: settings.wholesale.reciprocal,
            balance: (book.balance[r] as number) / CENTS,
            rate: paidRate(catalog, book, r),
            networkFee: catalog.config.wholesale.reciprocal.networkFee,
            feeLastMonth: bank.fees.networkFees / CENTS,
            notBrokeredUpTo: Math.min(catalog.config.wholesale.reciprocal.notBrokeredUpTo.amount, wellCapitalized && !((state.supervision.ratings[RATING_SLOTS - 1] as number) > catalog.config.wholesale.reciprocal.notBrokeredUpTo.mostComposite) ? (classTotal(catalog, bank.ledger.balances, 'liability') * catalog.config.wholesale.reciprocal.notBrokeredUpTo.shareOfLiabilities) / CENTS : 0),
            countedAsBrokered: (position.reciprocal - position.reciprocalLeftOut) / CENTS,
            uninsuredOfItsCustomers: uninsuredOfItsCustomers / CENTS,
          }
        : null,
    collateral: { required: collateral.required / CENTS, availableForSale: collateral.availableForSale / CENTS, heldToMaturity: collateral.heldToMaturity / CENTS, freeToSell: collateral.freeToSell / CENTS, spare: collateral.spare / CENTS },
    rateCaps: wellCapitalized ? null : catalog.deposits.flatMap((p, i) => (p.type === 'nib' ? [] : [{ id: p.id, cap: depositRateCap(catalog, rates, i, i === catalog.depositSpecial ? (settings.depositTerms.special?.termMonths ?? undefined) : catalog.depositFunding[i] && p.type === 'time' ? settings.wholesale.certificates[p.id]?.termMonths : undefined) }])),
  };
}
