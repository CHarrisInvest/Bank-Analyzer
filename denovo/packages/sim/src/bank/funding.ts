/**
 * The month's funding step (08_deposits_funding_liquidity.md §7.3): after every other cash flow,
 * bring cash back to the operating minimum through the contingency funding waterfall, or put
 * spare cash to work.
 *
 * The waterfall is the bank's own order of sources. What is owed overnight (federal funds, the
 * Home Loan Bank, repurchase agreements, the discount window) is set afresh each month: the step
 * reckons what the bank would be short with all of it repaid and what it lent overnight returned,
 * then borrows down the list, each source as far as it goes. So an earlier source is used before
 * a later one, and a later one is repaid first. The other steps are not undone: securities sold,
 * an advance taken for a term, brokered certificates sold. If every step runs out and cash is
 * below zero, the bank has failed. Securities that are pledged (`pledging.ts`) are not sold.
 */
import { FUNDING_STEPS, type FundingStep, type SpareCashUse } from '@denovo/config';
import { credit, debit, post } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { cashBalance, type PlayerBank } from './bank';
import {
  activityStockRequired,
  advanceInterestDue,
  advanceLimit,
  advanceRate,
  discountWindowOpen,
  discountWindowRate,
  fedFundsLine,
  fedFundsRate,
  fedFundsSoldRate,
  homeLoanBankOpen,
  ORDINARY_STANDING,
  overnightAdvanceRate,
  payAdvanceInterest,
  repurchaseRate,
  settleStock,
  takeAdvance,
  termAdvances,
  windowInTime,
  type FundingStanding,
} from './borrowing';
import type { Catalog, SecurityDesignation } from './catalog';
import { sellCertificates } from './deposit-book';
import { bulletRule, plannedPurchases, type InvestmentLimits, type InvestRule } from './investing';
import type { MarketRates } from './market-rates';
import { totalAssets, totalDeposits } from './measures';
import { collateralPosition, liquidSecurities, pledge, securedBorrowing, sellFrom, type CollateralPosition, type Holdings, type SecuredBorrowing } from './pledging';
import { buySecurities, markSecurities, securitiesCost, sellSecurities } from './securities-book';
import { brokeredAllowed, certificateDepth, certificateRate } from './wholesale';

const CENTS = 100;

/** The operating minimum, cents: the share of deposits kept in cash, and what is promised to borrowers and not yet paid out. The funding step borrows to restore it, and no securities order is filled out of it. */
export function operatingMinimum(catalog: Catalog, bank: PlayerBank, shareOfDeposits: number): number {
  const { interbank, ndfi, abl, warehouse } = bank.loans.grid;
  return roundHalfAway(totalDeposits(catalog, bank.ledger.balances) * shareOfDeposits) + (interbank?.earmarked ?? 0) + (ndfi?.pending ?? 0) + (abl?.pending ?? 0) + (warehouse?.pending ?? 0);
}

/** Calls back `amount` of what the bank has lent to other banks overnight, in the month's course. The funding step pays the month's interest on it, and is told of it (`FundingPlan.calledBack`). */
export function callFedFunds(catalog: Catalog, bank: PlayerBank, period: number, amount: number): void {
  if (!(amount > 0)) return;
  if (amount > bank.borrowings.fedFundsSold) throw new RangeError(`${amount} cents cannot be called back of ${bank.borrowings.fedFundsSold} lent overnight`);
  post(catalog.chart, bank.ledger, { period, phase: 'securities', source: 'fedFundsSold.returned', lines: [debit(catalog.roles.cash, cents(amount)), credit(catalog.roles.fedFundsSold, cents(amount))] });
  bank.borrowings.fedFundsSold -= amount;
}

/** One class bought at one maturity: the simplest rule spare cash is invested by. */
export interface AutoInvest {
  readonly classIndex: number;
  readonly designation: SecurityDesignation;
  readonly maturityMonths: number;
}

/** A step of the waterfall, and whether the bank turns to it. */
export interface WaterfallStep {
  readonly step: FundingStep;
  readonly use: boolean;
}

/** What the funding step works to. Cents. */
export interface FundingPlan {
  /** The operating minimum: cash is brought back to it. */
  readonly minimumCash: number;
  /** The waterfall, in the bank's order. */
  readonly steps: readonly WaterfallStep[];
  /** The term of an advance, and of brokered certificates, taken by the waterfall, months. */
  readonly advanceMonths: number;
  readonly brokeredMonths: number;
  /** Where cash above `targetCash` goes; `autoInvest` is the securities rule, null where the bank invests none by rule. */
  readonly spareCash: SpareCashUse;
  readonly targetCash: number;
  readonly autoInvest: InvestRule | null;
  /** The investment policy the rule's purchases are held to; left out, the rule buys as it says. */
  readonly investmentLimits?: InvestmentLimits | null;
  /** The most the rule invests this month, cents: what brings the portfolio to the size it means it to be. Left out, all that is spare. */
  readonly investMost?: number;
  /** What was lent overnight as the month opened and has been called back since, for a purchase of securities (`callFedFunds`): it earned interest until then. Left out, nothing was. */
  readonly calledBack?: number;
}

/** The waterfall a bank opens with. */
export function houseWaterfall(catalog: Catalog): WaterfallStep[] {
  return catalog.config.liquidity.waterfall.steps.map((entry) => ({ step: entry.id, use: entry.use }));
}

/** A plan with the house's waterfall: cash kept at `minimumCash`, and spare cash invested by `autoInvest` above `targetCash`, or left where it is. */
export function houseFundingPlan(catalog: Catalog, minimumCash: number, autoInvest: (AutoInvest & { readonly targetCash: number }) | null = null): FundingPlan {
  const { waterfall } = catalog.config.liquidity;
  return { minimumCash, steps: houseWaterfall(catalog), advanceMonths: waterfall.advanceMonths, brokeredMonths: waterfall.brokeredMonths, spareCash: autoInvest ? 'securities' : 'reserves', targetCash: autoInvest?.targetCash ?? minimumCash, autoInvest: autoInvest ? bulletRule(catalog, autoInvest.classIndex, autoInvest.maturityMonths, autoInvest.designation) : null };
}

export interface FundingResult {
  /** Change in federal funds bought, cents: positive when more was borrowed. */
  readonly borrowedChange: number;
  /** Change in what is owed overnight to the Home Loan Bank, under repurchase agreements and at the discount window. */
  readonly advancesChange: number;
  readonly repurchaseChange: number;
  readonly discountWindowChange: number;
  /** An advance for a term, and brokered certificates, taken by the waterfall. */
  readonly advanceTaken: number;
  readonly certificatesSold: number;
  /** Cash raised by selling securities, and the gain or loss realized on them, cents. */
  readonly soldProceeds: number;
  readonly soldGain: number;
  /** Change in what is lent to other banks overnight; spare cash put into Treasury bills; and spare cash invested by the securities rule. */
  readonly fedFundsSoldChange: number;
  readonly billsBought: number;
  readonly invested: number;
  /** Federal funds the bank would have bought on its lines as they ordinarily stand, and could not. */
  readonly linesCut: number;
  /** What the bank owes beyond what its collateral secures, cents. */
  readonly collateralShort: number;
  /** How far cash still is below the operating minimum, cents. */
  readonly shortfall: number;
  readonly cash: number;
}

/** What more a step could raise, by step, cents: what `fundingRoom` gives. */
export type StepRoom = Record<FundingStep, number>;

/**
 * Which steps of the waterfall still stand: all of them, but while the bank's own depositors are
 * running, when those that do not hold in stress (other banks' lines, brokers) raise nothing.
 */
export function stepsStanding(catalog: Catalog, standing: FundingStanding): (step: FundingStep) => boolean {
  if (!standing.run) return () => true;
  const held = new Set<FundingStep>(catalog.config.liquidity.waterfall.steps.filter((entry) => entry.heldInStress).map((entry) => entry.id));
  return (step) => held.has(step);
}

/** Into how many parts `fundingAhead` takes a sale of all that is for sale: what stops being liquid is not in proportion where what is for sale and what is held to maturity differ, for the pledges then rest on another mix. */
const SALE_PARTS = 8;

/** What is owed overnight, by the step that borrows it: each month's funding repays it and draws it afresh. */
function owedOvernight({ borrowed, borrowings: book }: PlayerBank): StepRoom {
  return { fedFunds: borrowed, homeLoanBankOvernight: book.overnightAdvances, repurchase: book.repurchase, sellSecurities: 0, homeLoanBankTerm: 0, brokered: 0, discountWindow: book.discountWindow };
}

/**
 * The month's funding step (`fundBank`) were more and more cash called for: with all that is owed
 * overnight repaid, each step the bank turns to raises all it can, in the bank's own order, and
 * what the bank has to pledge is reckoned again after each. A sale is taken in `parts`. `most`
 * holds a step to less, and `draw` is told of each amount raised, with the bank's collateral before it and after.
 */
function walkWaterfall(catalog: Catalog, bank: PlayerBank, rates: MarketRates, standing: FundingStanding, steps: readonly WaterfallStep[], valued: Holdings, parts: number, most: (step: FundingStep) => number, draw: (step: FundingStep, amount: number, at: CollateralPosition, then: CollateralPosition) => void): void {
  const { borrowings: book } = bank;
  const { maxShareOfAssets } = catalog.config.borrowing.homeLoanBank;
  const stands = stepsStanding(catalog, standing);
  const lends = book.member && homeLoanBankOpen(catalog, standing);
  const lot = Math.max(1, Math.round(catalog.config.liquidity.waterfall.lot * CENTS));
  const before = owedOvernight(bank);
  let holdings = valued;
  let owed: SecuredBorrowing = { repurchase: 0, advances: termAdvances(book).owed, discountWindow: 0 };
  let at = pledge(holdings, owed);
  // Lines and limits are shares of assets as the books have them at each step: what is owed overnight leaves them only as its own step settles it.
  const opening = totalAssets(catalog, bank.ledger.balances);
  let assets = opening;
  const raise = (step: FundingStep, amount: number, next: { readonly holdings?: Holdings; readonly owed?: Partial<SecuredBorrowing> } = {}): void => {
    if (!(amount > 0)) return;
    holdings = next.holdings ?? holdings;
    owed = { ...owed, ...next.owed };
    const then = next.holdings || next.owed ? pledge(holdings, owed) : at;
    draw(step, amount, at, then);
    at = then;
  };
  for (const { step, use } of steps) {
    const cap = use && stands(step) ? most(step) : 0;
    switch (step) {
      case 'fedFunds': {
        const line = cap > 0 ? fedFundsLine(catalog, bank, standing) : 0;
        const amount = Math.min(cap, assets === opening ? line : Math.floor(assets * (line / Math.max(1, opening))));
        raise(step, amount);
        if (use) assets += amount - before.fedFunds;
        break;
      }
      case 'homeLoanBankOvernight':
      case 'homeLoanBankTerm': {
        const room = lends ? Math.max(0, Math.min(cap, Math.floor(assets * maxShareOfAssets) - owed.advances, at.room.advances)) : 0;
        const amount = step === 'homeLoanBankOvernight' ? room : Math.floor(room / lot) * lot;
        // What rests on loans pledges nothing that is liquid, and comes first.
        const onLoans = Math.min(amount, Math.max(0, at.loans.homeLoanBank - owed.advances));
        raise(step, onLoans, { owed: { advances: owed.advances + onLoans } });
        raise(step, amount - onLoans, { owed: { advances: owed.advances + amount - onLoans } });
        if (use) assets += amount - before[step];
        break;
      }
      case 'repurchase':
      case 'discountWindow': {
        const room = at.room[step];
        // What is owed at the window already was pledged in time; what more it would lend is held to what can be.
        const lent = step === 'repurchase' ? room : discountWindowOpen(catalog, standing) ? Math.min(room, before.discountWindow + windowInTime(standing, Math.max(0, room - before.discountWindow))) : 0;
        const amount = Math.min(cap, lent);
        raise(step, amount, { owed: { [step]: amount } });
        if (use) assets += amount - before[step];
        break;
      }
      case 'sellSecurities':
        for (let left = parts, free = Math.min(cap, at.freeToSell); left > 0 && free > 0; left--) {
          const amount = Math.floor(free / left);
          raise(step, amount, { holdings: sellFrom(holdings, amount) });
          free -= amount;
        }
        break;
      case 'brokered': {
        const c = catalog.brokeredCertificate;
        const entry = catalog.certificates[c];
        if (!entry || !(cap > 0) || !brokeredAllowed(catalog, bank.capital, standing.waiver)) break;
        const amount = Math.floor(Math.min(cap, Math.max(0, certificateDepth(catalog, c, assets) - (bank.deposits.inflow[entry.product] as number))) / lot) * lot;
        raise(step, amount);
        assets += amount;
        break;
      }
    }
  }
}

/**
 * What each step raises beyond what it is owed already, cents: below zero where the month's
 * funding would repay some of what is owed there and could not draw it again. A step that is not
 * `counted` draws again what it is owed, as far as it can, and no more.
 */
function stepsBeyondOwed(catalog: Catalog, bank: PlayerBank, rates: MarketRates, standing: FundingStanding, steps: readonly WaterfallStep[], counted: (step: FundingStep) => boolean, valued: Holdings): StepRoom {
  const owed = owedOvernight(bank);
  const room: StepRoom = { fedFunds: -owed.fedFunds, homeLoanBankOvernight: -owed.homeLoanBankOvernight, repurchase: -owed.repurchase, sellSecurities: 0, homeLoanBankTerm: 0, brokered: 0, discountWindow: -owed.discountWindow };
  walkWaterfall(catalog, bank, rates, standing, steps, valued, 1, (step) => (counted(step) ? Number.POSITIVE_INFINITY : owed[step]), (step, amount) => (room[step] += amount));
  return room;
}

/**
 * What more each step of the waterfall could raise today, as the month's funding step would raise
 * it: the steps share the bank's collateral, so each is reckoned on what the steps before it, in
 * the bank's order, would leave. `counted` says which steps are asked for; the rest raise nothing
 * new. `position` is the bank's collateral as it stands, where the caller has reckoned it already.
 */
export function fundingRoom(catalog: Catalog, bank: PlayerBank, rates: MarketRates, standing: FundingStanding, steps: readonly WaterfallStep[], counted: (step: FundingStep) => boolean = () => true, position: CollateralPosition = collateralPosition(catalog, bank, rates, undefined, standing.facility === true)): StepRoom {
  const room = stepsBeyondOwed(catalog, bank, rates, standing, steps, counted, position.holdings);
  for (const step of FUNDING_STEPS) room[step] = Math.max(0, room[step]);
  return room;
}

/**
 * What the bank can lend now and still pay its way, cents: its cash above the operating minimum
 * and what the steps of its waterfall that fund lending could raise (its overnight lines, the
 * Home Loan Bank, its securities that no pledge holds). A bank does not make a loan it has no
 * money to fund: applications beyond this are turned away (07_lending_and_credit.md §4, where
 * demand beyond what a bank can do is not booked).
 */
export function lendingCapacity(catalog: Catalog, bank: PlayerBank, rates: MarketRates, minimumCash: number, standing: FundingStanding = ORDINARY_STANDING, steps: readonly WaterfallStep[] = houseWaterfall(catalog)): number {
  const { cash, borrowed } = lendingSources(catalog, bank, rates, minimumCash, standing, steps);
  return Math.max(0, Math.floor(cash + borrowed));
}

/**
 * The two parts of `lendingCapacity`, cents: what the bank could lend out of what it has (its cash
 * above the operating minimum, below zero where it is short of it, and the securities it could
 * sell), and what the steps that fund lending would lend it, less what is owed overnight that the
 * month's funding would repay and could not draw again.
 */
export function lendingSources(catalog: Catalog, bank: PlayerBank, rates: MarketRates, minimumCash: number, standing: FundingStanding = ORDINARY_STANDING, steps: readonly WaterfallStep[] = houseWaterfall(catalog), position: CollateralPosition = collateralPosition(catalog, bank, rates, undefined, standing.facility === true)): { readonly cash: number; readonly borrowed: number } {
  const funds = new Set(catalog.config.liquidity.waterfall.steps.filter((entry) => entry.fundsLending).map((entry) => entry.id));
  const beyond = (counted: (step: FundingStep) => boolean) => {
    const room = stepsBeyondOwed(catalog, bank, rates, standing, steps, counted, position.holdings);
    return { sold: room.sellSecurities, all: FUNDING_STEPS.reduce((sum, step) => sum + room[step], 0) };
  };
  const { sold, all } = beyond((step) => funds.has(step));
  // A step that funds no lending is still drawn on where it comes before one that does, and takes collateral that one counts on for more: no more is lent than all of them raise.
  const used = steps.filter((entry) => entry.use);
  const most = used.some(({ step }, i) => !funds.has(step) && used.slice(i + 1).some((later) => funds.has(later.step))) ? Math.min(all, beyond(() => true).all) : all;
  return { cash: cashBalance(catalog, bank) - minimumCash + sold, borrowed: most - sold };
}

/** What the month's funding would raise in one go, as it walks the waterfall, cents. */
export interface Draw {
  /** The cash it brings: less its interest for the month, and the stock the Home Loan Bank has a borrower buy with an advance. */
  readonly raises: number;
  /** What it adds to assets, and to wholesale funding: what is borrowed, and nothing for a sale. */
  readonly adds: number;
  /** What stops being liquid beyond the cash it brings: the securities sold, or pledged for it. */
  readonly takes: number;
}

/** What the month's funding has to go on, cents: see `fundingAhead`. */
export interface FundingAhead {
  /** Cash over the operating minimum with all that is owed overnight repaid; below zero where the bank would have to borrow it again. */
  readonly inHand: number;
  /** What is repaid, which leaves assets and wholesale funding alike, and what liquid assets then change by. */
  readonly repaid: number;
  readonly liquid: number;
  readonly draws: readonly Draw[];
}

/**
 * The month's funding step (`fundBank`) as it would go were more and more cash called for: what is
 * owed overnight is repaid, then each step the bank turns to raises all it can in the bank's own
 * order, each settled before the next. What is lent is paid out of `inHand` first, then of each
 * draw in turn. `valued` is what the bank has to pledge, valued by the caller once (`holdingsOf`).
 */
export function fundingAhead(catalog: Catalog, bank: PlayerBank, rates: MarketRates, minimumCash: number, standing: FundingStanding, steps: readonly WaterfallStep[], valued: Holdings): FundingAhead {
  const { borrowings: book } = bank;
  const { activityStockShareOfAdvances: stock } = catalog.config.borrowing.homeLoanBank;
  const cost = overnightCosts(catalog, rates, bank, standing);
  const term = termAdvances(book);
  const repaid = bank.borrowed + book.overnightAdvances + book.repurchase + book.discountWindow;
  const interest = advanceInterestDue(book, term.weighted) + bank.borrowed * cost.fedFunds + book.overnightAdvances * cost.advances + book.repurchase * cost.repurchase + book.discountWindow * cost.discountWindow;
  const released = book.member ? book.activityStock - activityStockRequired(catalog, term.owed) : 0;
  const liquid = released - interest - repaid + liquidSecurities(pledge(valued, { repurchase: 0, advances: term.owed, discountWindow: 0 })) - liquidSecurities(pledge(valued, securedBorrowing(bank)));
  /** The cash a dollar raised brings: less its interest for the month, and the stock the Home Loan Bank has a borrower buy. */
  const brings: StepRoom = {
    fedFunds: 1 - cost.fedFunds,
    homeLoanBankOvernight: 1 - stock - cost.advances,
    homeLoanBankTerm: 1 - stock - half(advanceRate(catalog, rates, catalog.config.liquidity.waterfall.advanceMonths)),
    repurchase: 1 - cost.repurchase,
    discountWindow: 1 - cost.discountWindow,
    sellSecurities: 1,
    brokered: 1,
  };
  const draws: Draw[] = [];
  walkWaterfall(catalog, bank, rates, standing, steps, valued, SALE_PARTS, () => Number.POSITIVE_INFINITY, (step, amount, at, then) => {
    draws.push({ raises: amount * brings[step], adds: step === 'sellSecurities' ? 0 : amount, takes: Math.max(0, liquidSecurities(at) - liquidSecurities(then)) });
  });
  return { inHand: cashBalance(catalog, bank) + book.fedFundsSold + released - interest - repaid - minimumCash, repaid, liquid, draws };
}

/** The share of a month's interest that half the month's rate comes to: interest is on the average of what was owed at the start and the end. */
const half = (rate: number): number => rate / (2 * MONTHS_PER_YEAR);

/** What each overnight source charges for half a month, as a share of what is owed. */
function overnightCosts(catalog: Catalog, rates: MarketRates, bank: PlayerBank, standing: FundingStanding) {
  return { fedFunds: half(fedFundsRate(catalog, rates, bank.borrowings.grade)), advances: half(overnightAdvanceRate(catalog, rates)), repurchase: half(repurchaseRate(catalog, rates)), discountWindow: half(discountWindowRate(catalog, rates, standing)) };
}

/**
 * What to raise from a source so that `net` of it covers `need`, no more than `most`: `guess` is
 * where to start, and the last cents, which rounding leaves, are added.
 */
function raise(need: number, most: number, guess: number, net: (amount: number) => number): number {
  if (!(need > 0) || !(most > 0)) return 0;
  let amount = Math.min(most, Math.max(0, guess));
  for (let tries = 0; tries < 8 && amount < most; tries++) {
    const short = need - net(amount);
    if (!(short > 0)) break;
    amount = Math.min(most, amount + short);
  }
  return amount;
}

export function fundBank(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates, standing: FundingStanding, plan: FundingPlan): FundingResult {
  const { roles, chart } = catalog;
  const { ledger, borrowings: book } = bank;
  const { minimumCash } = plan;
  const activityShare = catalog.config.borrowing.homeLoanBank.activityStockShareOfAdvances;
  const lot = Math.max(1, Math.round(catalog.config.liquidity.waterfall.lot * CENTS));

  // What is owed overnight as the step begins, and what each source charges for half a month.
  const before = { fedFunds: bank.borrowed, advances: book.overnightAdvances, repurchase: book.repurchase, discountWindow: book.discountWindow };
  const cost = overnightCosts(catalog, rates, bank, standing);
  type Overnight = keyof typeof before;
  /** Interest for the month on a source that ends it owing `after`. */
  const interestOn = (source: Overnight, after: number): number => roundHalfAway((before[source] + after) * cost[source]);
  const sold = book.fedFundsSold;
  const term = termAdvances(book);
  let termOwed = term.owed;
  let termWeighted = term.weighted;
  let termInterest = advanceInterestDue(book, termWeighted);

  // Cash as it would stand with everything owed overnight repaid and its interest paid, what was lent overnight returned, and the Home Loan Bank's stock at what the advances for a term require.
  let need = minimumCash - (cashBalance(catalog, bank) - before.fedFunds - before.advances - before.repurchase - before.discountWindow + sold + (book.member ? book.activityStock - activityStockRequired(catalog, termOwed) : 0) - termInterest);
  need += interestOn('fedFunds', 0) + interestOn('advances', 0) + interestOn('repurchase', 0) + interestOn('discountWindow', 0);

  const after = { fedFunds: 0, advances: 0, repurchase: 0, discountWindow: 0 };
  /** What the secured lenders are owed, as the walk has it so far. */
  const owed = (): SecuredBorrowing => ({ repurchase: after.repurchase, advances: termOwed + after.advances, discountWindow: after.discountWindow });
  /** Borrows overnight from a source, as far as `most`, for what is still needed; `stock` is the share of it that must be put into the lender's stock. */
  const borrow = (source: Overnight, room: () => number, stock = 0): void => {
    // What a source would lend is reckoned only where something is still needed.
    const most = need > 0 ? room() : 0;
    const idle = interestOn(source, 0);
    const base = termOwed + after.advances;
    const net = (amount: number): number => amount - (interestOn(source, amount) - idle) - (stock > 0 ? activityStockRequired(catalog, base + amount) - activityStockRequired(catalog, base) : 0);
    const amount = raise(need, most, Math.ceil((need - idle + before[source] * cost[source]) / (1 - cost[source] - stock)), net);
    after[source] = amount;
    need -= net(amount);
  };
  const account = { fedFunds: roles.fedFundsPurchased, advances: roles.homeLoanBankAdvances, repurchase: roles.repurchaseAgreements, discountWindow: roles.discountWindow };
  const expense = { fedFunds: roles.fedFundsInterestExpense, advances: roles.homeLoanBankInterestExpense, repurchase: roles.repurchaseInterestExpense, discountWindow: roles.discountWindowInterestExpense };
  const settled = new Set<Overnight>();
  /** Posts a source's month: what was borrowed or repaid, and its interest. Federal funds post every month, as they always have. */
  const settle = (source: Overnight): void => {
    if (settled.has(source)) return;
    settled.add(source);
    const change = after[source] - before[source];
    const amount = cents(Math.abs(change));
    const always = source === 'fedFunds';
    const name = source === 'fedFunds' ? 'funding' : source === 'advances' ? 'homeLoanBank' : source;
    if (always || change !== 0) post(chart, ledger, { period, phase: 'funding', source: change >= 0 ? `${name}.borrowed` : `${name}.repaid`, lines: change >= 0 ? [debit(roles.cash, amount), credit(account[source], amount)] : [debit(account[source], amount), credit(roles.cash, amount)] });
    const interest = interestOn(source, after[source]);
    if (always || interest !== 0) post(chart, ledger, { period, phase: 'funding', source: `${name}.interestPaid`, lines: [debit(expense[source], cents(interest)), credit(roles.cash, cents(interest))] });
    if (source === 'fedFunds') {
      bank.borrowed = after.fedFunds;
      book.month.fedFundsInterest = interest;
    } else if (source === 'advances') {
      book.overnightAdvances = after.advances;
      book.month.advancesInterest += interest;
    } else if (source === 'repurchase') {
      book.repurchase = after.repurchase;
      book.month.repurchaseInterest = interest;
    } else {
      book.discountWindow = after.discountWindow;
      book.month.discountWindowInterest = interest;
    }
  };

  let soldProceeds = 0;
  let soldGain = 0;
  let advanceTaken = 0;
  let certificatesSold = 0;
  let linesCut = 0;
  const lender = (): { open: boolean; limit: number } => ({ open: book.member && homeLoanBankOpen(catalog, standing), limit: Math.max(0, advanceLimit(catalog, bank) - termOwed - after.advances) });
  // While its depositors are running, the steps that do not hold in stress raise nothing; and while the emergency facility is open the Federal Reserve lends against securities at what they cost.
  const stands = stepsStanding(catalog, standing);
  const collateral = (): CollateralPosition => collateralPosition(catalog, bank, rates, owed(), standing.facility === true);
  for (const { step, use } of plan.steps) {
    if (!use) continue;
    const standsNow = stands(step);
    switch (step) {
      case 'fedFunds': {
        borrow('fedFunds', () => (standsNow ? fedFundsLine(catalog, bank, standing) : 0));
        // What its lines as they ordinarily stand would have covered, and did not.
        if (need > 0) linesCut = Math.max(0, Math.min(need, fedFundsLine(catalog, bank, ORDINARY_STANDING) - after.fedFunds));
        settle('fedFunds');
        break;
      }
      case 'homeLoanBankOvernight': {
        borrow('advances', () => {
          const { open, limit } = lender();
          return open && standsNow ? Math.min(limit, collateral().room.advances) : 0;
        }, activityShare);
        settle('advances');
        break;
      }
      case 'repurchase':
        borrow('repurchase', () => (standsNow ? collateral().room.repurchase : 0));
        settle('repurchase');
        break;
      case 'discountWindow':
        // Overnight borrowing is set afresh: what was owed as the month opened was pledged in time, and only what is asked beyond it is held to what can be.
        borrow('discountWindow', () => (standsNow && discountWindowOpen(catalog, standing) ? Math.min(collateral().room.discountWindow, before.discountWindow + windowInTime(standing, Math.max(0, collateral().room.discountWindow - before.discountWindow))) : 0));
        settle('discountWindow');
        break;
      case 'sellSecurities': {
        if (!(need > 0) || !standsNow) break;
        // The same share of each class of the securities for sale: those no pledge holds.
        const atCost = securitiesCost(catalog, bank.securities).afs;
        const held = collateral();
        if (held.availableForSale > 0 && held.freeToSell > 0) {
          const share = Math.min(1, Math.min(need, held.freeToSell) / held.availableForSale);
          // Where the sale takes all that no pledge holds, each holding's part is rounded down: rounded to the nearest cent, the parts could take a cent of what a pledge needs.
          const all = need >= held.freeToSell;
          let proceeds = 0;
          catalog.securities.forEach((_, classIndex) => {
            proceeds += sellSecurities(catalog, bank.securities, ledger, period, rates, classIndex, share, undefined, all);
          });
          soldGain += proceeds - (atCost - securitiesCost(catalog, bank.securities).afs);
          soldProceeds += proceeds;
          need -= proceeds;
        }
        break;
      }
      case 'homeLoanBankTerm': {
        if (!(need > 0) || !standsNow) break;
        const { open, limit } = lender();
        const most = open ? Math.min(limit, collateral().room.advances) : 0;
        const rate = advanceRate(catalog, rates, plan.advanceMonths);
        const base = termOwed + after.advances;
        const net = (amount: number): number => amount - (advanceInterestDue(book, termWeighted + amount * rate) - termInterest) - (activityStockRequired(catalog, base + amount) - activityStockRequired(catalog, base));
        // An advance comes in whole lots, as far as the lender goes.
        const amount = Math.min(Math.floor(most / lot) * lot, Math.ceil(raise(need, most, Math.ceil(need / (1 - half(rate) - activityShare)), net) / lot) * lot);
        if (amount > 0) {
          takeAdvance(catalog, bank, period, rates, amount, plan.advanceMonths);
          const now = termAdvances(book);
          const interest = advanceInterestDue(book, now.weighted);
          need -= amount - (interest - termInterest) - (activityStockRequired(catalog, base + amount) - activityStockRequired(catalog, base));
          termOwed = now.owed;
          termWeighted = now.weighted;
          termInterest = interest;
          advanceTaken += amount;
        }
        break;
      }
      case 'brokered': {
        const c = catalog.brokeredCertificate;
        const entry = catalog.certificates[c];
        if (!(need > 0) || !entry || !standsNow || !brokeredAllowed(catalog, bank.capital, standing.waiver)) break;
        const months = Math.min(Math.max(plan.brokeredMonths, entry.terms.shortestMonths), catalog.deposits[entry.product]?.termMonths ?? plan.brokeredMonths);
        // Certificates are sold in whole lots, as far as the market takes the bank's paper in a month.
        const depth = Math.max(0, certificateDepth(catalog, c, totalAssets(catalog, ledger.balances)) - (bank.deposits.inflow[entry.product] as number));
        const amount = Math.min(Math.floor(depth / lot) * lot, Math.ceil(need / lot) * lot);
        if (amount > 0) {
          sellCertificates(catalog, bank.deposits, ledger, period, entry.product, amount, months, certificateRate(catalog, rates, c, months));
          certificatesSold += amount;
          book.month.certificatesSold += amount;
          need -= amount;
        }
        break;
      }
    }
  }
  // A source the bank no longer turns to is repaid.
  for (const source of ['fedFunds', 'advances', 'repurchase', 'discountWindow'] as const) settle(source);

  // What is spare, once nothing is owed overnight: lent to other banks overnight, put into Treasury bills, or invested by the securities rule.
  const borrowing = after.fedFunds + after.advances + after.repurchase + after.discountWindow > 0;
  const spare = borrowing ? 0 : Math.max(0, Math.floor(minimumCash - need - Math.max(plan.targetCash, minimumCash)));
  const lent = plan.spareCash === 'fedFundsSold' ? spare : 0;
  if (lent !== sold) {
    const amount = cents(Math.abs(lent - sold));
    post(chart, ledger, { period, phase: 'funding', source: lent > sold ? 'fedFundsSold.lent' : 'fedFundsSold.returned', lines: lent > sold ? [debit(roles.fedFundsSold, amount), credit(roles.cash, amount)] : [debit(roles.cash, amount), credit(roles.fedFundsSold, amount)] });
    book.fedFundsSold = lent;
  }
  const earned = roundHalfAway((sold + (plan.calledBack ?? 0) + lent) * half(fedFundsSoldRate(catalog, rates)));
  if (earned > 0) post(chart, ledger, { period, phase: 'funding', source: 'fedFundsSold.interestEarned', lines: [debit(roles.cash, cents(earned)), credit(roles.fedFundsSoldInterest, cents(earned))] });
  book.month.fedFundsSoldInterest = earned;
  let invested = 0;
  let billsBought = 0;
  if (spare > 0 && plan.spareCash === 'bills' && catalog.billClass >= 0) {
    billsBought = spare;
    buySecurities(catalog, bank.securities, ledger, period, rates, { classIndex: catalog.billClass, designation: 'afs', maturityMonths: catalog.config.liquidity.spareCash.bills.months, amount: spare });
  } else if (spare > 0 && plan.spareCash === 'securities' && plan.autoInvest) {
    // What the rule may not buy, for the portfolio's size or the investment policy, stays where it is.
    for (const purchase of plannedPurchases(catalog, bank.securities, rates, plan.autoInvest, Math.min(spare, Math.max(0, plan.investMost ?? spare)), period, plan.investmentLimits ?? null,bank.finance.holdings)) {
      buySecurities(catalog, bank.securities, ledger, period, rates, purchase);
      invested += purchase.amount;
    }
  }
  // The month's interest on advances for a term, and the Home Loan Bank's stock at what the bank now owes it requires.
  payAdvanceInterest(catalog, bank, period);
  settleStock(catalog, bank, period);
  // Holdings changed after this month's mark, so mark again.
  if (soldProceeds > 0 || invested > 0 || billsBought > 0) markSecurities(catalog, bank.securities, ledger, period, rates);
  const cash = cashBalance(catalog, bank);
  return {
    borrowedChange: after.fedFunds - before.fedFunds,
    advancesChange: after.advances - before.advances,
    repurchaseChange: after.repurchase - before.repurchase,
    discountWindowChange: after.discountWindow - before.discountWindow,
    advanceTaken,
    certificatesSold,
    soldProceeds,
    soldGain,
    fedFundsSoldChange: lent - sold,
    billsBought,
    invested,
    linesCut,
    // Only what is owed a lender that holds collateral can be short of it: deposits that cannot be secured leave when the month's are planned.
    collateralShort: termOwed + after.advances + after.repurchase + (book.customerRepo??0) + after.discountWindow > 0 ? Math.max(0, -collateralPosition(catalog, bank, rates, undefined, standing.facility === true).spare) : 0,
    shortfall: Math.max(0, minimumCash - cash),
    cash,
  };
}
