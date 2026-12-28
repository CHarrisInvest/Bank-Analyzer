import type {BusinessCase} from '@denovo/config';
import type {GameState} from '../game/state';
import {taxLate,type EntityBooks,type Subsidiary} from './books';

/** What holds of every company of the group and of every desk, whatever its line. */
/** `owed`: a processor's debt to the bank, beside its bills. */
interface Row {month:number;unpaid?:number;owed?:number}
interface Desk {id:number;exit?:number|undefined;completed?:number|undefined;history:readonly Row[]}
const desksOf=(e:EntityBooks):Desk[]=>[...(e.services?.desks??[]),...(e.communities??[]),...(e.titleCompanies??[]),...(e.dataServices??[]),...(e.syndications??[]),...(e.underwriters??[]),
 ...(e.insurers??[]),...(e.swaps??[]),...(e.trusts??[]),...(e.leases??[]),...(e.sba??[]),...(e.servicing??[])] as Desk[];
export const deskAt=(e:EntityBooks|undefined,id:number)=>e&&desksOf(e).find(d=>d.id===id);
const childOf=(e:EntityBooks|undefined,id:number):Subsidiary|undefined=>e?.children.find(x=>x.scope===id);

/**
 * The last month a desk had anything of its own in, once it is over; null while it is not, or where it keeps no months. Many a desk goes on being closed
 * each month after that, with nothing in it. A mortgage, servicing or guaranteed lending office keeps no date: its end is read from its closes.
 */
export function endedIn(s:Pick<GameState,'entityBooks'|'mortgages'|'meta'>,b:Pick<BusinessCase,'id'>):number|null{
 const month=s.meta.monthIndex,d=deskAt(s.entityBooks,b.id);
 if(!deskDone(s,b,month))return null;
 if(d?.completed!==undefined)return d.completed;
 const rows=s.mortgages?.find(x=>x.id===b.id)?.history??d?.history??[],open=rows.findLastIndex(h=>!deskDone(s,b,h.month+1));
 return rows[open+1]?.month??null;
}

/** What the last month cost a company's office, cents: its people, systems and work. */
export function costAt(e:EntityBooks|undefined,id:number){
 const h=deskAt(e,id)?.history.at(-1) as (Row&Partial<Record<(typeof PARTS)[number]|'cost',number>>)|undefined;
 return !h?0:h.cost??PARTS.reduce((n,k)=>n+(h[k]??0),0);
}
const PARTS=['payroll','severance','fixed','termination','unitCost','shared','step'] as const;
/** What a company had not paid at the close before `month`: its bills, and income tax past its date. */
export function owedBefore(s:Pick<GameState,'entityBooks'>,id:number,month:number){
 const h=deskAt(s.entityBooks,id)?.history.findLast(h=>h.month<month);
 return (h?.unpaid??0)+(h?.owed??0)+taxLate(childOf(s.entityBooks,id),month-1);
}
/** Whether its opening is paid for: a restart then asks its owner for nothing more, and no cash for it. A company's is paid as it is committed; one of the bank's own desks, or an addition to one, is there once it is. */
export function openingPaid(s:Pick<GameState,'entityBooks'|'mortgages'>,b:Pick<BusinessCase,'id'>){
 const e=s.entityBooks,child=childOf(e,b.id);
 if(child)return child.committed!==null;
 return !!deskAt(e,b.id)||!!s.mortgages?.some(d=>d.id===b.id)||!!partOf(e,b.id);
}
/** The desk a service of treasury management or of the trust department is part of, once it is paid for. */
export const partOf=(e:EntityBooks|undefined,id:number)=>e?.services?.desks.find(d=>[...(d.modules??[]),...(d.fiduciary??[])].some(m=>m.id===id));
/**
 * Whether nothing is left by `month` of a business that was closed, told by its line's own books: everybody is served, nothing is owed or claimed,
 * and its people are paid off. The one word for it: the screens call it over by this, a company's money goes home by it, and its line may be
 * proposed again by it. One that was never set up has nothing to wind down. A service of treasury management ends with the month it is told to; one
 * of the trust department keeps its clients, and its share of the department's costs, until the department has none.
 */
export function discharged(s:GameState,b:BusinessCase,month:number):boolean{
 if(b.status!=='runoff')return false;
 const e=s.entityBooks,child=childOf(e,b.id),host=partOf(e,b.id);
 if(host)return !host.fiduciary||deskDone(s,host,month);
 if(child?child.committed!==null:openingPaid(s,b))return deskDone(s,b,month);
 return b.effective!==null&&b.effective<month&&(!child||child.since<month);
}
/** Whether a desk that winds down has nobody left to serve and nothing left to pay: a company's, or one of the bank's own. */
export function deskDone(s:Pick<GameState,'entityBooks'|'mortgages'>,b:Pick<BusinessCase,'id'>,month:number){
 const e=s.entityBooks;
 const office=s.mortgages?.find(d=>d.id===b.id),servicer=e?.servicing?.find(d=>d.id===b.id),guaranteed=e?.sba?.find(d=>d.id===b.id);
 if(office){
  const h=office.history.findLast(h=>h.month<month);
  return office.exit!==undefined&&!!h&&h.month>office.exit&&!office.pools.length&&!office.processors&&!h.processors&&!h.stock&&!h.locked&&!h.exposure&&!h.claim&&!h.expense;
 }
 if(servicer){
  const h=servicer.history.findLast(h=>h.month<month);
  return servicer.exit!==undefined&&!!h&&h.month>servicer.exit&&!servicer.seats&&!servicer.cohorts.length&&!servicer.due.length&&!h.stock&&!h.claim&&!h.advances&&!h.trust&&!h.unpaid&&!h.cost;
 }
 // It bears the costs of every loan it made, the part the bank kept as well, until the last is repaid.
 if(guaranteed){
  const h=guaranteed.history.findLast(h=>h.month<month);
  return guaranteed.exit!==undefined&&!!h&&h.month>guaranteed.exit&&!guaranteed.seats&&!h.held&&!h.stock&&!h.claim&&!h.cost;
 }
 const d=deskAt(e,b.id);
 return !!d&&d.completed!==undefined&&d.completed<month;
}
