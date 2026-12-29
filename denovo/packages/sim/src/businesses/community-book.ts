import {COMMUNITY_KINDS,type communityConfig,type CommunityKind,type CommunityOrder,type CommunityPolicy,type CommunityTake,type FundTerms} from '@denovo/config';
import type {RiskWeightedItem} from '../bank/capital';
import {treasuryYield,type MarketRates} from '../bank/market-rates';
import {roundHalfAway as round} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import {monthlyHazard} from '../credit/losses';
import {expected,fundMonth,isFund,offered,possible,type Fund,type FundRules} from './community-funds';

/**
 * The arithmetic of catalog 37 (12 §4.7), apart from any state: what community development funds and banks
 * ask for, which offers a desk takes, what a month does to what it holds, and what it pays out at 11a.
 * A close is a function of the one before it and of its own record, so a save can replay it.
 */
export type Rules=typeof communityConfig;
export interface Offer {offer:number;kind:CommunityKind;amount:number;rate:number;months:number;draws:number;/** A tax credit fund's own terms. */fund?:FundTerms}
/**
 * One holding of the register. `amount` is what was promised and `funded` what has been paid out of it;
 * `balance` is what the books carry before any allowance. `late` counts the months since the borrower
 * stopped paying and `owed` is what it owed then. A share of a tax credit fund pays no rate: `fund` holds its
 * terms and what it should still bring.
 */
export interface Holding {id:number;kind:CommunityKind;opened:number;months:number;draws:number;amount:number;funded:number;balance:number;rate:number;owed:number;late:number;fund?:FundShare}
/** The rest of a fund's share: `service` is the first month that brings anything. */
export interface FundShare extends Pick<Fund,'service'|'credits'|'losses'|'got'>,Pick<FundTerms,'price'|'paper'> {}
export interface Deal {offer:Offer;amount:number;by:'order'|'policy'|'delegated'}
export interface Refusal {offer:number;by:Deal['by'];reason:string}
/** What the desk knew at lock. `room` is what the public welfare limit still leaves, `each` the most one borrower may owe the bank, both nothing (null) for a corporation of the holding company; `total` what a department head's shares are shares of. */
export interface Evidence {reason:string;capital:number;room:number|null;each:number|null;total:number;cash:number;slots:number}

export const unfunded=(h:Pick<Holding,'amount'|'funded'>)=>h.amount-h.funded;
const add=<T>(xs:readonly T[],f:(x:T)=>number)=>xs.reduce((n,x)=>n+f(x),0);
/** What is held and still promised, cents: each dollar once. */
export const committed=(book:readonly Holding[])=>add(book,h=>h.balance+unfunded(h));
export const promised=(book:readonly Holding[])=>add(book,unfunded);
export const carried=(book:readonly Holding[],kind?:CommunityKind)=>add(book,h=>kind&&h.kind!==kind?0:h.balance);
/** What is paid into tax credit funds and not yet run off. */
export const invested=(book:readonly Holding[])=>add(book,h=>h.fund?h.balance:0);
/** Loans three payments behind, or written down and waiting for what is left. */
export const overdue=(q:Rules,book:readonly Holding[])=>add(book,h=>h.kind==='loan'&&h.late>=q.loan.late?h.balance:0);
/** Loans one payment behind, and those further behind but not yet `overdue`: 30 and 60 days late. */
export const arrears=(q:Rules,book:readonly Holding[])=>({days30:add(book,h=>h.kind==='loan'&&h.late===1&&h.late<q.loan.late?h.balance:0),days60:add(book,h=>h.kind==='loan'&&h.late>1&&h.late<q.loan.late?h.balance:0)});
/** Months of interest only: until every draw is out. */
const quiet=(q:Rules,h:Pick<Holding,'draws'>)=>(h.draws-1)*q.loan.interval;
export const share=(q:Rules,amount:number,part:number)=>part===1?amount:Math.floor(amount*part/q.unit+1e-9)*q.unit;
/** What is paid out of a promise as it is signed. */
export const first=(amount:number,draws:number)=>Math.floor(amount/draws);

/** What the odds of a failure are times in a month: they rise as output falls under what it could be. */
export const cycleOf=(q:Rules,gap:number)=>Math.min(q.cycle.most,Math.max(q.cycle.least,1-q.cycle.response*gap));
const odds=(yearly:number,cycle:number)=>monthlyHazard(Math.min(1,yearly*cycle));
/** What a loan should repay in the month it is `age` months old, before the payment. */
const principal=(q:Rules,h:Holding,balance:number,age:number)=>age<=quiet(q,h)?0:age>=h.months?balance:balance/(h.months-age+1);

/** The allowance for a loan: the loss expected over its life, the month's own odds first and plain ones after. */
export function allowance(q:Rules,h:Holding,month:number,cycle:number){
 if(h.kind!=='loan')return 0;
 const {severity,failure,late,outlook}=q.loan;
 if(h.late)return h.late<late?round(h.owed*severity):0;
 const near=odds(failure,cycle),far=odds(failure,1),age=month-h.opened;
 let left=h.balance,alive=1,loss=0;
 for(let k=1;age+k<=h.months;k++){
  const p=k<=outlook?near:far;
  loss+=left*alive*p*severity;alive*=1-p;left-=principal(q,h,left,age+k);
 }
 return round(loss);
}
export const reserveOf=(q:Rules,book:readonly Holding[],month:number,cycle:number)=>add(book,h=>allowance(q,h,month,cycle));

export interface Service {
 book:Holding[];loanInterest:number;depositInterest:number;principal:number;returned:number;
 /** Written off loans, and lost on deposits at a failed bank. */chargedOff:number;lost:number;recovered:number;failed:number[];
 /** Of tax credit funds: credits earned, losses passed through, credits that will never come, credits taken back by the tax year they were earned in, and what of the cost was written down and ran off. */
 credits:number;losses:number;forgone:number;taken:[year:number,amount:number][];impaired:number;amortized:number;
}
/** A month nothing has happened in yet. */
export const quietMonth=(book:Holding[]):Service=>({book,loanInterest:0,depositInterest:0,principal:0,returned:0,chargedOff:0,lost:0,recovered:0,failed:[],credits:0,losses:0,forgone:0,taken:[],impaired:0,amortized:0});
/**
 * A month of what was held as it opened: what came in, what went bad and what was lost. `luck` is one
 * figure for each holding, between nothing and one; without any (a forecast, or an economy that is given)
 * nobody fails and the losses expected are taken bit by bit.
 */
export function service(q:Rules,opening:readonly Holding[],month:number,cycle:number,luck:readonly number[]|null,tax?:FundRules):Service {
 const out=quietMonth([]);
 for(const [i,x] of opening.entries()){
  if(x.fund){
   if(!tax||!isFund(x.kind))throw Error('Missing tax credit terms');
   const {failure,share:part}=q.funds[x.kind],p=odds(failure,cycle),hit=!!luck&&Number(luck[i])<p;
   const r=fundMonth(tax.credits,{...x.fund,kind:x.kind,amount:x.amount,funded:x.funded,balance:x.balance},month,tax.year(month),luck&&!hit?0:part,due(q,x,month-1)>0,tax.rate,luck?null:p);
   if(hit)out.failed.push(x.id);
   out.credits+=r.credit;out.losses+=r.loss;out.forgone+=r.lostCredit;out.impaired+=r.impaired;out.amortized+=r.amortized;
   for(const [y,n] of r.taken){const row=out.taken.find(t=>t[0]===y);if(row)row[1]+=n;else out.taken.push([y,n]);}
   if(r.fund){const {amount,balance,credits,losses,got}=r.fund;out.book.push({...x,amount,balance,fund:{...x.fund,credits,losses,got}});}
   continue;
  }
  const h={...x},age=month-h.opened,u=luck?Number(luck[i]):null;
  if(h.kind==='loan'){
   const {failure,severity,error,late,workout}=q.loan,p=odds(failure,cycle);
   if(!h.late&&u!==null&&u<p){h.owed=h.balance;h.amount=h.funded;out.failed.push(h.id);}
   if(h.late||h.owed){
    h.late++;
    if(h.late===late){const gone=round(h.owed*severity);h.balance-=gone;out.chargedOff+=gone;}
    if(h.late===late+workout){
     const cash=h.owed-round(h.owed*severity*(1+error*(u===null?0:2*u-1)));
     if(cash>=h.balance)out.recovered+=cash-h.balance;else out.chargedOff+=h.balance-cash;
     out.principal+=Math.min(cash,h.balance);h.balance=0;
    }
   }else{
    out.loanInterest+=round(h.balance*h.rate/YEAR);
    const paid=round(principal(q,h,h.balance,age));
    h.balance-=paid;out.principal+=paid;
    if(age>=h.months)h.amount=h.funded;
    if(u===null){const gone=round(h.balance*p*severity);h.balance-=gone;out.chargedOff+=gone;}
   }
  }else{
   const {failure,insured,severity,workout}=q.deposit,p=odds(failure,cycle);
   if(h.late){
    h.late++;
    if(h.late>workout){out.returned+=h.balance;h.balance=0;}
   }else if(u!==null&&u<p){
    // The insured part is paid at once. The rest is a claim on what the bank leaves.
    const paid=Math.min(insured,h.balance),rest=h.balance-paid,gone=round(rest*severity);
    out.returned+=paid;out.lost+=gone;out.failed.push(h.id);h.owed=rest;h.balance=rest-gone;h.late=1;
   }else{
    out.depositInterest+=round(h.balance*h.rate/YEAR);
    if(age>=h.months){out.returned+=h.balance;h.balance=0;}
    else if(u===null){const gone=round(Math.max(0,h.balance-insured)*p*severity);h.balance-=gone;out.lost+=gone;}
   }
  }
  if(h.balance||unfunded(h))out.book.push(h);
 }
 out.taken.sort((a,z)=>a[0]-z[0]);
 return out;
}

/** What a promise still has to pay out in a month, all its draws due by then together. */
export function due(q:Rules,h:Holding,month:number){
 if(h.late||!unfunded(h))return 0;
 const n=Math.min(h.draws,Math.floor((month-h.opened)/q.loan.interval)+1);
 // Less than what is paid, once a part of a fund has failed: then the next payment makes it up.
 return Math.max(0,(n===h.draws?h.amount:n*first(h.amount,h.draws))-h.funded);
}
/** What the holder had at 11a: the cash a draw may take, the part of it that new holdings may, and whether they fit the limit and capital. `own` is a corporation's: it has only its own money, and keeps what it has promised. */
export interface Means {raw:number;/** What the bank's credit lines add for its draws, as they would for a loan: only where cash falls short of them, and never for new holdings. */lines?:number;free:number;own:boolean;over:boolean;stands:boolean}
export interface Settlement {book:Holding[];drawn:number;lent:number;placed:number;/** Paid into tax credit funds, first payments and installments. */invested:number;/** Draws that found no cash. They wait whole. */missed:number;failed:string}
/** 11a: draws that are due first, each whole or not at all, then the month's new holdings, all of them or none. */
export function settle(q:Rules,opening:readonly Holding[],deals:readonly Deal[],month:number,x:Means,tax?:FundRules):Settlement {
 let raw=x.raw+(x.lines??0),drawn=0,missed=0,invested=0;
 const book=opening.map(h=>{
  const n=due(q,h,month);
  if(!n)return h;
  if(n>raw){missed+=n;return h;}
  raw-=n;if(h.fund)invested+=n;else drawn+=n;
  return {...h,funded:h.funded+n,balance:h.balance+n};
 });
 const firsts=add(deals,d=>first(d.amount,d.offer.draws)),needs=x.own?add(deals,d=>d.amount)+promised(book):firsts;
 const failed=!deals.length?'':x.over?'Public welfare limit':!x.stands?'Funded capital restriction':missed?'Draws waiting for cash':needs>x.free-drawn-invested?'Cash':'';
 let lent=0,placed=0;
 if(!failed)for(const {offer:o,amount} of deals){
  const paid=first(amount,o.draws);
  if(o.fund){
   if(!tax||!isFund(o.kind))throw Error('Missing tax credit terms');
   const {price,service,paper}=o.fund;
   invested+=paid;
   book.push({id:o.offer,kind:o.kind,opened:month,months:o.months,draws:o.draws,amount,funded:paid,balance:paid,rate:0,owed:0,late:0,
    fund:{price,paper,service:month+service,...expected(q,tax,o.kind,o.fund,amount,month),got:[]}});
   continue;
  }
  if(o.kind==='loan')lent+=paid;else placed+=paid;
  book.push({id:o.offer,kind:o.kind,opened:month,months:o.months,draws:o.draws,amount,funded:paid,balance:paid,rate:o.rate,owed:0,late:0});
 }
 return {book,drawn,lent,placed,invested,missed,failed};
}

export interface Choice {offers:readonly Offer[];book:readonly Holding[];order:CommunityOrder|undefined;policy:CommunityPolicy;evidence:Evidence;/** The rates and the odds of the last close. */rates:MarketRates;cycle:number;part:number}
export const matches=(o:Offer|undefined,t:CommunityTake)=>!!o&&o.kind===t.kind&&o.amount===t.amount&&o.rate===t.rate&&o.months===t.months&&o.draws===t.draws&&JSON.stringify(o.fund)===JSON.stringify(t.fund);
/** The month's new holdings: the player's signed takes, all of them or none, then what the policy may take inside the player's bounds, dearest over the Treasury yield first. */
export function choose(q:Rules,x:Choice){
 const {evidence:e,policy:p,part}=x,deals:Deal[]=[],refusals:Refusal[]=[];
 let used=0,spent=0;
 const sized=(o:Offer)=>share(q,o.amount,part);
 // A share of a fund is no loan: the lending limit says nothing of it.
 const bar=(o:Offer,n:number,taken:number,more:number,cash:number)=>e.reason||(taken>=e.slots?'Team capacity':!n?'Below one lot':!o.fund&&e.each!==null&&n>e.each?'Lending limit for one borrower':
  e.room!==null&&used+more+n>e.room?'Public welfare limit':spent+cash+n>e.cash?'Cash':'');
 const takes=x.order?.takes??[],picked=takes.map(t=>x.offers.find(o=>o.offer===t.offer&&matches(o,t)));
 let more=0,why='';
 for(const [i,o] of picked.entries()){why||=o?bar(o,sized(o),i,more,more):'Offer withdrawn or changed';more+=o?sized(o):0;}
 for(const [i,t] of takes.entries()){
  const o=picked[i];
  if(why||!o)refusals.push({offer:t.offer,by:'order',reason:why});else deals.push({offer:o,amount:sized(o),by:'order'});
 }
 if(!why){used=more;spent=more;}
 if(p.mode==='manual')return {deals,refusals};
 const by=p.mode,house=by==='delegated',over=(o:Offer)=>o.rate-treasuryYield(x.rates,o.months),held=committed(x.book);
 // Only the player signs a tax credit fund.
 const rest=x.offers.filter(o=>!o.fund&&!takes.some(t=>t.offer===o.offer)).sort((a,b)=>over(b)-over(a)||a.offer-b.offer);
 for(const o of rest){
  const n=sized(o),outside=!p[o.kind==='loan'?'loans':'deposits']?'Kind left out':n>Math.min(p.each,house?e.total*q.house.each:Infinity)?'Over the most of one holding':
   held+used+n>Math.min(p.total,house?e.total*q.house.share:Infinity)?'Over the most held':
   // The spread offered is kept to a hundredth of a point, and so is what it is compared with.
   o.kind==='loan'&&Math.round(1e4*over(o))<Math.round(1e4*p.spread)?'Under the least spread':house&&x.cycle>=q.house.odds?'Failures more likely than usual':'';
  const reason=outside||bar(o,n,deals.length,0,0);
  if(reason)refusals.push({offer:o.offer,by,reason});
  else{deals.push({offer:o,amount:n,by});used+=n;spent+=n;}
 }
 return {deals,refusals};
}

const kept=(x:number)=>Math.max(0,Math.round(1e4*x)/1e4);
/**
 * Who asks next: a short list, drawn afresh each month and numbered in turn from `asked`. Nobody asks twice, and
 * what is not taken goes elsewhere. The region has one list however many desks a group runs: each hears its turn of it.
 * A desk of the bank (`tax`) may hear of a tax credit fund besides.
 */
export function solicit(q:Rules,rates:MarketRates,month:number,asked:number,u:()=>number,desk=0,desks=1,tax?:FundRules){
 const out:Offer[]=[],pick=<T>(xs:readonly T[])=>xs[Math.min(xs.length-1,Math.floor(u()*xs.length))] as T;
 for(let i=0;i<q.flow.draws;i++){
  if(i%desks!==desk||u()>=q.flow.monthly/q.flow.draws)continue;
  const kind=u()<q.flow.deposits?'deposit' as const:'loan' as const,{sizes,months,spread:[low,high]}=q[kind];
  const amount=pick(sizes),term=pick(months),draws=kind==='loan'?pick(q.loan.draws):1;
  out.push({offer:(month+1)*1000+asked+out.length,kind,amount,rate:kept(treasuryYield(rates,term)+low+(high-low)*u()),months:term,draws});
 }
 if(tax&&u()<q.funds.monthly)out.push({offer:(month+1)*1000+asked+out.length,...offered(q,tax,month,u)});
 return out;
}
/** Whether an offer is one that could have been drawn at those rates. */
export function drawable(q:Rules,rates:MarketRates|null,o:Offer,fund?:{month:number;tax:FundRules}){
 if(!COMMUNITY_KINDS.includes(o.kind))return false;
 const {kind}=o;
 if(isFund(kind))return !!fund&&possible(q,fund.tax,fund.month,{...o,kind});
 if(o.fund)return false;
 const {sizes,months,spread:[low,high]}=q[kind],base=rates&&treasuryYield(rates,o.months);
 return sizes.includes(o.amount)&&months.includes(o.months)&&(o.kind==='loan'?q.loan.draws.includes(o.draws):o.draws===1)&&
  (base===null?o.rate>=0&&o.rate<1&&kept(o.rate)===o.rate:o.rate>=kept(base+low)&&o.rate<=kept(base+high)&&kept(o.rate)===o.rate);
}

/** Which part of the register a risk-weighted item is, or nothing where it is none of it. */
export const itemPart=(id:string)=>/^community:\d+:(loans|late|deposits|claims|funds|undrawn)$/.exec(id)?.[1];
/** What the register weighs (10 §3): loans at their own weight, more once three months late, deposits as claims on a bank, a claim on a failed one and a share of a fund like any other asset, and promises at what counts of them. */
export function riskItems(q:Rules,book:readonly Holding[],id:string,late:number):RiskWeightedItem[]{
 const past=overdue(q,book),claim=add(book,h=>h.kind==='deposit'&&h.late?h.balance:0),open=round(promised(book)*q.weights.undrawn);
 return [{id:id+':loans',exposure:carried(book,'loan')-past,weight:1},{id:id+':late',exposure:past,weight:late},
  {id:id+':deposits',exposure:carried(book,'deposit')-claim,weight:q.weights.deposit},{id:id+':claims',exposure:claim,weight:q.weights.claim},
  {id:id+':funds',exposure:invested(book),weight:q.weights.claim},
  {id:id+':undrawn',exposure:open,weight:1,offBalance:true as const}].filter(x=>x.exposure);
}
/** Months of interest only that a paying loan still has, and months until it or a deposit is repaid, counted from the start of `month`. */
export const runs=(q:Rules,h:Holding,month:number)=>({quiet:Math.max(0,h.opened+quiet(q,h)-month+1),until:Math.max(0,h.opened+h.months-month+1)});
/** Average life of what is paying, in months, by balance: what its funding is matched to. */
export function life(q:Rules,book:readonly Holding[],month:number){
 const live=book.filter(h=>!h.late);
 const total=carried(live);
 return total?Math.max(1,add(live,h=>{const {quiet:n,until}=runs(q,h,month+1);return h.balance*(h.kind==='deposit'?until:h.fund?(Math.max(0,h.fund.service-month)+until+1)/2:n+(until-n+1)/2);})/total):1;
}
