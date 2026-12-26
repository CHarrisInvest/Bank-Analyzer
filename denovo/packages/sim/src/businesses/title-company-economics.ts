import {CLOSING_PRICES,type BusinessCase,type ClosingPrice} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import {roundHalfAway as round} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {GameState} from '../game/state';
import {indication} from './economics';
import {allocate,unpack} from './profit';
import {earn,meanPart,openFiles,reserveOf,sum} from './title-company-book';
import type {Desk} from './title-company';

/** A case of the study: files closed a month in an ordinary year, the part of them that refinances, the fee, whether it sells policies, and a year of dearer money. */
export interface TitleQuote {files:number;refi:number;price:ClosingPrice;sells:boolean;stress:boolean;/** What the company keeps of its income where a partner's office does the work (`partnerPart`, `standing`). Its own office leaves it out. */share?:number}
/** What it stands on: the bank's common costs charged to it a month, its setup, and what its owner has free. */
export interface TitleResources {shared:number;setup:number;cash:number}
/** What a file leaves after its own costs and the average of its mistakes, cents. */
export function perFile(c:Catalog,x:TitleQuote){
 const q=c.config.titleCompany,paid=earn(c.config,[1,0],x.price,x.sells).income*(1-x.refi)+earn(c.config,[0,1],x.price,x.sells).income*x.refi;
 return (x.share===undefined?paid-q.search-q.closing:paid*x.share)-q.errors.odds*(x.stress?q.study.errors:1)*meanPart(c.config,x.sells);
}
/**
 * Costs it carries at each number of files a month, one closer more for every `files` of them: every place where a
 * year turns from loss to gain or back, and a ramp to the size of the case with its setup, its losses and its tax.
 */
export function studyTitleCompany(c:Catalog,r:TitleResources,x:TitleQuote){
 const q=c.config.titleCompany,a=q.study,unit=perFile(c,x),closer=Math.round(q.salary*c.config.staffing.pay.loading/YEAR);
 const partner=x.share!==undefined,month=(n:number)=>n*unit-(partner?q.platform.partner:Math.max(1,Math.ceil(n/q.files))*closer+q.platform.own)-q.review-r.shared;
 const curve=Array.from({length:(partner?q.partner:a.most)+1},(_,files)=>({files,annual:round(YEAR*month(files))}));
 const crossings=curve.flatMap((to,i)=>{const from=curve[i-1];return from&&from.annual>=0!==to.annual>=0?[{from:from.files,to:to.files,up:to.annual>=0}]:[];});
 const volume=Math.min(partner?q.partner:Infinity,x.stress?x.files*a.quiet:x.files),rate=c.config.tax.federalRate+c.config.tax.stateRate;
 let total=-r.setup,trough=total,lastLoss=0,taxed=0;
 for(let m=1;m<=a.horizon;m++){
  const pretax=month(volume*Math.min(1,m/a.ramp));
  // Losses are carried forward against its own later income alone.
  const before=Math.max(0,taxed);taxed+=pretax;
  total+=pretax-rate*(Math.max(0,taxed)-before);trough=Math.min(trough,total);
  if(total<0)lastLoss=m;
 }
 const annual=round(YEAR*month(volume)),payback=lastLoss<a.horizon&&annual>0?lastLoss+1:null,need=round(-trough);
 return {x,unit:round(unit),curve,crossings,breakEven:crossings.find(k=>k.up)?.to??null,volume,annual,payback,need,cashGap:Math.max(0,need-r.cash)};
}
export type TitleStudy=ReturnType<typeof studyTitleCompany>;
/** Where a case falls against the bands frozen before any result. */
export function titleBands(c:Catalog,z:TitleStudy){
 const b=c.config.titleCompany.bands,[low,high]=z.x.sells?b.title:b.settlement,[soon,late]=b.months;
 return {files:z.breakEven===null?'never':z.breakEven<low?'below':z.breakEven>high?'above':'within',
  months:z.payback===null?'never':z.payback<soon?'soon':z.payback>late?'late':'within'} as const;
}
export function titleCases(c:Catalog):TitleQuote[]{
 const {files,refi}=c.config.titleCompany.study;
 return [true,false].flatMap(sells=>CLOSING_PRICES.flatMap(price=>files.flatMap(n=>refi.flatMap(part=>[false,true].map(stress=>({files:n,refi:part,price,sells,stress}))))));
}

/** What the company might fetch, and what a partner's office would cost instead. An indication: nobody has offered, and nothing is paid before a closing. */
export function titleValuation(c:Catalog,s:GameState,b:BusinessCase,d:Desk|undefined){
 const rows=d?.history.slice(-YEAR)??[],now=rows.at(-1),first=rows[0],line='business.'+b.id,annual=YEAR/Math.max(1,rows.length);
 const facts=rows.flatMap(h=>{const a=s.management.history[h.month];return a?allocate(unpack(c,a),a.method).filter(f=>f.entity>0&&f.product===line):[];});
 const revenue=round(annual*sum(facts.map(f=>f.noninterestIncome+f.ftp))),pretax=round(annual*sum(facts.map(f=>f.pretax)));
 // Quality: the part of its closings that went right, and of its months that paid what was due.
 const closed=sum(rows.map(h=>sum(h.closed))),quality=closed?(1-Math.min(1,sum(rows.map(h=>h.mistakes??0))/closed))*rows.filter(h=>!h.unpaid).length/rows.length:0;
 const growth=first&&sum(first.closed)&&now?sum(now.closed)/sum(first.closed)-1:0,worth=(stress:boolean)=>indication(c.config.profit,revenue,pretax,quality,growth,stress);
 const q=c.config.titleCompany,saved=round(annual*sum(rows.map(h=>h.payroll+h.files+h.fixed)))-YEAR*(q.platform.partner+q.review),income=round(annual*sum(rows.map(h=>h.income)));
 return {months:rows.length,revenue,pretax,quality,growth,
  sale:{indication:worth(false),adverse:worth(true),offer:b.offer??null,buyer:null,proceeds:0},
  conversion:!d||b.terms.route.mode==='partner'?null:{saved,income,/** The part of income at which a partner's office leaves as much as its own. */evenShare:income>0&&saved<=income?Math.min(1,1-saved/income):null,proceeds:0},
  obligations:{open:sum(openFiles(d?.book)),mistakes:reserveOf(d?.book),held:d?.book.held??0,unpaid:now?.unpaid??0}};
}
