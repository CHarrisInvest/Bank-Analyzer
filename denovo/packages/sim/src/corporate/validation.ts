import { companyAllowance } from '../businesses/company-allowance';
import { companyDebts, interests } from '../businesses/books';
import { commonFlow } from './common';
import { factor,ownersAt,sharesAt } from './register';
import { usage } from '../bank/limitations';
import { parentMaturities } from './monitor';
import {flowsAt,netDebit} from './terms';
import { groupConfig } from '@denovo/config';
import { leafOf } from '../accounting/coa';
import { checkLedger } from '../accounting/invariants';
import { openPeriod, periodRecord } from '../accounting/ledger';
import { incomeTotals } from '../accounting/selectors';
import { liability } from '../bank/tax';
import { classTotal, pretaxIncome } from '../bank/measures';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { monthIndex } from '../core/ids';
import { fromDollars, roundHalfAway } from '../core/money';
import { createCalendar } from '../core/time';
import { KIND_AT } from '../game/applications';
import { priceLevel } from '../game/compliance';
import type { GameState } from '../game/state';
import { capitalFrom, CAPITAL_TARGETS, cblrStatus } from '../bank/capital';
import { predecessorWindow } from './capital';
import { reviewClose, canRespond } from './supervision';
import { shortWholesale } from '../bank/liquidity';
import { parentCosts } from './operations';
import { checkCash, settlements, type Close } from './history';
import { externalPayable, groupStatements, parentCatalog } from './books';
import { canFile, fhcEligibility, insuredStanding } from './organization';

/** A valid checksum is insufficient: applications, dates, shares and the books must tell one story. */
export function organizationProblem(catalog: Catalog, state: GameState, projection = false, latestOnly = false): string | null {
  const org = state.organization;
  const { ledger } = state.bank;
  const next = openPeriod(ledger);
  const rules = catalog.config.applications;
  const invalid = 'Inconsistent ownership or holding company record';
  if (!org || !Array.isArray(org.cases) || !Array.isArray(org.entities) || ledger.firstPeriod !== undefined) return invalid;

  const bank = org.entities[0];
  const issuer = org.entities.at(-1);
  const expected=ownersAt(state,next-1);
  if (!expected || !bank || !issuer || bank.id !== 1 || bank.kind !== 'bank' || bank.since !== 0 || org.issuer !== issuer.id ||
      bank.shares*(fromDollars(catalog.config.newGame.share.par)/factor(state,Math.min(next-1,(org.entities[1]?.since??Infinity)-1)))!==-ledgerBalance(catalog,ledger,catalog.roles.commonStock) ||
      issuer.shares!==sharesAt(state,next-1)|| issuer.owners.length !== expected.length ||
      expected.some((o,i) => issuer.owners[i]?.holder !== o.holder || issuer.owners[i]?.shares !== o.shares)) return invalid;

  const equal = (a: unknown,b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const current = org.parent?.review;
  const responses = state.settings.filings.filter(f => f.kind === 'support');
  if (responses.length > 1 || responses.some(f => !current?.request || !canRespond(current.request) ||
    !Number.isSafeInteger(f.amount) || f.amount < 0 || f.amount > Math.min(current.request.need,current.capacity))) return invalid;
  let queued = false;
  for (const { kind } of state.settings.filings) {
    if (kind !== 'bhc' && kind !== 'fhc') continue;
    if (queued || !canFile(catalog, state, kind, next)) return invalid;
    queued = true;
  }
  const pending = state.applications.pending.filter(a => a.kind === KIND_AT.bhc || a.kind === KIND_AT.fhc);
  if (pending.length !== org.cases.filter(f => f.status === 'pending').length) return invalid;
  let formed: number | null = null;
  let elected: number | null = null;
  let earliest = 0;
  let lastId = 0;
  for (const f of org.cases) {
    const bhc = f.kind === 'bhc';
    const rule = rules.organization;
    const days = bhc ? 1 : 1 + rule.noticeDays - createCalendar(catalog.config.game.startDate).daysInMonth(monthIndex(f.filed));
    const delay = f.decides - f.filed;
    const lead = rules.kinds.bhc.months;
    if (!Number.isSafeInteger(f.id) || f.id <= lastId || f.id >= state.applications.nextId ||
        f.kind !== (formed === null ? 'bhc' : 'fhc') || elected !== null ||
        !Number.isSafeInteger(f.filed) || f.filed < earliest || f.filed >= next ||
        (bhc ? delay !== lead && delay !== lead + rules.odds.informal.months : delay !== 1) ||
        f.effective !== f.decides + (bhc ? 1 : 0) || f.day !== days ||
        f.filingCents !== (bhc ? fromDollars(rules.kinds.bhc.cost * priceLevel(catalog, f.filed)) : 0) ||
        f.closingCents !== (bhc && f.status === 'effective' ? fromDollars(rule.formationCost * priceLevel(catalog, f.effective)) : 0)) return invalid;
    lastId = f.id;
    const grant = f.status !== 'denied';
    const record = state.applications.decided.find(a => a.id === f.id);
    if (record && (record.kind !== KIND_AT[f.kind] || record.granted !== Number(grant) || record.decided !== f.decides ||
        record.filed !== f.filed || record.odds !== f.odds)) return invalid;
    if (f.decides >= next) {
      const a = pending[0];
      if (f.status !== 'pending' || f.odds !== null || !a || a.id !== f.id || a.kind !== KIND_AT[f.kind] || a.plan || a.target ||
          a.filed !== f.filed || a.decides !== f.decides || a.cost !== (bhc ? rules.kinds.bhc.cost : 0) || record) return invalid;
      earliest = next;
      continue;
    }
    if (f.odds === null || !Number.isFinite(f.odds) || f.odds < 0 || f.odds > 1 || (grant && !f.odds) ||
        (!bhc && f.odds !== Number(grant))) return invalid;
    earliest = f.decides + rules.reapplyMonths;
    if (!grant) continue;
    if (f.effective >= next) {
      if (f.status !== 'approved') return invalid;
      earliest = next;
    } else if (f.status === 'effective') {
      if (bhc) formed = f.effective;
      else elected = f.effective;
      earliest = f.effective + 1;
    } else if (f.status !== 'lapsed') return invalid;
  }
  if (state.applications.decided.some(a => (a.kind === KIND_AT.bhc || a.kind === KIND_AT.fhc) && !org.cases.some(f => f.id === a.id))) return invalid;
  if (org.fhcSince !== elected || (formed === null) !== (org.parent === null) || org.entities.length !== (formed === null ? 1 : 2)) return invalid;
  const eligibility = elected === null ? null : fhcEligibility(insuredStanding(catalog, state, next - 1),org.parent);
  if ((org.restrictedSince !== null) !== (eligibility?.eligible === false) ||
      (org.cureDue !== null) !== !!eligibility?.needsCure) return invalid;
  for (const date of [org.restrictedSince, org.cureDue === null ? null : org.cureDue - rules.organization.cureMonths]) {
    if (date !== null && (!Number.isSafeInteger(date) || elected === null || date < elected || date >= next)) return invalid;
  }
  if (!Array.isArray(state.closes) || state.closes.length !== (projection ? 0 : next)) return invalid;
  if (!projection) for (let m = latestOnly ? Math.max(0, next - 1) : 0; m < next; m++) {
    const close = state.closes[m];
    const named=Number(periodRecord(ledger,m).closing[leafOf(catalog.chart,'1330')])>0;
    if (!close || close.period !== m || close.bank.id !== bank.id || close.bank.capital.period !== m ||
        close.bank.credit.length !== catalog.loans.length || close.bank.holdings.length !== catalog.securities.length+Number(named) ||
        close.bank.credit.some((p,i) => p.id !== catalog.loans[i]?.id) ||
        close.bank.holdings.some((p,i) => i===catalog.securities.length?
          p.id!=='sub_debt_banks'||p.htm!==0||p.afs<=0||!Number.isSafeInteger(p.afs):p.id !== catalog.securities[i]?.id) ||
        close.bank.capital.totalAssets !== classTotal(catalog, periodRecord(ledger, m).closing, 'asset') ||
        close.bank.capital.cblr !== cblrStatus(catalog, periodRecord(ledger, m).closing, close.bank.capital, state.closes[m - 1]?.bank.capital.cblr) ||
        (m === next - 1 && close.bank.capital.cblr !== state.bank.capital?.cblr) ||
        !!close.parent !== (formed !== null && m >= formed) || !validSchedule(catalog, ledger, m, close.bank)) return invalid;
    if (!latestOnly && (!returnContinuity(catalog, state, m, 'bank') ||
        (close.parent && !returnContinuity(catalog, state, m, 'parent')))) return invalid;
    if (close.parent && (!org.parent || close.parent.id !== issuer.id ||
        close.parent.tax.credits || close.parent.flows.agencyPaid !== close.bank.flows.paid || close.parent.flows.agencyRefunded !== close.bank.flows.refunded ||
        !validSchedule(parentCatalog(catalog), org.parent.ledger, m, close.parent))) return invalid;
  }
  if (formed === null) return null;
  const parent = org.parent;
  if (!parent || issuer.id !== 2 || issuer.kind !== 'holdingCompany' || issuer.since !== formed ||
      bank.owners.length !== 1 || bank.owners[0]?.holder !== issuer.id || bank.owners[0]?.shares !== bank.shares ||
      parent.shares !== issuer.shares || parent.dividendMonth !== null || parent.settledThrough !== next - 1) return invalid;
  if (!current || current.capital.period !== next-1 || !Array.isArray(parent.affiliates) || parent.affiliates.length ||
    current.input.wholesale !== shortWholesale(catalog,state.bank) + parentMaturities(state, next - 1).short ||
    current.input.failed !== (state.status === 'failed') || current.window.quarters.length > 4 || current.window.short.length > 4 ||
    current.quarter.length > 3 ||
    (!projection && !equal(current,state.closes.at(-1)?.parent?.review))) return invalid;
  const p = parent.ledger;
  const group = parentCatalog(catalog);
  const { chart } = group;
  if (p.firstPeriod !== (projection ? next - 1 : formed - 1) || openPeriod(p) !== next || !Array.isArray(p.journal) ||
      p.balances.length !== chart.leaves.length || checkLedger(chart, 'parent', p).length ||
      p.balances.some((v,i) => v !== p.periods.at(-1)?.closing[i])) return invalid;
  const tax = parent.tax;
  if (!tax || tax.federalEvidence.history.length !== catalog.config.tax.valuationAllowance.lookbackMonths ||
      tax.stateEvidence.history.length !== tax.federalEvidence.history.length || tax.recognizedLoss || tax.recognizedTiming || tax.credits ||
      tax.payable || tax.receivable || tax.refundDue || tax.nol !== tax.stateNol || tax.ytdTaxableIncome !== tax.stateYtdTaxableIncome ||
      tax.nol !== tax.nolAtYearStart - tax.ytdTaxableIncome || tax.stateNolAtYearStart !== tax.nolAtYearStart) return invalid;
  const investment = leafOf(chart, groupConfig.investment.code);
  let unpaidSince: number | null = null;
  for (let i = latestOnly ? p.periods.length - 1 : 0; i < p.periods.length; i++) {
    const record = p.periods[i];
    if (!record) return invalid;
    const period = p.firstPeriod + i;
    const b = periodRecord(ledger, period);
    if (record.period !== period || record.closing.length !== chart.leaves.length || record.activity.length !== chart.leaves.length) return invalid;
    // Reconstruct the cash waterfall independently. Total tax losses follow
    // contracted expenses even when dividends have cleared the arrears.
    const accrued = leafOf(chart, group.roles.accruedExpenses);
    const cash = leafOf(chart,group.roles.cash);
    const payable = leafOf(chart,groupConfig.dividendPayable);
    const receivable = leafOf(chart,groupConfig.dividendDue.code);
    const due = -Number(record.closing[accrued]);
    const prior = p.periods[i-1];
    const owed = -Number(prior?.closing[accrued] ?? 0);
    const reviewAtClose = state.closes[period]?.parent?.review;
    const movements=flowsAt(state.bank.finance,period,2);
    const financing=netDebit(movements,'5240');
    const support = (reviewAtClose?.settled ?? 0)+netDebit(movements,groupConfig.investment.code);
    const subsidiaryCost=b.equityMoves.reduce((v,e)=>v-(e.source.startsWith('preferred.')&&e.account===chart.retainedEarnings?e.amount:0),0);
    const dividends = state.distributions.orders;
    const receipts = dividends.filter(o => o.internal && o.paid === period);
    const sum = (rows: typeof dividends) => rows.reduce((v,o) => v + o.amount,0);
    const common=commonFlow(state,period,2);
    const available = (common?.net??0)+Number(prior?.closing[cash] ?? 0) - (reviewAtClose?.settled??0) + sum(receipts)+netDebit(movements,group.roles.cash);
    const services = state.access.findLast(x=>x.month===period);
    const fee = state.ratings.parent.events.find(e=>e.action==='fee' && e.month===period)?.cents??0;
    const suspended = projection ? tax.taxableIncome+financing === -parentCosts(catalog,period,true,fee,services).reduce((n,l) => n+l.amount,0) :
      available < owed && period - (unpaidSince ?? period - 1) >= groupConfig.operations.termsMonths;
    const costs = period < formed ? [] : parentCosts(catalog,period,suspended,fee,services);
    const bills=costs.reduce((n,l) => n+l.amount,0);
    const expense=bills+financing;
    const loss = projection ? tax.nol : (state.closes[period-1]?.parent?.tax.federal.loss ?? 0) + expense;
    const { federalRate, stateRate } = catalog.config.tax;
    const asset = roundHalfAway(loss * federalRate) + roundHalfAway(loss * stateRate);
    const external = sum(dividends.filter(o => o.entity === 2 && o.paid === period));
    const declared = sum(dividends.filter(o => o.entity === 2 && o.declared === period));
    const internal = sum(dividends.filter(o => o.internal && o.declared === period));
    const subs = interests(catalog,state.entityBooks,period,2);
    const codes = catalog.config.authority.books;
    const ending = Number(record.closing[cash]);
    if (!projection) {
      // Full load replays every bill. At tick, the prior close is already validated.
      if (latestOnly && owed) unpaidSince = parent.unpaidSince ?? period-1;
      unpaidSince = !due ? null : available >= owed ? period : unpaidSince;
      if (due !== Math.max(0, owed + bills - available) ||
          ending !== available - subs.net - external - (owed+bills-due) ||
          record.closing[receivable] !== Number(prior?.closing[receivable] ?? 0) + internal - sum(receipts) ||
          record.closing[payable] !== Number(prior?.closing[payable] ?? 0) - declared + external ||
          (period === next - 1 && unpaidSince !== parent.unpaidSince)) return invalid;
    }
    if (due < 0 || ending < 0 || (period === next-1 && (current.capacity !== Math.max(0,ending-due + Number(record.closing[payable])+Number(record.closing[leafOf(chart,group.roles.accruedInterestPayable)])) ||
        !!due !== (parent.unpaidSince !== null) || loss !== tax.nol || asset !== tax.valuationAllowance ||
        asset !== tax.dtaLossCarryforward || tax.taxableIncome !== -expense || tax.stateTaxableIncome !== -expense)) ||
        record.netIncome !== (period < formed ? 0 : b.netIncome + subs.pickup - expense) ||
        record.otherComprehensiveIncome !== (period < formed ? 0 : b.otherComprehensiveIncome + subs.oci) ||
        (period >= formed && !equal(record.equityMoves.filter(a=>!a.source.startsWith('common.')&&!a.source.startsWith('preferred.')&&a.source!=='parent.preferredShare'),declared ?
          [{source:'parent.dividendDeclared',account:chart.retainedEarnings,amount:-declared}] : []))) return invalid;
    if (period >= formed && !projection) {
      const t = state.closes[period]?.parent?.tax;
      if (t?.federal.loss !== loss || t.state.loss !== loss || t.federal.base !== -expense || t.state.base !== -expense) return invalid;
    }
    for (const a of chart.leaves) {
      const instrument=['2240','2245','2246',groupConfig.parentDebt.code,group.roles.accruedInterestPayable,'3130'].includes(a.code);
      const balance = instrument ? (projection?record.closing[a.leaf]:Number(prior?.closing[a.leaf]??0)+netDebit(movements,a.code)) : a.class === 'equity' ? (prior ? Number(prior.closing[a.leaf]) +
        (a.leaf === chart.retainedEarnings ? declared-record.netIncome+subsidiaryCost+netDebit(movements,group.config.coa.closing.retainedEarnings) :
        (a.leaf===chart.aoci ? -subs.oci : 0)+Number(b.closing[a.leaf])-Number(periodRecord(ledger,period-1).closing[a.leaf]) + (a.code === group.roles.surplus ? support-(common?.surplus??0) : a.code===group.roles.commonStock?-(common?.par??0):0))
        : projection ? record.closing[a.leaf] : b.closing[a.leaf])
        : a.code === codes.investment ? subs.carrying : a.leaf === investment ? classTotal(catalog, b.closing, 'equity')+Number(b.closing[leafOf(chart,'3130')]) : a.leaf === accrued ? -due
        : a.leaf === cash || a.leaf === receivable || a.leaf === payable ? record.closing[a.leaf]
        : a.code === group.roles.deferredTaxAsset ? asset : a.code === group.roles.deferredTaxValuationAllowance ? -asset : 0;
      const activity = period < formed ? 0 : a.code === groupConfig.equityIncome.code ? -b.netIncome :
        a.code === groupConfig.equityOci.code ? -b.otherComprehensiveIncome :
        a.code===codes.pickup?-subs.pickup:a.code===codes.mark?-subs.oci:a.code==='5240'?financing:a.class === 'noninterestExpense' ? costs.reduce((v,c) => c.account === a.code ? v + c.amount : v, 0) : 0;
      if (record.closing[a.leaf] !== balance || record.activity[a.leaf] !== activity) return invalid;
    }
    if (period < formed) continue;
    const books = groupStatements(group, ledger, p, period, catalog,externalPayable(state,period),state.entityBooks);
    if (projection) {
      if (current.input.unpaid !== due || current.capital.totalAssets !== books.consolidated.assets ||
        current.capital.tangibleEquity !== books.consolidated.equity) return invalid;
      continue;
    }
    const row = state.closes[period];
    const basis = row?.parent?.basis;
    const review = row?.parent?.review;
    if (!row || !review || !basis) return invalid;
    const cap = row.bank.capital;
    const { input } = review;
    const { lowest, highest } = catalog.config.capital.targets;
    if (input.opening && !equal(input.opening,predecessorWindow(catalog,ledger,period))) return invalid;
    if (period === next - 1 && (!equal(basis,state.bank.capitalBasis) || !equal(cap,state.bank.capital))) return invalid;
    if (input.unpaid !== due || input.overdue !== (period - (unpaidSince ?? period) >= groupConfig.operations.termsMonths ||
          state.bank.finance.events.some(e=>e.month<=period&&e.service==='missed'&&
            !state.bank.finance.events.some(x=>x.id===e.id&&x.month>e.month&&x.month<=period&&x.service==='cured'))) ||
        input.failed !== (state.failure?.month === period) || (period === formed) !== !!input.opening ||
        !Number.isSafeInteger(input.wholesale) || input.wholesale < 0 ||
        [input.bankLcr,input.bankNsfr,input.lcr,input.nsfr].some(n => n !== null && !Number.isFinite(n)) ||
        CAPITAL_TARGETS.some(id => !(input.targets[id] >= lowest && input.targets[id] <= highest))) return invalid;
    const optOut = catalog.config.capital.aociOptOut && !cap.mandatoryOci;
    const debts = Array.from({ length: cap.monthsIntoQuarter }, (_, k) => companyDebts(catalog, state.entityBooks, period - k)), quarter = debts.reduce((v, n) => v + n, 0);
    if ((cap.companyDebts?.owed ?? 0) !== debts[0] || (cap.companyDebts?.quarter ?? 0) !== quarter || (cap.companyDebts?.allowance ?? 0) !== companyAllowance(catalog, state.entityBooks, period, 'bank') ||
        basis.allowance !== row.bank.credit.reduce((v,c) => v+c.allowance,0)+(row.bank.community?.allowance??0) ||
        basis.dta.lossCarryforward + basis.dta.timing !== row.bank.tax.lossAsset + row.bank.tax.timingAsset + (row.bank.tax.credits?.carried ?? 0) - row.bank.tax.allowance + (optOut ? 0 : row.bank.tax.ociAsset) ||
        !equal(cap,capitalFrom(catalog,state.bank,period,cap,basis.dta,basis.allowance,() => cap.items))) return invalid;
    const previousReview = state.closes[period-1]?.parent?.review ?? null;
    const calendar = createCalendar(catalog.config.game.startDate);
    if (!equal(review,reviewClose(catalog,books,cap,basis,previousReview,input,calendar.isYearEnd(monthIndex(period))))) return invalid;
  }
  return null;
}

export function validSchedule(catalog: Catalog, ledger: GameState['bank']['ledger'], period: number,
  detail: Pick<Close['bank'], 'tax' | 'flows' | 'settlement'>) {
  const { tax, flows, settlement } = detail;
  const { chart, roles } = catalog;
  const record = periodRecord(ledger, period);
  const balance = (code: string) => record.closing[leafOf(chart, code)];
  const activity = (code: string) => record.activity[leafOf(chart, code)];
  checkCash(catalog, ledger, period, flows);
  const totals = incomeTotals(chart, record.activity);
  if (record.closing.length !== chart.leaves.length || record.activity.length !== chart.leaves.length ||
      record.netIncome !== totals.netIncome || record.otherComprehensiveIncome !== totals.otherComprehensiveIncome ||
      classTotal(catalog, record.closing, 'asset') !== classTotal(catalog, record.closing, 'equity') +
        classTotal(catalog, record.closing, 'liability')) return false;
  const config = catalog.config.tax;
  for (const row of [tax.federal, tax.state]) {
    const cap=tax.limits?usage(structuredClone(tax.limits),row===tax.federal?'federal':'state',row.opening,
      roundHalfAway(Math.max(0,row.ytd)*config.nolUsageLimit)):row.opening;
    const expected = liability(row.ytd, row.opening, config.nolUsageLimit,
      row === tax.federal ? config.federalRate : config.stateRate,cap);
    // Credits pay part of the federal tax, and what is taken back is added to it (17 §2).
    const paid = row === tax.federal && tax.credits ? tax.credits.used - tax.credits.back : 0;
    if (row.loss !== expected.nol || row.current !== expected.current - paid ||
        !Object.values(row).every(v => v === null || Number.isSafeInteger(v))) return false;
    if (row.loss !== row.opening - row.used - Math.min(0, row.ytd) || row.used < 0 ||
      row.used > row.opening || row.supportedLoss > row.loss || row.supportedLoss < 0 || row.supportedTiming < 0) return false;
  }
  return record.period === period && settlement.federal.paid + settlement.state.paid === flows.paid &&
    settlement.federal.refunded + settlement.state.refunded === flows.refunded &&
    activity(roles.currentTax) === tax.current && activity(roles.deferredTax) === tax.deferred &&
    balance(roles.taxesPayable) === -tax.payable && balance(roles.taxesReceivable) === tax.receivable &&
    balance(roles.deferredTaxValuationAllowance) === -tax.allowance && balance(roles.deferredTaxLiability) === -tax.ociLiability &&
    balance(roles.deferredTaxAsset) === tax.lossAsset + tax.timingAsset + (tax.credits?.carried ?? 0) + tax.ociAsset;
}

/** On load, check the original jurisdictions, even if a transfer between
 * returns leaves total tax, cash and the trial balance unchanged. */
function returnContinuity(catalog: Catalog, state: GameState, period: number, entity: 'bank' | 'parent') {
  const detail = state.closes[period]?.[entity];
  if (!detail) return false;
  const prior = state.closes[period - 1]?.[entity]?.tax;
  const january = createCalendar(catalog.config.game.startDate).monthOfYear(monthIndex(period)) === 1;
  const initial = period === 0 && entity === 'bank'
    ? pretaxIncome(catalog, periodRecord(state.bank.ledger, -1).activity) : 0;
  const due = settlements(catalog, state, period, entity);
  let expense = 0;
  for (const key of ['federal', 'state'] as const) {
    const before = prior?.[key];
    const row = detail.tax[key];
    const settlement = detail.settlement[key];
    const opening = before ? (january ? before.loss : before.opening) : 0;
    const ytd = before && !january ? before.ytd : initial;
    const unpaid = before ? (january ? Math.max(0, before.unpaid) : before.unpaid) : 0;
    const change = row.current - (before && !january ? before.current : 0);
    if (row.opening !== opening || row.ytd !== ytd + row.base ||
        settlement.paid !== due[key].paid || settlement.refunded !== due[key].refunded ||
        row.unpaid !== unpaid - settlement.paid + change) return false;
    expense += change;
  }
  return expense === detail.tax.current;
}
