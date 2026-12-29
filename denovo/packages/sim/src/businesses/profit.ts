import { issuingDesk } from './card-desks';
import {team} from './capital-markets';
import {servicesBills,servicesCharge,servicesClaim,servicesExpense} from './data-services';
import {netCapitalOf,type Position} from './capital-markets-book';
import {bankingLine,insurerLine,merchantLines,processingLine} from '@denovo/config';
import {insurerTeam} from './insurer';
import {statutoryAt} from './insurer-capital';
import {communityLines} from '@denovo/config';
import {agreement,team as communityTeam,type Close as CommunityClose} from './community';
import {carried,life} from './community-book';
import {commissions} from './books';
import {custodian,dealerExpense} from './brokerage-books';
import {performing} from './lease-book';
import {equipmentLines} from '@denovo/config';
import {programs} from './sba-economics';
import {servicingNet} from './servicing';
import { allocationOrder, STAFFED_FUNCTIONS, type AllocationOrder } from '@denovo/config';
import { isBalanceSheetClass, naturalSign } from '../accounting/coa';
import { periodRecord, openPeriod, type PeriodRecord } from '../accounting/ledger';
import { incomeTotals } from '../accounting/selectors';
import { loanTotals } from '../kernels/loan-kernels';
import type { Catalog } from '../bank/catalog';
import { parentCatalog } from '../corporate/books';
import { roundHalfAway as round } from '../core/money';
import type { GameState } from '../game/state';
import type { DecisionPatch, ValidationResult } from '../game/decisions';
import { COST_PARTS } from '../game/operations';
import { ANOTHER_MONTH, NOT_FILLED_IN, refused } from './refusals';
import type { closingMatch } from './transfer';

export type Method = AllocationOrder['method'];
const flows = [
  'interestIncome',
  'interestExpense',
  'noninterestIncome',
  'securitiesGains',
  'provision',
  'noninterestExpense',
  'incomeTax',
  'oci',
] as const;
const drivers = ['accounts', 'transactions', 'fte', 'originations', 'space', 'overhead', 'platform'] as const;
type Driver = (typeof drivers)[number];
export function fact(line: string, product = '', segment = '', entity = 1) {
  return {
    entity,
    line,
    product,
    segment,
    interestIncome: 0,
    interestExpense: 0,
    noninterestIncome: 0,
    securitiesGains: 0,
    provision: 0,
    noninterestExpense: 0,
    incomeTax: 0,
    oci: 0,
    cash: 0,
    balance: 0,
    months: 0,
    ftp: 0,
    rwa: 0,
    deduction: 0,
    operational: 0,
    capital: 0,
    expected: 0,
    accounts: 0,
    transactions: 0,
    fte: 0,
    originations: 0,
    space: 0,
    payout: 0,
    platform: 0,
    driver: null as Driver | null,
  };
}
export type Fact = ReturnType<typeof fact>;
export interface Management {
  method: Method;
  pending: AllocationOrder | null;
  history: Archive[];
}
export interface Close {
  month: number;
  target: number;
  method: Method;
  rows: Fact[];
}
// The filing already carries each close. Keep just the dimension keys
// and nonzero amounts in a sparse numeric tape. Vintage detail is a
// current exposure drill-down, never a second historical loan book.
const fields = [
  ...flows,
  'cash',
  'balance',
  'months',
  'ftp',
  'rwa',
  'accounts',
  'transactions',
  'fte',
  'originations',
  'payout',
  'platform',
] as const;
const scale = (k: (typeof fields)[number]) =>
  ['months', 'accounts', 'fte', 'transactions', 'space'].includes(k) ? 1000 : 1;
type Archive = Pick<Close, 'month' | 'target' | 'method'> & { keys: string[]; data: Float64Array; merchantLoss?:{i:number;value:number}[]; ndfiLoss?: number; production?: {i:number;value:number}[];deductions?: {i:number;value:number}[] };
function pack({ month, target, method, rows }: Close): Archive {
  const data: number[] = [];
  const keys = rows.map((f, i) => {
    for (const [j, k] of fields.entries()) if (f[k]) data.push(i * fields.length + j, round(f[k] * scale(k)));
    return [f.entity, f.line, f.product, f.segment, f.driver].join('/');
  });
  const merchantLoss=rows.flatMap((f,i)=>f.expected&&merchantLines.includes(f.line)?[{i,value:f.expected}]:[]);
  const ndfiLoss=rows.find(f=>f.product==='ndfi_fund_finance' && f.line==='fund_finance')?.expected;
  const production=rows.flatMap((f,i)=>f.line==='sba'&&f.product==='sba_7a'&&f.originations?[{i,value:f.expected}]:[]);
  const deductions=rows.flatMap((f,i)=>f.deduction?[{i,value:f.deduction}]:[]);
  return { month, target, method, keys, data: Float64Array.from(data),...(merchantLoss.length?{merchantLoss}:{}),...(ndfiLoss?{ndfiLoss}:{}),...(production.length?{production}:{}),...(deductions.length?{deductions}:{}) };
}
function headcount(c:Catalog,s:GameState,id:number,seats:number){
 const terms=s.businesses.cases.find(b=>b.id===id)?.terms;
 return team(c,terms?.route.mode==='partner',seats,terms?.line).reduce((n,x)=>n+x,0);
}
/** Broker-dealers hold the larger of the economic charge and what their net capital rule takes. An insurer holds what its state requires (20 §5.3), and nothing beside it. */
const STATUTORY=['brokerDealer',bankingLine,insurerLine];
const statutory=(c:Catalog,book:readonly Position[])=>{const n=netCapitalOf(c,0,book);return n.required+n.haircut;};
/** A community development desk on its own row: what it holds, its people and its weight. Expected losses are a memo on what it paid out. */
function fillCommunity(c:Catalog,s:GameState,f:Fact,id:number,h:CommunityClose){
 f.balance=h.stock;f.rwa=h.rwa;f.platform=h.cost;f.originations=h.lent+h.drawn;f.transactions=h.failed?0:h.deals.length;
 f.fte=h.seats&&h.evidence.reason!=='runoff'?communityTeam(c.config.community,agreement(s,id).route.mode==='partner',h.seats).reduce((n,x)=>n+x,0):0;
 f.months=life(c.config.community,h.book,h.month);
}
function derive(c: Catalog, rows: Fact[], target: number) {
  for (const f of rows) {
    f.space = f.fte * c.config.operations.headquarters.squareFeetPerSeat;
    const feeBusiness =
      f.product==='ndfi_fund_finance'||f.product==='abl'||f.product==='ndfi_warehouse' || f.product === 'debit' || f.product === 'boxes' || (f.entity > 0 && f.line !== insurerLine && f.product.startsWith('business.') && f.platform > 0);
    f.operational = feeBusiness
      ? round(Math.max(0, f.noninterestIncome + (equipmentLines.includes(f.line)||f.product==='ndfi_fund_finance'||f.product==='abl'||f.product==='ndfi_warehouse' ? f.interestIncome : 0)) * 12 * c.config.profit.operationalShare)
      : 0;
    f.capital = STATUTORY.includes(f.line)?Math.max(round(f.rwa*target),f.deduction)+f.operational:
      round(f.rwa * target) + f.operational + f.deduction;
    // Twelve-month through-cycle loss on production. Memo only.
    if((f.product==='abl'&&f.line==='abl')||(f.product==='ndfi_warehouse'&&f.line==='warehouse_lending'))
      f.expected=round(f.balance*(c.loans.find(p=>p.id===f.product)?.credit.ttcNco??0)/12);
    else if(f.line==='brokerDealer'&&f.product.startsWith('business.'))
      f.expected=round(f.originations*c.config.dealer.loss);
    else if(communityLines.includes(f.line)&&f.product.startsWith('business.'))
      f.expected=round(f.originations*c.config.community.loan.failure*c.config.community.loan.severity);
    else if(equipmentLines.includes(f.line)&&f.product.startsWith('business.'))
      f.expected=round(f.originations*(c.loans.find(p=>p.id==='equipment_lease')?.credit.ttcNco??0));
    else if((f.line==='ownCards'&&f.product.startsWith('credit_card_'))||(f.line==='networking'&&f.product==='securities_based'))
      f.expected=round(f.balance*(c.loans.find(p=>p.id===f.product)?.credit.ttcNco??0)/12);
    else if (f.originations && f.line!=='fund_finance' && !(f.line==='sba'&&f.product==='sba_7a'))
      f.expected = round(f.originations * (c.loans.find((p) => p.id === f.product)?.credit.ttcNco ?? 0));
  }
  return rows;
}
export function unpack(c: Catalog, { keys, data, target,deductions,production,ndfiLoss,merchantLoss }: Archive) {
  const rows = keys.map((key) => {
    const [entity, line, product, segment, driver, ...extra] = key.split('/');
    if (
      !line ||
      extra.length ||
      !Number.isSafeInteger(Number(entity)) ||
      String(Number(entity)) !== entity ||
      driver === undefined
    )
      throw Error('Invalid management key');
    const r = fact(line, product, segment, Number(entity));
    r.driver = (driver as Driver) || null;
    return r;
  });
  for(const {i,value} of merchantLoss??[]){
    const f=rows[i];
    if(!f||!merchantLines.includes(f.line)||f.expected||!Number.isSafeInteger(value)||value<=0)throw Error('Invalid merchant loss');
    f.expected=value;
  }
  if(ndfiLoss!==undefined){
    const f=rows.find(f=>f.product==='ndfi_fund_finance' && f.line==='fund_finance');
    if(!f||!Number.isSafeInteger(ndfiLoss)||ndfiLoss<=0)throw Error('Invalid NDFI loss');
    f.expected=ndfiLoss;
  }
  for(const {i,value} of production??[]){
    const f=rows[i];
    if(!f||!(f.line==='sba'&&f.product==='sba_7a')||f.expected||!Number.isSafeInteger(value)||value<0)throw Error('Invalid 7(a) production');
    f.expected=value;
  }
  for(const {i,value} of deductions??[]){
    const f=rows[i];
    if(!f||!['servicing',...STATUTORY].includes(f.line)||f.deduction||!Number.isSafeInteger(value)||value<=0)throw Error('Invalid servicing deduction');
    f.deduction=value;
  }
  let prior = -1;
  for (let i = 0; i < data.length; i += 2) {
    const index = Number(data[i]),
      k = fields[index % fields.length],
      r = rows[Math.floor(index / fields.length)];
    if (!k || !r || index <= prior || !Number.isSafeInteger(data[i + 1]))
      throw Error('Invalid management measure');
    r[k] = Number(data[i + 1]) / scale(k);
    prior = index;
  }
  return derive(c, rows, target);
}
export function submitAllocation(s: GameState, p: DecisionPatch): ValidationResult | null {
  if (p.allocation === undefined) return null;
  const order = allocationOrder.safeParse(p.allocation);
  if (!order.success) return refused('business.allocation', NOT_FILLED_IN);
  if (order.data.month !== s.meta.monthIndex) return refused('business.allocation', ANOTHER_MONTH);
  if (s.management.pending) return refused('business.allocation', 'A way of sharing overhead is signed for this month already. Withdraw it to sign another.');
  s.management = { ...s.management, pending: order.data };
  return null;
}
export function lockAllocation(s: GameState) {
  const m = s.management;
  if (!m.pending) return;
  const { method, month } = m.pending;
  s.changes.push({
    month,
    area: 'corporate',
    mode: 'manual',
    kind: 'action',
    control: 'business.allocation',
    from: m.method,
    to: method,
    unit: 'text',
  });
  m.method = method;
  m.pending = null;
}
// Round cumulative shares so the last active recipient gets only its exact remainder.
export function split(amount: number, weights: number[]) {
  const total = weights.reduce((n, w) => n + w, 0);
  if (!total) return weights.map(() => 0);
  let sum = 0,
    prior = 0;
  return weights.map((w) => {
    sum += w;
    const next = sum === total ? amount : round(amount * (sum / total));
    const share = next - prior;
    prior = next;
    return share;
  });
}
function loanLine(id: string, family: string) {
  if (id === 'auto_indirect') return 'indirect';
  if (id === 'municipal_loans') return 'public';
  return family === 'residential'
    ? 'portfolio'
    : family === 'ag'
      ? 'agriculture'
      : family === 'cre'
        ? 'commercial'
        : family;
}
const depositLine = (id: string) =>
  id === 'commercial' || id === 'smallBusiness'
    ? 'businessDeposits'
    : id === 'publicFunds'
      ? 'public'
      : id === 'wholesale'
        ? 'alm'
        : 'consumerDeposits';
function exposureOf(s:GameState,id:number){
 const route=s.businesses.cases.find(x=>x.id===id)?.terms.route;
 return route?.mode==='build'?route.platformCents:0;
}
function attachService(s: GameState, rows: Fact[], month: number) {
  for (const d of s.entityBooks?.services?.desks ?? []) {
    const h = d.history.at(-1);
    if (!h || h.month !== month) continue;
    const row = rows.find((r) => r.product === 'business.' + d.id);
    if (!row) throw Error('Missing funded line');
    row.transactions = h.merchant?.transactions??h.program?.transactions??h.interbank?.transactions??h.wealth?.broker?.trades??h.done;
    if(h.merchant)row.expected=h.merchant.expected;
    row.accounts = h.program?0:h.agency?.accounts??h.trust?.accounts??h.wealth?.accounts??h.stock;
    row.payout = h.program?h.program.distribution+h.program.processor:h.payout;
    row.fte = h.team.managers + h.team.producers + h.team.support;
    row.platform = h.fixed ? 1 : 0;

    if (h.shared && d.bank) {
      row.noninterestExpense -= h.shared;
      rows.push({ ...fact('shared', 'platform'), driver: 'platform', noninterestExpense: h.shared });
    }
  }
}
function addRecord(c: Catalog, r: PeriodRecord, f: Fact) {
  const t = incomeTotals(c.chart, r.activity);
  for (const k of flows) f[k] = k === 'oci' ? t.otherComprehensiveIncome : t[k];
}
function check(c: Catalog, r: PeriodRecord, rows: Fact[]) {
  const t = fact('');
  addRecord(c, r, t);
  for (const k of flows)
    if (rows.reduce((v, row) => v + row[k], 0) !== t[k]) throw Error('Unreconciled ' + k + ' at ' + r.period);
  if (rows.reduce((v, row) => v + row.ftp, 0) !== 0) throw Error('Unmatched FTP');
}
function named(s: GameState, id: number) {
  return s.businesses.cases.find((b) => b.id === id)?.terms.line ?? 'legacy';
}
export function capture(
  c: Catalog,
  s: GameState,
  month: number,
  match: ReturnType<typeof closingMatch>,
  archive: boolean,
) {
  const { bank: b } = s,
    ledger = b.ledger,
    book = b.loans;
  const decisions = s.decisions ?? s.settings,
    target = decisions.capitalTargets.cet1;
  const rows: Fact[] = [];
  const map = new Map<string, Fact>();
  function row(line: string, product = '', segment = '') {
    const key = line + '/' + product + '/' + segment;
    let f = map.get(key);
    if (!f) {
      f = fact(line, product, segment);
      map.set(key, f);
      rows.push(f);
    }
    return f;
  }
  const alm = row('alm'),
    legacy = row('legacy');
  const balances = new Float64Array(c.loans.length);
  loanTotals(book.grid, balances, new Float64Array(balances.length));
  const loans = new Map<string, Fact>();
  const families = c.families.map((): Fact[] => []);
  c.loans.forEach((p, i) => {
    const l = match.loans[i];
    if (!l) return;
    const f = fact(book.grid.ndfi?.product===i?'fund_finance':book.grid.abl?.product===i?'abl':book.grid.warehouse?.product===i?'warehouse_lending':book.grid.interbank?.product===i?'correspondent_banking':book.grid.securedLine?.product===i?'networking':book.grid.issuing?.[i]?'ownCards':s.entityBooks?.sba&&programs.includes(p.id)?'sba':loanLine(p.id, p.family), p.id, p.segment);
    rows.push(f);
    loans.set(p.id, f);
    families[Number(c.loanFamily[i])]?.push(f);
    f.balance = book.grid.interbank?.product===i?book.grid.interbank.balance:Number(balances[i])+(book.matched?.products[i]?.face??0);
    f.provision = Number(book.provision[i]);
    f.originations = Number(book.flows.originated[i]);
    if(book.grid.ndfi?.product===i){
      const x=s.entityBooks?.services?.desks.findLast(d=>d.pool==='ndfi'&&d.history.length)?.history.at(-1)?.ndfi;
      if(!x)throw Error('Missing collateral register');
      f.expected=x.expected;
      f.originations=x.draw;
      f.balance=x.balance;
      l.amount=x.performing;
      l.months=l.amount;
      l.charge=l.amount*match.curve(1);
    }
    if(book.grid.abl?.product===i){
      const x=s.entityBooks?.services?.desks.findLast(d=>d.pool==='abl'&&d.history.length)?.history.at(-1)?.abl;
      if(!x)throw Error('Missing collateral register');
      f.originations=x.draw;
      f.balance=x.balance;
      l.amount=x.performing;
      l.months=l.amount;
      l.charge=l.amount*match.curve(1);
    }
    if(book.grid.warehouse?.product===i){
      const x=s.entityBooks?.services?.desks.findLast(d=>d.pool==='warehouse'&&d.history.length)?.history.at(-1)?.warehouse;
      if(!x)throw Error('Missing collateral register');
      f.originations=x.draw;
      f.balance=x.balance;
      l.amount=x.performing;
      l.months=l.amount;
      l.charge=l.amount*match.curve(1);
    }
    if(book.grid.interbank?.product===i){
      f.originations=s.entityBooks?.services?.desks.findLast(d=>d.pool==='correspondent')?.history.at(-1)?.interbank?.draw??0;
      l.amount=book.grid.interbank.positions.reduce((n,r)=>n+(r.performing?r.amount:0),0);
      l.months=l.amount;
      l.charge=l.amount*match.curve(1);
    }
    const sales = book.sales.month;
    f.noninterestExpense = Number(sales.guaranteeFees[i]);
    f.noninterestIncome = Number(sales.servicingFees[i]) + Number(sales.gain[i]) - Number(sales.marked[i]);
    f.ftp = -round(l.charge / 12);
    f.months = l.amount ? l.months / l.amount : 0;
  });
  for (const item of b.capital?.items ?? []) {
    const [kind, id] = item.id.split(':');
    const f = id && ['loan', 'pastDue', 'sale', 'commitment'].includes(kind ?? '') ? loans.get(id) : null;
    if(id==='equipment_lease'&&book.equipment)alm.rwa+=item.exposure*item.weight;
    else (f ?? alm).rwa += item.exposure * item.weight;
  }
  const deposits = new Map<string, Fact[]>();
  c.deposits.forEach((p, i) => {
    const list: Fact[] = [];
    deposits.set(p.id, list);
    c.depositSegments.forEach((seg, j) => {
      // Final withdrawal still has half a month's expense and the next
      // close pays the accrued interest to the former depositor.
      const platform=b.deposits.programs?.[p.id]?s.entityBooks?.services?.desks.findLast(d=>
        d.history.at(-1)?.program&&s.businesses.cases.some(t=>t.id===d.id&&(t.terms.line==='hsa_custodian')===(p.id==='hsa'))):undefined;
      const cell = match.deposits[i]?.[j] ?? (platform&&p.segments.includes(seg.id)&&
        (b.deposits.interest[i]||b.deposits.outflow[i]||platform.history.at(-1)?.program?.paidInterest)?{amount:0,months:1,ftp:0}:undefined)?? (p.source==='correspondent'&&seg.id==='wholesale'&&
        (b.deposits.interest[i]||b.deposits.outflow[i])?{amount:0,months:1,ftp:0}:undefined) ?? (p.id==='sweep_brokerage' && seg.id==='wholesale' &&
        (b.deposits.interest[i]||s.entityBooks?.services?.desks.some(d=>d.brokerage&&(d.history.at(-2)?.custody?.expense||d.history.at(-2)?.dealerExpense)))
        ? {amount:0,months:1,ftp:0} : undefined);
      if (!cell) return;
      const f = fact(platform?named(s,platform.id):p.source==='correspondent'?'correspondent_banking':b.deposits.sweepUninsured!==undefined&&p.id==='sweep_brokerage'?'networking':p.id === 'public_funds' ? 'public' : depositLine(seg.id), p.id, seg.id);
      rows.push(f);
      f.balance = cell.amount;
      f.ftp = cell.ftp;
      f.months = cell.months;
      f.accounts = platform?platform.history.at(-1)?.program?.stock??0:f.balance / (100 * seg.averageBalance * s.staff.prices);
      list.push(f);
    });
  });
  const household = row('consumerDeposits', 'debit');
  household.transactions = b.fees.purchases;
  const products = new Map<string, Fact>();
  for(const mandate of s.businesses.cases)if(mandate.terms.wealth?.dealer&&mandate.filed===month)
    products.set('business.'+mandate.id,row('brokerDealer','filing.'+mandate.id));
  for(const mandate of s.businesses.cases)if(mandate.terms.trust&&(mandate.filed===month||mandate.officer!==undefined)&&!s.entityBooks?.services?.desks.some(d=>d.id===mandate.id))
    products.set('business.'+mandate.id,row('trust','business.'+mandate.id));
  for (const d of s.entityBooks?.services?.desks ?? [])
    if (d.bank) {
      const f=row(named(s,d.id),'business.'+d.id);
      products.set(f.product,f);
      const close=d.history.at(-1);
      if(close?.merchant){
        f.balance=close.merchant.restricted;
        f.rwa=f.balance*c.config.capital.riskWeights.otherAssets;
        alm.rwa-=f.rwa;
      }
      if(close?.interbank){
        const x=close.interbank;
        const dep=deposits.get('correspondent_due_to')?.[0];
        if(dep)dep.accounts=0;
        const cash=x.received-x.withdrawn-x.paidExpense+x.recovered;
        f.cash+=cash;alm.cash-=cash;
        const loan=loans.get('loans_to_depositories');
        if(loan){
          loan.interestIncome+=x.interest;
          f.interestIncome-=x.interest;
          const credit=x.paid-x.draw+x.loanCash+x.recovered;
          f.cash-=credit;loan.cash+=credit;
        }
        if(dep){
          const funding=x.received-x.withdrawn-x.paidExpense;
          f.cash-=funding;dep.cash+=funding;
        }
        f.balance=x.dueFrom;
        f.rwa=(x.dueFrom+x.loanDue+x.placementDue)*c.config.correspondent.weight;alm.rwa-=f.rwa;
        f.ftp=-round(x.dueFrom*match.curve(1)/12);
      }
      if(close?.custody){
        const x=close.custody,prior=d.history.at(-2)?.custody;
        const dep=deposits.get('sweep_brokerage')?.find(r=>r.segment==='wholesale');
        const loan=loans.get('securities_based');
        if(dep)dep.accounts=0;
        // Attribute the principal and last month's interest even on final withdrawal.
        const cash=x.sweep-(prior?.sweep??0)-(prior?.expense??0);
        if(dep){dep.cash+=cash;alm.cash-=cash;}
        if(loan){
          const net=x.paid+x.cured+x.recovered+x.liquidated+(prior?.interest??0)-x.originated;
          loan.cash+=net;alm.cash-=net;
        }
      }
      const issued=d.history.at(-1)?.issuing;
      if(issued&&d===issuingDesk(s.entityBooks?.services?.desks)){
        for(const credit of issued.books){
          const product=loans.get(credit.id);
          if(!product)throw Error('Unmapped card');
          const i=c.loans.findIndex(x=>x.id===credit.id);
          const cash=credit.payments+credit.recovered+Number(book.curedInterest[i])+
            (d.history.at(-2)?.issuing?.books.find(x=>x.id===credit.id)?.accrued??0)-credit.qualifying;
          product.cash+=cash;alm.cash-=cash;
        }
      }
      const card=d.history.at(-1)?.cards;
      const trust=d.history.at(-1)?.agency??d.history.at(-1)?.trust??d.history.at(-1)?.wealth;
      if(card||trust){
        f.balance=trust?.claim??card?.receivable??0;
        f.rwa=f.balance*c.config.capital.riskWeights.otherAssets;
        alm.rwa-=f.rwa;
        f.ftp=-round(f.balance*match.curve(1)/12);
      }
      const t=d.history.at(-1)?.treasury;
      if(t){
        const dda=deposits.get('dda_business')?.find(r=>r.segment==='commercial');
        const amount=Math.min(dda?.balance??0,t.retained);
        // Only ordinary relationship money can be assigned. Use its
        // behavioral life even when hot money shares this product.
        const j=c.depositSegments.findIndex(x=>x.id==='commercial');
        const life=Math.min(c.config.rateRisk.nonMaturity.longestMonths,Math.max(1,12*Number(decisions.depositAssumptions.lifeYears[j])));
        const ftp=round(amount*(match.curve(life)+c.config.profit.stability*(1-1/life)-c.config.profit.optionDeposit)/12);
        if(dda){dda.balance-=amount;dda.ftp-=ftp;}
        f.balance=amount+t.repo;
        f.months=f.balance?(amount*life+t.repo)/f.balance:0;
        f.ftp=ftp+round(t.repo*match.overnight/12);
      }
    }
  for(const d of s.entityBooks?.services?.desks??[])if(!d.bank&&(d.history.at(-1)?.dealer||(d.history.at(-1)?.agency??d.history.at(-1)?.wealth)?.inputs.media))
    products.set('business.'+d.id,row(named(s,d.id),'referrals.'+d.id));
  if(s.entityBooks?.boxes){
    const f=row('boxes','boxes');
    f.accounts=s.entityBooks.boxes.reduce((v,b)=>v+b.occupied,0);
    products.set('boxes',f);
  }
  for(const d of s.entityBooks?.syndications??[]){
    const f=row(named(s,d.id),'business.'+d.id),h=d.history.at(-1);
    products.set(f.product,f);
    if(!h||h.month!==month)continue;
    // The piece kept, its provision and its capital stay with the loan product. The desk has fees and costs.
    f.transactions=h.led.length+h.rows.length;
    f.fte=h.seats;
    f.payout=h.partner;f.platform=h.cost;
  }
  for(const d of s.entityBooks?.underwriters??[]){
    if(s.entityBooks?.children.some(x=>x.scope===d.id))continue;
    const f=row(named(s,d.id),'business.'+d.id),h=d.history.at(-1);
    products.set(f.product,f);
    if(!h||h.month!==month)continue;
    f.transactions=h.placed.length+h.sales.length;
    f.fte=headcount(c,s,d.id,h.seats);
    f.payout=h.payout;f.platform=h.cost;
    f.rwa=h.rwa;alm.rwa-=h.rwa;f.balance=h.inventory;
    f.ftp-=round(h.inventory*match.overnight/12);
  }
  for(const d of s.entityBooks?.communities??[]){
    const h=d.history.at(-1);
    if(s.entityBooks?.children.some(x=>x.scope===d.id)){
      // The bank's capital weighs what its corporation holds one by one: that weight is on the corporation's own row.
      if(h?.month===month&&b.community?.items.some(x=>x.id.startsWith('community:'+d.id+':')))alm.rwa-=h.rwa;
      continue;
    }
    const f=row(named(s,d.id),'business.'+d.id);
    products.set(f.product,f);
    if(!h||h.month!==month)continue;
    fillCommunity(c,s,f,d.id,h);
    alm.rwa-=h.rwa;
    // The right to repay early is charged on loans alone: a share of a fund and a deposit run to their end.
    const live=h.book.filter(x=>!x.late);
    f.ftp-=round((carried(live)*match.curve(f.months)+carried(live,'loan')*c.config.profit.optionLoan)/12);
  }
  // The bank's side of a processor's charge: income for people and platform it shares, and their part of its shared costs.
  for(const d of s.entityBooks?.dataServices??[]){
    const f=row(named(s,d.id),'affiliate.'+d.id),h=d.history.at(-1);
    products.set('business.'+d.id,f);
    if(!h||h.month!==month)continue;
    f.fte=h.input.lent*Number(h.charge>0);
    f.balance=h.owed;f.rwa=h.owed*c.config.capital.riskWeights.otherAssets;alm.rwa-=f.rwa;
  }
  for(const d of s.entityBooks?.swaps??[]){
    const f=row(named(s,d.id),'business.'+d.id),h=d.history.at(-1);
    products.set(f.product,f);
    if(!h||h.month!==month)continue;
    f.transactions=h.flows.length+(h.order?.tickets?.length??0);
    f.fte=named(s,d.id)==='customerSwaps'?h.seats:0;
    f.payout=h.partner;f.platform=h.cost;
    f.rwa=h.rwa;alm.rwa-=h.rwa;f.balance=h.assets+h.margin;
    f.ftp-=round(h.margin*match.overnight/12);
  }
  for(const d of s.entityBooks?.trusts??[]){
    const f=row(named(s,d.id),'business.'+d.id),h=d.history.at(-1);
    products.set(f.product,f);
    if(!h||h.month!==month)continue;
    f.transactions=h.receipts.length+Number(!!h.placed);
    f.fte=named(s,d.id)==='securitization'?h.seats:0;
    f.payout=h.partner;f.platform=h.cost;
    for(const x of b.trustPositions??[])if(x.id===d.id){
      const rights=b.capital?.items.find(i=>i.id==='mortgageServicingRights');
      const share=rights?.grossInvestment?rights.exposure/rights.grossInvestment:1;
      const rwa=x.rwa+x.msr*share*c.config.capital.riskWeights.deferredTaxAssets+x.advances*c.config.capital.riskWeights.otherAssets;
      f.deduction+=round(x.msr*(1-share));
      f.rwa+=rwa;alm.rwa-=rwa;f.balance+=x.balance+x.msr+x.advances;
      f.ftp-=round(((x.balance+x.msr-x.debt)*match.curve(Math.max(1,x.months/2))+x.advances*match.overnight)/12);
    }
  }
  for(const d of s.entityBooks?.leases??[]){
    if(named(s,d.id)!=='equipment'&&d.history.at(-1)?.campaign)
      products.set('business.'+d.id,row('referrals','referrals.'+d.id));
    if(named(s,d.id)==='equipment')products.set('business.'+d.id,row('equipment','business.'+d.id));
  }
  for(const d of s.entityBooks?.sba??[]){
    const f=row('sba','business.'+d.id);
    products.set('business.'+d.id,f);
    const h=d.history.at(-1);
    if(h){
      const product=loans.get('sba_7a');
      if(product&&h.gross){
        // Keep gross originations and mark the retained production's loss
        // once. A sold guarantee changes funding, never expected loss.
        product.originations+=h.sold;
        const loan=c.loans.find(x=>x.id==='sba_7a');
        if(loan?.guarantee){
          product.expected=round(h.exposed*loan.credit.ttcNco/(1-loan.guarantee.share));
        }
      }
      f.fte=s.businesses.cases.find(x=>x.id===d.id)?.terms.route.mode==='partner'?0:h.seats;
      f.transactions = h.files + h.estimatedFiles;
      f.payout = h.partner;
      f.platform=h.cost;f.balance=h.right;f.rwa=h.right*c.config.capital.riskWeights.otherAssets;alm.rwa-=f.rwa;
      f.ftp=-round(h.right*match.curve(c.config.sba.duration*12)/12);
    }
  }
  for(const d of s.entityBooks?.servicing??[]){
    if(s.businesses.cases.find(b=>b.id===d.id)?.terms.line==='servicing')
      products.set('business.'+d.id,row('servicing','business.'+d.id));
  }
  if(s.entityBooks?.sba){
    const f=loans.get('sba_7a'),h=s.entityBooks.sba.at(-1)?.history.at(-1);
    const i=c.loans.findIndex(x=>x.id==='sba_7a');
    if(f&&h){
      const cash=h.collectedInterest+Number(book.curedInterest[i])+Number(book.liquidated[i])+Number(book.recovered[i])+Number(book.flows.scheduled[i])+Number(book.flows.prepaid[i])-Number(book.flows.originated[i])-Number(book.sales.month.guaranteeFees[i]);
      f.cash+=cash;alm.cash-=cash;
    }
  }
  for (const d of s.mortgages ?? []) products.set('business.' + d.id, row('mortgage', 'business.' + d.id));
  const pool = (driver: Driver) => {
    const f = row('shared', driver);
    f.driver = driver;
    return f;
  };
  const expense = (code: string, source: string, tag: string) => {
    if (source === 'staff.paid' && !tag) {
      const f = row('portfolio', 'commission');
      f.payout = s.staff.month.commission;
      return f;
    }
    if (source === 'loans.reviewed' || source === 'loans.diligence') return pool('originations');
    if (source === 'deposits.feesPaid')
      return code === c.roles.cardCosts || tag === 'atmReimbursed' ? household : pool('accounts');
    if (source.startsWith('depositInsurance')) return pool('accounts');

    if (source.startsWith('entity.')) return legacy;
    switch (c.config.opex.lines.find((l) => l.account === code)?.id) {
      case 'salaries':
        return pool('fte');
      case 'premises':
        return pool('space');
      case 'dataProcessing':
        return pool('transactions');
      case 'other':
        return pool('accounts');
      default:
        return pool('overhead');
    }
  };
  // Use the same rounded components as the aggregated operations entry.
  COST_PARTS.forEach((part, i) => {
    const driver: Driver = ['headOffice', 'depreciation', 'offices', 'carrying', 'equipment'].includes(part)
      ? 'space'
      : ['core', 'digital', 'accounts'].includes(part)
        ? 'accounts'
        : part === 'origination'
          ? 'originations'
          : ['people', 'turnover'].includes(part)
            ? 'fte'
            : part === 'backOffice'
              ? 'transactions'
              : 'overhead';
    const amount = Number(s.operations.month[i]);
    if (!amount) return;
    const owner = part === 'atms' ? household : pool(driver);
    owner.noninterestExpense += amount;
  });
  for (let i = ledger.journal.length - 1; i >= 0; i--) {
    const entry = ledger.journal[i];
    if (!entry || entry.period !== month) break;
    if (entry.phase === 'close') continue;
    for (const { account, amount, dims } of entry.lines) {
      const a = c.chart.leaves[account];
      if (!a) throw Error('Unknown posting');
      const code = a.code,
        k = a.class,
        tag = String(dims?.line ?? ''),
        product = String(dims?.product ?? '');
      const service = products.get(tag);
      if (code === c.roles.cash) {
        (service ?? (b.deposits.programs?.[product]?deposits.get(product)?.[0]:undefined) ?? (product==='ndfi_fund_finance'||product==='abl'||product==='ndfi_warehouse'?loans.get(product):undefined) ?? alm).cash += amount;
        continue;
      }
      if (isBalanceSheetClass(k) || (k === 'provision' && (entry.source === 'loans.provision' || entry.source === 'loans.matchedProvision'))) continue;
      if (
        entry.source === 'operations.paid' ||
        entry.source === 'loans.guaranteeFees' ||
        entry.source === 'loans.servicingFees' ||
        (code === c.roles.loanSaleGains && entry.source.includes('heldForSale'))
      )
        continue;
      const value = naturalSign(k) * amount;
      const list = deposits.get(product);
      if (list?.length) {
        // A sole account segment receives the entire signed posting, including
        // the expense after a final sweep withdrawal with zero closing balance.
        if (list.length === 1 && list[0]) {
          list[0][k as (typeof flows)[number]] += value;
          continue;
        }
        const parts = split(value, list.map((f) => f.balance));
        list.forEach((f, j) => {
          f[k as (typeof flows)[number]] += Number(parts[j]);
        });
        continue;
      }
      let f = service ?? loans.get(product);
      if (!f) {
        if (k === 'noninterestExpense') f = expense(code, entry.source, String(dims?.kind ?? tag));
        else if (code === c.roles.serviceCharges)
          f = row(dims?.family === 'business' ? 'businessDeposits' : 'consumerDeposits', 'fees');
        else if (code === c.roles.interchangeIncome) f = household;
        else if (k === 'interestExpense' || k === 'interestIncome' || k === 'securitiesGains' || k === 'oci')
          f = alm;
        else if (k === 'incomeTax') f = row('tax');
        else f = legacy;
      }
      f[k as (typeof flows)[number]] += value;
    }
  }
  // What tax credits and the losses of funds did to the bank's tax belongs to the desks whose funds brought them, beside the amortization of their cost (20 §5.3).
  // Of a desk that has closed for good, what is still carried stays with the bank's tax.
  for (const { id, expense } of b.tax.credits?.desks ?? []) {
    const holder = products.get('business.' + id);
    if (!holder || !expense || !s.entityBooks?.communities?.some((d) => d.id === id && d.history.at(-1)?.month === month)) continue;
    holder.incomeTax += expense;
    row('tax').incomeTax -= expense;
  }
  const dealer=custodian(s,false);
  const sweep=dealer && rows.find(f=>f.line==='networking'&&f.product==='sweep_brokerage');
  if(dealer&&sweep){
    const balance=dealer.history.at(-1)?.dealer?.sweep??0;
    const expense=dealerExpense(c,s);
    const ratio=sweep.balance?balance/sweep.balance:0;
    const part={...fact('brokerDealer','sweep_brokerage',sweep.segment),balance,months:sweep.months,
      interestExpense:expense,ftp:round(ratio*sweep.ftp)};
    const prior=dealer.history.at(-2)?.dealer?.sweep??0;
    part.cash=balance-prior-(dealer.history.at(-2)?.dealerExpense??0);
    alm.cash-=part.cash;
    sweep.accounts=0;
    for(const k of ['balance','interestExpense','ftp'] as const)sweep[k]-=part[k];
    rows.push(part);
  }
  alm.ftp -= rows.reduce((v, f) => v + f.ftp, 0);

  // Rows already arrived in catalog order. Preserve that order within each family.
  for (const [i, group] of families.entries()) {
    assignPeople(group, Number(s.staff.lenders[i]), (f) => f.balance);
  }
  assignPeople(
    rows.filter((f) => f.accounts > 0),
    Number(s.staff.headcount[STAFFED_FUNCTIONS.indexOf('branches')]),
    (f) => f.accounts,
  );
  for (const x of s.entityBooks?.children ?? []) {
    if (x.since > month) continue;
    const f = fact(named(s, x.scope), 'business.' + x.scope, '', x.id);
    addRecord(c, periodRecord(x.ledger, month), f);
    f.cash = cashChange(c, x.ledger, month);
    const desk=s.entityBooks?.services?.desks.find(d=>d.id===x.scope)?.history.at(-1);
    if(desk?.merchant){
      f.balance=desk.merchant.restricted;
      f.rwa=f.balance*c.config.capital.riskWeights.otherAssets;
    }
    const wealth=desk?.agency??desk?.wealth;
    if(wealth){
      // Equity-funded subsidiary. Retain actual financing expense and
      // parent capital treatment, with no fictitious bank funding leg.
      f.balance=wealth.claim+(desk?.dealer?.margin??0);
      if(desk?.dealer){
        f.originations=desk.dealer.draw;
        const q=c.config.dealer;
        const required=Math.max(q.minimum,Math.ceil(desk.dealer.margin*q.debits));
        f.deduction=required+wealth.claim+desk.dealer.pending+Math.ceil(desk.dealer.margin*q.haircut);
      }
      f.rwa=f.balance*c.config.capital.riskWeights.otherAssets;
    }
    const underwriter=s.entityBooks?.underwriters?.find(d=>d.id===x.scope)?.history.at(-1);
    if(underwriter&&underwriter.month===month){
      const h=underwriter;
      f.transactions=h.placed.length+h.sales.length+(h.advised?.length??0);f.fte=headcount(c,s,x.scope,h.seats);
      f.payout=h.payout;f.platform=h.cost;f.balance=h.inventory;f.rwa=h.rwa;
      if(f.line===bankingLine)f.deduction=statutory(c,h.book);
    }
    // An office of the bank's for swaps or securitizations: its people are its own, and its deals stand on the bank's row.
    const office=(s.entityBooks?.swaps?.find(d=>d.id===x.scope)??s.entityBooks?.trusts?.find(d=>d.id===x.scope))?.history.at(-1);
    if(office?.month===month)f.fte=office.seats;
    const community=s.entityBooks?.communities?.find(d=>d.id===x.scope)?.history.at(-1);
    if(community?.month===month)fillCommunity(c,s,f,x.scope,community);
    const closings=s.entityBooks?.titleCompanies?.find(d=>d.id===x.scope)?.history.at(-1);
    if(closings?.month===month){
      // A partner's office pays its own people.
      f.fte=s.businesses.cases.find(b=>b.id===x.scope)?.terms.route.mode!=='partner'&&(closings.live||closings.ending)?closings.seats:0;f.transactions=closings.closed[0]+closings.closed[1];
      f.platform=closings.cost;f.payout=closings.partner;
    }
    const company=statutoryAt(c,s.entityBooks,x.scope,month),insurer=s.entityBooks?.insurers?.find(d=>d.id===x.scope),written=insurer?.history.at(-1);
    if(company){
      f.deduction=company.required;
      if(written?.month===month){
        f.fte=insurerTeam(c,s.businesses.cases.find(b=>b.id===x.scope)?.terms.route.mode==='partner',written.officers,written.seats,written.month>(insurer?.exit??Infinity)).reduce((n,v)=>n+v,0);
        f.platform=written.cost;
      }
      // The agency's own row keeps what the insurer paid it; the group's total does not.
      const {commission}=commissions({pending:[],children:[],insurers:s.entityBooks?.insurers?.filter(d=>d.id===x.scope)??[]},month);
      if(commission)rows.push({...fact('eliminations',f.product,'commissions',0),noninterestIncome:-commission,noninterestExpense:-commission});
    }
    const processor=s.entityBooks?.dataServices?.find(d=>d.id===x.scope)?.history.at(-1);
    if(processor&&processor.month===month){
      const h=processor;
      f.transactions=h.transactions;f.accounts=h.accounts;f.fte=h.book.people+h.cuts;f.platform=h.cost;
      f.balance=h.bills;f.rwa=f.balance*c.config.capital.riskWeights.otherAssets;
    }
    rows.push(f);
    const fee = (x.history.at(-1)?.fee ?? 0) + servicesCharge(s.entityBooks,x.scope,month);
    rows.push({
      ...fact('eliminations', f.product, '', 0),
      noninterestIncome: -periodRecord(x.ledger, month).netIncome - fee,
      noninterestExpense: -fee,
      oci: -f.oci,
    });
  }
  const parent = s.organization.parent;
  if (parent) {
    const f = fact('parent', '', '', 2);
    addRecord(parentCatalog(c), periodRecord(parent.ledger, month), f);
    f.cash = cashChange(parentCatalog(c), parent.ledger, month);
    const bank = periodRecord(ledger, month);
    rows.push(f, {
      ...fact('eliminations', 'parent', '', 0),
      noninterestIncome: -bank.netIncome,
      oci: -bank.otherComprehensiveIncome,
    });
  }
  attachService(s, rows, month);
  for (const d of s.mortgages ?? []) {
    const h = d.history.at(-1);
    const id = s.businesses.cases.find((b) => b.id === d.id)?.terms.mortgage?.product;
    if (!h || h.month !== month || !id) continue;
    const f = row('mortgage', id, h.closingChannel);
    const source = loans.get(id);
    if (!source) throw Error('Missing mortgage product');
    const prior = d.history.at(-2);
    const sold = row('mortgage', id, prior?.closingChannel ?? h.closingChannel);
    const desk = row('mortgage', 'business.' + d.id);
    const cost = h.expense + h.partner;
    desk.noninterestExpense -= cost;
    f.noninterestExpense += h.expense;
    sold.noninterestExpense += h.partner;
    desk.noninterestIncome -= h.tba;
    f.noninterestIncome += h.tba;
    const posted = h.gain - h.marked;
    source.noninterestIncome -= posted;
    sold.noninterestIncome += h.gain;
    f.noninterestIncome -= h.marked;
    source.interestIncome -= h.accrued;
    f.interestIncome += h.accrued;
    const balance = h.basis - h.marked;
    if (balance) {
      const ftp = round((match.overnight * balance) / 12);
      f.balance += balance;
      f.months = 1;
      f.ftp -= ftp;
      source.ftp += ftp;
      const rwa = balance * Number(c.loanRiskWeight[c.loans.findIndex((p) => p.id === id)]);
      source.rwa -= rwa;
      f.rwa += rwa;
    }
    f.originations += h.hfs;
    f.transactions += h.closed + h.bought ? (h.closed + h.bought) / c.config.mortgage.ticket : 0;
    f.fte += h.processors;
    const paid = row('portfolio', 'commission');
    const commission = Math.min(paid.payout, h.commission);
    // The pooled HFS and payroll journals had no channel tag. Move the
    // identified cash components out of Treasury with their related income.
    f.cash-=h.basis+commission;
    sold.cash+=h.cash;
    alm.cash+=h.basis+commission-h.cash;
    paid.payout -= commission;
    paid.noninterestExpense -= commission;
    f.noninterestExpense += commission;
    f.payout += commission;
  }
  for(const d of s.entityBooks?.servicing??[]){
    const h=d.history.at(-1);
    if(!h||h.month!==month)continue;
    const f=rows.find(f=>f.entity>0&&f.product==='business.'+d.id&&f.line.startsWith('servicing'));
    if(!f)throw Error('Missing servicing attribution');
    f.fte=h.seats;
    f.transactions=h.files;
    f.platform=h.cost?1:0;
    f.payout=h.partner;
    f.balance=h.right+h.advances+h.claim;
    const life=Math.max(1,h.life);
    f.months=life;
    const charge=round((h.right*match.curve(life)+h.advances*match.curve(c.config.servicing.delay)+h.claim*match.overnight)/12);
    f.ftp-=charge;
    alm.ftp+=charge;
    const capital=s.bank.capital?.items.find(i=>i.id==='mortgageServicingRights');
    const share=capital?.grossInvestment?capital.exposure/capital.grossInvestment:1;
    f.rwa=(h.advances+h.claim)*c.config.capital.riskWeights.otherAssets+
      h.right*share*c.config.capital.riskWeights.deferredTaxAssets;
    alm.rwa-=f.rwa;
    f.deduction=round(h.right*(1-share));
  }
  for(const d of s.entityBooks?.leases??[]){
    const h=d.history.at(-1);
    if(!h||h.month!==month)continue;
    const f=rows.find(f=>f.entity>0&&f.product==='business.'+d.id&&equipmentLines.includes(f.line));
    if(!f)throw Error('Missing lease attribution');
    f.fte=h.seats+h.support;
    f.platform=h.cost?1:0;
    f.transactions=h.files;
    f.payout=h.commission;
    f.balance=h.stock;
    f.originations=h.opened;
    // Match only the paying rents and their own balloon. Workout and
    // returned assets still carry credit/capital risk on the line.
    let principal=0,weighted=0;
    for(const x of d.cohorts){
      const p=performing(x);
      principal+=p.basis;
      weighted+=x.remaining*(p.basis+p.residual)/2;
    }
    f.months=Math.max(1,weighted/Math.max(1,principal));
    f.rwa=h.stock;
    if(f.entity===1){
      f.rwa+=d.cohorts.reduce((n,x)=>n+Number(x.late[2]),0)*(c.config.capital.riskWeights.pastDue-1);
      const charge=round(principal*(match.curve(f.months)+c.config.profit.optionLoan)/12);
      f.ftp-=charge;
      alm.ftp+=charge;
      alm.rwa-=f.rwa;
    }
  }
  // Fixed precision on nonmonetary activity only. Same inputs on both forecast paths.
  const active: Fact[] = [];
  for (const f of rows) {
    f.rwa = round(f.rwa);
    if (
      f.entity === 1 &&
      loans.has(f.product) &&
      f.line!=='ownCards' && f.line!=='networking' &&
      !f.cash &&
      !f.balance &&
      !f.rwa &&
      !f.originations &&
      !flows.some((k) => f[k])
    )
      continue;
    f.months = round(f.months * 1000) / 1000;
    f.accounts = round(f.accounts * 1000) / 1000;
    f.fte = round(f.fte * 1000) / 1000;
    f.transactions = round(f.transactions * 1000) / 1000;
    active.push(f);
  }
  derive(c, active, target);
  const close = { month, target, method: s.management.method, rows: active };
  if (archive) s.management.history.push(pack(close));
  return close;
}
function cashChange(c: Catalog, ledger: GameState['bank']['ledger'], m: number) {
  const cash = Number(c.chart.leafByCode.get(c.roles.cash));
  return Number(periodRecord(ledger, m).closing[cash]) - Number(periodRecord(ledger, m - 1).closing[cash]);
}
function assignPeople(group: Fact[], count: number, weight: (r: Fact) => number) {
  const base = group.reduce((v, r) => v + weight(r), 0);
  if (base) for (const f of group) f.fte = (count * weight(f)) / base;
}
export const revenue = (r: Fact) =>
  r.interestIncome - r.interestExpense + r.noninterestIncome + r.securitiesGains + r.ftp;
/**
 * What a processor hosts belongs to other banks, runs on the platform its clients pay for and is insured by those banks: its accounts and
 * transactions use nothing of the bank's and weigh nothing in its pools. The people and systems of the bank it does use weigh by themselves.
 */
const hosted = (company: Fact, d: Driver) => company.line === processingLine && (d === 'accounts' || d === 'transactions');
const works = (f: Fact | undefined) => !!f && (f.fte > 0 || f.transactions > 0 || f.accounts > 0 || f.originations > 0 || f.platform > 0);
/**
 * Shares the bank's common costs over its lines, and over every company of the group at work, whoever owns it (9.17.9; the owner's
 * checklist for Stage 34, C5): a company weighs each pool by its own people and work, but for what it hosts for other banks, and the row of its
 * line at the bank carries the share. The company's own row takes none: its books, cash, tax and capital are its own.
 */
export function allocate(rows: Fact[], method: Method) {
  // Own a single copy per sensitivity. Tax and offset allocation finish on it.
  const out = rows.map((f) => ({ ...f, allocated: 0, overhead: 0, taxShare: 0, pretax: 0, net: 0 }));
  const units = out.filter((f) => f.entity === 1 && !['tax', 'legacy', 'shared'].includes(f.line));
  // Keep the shared-cost debit on the bank's distribution row so the
  // offset stays within one return. Use subsidiary activity only as weights.
  const beside = new Map<(typeof out)[number], Fact>();
  for (const company of rows) {
    if (company.entity <= 2 || !company.product.startsWith('business.')) continue;
    const id = company.product.slice('business'.length);
    let carrier = units.find((r) => r.line === company.line && r.product.endsWith(id));
    if (!works(company) && !works(carrier)) continue;
    if (!carrier) {
      carrier = { ...fact(company.line, company.product), allocated: 0, overhead: 0, taxShare: 0, pretax: 0, net: 0 };
      out.push(carrier);
      units.push(carrier);
    }
    beside.set(carrier, company);
  }
  // The bank's desks share one platform, each user counted once: a company is one user of it, whatever its systems cost.
  const weigh = (r: Fact, d: Driver) => (d === 'overhead' ? Math.max(0, method === 'rwa' ? r.rwa : revenue(r)) : r[d]);
  const weight = (r: (typeof out)[number], d: Driver) => {
    const company = beside.get(r);
    return weigh(r, d) + (!company || hosted(company, d) ? 0 : d === 'platform' ? Math.min(1, company.platform) : weigh(company, d));
  };
  for (const pool of out) {
    const d = pool.driver;
    if (!d) continue;
    const shares = split(pool.noninterestExpense, units.map((r) => weight(r, d)));
    shares.forEach((amount, i) => {
      const f = units[i];
      if (!f) return;
      const field = d === 'overhead' ? 'overhead' : 'allocated';
      f[field] += amount;
      pool[field] -= amount;
    });
  }
  const pre = (r: (typeof out)[number]) =>
    revenue(r) - r.provision - r.noninterestExpense - r.allocated - r.overhead;
  const tax = out.find((f) => f.line === 'tax');
  if (tax) {
    const shares = split(
      tax.incomeTax,
      units.map((f) => Math.max(0, pre(f) * Math.sign(tax.incomeTax))),
    );
    shares.forEach((v, i) => {
      const f = units[i];
      if (f) {
        f.taxShare += v;
        tax.taxShare -= v;
      }
    });
  }
  for (const f of out) {
    f.pretax = pre(f);
    f.net = f.pretax - f.incomeTax - f.taxShare;
  }
  return out;
}
export function managementProblem(c: Catalog, s: GameState, packet: boolean, tick: boolean) {
  const m = s.management,
    n = openPeriod(s.bank.ledger);
  if (
    !m ||
    Object.keys(m).length !== 3 ||
    !['revenue', 'rwa'].includes(m.method) ||
    !Array.isArray(m.history) ||
    m.history.length !== (packet ? 0 : n) ||
    (m.pending !== null && (!allocationOrder.safeParse(m.pending).success || m.pending.month !== n))
  )
    return 'Invalid management history';
  for (let i = tick ? Math.max(0, n - 1) : 0; i < m.history.length; i++) {
    const h = m.history[i];
    if (
      !h ||
      Object.keys(h).length !== (h.deductions?6:5)+(h.production?1:0)+(h.ndfiLoss?1:0)+(h.merchantLoss?1:0) ||
      (h.merchantLoss!==undefined&&(!Array.isArray(h.merchantLoss)||!h.merchantLoss.length)) ||
      (h.production!==undefined&&(!Array.isArray(h.production)||h.production.length!==1)) ||
      (h.deductions!==undefined&&(!Array.isArray(h.deductions)||!h.deductions.length)) ||
      h.month !== i ||
      !Number.isFinite(h.target) ||
      !(h.target >= 0 && h.target <= 1) ||
      !['revenue', 'rwa'].includes(h.method) ||
      !Array.isArray(h.keys) ||
      !(h.data instanceof Float64Array)
    )
      return 'Invalid profitability close';
    const rows = unpack(c, h);
    if(rows.some(f=>f.line==='sba'&&f.product==='sba_7a'&&f.originations>0)!==!!h.production)return 'Missing SBA production';
    const bank = rows.filter((f) => f.entity === 1);
    if (
      !tick &&
      rows.some(
        (f) =>
          !f ||
          typeof f.line !== 'string' ||
          typeof f.product !== 'string' ||
          typeof f.segment !== 'string' ||
          (f.driver !== null && !drivers.includes(f.driver)) ||
          [...flows, 'cash', 'balance', 'originations', 'expected', 'payout', 'ftp', 'capital'].some(
            (k) => !Number.isSafeInteger(f[k as keyof Fact]),
          ) ||
          ![f.rwa, f.accounts, f.fte, f.transactions, f.space, f.months].every(Number.isFinite),
      )
    )
      return 'Invalid attribution';
    const record = periodRecord(s.bank.ledger, i);
    if (i === n - 1 && h.method !== m.method) return 'Allocation election mismatch';
    check(c, record, bank);
    if (!tick) {
      for(const d of s.entityBooks?.leases??[]){
        const a=d.history.find(h=>h.month===i);
        if(!a)continue;
        const owner=s.entityBooks?.children.find(x=>x.scope===d.id)?.id??1;
        const f=rows.find(f=>f.entity===owner&&f.product==='business.'+d.id);
        if(!f||f.balance!==a.stock||f.interestIncome!==a.interest+a.penalty||f.noninterestIncome!==a.gain||
          f.provision!==a.provision||f.originations!==a.opened||f.payout!==a.commission||
          (owner===1&&(f.cash!==a.cash-a.campaign||f.noninterestExpense!==a.cost+a.campaign)))return 'Invalid lease attribution';
      }
      for(const d of s.entityBooks?.underwriters??[]){
        const a=d.history[i-d.paid-1];
        if(!a)continue;
        const own=s.entityBooks?.children.find(x=>x.scope===d.id),f=rows.find(f=>f.entity===(own?.id??1)&&f.product==='business.'+d.id);
        // The commitment that opened the desk was expensed the month before its first close. A subsidiary also pays for an advance.
        const fee=own?.history.find(h=>h.period===i)?.fee??0;
        if(!f||f.deduction!==(f.line===bankingLine?statutory(c,a.book):0)||f.interestIncome!==a.interest||f.noninterestIncome!==a.fee+a.trading||f.balance!==a.inventory||f.payout!==a.payout||
          f.noninterestExpense!==a.cost+a.execution+a.payout+fee||!own&&f.cash!==a.cash-a.cost)return 'Invalid underwriting attribution';
      }
      for(const d of s.entityBooks?.communities??[]){
        const a=d.history.find(h=>h.month===i);
        if(!a)continue;
        const own=s.entityBooks?.children.find(x=>x.scope===d.id),f=rows.find(f=>f.entity===(own?.id??1)&&f.product==='business.'+d.id),w=a.work,paid=own?.history.find(h=>h.period===i);
        if(!f||f.balance!==a.stock||f.interestIncome!==w.loanInterest+w.depositInterest||f.noninterestIncome||f.provision!==a.provision||f.platform!==a.cost||f.originations!==a.lent+a.drawn||
          f.rwa!==round(a.rwa)||f.noninterestExpense!==a.cost+w.impaired+(paid?.fee??0)+(paid?.order?.action==='commit'?paid.order.amount:0)||
          !own&&f.incomeTax!==w.amortized+(s.closes[i]?.bank.tax.credits?.desks.find(x=>x[0]===d.id)?.[1]??0)||
          !own&&f.cash!==w.loanInterest+w.depositInterest+w.principal+w.returned+w.recovered-a.paid-a.drawn-a.lent-a.placed-a.invested)return 'Invalid community development attribution';
      }
      for(const d of s.entityBooks?.titleCompanies??[]){
        const a=d.history[i-d.paid-1],own=s.entityBooks?.children.find(x=>x.scope===d.id),paid=own?.history.find(h=>h.period===i);
        if(!a)continue;
        const f=rows.find(f=>f.entity===own?.id&&f.product==='business.'+d.id);
        if(!f||f.noninterestIncome!==a.income||f.noninterestExpense!==a.cost+a.incurred+(paid?.fee??0)||f.payout!==a.partner||f.platform!==a.cost||f.transactions!==a.closed[0]+a.closed[1]||f.ftp||f.deduction)return 'Invalid title company attribution';
      }
      for(const d of s.entityBooks?.insurers??[]){
        const own=s.entityBooks?.children.find(x=>x.scope===d.id),held=statutoryAt(c,s.entityBooks,d.id,i);
        if(!own||!held)continue;
        const a=d.history.find(h=>h.month===i),paid=own.history.find(h=>h.period===i),f=rows.find(f=>f.entity===own.id&&f.product==='business.'+d.id),books=incomeTotals(c.chart,periodRecord(own.ledger,i).activity);
        // Interest and gains are its bonds' own, and no transfer price stands beside them.
        if(!f||f.deduction!==held.required||f.platform!==(a?.cost??0)||f.noninterestIncome!==(a?.work?.earned??0)-(a?.work?.cession?.cost??0)||f.interestIncome!==books.interestIncome||f.securitiesGains!==books.securitiesGains||f.ftp||
          f.noninterestExpense!==(a?.cost??0)+(a?.estate??0)+(a?.work?a.work.incurred[0]+a.work.incurred[1]+a.work.developed[0]+a.work.developed[1]+a.work.commission+a.work.tax-(a.work.cession?a.work.cession.borne-a.work.cession.lost:0):0)+(paid?.fee??0)+(paid?.order?.action==='commit'?paid.order.amount:0))return 'Invalid insurer attribution';
      }
      for(const d of s.entityBooks?.dataServices??[]){
        const a=d.history[i-d.paid-1];
        if(!a)continue;
        const own=s.entityBooks?.children.find(x=>x.scope===d.id),f=rows.find(f=>f.entity===own?.id&&f.product==='business.'+d.id),shared=rows.find(f=>f.entity===1&&f.product==='affiliate.'+d.id);
        const fee=own?.history.find(h=>h.period===i)?.fee??0;
        if(!f||f.noninterestIncome!==a.gross-a.credit+a.fees||f.noninterestExpense!==a.costs.payroll+a.costs.severance+servicesExpense(s.entityBooks,d.id,i)+fee||f.balance!==a.bills||f.transactions!==a.transactions||
          !shared||shared.noninterestIncome!==a.charge-a.struck||shared.fte!==a.input.lent*Number(a.charge>0)||shared.cash!==a.settled||shared.balance!==servicesClaim(s.entityBooks,d.id,i))return 'Invalid processing attribution';
      }
      for(const d of s.entityBooks?.sba??[]){
        const a=d.history[i-d.paid-1];
        if(!a)continue;
        const f=rows.find(f=>f.entity===1&&f.product==='business.'+d.id);
        if(!f||f.noninterestIncome!==a.gain+a.servicing-a.amortization||f.payout!==a.partner||f.balance!==a.right||f.noninterestExpense!==a.cost)
          return 'Invalid SBA attribution';
      }
      for(const d of s.entityBooks?.servicing??[]){
        const a=d.history[i-d.paid-1];
        if(!a)continue;
        const f=rows.find(f=>f.entity>0&&f.product==='business.'+d.id);
        if(!f||f.noninterestIncome!==servicingNet(a)||f.payout!==a.partner||
           f.balance!==a.right+a.claim+a.advances||f.noninterestExpense!==a.cost+(s.entityBooks?.children.find(x=>x.scope===d.id)?.history.find(x=>x.period===i)?.fee??0))
          return 'Invalid servicing attribution';
      }
      for (const d of s.entityBooks?.services?.desks ?? []) {
        const h = d.history[i - d.paid - 1];
        if (!h) continue;
        const service = rows.find((f) => f.entity > 0 && f.product === 'business.' + d.id);
        if (!service || service.noninterestIncome !== (h.treasury?.collected??h.revenue) || service.payout !== (h.program?h.program.distribution+h.program.processor:h.payout))
          return 'Invalid desk fees';
        if(h.merchant){
          const x=h.merchant;
          const cost=h.fixed+h.payroll+h.severance+h.termination+h.unitCost+h.step+h.payout+x.cost+(h.handoff?.cost??0)-x.recovered;
          if(service.expected!==x.expected||service.balance!==x.restricted||service.transactions!==x.transactions||
            (d.bank&&(service.noninterestExpense!==cost||service.cash!==x.income-cost-h.shared)))return 'Invalid merchant attribution';
        }
        if(h.program){
          const x=h.program;
          const dep=bank.find(r=>r.line===service.line&&['baas_program','hsa'].includes(r.product));
          const cost=h.payroll+h.severance+h.fixed+h.termination+h.unitCost+h.step+x.cost;
          if(service.noninterestExpense!==cost||service.cash!==x.gross-cost-h.shared||
            (dep?.cash??0)!==x.loads-x.withdrawn-x.payments-x.redemptions-x.paidInterest||
            (dep?.balance??0)!==x.balance||(dep?.interestExpense??0)!==x.interest)
            return 'Invalid program attribution';
        }
        if(h.ndfi&&h.reserves){
          const x=h.ndfi,loan=bank.find(f=>f.product==='ndfi_fund_finance');
          if ((loan?.expected??0)!==x.expected) return 'Invalid NDFI loss';
          if(service.noninterestExpense!==h.payroll+h.severance+h.payout+h.fixed+h.termination+h.unitCost+h.step+x.cost||
             (loan?.interestIncome??0)!==x.interest+x.earned||(loan?.balance??0)!==x.balance||
             (loan?.provision??0)!==h.reserves.provision||(loan?.originations??0)!==x.draw||
             (loan?.cash??0)!==x.paid+x.received+x.fees+x.recovered-x.draw)return 'Invalid ndfi attribution';
        }
        if(h.abl&&h.reserves){
          const x=h.abl,loan=bank.find(f=>f.product==='abl');
          if(service.noninterestExpense!==h.payroll+h.severance+h.payout+h.fixed+h.termination+h.unitCost+h.step+x.cost||
             (loan?.interestIncome??0)!==x.interest+x.earned||(loan?.balance??0)!==x.balance||
             (loan?.provision??0)!==h.reserves.provision||(loan?.originations??0)!==x.draw||
             (loan?.cash??0)!==x.paid+x.received+x.fees+x.recovered-x.draw)return 'Invalid abl attribution';
        }
        if(h.warehouse&&h.reserves){
          const x=h.warehouse,loan=bank.find(f=>f.product==='ndfi_warehouse');
          if((loan?.interestIncome??0)!==x.interest+x.earned||(loan?.balance??0)!==x.balance||
             (loan?.provision??0)!==h.reserves.provision||(loan?.originations??0)!==x.draw||
             (loan?.cash??0)!==x.paid+x.interest+x.fees+x.recovered-x.draw)return 'Invalid warehouse attribution';
        }
        if(h.interbank){
          const x=h.interbank;
          const loan=bank.find(f=>f.product==='loans_to_depositories');
          const dep=bank.find(f=>f.product==='correspondent_due_to');
          if(h.reserves&&((loan?.provision??0)!==h.reserves.provision||(loan?.interestIncome??0)!==x.interest||
            (dep?.interestExpense??0)!==x.expense||service.cash+(loan?.cash??0)+(dep?.cash??0)!==
            -x.mirror.settled-service.noninterestExpense-h.shared))return 'Invalid respondent cash or credit';
          if(service.interestIncome!==x.earned||service.balance!==x.dueFrom||service.provision!==x.written-x.placementRecovered||
            service.noninterestExpense!==h.payroll+h.severance+h.payout+h.fixed+h.termination+h.unitCost+h.step+x.cost)
            return 'Invalid respondent settlement';
        }
        // What stands on the bank's books for a kind of desk is its last one's, as that month found them: one before it is over and has none of it.
        const last=(same:(x:typeof d)=>boolean)=>!s.entityBooks?.services?.desks.some(x=>same(x)&&x.paid>d.paid&&x.paid<h.month);
        if(h.dealer){
          const dep=last(x=>!!x.brokerage&&!x.bank)?bank.find(r=>r.line==='brokerDealer'&&r.product==='sweep_brokerage'):undefined;
          const q=c.config.dealer;
          if((dep?.interestExpense??0)!==h.dealerExpense||(dep?.balance??0)!==h.dealer.sweep||
             service.interestIncome!==h.dealer.interest||service.provision!==h.dealer.charged-h.dealer.recovered||
             service.deduction!==Math.max(q.minimum,Math.ceil(h.dealer.margin*q.debits))+(h.wealth?.claim??0)+h.dealer.pending+Math.ceil(h.dealer.margin*q.haircut))
            return 'Invalid dealer attribution';
        }
        if(h.custody){
          const x=h.custody,own=last(x=>!!x.brokerage&&x.bank);
          const loan=own?bank.find(f=>f.line==='networking'&&f.product==='securities_based'):undefined;
          const deposit=own?bank.find(f=>f.line==='networking'&&f.product==='sweep_brokerage'):undefined;
          if((loan?.balance??0)!==x.debt||(loan?.interestIncome??0)!==x.interest+x.cured||
            (loan?.originations??0)!==x.originated||(loan?.provision??0)!==x.provision||
            (deposit?.balance??0)!==x.sweep||(deposit?.interestExpense??0)!==x.expense)
            return 'Invalid brokerage loan or sweep attribution';
        }
        if(h.agency){
          const x=h.agency;
          const direct=h.payroll+h.severance+h.termination+h.fixed+h.step+h.unitCost+h.payout+x.administration+
            (h.handoff?.cost??0)+(d.bank?x.inputs.media:h.shared);
          const child=s.entityBooks?.children.find(v=>v.scope===d.id);
          if(service.balance!==x.claim||service.accounts!==round(x.accounts*1000)/1000||
            service.noninterestExpense!==direct+(child?.history.find(v=>v.period===i)?.fee??0)||
            (d.bank?service.cash!==x.cash-direct-h.shared:(rows.find(f=>f.product==='referrals.'+d.id)?.noninterestExpense??0)!==x.inputs.media))
            return 'Invalid agency fees, costs or claims';
        }
        if(h.wealth){
          const w=h.wealth;
          const cost=h.payroll+h.severance+h.termination+h.fixed+h.step+h.unitCost+h.payout+
            (h.handoff?.cost??0)+w.oversight+w.referrals+(d.bank?w.inputs.media:h.shared);
          const child=s.entityBooks?.children.find(x=>x.scope===d.id);
          if(service.balance!==w.claim+(h.dealer?.margin??0)||service.accounts!==round(w.accounts*1000)/1000||
            service.noninterestExpense!==cost+(child?.history.find(r=>r.period===i)?.fee??0)||
            (d.bank?service.cash!==w.cash-cost-h.shared:(rows.find(f=>f.product==='referrals.'+d.id)?.noninterestExpense??0)!==w.inputs.media))
            return 'Invalid wealth fees, costs or claims';
        }
        if(h.trust){
          const t=h.trust;
          const direct=h.payroll+h.severance+h.termination+h.fixed+h.step+h.unitCost+h.payout+
            (h.handoff?.cost??0)+t.oversight+t.inputs.media+t.referrals+(d.fiduciary??[]).reduce((n,m)=>n+(m.paid===h.month?exposureOf(s,m.id):0),0);
          if(service.balance!==t.claim||service.cash!==t.cash-direct-h.shared||service.noninterestExpense!==direct)
            return 'Invalid trust claims or spending';
        }
        if(h.issuing){
          const r=h.issuing;
          const cost=h.payroll+h.severance+h.termination+h.fixed+h.step+h.unitCost+(h.handoff?.cost??0)+r.media+r.disclosure+r.cost;
          if(service.noninterestExpense!==cost+r.rewards||service.cash!==h.revenue-cost-h.shared-r.settled)
            return 'Invalid issuing fees or spending';
          if(last(x=>!!x.issuing))for(const credit of r.books){
            const loan=rows.find(x=>x.product===credit.id&&x.line==='ownCards');
            if(!loan||loan.balance!==credit.balance||loan.provision!==credit.provision||
              loan.interestIncome!==credit.interest||loan.originations!==credit.qualifying)return 'Invalid issuing loan';
          }
        }
        if(h.cards){
          const r=h.cards;
          const direct=h.payroll+h.severance+h.termination+h.fixed+h.step+h.unitCost+h.payout+
            (h.handoff?.cost??0)+r.media+r.disclosure+r.review+r.commission;
          if(service.balance!==r.receivable || service.interestIncome || service.interestExpense ||
             service.provision || service.originations || service.noninterestExpense!==direct ||
             service.cash!==r.settled-direct-h.shared)
            return 'Invalid agent compensation, expense or settlement';
        }
      }
      const ids = [0, 1, 2, ...(s.entityBooks?.children ?? []).filter((x) => x.since <= i).map((x) => x.id)];
      if (
        new Set(h.keys).size !== h.keys.length ||
        rows.some(
          (r) =>
            !ids.includes(r.entity) ||
            r.months < 0 ||
            r.accounts < 0 ||
            r.transactions < 0 ||
            r.payout < 0 ||
            r.fte < 0 ||
            r.space < 0 ||
            r.capital < 0 ||
            r.platform < 0,
        )
      )
        return 'Invalid management dimension';
      for (const r of rows) {
        if (r.entity === 1) continue;
        const child=s.entityBooks?.children.find(x=>x.id===r.entity);
        const desk=s.entityBooks?.services?.desks.find(d=>d.id===child?.scope)?.history[i-(child?.committed??i)-1];
        const claim=child&&r.product==='business.'+child.scope?
          desk?.merchant?.restricted??desk?.agency?.claim??(desk?.wealth?desk.wealth.claim+(desk.dealer?.margin??0):undefined)??s.entityBooks?.leases?.find(d=>d.id===child.scope)?.history.find(h=>h.month===i)?.stock??servicesBills(s.entityBooks,child.scope,i):0;
        const dealt=child&&r.product==='business.'+child.scope?s.entityBooks?.underwriters?.find(d=>d.id===child.scope)?.history.find(h=>h.month===i)??
          s.entityBooks?.communities?.find(d=>d.id===child.scope)?.history.find(h=>h.month===i):undefined;
        if (r.driver !== null || r.ftp || r.rwa!==(dealt?round(dealt.rwa):round((claim??0)*c.config.capital.riskWeights.otherAssets)) || (r.provision && !r.entity))
          return 'Unexpected allocation outside bank';
        if (!r.entity) {
          if (
            r.line !== 'eliminations' ||
            r.cash ||
            r.interestExpense ||
            r.interestIncome ||
            r.incomeTax ||
            r.securitiesGains
          )
            return 'Invalid elimination';
          continue;
        }
        const ledger =
          r.entity === 2
            ? s.organization.parent?.ledger
            : s.entityBooks?.children.find((x) => x.id === r.entity)?.ledger;
        if (!ledger || r.cash !== cashChange(r.entity === 2 ? parentCatalog(c) : c, ledger, i))
          return 'Invalid entity cash';
      }
      const parent = s.organization.parent,
        hasParent = parent && i >= (s.organization.entities[1]?.since ?? Infinity);
      const owners = rows.filter((f) => f.entity === 2);
      if (hasParent) check(parentCatalog(c), periodRecord(parent.ledger, i), owners);
      else if (owners.length) return 'Unexpected parent';
      let pickup = hasParent ? record.netIncome : 0,
        oci = hasParent ? record.otherComprehensiveIncome : 0,
        fee = 0;
      const inside = commissions(s.entityBooks, i).commission;
      for (const x of s.entityBooks?.children ?? [])
        if (x.since <= i) {
          const sub = periodRecord(x.ledger, i);
          check(
            c,
            sub,
            rows.filter((r) => r.entity === x.id),
          );
          pickup += sub.netIncome;
          oci += sub.otherComprehensiveIncome;
          fee += (x.history[i - x.since]?.fee ?? 0) + servicesCharge(s.entityBooks,x.scope,i);
        }
      const elim = rows.filter((r) => !r.entity);
      if (
        elim.reduce((v, r) => v + r.noninterestIncome, 0) !== -pickup - fee - inside ||
        elim.reduce((v, r) => v + r.oci, 0) !== -oci ||
        elim.reduce((v, r) => v + r.noninterestExpense, 0) !== -fee - inside
      )
        return 'Invalid management eliminations';
    }
    if (bank.reduce((v, r) => v + r.cash, 0) !== cashChange(c, s.bank.ledger, i))
      return 'Invalid cash attribution';
  }
  return null;
}
