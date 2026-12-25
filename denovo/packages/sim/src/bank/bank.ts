import type {SwapPositions} from '../businesses/swaps';
import type {BankInventory} from '../businesses/capital-markets';
import type {BankCommunity} from '../businesses/community';
import {held} from '../businesses/capital-markets-book';
import type {position} from '../businesses/securitization';
import {openingFinance,type Finance} from '../corporate/terms';
/**
 * One player bank: its ledger and the books behind it, and the checks that tie them together
 * (CLAUDE.md §5.3, §5.6).
 */
import { checkLedger } from '../accounting/invariants';
import { leafOf } from '../accounting/coa';
import { closePeriod, createLedger, credit, debit, OPENING_PERIOD, post, type Ledger } from '../accounting/ledger';
import { cents, roundHalfAway, type Cents } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { ladderTotals } from '../kernels/ladder-grid';
import { LATE_SLOTS } from '../kernels/loan-grid';
import { advancesOwed, borrowingProblems, createBorrowingBook, type BorrowingBook } from './borrowing';
import type { Catalog } from './catalog';
import { createDepositBook, type DepositBook } from './deposit-book';
import { createFeeState, type FeeState } from './fees';
import { createLoanBook, type LoanBook } from './loan-book';
import { arrearsProblem } from './arrears';
import { materialProblem } from './material';
import { propertyCarried, workoutProblem } from './workouts';
import { heldForSale } from './sales';
import { createSecuritiesBook, securitiesCost, securitiesProblems, type SecuritiesBook } from './securities-book';
import { checkCapital, type CapitalBasis, type CapitalPosition } from './capital';
import { carriedCredits } from './tax-credits';
import { accrueIncomeTax, createTaxState, openTaxYear, type TaxState } from './tax';
import { createRateRiskBook, type RateRiskBook } from './rate-risk';
import { createHedgeBook, hedgeProblems, hedgeTotals, type HedgeBook } from './hedges';

export interface PlayerBank {
  clientSwaps?:SwapPositions;
  /** What a dealer department of the bank's own holds of clients' issues, at market, and its month's coupons. */
  underwriting?:BankInventory;
  /** Loans to community development funds and deposits at community development banks, and what its corporations hold of them. */
  community?:BankCommunity;
  trustPositions?:ReturnType<typeof position>[];
  merchantPayable?:number;
  rewardPayable?:number;
  msr?: number;
  msrReserve?: number;
  financialInvestment?: number;
  operatingCash?: number;
  /** What the companies the bank owns owe others, cents: at the close of `through` and of the two months before it, the latest first (`businesses/books.ts`, `companyDebts`). `allowance` is the allowance on their loans at the close of `through`, which joins Tier 2 (10 §2); absent where there is none. All of it is absent where they owe nothing and have none. */
  companyDebts?: { through: number; owed: number[]; allowance?: number };
  finance: Finance;
  name: string;
  ledger: Ledger;
  loans: LoanBook;
  deposits: DepositBook;
  /** Fees on deposit accounts and debit cards: where the cap on interchange stands, and the month's figures. */
  fees: FeeState;
  securities: SecuritiesBook;
  /** Cash at the start of the month, cents: half of the average balance that earns interest. */
  cashBegin: number;
  tax: TaxState;
  /** Deposit insurance accrued and not yet paid, cents. */
  assessmentAccrued: number;
  /** Overnight federal funds purchased, cents. */
  borrowed: number;
  /** The rest of what the bank borrows and lends in the wholesale markets: the Federal Home Loan Bank and its stock, repurchase agreements, the discount window, federal funds sold. */
  borrowings: BorrowingBook;
  /** True when the bank has elected the community bank leverage ratio framework. */
  cblrElected: boolean;
  cblrGraceQuartersUsed: number;
  /** Regulatory capital at the last month end, and what it was measured from. */
  capital: CapitalPosition | null;
  capitalBasis: CapitalBasis | null;
  /** Where the bank stood against the board's limits on interest-rate risk, and how fast its deposits without a term have been leaving. */
  rateRisk: RateRiskBook;
  /** The swaps, caps and floors the bank holds against its own interest-rate risk, and the cash posted for them. */
  hedges: HedgeBook;
  /** Quarter ends spent in the leverage framework's grace, one bit each, the latest lowest (10 §4.3). */
  cblrGraceHistory: number;
  /** 1 while the bank stands under one of its own capital targets and has been told (10 §4.5). */
  targetsFlagged: number;
}

export function createPlayerBank(catalog: Catalog, name: string): PlayerBank {
  return { name, finance:openingFinance(), ledger: createLedger(catalog.chart), loans: createLoanBook(catalog), deposits: createDepositBook(catalog), fees: createFeeState(catalog), securities: createSecuritiesBook(catalog), cashBegin: 0, tax: createTaxState(catalog), assessmentAccrued: 0, borrowed: 0, borrowings: createBorrowingBook(catalog), cblrElected: false, cblrGraceQuartersUsed: 0, capital: null, capitalBasis: null, rateRisk: createRateRiskBook(catalog), hedges: createHedgeBook(), cblrGraceHistory: 0, targetsFlagged: 0 };
}

/** The ledger balance of an account in the sign statements show for its side: debit-positive as stored. */
export function ledgerBalance(catalog: Catalog, ledger: Ledger, accountCode: string): number {
  return ledger.balances[leafOf(catalog.chart, accountCode)] as number;
}

export function cashBalance(catalog: Catalog, bank: PlayerBank): number {
  return ledgerBalance(catalog, bank.ledger, catalog.roles.cash);
}

export interface Capitalization {
  /** Par value of the shares sold, cents. */
  readonly commonStock: Cents;
  /** Paid in above par, cents. */
  readonly surplus: Cents;
  /** Organizing and pre-opening costs already spent, cents. */
  readonly preOpeningCosts: Cents;
  /** The first branch's premises bought before opening (its fit-out, a building), cents: capitalized, not spent. */
  readonly premises?: Cents;
  /** A standalone fixture may supply its rate only at the first monthly provision. */
  readonly homeState?: string;
}

/**
 * The opening balance sheet: capital raised, less what was spent getting to opening day. Closes
 * the opening period, so the bank starts month 0 with an accumulated deficit.
 */
export function capitalize(catalog: Catalog, bank: PlayerBank, capital: Capitalization): void {
  const { roles, chart } = catalog;
  post(chart, bank.ledger, {
    period: OPENING_PERIOD,
    phase: 'opening',
    source: 'opening.capitalRaised',
    lines: [debit(roles.cash, cents(capital.commonStock + capital.surplus)), credit(roles.commonStock, capital.commonStock), credit(roles.surplus, capital.surplus)],
  });
  post(chart, bank.ledger, {
    period: OPENING_PERIOD,
    phase: 'opening',
    source: 'opening.preOpeningCosts',
    lines: [debit(roles.preOpeningCosts, capital.preOpeningCosts), credit(roles.cash, capital.preOpeningCosts)],
  });
  if (capital.premises && capital.premises > 0) post(chart, bank.ledger, { period: OPENING_PERIOD, phase: 'opening', source: 'opening.premises', lines: [debit(roles.premisesCost, capital.premises), credit(roles.cash, capital.premises)] });
  if (capital.homeState) accrueIncomeTax(catalog, bank, OPENING_PERIOD, {
    quarterEnd: false, yearEnd: false,
  });
  closePeriod(chart, bank.ledger);
  bank.cashBegin = cashBalance(catalog, bank);
  if (!capital.homeState) openTaxYear(catalog, bank);
}

/** Call first each month, before anything moves cash. */
export function beginBankMonth(catalog: Catalog, bank: PlayerBank): void {
  bank.cashBegin = cashBalance(catalog, bank);
}

/**
 * Interest on the balance at the Federal Reserve, on the average of the month's opening and
 * closing cash, received in the month. Call after everything else that moves cash.
 */
export function accrueCashInterest(catalog: Catalog, bank: PlayerBank, period: number, rate: number): void {
  const average = (bank.cashBegin + cashBalance(catalog, bank)) / 2;
  const interest = cents(Math.max(0, roundHalfAway((average * rate) / MONTHS_PER_YEAR)));
  post(catalog.chart, bank.ledger, {
    period,
    phase: 'accrual',
    source: 'cash.interestEarned',
    lines: [debit(catalog.roles.cash, interest), credit(catalog.roles.cashInterestIncome, interest)],
  });
}

function ledgerChecks(catalog: Catalog, bank: PlayerBank, failures: string[]) {
  const { ledger } = bank;
  const tie = (what: string, books: number, accountCode: string, sign: 1 | -1) => {
    const inLedger = sign * ledgerBalance(catalog, ledger, accountCode);
    if (books !== inLedger) failures.push(`${bank.name}: ${what} is ${books} cents in the books but ${inLedger} in account ${accountCode}`);
  };
  const total = (values: ArrayLike<number>) => {
    let t = 0;
    for (let i = 0; i < values.length; i++) t += values[i] as number;
    return t;
  };

  return { tie, total };
}

/** Also checked at 11a, while income accounts and the other books are still open. */
export function checkLoanLedger(catalog: Catalog, bank: PlayerBank): string[] {
  const failures: string[] = [];
  const { loans } = bank;
  const { tie, total } = ledgerChecks(catalog, bank, failures);
  const matched = loans.matched;
  let discounts = 0, premiums = 0;
  if (matched && (!Number.isSafeInteger(matched.month) || matched.month < 0 ||
    !Number.isSafeInteger(matched.rights) || matched.rights < 0 || matched.products.length !== catalog.loans.length))
    failures.push(`${bank.name}: invalid matched loan summary`);

  // Loan cohorts by ledger account; allowance by product.
  const { grid } = loans;
  const perProduct = grid.tiers * grid.buckets;
  const loanAccounts = new Map<string, number>();
  catalog.loans.forEach((p, product) => {
    let balance = 0;
    for (let i = product * perProduct, end = i + perProduct; i < end; i++) {
      const held = grid.balance[i] as number;
      if (held < 0 || !Number.isSafeInteger(held)) failures.push(`${bank.name}: a ${p.id} cohort holds ${held} cents`);
      balance += held;
    }
    if(bank.trustPositions)for(const x of bank.trustPositions)if(x.product===p.id)balance+=x.loan;
    if(grid.ndfi?.product===product)balance+=grid.ndfi.balance;
    if(grid.abl?.product===product)balance+=grid.abl.balance;
    if(grid.warehouse?.product===product)balance+=grid.warehouse.balance;
    if(grid.interbank?.product===product)balance+=grid.interbank.balance;
    if(p.id==="equipment_lease")balance+=loans.equipment?.investment??0;
    if (matched) {
      const m = matched.products[product];
      if (!m || ![m.face, m.premium, m.discount, m.pastDue, m.acl, m.loss].every(n => Number.isSafeInteger(n) && n >= 0)
        || !Number.isSafeInteger(m.lateBasis) || m.lateBasis > m.premium || -m.lateBasis > m.discount
        || !Number.isSafeInteger(m.face + m.premium) || m.pastDue > m.face || m.discount > m.face
        || m.pastDue + m.lateBasis < 0
        || m.face - m.pastDue + m.premium - m.discount - m.lateBasis < 0
        || (!m.pastDue && m.lateBasis) || (m.pastDue === m.face && m.lateBasis !== m.premium - m.discount)
        || (!m.face && (m.premium || m.acl)) || (!matched.rights && m.face)
        || m.acl > Number(loans.allowance[product]) || m.loss > Number(loans.chargedOff[product]))
        failures.push(`${bank.name}: invalid matched holding for ${p.id}`);
      if (m) {
        balance += m.face;
        discounts += m.discount;
        premiums += m.premium;
      }
    }
    loanAccounts.set(p.ledger.balance, (loanAccounts.get(p.ledger.balance) ?? 0) + balance);
    if ((loans.allowance[product] as number) < 0) failures.push(`${bank.name}: allowance for ${p.id} is negative (${loans.allowance[product]} cents)`);
  });
  for (const [account, balance] of loanAccounts) tie('loans', balance, account, 1);
  tie('trust securities',bank.trustPositions?.reduce((n,x)=>n+x.value,0)??0,'1340',1);
  tie('underwriting inventory',held(bank.underwriting?.positions??[]),'1350',1);
  tie('loans to community development funds',bank.community?.loans??0,catalog.config.community.accounts.loans,1);
  tie('deposits at community development banks',bank.community?.deposits??0,catalog.config.community.accounts.deposits,1);
  tie('shares of tax credit funds',bank.community?.funds??0,catalog.config.community.accounts.funds,1);
  tie('trust debt',bank.trustPositions?.reduce((n,x)=>n+x.debt,0)??0,'2235',-1);
  tie('allowance for credit losses', (bank.trustPositions?.reduce((n,x)=>n+x.acl,0)??0)+total(loans.allowance)+(loans.equipment?.acl??0)+(bank.community?.allowance??0), catalog.roles.allowance, -1);
  tie('reserve for unfunded commitments', total(loans.unfunded), catalog.roles.unfundedReserve, -1);
  // Loans that are behind are part of their cohort, and the allowance rolls forward: what it was, with the month's provision for loans and recoveries, less what was charged off.
  const { late } = grid;
  catalog.loans.forEach((p, product) => {
    if (late) {
      for (let cell = product * perProduct, end = cell + perProduct; cell < end; cell++) {
        const at = cell * LATE_SLOTS;
        const a = late[at] as number;
        const b = late[at + 1] as number;
        const c = late[at + 2] as number;
        const d = late[at + 3] as number;
        const e = late[at + 4] as number;
        const behind = a + b + c + d + e;
        if (behind === 0 && a === 0 && b === 0 && c === 0 && d === 0) continue;
        for (let s = 0; s < LATE_SLOTS; s++) {
          const amount = late[at + s] as number;
          if (amount < 0 || !Number.isSafeInteger(amount)) failures.push(`${bank.name}: a ${p.id} cohort has ${amount} cents behind`);
        }
        if (behind > (grid.balance[cell] as number)) failures.push(`${bank.name}: a ${p.id} cohort has ${behind} cents behind of ${grid.balance[cell]} owed`);
      }
    }
    // What is drawn of a commitment is a share of it; only a line or a loan drawn over months has anything left to draw.
    if (grid.used) {
      const carries = (catalog.credit.use[product] as number) > 0 || (catalog.credit.drawMonths[product] as number) > 0;
      for (let cell = product * perProduct, end = cell + perProduct; cell < end; cell++) {
        const share = grid.used[cell] as number;
        if (share === 0) continue;
        if (!(share > 0 && share < 1)) failures.push(`${bank.name}: a ${p.id} cohort has ${share} of its commitment drawn`);
        else if (!carries) failures.push(`${bank.name}: a ${p.id} cohort keeps a commitment, and the product has none`);
      }
    }
    if ((loans.unfunded[product] as number) < 0) failures.push(`${bank.name}: reserve for unfunded commitments on ${p.id} is negative (${loans.unfunded[product]} cents)`);
    const rolled = (loans.allowanceBegin[product] as number) + (loans.provision[product] as number) - (loans.provisionUnfunded[product] as number) - (loans.chargedOff[product] as number) + (loans.recovered[product] as number);
    if (rolled !== (loans.allowance[product] as number)) failures.push(`${bank.name}: allowance for ${p.id} is ${loans.allowance[product]} cents, and it rolls forward to ${rolled}`);
  });
  catalog.loans.forEach((p, product) => {
    if ((loans.deferredFees[product] as number) < 0) failures.push(`${bank.name}: fees not yet earned on ${p.id} are negative (${loans.deferredFees[product]} cents)`);
  });
  tie('loan fees not yet earned', total(loans.deferredFees) + discounts, catalog.roles.deferredLoanFees, -1);
  // Loans held for sale are carried at no more than they cost, and only where the product is one made for sale; fees paid to partners are carried until they are expensed.
  const { sales } = loans;
  tie('loans held for sale', heldForSale(sales), catalog.roles.loansHeldForSale, 1);
  tie('fees paid to partners and not yet expensed', total(sales.deferredCosts) + premiums, catalog.roles.deferredLoanCosts, 1);
  return failures;
}

/** Messages for every way a bank's books disagree with its ledger; empty when they tie. */
export function checkBank(catalog: Catalog, bank: PlayerBank, projection=false): string[] {
  const failures = checkLedger(catalog.chart, bank.name, bank.ledger,projection);
  const { loans, deposits, securities } = bank;
  const { grid, sales } = loans;
  const { tie, total } = ledgerChecks(catalog, bank, failures);
  failures.push(...checkLoanLedger(catalog, bank));
  catalog.loans.forEach((p, product) => {
    const par = sales.par[product] as number;
    const cost = sales.cost[product] as number;
    const down = sales.writtenDown[product] as number;
    for (const [what, value] of [['owed on', par], ['paid for', cost], ['written off', down], ['accrued on', sales.accrued[product] as number]] as const) {
      if (value < 0 || !Number.isSafeInteger(value)) failures.push(`${bank.name}: ${value} cents is ${what} ${p.id} loans held for sale`);
    }
    const premium=sales.execution?.product===product&&sales.execution.purchased?roundHalfAway(par*catalog.config.mortgage.purchasePremium):0;
    if (down > cost || cost > par+premium) failures.push(`${bank.name}: ${p.id} loans held for sale owe ${par} cents, cost ${cost} and are written down by ${down}`);
    if (par > 0 && !catalog.loanSale[product]) failures.push(`${bank.name}: ${p.id} loans are held for sale, and the product is not one made for sale`);
    const forward = sales.forward[product] as number;
    if (forward < 0 || !Number.isSafeInteger(forward) || forward > par) failures.push(`${bank.name}: ${forward} cents of ${p.id} loans are sold forward, of ${par} held for sale`);
    const paid = sales.deferredCosts[product] as number;
    if (paid < 0 || !Number.isSafeInteger(paid)) failures.push(`${bank.name}: fees paid to partners on ${p.id} are ${paid} cents`);
  });
  // Each loan kept one by one is a part of its cohort.
  const apart = materialProblem(catalog, grid, loans.material, failures.length===0);
  if (apart) failures.push(`${bank.name}: ${apart}`);
  const missed = arrearsProblem(grid, loans.arrears);
  if (missed) failures.push(`${bank.name}: ${missed}`);
  // Property taken in foreclosure is carried in its own account; what is in foreclosure and on modified terms is a part of its cohort.
  tie('other real estate owned', propertyCarried(loans.workouts), catalog.roles.otherRealEstateOwned, 1);
  const worked = workoutProblem(catalog, grid, loans.workouts);
  if (worked) failures.push(`${bank.name}: ${worked}`);

  // Deposits by ledger account; certificates against their ladders.
  const depositAccounts = new Map<string, number>();
  ladderTotals(deposits.ladder, deposits.ladderBalance, deposits.ladderWeighted);
  catalog.deposits.forEach((p, i) => {
    const balance = deposits.balance[i] as number;
    if (balance < 0 || !Number.isSafeInteger(balance)) failures.push(`${bank.name}: ${p.id} holds ${balance} cents`);
    depositAccounts.set(p.ledger.balance, (p.id==="commercial_sweep"?(bank.borrowings.customerRepo??0):0) + (depositAccounts.get(p.ledger.balance) ?? 0) + balance);
    const ladder = catalog.ladderOf[i] as number;
    if (ladder >= 0 && balance !== (deposits.ladderBalance[ladder] as number)) {
      failures.push(`${bank.name}: ${p.id} balance ${balance} differs from its certificates ${deposits.ladderBalance[ladder]} (cents)`);
    }
    // A product's balance is its depositors', kind by kind, and only of the kinds it is for.
    const S = catalog.depositSegments.length;
    let held = 0;
    for (let s = 0; s < S; s++) {
      const part = deposits.segmentBalance[i * S + s] as number;
      if (part < 0 || !Number.isSafeInteger(part) || (part > 0 && !catalog.depositServes[i * S + s])) failures.push(`${bank.name}: ${catalog.depositSegments[s]?.id} holds ${part} cents of ${p.id}`);
      held += part;
    }
    if (held !== balance) failures.push(`${bank.name}: ${p.id} balance ${balance} differs from its depositors' ${held} (cents)`);
    // Money that came for the rate is part of what its kind of depositor holds; balances on a rate for new money are part of the product's.
    for (let s = 0; s < S; s++) {
      const forRate = deposits.rateBalance[i * S + s] as number;
      if (forRate < 0 || !Number.isSafeInteger(forRate) || forRate > (deposits.segmentBalance[i * S + s] as number)) failures.push(`${bank.name}: ${forRate} cents of ${p.id} came for the rate, of the ${deposits.segmentBalance[i * S + s]} that ${catalog.depositSegments[s]?.id} holds`);
    }
    const promoted = deposits.promoBalance[i] as number;
    if (promoted < 0 || !Number.isSafeInteger(promoted) || promoted > balance) failures.push(`${bank.name}: ${promoted} cents of ${p.id} are on a rate for new money, of ${balance}`);
  });
  for (const [account, balance] of depositAccounts) tie('deposits', balance, account, -1);
  tie('interest payable', total(deposits.accrued)+bank.finance.issues.reduce((v,i)=>v+(i.terms.entity===1?i.accrued:0),0), catalog.roles.accruedInterestPayable, -1);

  // Securities at cost, their fair-value adjustment, and interest receivable.
  const cost = securitiesCost(catalog, securities);
  const accounts = catalog.config.securities.ledger;
  tie('available-for-sale securities', cost.afs, accounts.availableForSale, 1);
  tie('held-to-maturity securities', cost.htm, accounts.heldToMaturity, 1);
  tie('unrealized gain on securities', securities.unrealized, accounts.unrealized, 1);
  tie('what is frozen of securities moved to held to maturity', securities.frozenTotal, accounts.transferred, 1);
  for (const problem of securitiesProblems(catalog, securities)) failures.push(`${bank.name}: ${problem}`);
  tie('interest receivable', total(loans.accrued) + (loans.grid.ndfi?.receivable??0) + (loans.grid.abl?.receivable??0) + (loans.grid.interbank?.receivable??0) + total(loans.sales.accrued) + securities.accrued+bank.finance.holdings.reduce((v,h)=>v+h.accrued,0), catalog.roles.accruedInterestReceivable, 1);

  // Nothing that cannot be negative is (CLAUDE.md §5.6): every holding and certificate on the
  // ladders, interest earned and owed, and what is borrowed and accrued.
  const whole = (what: string, values: ArrayLike<number>) => {
    for (let i = 0; i < values.length; i++) {
      const value = values[i] as number;
      if (value < 0 || !Number.isSafeInteger(value)) {
        failures.push(`${bank.name}: ${what} holds ${value} cents`);
        return;
      }
    }
  };
  whole('a securities holding', securities.ladder.balance);
  whole('a certificate of deposit', deposits.ladder.balance);
  whole('interest receivable on loans', loans.accrued);
  whole('interest payable on deposits', deposits.accrued);
  whole('interest receivable on securities', [securities.accrued]);
  whole('overnight borrowing', [bank.borrowed]);
  whole('accrued deposit insurance', [bank.assessmentAccrued]);
  whole('a month’s fees on deposits', [...bank.fees.serviceCharges, bank.fees.interchange, bank.fees.cardCosts, bank.fees.networkFees, bank.fees.reimbursed, bank.fees.bonuses, bank.fees.features]);

  // Deposit insurance and taxes.
  const { tax } = bank;
  tie('accrued deposit insurance, merchant funds and rewards', (bank.merchantPayable??0)+bank.assessmentAccrued+(bank.rewardPayable??0), catalog.roles.accruedExpenses, -1);
  tie('federal funds purchased', bank.borrowed, catalog.roles.fedFundsPurchased, -1);
  // Wholesale borrowing: each lender's balance in its own account, the Home Loan Bank's stock, and what is lent overnight.
  const { borrowings } = bank;
  for (const problem of borrowingProblems(catalog, borrowings)) failures.push(`${bank.name}: ${problem}`);
  tie('advances from the Home Loan Bank', advancesOwed(borrowings), catalog.roles.homeLoanBankAdvances, -1);
  tie('repurchase agreements', borrowings.repurchase, catalog.roles.repurchaseAgreements, -1);
  tie('borrowings at the discount window', borrowings.discountWindow, catalog.roles.discountWindow, -1);
  tie('stock in the Home Loan Bank', borrowings.membershipStock + borrowings.activityStock, catalog.roles.homeLoanBankStock, 1);
  tie('federal funds sold', borrowings.fedFundsSold, catalog.roles.fedFundsSold, 1);
  // Hedges: each at what it is worth, the cash posted for them, and what fair-value hedges have set against the loans they hedge.
  const hedged = hedgeTotals(bank.hedges);
  for (const problem of hedgeProblems(catalog, bank.hedges)) failures.push(`${bank.name}: ${problem}`);
  tie('hedges with a gain', hedged.gains, catalog.roles.hedgeGains, 1);
  tie('hedges with a loss', hedged.losses, catalog.roles.hedgeLosses, -1);
  tie('what fair-value hedges set against the hedged loans', hedged.adjustment, catalog.roles.hedgeAdjustment, 1);
  tie('cash posted for hedges', bank.hedges.collateral, catalog.roles.hedgeCollateral, 1);
  tie('income taxes receivable', tax.receivable, catalog.roles.taxesReceivable, 1);
  if (tax.refundDue < 0 || tax.payable !== Math.max(0, tax.federalUnpaid) + Math.max(0, tax.stateUnpaid)
    || tax.receivable !== tax.refundDue - Math.min(0, tax.federalUnpaid) - Math.min(0, tax.stateUnpaid)
    || tax.ytdCurrentTax !== tax.federalCurrent + tax.stateCurrent) failures.push('inconsistent income tax settlement balances');
  tie('income taxes payable', tax.payable, catalog.roles.taxesPayable, -1);
  // Credits carried forward stand beside losses, their supported part recognized.
  const { rows = [], support = 0 } = tax.credits ?? {}, credits = carriedCredits(rows);
  tie('deferred tax assets', tax.dtaLossCarryforward + tax.dtaTimingDifferences + credits + tax.dtaUnrealizedLosses, catalog.roles.deferredTaxAsset, 1);
  if (tax.valuationAllowance < 0 || tax.recognizedLoss < 0 || tax.recognizedTiming < 0
    || tax.recognizedLoss > tax.dtaLossCarryforward || tax.recognizedTiming > tax.dtaTimingDifferences
    || support < 0 || support > credits || rows.some((r) => r.used < r.back || r.earned - r.used - r.lost - r.expired < r.now || Object.values(r).some((n) => !Number.isSafeInteger(n) || n < 0))
    || tax.valuationAllowance + tax.recognizedLoss + tax.recognizedTiming + support !== tax.dtaLossCarryforward + tax.dtaTimingDifferences + credits)
    failures.push('inconsistent operating deferred tax recognition');
  tie('valuation allowance on deferred tax assets', tax.valuationAllowance, catalog.roles.deferredTaxValuationAllowance, -1);
  tie('deferred tax liabilities', tax.dtlUnrealizedGains, catalog.roles.deferredTaxLiability, -1);
  failures.push(...checkCapital(catalog, bank));
  return failures;
}
