import {INSURED_LINES,type InsuredLine} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {periodRecord} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {netAssets} from '../bank/measures';
import type {EntityBooks} from './books';
import type {Close,Desk} from './insurer';

/**
 * An insurer's statutory capital (12 §4.5; 9.29): what a state asks of the company itself, reckoned
 * from its own books at a close and never kept. The bank's ratios read none of it. The group takes the
 * required minimum out of its regulatory capital (`corporate/capital.ts`).
 */
export const INSURANCE={due:'1660',recoverable:'1662',prepaid:'1664',unearned:'2380',reserves:'2382',payable:'2384',earned:'7192',ceded:'7193',claims:'8396',borne:'8397',commissions:'8398'} as const;
type ByLine=Readonly<Record<InsuredLine,number>>;
/** What the formula weighs, in cents: reserves and the last twelve months' premiums net of reinsurance, and the net loss of a year in a hundred. */
export interface Risks {
 cash:number;bonds:{government:number;other:number};receivables:number;recoverables:number;
 reserves:ByLine;premiums:ByLine;catastrophe:number;
}
/** To the next whole cent, unless what is over is only the dust of the arithmetic. */
const up=(x:number)=>Math.ceil(Number(x.toFixed(4)));
/** The authorized control level, and the required minimum: that level, and never less than the surplus a license asks for. */
export function riskCapital(c:Pick<Catalog,'config'>,x:Risks){
 const {capital:q,license}=c.config.insurer,each=(rates:ByLine,of:ByLine)=>INSURED_LINES.reduce((n,k)=>n+rates[k]*of[k],0);
 const parts={assets:q.cash*Math.max(0,x.cash)+q.bonds.government*x.bonds.government+q.bonds.other*x.bonds.other,
  credit:q.receivables*x.receivables+q.recoverables*x.recoverables,reserves:each(q.reserves,x.reserves),premiums:each(q.premiums,x.premiums),catastrophe:q.catastrophe*x.catastrophe};
 const total=Math.sqrt(Object.values(parts).reduce((n,v)=>n+v*v,0)),authorized=up(q.authorized*total);
 return {parts,total,authorized,required:Math.max(license.surplus,authorized)};
}
/**
 * What a company weighs with these balances. The accounts do not say which line a reserve or a premium is
 * of: its close does. Premiums are a year's of the policies in force, which is what twelve months wrote less
 * what was given back.
 */
export function risksOf(c:Catalog,balances:ArrayLike<number>,close:Pick<Close,'work'>|undefined):Risks{
 const at=(code:string)=>Number(balances[leafOf(c.chart,code)]),w=close?.work,{mix}=c.config.insurer.policies,force=w?.force??0;
 return {cash:at(c.roles.cash),bonds:{government:0,other:0},receivables:at(INSURANCE.due),recoverables:at(INSURANCE.recoverable)+at(INSURANCE.prepaid),
  reserves:{property:w?.reserves[0]??0,casualty:w?.reserves[1]??0},premiums:{property:force*mix.property,casualty:force*mix.casualty},catastrophe:0};
}
/** Tax assets count for nothing with a state, and the company's own rules reserve them in full. */
export const surplusOf=(c:Catalog,balances:ArrayLike<number>)=>
 netAssets(c,balances)-Math.max(0,Number(balances[leafOf(c.chart,c.roles.deferredTaxAsset)])+Number(balances[leafOf(c.chart,c.roles.deferredTaxValuationAllowance)]));
export const LEVELS=['','company','regulatory','authorized'] as const;
/** Under `authorized` nothing new is written. The two above it only warn. */
export type Level=(typeof LEVELS)[number];
function positionOf(c:Catalog,balances:ArrayLike<number>,released:boolean,close:Close|undefined){
 const surplus=surplusOf(c,balances),capital=riskCapital(c,risksOf(c,balances,close)),q=c.config.insurer.capital.levels;
 // A company that has paid its last claim has handed its license back.
 const required=released?0:capital.required,{authorized}=capital;
 const level:Level=released?'':surplus<required?'authorized':surplus<q.regulatory*authorized?'regulatory':surplus<q.company*authorized?'company':'';
 return {surplus,...capital,required,excess:surplus-required,ratio:required?surplus/required:null,level};
}
export type Standing=ReturnType<typeof positionOf>;
const released=(d:Desk,period:number)=>d.completed!==undefined&&d.completed<=period;
/** The position at a close the ledger still holds, or null where there was no insurer then. */
export function statutoryAt(c:Catalog,books:EntityBooks|undefined,id:number,period:number):Standing|null{
 const d=books?.insurers?.find(x=>x.id===id),child=books?.children.find(x=>x.scope===id);
 if(!d||!child||child.since>period)return null;
 return positionOf(c,periodRecord(child.ledger,period).closing,released(d,period),d.history.find(h=>h.month===period));
}
/** The position on the company's books as they stand, an open month's income and costs included. */
export function standingOf(c:Catalog,books:EntityBooks|undefined,id:number):Standing|null{
 const d=books?.insurers?.find(x=>x.id===id),child=books?.children.find(x=>x.scope===id);
 return d&&child?positionOf(c,child.ledger.balances,d.completed!==undefined,d.history.at(-1)):null;
}
/** What the group's own regulatory capital gives up for its insurers at a close. */
export function requiredOf(c:Catalog,books:EntityBooks|undefined,period:number){
 return (books?.insurers??[]).reduce((n,d)=>n+(statutoryAt(c,books,d.id,period)?.required??0),0);
}
/** Money that is its policyholders' and reinsurers': never lent against, never paid out. */
export function heldForPolicyholders(c:Catalog,balances:ArrayLike<number>){
 return 0-Number(balances[leafOf(c.chart,INSURANCE.unearned)])-Number(balances[leafOf(c.chart,INSURANCE.reserves)])-Number(balances[leafOf(c.chart,INSURANCE.payable)]);
}
