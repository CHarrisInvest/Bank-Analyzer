/** H5. Accumulate closes outside the simulation. Dollars, unrounded, including the
 * closing month. No annual flows inferred from the last book or quoted coupons. */
import { leafOf } from '../src/accounting/coa';
import { entriesBetween, periodRecord } from '../src/accounting/ledger';
import { annualized, ratio } from '../src/accounting/period';
import { incomeTotals } from '../src/accounting/selectors';
import { reportingMonth } from '../src/game/reporting';
import type { IndustryAccrual } from '../src/industry/month';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS, type ResultLine } from '../src/industry/state';
import type { Engine, GameState, IndustryModel, IndustryState } from '../src/index';

/** Cents. A release recognizes the current deferred asset, which can change during the month. */
export function releaseBenefit(reserved: boolean, tax: Pick<GameState['bank']['tax'], 'valuationAllowanceInPlace' | 'deferredExpense'>) {
  return reserved && !tax.valuationAllowanceInPlace ? -tax.deferredExpense : 0;
}

export function amounts() {
  return {
    assets: 0, equity: 0, earning: 0, loans: 0, securities: 0, cash: 0, other: 0,
    deposits: 0, nib: 0, time: 0, borrowing: 0,
    loanIncome: 0, securityIncome: 0, cashIncome: 0, otherIncome: 0,
    depositCost: 0, timeCost: 0, borrowingCost: 0, hedge: 0, maturing: 0,
    interest: 0, expense: 0, fees: 0, gains: 0, provision: 0, tax: 0, net: 0, dividends: 0,
    // Memo items within the above, except bargain gains added directly to AI NI.
    special: 0, bargain: 0, property: 0, discontinued: 0, penalties: 0, incidents: 0,
    release: 0, restoration: 0, nco: 0, reserveChange: 0,
  };
}
type Amounts = ReturnType<typeof amounts>;
const keys = Object.keys(amounts()) as (keyof Amounts)[];
function add(to: Amounts, from: Amounts) {
  for (const k of keys) to[k] += from[k];
  return to;
}

function reconcile(a: Amounts, tolerance: number) {
  const earning = a.loans + a.securities + a.cash + a.other;
  const interest = a.loanIncome + a.securityIncome + a.cashIncome + a.otherIncome
    - a.depositCost - a.borrowingCost + a.hedge;
  const net = interest + a.fees + a.gains - a.provision - a.expense - a.tax + a.bargain;
  for (const [actual, expected] of [[earning, a.earning], [interest, a.interest], [net, a.net]] as const) {
    if (!(Math.abs(actual - expected) <= tolerance)) throw Error(`Earnings attribution: ${actual} vs ${expected}`);
  }
}

/** The insurance step consumes a month before any new levy, the tax step may switch basis. */
export function opening(game: GameState) {
  return { commitments: game.bank.loans.unfunded.slice(), reserved: game.bank.tax.valuationAllowanceInPlace,
    special: game.insurance.specialMonths > 0 ? game.insurance.specialMonthly : 0 };
}

/** Call once after each advance, before the next close overwrites monthly detail. */
export function playerClose(engine: Engine, game: GameState, { reserved, special, commitments }: ReturnType<typeof opening>) {
  const s = game.summaries.at(-1);
  if (!s) throw Error('No operating close');
  const { catalog } = engine;
  const { roles, chart } = catalog;
  const { ledger, tax, securities, deposits } = game.bank;
  const report = reportingMonth(catalog, ledger, s);
  const { closing, activity } = periodRecord(ledger, s.month);
  const line = (code: string) => activity[leafOf(chart, code)] as number;
  const income = incomeTotals(chart, activity);
  const a = amounts();
  a.assets = s.totalAssets;
  a.equity = s.equity;
  a.earning = report.earningAssets;
  a.loans = s.loans + (closing[leafOf(chart, roles.loansHeldForSale)] as number);
  a.securities = s.securities;
  a.cash = Math.max(0, s.cash);
  for (const code of [roles.fedFundsSold, roles.homeLoanBankStock, roles.reserveBankStock, roles.hedgeCollateral])
    a.other += closing[leafOf(chart, code)] as number;
  // Pool amortization and prepayment do not include final payments or bullets.
  a.maturing = securities.month.scheduled + securities.month.prepaid;
  const cash = leafOf(chart, roles.cash);
  for (const entry of entriesBetween(ledger, s.month, s.month)) {
    if (entry.source !== 'securities.matured') continue;
    for (const posting of entry.lines) if (posting.account === cash) a.maturing += posting.amount;
  }
  a.deposits = s.deposits;
  a.borrowing = s.borrowed;
  catalog.deposits.forEach((p, i) => {
    if (p.type === 'nib') a.nib += deposits.balance[i] as number;
    if (p.type === 'time') {
      a.time += deposits.balance[i] as number;
      a.timeCost += (deposits.interest[i] as number) - (deposits.penalties[i] as number);
    }
  });
  const detail: Record<string, number> = {};
  for (const account of chart.leaves) {
    if (account.class === 'noninterestIncome' || account.class === 'noninterestExpense' || account.class === 'incomeTax')
      detail[account.code] = -line(account.code) / 100;
  }
  const codes = new Set(catalog.deposits.map(p => p.ledger.interestExpense));
  for (const code of codes) if (code) a.depositCost += line(code);
  for (const code of [roles.fedFundsInterestExpense, roles.repurchaseInterestExpense, roles.homeLoanBankInterestExpense, roles.discountWindowInterestExpense])
    a.borrowingCost += line(code);
  for (const code of new Set([...catalog.loans.map(p => p.ledger.interestIncome), roles.municipalLoanInterest])) a.loanIncome -= line(code);
  for (const code of new Set(catalog.securities.map(c => c.interestIncome))) a.securityIncome -= line(code);
  a.cashIncome = -line(roles.cashInterestIncome);
  a.otherIncome = -line(roles.fedFundsSoldInterest) - line(roles.homeLoanBankDividends)
    - line(roles.reserveBankDividends) - line(roles.hedgeCollateralInterest);
  a.hedge = -line(roles.hedgeAssetInterest) - line(roles.hedgeFundingInterest);
  a.interest = s.netInterestIncome;
  a.fees = income.noninterestIncome;
  a.gains = income.securitiesGains;
  a.provision = s.provision;
  // Check each product independently, including releases when the last balance leaves.
  const book = game.bank.loans;
  const quality = engine.creditQuality(game);
  const products = catalog.loans.flatMap(({ id }, i) => {
    const change = (book.allowance[i] as number) - (book.allowanceBegin[i] as number);
    const liability = (book.unfunded[i] as number) - (commitments[i] as number);
    const net = (book.chargedOff[i] as number) - (book.recovered[i] as number);
    const provision = book.provision[i] as number;
    if (liability !== book.provisionUnfunded[i] || net + change + liability !== provision)
      throw Error(`Credit roll-forward: ${id} month ${s.month + 1}`);
    a.nco += net;
    a.reserveChange += change + liability;
    const row = quality.products.find(p => p.id === id);
    return row || provision || change || liability ? [{ ...row, id, provision: provision / 100,
      change: change / 100, liability: liability / 100, originated: (book.flows.originated[i] as number) / 100,
      scheduled: (book.flows.scheduled[i] as number) / 100, prepaid: (book.flows.prepaid[i] as number) / 100 }] : [];
  });
  if (a.nco !== s.netChargeOffs || a.nco + a.reserveChange !== a.provision) throw Error('Credit totals');
  a.expense = s.noninterestExpense;
  a.tax = income.incomeTax;
  a.net = s.netIncome;
  a.property = -line(roles.premisesGains);
  a.discontinued = -line(roles.hedgesUndesignated);
  a.penalties = line(roles.civilMoneyPenalties);
  a.incidents = game.incidents.tail;
  a.special = special;
  a.release = releaseBenefit(reserved, tax);
  if (!reserved && tax.valuationAllowanceInPlace) a.restoration = tax.deferredExpense;
  reconcile(a, 0); // exact cents
  for (const k of keys) a[k] /= 100;
  return { credit: { ...quality, products }, amounts: a, detail, adjustment: report.adjustment === null ? null : report.adjustment / 100,
    month: s.month + 1, leverage: s.leverageRatio, cet1: s.cet1Ratio, total: s.totalRatio,
    held: game.enforcement.held, policy: game.rates.fedFunds, recession: game.macro?.inRecession ?? false };
}

export interface IndustryClose {
  amounts: Amounts;
  groups: Amounts[];
  peak: { book: string; multiple: number; base: number };
  stored: Amounts;
}

/** Use the same population as industryResults, including a failed bank through
 * its last result. The buyer may book a bargain gain after operating close. */
export function industryTrace() {
  const lines: IndustryAccrual[] = [];
  return {
    observe: (line: IndustryAccrual) => { lines.push(line); },
    close(model: IndustryModel, state: IndustryState): IndustryClose {
      const total = amounts();
      const groups = model.peerGroups.map(amounts);
      const stored = amounts();
      const slot = (state.resultsAt + RESULT_MONTHS - 1) % RESULT_MONTHS;
      for (const line of lines) {
        const at = (slot * model.count + line.bank) * RESULT_LINES.length;
        const get = (id: ResultLine) => state.results[at + RESULT_AT[id]] as number;
        // The rolling history is Float32, unlike the books. Check each stored
        // line at its actual precision. Never call rounding a resolution gain.
        const earned = line.loanIncome + line.securityIncome + line.cashIncome + line.otherIncome;
        const paid = line.depositCost + line.borrowingCost;
        const check = (id: ResultLine, amount: number) => {
          if (get(id) !== Math.fround(amount)) throw Error(`Industry accrual mismatch: ${id}`);
        };
        check('interestIncome', earned);
        check('interestExpense', paid);
        check('earningAssets', line.earning);
        check('assets', line.assets);
        check('noninterestExpense', line.expense);
        check('noninterestIncome', line.fees);
        check('incomeTax', line.tax);
        check('provision', line.provision);
        check('dividends', line.dividends);
        const bargain = get('netIncome') - Math.fround(line.net);
        if (!(bargain >= 0)) throw Error('Unexpected NI adjustment');
        const a = { ...amounts(), ...line, interest: earned - paid, bargain, net: line.net + bargain };
        check('chargeOffs', line.nco);
        if (!(Math.abs(line.provision - line.reserveChange - line.nco) < 0.01)) throw Error('Industry reserve movement');
        reconcile(a, 0.01);
        stored.net += get('netIncome');
        stored.dividends += get('dividends');
        stored.interest += get('interestIncome') - get('interestExpense');
        stored.earning += get('earningAssets');
        stored.assets += get('assets');
        add(total, a);
        const group = groups[model.peerGroup[line.bank] as number];
        if (group) add(group, a);
      }
      if (!lines.length) throw Error('No industry close');
      const peak = lines[0]?.peak;
      if (!peak) throw Error('Missing industry credit outlook');
      lines.length = 0;
      return { amounts: total, groups, stored, peak: { book: (model.books[peak.book] as typeof model.books[number]).id,
        multiple: peak.multiple, base: state.referenceLoss[peak.book] as number } };
    },
  };
}

const balances = ['assets', 'equity', 'earning', 'loans', 'securities', 'cash', 'other', 'deposits', 'nib', 'time', 'borrowing'] as const;
type Close = { amounts: Amounts; adjustment?: number | null; detail?: Record<string, number> };

export function earnings(rows: readonly Close[]) {
  if (!rows.length) throw Error('Empty earnings period');
  const months = rows.length;
  const a = rows.reduce((sum, row) => add(sum, row.amounts), amounts());
  for (const k of balances) a[k] /= months;
  const detail: Record<string, number> = {};
  let adjustment: number | null = 0;
  for (const row of rows) {
    for (const [code, value] of Object.entries(row.detail ?? {})) detail[code] = (detail[code] ?? 0) + value;
    if (row.adjustment === null || row.adjustment === undefined) adjustment = null;
    else if (adjustment !== null) adjustment += row.adjustment;
  }
  const rate = (flow: number, balance: number) => ratio(annualized(flow, months), balance);
  const income = a.loanIncome + a.securityIncome + a.cashIncome + a.otherIncome;
  const cost = a.depositCost + a.borrowingCost;
  const pretax = a.net + a.tax;
  const recurringPretax = pretax - a.gains - a.bargain - a.property - a.discontinued + a.incidents + a.penalties + a.special;
  const withoutSwitch = a.net - a.release + a.restoration;
  return { months, ...a, detail, pretax, recurringPretax, withoutSwitch, retained: a.net - a.dividends,
    roa: rate(a.net, a.assets), roe: rate(a.net, a.equity), operatingReturn: rate(recurringPretax, a.assets),
    margin: rate(a.interest, a.earning), efficiency: ratio(a.expense, a.interest + a.fees),
    adjustment, teMargin: adjustment === null ? null : rate(a.interest + adjustment, a.earning),
    teEfficiency: adjustment === null ? null : ratio(a.expense, a.interest + adjustment + a.fees),
    costRatio: rate(a.expense, a.assets), assetYield: rate(income, a.earning),
    loanYield: rate(a.loanIncome, a.loans), securityYield: rate(a.securityIncome, a.securities),
    depositRate: rate(a.depositCost, a.deposits), paidRate: rate(a.depositCost, a.deposits - a.nib),
    timeRate: rate(a.timeCost, a.time), fundingRate: rate(cost, a.deposits + a.borrowing),
    fundingDrag: rate(cost, a.earning), hedgeContribution: rate(a.hedge, a.earning) };
}

type Period = ReturnType<typeof earnings>;
/** Exact sequential substitution. Scale both sides with earning assets, then
 * change individual weights at old realized rates, then update rates. */
export function bridge(old: Period, next: Period) {
  if (old.months !== next.months || old.earning <= 0 || next.earning <= 0) throw Error('Need equal spans and positive earning balances');
  const scale = next.earning / old.earning;
  const parts = (p: Period) => [
    ['loans', p.loans, p.loanIncome], ['securities', p.securities, p.securityIncome],
    ['cash', p.cash, p.cashIncome], ['other', p.other, p.otherIncome],
    ['term', p.time, -p.timeCost], ['liquid', p.deposits - p.time - p.nib, p.timeCost - p.depositCost],
    ['borrowed', p.borrowing, -p.borrowingCost],
  ] as const;
  const prior = parts(old);
  const lines = parts(next).map(([name, balance, flow], i) => {
    const [, before, paid] = prior[i] as typeof prior[number];
    const volume = paid * (scale - 1);
    const mix = before > 0 ? (balance - before * scale) * paid / before : 0;
    const change = flow - paid - volume - mix;
    const rate = balance > 0 && before > 0 ? change : 0;
    return { name, volume, mix, rate, unbased: change - rate };
  });
  const sum = (k: 'volume' | 'mix' | 'rate' | 'unbased') => lines.reduce((total, row) => total + row[k], 0);
  const volume = sum('volume');
  const mix = sum('mix');
  const rate = sum('rate');
  const unbased = sum('unbased');
  const hedge = next.hedge - old.hedge;
  const interest = volume + mix + rate + unbased + hedge;
  const fees = next.fees - old.fees;
  const gains = next.gains - old.gains;
  const expense = old.expense - next.expense;
  const provision = old.provision - next.provision;
  const tax = old.tax - next.tax;
  const bargain = next.bargain - old.bargain;
  const net = interest + fees + gains + expense + provision + tax + bargain;
  // Scaling a book at constant mix and rates leaves NIM unchanged. The
  // hedge has no principal in earning assets, so compare its own contribution.
  const contribution = (change: number) => annualized(change, next.months) / next.earning;
  const margin = { mix: contribution(mix), rate: contribution(rate), unbased: contribution(unbased),
    hedge: contribution(next.hedge - old.hedge * scale) };
  return { lines, volume, mix, rate, unbased, hedge, interest, fees, gains, expense, provision, tax, bargain, net, margin };
}
