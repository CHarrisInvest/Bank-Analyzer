import {servicesCharges,servicesClaims,servicesCredit,servicesExpense,servicesOwed} from './data-services';
import {exemptCoupons} from './capital-markets';
import {isDealer} from './dealer';
import {heldForPolicyholders} from './insurer-capital';
import {promised} from './community-book';
import {keptFor,owedAt} from './title-company';
import {heldByBank} from './merchant';
import {trustAssets,leaseGain,leaseTiming} from './books';
import {trustClaims} from './trust';
import {cardReceivable} from './cards';
import {invalidTreasury} from './treasury-validation';
import {servicingAssets} from './servicing';
import {servicingProblem} from './servicing-validation';
import { external } from './service';
import { serviceProblem } from './service-validation';
import { entityBatch, entityOrder } from '@denovo/config';
import { leafOf } from '../accounting/coa';
import { checkLedger } from '../accounting/invariants';
import { openPeriod, periodRecord } from '../accounting/ledger';
import { incomeTotals } from '../accounting/selectors';
import type { Catalog } from '../bank/catalog';
import { classTotal } from '../bank/measures';
import { roundHalfAway } from '../core/money';
import { checkCovered, type Covered } from '../corporate/affiliates';
import { validSchedule } from '../corporate/validation';
import { roll } from '../bank/limitations';
import { createCalendar } from '../core/time';
import { monthIndex } from '../core/ids';
import type { GameState } from '../game/state';
import {rentIncome,moduleName} from './treasury';
import { coverage, details, estateIn, interests, recentDebts, taxDue, taxMoved } from './books';
import { exposure, isParent, profile } from './powers';
import { duplicateProgram, fundingProposal, homeward, runoffFunding } from './settle';

const invalid = 'Invalid subsidiary books, authority or settlement';
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function entityProblem(c: Catalog, s: GameState, packet = false, tick = false) {
  const books = s.entityBooks;
  const { chart, roles } = c;
  const codes = c.config.authority.books;
  const at = (code: string) => leafOf(chart, code);
  const next = openPeriod(s.bank.ledger);
  const minutes = s.governance.minutes.filter(
    (m) =>
      m.accepted &&
      !m.withdrawn &&
      (m.proposal.kind === 'business' || m.proposal.kind === 'fhcActivity') &&
      m.proposal.terms.includes('"entityOrder":'),
  );
  if (!books)
    return minutes.length ||
      s.bank.msr || s.bank.msrReserve ||
      s.bank.financialInvestment ||
      s.bank.operatingCash ||
      s.bank.companyDebts ||
      s.bank.ledger.balances[at(codes.investment)]
      ? invalid
      : null;
  if (servicingProblem(c,s,packet,tick)) return invalid;
  if (serviceProblem(c, s, packet, tick)) return invalid;
  if(invalidTreasury(c,s,next,packet,tick))return invalid;
  if (!Array.isArray(books.children) || !Array.isArray(books.pending)) return invalid;
  if (books.pending.length && (!entityBatch.safeParse(books.pending).success||duplicateProgram(s,books.pending))) return invalid;
  const calendar = createCalendar(c.config.game.startDate);
  if (
    books.insuredReceivables !== undefined &&
    (!Array.isArray(books.insuredReceivables) ||
      books.insuredReceivables.some(
        (x, i) =>
          !Number.isSafeInteger(x?.month) ||
          x.month >= next ||
          x.month <= (books.insuredReceivables?.[i - 1]?.month ?? -1) ||
          !Number.isSafeInteger(x.amount) ||
          x.amount <= 0,
      ))
  )
    return invalid;
  const ids = new Set<number>();
  const authorized = (o: (typeof books.pending)[number], pending: boolean) => {
    const b = s.businesses.cases.find((b) => b.id === o.id);
    return (
      b &&
      b.effective !== null &&
      b.effective < o.month &&
      (!pending || ((b.status === 'effective'||runoffFunding(c,s,b,o)||homeward(s,b,o)) && !b.pending)) &&
      minutes.some(
        (m) =>
          m.month === o.month &&
          m.authorized &&
          m.effective === (pending ? null : o.month) &&
          same(m.proposal, fundingProposal(c, b, o)),
      )
    );
  };
  for (const o of books.pending)
    if (
      o.month !== next ||
      !authorized(o, true) ||
      (o.action !== 'capitalize' &&
        !(
          o.action === 'commit' &&
          c.config.authority.profiles.some(
            (p) => p.id === s.businesses.cases.find((b) => b.id === o.id)?.terms.line && p.entity === 'bank',
          )
        ) &&
        !books.children.some((x) => x.scope === o.id))
    )
      return invalid;
  let count = books.pending.length;
  for(const d of books.services?.desks??[])for(const m of d.fiduciary??[]){
    const b=s.businesses.cases.find(x=>x.id===m.id);
    if(!b||b.terms.line!==m.name||b.effective===null||m.paid<=b.effective||m.paid<=d.paid||m.paid>=next||
      (!packet&&!authorized({month:m.paid,id:b.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    count++;
  }
  for(const d of books.services?.desks??[])for(const m of d.modules??[]){
    const b=s.businesses.cases.find(x=>x.id===m.id);
    if(!b||d.pool!=='treasury'||moduleName(b.terms.line)!==m.name||m.paid<=d.paid||m.paid>=next||
       (!packet&&!authorized({month:m.paid,id:b.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    count++;
  }
  for (const d of books.services?.desks ?? [])
    if (d.bank) {
      const b = s.businesses.cases.find((b) => b.id === d.id);
      if (
        !b ||
        (!packet &&
          !authorized({ month: d.paid, id: d.id, action: 'commit', amount: exposure(b.terms.route) }, false))
      )
        return invalid;
      count++;
    }
  for(const d of books.syndications??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(!b?.terms.syndication||(!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    count++;
  }
  for(const d of books.underwriters??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(!b?.terms.underwriter||(!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    if(profile(c,b.terms.line).entity==='bank')count++;
    else if(!books.children.some(x=>x.scope===d.id&&x.committed===d.paid))return invalid;
  }
  for(const d of books.insurers??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id),formed=books.children.find(x=>x.scope===d.id);
    if(!b?.terms.insurer||!formed||formed.committed!==(d.paid??null)||
      d.paid!==undefined&&!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false))return invalid;
  }
  for(const d of books.communities??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(!b?.terms.community||(!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    if(b.terms.line==='communityDesk')count++;
    else if(!books.children.some(x=>x.scope===d.id&&x.committed===d.paid))return invalid;
  }
  for(const d of books.titleCompanies??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(!b?.terms.titleCompany||!books.children.some(x=>x.scope===d.id&&x.committed===d.paid)||
      !packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false))return invalid;
  }
  // Its own check ties the desk to its subsidiary's commitment.
  for(const d of books.dataServices??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(!b?.terms.dataServices||(!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
  }
  for(const d of books.swaps??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(!b?.terms.swap||(!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    if(b.terms.line==='customerSwaps')count++;
    else if(!books.children.some(x=>x.scope===d.id&&x.committed===d.paid))return invalid;
  }

  for(const d of books.trusts??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(!b?.terms.arranger||(!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    if(b.terms.line==='securitization')count++;
    else if(!books.children.some(x=>x.scope===d.id&&x.committed===d.paid))return invalid;
  }
  for(const d of books.leases??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(!b?.terms.lease||(!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    if(b.terms.line==='equipment')count++;
    else if(!books.children.some(x=>x.scope===d.id&&x.committed===d.paid))return invalid;
  }
  for(const d of books.sba??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(b?.terms.line!=='sba'||(!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    count++;
  }
  for(const d of books.servicing??[]){
    const b=s.businesses.cases.find(x=>x.id===d.id);
    if(!b?.terms.servicing||(!packet&&!authorized({month:d.paid,id:d.id,action:'commit',amount:exposure(b.terms.route)},false)))return invalid;
    if(b.terms.line==='servicing')count++;
    else if(!books.children.some(x=>x.scope===d.id&&x.committed===d.paid))return invalid;
  }
  for (const d of s.mortgages ?? []) {
    const b = s.businesses.cases.find((x) => x.id === d.id);
    if (
      !b?.terms.mortgage ||
      (!packet &&
        !authorized({ month: d.paid, id: d.id, action: 'commit', amount: exposure(b.terms.route) }, false))
    )
      return invalid;
    if (b.terms.line === 'mortgage') count++;
    else if (!books.children.some((x) => x.scope === d.id && x.committed === d.paid)) return invalid;
  }
  let financial = 0,
    operating = 0;
  for (const x of books.children) {
    const b = s.businesses.cases.find((b) => b.id === x.scope);
    if (
      !b ||
      b.effective === null ||
      x.since <= b.effective ||
      x.id !== x.scope + 2 ||
      ids.has(x.id) ||
      !Number.isSafeInteger(x.since) ||
      x.since >= next
    )
      return invalid;
    ids.add(x.id);
    const p = profile(c, b.terms.line);
    if (
      p.entity === 'bank' ||
      x.kind !== p.entity ||
      x.owner !== (isParent(p) ? 2 : 1) ||
      (x.owner === 2 && (s.organization.entities[1]?.since ?? Infinity) > x.since) ||
      (x.kind === 'fhc_sub' && (s.organization.fhcSince ?? Infinity) > x.since)
    )
      return invalid;
    const { ledger: l, tax: t } = x;
    const keep = Math.max(12, c.config.tax.valuationAllowance.lookbackMonths);
    if (
      openPeriod(l) !== next ||
      l.firstPeriod !== (packet ? Math.max(x.since - 1, next - keep) : x.since - 1) ||
      x.history.length !== (packet ? Math.min(keep, next - x.since) : next - x.since) ||
      l.balances.length !== chart.leaves.length ||
      l.balances.some((v, i) => v !== l.periods.at(-1)?.closing[i]) ||
      checkLedger(chart, 'subsidiary', l, packet).length
    )
      return invalid;
    const last = details(x, next - 1).tax;
    if (
      t.credits || last.credits ||
      t.nol !== last.federal.loss ||
      t.stateNol !== last.state.loss ||
      t.payable !== last.payable ||
      t.valuationAllowance !== last.allowance ||
      t.dtaLossCarryforward !== last.lossAsset ||
      t.dtaTimingDifferences !== last.timingAsset ||
      t.receivable !== last.receivable ||
      b.terms.community && taxMoved(x, calendar.isYearEnd(monthIndex(next - 1))) ||
      t.federalEvidence.history.length !== c.config.tax.valuationAllowance.lookbackMonths ||
      t.stateEvidence.history.length !== t.federalEvidence.history.length
    )
      return invalid;
    if (x.kind === 'bank_sub') operating += Number(l.balances[at(roles.cash)]);
    if (x.kind === 'financial_sub') financial += Math.max(0, classTotal(c, l.balances, 'equity'));
    const limits = structuredClone(last.limits ?? []);
    if (calendar.isYearEnd(monthIndex(next - 1)))
      roll({ limits, ytdTaxableIncome: last.federal.ytd, stateYtdTaxableIncome: last.state.ytd });
    if (
      !same(t.limits ?? [], limits) ||
      (!packet &&
        !same(
          limits.map((l) => l.month),
          s.common.registers.filter((r) => r.change && r.month > x.since).map((r) => r.month),
        ))
    )
      return invalid;
    if (!packet && !tick && periodRecord(l, x.since - 1).closing.some(Boolean)) return invalid;
    let committed = null;
    for (let m = tick ? next - 1 : Math.max(x.since, l.firstPeriod); m < next; m++) {
      const row = details(x, m);
      const o = row.order;
      // The three lines left out here have their own check of the same (`invalidTax`).
      if (!b.terms.insurer && !b.terms.titleCompany && !b.terms.dataServices && x.history.some((h) => h.period === m - 1)) {
        // Its tax waits only for cash: what was due is paid or waits, and it waits only where it took the last cent there was, before any money its owner then brought.
        // Dealers and investors settle with an office for swaps or securities after that, in the same month.
        const after = !!b.terms.swap || !!b.terms.arranger;
        const due = taxDue(x, m), { federal, state } = row.late ?? { federal: 0, state: 0 }, end = Number(periodRecord(l, m).closing[at(roles.cash)]);
        if (federal < 0 || state < 0 || row.settlement.federal.paid + federal !== due.federal || row.settlement.state.paid + state !== due.state || row.late && (!(federal + state > 0) || !after && end > (o?.action === 'capitalize' || o?.action === 'advance' ? o.amount : 0)))
          return invalid;
      }
      if (o) {
        if (
          !entityOrder.safeParse(o).success ||
          o.id !== x.scope ||
          o.month !== m ||
          (!packet && !authorized(o, false))
        )
          return invalid;
        if(isDealer(b.terms)&&(o.action==='advance'||o.action==='distribute'&&!homeward(s,b,o)||
          (m===x.since&&o.amount<c.config.dealer.minimum+exposure(b.terms.route))))return invalid;
        if(b.terms.insurer&&m===x.since&&o.amount<c.config.insurer.license.surplus+exposure(b.terms.route))return invalid;
        count++;
        if (o.action === 'commit') {
          if (committed !== null || o.amount !== exposure(b.terms.route) || x.committed !== m) return invalid;
          committed = m;
        }
      }
      if (m === x.since && o?.action !== 'capitalize') return invalid;
      const r = periodRecord(l, m);
      const income = incomeTotals(chart, r.activity);
      const loan = o?.action === 'advance' ? o.amount : 0;
      const lease=books.leases?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===m);
      const variable=lease?lease.cost-lease.support*c.config.equipment.supportCost-lease.seats*c.config.equipment.producerCost*(b.status==='runoff'&&books.leases?.find(d=>d.id===x.scope)?.exit===m?1+c.config.profit.leavingMonths:1):0;
      const desk=books.trusts?.find(d=>d.id===x.scope),trust=desk?.history.findLast(h=>h.month===m);
      const office=trust?trust.cost-trust.seats*c.config.securitization.specialist*(desk?.exit===m?1+c.config.profit.leavingMonths:1):0;
      const swaps=books.swaps?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===m);
      const dealer=books.underwriters?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===m);
      const insurer=books.insurers?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===m);
      const community=books.communities?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===m);
      const closings=books.titleCompanies?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===m);
      const expense = servicesExpense(books,x.scope,m)+
        (community?community.cost-community.payroll:0)+(closings?closings.cost-closings.payroll:0)+(insurer?insurer.cost-insurer.payroll:0)+(dealer?dealer.cost-dealer.payroll+dealer.execution:0)+(swaps?swaps.cost-swaps.payroll:0)+office+variable+row.fee + (o?.action === 'commit' ? o.amount : 0);
      const service = books.services?.desks
        .find((d) => d.id === x.scope)
        ?.history.findLast((h) => h.month === m);
      const tax = row.tax;
      const reserve =
        roundHalfAway(tax.federal.loss * c.config.tax.federalRate) +
        roundHalfAway(tax.state.loss * c.config.tax.stateRate);
      const timing = leaseTiming(books,x.scope,m)-Number(r.closing[at(roles.allowance)]) - Number(r.closing[at(roles.unfundedReserve)]);
      const asset = roundHalfAway((timing + (tax.limits?.at(-1)?.blocked ?? 0)) * t.rate);
      if (
        r.period !== m ||
        r.closing.length !== chart.leaves.length ||
        r.activity.length !== chart.leaves.length ||
        r.closing.some((v) => !Number.isSafeInteger(v)) ||
        r.activity.some((v) => !Number.isSafeInteger(v)) ||
        r.closing[at(roles.accruedExpenses)] !== -loan - (community?.unpaid??0) - owedAt(books,x.scope,m) - servicesOwed(books,x.scope,m) - (insurer?.unpaid??0) - (dealer?.unpaid??0) - (swaps?.unpaid??0) - (trust?.unpaid??0) - (service?.merchant?.restricted??0) - (lease?.unpaid??0) - (service?.unpaid ?? 0) - (books.servicing?.find(d=>d.id===x.scope)?.history.findLast(h=>h.month===m)?.unpaid??0) ||
        Number(r.closing[at(roles.cash)]) < loan ||
        r.activity[at(codes.expense)] !== expense ||
        income.netIncome !== r.netIncome ||
        income.otherComprehensiveIncome !== r.otherComprehensiveIncome ||
        classTotal(c, r.closing, 'asset') !==
          classTotal(c, r.closing, 'liability') + classTotal(c, r.closing, 'equity') ||
        c.deposits.some((d) => r.closing[at(d.ledger.balance)]) ||
        r.activity[at(roles.serviceCharges)] ||
        tax.state.base !== tax.federal.base + exemptCoupons(books,x.scope,m) ||
        tax.timingAsset !== asset ||
        tax.allowance !== reserve + asset ||
        tax.lossAsset !== reserve ||
        r.closing[at(roles.deferredTaxValuationAllowance)] !== -tax.allowance
      )
        return invalid;
      if (m > l.firstPeriod) {
        if (row.tax.credits || !validSchedule(c, l, m, row)) return invalid;
        const before = periodRecord(l, m - 1);
        const prior = m === x.since ? null : details(x, m - 1).tax;
        const old =
          leaseTiming(books,x.scope,m-1)-Number(before.closing[at(roles.allowance)]) - Number(before.closing[at(roles.unfundedReserve)]);
        const adjustment = (tax.limits?.at(-1)?.blocked ?? 0) - (prior?.limits?.at(-1)?.blocked ?? 0);
        const january = calendar.monthOfYear(monthIndex(m)) === 1;
        if (tax.state.base !== income.pretaxIncome + timing - old + adjustment + estateIn(books, x.scope, m)) return invalid;
        for (const key of ['federal', 'state'] as const) {
          const previous = prior?.[key];
          if (tax[key].opening !== (january ? previous?.loss : (previous?.opening ?? 0)) && previous)
            return invalid;
          if (tax[key].ytd !== tax[key].base + (january ? 0 : (previous?.ytd ?? 0))) return invalid;
        }
        const net = o?.action === 'capitalize' ? o.amount : o?.action === 'distribute' ? -o.amount : 0;
        if (
          classTotal(c, r.closing, 'equity') !==
          classTotal(c, before.closing, 'equity') + net + r.netIncome + r.otherComprehensiveIncome
        )
          return invalid;
      }
    }
    if (!packet && !tick && x.committed !== committed) return invalid;
  }
  if (
    operating !== (s.bank.operatingCash ?? 0) ||
    financial !== (s.bank.financialInvestment ?? 0) ||
    !same(recentDebts(c, books, next - 1), s.bank.companyDebts) ||
    (!tick && !packet && count !== minutes.length)
  )
    return invalid;
  for (let m = packet || tick ? next - 1 : 0; m < next; m++) {
    const bank = periodRecord(s.bank.ledger, m);
    const basis = interests(c, books, m, 1);
    const claim =
      s.mortgages?.reduce((v, d) => v + (d.history.findLast((r) => r.month === m)?.claim ?? 0), 0) ?? 0;
    if ((books.insuredReceivables?.findLast((r) => r.month === m)?.amount ?? 0) !== claim) return invalid;
    if (
      bank.closing[at(codes.investment)] !== servicesClaims(books,m) +
        trustAssets(books,m)+(books.sba??[]).reduce((v,d)=>v+(d.history.findLast(x=>x.month===m)?.right??0),0) + heldByBank(books.services,m) + trustClaims(books.services,m) + cardReceivable(books.services,m) + servicingAssets(books.servicing,m) + basis.carrying + basis.claims + claim ||
      bank.activity[at(codes.pickup)] !== -servicesCharges(books,m)
        -basis.pickup - basis.fee - external(books.services, m)-rentIncome(books.boxes,m)-leaseGain(books,m)
    )
      return invalid;
    // A processor's unpaid charge was counted first when an advance was tried (settle.ts).
    const register: Covered[] = servicesCredit(books, m);
    // What a community development corporation has promised was kept out of its pledge.
    const pledged = (id: number, month: number) => promised(books.communities?.find((d) => d.id === id)?.history.findLast((h) => h.month === month)?.book ?? []);
    for (const x of books.children) {
      if (x.since > m) continue;
      const row = details(x, m);
      if (row.order?.action !== 'advance') {
        if (row.fee || row.collateral || row.rate || row.capital) return invalid;
        continue;
      }
      const amount = row.order.amount;
      // Tax it still owed as it borrowed was kept out of the pledge: the last close's, less what the month had paid of it by then.
      const { federal, state } = row.settlement, before = x.history.find((h) => h.period === m - 1)?.tax.payable;
      const owed = before === undefined ? 0 : before - federal.paid - state.paid;
      if (
        (!packet && row.capital !== s.closes[m - 1]?.bank.capital.totalCapital) ||
        !(row.rate > 0) ||
        row.fee <= 0 ||
        row.fee !== roundHalfAway((amount * row.rate) / 12) ||
        row.collateral !== Number(periodRecord(x.ledger, m).closing[at(roles.cash)]) - amount - owed - heldForPolicyholders(c, periodRecord(x.ledger, m).closing) - pledged(x.scope, m) - keptFor(books, x.scope, m)
      )
        return invalid;
      const item = coverage(c, x, amount, row.collateral);
      checkCovered(row.capital, register, item);
      register.push(item);
    }
  }
  return null;
}
