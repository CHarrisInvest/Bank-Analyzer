import { asOf } from './agreement';
import {badOrder,heldByBank} from './merchant';
import {invalidMerchant} from './merchant-validation';
import type {Desk,ServiceClose} from './service';
import {invalidProgram,conflict} from './baas';
import {invalidNdfi,invalidNdfiBook} from './ndfi-validation';
import {invalidAbl,invalidAblBook} from './abl-validation';
import {invalidWarehouse,invalidWarehouseBook} from "./warehouse-validation";
import {classTotal} from '../bank/measures';
import {deliveryBasis,transferable} from './dealer';
import {brokerProgram,delivery,dealerReceipt} from '@denovo/config';
import {invalidAgency} from './agency-validation';
import {invalidCustody} from './brokerage-books';
import {brokeragePolicy,treasuryTerms} from '@denovo/config';
import {z} from 'zod';
import {invalidWealth} from './wealth-validation';
import {invalidTrust,invalidRelease} from './trust-validation';
import {invalidIssuing,invalidStatements} from './issuing-validation';
import { cardDesk } from './card-desks';
import {issuePolicy} from '@denovo/config';
import {invalidCards} from './card-validation';
import {invalidInvoice} from './treasury-validation';
import { serviceCosts } from './service';
import { leafOf } from '../accounting/coa';
import { entriesBetween,journalFrom,periodRecord } from '../accounting/ledger';
import type { Provider } from './demand';
import {journalMismatch} from './reciprocal';
import {invalidNotice,invalidBanks,position,deposit} from './correspondent';
import {instructions} from '@denovo/config';
import {programAction,CUSTOMER_KINDS,HOLDINGS, servicePolicy, serviceRoutes, deskPools } from '@denovo/config';
import { openPeriod } from '../accounting/ledger';
import {laid} from './own-terms';
import {ownLeft} from './who-decides';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { profile } from './powers';

function equal(a: number, b: number) {
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
}
function positive(v: number) {
  return Number.isFinite(v) && v >= 0;
}

/** What a desk may keep of the player's own beside the terms in force: those a rule holds, each as it may be set. */
const kept=<T extends z.ZodRawShape>(shape:T)=>z.strictObject(shape).partial().refine(x=>!!Object.keys(x).length);
const ownTerms=z.strictObject({
 terms:kept({concession:treasuryTerms.shape.concession,fraction:treasuryTerms.shape.fraction}),issuing:kept({tier:issuePolicy.shape.tier,review:issuePolicy.shape.review,spread:issuePolicy.shape.spread}),
 brokerage:kept(brokeragePolicy.shape),policy:kept({growth:servicePolicy.shape.growth,posture:servicePolicy.shape.posture}),
}).partial();
/** Of a kind the desk has, beside a last month by hand, and with the rest of its terms still terms it may work on. */
const wrongOwn=(s:GameState,d:Desk)=>{
 const own=ownTerms.safeParse(d.own).data;
 return !own||!Object.keys(own).length||d.history.at(-1)?.policy.mode!=='manual'||
  !!own.terms&&!(d.terms&&treasuryTerms.safeParse(laid(d.terms,ownLeft(s,d,'terms'))).success)||!!own.issuing&&!d.issuing||!!own.brokerage&&!d.brokerage;
};
export function serviceProblem(c: Catalog, s: GameState, packet: boolean, tick: boolean) {
  if((s.bank.loans.grid.ndfi||s.entityBooks?.services)&&invalidNdfiBook(c,s,openPeriod(s.bank.ledger)))return true;
  if((s.bank.loans.grid.abl||s.entityBooks?.services)&&invalidAblBook(c,s,openPeriod(s.bank.ledger)))return true;
  if((s.bank.loans.grid.warehouse||s.entityBooks?.services)&&invalidWarehouseBook(c,s,openPeriod(s.bank.ledger)))return true;
  const e = s.entityBooks,
    book = e?.services;
  if(book?.desks.some(d=>d.pool==='merchant')){
    const amount=book.desks.reduce((n,d)=>n+(d.history.at(-1)?.merchantLinks?.balance??0),0);
    if(amount>Number(s.bank.deposits.inflow[c.deposits.findIndex(p=>p.id==='dda_business')]))return true;
  }
  if((s.bank.merchantPayable??0)!==heldByBank(book,openPeriod(s.bank.ledger)-1))return true;
  if(invalidPlatforms(c,s))return true;
  if(invalidStatements(c,s))return true;
  if((s.bank.loans.grid.securedLine||s.bank.deposits.sweepUninsured!==undefined)&&
   !book?.desks.some(d=>d.brokerage&&d.history.length))return true;
  const banks=book?.desks.findLast(d=>d.pool==='correspondent'&&d.history.length);
  const x=banks?.history.at(-1)?.interbank;
  if((x?.accrued??0)!==s.bank.deposits.accrued[c.deposits.findIndex(p=>p.id===deposit)]||(x?.dueTo??0)!==(s.bank.deposits.balance[c.deposits.findIndex(p=>p.id===deposit)]??0)||
    (x?.dueFrom??0)!==s.bank.ledger.balances[leafOf(c.chart,c.config.correspondent.asset)]||
    JSON.stringify(s.bank.loans.grid.interbank)!==JSON.stringify(x?position(c,x):undefined))return true;
  if (!e) return false;
  if (!Array.isArray(e.children) || !Array.isArray(e.pending)) return true;
  const ids = new Set<number>();
  const next = openPeriod(s.bank.ledger);
  for (const x of e.children) {
    const b = s.businesses.cases.find((b) => b.id === x.scope);
    if (x.committed !== null && b && serviceRoutes[b.terms.line] && !book?.desks.some((d) => d.id === x.scope))
      return true;
  }
  if (book === undefined) return false;
  if (
    !Array.isArray(book.desks) ||
    (!book.desks.length && !(packet && e.pending.some((o) => o.action === 'commit'))) ||
    !Array.isArray(book.markets)
  )
    return true;
  const providers = (rows: Provider[]) =>
    Array.isArray(rows) &&
    new Set(rows.map((x) => x.bank)).size === rows.length &&
    rows.every((x) => Number.isSafeInteger(x.bank) && x.bank >= 0 && positive(x.weight) && positive(x.stock));
  if (
    book.advisers &&
    (!providers(book.advisers) ||
      !equal(
        book.advisers.reduce((n, x) => n + x.stock, 0),
        book.markets.reduce((n, p) => n + (p.pool === 'wealth' ? p.ai * c.config.service.pools.wealth.unit : 0), 0),
      ))
  )
    return true;
  const keys = new Set<string>();
  const sharedMonths = new Set<number>();
  for (const p of book.markets) {
    const key = p.pool + '.' + p.county;
    if (
      !providers(p.providers) ||
      (p.pool !== 'wealth' &&
        !equal(
          p.ai,
          p.providers.reduce((n, x) => n + x.stock, 0),
        )) ||
      keys.has(key) ||
      !Number.isSafeInteger(p.county) ||
      p.county < 0 ||
      p.pool==='programs'||p.pool==='ndfi'||p.pool==='abl'||p.pool==='warehouse'||p.pool==='correspondent'||!deskPools.includes(p.pool) ||
      ![
        p.rate,
        p.national,
        p.tam,
        p.outside,
        p.unserved,
        p.ai,
        p.aiWeight,
        p.base,
        p.motion,
        p.initialAI,
        p.reach,
      ].every(positive) ||
      p.rate > 1 ||
      !Array.isArray(p.awards) ||
      new Set(p.awards.map((w) => w.id)).size !== p.awards.length ||
      p.awards.some(
        (w) =>
          !book.desks.some((d) => d.id === w.id && d.pool === p.pool) ||
          !Object.values(w).every(positive) ||
          !equal(w.stock + w.lost, w.opening + w.won) ||
          !equal(w.asked, w.won + w.refused) ||
          !equal(w.won, w.cross + w.portable + w.referrals + w.competitive),
      ) ||
      !equal(p.tam, p.ai + p.outside + p.unserved + p.awards.reduce((n, w) => n + w.stock, 0))
    )
      return true;
    keys.add(key);
  }
  for (const d of book.desks) {
    const b = s.businesses.cases.find((b) => b.id === d.id);
    if (
      !b ||
      (d.merchant&&(d.merchant.action==='renew'&&b.pending==='runoff'||badOrder(b,d,d.merchant,next)))||
      (d.order&&(!programAction.safeParse(d.order).success||conflict(s,d,d.order)))||
      (d.digital!==undefined&&(d.pool!=='programs'||!Number.isSafeInteger(d.digital)||d.digital<0||d.digital>100000000))||
      (d.instructions&&(d.pool!=='correspondent'||!instructions.safeParse(d.instructions).success))||
      (d.delivery&&(!b.terms.wealth?.dealer||d.delivery.month!==next||!delivery.safeParse(d.delivery.order).success))||
      (d.recovery&&(!b.terms.wealth?.dealer||!dealerReceipt.safeParse(d.recovery).success||d.recovery.chargedMonth!==next-1||d.recovery.paid>(d.history.at(-1)?.dealer?.charged??0)))||
      (b.status === 'runoff') !== (d.exit !== undefined) ||
      (d.exit !== undefined && (!Number.isSafeInteger(d.exit) || d.exit <= d.paid || d.exit >= next)) ||
      (d.completed !== undefined &&
        (!Number.isSafeInteger(d.completed) || d.exit === undefined || d.completed < d.exit || d.completed >= next)) ||
      ids.has(d.id) ||
      b.effective === null ||
      !Number.isSafeInteger(d.paid) ||
      d.paid <= b.effective ||
      d.paid >= next ||
      (d.ownership !== undefined &&
        (!brokerProgram(b.terms.wealth)?.sweep || d.ownership.month !== next ||
          (d.ownership.existing !== null && (!Number.isSafeInteger(d.ownership.existing) || d.ownership.existing < 0)))) ||
      (!!d.brokerage!==!!brokerProgram(b.terms.wealth))||(d.brokerage&&!brokeragePolicy.safeParse(d.brokerage).success)||
      (d.own!==undefined&&wrongOwn(s,d))||
      (!!b.terms.issuing!==!!d.issuing)||(d.issuing&&!issuePolicy.safeParse(d.issuing).success)||
      serviceRoutes[b.terms.line] !== d.pool ||
      (!!d.fiduciary!==!!b.terms.trust)||
      (b.terms.wealth&&((d.transfer&&((b.terms.wealth.network&&!brokerProgram(b.terms.wealth))||d.exit===undefined||d.transfer.id!==d.id||d.transfer.month!==next))||d.fiduciary||d.trustOpening||
        (!d.history.length&&(d.wealthOpening||d.wealthBasis||d.trustBasis||d.team.producers||d.team.managers||d.team.support||d.hires.length))))||
      (d.pool==='wealth'||d.pool==='insurance'?invalidRelease(d.transfer,d.release):!!d.release)||
      (d.fiduciary&&(!Array.isArray(d.fiduciary)||new Set(d.fiduciary.map(x=>x.name)).size!==d.fiduciary.length))||
      d.bank !== (profile(c, b.terms.line).entity === 'bank') ||
      (!d.bank && e.children.find((x) => x.scope === d.id)?.committed !== d.paid) ||
      !servicePolicy.safeParse(d.policy).success ||
      !Array.isArray(d.hires) ||
      !Array.isArray(d.history) ||
      d.hires.some((h) => !Number.isSafeInteger(h.due) || h.due < next) ||
      [d.team, ...d.hires.map((h) => h.team)].some((t) => ![t.producers, t.support, t.managers].every(positive)) ||
      d.history.length !==
        Math.min(next - d.paid - 1, packet ? Math.max(12, c.config.tax.valuationAllowance.lookbackMonths) : Infinity)
    )
      return true;
    ids.add(d.id);
    for (let k = tick ? Math.max(0, d.history.length - 1) : 0; k < d.history.length; k++) {
      const h = d.history[k],
        prev = d.history[k - 1];
      if (
        !h ||
        !Number.isFinite(h.prices) ||
        !(h.prices > 0) ||
        h.month !== next - d.history.length + k ||
        !servicePolicy.safeParse(h.policy).success ||
        h.price !== h.policy.pricing ||
        (h.goal > h.policy.maximum && h.authority) ||
        h.growth > h.policy.growth ||
        h.room > h.growth ||
        ![h.authority, h.operational, h.staffing, h.compliance, h.technology, h.funding, h.transferred].every(
          (v) => typeof v === 'boolean',
        ) ||
        ![
          h.stock,
          h.opening,
          h.lost,
          h.won,
          h.cross,
          h.attached,
          h.referrals,
          h.moved,
          h.refused,
          h.asked,
          h.queue,
          h.workload,
          h.limit,
          h.room,
          h.done,
          h.served,
        ].every(positive) ||
        ![h.fixed, h.step, h.payroll, h.severance, h.shared, h.unitCost, h.unpaid, h.agency||h.trust||h.wealth?Math.abs(h.revenue):h.revenue, h.gross, h.payout].every(
          (x) => Number.isSafeInteger(x) && x >= 0,
        ) ||
        !equal(h.opening + h.won, h.stock + h.lost) ||
        !equal(h.asked, h.won + h.refused) ||
        !equal(h.backlog + h.stock, h.done + h.queue) ||
        h.won > h.growth + 1e-8 ||
        h.team.producers !== Math.floor(h.team.producers) ||
        (h.room > 0 &&
          (!h.funding || !h.authority || !h.operational || !h.compliance || !h.technology || !h.staffing)) ||
        h.won > h.room + 1e-8 ||
        h.revenue > h.gross ||
        h.served > h.stock ||
        h.done > h.limit ||
        h.attached > (h.agency?.accounts??h.stock) ||
        (prev && (!equal(h.opening, prev.stock) || !equal(h.backlog, prev.queue)))
      )
        return true;
      const cfg = c.config.service,
        route = b.terms.route,
        t = d.fiduciary?c.config.trust.team:cfg.pools[d.pool];
      if (
        h.termination !==
          (d.exit === h.month
            ? Math.round(
                t.fixed *
                  (route.mode === 'partner' ? cfg.partnerCost : 1) *
                  h.prices *
                  c.config.profit.terminationMonths,
              )
            : 0) ||
        (d.exit !== undefined && h.month >= d.exit && (h.won || h.authority)) ||
        (d.completed !== undefined &&
          h.month >= d.completed &&
          (h.stock || h.queue || h.unpaid || h.fixed || h.payroll || h.issuing?.outstanding))
      )
        return true;
      if(h.movement){
        const x=h.movement;
        const origin=book.desks.find(r=>r.id===x.order.source);
        const other=book.desks.find(r=>r.id===(d.id===x.target?x.order.source:x.target))?.history.findLast(r=>r.month===h.month);
        const source=s.businesses.cases.find(v=>v.id===x.order.source);
        const old=origin?.history.findLast(v=>v.month===h.month-1)?.wealth??origin?.wealthOpening;
        const a=d.bank?h:other,t=d.bank?other:h;
        if(!delivery.safeParse(x.order).success||!x.order.accepted||x.month!==h.month||!old||!origin?.bank||
           source?.terms.route.mode!=='partner'||source.terms.route.counterparty!==x.order.provider||
           !a?.authority||!t?.authority||!t.dealer||!a.custody||!a.wealth||!a.opening||
           x.existing!==a.wealth.inputs.broker?.existing||
           !transferable(source.terms.wealth?.network?.brokerage,s.businesses.cases.find(v=>v.id===x.target)?.terms.wealth?.dealer?.brokerage)||
           x.linked!==old.linked*Math.min(1,x.units/a.opening)||
           JSON.stringify(x.basis)!==JSON.stringify(deliveryBasis(old.rows,Math.min(1,x.units/a.opening),!!source.terms.wealth?.network?.brokerage?.sweep))||
           t.wealth?.rows.reduce((n,r)=>n+(r.product==='delivered'||r.product==='deliveredSweep'?r.additions:0),0)!==x.small+x.large||
           x.units<=0||x.units>t.won+1e-8||x.units>a.lost+1e-8||
           x.units>(a.stock-a.won+x.units)*x.order.consent*x.order.portable*(1-x.order.disputed)+1e-8||
           JSON.stringify(x)!==JSON.stringify(other?.movement)||
           old.rows.some(r=>r.lot?.pending||r.lot?.dealerPledge||r.lot?.bankPledge||r.lot?.annuity||r.lot?.crypto||r.lot?.robo||
             (r.units&&(r.price!==t.price||Math.round(r.ending*Math.min(1,x.units/a.opening))!==(r.ticket===1?x.small:x.large))))||
           a.wealth.rows.reduce((v,r)=>v+r.transfer,0)!==x.small+x.large)return true;
      }
      if(h.interbank&&h.month>=(s.bank.ledger.firstPeriod??0)&&(d.completed===undefined||h.month<=d.completed)){
        const r=periodRecord(s.bank.ledger,h.month),x=h.interbank;
        const a=h.reserves,old=prev?.reserves;
        const frozen=x.tape.reduce((n,t)=>n+(t.opening.failed||t.defaulted?t.opening.pending+t.requested-t.discharge:0),0);
        if(x.input.exiting!==(d.exit!==undefined&&d.exit<=h.month)||!a||a.acl!==Math.round(x.acl*(1+a.overlay))||
           a.unused!==frozen+Math.round((x.reserve-frozen)*(1+a.overlay))||
           ((prev||!packet)&&a.provision!==a.acl+a.unused+x.charged-x.recovered-(old?.acl??0)-(old?.unused??0))||
           journalMismatch(c,s.bank.ledger,d.id,h)||r.activity[leafOf(c.chart,'5165')]!==x.expense||
           r.activity[leafOf(c.chart,c.config.correspondent.income)]!==-x.earned||
           r.closing[leafOf(c.chart,'2175')]!==-x.dueTo||r.closing[leafOf(c.chart,'1475')]!==x.drawn||
           r.closing[leafOf(c.chart,c.config.correspondent.asset)]!==x.dueFrom)return true;
      }
      const costs = serviceCosts(
        cfg,
        t,
        h.stock,
        h.backlog,
        h.limit,
        route.mode === 'partner' ? route.bankShare : 1,
        h.price,
        h.prices,
        d.pool!=='programs'&&d.pool!=='ndfi'&&d.pool!=='abl'&&d.pool!=='warehouse'&&d.pool!=='insurance'&&d.pool!=='wealth'&&d.pool !== 'treasury' && d.pool!=='cards',
      );
      if(b.terms.platform){
        const x=h.program;
        if(!!x!==(d.completed===undefined||h.month<=d.completed))return true;
        if(x&&(x.input.exit!==(d.exit!==undefined&&h.month>=d.exit)||
          (d.completed===h.month&&(x.due||x.book.programs.length))||
          (h.month>=journalFrom(s.bank.ledger)&&programJournalMismatch(c,s,b.terms.line,d.id,h))))return true;
      }
      if (invalidMerchant(c,s,d,b,h,prev,packet)||invalidProgram(c,b,h,prev,packet)||invalidNdfi(c,s,d,b,h,prev,packet)||invalidAbl(c,s,d,b,h,prev,packet)||invalidWarehouse(c,s,d,b,h,prev,packet)||invalidBanks(c,b,h,prev,h.month===d.paid+1)||invalidAgency(c,s,d,b,h,prev,packet)||invalidCustody(c,s,d,h,prev)||invalidWealth(c,s,d,b,h,prev,packet,k)||invalidTrust(c,s,d,b,h,prev,packet,k)||invalidIssuing(c,h,prev,b.terms.issuing&&asOf(b.terms.issuing,b,h.month),route.mode==="partner"?route.bankShare:1,h.month===d.paid+1)||invalidCards(c,h,prev,b.terms.cards&&asOf(b.terms.cards,b,h.month))||invalidInvoice(c,s,d,h,prev)||Object.entries(costs).some(([k, v]) => !((h.merchant||h.program||h.interbank||h.agency||h.wealth||h.trust||h.treasury||h.cards||h.issuing)&&["gross","revenue","payout"].includes(k))&&h[k as keyof typeof costs] !== v)) return true;
      if (h.shared !== (h.fixed && (!d.bank || !sharedMonths.has(h.month)) ? cfg.sharedCents : 0)) return true;
      if (h.shared && d.bank) sharedMonths.add(h.month);
      const sub = e.children.find((x) => x.scope === d.id);
      if (sub) {
        const r = periodRecord(sub.ledger, h.month);
        // No margin capacity may be created by editing the prior cash
        // attestation together with the service evidence.
        if(h.dealer&&h.month>(sub.ledger.firstPeriod??-1)){
          const prior=periodRecord(sub.ledger,h.month-1).closing;
          const resources=h.wealth?.inputs.broker?.owned;
          const payable=sub.history.findLast(x=>x.period===h.month-1)?.tax.payable??0;
          const amount=(code:string)=>Number(prior[leafOf(c.chart,code)]);
          if(resources?.equity!==classTotal(c,prior,'equity')||
            resources.liquid!==amount(c.roles.cash)+amount(c.roles.accruedExpenses)+amount(c.roles.accruedInterestPayable)-payable)return true;
        }
        if (
          (h.dealer&&(r.closing[leafOf(c.chart,c.config.dealer.principal)]!==h.dealer.margin||
            r.activity[leafOf(c.chart,c.config.dealer.interest)]!==-h.dealer.interest||
            r.activity[leafOf(c.chart,c.roles.provision)]!==h.dealer.charged-h.dealer.recovered))||
          (h.agency&&r.closing[leafOf(c.chart,c.config.authority.books.investment)]!==h.agency.claim)||
          (h.wealth&&r.closing[leafOf(c.chart,c.config.authority.books.investment)]!==h.wealth.claim)||
          r.activity[leafOf(c.chart, c.config.authority.books.pickup)] !== -h.revenue ||
          r.activity[leafOf(c.chart, c.roles.loanOfficerCommissions)] !== h.payroll + h.severance + h.payout
        )
          return true;
      }
    }
    const last = d.history.at(-1);
    if(d.instructions&&(d.completed!==undefined||d.instructions.successor&&d.exit===undefined||
      d.instructions.notices.some(n=>{
        const r=last?.interbank?.banks.find(x=>x.id===n.id);
        return invalidNotice(r,n,next,!!d.instructions?.recall);
      })))return true;
    if(d.pool==='cards' && (
      d.modules || d.terms || (d.transfer && (d.transfer.action!=='transfer'||d.transfer.counterparty!==(b.terms.cards?.issuer??b.terms.issuing?.processor))) ||
      (!packet && d.history[0]?.cards?.due) ||
      (last && !equal(Number(s.customers.holders[CUSTOMER_KINDS.indexOf('households')*HOLDINGS.length+HOLDINGS.indexOf('agentCard')]),book.desks.filter(x=>x.pool==='cards').reduce((n,x)=>{const row=x.history.at(-1);return n+(row?.issuing?.books[0]?.accounts??row?.stock??0)},0)))
    ))return true;
    if(last?.issuing&&d===cardDesk(book.desks)&&!equal(Number(s.customers.holders[CUSTOMER_KINDS.indexOf('smallBusinesses')*HOLDINGS.length+HOLDINGS.indexOf('agentCard')]),last.issuing.books[1]?.accounts??0))return true;
    if((d.pool==='merchant'||d.pool==='wealth'||d.pool==='insurance')&&last){
      if(d.departed!==undefined&&(!Number.isSafeInteger(d.departed)||d.departed<=d.paid||d.departed>last.month||
         (!packet&&!(d.history[d.departed-d.paid-1]?.trust??d.history[d.departed-d.paid-1]?.wealth)?.inputs.departure)))return true;
      const awards=book.markets.flatMap(p=>p.awards.filter(w=>w.id===d.id));
      for(const key of ['opening','won','lost','cross','asked','refused','referrals'] as const)
        if(!equal(last[key],awards.reduce((sum,r)=>sum+r[key],0)))return true;
      if(!equal(last.moved,awards.reduce((sum,r)=>sum+r.portable,0)))return true;
    }
    if (last && JSON.stringify(last.team) !== JSON.stringify(d.team)) return true;
    if (
      d.pool!=='programs'&&d.pool!=='ndfi'&&d.pool!=='abl'&&d.pool!=='warehouse'&&d.pool!=='correspondent'&&!equal(
        d.history.at(-1)?.stock ?? 0,
        book.markets.reduce((v, p) => v + (p.awards.find((w) => w.id === d.id)?.stock ?? 0), 0),
      )
    )
      return true;
  }
  return false;
}

function invalidPlatforms(c:Catalog,s:GameState){
  const book=s.bank.deposits,desks=s.entityBooks?.services?.desks;
  if(book.programs&&Object.keys(book.programs).some(k=>k!=='hsa'&&k!=='baas_program'))return true;
  const geo=s.markets?.programs;
  const expected=geo?new Float64Array(geo.length):null;
  if(geo&&(!(geo instanceof Float64Array)||geo.length!==s.markets?.segments.length))return true;
  for(const id of ['hsa','baas_program']){
    const i=c.deposits.findIndex(p=>p.id===id);
    if((desks?.filter(d=>d.pool==='programs'&&d.completed===undefined&&s.businesses.cases.some(b=>
      b.id===d.id&&(b.terms.line==='hsa_custodian')===(id==='hsa'))).length??0)>1)return true;
    const d=desks?.findLast(d=>d.history.at(-1)?.program&&s.businesses.cases.some(b=>b.id===d.id&&
      (b.terms.line==='hsa_custodian')===(id==='hsa')));
    const x=d?.history.at(-1)?.program;
    const r=book.programs?.[id];
    if((x?.balance??0)!==book.balance[i]||(x?.due??0)!==book.accrued[i]||(x?.interest??0)!==book.interest[i])return true;
    if(!x){if(r&&(r.paid||r.accounts||r.uninsured||r.brokered||r.largest||r.largestUninsured))return true;continue;}
    if(!r||r.uninsured!==x.uninsured||r.brokered!==x.brokered||r.accounts!==x.stock||r.paid!==x.paidInterest||
      r.largest!==x.largest||r.largestUninsured!==(x.book.programs.find(p=>p.balance===x.largest)?.uninsured??0))return true;
    const j=c.depositSegments.findIndex(v=>v.id===(id==='hsa'?'consumerSavings':'consumerTransaction'));
    if(book.segmentBalance[i*c.depositSegments.length+j]!==x.balance)return true;
    if(s.markets){
      if(!expected||x.input.counties*c.marketSegments!==expected.length)return true;
      for(const p of x.book.programs){
        const at=p.county*c.marketSegments+j;
        expected[at]=Number(expected[at])+p.balance;
      }
    }
  }
  return !!geo&&geo.some((v,i)=>v!==expected?.[i]);
}

function programJournalMismatch(c:Catalog,s:GameState,line:string,id:number,h:ServiceClose){
  const x=h.program;
  if(!x)return true;
  const rows=entriesBetween(s.bank.ledger,h.month,h.month).flatMap(e=>e.lines);
  const product=line==='hsa_custodian'?'hsa':'baas_program';
  function total(code:string,desk:boolean,positive:boolean){
    const account=leafOf(c.chart,code);
    return rows.reduce((n,l)=>n+(l.account===account&&(l.amount>0)===positive&&
      (desk?l.dims?.line==='business.'+id:l.dims?.product===product)?Math.abs(l.amount):0),0);
  }
  const principal=product==='hsa'?'2130':'2110',out=x.withdrawn+x.redemptions+x.payments;
  const cost=h.payroll+h.severance+h.fixed+h.termination+h.unitCost+h.shared+h.step+x.cost;
  return total(principal,false,false)!==x.loads||total(principal,false,true)!==out||
    total(c.roles.cash,false,true)!==x.loads||total(c.roles.cash,false,false)!==out+x.paidInterest||
    total('5120',false,true)!==x.interest||total(c.roles.cash,true,true)!==x.gross||
    total(c.roles.cash,true,false)!==cost||total(c.roles.interchangeIncome,true,false)!==x.interchange||
    total(c.config.authority.books.pickup,true,false)!==x.fees;
}
