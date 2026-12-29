import {communityOrder,communityPolicy} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {entriesBetween,journalFrom,OPENING_PERIOD,openPeriod,type Ledger} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {lendingLimits} from '../bank/material';
import {netAssets} from '../bank/measures';
import {usage} from '../bank/limitations';
import {liability} from '../bank/tax';
import {carriedCredits,creditMonth,creditRoom,heldSupport,restrictCredits,roomInCredits,roomSpent,shareCredits,usedNow,type CreditLimit,type CreditYear,type DeskCredits} from '../bank/tax-credits';
import {monthIndex} from '../core/ids';
import {roundHalfAway} from '../core/money';
import {createCalendar} from '../core/time';
import type {GameState} from '../game/state';
import {carried,choose,committed,drawable,due,invested,promised,reserveOf,riskItems,service,settle} from './community-book';
import {acceptable,agreement,handedTo,climateAt,costOf,figuresAt,creditFlows,fundRulesOf,holderOf,publishedCommunity,slotsOf,staffOf,welfareCap,type Close,type Desk} from './community';

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const whole=(...xs:unknown[])=>xs.every(n=>Number.isSafeInteger(n)&&Number(n)>=0);
const recordOf=(l:Ledger,m:number)=>l.periods[m-(l.firstPeriod??OPENING_PERIOD)];
const DESK=new Set<string>(['id','paid','expires','seats','policy','pending','hire','exit','completed','history'] satisfies (keyof Desk)[]);
const CLOSE=new Set<string>(['month','seats','policy','order','review','finding','expires','payroll','cost','paid','unpaid','evidence','deals','refusals','cycle','luck','work','reserve','book','provision','drawn','lent','placed','invested','missed','failed','means','offers','stock','queue','rwa'] satisfies (keyof Close)[]);
const REASONS=['','Documentation','Hiring','Funding interruption','Supervisory hold','Pre-action capital or supervision'];
/** What the desk knew at lock, as far as the close before it and its owner's books still say it. */
function invalidEvidence(c:Catalog,s:GameState,d:Desk,h:Close,prev:Close|undefined,out:boolean,packet:boolean){
 const q=c.config.community,{b,route}=agreement(s,d.id),{evidence:e,policy:p,month:m}=h,holder=holderOf(b.terms.line),automatic=p.mode!=='manual',opening=prev?.book??[];
 const wanted=!!h.order?.takes||automatic&&p.total>0&&!out&&!!prev?.offers.length,r=e.reason;
 if(h.review!==(p.review||automatic&&p.mode==='delegated')||!h.finding&&(!h.review||!!prev?.unpaid||!!prev?.missed)||
  out!==(r==='runoff')||!out&&(r!=='suspended'&&(!REASONS.includes(r)||h.finding||m>=h.expires||(r==='Hiring')===!!h.seats))||
  r==='Pre-action capital or supervision'&&!wanted||(!wanted||r)&&e.cash||e.slots!==(r?0:slotsOf(q,route,d,m,h.seats,opening.length)))return true;
 const child=s.entityBooks?.children.find(x=>x.scope===d.id),l=child?.ledger??s.bank.ledger,close=recordOf(l,m-1),capital=s.closes[m-1]?.bank.capital.totalCapital;
 if(capital!==undefined&&e.capital!==capital)return true;
 const cap=welfareCap(c,e.capital),{legal}=lendingLimits(c.config.material,e.capital,{...s.settings.material,houseLimitShare:1});
 if(holder==='parentSub'?e.room!==null||e.each!==null:e.room===null||!whole(e.room)||e.room>cap||e.each===null||!whole(e.each)||e.each>legal||e.total!==cap)return true;
 if(!close)return false;
 const at=(code:string)=>Number(close.closing[leafOf(c.chart,code)]),{cash,accruedExpenses,accruedInterestPayable}=c.roles;
 if(child){
  if(holder==='parentSub'&&m-1>=(l.firstPeriod??0)&&e.total!==Math.max(0,netAssets(c,close.closing)))return true;
  const tax=child.history.find(x=>x.period===m-1)?.tax.payable;
  if(!e.cash||tax===undefined)return false;
  const all=at(cash)-tax+at(accruedExpenses)+at(accruedInterestPayable)-h.cost-promised(opening);
  if(packet)return e.cash>all;
  // A dividend ordered for the month took its part first.
  const asked=s.governance.minutes.flatMap(x=>{if(x.month!==m||!x.proposal.terms.includes('"entityOrder"'))return [];const o=(JSON.parse(x.proposal.terms) as {entityOrder:{id:number;action:string;amount:number}}).entityOrder;return o.id===d.id?[o]:[];});
  return e.cash!==all-asked.reduce((n,o)=>o.action==='distribute'?n+o.amount:n,0);
 }
 // The bank's own floors are settings no close keeps: its desk never had more than the cash there was as decisions were locked.
 if(!e.cash||m<journalFrom(l))return false;
 const leaf=leafOf(c.chart,cash),moved=entriesBetween(l,m,m).reduce((n,x)=>x.phase==='lockDecisions'?x.lines.reduce((v,y)=>y.account===leaf?v+y.amount:v,n):n,0);
 return e.cash>at(cash)+moved-h.cost;
}
/**
 * The return's credits, worked again from the first close: what the bank's funds brought each month, against the
 * federal tax its archived return shows, must give every close's use, carry and tax, and the table that is saved.
 * What a review recognized rests on an outlook no close keeps: it is held to what could be recognized. A packet
 * carries no closes: there the table is only checked in itself, and against the ledger with the bank's other books.
 */
export function invalidCredits(c:Catalog,s:GameState,packet:boolean,tick:boolean){
 const book=s.bank.tax.credits,last=s.closes.at(-1)?.bank.tax,{taxCredits:rules,tax:{federalRate,stateRate,nolUsageLimit}}=c.config,calendar=createCalendar(c.config.game.startDate);
 if(!book)return s.closes.some(x=>x.bank.tax.credits)||!!s.bank.tax.limits?.some(l=>l.credits);
 const december=calendar.isYearEnd(monthIndex(openPeriod(s.bank.ledger)-1)),ends={back:book.back,losses:book.losses,saved:book.saved};
 const muddled=book.rows.some((r,i)=>i>0&&r.year<=Number(book.rows[i-1]?.year))||[book.back,book.losses,book.saved].some(n=>!Number.isSafeInteger(n)||n<0);
 if(packet&&!last)return muddled;
 if(!last?.credits||carriedCredits(book.rows)!==last.credits.carried||book.support!==last.credits.support||book.expense!==last.credits.expense||!same(book.desks.map(d=>[d.id,d.expense]),last.credits.desks)||
  december&&(book.back||book.losses||book.saved||usedNow(book.rows))||!december&&(!same(ends,{back:last.credits.back,losses:last.credits.losses,saved:last.credits.saved})||usedNow(book.rows)!==last.credits.used)||
  muddled)return true;
 if(packet||tick)return false;
 let rows:CreditYear[]=[],back=0,losses=0,saved=0,support=0,used=0,limits:(CreditLimit|undefined)[]=[],begun=false,desks:DeskCredits[]=[];
 for(const [m,close] of s.closes.entries()){
  const t=close.bank.tax,x=t.credits,flows=creditFlows(s,m),year=calendar.year(monthIndex(m)),end=calendar.isYearEnd(monthIndex(m)),all=t.limits??[];
  while(limits.length<all.length)limits.push(begun?restrictCredits(rows,year):undefined);
  begun||=!!flows;
  if(!begun){if(x)return true;continue;}
  if(!x)return true;
  const tax=(key:'federal'|'state',ytd:number)=>{const own=structuredClone(all);return liability(ytd,t[key].opening,nolUsageLimit,key==='federal'?federalRate:stateRate,
   all.length?usage(own,key,t[key].opening,roundHalfAway(Math.max(0,ytd)*nolUsageLimit)):t[key].opening).current;};
  losses+=flows?.losses??0;
  const due=tax('federal',t.federal.ytd),state=tax('state',t.state.ytd),before={back,saved,support,used,carried:carriedCredits(rows)};
  saved=losses?tax('federal',t.federal.ytd+losses)+tax('state',t.state.ytd+losses)-due-state:0;
  const rooms=all.map(l=>roomInCredits(l.available+l.federal.carry-Math.max(0,l.federal.used-l.federal.priorUse),federalRate));
  const r=creditMonth(rows,limits.map(l=>l??{year:0,held:0,prior:0,used:0,rest:0}),rooms,{year,yearEnd:end,earned:flows?.earned??0,taken:flows?.taken??[],tax:due,back},rules);
  rows=r.rows;back=r.back;used=r.used;
  const carried=carriedCredits(rows),most=calendar.isQuarterEnd(monthIndex(m))?t.federal.forecast===null?0:creditRoom(roundHalfAway(Math.max(0,t.federal.forecast)*federalRate),rules.limit):heldSupport(before.support,before.carried,carried);
  support=x.support;
  desks=shareCredits(desks,flows?.desks??[],{year,yearEnd:end,rows,support,saved});
  if(!same(x,{earned:flows?.earned??0,used,back,losses,saved,carried,support,amortized:flows?.amortized??0,expense:before.used-used+back-before.back+before.support-support+before.saved-saved,desks:desks.map(d=>[d.id,d.expense])})||
   !Number.isSafeInteger(support)||support<0||support>Math.min(carried,most)||t.federal.current!==r.current)return true;
  if(all.some((l,i)=>!same(l.credits,limits[i]&&{...r.standing[i],spent:roomSpent(Math.max(0,Number(r.standing[i]?.used)-Number(r.standing[i]?.prior)),federalRate)})))return true;
  limits=limits.map((l,i)=>l&&{...(r.limits[i] as CreditLimit),...(end?{spent:0}:{})});
  if(end){back=losses=saved=used=0;}
 }
 return !same(rows,book.rows)||!same(desks,book.desks);
}
/** Every close is worked again from the one before and from what it recorded, and tied to the ledger of the entity that holds it. A bounded packet starts at its first row. */
export function invalidCommunity(c:Catalog,s:GameState,packet:boolean,tick:boolean){
 const ds=s.entityBooks?.communities,next=openPeriod(s.bank.ledger),q=c.config.community;
 // The figures a close keeps beside the loan products are the desks' own of that month. A bounded packet has no closes.
 for(const x of tick?s.closes.slice(-1):s.closes)if(!same(x.bank.community,figuresAt(c,s,x.period)))return true;
 if(!ds)return !!s.bank.community;
 if(!ds.length||new Set(ds.map(x=>x.id)).size!==ds.length)return true;
 const seen=new Set<number>(),asked=new Map<number,number>(),sums=new Map<string,number[]>(),held=new Map<number,{sum:number;signed:boolean;capital:number}>();
 for(const d of ds){
  const {b,t,route,part}=agreement(s,d.id),holder=holderOf(b.terms.line),partner=route.mode==='partner',child=s.entityBooks?.children.find(x=>x.scope===d.id),last=d.history.at(-1);
  const staff=staffOf(route),lag=partner?0:c.config.staffing.hiring.producerMonths;
  // Nothing stands on a desk or in a close that the engine does not put there.
  if(Object.keys(d).some(k=>!DESK.has(k))||d.history.some(h=>Object.keys(h).some(k=>!CLOSE.has(k))))return true;
  if(d.plan||!t.accepted||!t.approved||(holder==='bank')===!!child||b.effective===null||!whole(d.paid)||d.paid<=b.effective||d.paid>=next||!communityPolicy.safeParse(d.policy).success||
   d.seats!==0&&d.seats!==staff||!packet&&d.history.length!==(d.completed??next-1)-d.paid||(d.exit!==undefined)!==(b.status==='runoff')||
   d.completed!==undefined&&(d.exit===undefined||d.completed<d.exit||d.completed>=next||!last||last.month!==d.completed||!!last.book.length||!!last.unpaid||!!last.cost)||
   d.exit!==undefined&&(!whole(d.exit)||d.exit<=d.paid||d.exit>=next||d.hire!==undefined||d.seats!==0||d.completed===undefined&&!!last&&last.month>=d.exit&&!last.book.length&&!last.unpaid&&!last.cost)||
   d.hire!==undefined&&(!whole(d.hire)||!!d.seats||d.hire-lag<=d.paid||d.hire-lag>=next)||d.exit===undefined&&d.seats!==(last?.seats??0)||
   d.expires!==(last?.expires??t.expires)||d.pending&&(!communityOrder.safeParse(d.pending).success||!acceptable(c,s,d,d.pending)))return true;
  const rows=tick?d.history.slice(-2):d.history;
  let standing=rows[0]?.month===d.paid+1?{mode:d.policy.mode,review:true,total:0,each:0,spread:0,loans:true,deposits:true} as Close['policy']:undefined;
  for(const [i,h] of rows.entries()){
   const m=h.month,prev=rows[i-1],opening=prev?.book??[],out=d.exit!==undefined&&m>=d.exit,given=h.order?.policy,at=climateAt(c,s,m);
   // The terms in force run from order to order: between them only who decides may change, and what that hands on.
   if(m!==(d.completed??next-1)+i+1-rows.length||!communityPolicy.safeParse(h.policy).success||h.order&&(!communityOrder.safeParse(h.order).success||h.order.id!==d.id||h.order.month!==m)||
    !whole(h.seats,h.payroll,h.cost,h.paid,h.unpaid,h.stock,h.queue,h.reserve,h.evidence.slots,h.evidence.cash,h.evidence.total)||!Number.isSafeInteger(h.means.raw)||!Number.isSafeInteger(h.means.free)||
    h.seats!==0&&h.seats!==staff||h.queue!==h.refusals.filter(x=>x.reason==='Team capacity').length||h.stock!==carried(h.book)||
    h.rwa!==riskItems(q,h.book,'',c.config.capital.riskWeights.pastDue).reduce((n,x)=>n+x.exposure*x.weight,0)||
    h.luck!==null&&h.luck.some(x=>!(x>=0&&x<=1))||(at?h.cycle!==at.cycle:!(h.cycle>=q.cycle.least&&h.cycle<=q.cycle.most)))return true;
   if(given?!same(h.policy,given):standing&&!same(h.policy,prev?handedTo(c,s,{policy:prev.policy,history:[prev]},h.policy.mode):{...standing,mode:h.policy.mode}))return true;
   standing=h.policy;
   const firstOffer=h.offers[0]?.offer??0;
   if(h.offers.length>(out||!h.seats?0:q.flow.draws+Number(holder==='bank'))||h.offers.filter(x=>x.fund).length>1||h.offers.some((x,k)=>{
    const bad=seen.has(x.offer)||Math.floor(x.offer/1000)!==m+1||x.offer%1000<1||x.offer!==firstOffer+k||!drawable(q,at?.rates??null,x,holder==='bank'?{month:m,tax:fundRulesOf(c)}:undefined);
    seen.add(x.offer);
    return bad;
   }))return true;
   asked.set(m,(asked.get(m)??0)+h.offers.filter(x=>!x.fund).length);
   const w=h.work,key=(child?.id??1)+':'+m,row=sums.get(key)??[0,0,0,0,0,0,0,0],now=[carried(h.book,'loan'),carried(h.book,'deposit'),-w.loanInterest,-w.depositInterest,w.impaired,w.amortized,invested(h.book),-h.reserve];
   sums.set(key,now.map((v,k)=>v+Number(row[k])));
   if(holder!=='parentSub'){
    const x=held.get(m)??{sum:0,signed:false,capital:h.evidence.capital};
    held.set(m,{...x,sum:x.sum+committed(h.book),signed:x.signed||h.deals.length>0&&!h.failed});
   }
   if(!prev&&m!==d.paid+1)continue;
   const costs=costOf(c,partner,h.seats,h.review,opening,!out?'open':m===d.exit?'exit':'after');
   if(h.cost!==costs.cost||h.payroll!==costs.payroll||h.unpaid!==(prev?.unpaid??0)+h.cost-h.paid||!child&&h.unpaid||
    h.expires!==(h.order?.renew?.expires??prev?.expires??t.expires)||h.order?.renew&&(h.order.renew.source!==t.source||h.order.renew.expires<=Math.max(prev?.expires??t.expires,m))||
    h.luck!==null&&h.luck.length!==opening.length||out&&m>Number(d.exit)&&h.seats||!!prev?.seats&&!h.seats&&!out||invalidEvidence(c,s,d,h,prev,out,packet))return true;
   const before=climateAt(c,s,m-1);
   if(before||h.policy.mode==='manual'){
    const signed=choose(q,{offers:out?[]:prev?.offers??[],book:opening,order:h.order,policy:h.policy,evidence:h.evidence,rates:before?.rates??s.rates,cycle:prev?.cycle??1,part});
    if(!same({deals:h.deals,refusals:h.refusals},signed))return true;
   }
   const {book,...flows}=service(q,opening,m,h.cycle,h.luck,fundRulesOf(c)),r=settle(q,book,h.deals,m,h.means,fundRulesOf(c)),reserve=reserveOf(q,r.book,m,h.cycle);
   if(!same(flows,w)||!same(r.book,h.book)||h.drawn!==r.drawn||h.lent!==r.lent||h.placed!==r.placed||h.invested!==r.invested||h.missed!==r.missed||h.failed!==r.failed||h.reserve!==reserve||
    h.means.lines!==undefined&&(!!child||!whole(h.means.lines)||!h.means.lines||book.reduce((n,x)=>n+due(q,x,m),0)<=Math.max(0,h.means.raw))||
    h.means.own!==!!child||h.means.over&&holder==='parentSub'||!h.deals.length&&(h.means.free||h.means.over||!h.means.stands)||child&&h.deals.length&&h.means.free!==h.means.raw||
    h.provision!==reserve-(prev?.reserve??0)+w.chargedOff+w.lost-w.recovered)return true;
  }
  if(standing&&!same(d.policy,last?handedTo(c,s,d,d.policy.mode):{...standing,mode:d.policy.mode})||last&&d.policy.mode!==last.policy.mode&&d.policy.mode!==s.settings.modes.staffing)return true;
 }
 // What the bank and its corporations hold stayed inside the limit in every month they signed for more.
 // One list of offers a month for the whole group.
 for(const n of asked.values())if(n>q.flow.draws)return true;
 for(const x of held.values())if(x.signed&&x.sum>welfareCap(c,x.capital))return true;
 for(const [key,want] of sums){
  const [owner,m]=key.split(':').map(Number) as [number,number],l=owner===1?s.bank.ledger:s.entityBooks?.children.find(x=>x.id===owner)?.ledger;
  if(!l)return true;
  if(m<(l.firstPeriod??0)||tick&&m!==next-1)continue;
  const r=recordOf(l,m);
  if(!r&&packet)continue;
  if(!r)return true;
  const {accounts:a}=q;
  if([a.loans,a.deposits,a.loanInterest,a.depositInterest,a.impairment,a.amortization,a.funds,...(owner===1?[]:[c.roles.allowance])].some((code,i)=>Number((i>1&&i<6?r.activity:r.closing)[leafOf(c.chart,code)])!==Number(want[i])+0))return true;
 }
 return !same(s.bank.community,publishedCommunity(c,s,next-1));
}
