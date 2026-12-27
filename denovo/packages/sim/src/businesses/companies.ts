import type {BusinessCase} from '@denovo/config';
import type {GameState} from '../game/state';
import {discharged} from './agency-license';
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
 return !!deskAt(e,b.id)||!!s.mortgages?.some(d=>d.id===b.id)||!!e?.services?.desks.some(d=>[...(d.modules??[]),...(d.fiduciary??[])].some(m=>m.id===b.id));
}
/**
 * Whether a company has wound down by `month`: everybody is served, nothing is owed and its people are paid off. One that
 * was never set up has nothing to wind down. A mortgage or servicing office keeps no date of it, so it is read from its last close.
 */
export function woundDown(s:GameState,b:BusinessCase,month:number){
 if(b.status!=='runoff')return false;
 if(discharged(s,b,month))return true;
 const e=s.entityBooks,child=childOf(e,b.id);
 if(!child)return false;
 if(child.committed===null)return b.effective!==null&&b.effective<month&&child.since<month;
 return deskDone(s,b,month);
}
/** Whether a desk that winds down has nobody left to serve and nothing left to pay: a company's, or one of the bank's own. */
export function deskDone(s:Pick<GameState,'entityBooks'|'mortgages'>,b:Pick<BusinessCase,'id'>,month:number){
 const e=s.entityBooks;
 const office=s.mortgages?.find(d=>d.id===b.id),servicer=e?.servicing?.find(d=>d.id===b.id);
 if(office){
  const h=office.history.findLast(h=>h.month<month);
  return office.exit!==undefined&&!!h&&h.month>office.exit&&!office.pools.length&&!office.processors&&!h.processors&&!h.stock&&!h.locked&&!h.exposure&&!h.claim&&!h.expense;
 }
 if(servicer){
  const h=servicer.history.findLast(h=>h.month<month);
  return servicer.exit!==undefined&&!!h&&h.month>servicer.exit&&!servicer.seats&&!servicer.cohorts.length&&!servicer.due.length&&!h.stock&&!h.claim&&!h.advances&&!h.trust&&!h.unpaid&&!h.cost;
 }
 const d=deskAt(e,b.id);
 return !!d&&d.completed!==undefined&&d.completed<month;
}
