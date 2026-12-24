import type {BankConfig,InsurerCover} from '@denovo/config';
import {pow} from '../core/dmath';
import {MONTHS_PER_QUARTER as QUARTER,MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {RegionalModel} from '../regional/model';
import {bears,estimate,sum,type Accident} from './insurer-book';

/**
 * An insurer's cover against storms (12 §4.5; 9.29), pure: it draws nothing and posts nothing. The player
 * signs it for a year. The reinsurer bears of each storm what is over the retention, up to the limit. What
 * it owes is an asset of the company beside its claims, never a smaller claim: it comes in months after the
 * storm, as claims are paid, or is lost once if the reinsurer fails. Money is in cents.
 */
type Config=Pick<BankConfig,'insurer'|'agency'|'service'>;
/** Cover as signed, in force for twelve months from `from`. */
export interface Cover extends InsurerCover {from:number}
export const inForce=(x:Cover|undefined,month:number)=>!!x&&month>=x.from&&month<x.from+YEAR;
/** What the company bears itself of a storm. */
export const keeps=(x:Cover|undefined,loss:number)=>loss-(x?bears(x,loss):0);

/** Storms of one kind that may strike one county where the company has policies: how many a year, what the least and the most of them would cost it, and the tail between. */
export interface Peril {hazard:string;county:number;rate:number;least:number;most:number;shape:number}
/** Every storm that could cost the company something, by the shipped events a year and their law (`regional/model.ts`). `property` is a year's property premium by county. */
export function perilsOf(c:Config,regional:RegionalModel|null,counties:readonly number[],property:ArrayLike<number>):Peril[]{
 if(!regional)return [];
 const {values,insured}=c.insurer.catastrophe,{damagingLossShare,tailShape}=regional.config.hazards;
 return counties.flatMap((county,k)=>{
  const most=Number(property[k])*values*insured;
  return !(most>0)?[]:regional.hazards.flatMap(h=>{
   const rate=Number(h.damagingPerYear[county]??0),shape=Number(tailShape[h.id]);
   if(!(rate>0))return [];
   const smallest=Number(h.lossRate[county])/Number(h.frequency[county])*(shape-1)/shape;
   return [{hazard:h.id,county,rate,least:most*Math.min(1,Math.max(damagingLossShare,smallest)),most,shape}];
  });
 });
}
/** What storms are expected to cost in a year between two amounts of each. */
export function layerOf(xs:readonly Peril[],from:number,to:number){
 return sum(xs,x=>{
  const top=Math.min(to,x.most),start=Math.max(from,x.least),q=x.shape-1;
  const tail=(at:number)=>pow(x.least/at,q);
  return x.rate*(Math.max(0,Math.min(top,x.least)-from)+(top>start?x.least/q*(tail(start)-tail(top)):0));
 });
}
const kindOf=(c:Config,number:number)=>(number-1)%c.insurer.cover.reinsurers.length;
/** The reinsurers at work: one of each kind, under a new number when the last one failed. */
export function reinsurers(c:Config,failed:readonly number[]){
 const all=c.insurer.cover.reinsurers;
 return all.map((_,i)=>i+1+all.length*new Set(failed.filter(n=>kindOf(c,n)===i)).size);
}
export const labelOf=(number:number)=>'Reinsurer '+number;
export interface Terms {counties:readonly number[];/** A year's property premium of the company, and of the whole market, by county. */property:ArrayLike<number>;market:ArrayLike<number>;/** The property premium the year is priced for. */basis:number;failed:readonly number[];retention:number;limit:number}
/** What each reinsurer asks for a year of this cover. One that would ask as much as it could lose offers nothing. */
export function offersOf(c:Config,regional:RegionalModel|null,x:Terms):InsurerCover[]{
 const q=c.insurer.cover,{retention,limit,basis}=x,own=sum(Array.from(x.property),Number),weights=own>0?x.property:x.market,all=sum(Array.from(weights),Number);
 const expected=layerOf(perilsOf(c,regional,x.counties,Array.from(weights,w=>all?w*basis/all:0)),retention,retention+limit);
 return reinsurers(c,x.failed).flatMap((reinsurer,i)=>{
  const r=q.reinsurers[i],premium=r?Math.ceil(Math.max(r.least*limit,r.load*expected)):limit;
  return premium<limit?[{reinsurer,retention,limit,premium,basis}]:[];
 });
}

/** A month between the company and its reinsurers. */
export interface Cession {
 cover?:Cover;/** The month's cost of cover: a twelfth of the premium, more where it covers more than was priced, and what was paid ahead to a reinsurer that failed. */cost:number;
 paid:number;prepaid:number;/** What the month's cost was over the premium, paid the month after. */payable:number;
 /** Claims reinsurers take on, as they are estimated; what is lost with one that failed; and what they paid. */borne:number;lost:number;collected:number;
 recoverable:number;/** The part of it that is on claims still to be paid. */open:number;
 failed?:number[];
}
/** The month's price of the cover, a quarter paid ahead at a time. Above the premium it was priced for, the rest is owed to the month after. */
function priced(x:Cover,month:number,property:number){
 const k=month-x.from,by=(n:number)=>Math.round(x.premium*n/YEAR),part=by(k+1)-by(k),cost=Math.round(part*Math.max(1,property/x.basis)),ahead=k-k%QUARTER+QUARTER;
 return {cost,quarter:k%QUARTER?0:by(ahead)-by(k),prepaid:by(ahead)-by(k+1),payable:cost-part};
}
/** What the month's cover costs, and what passes for it. What was paid ahead for cover that has gone is lost. */
export function chargeOf(prior:Cession|undefined,cover:Cover|undefined,month:number,property:number){
 const x=cover?priced(cover,month,property):{cost:prior?.prepaid??0,quarter:0,prepaid:0,payable:0};
 return {cost:x.cost,paid:x.quarter+(prior?.payable??0),prepaid:x.prepaid,payable:x.payable};
}
/** The quarter due as a cover is signed. */
export const depositOf=(x:InsurerCover)=>priced({...x,from:0},0,0).quarter;
const heldOf=(c:Config,a:Accident,month:number)=>a.cover?bears(a.cover,estimate(c,a,month))-a.cover.received:0;
/** Claims without what reinsurers that have failed would have borne: what they still owed is lost, once. */
export function forsaken(c:Config,xs:readonly Accident[],failed:readonly number[],month:number){
 let lost=0;
 const accidents=xs.map(a=>{
  if(!a.cover||!failed.includes(a.cover.reinsurer))return a;
  lost+=heldOf(c,a,month-1);
  const rest={...a};
  delete rest.cover;
  return rest;
 });
 return {accidents,lost};
}
/**
 * The month's cession, on claims as they are estimated now and paid up to the last close. `cover` is what is
 * in force after any failure; a company with nobody left to cover lets it go, and what was paid ahead with it.
 */
export function ceded(c:Config,xs:readonly Accident[],x:{month:number;prior:Cession|undefined;cover:Cover|undefined;property:number;lost:number;failed:readonly number[]}){
 const {month,prior,cover,lost,failed}=x;
 if(!cover&&!lost&&!failed.length&&!prior?.prepaid&&!prior?.payable&&!xs.some(a=>a.cover))return {accidents:xs.slice(),cession:undefined};
 let borne=0,collected=0,recoverable=0;
 const accidents=xs.map(a=>{
  if(!a.cover)return a;
  const now=bears(a.cover,estimate(c,a,month)),paid=month>=a.month+c.insurer.cover.delay?bears(a.cover,a.paid)-a.cover.received:0;
  borne+=now-(a.month<month?bears(a.cover,estimate(c,a,month-1)):0);collected+=paid;recoverable+=now-a.cover.received-paid;
  return paid?{...a,cover:{...a.cover,received:a.cover.received+paid}}:a;
 });
 const cession:Cession={...(cover?{cover}:{}),...chargeOf(prior,cover,month,x.property),borne,lost,collected,recoverable,open:0,...(failed.length?{failed:failed.slice()}:{})};
 return {accidents,cession};
}
/** Of what reinsurers owe, the part on claims the company has yet to pay. */
export const openPart=(c:Config,xs:readonly Accident[],month:number)=>sum(xs,a=>a.cover?bears(a.cover,estimate(c,a,month))-bears(a.cover,a.paid):0);
/** Every reinsurer the company would lose something to. */
export const reliedOn=(cover:Cover|undefined,xs:readonly Accident[])=>[...new Set([...(cover?[cover.reinsurer]:[]),...xs.flatMap(a=>a.cover?[a.cover.reinsurer]:[])])].sort((a,b)=>a-b);
/** The chance a reinsurer fails in a month. */
export const failureOdds=(c:Config,number:number)=>(c.insurer.cover.reinsurers[kindOf(c,number)]?.default??0)/YEAR;
