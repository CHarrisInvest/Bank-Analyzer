/**
 * Collateral (08_deposits_funding_liquidity.md §6; 09_securities_alm_irr.md §2, pledging).
 * Securities are pledged for deposits that must be secured (public funds), for repurchase
 * agreements, and for what the bank owes the Federal Home Loan Bank and the Federal Reserve beyond
 * what its loans secure there. Loans are pledged to one lender by kind: loans on real estate to
 * the Home Loan Bank, the rest to the Federal Reserve.
 *
 * Nothing is tagged bond by bond or loan by loan: what must stay pledged is reckoned from what the
 * bank owes. Each lender takes a slice of the whole securities portfolio, so a dollar of it
 * borrows what the mix of classes the bank holds allows after the lender's haircuts.
 * Held-to-maturity securities, which are not for sale anyway, are counted as pledged first.
 *
 * A sale changes the mix, and with it how much of what is left each lender must hold: what may be
 * sold is therefore reckoned on what the sale would leave (`mostToSell`).
 */
import { LOAN_LENDERS, SECURED_LENDERS } from '@denovo/config';
import { LATE, LATE_SLOTS } from '../kernels/loan-grid';
import type { PlayerBank } from './bank';
import { advancesOwed } from './borrowing';
import type { Catalog } from './catalog';
import type { DepositBook } from './deposit-book';
import type { LoanBook } from './loan-book';
import type { MarketRates } from './market-rates';
import { classMarketValues, securitiesCost } from './securities-book';

const HOME_LOAN_BANK = SECURED_LENDERS.indexOf('homeLoanBank');
const DISCOUNT_WINDOW = SECURED_LENDERS.indexOf('discountWindow');
const REPURCHASE = SECURED_LENDERS.indexOf('repurchase');

/** The worth of securities the bank must keep pledged for its secured deposits, cents. */
export function collateralRequired(catalog: Catalog, deposits: DepositBook): number {
  let required = 0;
  for (let i = 0; i < catalog.deposits.length; i++) {
    const multiple = catalog.depositCollateral[i] as number;
    if (multiple > 0) required += Math.ceil((deposits.balance[i] as number) * multiple);
  }
  return required;
}

/** What the bank owes each lender that holds collateral, cents. */
export interface SecuredBorrowing {
  readonly repurchase: number;
  /** The Home Loan Bank's advances, overnight and for a term. */
  readonly advances: number;
  readonly discountWindow: number;
}

export function securedBorrowing(bank: PlayerBank): SecuredBorrowing {
  return { repurchase: bank.borrowings.repurchase, advances: advancesOwed(bank.borrowings), discountWindow: bank.borrowings.discountWindow };
}

/** What can be borrowed against the bank's loans at each lender that takes loans (`LOAN_LENDERS`), cents: loans 90 days late or in liquidation are no collateral. */
export function loanCollateral(catalog: Catalog, loans: LoanBook): { homeLoanBank: number; discountWindow: number } {
  const { grid } = loans;
  const perProduct = grid.tiers * grid.buckets;
  const value = LOAN_LENDERS.map(() => 0);
  for (let p = 0; p < catalog.loans.length; p++) {
    const lender = catalog.loanLender[p] as number;
    const lendable = catalog.loanLendable[p] as number;
    if (lender < 0 || !(lendable > 0)) continue;
    let good = 0;
    for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) {
      const held = grid.balance[cell] as number;
      if (held === 0) continue;
      good += held - (grid.late ? (grid.late[cell * LATE_SLOTS + LATE.days90] as number) + (grid.late[cell * LATE_SLOTS + LATE.liquidation] as number) : 0);
    }
    value[lender] = (value[lender] as number) + Math.floor(Math.max(0, good) * lendable);
  }
  return { homeLoanBank: value[LOAN_LENDERS.indexOf('homeLoanBank')] as number, discountWindow: value[LOAN_LENDERS.indexOf('discountWindow')] as number };
}

/** What the bank has to pledge, cents, its securities valued once: what they are worth, how much of it counts as liquid, and what each lender takes them for, over all of them and over those for sale. */
export interface Holdings {
  readonly required: number;
  readonly customerRepo: number;
  readonly loans: CollateralPosition['loans'];
  readonly fundingForSecurities: number;
  readonly availableForSale: number;
  readonly heldToMaturity: number;
  readonly liquidWorth: number;
  /** By lender of `SECURED_LENDERS`. */
  readonly taken: readonly number[];
  readonly forSale: { readonly liquidWorth: number; readonly taken: readonly number[] };
}

/** Where the bank's collateral stands, cents; securities at today's market value. */
export interface CollateralPosition {
  /** What it was reckoned from: for whoever asks how it stands once more is owed, or some is sold. */
  readonly holdings: Holdings;
  /** What its secured deposits require. */
  readonly required: number;
  /** Same market marks as the pledges, before excluding the pledged share. */
  readonly liquidWorth: number;
  readonly fundingForSecurities: number;
  /** What its securities are worth: those for sale, and those held to maturity. */
  readonly availableForSale: number;
  readonly heldToMaturity: number;
  /** What can be borrowed against a dollar of its securities, on the mix it holds, at each lender. */
  readonly lendable: { readonly homeLoanBank: number; readonly discountWindow: number; readonly repurchase: number };
  /** What can be borrowed against its loans at the two lenders that take loans. */
  readonly loans: { readonly homeLoanBank: number; readonly discountWindow: number };
  /** Securities held for each lender, beyond what the bank's loans secure there. */
  readonly pledged: { readonly repurchase: number; readonly advances: number; readonly discountWindow: number };
  /** Securities for sale that no pledge holds: what the bank could sell today, the same share of every holding (`mostToSell`). */
  readonly freeToSell: number;
  /** What its securities are worth beyond every pledge; below zero where they fall short. */
  readonly spare: number;
  /** What more each lender would lend against the collateral that is not pledged. The three share the same securities. */
  readonly room: { readonly repurchase: number; readonly advances: number; readonly discountWindow: number };
}

/** The securities, at market value, a lender holds for `owed` once `loans` have secured what they can. */
function securitiesFor(owed: number, loans: number, lendable: number): number {
  const beyond = owed - loans;
  if (!(beyond > 0)) return 0;
  // With no securities to pledge the borrowing stands unsecured: the whole of it is short.
  return lendable > 0 ? Math.ceil(beyond / lendable) : beyond;
}

/**
 * The bank's collateral against what it owes. `owed` is what each secured lender is owed: the
 * bank's books as they stand, unless the funding step is working out what to borrow. With
 * `atCost` the Federal Reserve lends against securities at what they cost, without a haircut:
 * the emergency facility is open (08 §8).
 */
export function collateralPosition(catalog: Catalog, bank: PlayerBank, rates: MarketRates, owed: SecuredBorrowing = securedBorrowing(bank), atCost = false): CollateralPosition {
  return pledge(holdingsOf(catalog, bank, rates, atCost), owed);
}

/** What the bank has to pledge, valued: `atCost` as for `collateralPosition`. */
export function holdingsOf(catalog: Catalog, bank: PlayerBank, rates: MarketRates, atCost = false): Holdings {
  let liquidWorth = 0;
  let fundingForSecurities = 0;
  let availableForSale = 0;
  let heldToMaturity = 0;
  let saleLiquid = 0;
  const taken = SECURED_LENDERS.map(() => 0);
  const saleTaken = SECURED_LENDERS.map(() => 0);
  const forSale = new Float64Array(catalog.securities.length);
  const toMaturity = new Float64Array(catalog.securities.length);
  classMarketValues(catalog, bank.securities, rates, forSale, toMaturity);
  catalog.securities.forEach((_, classIndex) => {
    const afs = forSale[classIndex] as number;
    const htm = toMaturity[classIndex] as number;
    const liquid = Number(catalog.securityLiquid[classIndex]);
    liquidWorth += (afs + htm) * liquid;
    saleLiquid += afs * liquid;
    fundingForSecurities += (afs + htm) * Number(catalog.securityRequiredFunding[classIndex]);
    availableForSale += afs;
    heldToMaturity += htm;
    for (let l = 0; l < taken.length; l++) {
      const lendable = (catalog.securityLendable[l] as Float64Array)[classIndex] as number;
      taken[l] = (taken[l] as number) + (afs + htm) * lendable;
      saleTaken[l] = (saleTaken[l] as number) + afs * lendable;
    }
  });
  if (atCost) {
    const cost = securitiesCost(catalog, bank.securities);
    taken[DISCOUNT_WINDOW] = cost.afs + cost.htm;
    saleTaken[DISCOUNT_WINDOW] = cost.afs;
  }
  return { required: collateralRequired(catalog, bank.deposits), customerRepo: bank.borrowings.customerRepo ?? 0, loans: loanCollateral(catalog, bank.loans), fundingForSecurities, availableForSale, heldToMaturity, liquidWorth, taken, forSale: { liquidWorth: saleLiquid, taken: saleTaken } };
}

/** Securities put up for sale, at market value, and what each lender of `SECURED_LENDERS` takes them for. */
export interface ForSale {
  readonly worth: number;
  readonly taken: readonly number[];
}

/** What the lenders that hold securities must be left with, by lender of `SECURED_LENDERS`: what they are owed beyond what the bank's loans secure. */
const beyondLoans = ({ customerRepo, loans }: Holdings, owed: SecuredBorrowing): readonly number[] =>
  SECURED_LENDERS.map((lender) => (lender === 'repurchase' ? owed.repurchase + customerRepo : lender === 'homeLoanBank' ? owed.advances - loans.homeLoanBank : owed.discountWindow - loans.discountWindow));

/**
 * The most of `lots`, cents at market value, the bank can sell, the same share of each of them, and
 * leave every lender and every secured deposit covered by what is left: each holds its slice of the
 * whole portfolio, and the slices must come to no more than all of it. Selling more never leaves
 * more to spare, so the most is searched for by halves. A lender that takes nothing the bank holds
 * is no better covered by what is kept: it holds what it is owed of anything, as in `pledge`.
 */
export function mostToSell(holdings: Holdings, owed: SecuredBorrowing, lots: ForSale): number {
  const { required, taken } = holdings;
  const worth = holdings.availableForSale + holdings.heldToMaturity;
  const all = Math.min(lots.worth, worth);
  if (!(all > 0)) return 0;
  const beyond = beyondLoans(holdings, owed);
  if (beyond.every((amount) => !(amount > 0))) return Math.max(0, Math.min(all, worth - required));
  const covered = (sold: number): boolean => {
    const left = worth - sold;
    let held = required;
    for (let l = 0; l < beyond.length; l++) {
      const amount = beyond[l] as number;
      if (!(amount > 0)) continue;
      const before = taken[l] as number;
      const after = before - (lots.taken[l] as number) * (sold / lots.worth);
      if (before > 0 && !(after > 0)) return false;
      held += securitiesFor(amount, 0, before > 0 ? after / left : 0);
    }
    return held <= left;
  };
  if (covered(all)) return all;
  let most = 0;
  let over = all;
  if (!covered(0)) return 0;
  while (over - most > 1) {
    const half = Math.floor((most + over) / 2);
    if (covered(half)) most = half;
    else over = half;
  }
  return most;
}

/** `mostToSell` of some holdings of one class, worth `worth`. */
export function mostOfClass(catalog: Catalog, bank: PlayerBank, rates: MarketRates, classIndex: number, worth: number): number {
  return mostToSell(holdingsOf(catalog, bank, rates), securedBorrowing(bank), { worth, taken: SECURED_LENDERS.map((_, l) => worth * ((catalog.securityLendable[l] as Float64Array)[classIndex] as number)) });
}

/** What the bank holds once `amount` of what is for sale is sold, the same share of every holding. */
export function sellFrom(holdings: Holdings, amount: number): Holdings {
  const share = holdings.availableForSale > 0 ? amount / holdings.availableForSale : 0;
  const { forSale } = holdings;
  return {
    ...holdings,
    availableForSale: holdings.availableForSale - amount,
    liquidWorth: holdings.liquidWorth - forSale.liquidWorth * share,
    taken: holdings.taken.map((value, l) => value - (forSale.taken[l] as number) * share),
    forSale: { liquidWorth: forSale.liquidWorth * (1 - share), taken: forSale.taken.map((value) => value * (1 - share)) },
  };
}

/** What of the bank's securities counts as liquid, cents: those no pledge holds, after a haircut for each class. */
export function liquidSecurities(position: CollateralPosition): number {
  const worth = position.availableForSale + position.heldToMaturity;
  return worth > 0 ? Math.floor(Math.max(0, position.spare) * (position.liquidWorth / worth)) : 0;
}

/** Those holdings against what is owed. */
export function pledge(holdings: Holdings, owed: SecuredBorrowing): CollateralPosition {
  const { required, customerRepo, loans, liquidWorth, fundingForSecurities, availableForSale, heldToMaturity, taken } = holdings;
  const worth = availableForSale + heldToMaturity;
  const share = (l: number) => (worth > 0 ? (taken[l] as number) / worth : 0);
  const lendable = { homeLoanBank: share(HOME_LOAN_BANK), discountWindow: share(DISCOUNT_WINDOW), repurchase: share(REPURCHASE) };
  const pledged = {
    repurchase: securitiesFor(owed.repurchase + customerRepo, 0, lendable.repurchase),
    advances: securitiesFor(owed.advances, loans.homeLoanBank, lendable.homeLoanBank),
    discountWindow: securitiesFor(owed.discountWindow, loans.discountWindow, lendable.discountWindow),
  };
  const held = required + pledged.repurchase + pledged.advances + pledged.discountWindow;
  const spare = worth - held;
  const free = Math.max(0, spare);
  return {
    holdings,
    required,
    liquidWorth,
    fundingForSecurities,
    availableForSale,
    heldToMaturity,
    lendable,
    loans,
    pledged,
    freeToSell: mostToSell(holdings, owed, { worth: availableForSale, taken: holdings.forSale.taken }),
    spare,
    room: {
      repurchase: Math.floor(free * lendable.repurchase),
      advances: Math.max(0, loans.homeLoanBank - owed.advances) + Math.floor(free * lendable.homeLoanBank),
      discountWindow: Math.max(0, loans.discountWindow - owed.discountWindow) + Math.floor(free * lendable.discountWindow),
    },
  };
}
