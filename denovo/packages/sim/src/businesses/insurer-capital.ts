import {INSURED_LINES,type InsuredLine} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {periodRecord} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {netAssets} from '../bank/measures';
import type {EntityBooks} from './books';
import type {Close,Desk} from './insurer';
import {keeps,type Cover} from './insurer-cover';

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
/** The storm of a hundred years to a company with so much premium in force, less what its cover would bear of it. */
export const netStorm=(c:Pick<Catalog,'config'>,worst:number|undefined,cover:Cover|undefined,force:number)=>keeps(cover,Math.round((worst??0)*force*c.config.insurer.policies.mix.property));
/**
 * What a company weighs with these balances. The accounts do not say which line a reserve or a premium is
 * of: its close does. Premiums are a year's of the policies in force, which is what twelve months wrote less
 * what was given back, and less what a year of its cover costs; reserves are less what reinsurers bear of
 * claims still to be paid. Bonds count at cost, by whose they are. The storm of a hundred years is the one worst
 * storm of such a year, on the policies in force.
 */
export function risksOf(c:Catalog,balances:ArrayLike<number>,close:Pick<Close,'work'>|undefined):Risks{
 const at=(code:string)=>Number(balances[leafOf(c.chart,code)]),w=close?.work,{mix}=c.config.insurer.policies,force=w?.force??0,x=w?.cession,[government,other]=w?.float?.held??[0,0];
 return {cash:at(c.roles.cash),bonds:{government,other},receivables:at(INSURANCE.due),recoverables:at(INSURANCE.recoverable)+at(INSURANCE.prepaid),
  reserves:{property:(w?.reserves[0]??0)-(x?.open??0),casualty:w?.reserves[1]??0},
  premiums:{property:Math.max(0,force*mix.property-(x?.cover?.premium??0)),casualty:force*mix.casualty},catastrophe:netStorm(c,w?.worst?.[1],x?.cover,force)};
}
/**
 * What a state counts of its equity. Tax assets count for nothing, and the company's own rules reserve all but
 * those on its bonds in full. Investment-grade bonds stand at cost, so what the market makes of them, and the
 * tax on that, is left out until they are sold.
 */
export function surplusOf(c:Catalog,balances:ArrayLike<number>){
 const at=(code:string)=>Number(balances[leafOf(c.chart,code)]),{deferredTaxAsset,deferredTaxValuationAllowance,deferredTaxLiability}=c.roles;
 return netAssets(c,balances)-at(c.config.securities.ledger.unrealized)-Math.max(0,at(deferredTaxAsset)+at(deferredTaxValuationAllowance))-at(deferredTaxLiability);
}
export const LEVELS=['','company','regulatory','authorized'] as const;
/** Under `authorized` nothing new is written. The two above it only warn. */
export type Level=(typeof LEVELS)[number];
function positionOf(c:Catalog,balances:ArrayLike<number>,released:boolean,close:Close|undefined){
 const surplus=surplusOf(c,balances),capital=riskCapital(c,risksOf(c,balances,close)),q=c.config.insurer.capital.levels;
 // A company that has paid its last claim has handed its license back.
 const required=released?0:capital.required,{authorized}=capital;
 // Under this its state takes it over: a share of the control level alone, so that a small company short of its minimum surplus is not.
 const floor=up(c.config.insurer.capital.takeover*authorized);
 const level:Level=released?'':surplus<required?'authorized':surplus<q.regulatory*authorized?'regulatory':surplus<q.company*authorized?'company':'';
 return {surplus,...capital,required,excess:surplus-required,ratio:required?surplus/required:null,level,floor,lost:!released&&surplus<floor};
}
export type Standing=ReturnType<typeof positionOf>;
const released=(d:Desk,period:number)=>d.completed!==undefined&&d.completed<=period;
/** The position at a close the ledger still holds, or null where there was no insurer then. */
export function statutoryAt(c:Catalog,books:EntityBooks|undefined,id:number,period:number):Standing|null{
 const d=books?.insurers?.find(x=>x.id===id),child=books?.children.find(x=>x.scope===id);
 if(!d||!child||child.since>period)return null;
 return positionOf(c,periodRecord(child.ledger,period).closing,released(d,period),d.history.find(h=>h.month===period));
}
/** What would have brought the company to its legal minimum at a close, and not a cent more: the money itself counts among its assets. */
export function cureOf(c:Catalog,books:EntityBooks|undefined,id:number,period:number){
 const d=books?.insurers?.find(x=>x.id===id),child=books?.children.find(x=>x.scope===id);
 if(!d||!child||child.since>period)return 0;
 const balances=periodRecord(child.ledger,period).closing.slice(),cash=leafOf(c.chart,c.roles.cash),close=d.history.find(h=>h.month===period);
 let paid=0;
 for(;;){
  const {excess}=positionOf(c,balances,released(d,period),close);
  if(excess>=0)return paid;
  paid-=excess;balances[cash]=Number(balances[cash])-excess;
 }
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
/** Cash that is its policyholders' and reinsurers', never lent against and never paid out: what it owes them, less the bonds it has bought with their money, at what they are worth. What a reinsurer owes on a claim frees no cash before it is paid. */
export function heldForPolicyholders(c:Catalog,balances:ArrayLike<number>){
 const at=(code:string)=>Number(balances[leafOf(c.chart,code)]),{availableForSale,unrealized}=c.config.securities.ledger;
 return Math.max(0,0-at(INSURANCE.unearned)-at(INSURANCE.reserves)-at(INSURANCE.payable)-at(availableForSale)-at(unrealized));
}
/**
 * The bonds of the group's insurers for the group's risk weights, which know the bonds and not only the
 * account, and what is marked on them: at cost where the bank keeps its own marks out of capital, as the
 * group then does with these. `left` is what such marks take out of common equity and out of assets.
 */
export function insurerBonds(c:Catalog,books:EntityBooks|undefined,period:number){
 const items:{id:string;exposure:number;value:number;weight:number}[]=[];
 let oci=0,marks=0;
 for(const d of books?.insurers??[]){
  const child=books?.children.find(x=>x.scope===d.id),f=d.history.findLast(h=>h.month===period)?.work?.float;
  if(!child||child.since>period)continue;
  const {closing}=periodRecord(child.ledger,period),at=(code:string)=>Number(closing[leafOf(c.chart,code)]),{availableForSale,unrealized}=c.config.securities.ledger;
  const cost=at(availableForSale),mark=at(unrealized),tax=child.history.find(h=>h.period===period)?.tax.ociAsset??0;
  oci-=Number(closing[c.chart.aoci]);marks+=mark+tax;
  if(!cost)continue;
  const other=Math.min(cost,f?.held[1]??cost),value=Math.min(cost+mark,f?.value[1]??cost+mark),{classes}=c.config.insurer.float;
  for(const [id,exposure,worth] of [[classes.government,cost-other,cost+mark-value],[classes.other,other,value]] as const)
   if(exposure)items.push({id:'insurer:'+d.id+':'+id,exposure,value:worth,weight:c.config.securities.classes.find(x=>x.id===id)?.riskWeight??1});
 }
 return {items,oci,marks};
}
