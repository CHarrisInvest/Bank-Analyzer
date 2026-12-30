import { commissions, details, eliminate, interests } from '../businesses/books';
import { insurerBonds } from '../businesses/insurer-capital';
import { companyCredit } from '../businesses/held-apart';
import { adjustedShares,dividendScale } from './register';
import {preferredCost} from './terms';
import { shares } from './dividends';
/** 06 §§3–4. Company follows the continuing business across the exchange.
 * Parent and HC spans start at formation, even within a quarter or year. */
import { groupConfig } from '@denovo/config';
import { leafOf, naturalSign } from '../accounting/coa';
import { createLedger, openPeriod, periodRecord, type Ledger } from '../accounting/ledger';
import { annualized, ratio } from '../accounting/period';
import { balanceSheet, equityRollForward, incomeStatement, incomeTotals, reportLines } from '../accounting/selectors';
import type { Catalog } from '../bank/catalog';
import { classTotal, grossLoans, totalAssets, totalDeposits } from '../bank/measures';
import { monthIndex } from '../core/ids';
import { cents } from '../core/money';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR, type Calendar } from '../core/time';
import { financialPeriod, releaseBenefit, reportingMonth } from '../game/reporting';
import type { GameState } from '../game/state';
import { consolidatedClose, doubleLeverage, externalPayable, investedBy, parentCatalog } from './books';
import { emptyFlows, sum, type Close, type Flows } from './history';

export type Scope = 'company' | 'bank' | 'parent' | 'consolidated';
export interface ReportRequest {
  scope?: Scope;
  /** Optional later close for comparative share units. Original records stay dated. */
  shareDate?: number;
  /** Inclusive absolute month. */
  to?: number;
  span?: 'month' | 'quarter' | 'ytd' | 'year' | 'trailing';
}

function add(target: Record<string, number>, row: Record<string, number>) {
  for (const key of Object.keys(target)) target[key] = cents((target[key] as number) + (row[key] as number));
}

function include(total: Flows, row: Flows) {
  add(total.adjustments, row.adjustments);
  add(total.investing, row.investing);
  add(total.financing, row.financing);
  total.paid += row.paid;
  total.refunded += row.refunded;
  total.agencyPaid += row.agencyPaid;
  total.agencyRefunded += row.agencyRefunded;
}

/** Use the operating bank's chart before formation. In the crossing span
 * extend existing leaves by code-compatible position, never fill missing periods. */
function companyLedger(catalog: Catalog, state: GameState, from: number, to: number, since: number) {
  const parent = state.organization.parent;
  if (!parent) throw new Error('Missing parent');
  const group = parentCatalog(catalog);
  const ledger = createLedger(group.chart);
  ledger.firstPeriod = from - 1;
  const extend = (values: Float64Array) => {
    if (values.length !== catalog.chart.leaves.length) throw new Error('Incomplete subsidiary close');
    const result = new Float64Array(group.chart.leaves.length);
    result.set(values);
    return result;
  };
  for (let m = from - 1; m <= to; m++) {
    if (m >= since) ledger.periods.push(consolidatedClose(group, state.bank.ledger, parent.ledger, m, catalog,externalPayable(state,m),state.entityBooks).record);
    else {
      const b = eliminate(catalog,periodRecord(state.bank.ledger, m),state.entityBooks);
      ledger.periods.push({ ...b, activity: extend(b.activity), closing: extend(b.closing) });
    }
  }
  return ledger;
}

/** The loans behind a close, by product, and those to community development funds beside them: the bank's own, and in a view that takes in the
 * subsidiaries' books their loans too. Everything a report says of allowances, losses and late loans is read from here. */
function creditOf(catalog: Catalog, state: GameState, row: Close, combined: boolean) {
  const { credit, community: own } = row.bank, more = combined ? companyCredit(catalog, state, row.period) : null;
  if (!more) return { credit, community: own, uncounted: null };
  const theirs = more.community, { uncounted } = more;
  return {
    uncounted: uncounted.loans || uncounted.allowance ? uncounted : null,
    credit: credit.map((p, i) => more.products.reduce((sum, x) => x.product !== i ? sum : { ...sum, days30: sum.days30 + x.days30, days60: sum.days60 + x.days60,
      nonaccrual: sum.nonaccrual + x.nonaccrual, chargedOff: sum.chargedOff + x.chargedOff, recovered: sum.recovered + x.recovered,
      provision: sum.provision + x.provision, allowance: sum.allowance + x.allowance }, p)),
    community: own && theirs ? Object.fromEntries((Object.keys(theirs) as (keyof typeof theirs)[]).map(k => [k, own[k] + theirs[k]])) as typeof theirs : own ?? theirs,
  };
}
function management(catalog: Catalog, ledger: Ledger, rows: Close[], parentOnly: boolean, state: GameState, combined: boolean) {
  const { chart } = catalog;
  const securities = catalog.config.securities.ledger;
  let equity = 0;
  const months = rows.map((row) => {
    const { period, bank } = row, held = parentOnly ? null : creditOf(catalog, state, row, combined), community = held?.community;
    const { closing, activity } = periodRecord(ledger, period);
    const balance = (code: string) => closing[leafOf(chart, code)] as number;
    const income = incomeTotals(chart, activity);
    equity += classTotal(catalog, closing, 'equity');
    const prior = state.closes[period-1]?.bank.tax.reserved;
    if (period > 0 && prior === undefined) throw new Error('Missing prior return');
    const benefit = parentOnly ? 0 : releaseBenefit(prior ?? true,
      { valuationAllowanceInPlace: bank.tax.reserved, deferredExpense: bank.tax.deferred });
    return reportingMonth(catalog, ledger, {
      month: period, ...income, totalAssets: totalAssets(catalog, closing),
      cash: balance(catalog.roles.cash), loans: grossLoans(catalog, closing), deposits: totalDeposits(catalog, closing),
      netChargeOffs: (held?.credit ?? []).reduce((total,p) => total + p.chargedOff - p.recovered, 0) + (community ? community.chargedOff - community.recovered : 0),
      securities: balance('1330')+balance('1335')+balance(securities.availableForSale) + balance(securities.heldToMaturity) +
        balance(securities.unrealized) + balance(securities.transferred),
    }, benefit);
  });
  const result = financialPeriod(months);
  const last = months.at(-1);
  const row = rows.at(-1);
  if (!last || !row) throw new Error('Empty operating span');
  const end = periodRecord(ledger, last.month).closing;
  const closingEquity = classTotal(catalog, end, 'equity');
  const oreo = end[leafOf(chart, catalog.roles.otherRealEstateOwned)] as number;
  const { credit: loanDetail, community } = parentOnly ? { credit: [], community: undefined } : creditOf(catalog, state, row, combined);
  const nonaccrual = loanDetail.reduce((v,p) => v + p.nonaccrual, 0) + (community?.late ?? 0);
  const noncurrent = nonaccrual + loanDetail.reduce((v,p) => v + p.days90, 0);
  const acl = loanDetail.reduce((v,p) => v + p.allowance, 0) + (community?.allowance ?? 0);
  const averageEquity = equity / months.length;
  return { ...result, averageEquity, returnOnEquity: ratio(annualized(result.netIncome, months.length), averageEquity),
    averageDeposits: months.reduce((v,m) => v + m.deposits, 0) / months.length,
    equityToAssets: ratio(closingEquity, last.totalAssets), loansToDeposits: ratio(last.loans, last.deposits),
    noncurrentShare: ratio(noncurrent, last.loans), allowanceToLoans: ratio(acl, last.loans),
    allowanceToNonaccrual: ratio(acl, nonaccrual), nonperformingShare: ratio(noncurrent + oreo, last.loans + oreo),
    texasRatio: parentOnly ? null : ratio(noncurrent + oreo, closingEquity + acl) };
}

/** The main forms use configured numbers. Supporting amounts retain product IDs,
 * not a second mapping of ledger accounts. The subsidiary RC-R remains distinct from HC-R. */
function schedules(state:GameState,catalog: Catalog, ledger: Ledger, rows: Close[], consolidated: boolean, filed = false, combined=consolidated) {
  const first = rows[0] as Close;
  const last = rows.at(-1) as Close;
  const { chart } = catalog;
  const form = consolidated ? 'y9c' : 'callReport';
  const balances = periodRecord(ledger, last.period).closing;
  const detail = chart.leaves.flatMap(a => {
    if (a.class !== 'asset' && a.class !== 'liability' && a.class !== 'equity') return [];
    const ref = a[form];
    if (!ref) throw new Error('Missing form reference');
    return [{ account: a.code, name: a.name, line: ref.line, detail: ref.detail ?? null,
      amount: cents(naturalSign(a.class) * (balances[a.leaf] as number)) }];
  });
  const held = rows.map(row => creditOf(catalog, state, row, combined)), ending = held.at(-1) as (typeof held)[number];
  const credit = ending.credit.map((p,i) => {
    let chargedOff = 0;
    let recovered = 0;
    let provision = 0;
    for (const row of held) {
      const item = row.credit[i];
      if (item?.id !== p.id) throw new Error('Missing loan schedule');
      chargedOff += item.chargedOff;
      recovered += item.recovered;
      provision += item.provision;
    }
    return { ...p, chargedOff, recovered, net: chargedOff - recovered, provision };
  });
  const averages = { assets: 0, loans: 0, deposits: 0, equity: 0 };
  // Filed RI/HI activity is YTD. RC-K and the bank's assessment base
  // use the quarter's actual monthly closes, including a short first quarter.
  const observations = filed ? rows.slice(-MONTHS_PER_QUARTER) : rows;
  let assessmentBase = 0;
  for (const row of observations) {
    assessmentBase += row.bank.capital.totalAssets - row.bank.capital.tangibleEquity;
    const closing = periodRecord(ledger, row.period).closing;
    averages.assets += totalAssets(catalog, closing);
    averages.loans += grossLoans(catalog, closing);
    averages.deposits += totalDeposits(catalog, closing);
    averages.equity += classTotal(catalog, closing, 'equity');
  }
  for (const key of Object.keys(averages) as (keyof typeof averages)[]) averages[key] /= observations.length;
  // Several products can use one account. Never repeat the balance for each.
  function byAccount(products: readonly { id: string; ledger: { balance: string } }[], sign: number) {
    return Array.from(new Set(products.map(p => p.ledger.balance)), account => ({
      account, products: products.filter(p => p.ledger.balance === account).map(p => p.id),
      amount: cents(sign * (balances[leafOf(chart, account)] as number)),
    }));
  }
  // 1690 is shared with unrelated claims. Reclassify only the MSR
  // subledger from other assets to other intangible assets at both scopes.
  const capital=consolidated?last.parent?.review?.capital:last.bank.capital;
  const item=capital?.items.find(i=>i.id==='mortgageServicingRights');
  const rights=item?.grossInvestment??0;
  const lines=reportLines(chart, ledger, form, first.period, last.period);
  // Remove fiduciary receipts from 7190's residual line once. RC-T
  // reports ending client positions outside the bank's trial balance.
  const fiduciary={managed:0,custodial:0,accounts:0,participants:0,collective:0,income:0,claim:0};
  let hasTrust=false;
  for(const d of state.entityBooks?.services?.desks??[]){
    if(!d.fiduciary||d.paid>last.period)continue;
    hasTrust=true;
    for(const h of d.history){
      if(!h.trust||h.month<first.period||h.month>last.period)continue;
      fiduciary.income+=h.trust.income;
      if(h.month===last.period)for(const key of ['managed','custodial','accounts','participants','collective','claim'] as const)
        fiduciary[key]+=h.trust[key];
    }
  }
  let annuity=0,research=0;
  const wealth={advisory:0,networking:0,providerAssets:0,managed:0,claim:0};
  let hasWealth=false;
  for(const d of state.entityBooks?.services?.desks??[]){
    if(!d.bank&&!combined)continue;
    for(const h of d.history){
      const w=h.wealth;
      if(!w||h.month<first.period||h.month>last.period)continue;
      hasWealth=true;
      if(w.broker){
        annuity+=w.insuranceIncome??0;
        research+=w.dataIncome??0;
      }
      if(h.dealer||state.businesses.cases.find(x=>x.id===d.id)?.terms.wealth?.network)wealth.networking+=w.income;
      else wealth.advisory+=w.income;
      if(h.month===last.period)for(const key of ['managed','providerAssets','claim'] as const)wealth[key]+=w[key];
    }
  }
  if(hasWealth){
    const prefix=consolidated?'HI':'RI';
    const residual=lines.find(l=>l.line===prefix+' 5.l');
    if(!residual)throw Error('Missing residual income');
    lines[lines.indexOf(residual)]={...residual,amount:cents(residual.amount-wealth.networking+research)};
    lines.push({line:prefix+' 5.d.(1)',amount:cents(wealth.networking-annuity-research),mdrm:[]});
    if(combined&&state.entityBooks?.services?.desks.some(d=>d.history.some(h=>h.dealer&&h.month<=last.period&&h.month>=first.period)))
      lines.push({line:prefix+' 5.d.(2)',amount:cents(0),mdrm:[]});
    if(annuity)lines.push({line:prefix+' 5.d.(3)',amount:cents(annuity),mdrm:[]});
  }
  const insurance=(state.entityBooks?.services?.desks??[]).filter(d=>d.bank||combined)
   .flatMap(d=>d.history.filter(h=>h.agency&&h.month>=first.period&&h.month<=last.period));
  if(insurance.length){
    const prefix=consolidated?'HI':'RI';
    // What the group's own insurer paid its agencies left both sides on consolidation.
    const total=insurance.reduce((n,h)=>n+h.revenue,0)-(combined?rows.reduce((n,r)=>n+commissions(state.entityBooks,r.period).commission,0):0);
    const direct=insurance.reduce((n,h)=>n+(h.agency?.annuityIncome??0),0);
    const move=(line:string,amount:number)=>{
      const i=lines.findIndex(r=>r.line===prefix+' '+line);
      const r=lines[i];
      if(r)lines[i]={...r,amount:cents(r.amount+amount)};
      else lines.push({line:prefix+' '+line,amount:cents(amount),mdrm:[]});
    };
    move('5.l',-total);
    move('5.d.(5)',total-direct);
    if(direct)move('5.d.(3)',direct);
  }
  if(hasTrust){
    const prefix=consolidated?'HI':'RI';
    const at=lines.findIndex(l=>l.line===prefix+' 5.l');
    const residual=lines[at];
    if(!residual)throw Error('Missing unclassified noninterest income');
    lines[at]={...residual,amount:cents(residual.amount-fiduciary.income)};
    lines.push({line:prefix+' 5.a',amount:cents(fiduciary.income),mdrm:[]});
  }
  if(rights){
    const prefix=consolidated?'HC':'RC';
    const other=lines.findIndex(l=>l.line===prefix+' 11');
    const source=lines[other],account=detail.find(x=>x.account===catalog.config.authority.books.investment);
    if(!source||!account)throw Error('Missing servicing asset classification');
    lines[other]={...source,amount:cents(source.amount-rights)};
    account.amount=cents(account.amount-rights);
    const line=prefix+' 10.b';
    lines.push({line,amount:cents(rights),mdrm:[]});
    detail.push({...account,name:'Mortgage servicing assets',line,detail:prefix+'-M',amount:cents(rights)});
  }
  return { form, from: first.period, to: last.period, averages, averageMonths: observations.length,
    // Loans to community development funds are no product's: an account of their own, where there are any.
    loansByAccount: [...byAccount(catalog.loans, 1), ...byAccount([{ id: 'community', ledger: { balance: catalog.config.community.accounts.loans } }], 1).filter(x => x.amount)], depositsByAccount: byAccount(catalog.deposits, -1),
    lines,detail,credit,...(ending.uncounted?{uncounted:ending.uncounted}:{}),...(ending.community?{community:{...ending.community,...Object.fromEntries((['chargedOff','recovered','provision'] as const).map(k=>[k,held.reduce((n,r)=>n+(r.community?.[k]??0),0)]))}}:{}),...(hasWealth?{wealth}:{}),...(hasTrust?{fiduciary,rcT:consolidated?null:fiduciary}:{}),
    servicing:{rights,deducted:rights-(item?.exposure??0),weighted:(item?.exposure??0)*(item?.weight??0)},
    equity: equityRollForward(chart, ledger, first.period, last.period),
    securities: combined ? withInsurers(catalog, state, last) : last.bank.holdings, hedges: last.bank.hedges,
    holdingCapital: consolidated ? last.parent?.review?.capital ?? null : null,
    bankCapital: last.bank.capital, assessment: rows.reduce((v,r) => v + r.bank.assessment, 0),
    assessmentBase: Math.max(0, assessmentBase / observations.length) };
}

/** The bank's securities by class with those its group's insurers hold, all at par as they were bought. */
function withInsurers(catalog: Catalog, state: GameState, last: Close) {
  const { items } = insurerBonds(catalog, state.entityBooks, last.period);
  if (!items.length) return last.bank.holdings;
  return last.bank.holdings.map(x => ({ ...x, afs: cents(items.reduce((n, b) => n + (b.id.endsWith(':' + x.id) ? b.exposure : 0), x.afs)) }));
}

/** LP/SP-style parent schedule. No bank regulatory ratios or bank deposits. */
function parentSchedule(catalog: Catalog, ledger: Ledger, from: number, to: number, bank: Catalog, state: GameState) {
  const { chart, roles } = catalog;
  const closing = periodRecord(ledger, to).closing;
  const stock = (code: string) => closing[leafOf(chart, code)] as number;
  let pickup = 0;
  let oci = 0;
  for (let period = from; period <= to; period++) {
    const activity = periodRecord(ledger, period).activity;
    pickup -= activity[leafOf(chart, groupConfig.equityIncome.code)] as number;
    oci -= activity[leafOf(chart, groupConfig.equityOci.code)] as number;
  }
  const investment = stock(groupConfig.investment.code);
  const debt = -stock(groupConfig.parentDebt.code)-stock('2240')-stock('2245');
  const equity = classTotal(catalog, closing, 'equity');
  const result = incomeStatement(chart, ledger, from, to).totals;
  return { from, to, cash: stock(roles.cash), investment, due: stock(groupConfig.dividendDue.code),
    debt, expensesPayable: -stock(roles.accruedExpenses), equity, doubleLeverage: doubleLeverage(investedBy(bank, investment, state.entityBooks, to), equity),
    debtToEquity: ratio(debt, equity), separatePretax: result.pretaxIncome - pickup, pickup, oci,
    tax: result.incomeTax, netIncome: result.netIncome };
}

export function statements(bank: Catalog, calendar: Calendar, state: GameState, request: ReportRequest = {}) {
  const { scope = 'company', to = openPeriod(state.bank.ledger) - 1, span = 'month' } = request;
  if (!Number.isSafeInteger(to) || to < 0 || to >= openPeriod(state.bank.ledger)) throw new RangeError('No operating close');
  if (!state.closes[to]) throw new Error('Missing reporting history');
  const since = state.organization.entities[1]?.since ?? Infinity;
  const parentOnly = scope === 'parent';
  const group = scope === 'consolidated' || (scope === 'company' && to >= since);
  if ((scope === 'consolidated' || parentOnly) && to < since) throw new RangeError('Before formation');
  const end = monthIndex(to);
  const offset = calendar.monthOfYear(end) - 1;
  const width = span === 'month' ? 1 : span === 'quarter' ? MONTHS_PER_QUARTER : MONTHS_PER_YEAR;
  const start = span==='trailing'?to-width+1:to - offset % width;
  const from = Math.max(start, scope === 'parent' || scope === 'consolidated' ? since : 0);
  const partial = from > start || (span !== 'ytd' && to - start + 1 < width);
  const catalog = group || parentOnly ? parentCatalog(bank) : bank;
  const { chart, roles } = catalog;
  const combined = group || (scope === 'company' && !!state.entityBooks?.children.length);
  const ledger = parentOnly ? state.organization.parent?.ledger : group
    ? companyLedger(bank, state, from, to, since) : combined ?
      { ...state.bank.ledger, firstPeriod:-1, periods:state.bank.ledger.periods.slice(0,to+2).map(r=>eliminate(bank,r,state.entityBooks)) } : state.bank.ledger;
  if (!ledger) throw new Error('Missing entity');
  const rows: Close[] = [];
  const returns = [];
  const flows = emptyFlows();
  for (let m = from; m <= to; m++) {
    const row = state.closes[m];
    if (row?.period !== m || Boolean(row.parent) !== (m >= since)) throw new Error('Missing reporting history');
    rows.push(row);
    for (const entity of [row.bank, row.parent]) {
      if (!entity || (!group && (entity === row.parent) !== parentOnly)) continue;
      include(flows, entity.flows);
      returns.push({ period: m, entity: entity.id, ...entity.tax, settlement: entity.settlement });
    }
    if (combined) for (const x of state.entityBooks?.children ?? []) {
      if (m < x.since) continue;
      const child = details(x,m);
      include(flows,child.flows);
      returns.push({period:m,entity:x.id,...child.tax,settlement:child.settlement});
      flows.adjustments.equityMethod += periodRecord(x.ledger,m).netIncome;
      flows.investing.subsidiary += child.flows.financing.capitalAndDistributions + child.flows.financing.borrowings;
      flows.financing.capitalAndDistributions -= child.flows.financing.capitalAndDistributions;
      flows.financing.borrowings -= child.flows.financing.borrowings;
    }
    if (group && row.parent) {
      // Reverse the parent's noncash earnings adjustment along with its pickup.
      flows.adjustments.equityMethod += periodRecord(state.bank.ledger, m).netIncome;
      const contribution = row.parent.flows.investing.subsidiary + interests(bank,state.entityBooks,m,2).net;
      flows.investing.subsidiary -= contribution;
      flows.financing.capitalAndDistributions += contribution;
      const dividend = -state.distributions.orders.reduce((v,d) => v + (d.internal && d.paid === m ? d.amount : 0),0);
      flows.financing.capitalAndDistributions -= dividend;
      flows.adjustments.accruals += dividend;
    }
  }
  const cash = leafOf(chart, roles.cash);
  const opening = periodRecord(ledger, from - 1).closing[cash] as number;
  const closing = periodRecord(ledger, to).closing[cash] as number;
  const balance = balanceSheet(chart, ledger, to);
  const income = incomeStatement(chart, ledger, from, to);
  const equity = equityRollForward(chart, ledger, from, to);
  const operating = cents(income.totals.netIncome + sum(flows.adjustments));
  const investing = sum(flows.investing);
  const financing = sum(flows.financing);
  if (opening + operating + investing + financing !== closing || balance.totalAssets !== balance.totalLiabilities + balance.totalEquity ||
    returns.reduce((v,r) => v + r.current + r.deferred + (r.credits?.amortized ?? 0), 0) !== income.totals.incomeTax ||
    equity.rows.slice(0,-1).reduce((v,r) => v + r.total, 0) !== balance.totalEquity)
    throw new Error('Statement reconciliation failed');
  const measures = management(catalog, ledger, rows, parentOnly, state, combined);
  const schedulesForPeriod = parentOnly ? null : schedules(state,catalog, ledger, rows, group,false,combined);
  const filing = !parentOnly && calendar.isQuarterEnd(end);
  const fileFrom = Math.max(group ? since : 0, to-offset);
  if (filing && state.closes.slice(fileFrom, to + 1).some((r,i) => r.period !== fileFrom + i))
    throw new Error('Missing filing history');
  const orders = state.distributions.orders.filter(o => parentOnly ? o.entity === 2 : group ? !o.internal : o.entity === 1);
  const declared = orders.filter(o => o.declared !== null && o.declared >= from && o.declared <= to);
  const dividends = declared.reduce((v,o) => v+o.amount,0);
  const net = income.totals.netIncome;
  const instruments=state.bank.finance.postings.filter(p=>p.month>=from&&p.month<=to&&(group||p.entity===(parentOnly?2:1)));
  const preferred=preferredCost(state.bank.finance,from,to+1,!group&&!parentOnly);
  const commonEquity=balance.totalEquity+Number(periodRecord(ledger,to).closing[leafOf(chart,'3130')]);
  const shareDate=request.shareDate??to;
  if(!Number.isSafeInteger(shareDate)||shareDate<to||shareDate>=openPeriod(state.bank.ledger))throw new RangeError('Invalid share comparison date');
  const countAt = (period: number) => adjustedShares(state, scope === 'bank' ? Math.min(since-1,period) : period,scope==='bank'?Math.min(since-1,shareDate):shareDate);
  const outstanding = countAt(to);
  const weighted = rows.reduce((n,row) => n + countAt(row.period),0)/rows.length;
  const transactions = state.common.orders.filter(o => o.result && o.terms.settle >= from && o.terms.settle <= to &&
    (group || o.terms.issuer === (parentOnly ? 2 : 1)));
  return structuredClone({
    common: { access:state.access.filter(x=>x.month>=from&&x.month<=to&&(group||x.issuer===(parentOnly?2:1))), outstanding, weighted, eps: (net-preferred)/weighted, endingEps: (net-preferred)/outstanding,
      tbvps: commonEquity/outstanding, transactions },
    instruments, commonEquity, availableToCommon:net-preferred,preferred,
    distributions: {
      declared:dividends, special:declared.reduce((v,o) => v+(o.mandate.command.action === 'special' ? o.amount : 0),0),
      paid:orders.reduce((v,o) => v+(o.paid !== null && o.paid >= from && o.paid <= to ? o.amount : 0),0),
      dps:declared.reduce((n,o)=>n+o.amount/shares(o.mandate)/dividendScale(state, scope === 'bank', o.mandate.since, shareDate),0),
      retained:net-dividends-preferred, payout:net > preferred ? dividends/(net-preferred) : null,
    },
    scope, from, to, span, months: rows.length, partial, since: to >= since ? since : null,
    supervision: group || parentOnly ? state.closes[to]?.parent?.review ?? null : null,
    balance, income, comprehensiveIncome: income.totals.comprehensiveIncome, equity, measures,
    cashFlow: { opening, netIncome: income.totals.netIncome, operating, investing, financing, closing, detail: flows },
    returns, schedules: schedulesForPeriod,
    parent: parentOnly ? parentSchedule(catalog, ledger, from, to, bank, state) : null,
    parentFiled: parentOnly && calendar.isQuarterEnd(end) ? parentSchedule(catalog, ledger, Math.max(since, to-offset), to, bank, state) : null,
    // Filed income runs from January (or the first month of this issuer).
    filed: filing ? schedules(state,catalog, group ? companyLedger(bank, state, fileFrom, to, since) : ledger,
      state.closes.slice(fileFrom, to+1), group, true,combined) : null,
  });
}

/** A subsidiary has no results before formation. Retain the actual short
 * first span, including its opening zero and signed cash classification. */
export function entityStatements(c: Catalog, calendar: Calendar, s: GameState, id:number,
  span:NonNullable<ReportRequest['span']>|'trailing'='month', to=openPeriod(s.bank.ledger)-1) {
  const x = s.entityBooks?.children.find(v=>v.id===id);
  if (!x || !Number.isSafeInteger(to) || to<x.since || to>=openPeriod(x.ledger)) throw Error('Missing entity close');
  const offset = calendar.monthOfYear(monthIndex(to))-1;
  const start = span==='trailing' ? to-MONTHS_PER_YEAR+1 : span==='month'?to:
    span==='quarter'?to-offset%MONTHS_PER_QUARTER:to-offset;
  const from = Math.max(start,x.since);
  const flows = emptyFlows();
  const rows = [];
  for (let m=from;m<=to;m++) {
    const row = details(x,m);
    include(flows,row.flows);
    rows.push(row);
  }
  const balance = balanceSheet(c.chart,x.ledger,to);
  const income = incomeStatement(c.chart,x.ledger,from,to);
  const equity = equityRollForward(c.chart,x.ledger,from,to);
  const cash = (m:number)=>Number(periodRecord(x.ledger,m).closing[leafOf(c.chart,c.roles.cash)]);
  const operating = income.totals.netIncome + sum(flows.adjustments);
  const investing = sum(flows.investing), financing = sum(flows.financing);
  if (cash(from-1)+operating+investing+financing!==cash(to) ||
    rows.reduce((v,r)=>v+r.tax.current+r.tax.deferred,0)!==income.totals.incomeTax ||
    balance.totalAssets!==balance.totalLiabilities+balance.totalEquity) throw Error('Entity statement mismatch');
  return structuredClone({id,owner:x.owner,kind:x.kind,scope:x.scope,since:x.since,span,from,to,
    rows,balance,income,equity,cashFlow:{opening:cash(from-1),operating,investing,financing,closing:cash(to),detail:flows}});
}
