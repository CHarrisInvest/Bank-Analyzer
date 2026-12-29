import { retirement } from './programs';
import {debtDefault} from './terms';
import { feeDue } from './ratings';
/** 06 §1, 10 §4. Separate ordinary earnings, buffer, board and cash tests.
 * All dates here are the open month. Never count estimates as closed earnings. */
import { groupConfig as g } from '@denovo/config';
import { closePeriod, credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cashBalance, ledgerBalance } from '../bank/bank';
import { measureCapital, targetsMissed } from '../bank/capital';
import type { Catalog } from '../bank/catalog';
import { netAssets } from '../bank/measures';
import { cents } from '../core/money';
import { createCalendar, MONTHS_PER_QUARTER as Q, MONTHS_PER_YEAR as Y } from '../core/time';
import { monthIndex } from '../core/ids';
import { heldToMaturityGain } from '../bank/securities-book';
import { fundingMix } from '../bank/liquidity';
import { collateralPosition } from '../bank/pledging';
import { companyAllowance } from '../businesses/company-allowance';
import { requiredOf } from '../businesses/insurer-capital';
import { restrictionsOf, underCapitalDirective } from '../game/enforcement';
import type { GameState } from '../game/state';
import { externalPayable, closeParent, parentCatalog, workingCopy } from './books';
import { capitalPlan, consolidatedCapital, debtGuidance, requirements } from './capital';
import { parentCosts } from './operations';
import { earningsRoom } from './settlement';

export type Issuer = 1 | 2;
export interface Delivery { entity: Issuer; internal: boolean; amount: number }

export function incomeWindow(state: GameState, month: number, bank: boolean) {
  const through = month - month % Q;
  const quarters = state.governance.quarters.filter(q => q.month >= through - Y && q.month < through);
  const income = bank ? state.bank.ledger.periods.slice(-(Y + month % Q)).reduce((sum, p) =>
    sum + (p && p.period >= 0 && p.period < through ? p.netIncome : 0), 0)
    : quarters.reduce((v,q) => v + q.income, 0);
  let previous = 0, used = 0;
  for (const d of state.distributions.orders) {
    if (d.declared === null || (bank ? d.entity !== 1 : d.internal)) continue;
    if (d.declared >= through) used += d.amount;
    else if (d.declared >= through - Y) previous += d.amount;
  }
  for(const o of state.common.orders){
    if(!o.result||!retirement(o.terms.action)||(bank&&o.terms.issuer!==1))continue;
    if(o.terms.settle>=through)used-=o.result.net;
    else if(o.terms.settle>=through-Y)previous-=o.result.net;
  }
  for(const p of state.bank.finance.postings){
    if((bank&&p.entity!==1)||!['preferred.payment','preferred.retire','preferred.premium'].includes(p.source))continue;
    if(p.month>=through)used+=p.amount;
    else if(p.month>=through-Y)previous+=p.amount;
  }
  const bonus = state.governance.evaluations.reduce((v,e) => v + (e.settled !== null && e.settled >= through ? e.paid : 0), 0);
  // 12 CFR 217.11, 324.11 and 3.11. No common distribution tax effect.
  // Prior bonuses already reduced NI. Charge current bonuses against this quarter only.
  return { through: through - 1, income, previous, used, bonus, eligible: Math.max(0, income - previous, income / (Y / Q)) };
}
/** Multiply a nonnegative integer by the quoted decimal rate, keeping exact
 * half cents (e.g. 50 × 0.29). Convert back to ledger numbers only at the end. */
export function portion(units: number, fraction: number, round = true, divisor = 1) {
  const [digits = '', exponent = '0'] = String(fraction).split('e-');
  const places = (digits.split('.')[1]?.length ?? 0) + Number(exponent);
  const denominator = BigInt(divisor) * BigInt('1' + '0'.repeat(places));
  const numerator = BigInt(units) * BigInt(digits.replace('.', ''));
  return cents(Number((numerator + (round ? denominator / 2n : 0n)) / denominator));
}
export function remaining(window: ReturnType<typeof incomeWindow>, share: number) {
  return share === 1 ? null : Math.max(0, portion(window.eligible * 4, share, false, 4) - window.used - window.bonus);
}

/** The same entries on a private capital trial and on the open legal books. */
export function deliver(catalog: Catalog, state: GameState, month: number, d: Delivery, pay: boolean, preferred=false) {
  const parent = state.organization.parent;
  const amount = cents(d.amount);
  const book = (chart: Catalog, ledger: Ledger, source: string, ...lines: PostingLine[]) =>
    post(chart.chart, ledger, { period: month, phase: 'corporate', source, lines });
  const cash = catalog.roles.cash;
  const retained = catalog.config.coa.closing.retainedEarnings;
  const c = d.entity === 1 ? catalog : parentCatalog(catalog);
  const ledger = d.entity === 1 ? state.bank.ledger : parent?.ledger;
  if (!ledger || amount <= 0 || (d.internal && !parent)) throw Error('Invalid dividend delivery');
  if (pay) {
    book(c, ledger, d.entity === 1 ? 'bank.dividendPaid' : 'parent.distribution',
      debit(g.dividendPayable, amount), credit(cash, amount));
    if (d.internal && parent) book(parentCatalog(catalog), parent.ledger, 'parent.dividendCollected',
      debit(cash, amount), credit(g.dividendDue.code, amount));
  } else {
    book(c, ledger, preferred ? 'preferred.dividend' : d.entity === 1 ? 'bank.dividendDeclared' : 'parent.dividendDeclared',
      debit(retained, amount), credit(g.dividendPayable, amount));
    if (d.internal && parent) book(parentCatalog(catalog), parent.ledger, 'parent.dividendDue',
      debit(g.dividendDue.code, amount), credit(g.investment.code, amount));
  }
}

export function trial(c: Catalog, s: GameState, month: number, d: Delivery, payment: boolean, immediate: boolean, instrument:boolean, funded=false) {
  const parent = s.organization.parent;
  const owner = parent ? { ...parent, settledThrough: month, ledger: workingCopy(parent.ledger) } : null;
  const bank = { ...s.bank, ledger: workingCopy(s.bank.ledger) };
  const copy = { ...s, bank, organization: { ...s.organization, parent: owner } };
  if (d.amount && !payment) deliver(c, copy, month, d, false,instrument);
  if (payment || immediate) deliver(c, copy, month, d, true);
  closePeriod(c.chart, bank.ledger);
  const category = owner?.review ? requirements(c,owner.review.window).category : null;
  const mandatory = category === 'I' || category === 'II' ||
    (s.thresholds.covered & (1 << c.thresholds.findIndex(t => t.id === 'categoryTwo'))) !== 0;
  const cap = measureCapital(c, bank, month, { monthsIntoQuarter: month % Q + 1, monthsOpen: month,
    heldToMaturityGain:heldToMaturityGain(c,bank.securities,s.rates),taxRate:bank.tax.rate,directive:underCapitalDirective(c,s),
    ...(mandatory ? { mandatoryOci: true, rates: s.rates } : {}) });
  const last = owner?.review;
  if (!owner || !last || !bank.capitalBasis) return { cap, group: null };
  const books = closeParent(parentCatalog(c), bank.ledger, owner, c,externalPayable(s,month) - (payment && !d.internal && d.entity === 1 ? d.amount : 0), funded ? s.entityBooks : undefined);
  const size = requirements(c, last.window);
  const quarter = month % Q ? last.quarter : [];
  const average = (quarter.reduce((v,n) => v+n,0) + books.consolidated.assets) / (quarter.length + 1);
  // A trial that leaves the subsidiaries' books closed still owes their states' minimums, and has the allowance on their loans, as of the last close.
  const insurance = funded ? 0 : requiredOf(c, s.entityBooks, month - 1);
  const allowance = funded ? 0 : companyAllowance(c, s.entityBooks, month - 1, 'group');
  const capital = consolidatedCapital(c, { ...books, ...(insurance ? { insurance } : {}), ...(allowance ? { allowance } : {}) }, cap, bank.capitalBasis, { lossCarryforward: 0, timing: 0 },
    average, s.settings.capitalTargets);
  return { cap, group: { capital, plan: capitalPlan(c, size, capital, last.plan.stress),
    debt: debtGuidance(books, size.small, month, last.debt.since), size } };
}

export function capacity(c: Catalog, s: GameState, month: number, d: Delivery, payment = false, immediate = false, beforeBills = false, instrument=false) {
  const { amount, entity } = d;
  const parent = s.organization.parent;
  const prior = s.bank.capital;
  const review = parent?.review;
  const bank = entity === 1;
  const ledger = bank ? s.bank.ledger : parent?.ledger;
  if (!ledger) throw Error('Missing distribution issuer');
  const balance = (code: string) => ledgerBalance(bank ? c : parentCatalog(c), ledger, code);
  const retained = 0 - balance(c.config.coa.closing.retainedEarnings);
  const payable = 0 - balance(g.dividendPayable);
  const outstanding = payable - (payment ? amount : 0);
  const bills = feeDue(s,entity,month) + (bank ? 0 : -balance(c.roles.accruedExpenses) +
    (beforeBills ? parentCosts(c, month, false,0,s.access.at(-1)).reduce((v,t) => v + t.amount, 0) : 0));
  const cash = bank ? cashBalance(c,s.bank) : balance(c.roles.cash) + balance(g.affiliatePayable.code);
  const mix = bank ? fundingMix(c,s.bank,s.rates,collateralPosition(c,s.bank,s.rates)) : null;
  const liquidityRoom = mix?.mixJudged ? Math.floor(mix.liquidAssets - mix.totalAssets * s.settings.liquidityLimits.liquidity) : null;
  const available = Math.max(0, Math.min(cash - bills,liquidityRoom ?? cash) - outstanding);
  const action = restrictionsOf(c, s, month).action;
  const calendar = createCalendar(c.config.game.startDate);
  const statutory = bank ? earningsRoom(ledger, { calendar, month: monthIndex(month) }) -
    s.bank.finance.postings.reduce((v,p)=>v+(p.entity===1&&p.month===month&&p.source==='preferred.dividend'?p.amount:0),0) -
    s.distributions.orders.reduce((v,o) => v + (o.entity === 1 && o.declared === month ? o.amount : 0),0) : null;
  const committed = s.distributions.orders.reduce((v,o) => v + (o.entity === entity && o.declared === month ? o.amount : 0),0);
  const equity = netAssets(bank ? c : parentCatalog(c),ledger.balances);
  const board = Math.max(0,Math.floor((equity + committed) * c.config.governance.costLimit) - committed);
  const reasons: string[] = [];
  if(!payment && (debtDefault(s.bank.finance,entity)||(!instrument&&s.bank.finance.issues.some(i=>
    i.terms.entity===entity&&i.retired===null&&i.skipped!==null))))reasons.push('Prior-ranking claim');
  if(!payment&&!instrument&&s.bank.finance.postings.some(p=>p.month===month&&p.entity===entity&&
    (p.source==='note.borrowed'||p.source==='preferred.issue')))reasons.push('Financing proceeds reserved');
  if(!payment&&s.common.orders.some(o=>o.result&&o.terms.action!=='split'&&o.terms.issuer===entity&&o.closed===month))reasons.push('Common transaction this month');
  if (s.status !== 'active' || prior?.period !== month - 1) reasons.push('No active measured bank');
  if (action === 'formal' || action === 'consent' || s.enforcement.restoration >= 0) reasons.push('Bank enforcement or restoration');
  if (amount > available) reasons.push('Insufficient independent cash');
  if (!payment && amount > retained) reasons.push('Accumulated deficit or insufficient retained earnings');
  if (!payment && amount > board) reasons.push('Board exposure limit');
  if (!payment && outstanding > 0) reasons.push('Outstanding dividend');
  if (review?.request) reasons.push('Source of strength');
  if (parent && !review && !payment) reasons.push('Await first group close');
  if (review?.bankLiquidityShort) reasons.push('Bank liquidity');
  if (!bank && (bills > cash - amount || review?.since !== null || review?.order || review?.liquidityShort))
    reasons.push('Parent remediation or unpaid bills');
  const after = prior && amount > 0 && amount <= available && (instrument || payment || amount <= retained)
    ? trial(c,s,month,d,payment,immediate,instrument) : null;
  for (const cap of [prior, after?.cap]) {
    if (!cap) continue;
    if (cap.deNovoLeverageShortfall || !['wellCapitalized','adequatelyCapitalized'].includes(cap.category))
      reasons.push('PCA or de novo leverage');
    if (targetsMissed(cap,s.settings.capitalTargets).length) reasons.push('Bank targets');
  }
  for (const group of [review,after?.group]) {
    if (!group || (bank && !instrument)) continue;
    if (group.debt.excessive || group.debt.late) reasons.push('Small BHC debt guidance');
    if (group.plan.deficient || (!group.size.small && group.capital.missed.length)) reasons.push('Consolidated capital');
  }
  const window = incomeWindow(s,month,bank);
  const share = bank ? Math.min(prior?.maxPayoutShare ?? 0, after?.cap.maxPayoutShare ?? 1)
    : Math.min(review?.plan.payout ?? 1, after?.group?.plan.payout ?? 1);
  const allowance = remaining(window,share);
  if (!payment && allowance !== null && amount > allowance) reasons.push('Conservation allowance');
  // An outside claim on the subsidiary also leaves the consolidated group.
  // Preserve the separate allowance on each return. An upstream dividend
  // by contrast is eliminated and remains subject to the IDI test alone.
  if (instrument && bank && review) {
    const combined = Math.min(review.plan.payout ?? 1, after?.group?.plan.payout ?? 1);
    const groupAllowance = remaining(incomeWindow(s, month, false), combined);
    if (groupAllowance !== null && amount > groupAllowance) reasons.push('Group conservation allowance');
  }
  const nonObjection = (bank && month < c.config.capital.deNovo.months) ||
    share < 1 || (!bank && !!(review?.plan.nonObjection || after?.group?.plan.nonObjection));
  return { entity, month, amount, statutory: statutory === null ? null : Math.max(0,statutory),
    excess: statutory !== null && amount > statutory, retained, cash, bills, liquidityRoom, payable, available, board, window,
    share, allowance, action, nonObjection, reasons: [...new Set(reasons)], after };
}
