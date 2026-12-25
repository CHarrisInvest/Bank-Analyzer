import type {Desk as SwapDesk} from './swaps';
import type {Desk as UnderwritingDesk} from './capital-markets';
import type {Desk as InsurerDesk} from './insurer';
import type {Desk as CommunityDesk} from './community';
import type {Desk as TitleCompanyDesk} from './title-company';
import {owedAt} from './title-company';
import {INSURANCE} from './insurer-capital';
import {servicesCharge,servicesCharges,servicesClaim,servicesClaims,servicesCredit,servicesOwed,type Desk as ServicesDesk} from './data-services';
import type {Desk as SyndicationDesk} from './syndications';
import type {Desk as TrustDesk} from './securitization';
import {exemptCoupons} from './capital-markets';
import {heldByBank} from './merchant';
import type {LeaseDesk} from "./equipment";
export function trustAssets(books:EntityBooks,m:number){
 return (books.trusts??[]).reduce((n,d)=>{
  const h=d.history.findLast(x=>x.month===m);
  return n+(h?.placed?.rights?.right??0)+(h?.receipts.reduce((v,r)=>v+(r.rights?.right??0)+(r.rights?.advances??0),0)??0);
 },0);
}
export function leaseTiming(books:EntityBooks,id:number,m:number){
 const h=books.leases?.find(x=>x.id===id)?.history.findLast(x=>x.month===m);
 return h?h.face+h.returned-h.stock:0;
}
export function leaseGain(books:EntityBooks,month:number){
 return (books.leases??[]).reduce((v,d)=>v+(books.children.some(x=>x.scope===d.id)?0:d.history.findLast(h=>h.month===month)?.gain??0),0);
}
import {trustClaims} from './trust';
import {cardReceivable} from './cards';
import type {SbaDesk} from '@denovo/config';
import type { Servicer } from '@denovo/config';
import { servicingAssets } from './servicing';
import type { Services } from './service';
import { external } from './service';
import { checkCovered, type Covered } from '../corporate/affiliates';
/** Wholly owned, one voting interest per signed scope. Preserve the top
 * issuer register (bank 1, parent 2) through exchanges and public issues. */
import type { AuthorityProfile, EntityOrder } from '@denovo/config';
import { leafOf } from '../accounting/coa';
import {
  closePeriod,
  createLedger,
  credit,
  debit,
  openPeriod,
  periodRecord,
  post,
  trimJournal,
  type Ledger,
  type PeriodRecord,
} from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { classTotal } from '../bank/measures';
import { accrueEntityTax, createTaxState, type ReturnSchedule, type TaxDue, type TaxState } from '../bank/tax';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_QUARTER, type Calendar } from '../core/time';
import { monthIndex } from '../core/ids';
import { parentCatalog } from '../corporate/books';
import { cashMovements, type Flows } from '../corporate/history';
import type { GameState } from '../game/state';

export interface EntityClose {
  period: number;
  tax: ReturnSchedule;
  settlement: Record<'federal' | 'state', { paid: number; refunded: number }>;
  /** Tax of an insurer, a community development corporation or a title company that was due and has to wait for cash, where there is any. */
  late?: TaxDue;
  flows: Flows;
  order: EntityOrder | null;
  rate: number;
  fee: number;
  collateral: number;
  capital: number;
}
export interface Subsidiary {
  id: number;
  scope: number;
  kind: Exclude<AuthorityProfile['entity'], 'bank'>;
  owner: 1 | 2;
  since: number;
  committed: number | null;
  ledger: Ledger;
  tax: TaxState;
  history: EntityClose[];
}
import {rentIncome,type BoxBook} from './treasury';
export interface EntityBooks {
  boxes?:BoxBook[];
  insuredReceivables?: {month:number;amount:number}[];
  servicing?: Servicer[];
  swaps?:SwapDesk[];
  underwriters?:UnderwritingDesk[];
  insurers?:InsurerDesk[];
  communities?:CommunityDesk[];
  titleCompanies?:TitleCompanyDesk[];
  dataServices?:ServicesDesk[];
  syndications?:SyndicationDesk[];
  trusts?:TrustDesk[];
  leases?:LeaseDesk[];
  sba?: SbaDesk[];
  services?: Services;
  pending: EntityOrder[];
  children: Subsidiary[];
}

export function form(c: Catalog, scope: number, kind: Subsidiary['kind'], since: number): Subsidiary {
  const ledger = createLedger(c.chart);
  ledger.firstPeriod = since - 1;
  closePeriod(c.chart, ledger);
  return {
    id: scope + 2,
    scope,
    kind,
    owner: kind === 'bank_sub' || kind === 'financial_sub' ? 1 : 2,
    since,
    ledger,
    tax: createTaxState(c),
    committed: null,
    history: [],
  };
}

export function compactEntities(b: EntityBooks, keep: number): EntityBooks {
  return {
    pending: b.pending,
    ...(b.boxes?{boxes:b.boxes.map(x=>({...x,history:x.history.slice(-keep)}))}:{}),
    ...(b.swaps?{swaps:b.swaps.map(d=>({...d,history:d.history.slice(-keep)}))}:{}),
    ...(b.underwriters?{underwriters:b.underwriters.map(d=>({...d,history:d.history.slice(-keep)}))}:{}),
    ...(b.insurers?{insurers:b.insurers.map(d=>({...d,history:d.history.slice(-keep)}))}:{}),
    ...(b.communities?{communities:b.communities.map(d=>({...d,history:d.history.slice(-keep)}))}:{}),
    ...(b.titleCompanies?{titleCompanies:b.titleCompanies.map(d=>({...d,history:d.history.slice(-keep)}))}:{}),
    ...(b.dataServices?{dataServices:b.dataServices.map(d=>({...d,history:d.history.slice(-keep)}))}:{}),
    ...(b.syndications?{syndications:b.syndications.map(d=>({...d,history:d.history.slice(-keep)}))}:{}),
    ...(b.trusts?{trusts:b.trusts.map(d=>({...d,history:d.history.slice(-keep)}))}:{}),
    ...(b.leases?{leases:b.leases.map(d=>({...d,history:d.history.slice(-keep),evidence:d.evidence.slice(-keep-101)}))}:{}),
    ...(b.sba?{sba:b.sba.map(d=>({...d,history:d.history.slice(-12)}))}:{}),
    ...(b.servicing?{servicing:b.servicing.map(d=>({...d,history:d.history.slice(-keep)}))}:{}),
    ...(b.insuredReceivables?{insuredReceivables:b.insuredReceivables.slice(-keep)}:{}),
    ...(b.services
      ? {
          services: {
            markets: b.services.markets,...(b.services.advisers?{advisers:b.services.advisers}:{}),
            desks: b.services.desks.map((d) => {
              const insurance=d.history.at(-keep-1)?.agency;
              const w=d.history.at(-keep-1)?.wealth;
              const before = d.history.at(-keep - 1)?.trust;
              return {
                ...d,
                ...(d.trustBasis ? { trustBasis: d.trustBasis.slice(-keep) } : {}),
                ...(d.wealthBasis?{wealthBasis:d.wealthBasis.slice(-keep)}:{}),
                ...(insurance?{agencyOpening:insurance}:{}),
                ...(w?{wealthOpening:{...(w.broker?{insuranceClaim:w.insuranceClaim??0,dataClaim:w.dataClaim??0}:{}),rows:w.rows,claim:w.claim,linked:w.linked,score:w.score,total:w.total}}:{}),
                ...(before ? { trustOpening: {claim: before.claim, linked: before.linked, rows: before.rows, total: before.total} } : {}),
                history: d.history.slice(-keep),
              };
            }),
          },
        }
      : {}),
    children: b.children.map((x) => {
      const l = x.ledger;
      return {
        ...x,
        history: x.history.slice(-keep),
        ledger: {
          ...l,
          firstPeriod: openPeriod(l) - Math.min(l.periods.length, keep),
          periods: l.periods.slice(-keep),
          journalOffset: l.journalOffset + l.journal.length,
          journal: [],
        },
      };
    }),
  };
}

export function details(x: Subsidiary, m: number) {
  const row = x.history[m - (x.history[0]?.period ?? x.since)];
  if (row?.period !== m) throw Error('Missing subsidiary history');
  return row;
}

/** The tax a subsidiary has to pay in month `m`: at the start of a quarter all it owes, in the other months what had to wait. */
export function taxDue(x: Subsidiary, m: number, quarter = m % MONTHS_PER_QUARTER === 0): TaxDue {
  const row = m > x.since ? x.history.find((h) => h.period === m - 1) : undefined;
  const of = (key: 'federal' | 'state') => row ? Math.min(quarter ? Infinity : (row.late?.[key] ?? 0), Math.max(0, row.tax[key].unpaid)) : 0;
  return { federal: of('federal'), state: of('state') };
}
/** Tax that stood unpaid past its due date at the close of `m`. */
export const taxLate = (x: Subsidiary | undefined, m: number) => { const due = x && taxDue(x, m + 1, false); return due ? due.federal + due.state : 0; };
/** Whether what a subsidiary's next payment starts from is other than its last return left: at a year's end a claim on either authority becomes one refund. */
export function taxMoved(x: Subsidiary, yearEnd: boolean) {
  const end = x.history.at(-1), { federalUnpaid, stateUnpaid, refundDue } = x.tax;
  return !!end && ([[federalUnpaid, end.tax.federal.unpaid], [stateUnpaid, end.tax.state.unpaid]].some(([now, was]) => now !== (yearEnd ? Math.max(0, Number(was)) : was)) ||
    refundDue !== end.tax.receivable + Math.min(0, federalUnpaid) + Math.min(0, stateUnpaid));
}
/** Whether its state has ended this insurer: its refund went with all it had, and none comes any more. */
const refundGone = (b: EntityBooks, scope: number) => b.insurers?.find((d) => d.id === scope)?.history.at(-1)?.estate !== undefined;

export function closeEntities(c: Catalog, s: GameState, calendar: Calendar, m: number) {
  if (!s.entityBooks) return;
  const { investment, pickup, mark } = c.config.authority.books;
  let deduction = 0;
  let operating = 0;
  for (const x of s.entityBooks.children) {
    const month = monthIndex(m);
    const row = details(x, m);
    const n = calendar.monthOfYear(month);
    const due = taxDue(x, m), gone = refundGone(s.entityBooks, x.scope);
    for (const key of ['federal', 'state'] as const) {
      const december = m - n >= x.since ? details(x, m - n).tax[key] : null;
      row.settlement[key] = {
        paid: due[key] - (row.late?.[key] ?? 0),
        refunded: december && !gone && n === c.config.tax.refundMonth ? Math.max(0, -december.unpaid) : 0,
      };
    }
    const balance = (code: string) => Number(x.ledger.balances[leafOf(c.chart, code)]);
    const tax = accrueEntityTax(
      c,
      x,
      m,
      { quarterEnd: calendar.isQuarterEnd(month), yearEnd: calendar.isYearEnd(month) },
      leaseTiming(s.entityBooks,x.scope,m)-balance(c.roles.allowance) - balance(c.roles.unfundedReserve),
      balance(c.config.securities.ledger.unrealized),
      exemptCoupons(s.entityBooks,x.scope,m),
      estateIn(s.entityBooks,x.scope,m),
    );
    closePeriod(c.chart, x.ledger);
    const r = periodRecord(x.ledger, m);
    row.tax = tax;
    row.flows = cashMovements(c, x.ledger, m);
    const owner = x.owner === 1 ? s.bank : s.organization.parent;
    if (!owner) throw Error('Missing direct owner');
    const chart = x.owner === 1 ? c.chart : parentCatalog(c).chart;
    for (const [code, amount] of [
      [pickup, r.netIncome],
      [mark, r.otherComprehensiveIncome],
    ] as const) {
      const a = cents(Math.abs(amount));
      const dims = { subsidiary: x.id };
      post(chart, owner.ledger, {
        period: m,
        phase: 'tax',
        source: 'entity.pickup',
        lines:
          amount < 0
            ? [debit(code, a, dims), credit(investment, a, dims)]
            : [debit(investment, a, dims), credit(code, a, dims)],
      });
    }
    if (x.kind === 'bank_sub') operating += balance(c.roles.cash);
    if (x.kind === 'financial_sub') deduction += Math.max(0, classTotal(c, r.closing, 'equity'));
    trimJournal(x.ledger, m + 1 - c.config.player.journalMonths);
  }
  if (operating || s.bank.operatingCash) s.bank.operatingCash = operating;
  if (deduction || s.bank.financialInvestment) s.bank.financialInvestment = deduction;
  const debts = recentDebts(c, s.entityBooks, m);
  if (debts) s.bank.companyDebts = debts;
  else delete s.bank.companyDebts;
}

/**
 * What the bank's own books leave out of the assets its capital ratios are measured against, at the close of `period`, cents. The
 * bank carries a company it owns at its worth: its assets, after the allowance on its loans, less what it owes. What it owes is added
 * back, so that all the company has counts as if the bank held it (12 CFR 324.32, 324.10(b)(4)); total assets are after an allowance, so
 * that is added where loans are weighed before it, and there alone (`companyAllowance`). An advance of the bank's own is
 * an asset of the bank's already, and is not counted again. A financial subsidiary is taken out at its worth and nothing of it is
 * weighed: what it lacks, where it is worth less than nothing, comes back.
 */
export function companyDebts(c: Catalog, books: EntityBooks | undefined, period: number): number {
  let owed = 0;
  for (const x of books?.children ?? []) {
    if (x.owner !== 1 || x.since > period) continue;
    const { closing } = periodRecord(x.ledger, period);
    if (x.kind === 'financial_sub') {
      owed += Math.max(0, -classTotal(c, closing, 'equity'));
      continue;
    }
    const { order } = details(x, period);
    owed += classTotal(c, closing, 'liability') - (order?.action === 'advance' ? order.amount : 0);
  }
  return owed;
}
/**
 * The allowance on the loans of the companies the group owns, at the close of `period`, cents: it joins Tier 2 under the limit (10 §2) at
 * the bank for the companies the bank owns, and in the group's capital for all of them. A financial subsidiary is no part of the bank's.
 */
export function companyAllowance(c: Catalog, books: EntityBooks | undefined, period: number, scope: 'bank' | 'group'): number {
  let set = 0;
  for (const x of books?.children ?? []) {
    if (x.since > period || (scope === 'bank' && (x.owner !== 1 || x.kind === 'financial_sub'))) continue;
    set -= Number(periodRecord(x.ledger, period).closing[leafOf(c.chart, c.roles.allowance)]);
  }
  return set;
}
/** What they owed at the last three closes, which a quarter's average assets may need; undefined where none of them owed anything and no loan of theirs has an allowance. */
export function recentDebts(c: Catalog, books: EntityBooks | undefined, through: number): GameState['bank']['companyDebts'] {
  const owed = Array.from({ length: Math.min(MONTHS_PER_QUARTER, through + 1) }, (_, k) => companyDebts(c, books, through - k));
  const allowance = companyAllowance(c, books, through, 'bank');
  return allowance || owed.some((n) => n !== 0) ? { through, owed, ...(allowance ? { allowance } : {}) } : undefined;
}

export function interests(c: Catalog, books: EntityBooks | undefined, period: number, owner: 1 | 2) {
  let carrying = 0,
    pickup = 0,
    oci = 0,
    net = 0,
    claims = 0,
    fee = 0;
  for (const x of books?.children ?? []) {
    if (x.since > period) continue;
    const row = details(x, period);
    const r = periodRecord(x.ledger, period);
    if (owner === 1) {
      claims += row.order?.action === 'advance' ? row.order.amount : 0;
      fee += row.fee;
    }
    if (x.owner !== owner) continue;
    carrying += classTotal(c, r.closing, 'equity');
    pickup += r.netIncome;
    oci += r.otherComprehensiveIncome;
    if (row.order?.action === 'capitalize') net += row.order.amount;
    if (row.order?.action === 'distribute') net -= row.order.amount;
  }
  return { carrying, pickup, oci, net, claims, fee };
}

/** Overlay the underlying activities once on an equity-method statement.
 * The callers validate gross reciprocal balances before taking this view. */
export function eliminate(c: Catalog, record: PeriodRecord, books: EntityBooks | undefined) {
  if (!books?.children.length) return record;
  const { investment, pickup, expense, mark } = c.config.authority.books;
  const closing = record.closing.slice(),
    activity = record.activity.slice();
  const register: Covered[] = servicesCredit(books, record.period);
  const bank = interests(c, books, record.period, 1);
  const parent = interests(c, books, record.period, 2);
  const at = (code: string) => leafOf(c.chart, code);
  if (
    closing[at(investment)] !== servicesClaims(books,record.period) +
      trustAssets(books,record.period)+(books.sba??[]).reduce((v,d)=>v+(d.history.findLast(x=>x.month===record.period)?.right??0),0) + heldByBank(books.services,record.period) + trustClaims(books.services,record.period) + cardReceivable(books.services,record.period) + servicingAssets(books.servicing,record.period) + bank.carrying + parent.carrying + bank.claims + (books.insuredReceivables?.findLast(x=>x.month===record.period)?.amount??0) ||
    activity[at(pickup)] !== -servicesCharges(books,record.period)
      -bank.pickup - parent.pickup - bank.fee - external(books.services, record.period)-rentIncome(books.boxes,record.period)-leaseGain(books,record.period)
  )
    throw Error('Unmatched subsidiary investment or pickup');
  for (const x of books.children) {
    if (x.since > record.period) continue;
    const r = periodRecord(x.ledger, record.period);
    const { order, fee, capital, collateral, rate } = details(x, record.period);
    const loan = order?.action === 'advance' ? order.amount : 0;
    // The bank's charge for shared people and platform, and what of it stands unpaid: on both books in full, and in none of the group's.
    const charge = servicesCharge(books, x.scope, record.period), claim = servicesClaim(books, x.scope, record.period);
    if (
      r.closing[at(c.roles.accruedExpenses)] !==
        -loan - (books.communities?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===record.period)?.unpaid??0) -
          owedAt(books, x.scope, record.period) -
          servicesOwed(books, x.scope, record.period) -
          (books.insurers?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===record.period)?.unpaid??0) - (books.underwriters?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===record.period)?.unpaid??0) - (books.swaps?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===record.period)?.unpaid??0) - (books.trusts?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===record.period)?.unpaid??0) - (books.services?.desks.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===record.period)?.merchant?.restricted??0) - (books.leases?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===record.period)?.unpaid??0) - (books.servicing?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===record.period)?.unpaid??0) -
          (books.services?.desks.find((d) => d.id === x.scope)?.history.findLast((h) => h.month === record.period)
            ?.unpaid ?? 0) ||
      Number(r.activity[at(expense)]) < fee + charge
    )
      throw Error('Unmatched subsidiary claim or charge');
    if (loan) {
      if (
        collateral > Number(r.closing[at(c.roles.cash)]) - loan ||
        !(rate > 0) ||
        fee !== roundHalfAway((loan * rate) / 12)
      )
        throw Error('Missing security or fee');
      const item = coverage(c, x, loan, collateral);
      checkCovered(capital, register, item);
      register.push(item);
    }
    for (const a of c.chart.leaves) {
      const i = a.leaf;
      if (i >= r.closing.length) continue;
      if (a.class !== 'equity') closing[i] = cents(Number(closing[i]) + Number(r.closing[i]));
      activity[i] = cents(Number(activity[i]) + Number(r.activity[i]));
    }
    const adjust = (values: Float64Array, code: string, amount: number) => {
      values[at(code)] = cents(Number(values[at(code)]) + amount);
    };
    adjust(closing, investment, -classTotal(c, r.closing, 'equity') - loan - claim);
    adjust(closing, c.roles.accruedExpenses, loan + claim);
    adjust(activity, pickup, r.netIncome + fee + charge);
    adjust(activity, expense, -fee - charge);
    adjust(activity, mark, r.otherComprehensiveIncome);
  }
  // The commission the group's insurer pays the group's agency is nobody's income and nobody's cost, and what it still owes is no claim on anybody outside.
  const { commission, claim } = commissions(books, record.period);
  const shift = (values: Float64Array, code: string, amount: number) => {
    values[at(code)] = cents(Number(values[at(code)]) + amount);
  };
  if (commission) {
    shift(activity, pickup, commission);
    shift(activity, INSURANCE.commissions, -commission);
  }
  if (claim) {
    shift(closing, investment, -claim);
    shift(closing, INSURANCE.due, claim);
  }
  return { ...record, closing, activity };
}

/** What the group's insurers paid the group's agencies in a month, and what of it is still owed at its end. */
export function commissions(books: EntityBooks | undefined, period: number) {
  let commission = 0,
    claim = 0;
  for (const d of books?.insurers ?? []) {
    const w = d.history.findLast((h) => h.month === period)?.work;
    commission += w?.group.commission ?? 0;
    claim += w?.group.claim ?? 0;
  }
  return { commission, claim };
}

export function bankPickup(b: EntityBooks | undefined, m: number) {
  return (
    b?.children.reduce(
      (total, x) => total + (x.owner === 1 && x.since <= m ? periodRecord(x.ledger, m).netIncome : 0),
      0,
    ) ?? 0
  );
}

/** What handing an insurer over to its state came to: neither a cost nor an income of its tax returns. */
export function estateIn(books: EntityBooks | undefined, scope: number, month: number) {
  return books?.insurers?.find((d) => d.id === scope)?.history.findLast((h) => h.month === month)?.estate ?? 0;
}

export function coverage(c: Catalog, x: Subsidiary, amount: number, collateral: number): Covered {
  return {
    affiliate: x.id,
    amount,
    kind: 'credit',
    marketTerms: true,
    lowQuality: false,
    security: { type: c.config.authority.books.security, value: collateral, perfected: true, affiliateIssued: false },
  };
}
