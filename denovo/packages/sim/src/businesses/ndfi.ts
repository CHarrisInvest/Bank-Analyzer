import { interrupted } from '../shocks/interrupted';
import { type BusinessCase, type NdfiInput, type NdfiOrders } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { basis, afterHaircut } from './abl';
import { materialThreshold } from '../bank/material';
import { totalDeposits } from '../bank/measures';
import { capitalRoom } from '../bank/capital';
import { hashString, hex64 } from '../core/hash';
import { debit, credit, post, entriesBetween } from '../accounting/ledger';
import { roundHalfAway as round, cents } from '../core/money';
import type { Rng } from '../core/rng';
import { decisionsOf, type EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';

import { demandInputs } from '../game/credit';
import type { Desk, Plan } from './service';
import { ruleHolds } from './who-decides';

export const ndfiProduct = 'ndfi_fund_finance';
const product = (c: Catalog) => c.loans.findIndex(p => p.id === ndfiProduct);

interface Investor {
  id: number; pledge: string; original: number; uncalled: number; called: number;
  due: number; collected: number; lost: number; failed: boolean; excluded: boolean;
}
interface Facility {
  id: number; borrower: string; sponsor: number; opened: number; expires: number; limit: number;
  spread: number; specialty: boolean; investors: Investor[]; enforceable: boolean;
  funded: number; pending: number; late: number; arrears: number; deferred: number;
  deficiency: number; material: boolean; audited: number; estate: number;
  /** Interest missed since the file stopped accruing, in cents: income when the borrower catches up, and never if it fails. */
  missed?: number;
  callOrder?: { month: number; amount: number }; failedAt?: number; releaseAt?: number; cureAt?: number; proceeds?: number; proceedsAt?: number;
}
export interface Book { next: number; lines: Facility[]; successor?: string; commonDefault?: true; commonExcluded?: true; failedSponsors?: number[] }
const NO_FILE = 'The business has no such borrower.', FAILED = 'That borrower has failed. What it owes is settled by a sale or a release alone.';
/** Why an order for one borrower would not be taken; null where it would. */
export function ndfiNoticeBar(n: NdfiOrders['notices'][number], old: Book | undefined, month: number, exit: boolean): string | null {
  const f = old?.lines.find(x => x.id === n.id);
  if (!f) return NO_FILE;
  if (f.specialty && (n.call || n.enforceable !== undefined)) return 'A finance company has no investors to call on.';
  if (n.status === 'discharge' || n.status === 'liquidate')
    return f.failedAt === undefined ? 'That borrower has not failed.' : f.failedAt !== n.failedAt ? 'It did not fail in that month.' : n.call !== undefined || n.amount !== undefined ? 'A failed borrower’s investors cannot be called on again, and it draws no more.' :
      n.status === 'discharge' ? (!f.pending ? 'No draw of that borrower’s waits to be paid.' : f.releaseAt !== undefined ? 'Its draw is being released already.' : null) :
      !f.estate ? 'Nothing is left to be claimed from that borrower.' : f.proceeds !== undefined ? 'What it left is being sold already.' : Number(n.proceeds) > f.estate ? 'It is more than that borrower owes.' : null;
  if (f.failedAt !== undefined) return FAILED;
  if (n.status === 'renew' && exit) return 'The business is winding down and renews no line.';
  if (n.status === 'renew' && f.expires !== month) return 'A line can be renewed only in the month it ends.';
  if (n.status === 'withdraw' && (!f.pending || f.releaseAt !== undefined)) return 'No draw of that borrower’s waits to be paid.';
  if (n.status === 'missed' && !f.funded) return 'That borrower owes nothing.';
  if (n.status === 'cure' && (f.cureAt !== undefined || (!f.late && !f.deficiency))) return 'That borrower is neither behind nor short of collateral.';
  if (n.amount !== undefined && (f.pending > 0 || n.amount + f.funded > f.limit || month >= f.expires || n.status !== 'normal')) return 'That borrower’s line is not open to such a draw.';
  if (n.call !== undefined && (n.status !== 'normal' || month >= f.expires || !!f.callOrder || n.call > f.funded - f.investors.reduce((v, i) => v + i.called, 0)))
    return 'Its investors are called on already for all that is drawn, or the line has ended.';
  return null;
}
export function ndfiBar(o: NdfiOrders, old: Book | undefined, month: number, exit: boolean): string | null {
  const live = old?.lines ?? [], known = live.flatMap(f => f.investors);
  if (o.successor) {
    if (!exit) return 'Its service is handed over only while the business winds down. Close it first.';
    if (old?.successor) return 'Its service is handed over already.';
    if (!live.length) return 'It has no borrowers left to hand over.';
  }
  if (o.sponsors?.some(id => !live.some(f => f.sponsor === id && f.failedAt === undefined))) return NO_FILE;
  if ([...o.defaults ?? [], ...o.delayed ?? [], ...o.excluded ?? []].some(id => !known.some(i => i.id === id && !i.failed))) return 'The business has no such investor.';
  return o.notices.map(n => ndfiNoticeBar(n, old, month, exit)).find(why => why !== null) ?? null;
}
export const invalidNdfiOrders = (o: NdfiOrders, old: Book | undefined, month: number, exit: boolean) => ndfiBar(o, old, month, exit) !== null;
// Underwrite the entire commitment on the prior close. Existing tenders
// rank ahead of discretionary growth, including after suspension or runoff.
export function lockNdfi(parts: EngineParts, s: GameState, d: Desk, b: BusinessCase, a: Plan, netCash: number, seniorCash: number, priorRisk: number) {
  const { catalog: c, config: { ndfi: q } } = parts;
  const t = b.terms.ndfi;
  if (!t) throw Error('Missing ndfi mandate');
  const cap = s.bank.capital, group = s.organization.parent?.review, chosen = decisionsOf(s);
  const value = cap?.totalCapital ?? 0;
  // Capital may stand under nothing in a bank not closed yet (10 §10): the limits are then nothing.
  const single = Math.max(0, Math.floor(value * Math.min(q.house, c.config.material.lendingLimit.shareOfCapital * chosen.material.houseLimitShare)));
  const prior = d.history.at(-1)?.ndfi;
  const disrupted = interrupted(s, d.id);
  const authorized = !!(a.authority && a.operational && a.staffing && a.funding && t.reviewed && t.accepted &&
    a.month < t.expires && !disrupted && !s.runs.player.months && cap?.wellCapitalized && !cap.deNovoLeverageShortfall &&
    !s.enforcement.held && s.compliance.strength.length && !(group && (group.restricted || group.plan.deficient || (!group.size.small && !group.capital.minimumMet))) &&
    t.limit <= single && !(a.policy.mode !== 'manual' && ruleHolds(d.history.at(-1))));
  const deposits = totalDeposits(c, s.bank.ledger.balances);
  const floor = deposits * chosen.minimumCashShareOfDeposits;
  const available = netCash - seniorCash;
  const team = c.config.service.pools.ndfi;
  const cashRoom = Math.floor(available - floor - a.fixed - a.payroll - a.severance - a.termination -
    a.prices * (team.step + (a.opening + a.room) * (team.each + q.audit)) - (prior?.unused ?? 0));
  const cash = Math.max(0, cashRoom);
  const limits = cap && capitalRoom(cap, chosen.capitalTargets).byTarget;
  const risk = priorRisk +
    (prior?.unused ?? 0) * (1 - Number(c.loanCommitmentConversion[product(c)]));
  const cet1 = Math.floor((limits?.cet1 ?? 0) - risk), total = Math.floor((limits?.total ?? 0) - risk);
  const { cet1: cet1Target, total: totalTarget, leverage: leverageTarget } = chosen.capitalTargets;
  const leverage = Math.floor((limits?.leverage ?? 0) * leverageTarget);
  const underwriting = {
    openingEntries: entriesBetween(s.bank.ledger, a.month, a.month).length, netCash, deposits, cashFloor: chosen.minimumCashShareOfDeposits,
    seniorCash, seniorRisk: priorRisk, priorUnused: prior?.unused ?? 0, serviceRoom: a.room,
    equity: cap?.cet1 ?? 0, totalCapital: value, tier1: cap?.tier1 ?? 0, rwa: cap?.riskWeightedAssets ?? 0,
    leverageAssets: cap?.leverageAssets ?? 0, leverageTarget, houseLimitShare: chosen.material.houseLimitShare, authorized
  };
  const headroom = Math.min(cet1, total);
  const capital = Math.max(0, headroom);
  const eligible = authorized && cashRoom >= 0 && headroom >= 0 && leverage >= 0;
  const aggregate = Math.max(0, Math.floor(value * q.aggregate));
  a.room = eligible ? Math.max(0, Math.floor(Math.min(a.room, cash / t.limit, capital / t.limit, aggregate / t.limit - a.opening))) : 0;
  if (disrupted) { a.limit = 0; a.operational = false; }
  if (!a.room) { a.portable = 0; a.transferred = !!d.history.at(-1)?.transferred; }
  const orders = d.ndfiOrders ?? { notices: [] };
  delete d.ndfiOrders;

  const stock = (id: string) => round((parts.markets?.assets.loanTam.meta.nationalPools.find(x => x.id === id)?.banks ?? 0) * 100);
  const fund = stock('fundFinance'), specialty = stock('otherNonbankFinancial');
  const equityReturn = s.macro?.values[c.macro.layout.at.equityReturn] ?? 0;
  const tightening = s.macro ? demandInputs(c, s.macro).tighteningBusiness : 0;
  const demand = Math.max(0, 1 + equityReturn - Math.max(0, tightening));
  const flow = (t.segment === 'fund' ? 0 : specialty) + (t.segment === 'specialty' ? 0 : fund);
  return { underwriting, orders, disrupted, exit: d.exit !== undefined, eligible, cash, capital, cet1, total, leverage,
    cet1Target, totalTarget, single, aggregate, demand, fund, specialty, flow, equityReturn, tightening };
}

type Rules = Catalog['config']['ndfi'];
export function investorBase(investors: Pick<Investor,'uncalled'|'failed'|'excluded'>[], limit: number, q: Rules, advance: number, stress: number) {
  const uncalled = investors.reduce((v, i) => v + i.uncalled, 0);
  const cap = basis(uncalled, q.concentration);
  const eligible = investors.reduce((v,i) => v + (i.failed || i.excluded ? 0 : Math.min(i.uncalled, cap)), 0);
  return { uncalled, eligible, available: Math.min(limit, basis(afterHaircut(eligible, q.tighten, stress), advance)) };
}

// One common LP, distinct legal commitments. Calls move face out of the
// borrowing base immediately. A failed call cannot be scheduled again.
function investors(q: Rules, id: number, fund: string, face: number): Investor[] {
  return Array.from({length:q.investors}, (_,j) => {
    const original = Math.floor(face / q.investors) + Number(j < face % q.investors);
    return { id: j ? id * q.investors + j : 1, pledge: fund + '/' + j, original,
      uncalled:original, called:0, due:0, collected:0, lost:0, failed:false, excluded:false };
  });
}

/** What is promised to each house, its funds and its finance companies together and a line that failed until it is settled, cents: what one house is held to as a line is opened or renewed. */
export function promisedByHouse(lines: readonly Pick<Facility, 'sponsor' | 'limit'>[]): Map<number, number> {
  const houses = new Map<number, number>();
  for (const f of lines) houses.set(f.sponsor, (houses.get(f.sponsor) ?? 0) + f.limit);
  return houses;
}
export function clearNdfi(c: Catalog, b: BusinessCase, a: Plan, old: Book, input: NdfiInput) {
  const t = b.terms.ndfi, q = c.config.ndfi, p = c.loans[product(c)];
  if (!t || !p) throw Error('Missing NDFI terms');
  const { month } = a, { orders, stress } = input;
  const factor = c.config.service.pricing[a.price];
  const share = b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1;
  const terms = (specialty: boolean) => specialty ? q.specialty : {
    ...p.credit, months: p.term.months, upfront:p.fees.upfront, spread:p.rate.spread, usage:q.usage
  };
  const remaining = { fund:input.fund, specialty:input.specialty };
  // Sponsor failures and impairment of the common investor follow
  // the relationship even after its first pledged fund has run off.
  const failedSponsors = [...new Set([...(old.failedSponsors??[]), ...(orders.sponsors??[])])];
  const commonDefault = old.commonDefault || orders.defaults?.includes(1);
  const commonExcluded = old.commonExcluded || orders.excluded?.includes(1);
  const groups = promisedByHouse(old.lines);
  for (const f of old.lines) remaining[f.specialty ? 'specialty' : 'fund'] -= f.limit;
  const pace = Math.floor(q.contacts * input.demand / (1 + c.config.service.outsideWeight * factor));
  const asked = input.eligible && input.flow ? Math.min(Math.max(0,q.maximum-old.lines.length), pace + Math.floor(a.portable)) : 0;
  const additions: Facility[] = [];
  let next = old.next;
  for (let j=0; j<Math.min(asked,a.room); j++) {
    const id = next, borrower = 'ndfi/' + b.id + '/' + id, limit = t.limit;
    let specialty = t.segment === 'specialty' || (t.segment === 'mixed' && id % 2 === 0);
    if (t.segment === 'mixed' && remaining[specialty?'specialty':'fund'] < limit) specialty = !specialty;
    const key = specialty ? 'specialty' : 'fund';
    let sponsor = 1 + (id-1) % q.sponsors;
    for (let k=0; k<q.sponsors && (failedSponsors.includes(sponsor) || (groups.get(sponsor)??0)+limit>input.single); k++)
      sponsor = 1 + sponsor % q.sponsors;
    const exposure = (groups.get(sponsor) ?? 0) + limit;
    if (remaining[key] < limit || exposure > input.single || failedSponsors.includes(sponsor)) break;
    groups.set(sponsor,exposure); remaining[key] -= limit; next++;
    const r = terms(specialty);
    additions.push({id, borrower, limit, sponsor, specialty, opened:month, expires:month+r.months, spread:r.spread*factor,
      investors:specialty?[]:investors(q,id,borrower,limit*q.multiple), enforceable:true,
      funded:0,pending:0,late:0,arrears:0,deferred:0,deficiency:0,estate:0,audited:month,
      material: limit >= materialThreshold(c.config.material, input.underwriting.totalCapital)});
  }
  const won = additions.length, moved = Math.min(won,Math.floor(a.portable));
  const transfer = !!(input.exit && orders.successor?.accepted && orders.successor.consent && !input.disrupted);
  const successor = transfer ? orders.successor?.name : old.successor;
  const tape = [], lines: Facility[] = [];
  let blocked=0, frozen=0, discharged=0, draw=0, paid=0, charged=0, recovered=0, interest=0, received=0, fees=0, earned=0, partner=0, renewed=0;
  let balance=0, pending=0, unused=0, base=0, deficiency=0, estate=0, late=0, deferred=0, performing=0, receivable=0, refinanced=0;
  let calls=0, collections=0, failedCalls=0, audits=0, acl=0, reserve=0, expected=0;
  for (const prior of [...old.lines,...additions]) {
    const f = {...prior,investors:prior.investors.map(i=>({...i}))};
    const n = orders.notices.find(x=>x.id===f.id), status=n?.status, r=terms(f.specialty);
    const held: boolean = input.disrupted || !!n?.hold || tape.length + a.backlog >= a.limit;
    const audit: boolean = !held && (month===f.opened || month-f.audited>=q.auditEvery);
    if (audit) { audits++; f.audited=month; }
    const stale = month-f.audited>=q.auditEvery;
    const failure = f.failedAt===undefined && (status==='failed' || input.defaults.includes(f.id) || orders.sponsors?.includes(f.sponsor) ||
      (f.late>=q.chargeAfter && status!=='cure' && f.cureAt===undefined));
    if (n?.call) f.callOrder={month,amount:n.call};
    if (n?.enforceable!==undefined) f.enforceable=n.enforceable;
    if (status==='withdraw'||status==='discharge') f.releaseAt=month;
    if (status==='cure') f.cureAt=month;
    if (status==='liquidate' && n?.proceeds!==undefined) { f.proceeds=n.proceeds; f.proceedsAt=month; }
    let collected=0, called=0, failed=0, advance=0, receipt=0, coupon=0, fee=0, yieldFee=0, liquidated=0;
    for (const i of f.investors) {
      if ((i.id===1 && commonExcluded) || orders.excluded?.includes(i.id)) i.excluded=true;
      if ((i.id===1 && commonDefault) || orders.defaults?.includes(i.id)) i.failed=true;
      if (i.failed) { failed+=i.called; i.lost+=i.called; i.called=0; }
      if (!held && !failure && f.failedAt===undefined && i.called && i.due<=month && !orders.delayed?.includes(i.id)) {
        collected+=i.called; i.collected+=i.called; i.called=0;
      }
    }
    const cure = f.cureAt!==undefined && !held;
    if (cure) delete f.cureAt;
    const releasing=f.releaseAt!==undefined;
    if (releasing && !held) { discharged+=f.pending; f.pending=0; delete f.releaseAt; }
    if (failure) {
      delete f.callOrder; delete f.cureAt; f.failedAt=month; f.estate=f.funded; charged+=f.funded; f.funded=0; f.arrears=0; delete f.missed;
      yieldFee=f.deferred; f.deferred=0;
    }
    let available=0;
    if (f.failedAt!==undefined) {
      frozen+=f.pending; unused+=f.pending; reserve+=f.pending;
      // Final external proceeds settle the whole claim, including open
      // calls. No separate collection or second liquidation is possible.
      if (!held && f.proceeds!==undefined) {
        const support=f.specialty?f.estate:f.enforceable?f.investors.reduce((v,i)=>v+(i.failed||i.excluded?0:i.uncalled+i.called),0):0;
        liquidated=Math.min(f.proceeds,f.estate,support);
        if (liquidated || !f.proceeds) {
          recovered+=liquidated; f.estate=0; f.investors=[];
        }
        delete f.proceeds; delete f.proceedsAt;
      }
    } else {
      if (status==='missed' || (!held && f.late && !cure)) f.late++;
      else if (cure) f.late=0;
      const pool = () => !f.enforceable || stale ? 0 : f.specialty ? afterHaircut(f.limit,q.tighten,stress) :
        investorBase(f.investors,f.limit,q,t.advance,stress).available;
      available=pool();
      const renew=status==='renew' && !held && !f.late && !f.pending && input.eligible && !input.exit &&
        available>=f.funded && available>0 && (groups.get(f.sponsor)??0)<=input.single && old.lines.length*t.limit<=input.aggregate;
      if (renew) { renewed++; f.expires=month+r.months; f.spread=r.spread*factor; }
      const live=month<f.expires;
      if (renew || month===f.opened) {
        const gross=round(f.limit*r.upfront);
        fee=round(gross*share); fees+=fee; partner+=gross-fee; f.deferred+=fee;
      }
      if (!held && !f.late && f.pending && f.pending+f.funded<=available) {
        advance=f.pending; draw+=advance; f.funded+=advance; f.pending=0;
      } else blocked+=f.pending;
      const coming=round(f.funded*Math.max(0,input.sofr+f.spread)/12);
      if (f.late<q.stopAfter) {
        performing+=f.funded;
        f.arrears+=coming;
        yieldFee=Math.min(f.deferred,round(f.deferred/Math.max(1,f.expires-month)));
      } else {
        // Off income, and owed by the borrower until it catches up.
        f.missed=(f.missed??0)+f.arrears+coming; f.arrears=0;
      }
      // Sweep collected LP cash once. The fund itself owes the balloon.
      receipt=Math.min(collected,f.funded);
      if (!held && !f.late) {
        coupon=f.arrears+(f.missed??0); f.arrears=0; delete f.missed;
        if (!live) {
          if (!f.specialty) refinanced+=round((f.funded-receipt)*(p.term.refinancedShare??0));
          receipt=f.funded;
        } else if (cure) receipt=Math.max(receipt,f.funded-available);
      }
      f.funded-=receipt; paid+=receipt;
      if (!live && !f.funded && !f.pending) yieldFee=f.deferred;
      f.deferred-=yieldFee;
      const outstanding=f.investors.reduce((v,i)=>v+i.called,0);
      if (live && !held && f.enforceable && !f.specialty && (f.callOrder || (month-f.opened)%q.callEvery===0 || f.funded>available)) {
        let need=Math.min(f.callOrder?.amount??f.funded,Math.max(0,f.funded-outstanding));
        delete f.callOrder;
        for (const i of f.investors) {
          if (!need || i.failed || i.excluded || i.called) continue;
          i.called=Math.min(need,i.uncalled); need-=i.called; i.uncalled-=i.called;
          i.due=month+q.lag; called+=i.called;
        }
        available=pool();
      }
      f.deficiency=Math.max(0,f.funded-available);
      if (live && !f.late && !f.pending && !releasing) {
        const target=Math.min(available,round(f.limit*(r.usage+q.stressDraw*stress)));
        f.pending=n?.amount??(held?0:Math.max(0,target-f.funded));
      }
      const undrawn=live?f.limit-f.funded:f.pending;
      const nco=r.ttcNco+stress*(r.severeNco-r.ttcNco);
      const life=Math.max(1,f.expires-month)/12;
      acl+=round(f.funded*(f.late?r.lgd:nco*life)); reserve+=round(undrawn*nco*life);
      expected+=f.funded*r.ttcNco/12;
      unused+=undrawn; balance+=f.funded; deferred+=f.deferred; base+=available;
      if (f.late) late+=f.funded;
      deficiency+=f.deficiency;
    }
    received+=coupon; receivable+=f.arrears; interest+=coupon+f.arrears-prior.arrears;
    earned+=yieldFee; pending+=f.pending; estate+=f.estate;
    calls+=called; collections+=collected; failedCalls+=failed;
    // Capital calls may repay a late fund's principal. Its file stays open for the interest it still owes.
    if ((f.failedAt===undefined && month<f.expires)||f.funded||f.pending||f.estate||f.arrears||f.missed) lines.push(f);
    tape.push({id:f.id, specialty:f.specialty, sponsor:f.sponsor, audit, held, stale, available, called, collected, failed,
      advance, receipt, coupon, fee, yieldFee, liquidated, renew:status==='renew' && f.expires>month});
  }
  return {input,inputCheck:hex64(hashString(JSON.stringify(input))),book:{next,lines,...(successor?{successor}:{}),
    ...(failedSponsors.length?{failedSponsors}:{}),...(commonDefault?{commonDefault:true as const}:{}),...(commonExcluded?{commonExcluded:true as const}:{})},
    won,moved,asked,stock:lines.length,lost:old.lines.length+won-lines.length,pace,remaining,transfer,renewed,
    blocked,frozen,discharged,draw,paid,charged,recovered,interest,received,fees,earned,partner,
    balance,pending,unused,base,deficiency,estate,late,deferred,performing,receivable,refinanced,
    calls,collections,failedCalls,audits,cost:round(audits*q.audit*a.prices),acl,reserve,expected:round(expected),
    commitment:balance+unused,rate:Math.max(0,input.sofr+terms(t.segment==='specialty').spread*factor),tape};
}
export type Ndfi = ReturnType<typeof clearNdfi>;
export function competeNdfi(c: Catalog, s: GameState, b: BusinessCase, a: Plan, old: Book | undefined, lock: ReturnType<typeof lockNdfi>, risk: Rng | null) {
  const stress=Math.max(0,Math.min(1,1-lock.demand));
  const defaults=(old?.lines??[]).filter(f=>{
    const r=f.specialty?c.config.ndfi.specialty:c.loans[product(c)]?.credit;
    return risk && r && f.failedAt===undefined && risk.uniform()<(r.ttcNco+stress*(r.severeNco-r.ttcNco))/r.lgd/12;
  }).map(f=>f.id);
  const x=clearNdfi(c,b,a,old??{next:1,lines:[]},{...lock,sofr:s.rates.sofr,stress,defaults});
  if (lock.orders.notices.length || lock.orders.defaults || lock.orders.sponsors || lock.orders.delayed || lock.orders.excluded)
    s.changes.push({month:a.month,area:'materialLoans',mode:'manual',kind:'action',control:'business.ndfi.files',unit:'text',to:JSON.stringify(lock.orders)});
  if (x.won || x.calls || x.collections || x.failedCalls || x.blocked || x.charged || x.recovered || x.deficiency || x.late || x.transfer || x.renewed || x.discharged)
    s.businesses.events.push({month:a.month,id:b.id,message:'NDFI new '+x.won+', renewals '+x.renewed+', cents called '+x.calls+', collected '+x.collections+', failed calls '+x.failedCalls+', blocked '+x.blocked+', deficient '+x.deficiency+', late '+x.late+', charged '+x.charged+', recovered '+x.recovered+', released '+x.discharged+(x.transfer?', servicing transferred only':'')});
  return x;
}
export function ndfiPosition(c: Catalog, x: Ndfi, month: number) {
  return {
    product: product(c), balance: x.balance, unused: x.unused, pending: x.pending, draw: x.draw, charged: x.charged, recovered: x.recovered,
    interest: x.interest, receivable: x.receivable, earned: x.earned, acl: x.acl, reserve: x.reserve, frozen: x.frozen, rate: x.rate,
    positions: x.book.lines.filter(f => f.funded).map(f => ({
      amount: f.funded, late: f.late, performing: f.late < c.config.ndfi.stopAfter,
      nonaccrual: f.late >= c.config.ndfi.stopAfter, rate: Math.max(0, x.input.sofr + f.spread), months: Math.max(1, f.expires - month)
    }))
  };
}
export function postNdfi(c: Catalog, s: GameState, phase: 'originations' | 'accrual') {
  const d = s.entityBooks?.services?.desks.findLast(d => d.pool === 'ndfi' && d.completed === undefined);
  const h = d?.history.at(-1), x = h?.ndfi;
  if (!x || !h) return;
  const { loans, ledger } = s.bank;
  const i = product(c), p = c.loans[i];
  if (!p) throw Error('Missing ndfi loan');
  const entry = (dr: string, cr: string, n: number, source: string) => {
    if (!n) return;
    const dims = { product: p.id };
    post(c.chart, ledger, { period: h.month, phase, source, lines: [debit(dr, cents(n), dims), credit(cr, cents(n), dims)] });
  };
  if (phase === 'originations') {
    loans.grid.ndfi = ndfiPosition(c, x, h.month);
    entry(p.ledger.balance, c.roles.cash, x.draw, 'loans.drawn');
    entry(c.roles.cash, p.ledger.balance, x.paid, 'loans.principalRepaid');
    entry(c.roles.cash, c.roles.deferredLoanFees, x.fees, 'loans.feesCollected');
    loans.deferredFees[i] = Number(loans.deferredFees[i]) + x.fees;
  } else {
    const ar = c.roles.accruedInterestReceivable;
    if (x.interest < 0) entry(p.ledger.interestIncome, ar, -x.interest, 'loans.interestReversed');
    else entry(ar, p.ledger.interestIncome, x.interest, 'loans.interestAccrued');
    entry(c.roles.cash, ar, x.received, 'loans.interestCollected');
    entry(c.roles.deferredLoanFees, p.ledger.interestIncome, x.earned, 'loans.feesEarned');
    loans.interest[i] = x.interest;
    loans.deferredFees[i] = Number(loans.deferredFees[i]) - x.earned;
  }
}
