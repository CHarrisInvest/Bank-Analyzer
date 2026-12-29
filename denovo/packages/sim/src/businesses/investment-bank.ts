import {bankingLine,type Security} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {MarketRates} from '../bank/market-rates';
import {spreadMultiple} from '../bank/securities-book';
import type {Climate,Kind,Mandate} from './capital-markets-book';

/**
 * What catalog 32 adds to the arithmetic of a capital markets desk (12 §4.6): shares priced off the
 * economy's own index, debt placed as agent, sales of companies that close or do not, and clients of
 * four kinds, each with its own answer to the market. Pure, like `capital-markets-book.ts`.
 */
/** The month's rates, with the level of share prices where the line deals in them. */
export interface Market extends MarketRates {readonly equity?:number}
export interface Engagement {issuer:number;par:number;spread:number;signed:number;due:number;index:number}

export const isBanking=(line:string|undefined)=>line===bankingLine;
/** The figures both kinds of desk have, each its own. */
export function figures(c:Catalog,line:string|undefined){return isBanking(line)?c.config.investmentBank:c.config.capitalMarkets;}
export const taxable=(security:Security)=>security==='corporate'||security==='equity';
const levelOf=(r:Market)=>r.equity??1;
export function flowOf(c:Catalog,x:{kind:Kind;security:Security}){
 const k=c.config.investmentBank.flow.kinds.find(k=>k.kind===x.kind&&k.security===x.security);
 if(!k)throw Error('No flow of this kind');
 return k;
}
/** A client's shares per unit of their offer price: they move with the market, somewhat more than it, and are worth nothing at worst. */
export function sharePrice(c:Catalog,r:Market,index:number){
 return Math.max(0,1+c.config.investmentBank.shares.beta*(levelOf(r)/index-1));
}
/** The part of a placement investors take. Under the least a client accepts, none of it is placed. */
export function placeable(c:Catalog,r:Market,noise:number){
 const q=c.config.investmentBank.placement,taken=Math.min(1,Math.max(0,q.placed-q.stress*(spreadMultiple(c,r)-1)+q.noise*noise));
 return taken<q.least?0:taken;
}
/** The chance that a sale closes: it falls with share prices since the mandate and with credit stress. */
export function closing(c:Catalog,r:Market,index:number){
 const q=c.config.investmentBank.completion;
 return Math.min(q.most,Math.max(q.least,q.likely+q.shares*(levelOf(r)/index-1)-q.stress*(spreadMultiple(c,r)-1)));
}
/** How busy a kind of business is against an ordinary month. */
function pace(c:Catalog,r:Market,x:Climate,q:{rates:number;stress:number;growth:number;shares:number}){
 const {least,most}=c.config.investmentBank.flow;
 return Math.min(most,Math.max(least,1-q.rates*x.rise-q.stress*(spreadMultiple(c,r)-1)+q.growth*x.gap+q.shares*(x.shares??0)));
}
/** The same for one kind of mandate alone. */
export const kindActivity=(c:Catalog,r:Market,x:Climate,k:{climate:{rates:number;stress:number;growth:number;shares:number}})=>pace(c,r,x,k.climate);
/** The same for the desk as a whole: mandates to be expected, against those of an ordinary month. */
export function bankActivity(c:Catalog,r:Market,x:Climate){
 const {kinds}=c.config.investmentBank.flow;
 return kinds.reduce((n,k)=>n+k.monthly*pace(c,r,x,k.climate),0)/kinds.reduce((n,k)=>n+k.monthly,0);
}
function sizeAt(c:Catalog,par:number,u:number){
 const q=c.config.investmentBank.flow;
 return Math.max(1,Math.round(par*(1+q.vary*(2*u-1))/q.denomination))*q.denomination;
}
function spreadAt(c:Catalog,r:Market,spread:number,widening:number,u:number){
 return Math.round(1e6*spread*(1+c.config.investmentBank.flow.noise*(2*u-1))*(1+widening*(spreadMultiple(c,r)-1)))/1e6;
}
export function bankDrawable(c:Catalog,r:Market,x:Mandate){
 const q=c.config.investmentBank.flow,k=q.kinds.find(k=>k.kind===x.kind&&k.security===x.security);
 const within=(v:number,at:(u:number)=>number)=>v>=at(0)&&v<=at(1);
 return !!k&&!x.qualified&&x.par%q.denomination===0&&k.months.includes(x.months)&&Math.round(1e6*x.spread)/1e6===x.spread&&
  k.sizes.some(z=>within(x.par,u=>sizeAt(c,z.par,u))&&within(x.spread,u=>spreadAt(c,r,z.spread,k.widening,u)));
}
/** The most clients a month can bring. */
export const bankDraws=(c:Catalog)=>c.config.investmentBank.flow.draws*c.config.investmentBank.flow.kinds.length;
/** The invented clients who ask about the coming month, kind by kind, numbered like the municipal desk's. */
export function bankSolicit(c:Catalog,r:Market,month:number,bankers:number,x:Climate,first:number,draw:()=>number):Mandate[]{
 const q=c.config.investmentBank.flow,out:Mandate[]=[];
 for(const k of q.kinds){
  const chance=Math.min(1,k.monthly*(1+q.banker*(bankers-1))*pace(c,r,x,k.climate)/q.draws);
  for(let i=0;i<q.draws;i++){
   if(draw()>=chance)continue;
   let u=draw();
   const size=k.sizes.find(z=>(u-=z.weight)<0)??k.sizes[k.sizes.length-1] as (typeof k.sizes)[number];
   const par=sizeAt(c,size.par,draw()),months=Number(k.months[Math.min(k.months.length-1,Math.floor(draw()*k.months.length))]);
   out.push({issuer:(month+1)*1000+first+out.length,kind:k.kind,security:k.security,qualified:false,par,months,spread:spreadAt(c,r,size.spread,k.widening,draw())});
  }
 }
 return out;
}
