import {INSURANCE_PRICES,type BusinessCase} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {OPENING_PERIOD,periodRecord} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {GameState} from '../game/state';
import {cancelling,claimsDue,claimsOf,ending,factorOf,handedOver,payClaims,policiesOf,premiumOf,renewable,reservesOf,sum,ticketOf,turn,type Policies} from './insurer-book';
import {INSURANCE} from './insurer-capital';
import type {Close,Desk} from './insurer';
import {agencySoldIn,billOf,followers,money,openTo,priceOf,quoteOf,reachOf,registerOf,stillAppointed,take,type Work} from './insurer-policies';

/** What a save says of an insurer's policies and claims, worked again from what each close recorded and tied to its ledger. */
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const whole=(...xs:unknown[])=>xs.every(n=>Number.isSafeInteger(n)&&Number(n)>=0);
const signed=(...xs:unknown[])=>xs.every(n=>Number.isSafeInteger(n));
const pair=(xs:unknown,f:(...ns:unknown[])=>boolean)=>Array.isArray(xs)&&xs.length===2&&f(...xs);
const positive=(...xs:unknown[])=>xs.every(n=>Number.isFinite(n)&&Number(n)>0);
/** What the ledger must hold at a month's end, and what must have passed through it in the month, as its close gives them. Nothing is reinsured, so those accounts are empty. */
const balances=(w:Work|undefined):[string,number][]=>[[INSURANCE.due,w?.due??0],[INSURANCE.unearned,0-(w?.unearned??0)],[INSURANCE.reserves,0-(w?w.reserves[0]+w.reserves[1]:0)],
 [INSURANCE.recoverable,0],[INSURANCE.prepaid,0],[INSURANCE.payable,0]];
const flows=(w:Work|undefined):[string,number][]=>[[INSURANCE.earned,0-(w?.earned??0)],[INSURANCE.claims,w?sum([...w.incurred,...w.developed],n=>n):0],[INSURANCE.commissions,w?w.commission+w.tax:0],
 [INSURANCE.ceded,0],[INSURANCE.borne,0]];
function malformed(w:Work){
 return !INSURANCE_PRICES.includes(w.price)||typeof w.cause!=='string'||!signed(w.commission,w.tax,w.group.commission)||
  !whole(w.ceiling,w.room,w.offered,w.portable,w.waiting,w.refused,w.renewed,w.won,w.placed,w.cancelled,w.moved,w.written,w.force,w.base,w.unearned,w.earned,w.covered,w.late,w.due,w.short,w.group.claim)||
  !pair(w.refunds,whole)||!pair(w.incurred,whole)||!pair(w.developed,signed)||!pair(w.paid,whole)||!pair(w.reserves,whole)||!pair(w.luck,positive)||!pair(w.error,positive);
}
export function invalidPolicies(c:Catalog,s:GameState,d:Desk,b:BusinessCase,packet:boolean,tick:boolean){
 const child=s.entityBooks?.children.find(x=>x.scope===d.id),{route}=b.terms,name=b.terms.insurer?.company??'',{history}=d,book=d.book,last=history.at(-1),q=c.config.insurer;
 if(!child)return true;
 const {ledger}=child,first=ledger.firstPeriod??OPENING_PERIOD,written=history.length?!!history[0]?.work:!!book;
 if(d.completed!==undefined?!!book:written!==!!book)return true;
 if(!written)return d.moves!==undefined||d.appointment!==undefined||history.some(h=>h.work||h.stock||h.queue);
 const free=route.mode==='liftout'?1-route.disputeRisk:0,arrived=history.some(h=>h.seats);
 if(!whole(d.moves??0)&&d.moves!==free||Number(d.moves??0)>1||(d.moves!==undefined)!==(route.mode==='liftout'&&(arrived||packet&&d.moves!==undefined)))return true;
 // From the first month on record every policy and claim is worked again; a bounded copy starts in the middle, and a month's own check reads what it has just written.
 const replay=!packet&&!tick,from=tick?Math.max(0,history.length-2):0;
 let now:Policies={outside:[],agency:[],accidents:[]};
 for(let i=from;i<history.length;i++){
  const h=history[i] as Close,prev=history[i-1],w=h.work,m=h.month,before=prev?.work;
  if(!w||malformed(w)||prev&&!before)return true;
  const factor=factorOf(c.config,w.price),refunds=w.refunds[0]+w.refunds[1],open=openTo(h);
  if(h.stock!==policiesOf(c.config,w.base)||h.queue!==policiesOf(c.config,w.waiting/factor)||w.written!==w.renewed+w.won+w.placed||
    !open&&(w.offered||w.renewed||w.won||w.room)||w.luck.some((x,k)=>x!==1&&!w.covered||w.error[k]!==1&&!w.covered)||w.late&&h.paid)return true;
  const record=m>=first?periodRecord(ledger,m):null,off=(values:Float64Array)=>([code,n]:[string,number])=>values[leafOf(c.chart,code)]!==n;
  if(record&&(balances(w).some(off(record.closing))||flows(w).some(off(record.activity))))return true;
  if(!prev&&m!==Number(d.paid)+1)continue;
  if(w.unearned!==(before?.unearned??0)+w.written-refunds-w.earned||w.reserves.some((x,k)=>x!==(before?.reserves[k]??0)+Number(w.incurred[k])+Number(w.developed[k])-Number(w.paid[k])))return true;
  // Who came, against the room there was; those who waited come first and nobody waits twice.
  const sales=take(w.offered,before?.waiting??0,Math.max(0,w.room-w.renewed-w.placed));
  if(!same(sales.won,w.won)||w.refused!==sales.refused||w.waiting!==(open?sales.waiting:0)||w.portable>w.offered||w.portable>Math.round(followers(c,d,route,w.price,m)))return true;
  // No more was offered than its agents could bring of a full market.
  const most=reachOf(c,d,route,h.seats,m)*q.agents.volume*(book?.rate??1)/q.agents.carriers*q.policies.offers[w.price]*factor;
  if(w.offered-w.portable>most+1)return true;
  const given=h.order?.appointment;
  if(given?!same(w.appointment,given):w.appointment&&!same(w.appointment,before?.appointment)||!w.appointment&&before?.appointment&&before.group.claim)return true;
  // Where the agency's own closes are at hand, both say the same of the policies it placed.
  const agent=w.appointment&&s.entityBooks?.services?.desks.find(x=>x.id===w.appointment?.agency),seen=agent&&(agent.history[0]?.month??Infinity)<m;
  if(!w.appointment&&(w.placed||w.group.commission||w.group.claim))return true;
  if(!w.appointment||seen){
   const bill=billOf(s,w.appointment,m),books=money(c,{sold:w.renewed+w.won,placed:w.placed,refunds:w.refunds,bill});
   if(books.commission!==w.commission||books.tax!==w.tax||books.due!==w.due||!same(books.group,w.group))return true;
   const x=agent?.history.findLast(z=>z.month===m)?.agency?.inputs.company;
   if(seen&&x&&(x.name!==name||x.share!==(open?w.appointment?.share:0)||w.placed>x.room||x.room>w.room))return true;
  }
  if(!replay)continue;
  const register=registerOf(c,s,w.appointment,name,m),price=priceOf(c,h.policy,history.slice(0,i)),kept=before?before.force-ending(now.outside,m)-ending(now.agency,m):0;
  if(w.price!==price)return true;
  if(m>first){
   const quote=quoteOf(c,{policy:h.policy,price,reason:h.reason,seats:h.seats,cost:h.cost,kept,renewals:renewable(c.config,now,m,price),balances:periodRecord(ledger,m-1).closing,prior:prev});
   if(quote.cause!==w.cause||quote.ceiling!==w.ceiling||quote.room!==w.room||register&&agencySoldIn(s,w.appointment,m)?.room!==quote.agency)return true;
  }
  const policies=register?now:handedOver(now),renewed=open?Math.min(w.room,renewable(c.config,policies,m,price)):0;
  if(w.renewed!==renewed||w.cancelled!==cancelling(c.config,policies,m))return true;
  const done=turn(c.config,now,m,{price,renewed,won:w.won,moved:w.moved,agency:register}),all=[...done.policies.outside,...done.policies.agency];
  if(done.placed!==w.placed||!same(done.refunds,w.refunds)||done.earned!==w.earned||done.covered!==w.covered||premiumOf(all)!==w.force||sum(all,x=>x.base)!==w.base)return true;
  const claims=claimsOf(c.config,done.policies,m,done.covered,w.luck,w.error),due=claimsDue(c.config,claims.accidents,m),settled=payClaims(c.config,claims.accidents,m,w.paid[0]+w.paid[1]);
  if(!same([claims.incurred,claims.developed,settled.paid],[w.incurred,w.developed,w.paid])||w.late!==due-w.paid[0]-w.paid[1])return true;
  now={...done.policies,accidents:settled.accidents};
 }
 if(!book)return d.appointment!==undefined;
 const w=last?.work,m=last?.month??Number(d.paid),all=[...book.outside,...book.agency];
 if(d.appointment?!same(d.appointment,w?.appointment)||!stillAppointed(s,d,book.agency,w):!!w?.appointment&&stillAppointed(s,{...d,appointment:w.appointment},book.agency,w))return true;
 if(replay&&!same([now.outside,now.agency,now.accidents],[book.outside,book.agency,book.accidents]))return true;
 if([book.outside,book.agency].some(xs=>xs.some((x,i)=>!whole(x.premium,x.base,x.unearned)||!x.premium||x.month>m||x.month<=m-YEAR||i&&x.month<=Number(xs[i-1]?.month)))||
   premiumOf(all)!==(w?.force??0)||sum(all,x=>x.base)!==(w?.base??0)||sum(all,x=>x.unearned)!==(w?.unearned??0)||
   book.accidents.some(a=>!whole(a.ultimate,a.booked,a.paid)||a.month>m||a.paid>a.ultimate)||!same(reservesOf(c.config,book.accidents,m),w?.reserves??[0,0]))return true;
 // County by county it covers no more than the agencies of the group and the other companies leave of the one market.
 const {counties,pool,own}=book,places=counties.length;
 if(!places||!(pool instanceof Float64Array)||!(own instanceof Float64Array)||pool.length!==places||own.length!==places||!(book.rate>0&&book.rate<=1)||
   counties.some((k,i)=>!whole(k)||i&&k<=Number(counties[i-1]))||pool.some(x=>!(x>=0&&Number.isFinite(x)))||own.some(x=>!whole(x))||own.reduce((n,x)=>n+x,0)!==premiumOf(book.outside))return true;
 const market=s.entityBooks?.services?.markets.filter(p=>p.pool==='insurance')??[],ticket=ticketOf(c.config),near=(a:number,z:number)=>Math.abs(a-z)<=1+1e-9*z;
 return counties.some((county,k)=>{
  const p=market.find(p=>p.county===county),others=s.entityBooks?.insurers?.reduce((n,x)=>n+(x===d?0:Number(x.book?.own[x.book.counties.indexOf(county)]??0)),0)??0;
  return p&&last&&(!near(p.tam*ticket,Number(pool[k]))||p.rate!==book.rate)||Number(own[k])+others+ticket*sum(p?.awards??[],w=>w.stock)>Number(pool[k])+1&&Number(own[k])>0;
 });
}
