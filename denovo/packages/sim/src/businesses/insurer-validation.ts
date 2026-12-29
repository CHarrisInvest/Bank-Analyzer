import {INSURANCE_PRICES,insurerCover,type BusinessCase} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {OPENING_PERIOD,periodRecord} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {GameState} from '../game/state';
import {pastRatesOf} from '../macro/rates';
import {bears,cancelling,claimsDue,claimsOf,ending,estimate,factorOf,handedOver,payClaims,policiesOf,premiumOf,renewable,reservesOf,sum,ticketOf,turn,type Held,type Policies} from './insurer-book';
import {INSURANCE,statutoryAt} from './insurer-capital';
import {ceded,chargeOf,forsaken,inForce,openPart,reinsurers,reliedOn,type Cession,type Cover} from './insurer-cover';
import {bondMarket,comingDue,holds,parOf,sell,trade,valueOf,yieldsOf,type Bond,type Float} from './insurer-float';
import {handedTo,type Close,type Desk} from './insurer';
import {agencySoldIn,basisOf,billOf,bondAccounts,cashFor,countiesOf,estateOf,expectedOf,followers,money,openTo,passing,premiumByCounty,priceOf,propertyOf,quoteOf,reachOf,registerOf,stillAppointed,stillWaiting,take,tradeFor,worstAt,type Sky,type Work} from './insurer-policies';

/** What a save says of an insurer's policies and claims, worked again from what each close recorded and tied to its ledger. */
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const whole=(...xs:unknown[])=>xs.every(n=>Number.isSafeInteger(n)&&Number(n)>=0);
const signed=(...xs:unknown[])=>xs.every(n=>Number.isSafeInteger(n));
const pair=(xs:unknown,f:(...ns:unknown[])=>boolean)=>Array.isArray(xs)&&xs.length===2&&f(...xs);
const positive=(...xs:unknown[])=>xs.every(n=>Number.isFinite(n)&&Number(n)>0);
/** What the ledger must hold at a month's end, and what must have passed through it in the month, as its close gives them. */
function balances(c:Catalog,w:Work|undefined):[string,number][]{
 const x=w?.cession,f=w?.float,{availableForSale,unrealized}=c.config.securities.ledger;
 return [[INSURANCE.due,w?.due??0],[INSURANCE.unearned,0-(w?.unearned??0)],[INSURANCE.reserves,0-(w?w.reserves[0]+w.reserves[1]:0)],
  [INSURANCE.recoverable,x?.recoverable??0],[INSURANCE.prepaid,x?.prepaid??0],[INSURANCE.payable,0-(x?.payable??0)],[availableForSale,f?f.held[0]+f.held[1]:0],[unrealized,markOf(f)]];
}
const markOf=(f:Float|undefined)=>f?f.value[0]+f.value[1]-f.held[0]-f.held[1]:0;
function flows(c:Catalog,w:Work|undefined,before:Work|undefined):[string,number][]{
 const x=w?.cession,f=w?.float,{interest,realizedGains,unrealizedOci}=bondAccounts(c);
 return [[INSURANCE.earned,0-(w?.earned??0)],[INSURANCE.claims,w?sum([...w.incurred,...w.developed],n=>n):0],[INSURANCE.commissions,w?w.commission+w.tax:0],
  [INSURANCE.ceded,x?.cost??0],[INSURANCE.borne,x?x.lost-x.borne+0:0],[interest[0],0-(f?.coupons[0]??0)],[interest[1],0-(f?.coupons[1]??0)],[realizedGains,f?f.sold[0]-f.sold[1]:0],[unrealizedOci,markOf(before?.float)-markOf(f)]];
}
/** Its cover, what passes between it and its reinsurers, and its bonds, each whole and in its place. */
function malformedCession(x:Cession){
 return !signed(x.borne)||!whole(x.cost,x.paid,x.prepaid,x.payable,x.lost,x.collected,x.recoverable,x.open)||x.open>x.recoverable||
  x.failed!==undefined&&(!Array.isArray(x.failed)||!x.failed.length||!x.failed.every((n,i,all)=>whole(n)&&n>0&&(!i||n>Number(all[i-1]))))||!!x.lost&&!x.failed||x.cover!==undefined&&invalidCover(x.cover);
}
function invalidCover({from,...x}:Cover){
 return !whole(from)||!insurerCover.safeParse(x).success;
}
function malformedFloat(f:Float){
 return [f.coupons,f.sold,f.bought,f.held,f.value].some(x=>!pair(x,whole))||!whole(f.matured)||(f.market!==undefined)!==(!!f.held[0]||!!f.held[1]||!!f.sold[0])||
  !!f.market&&(!Array.isArray(f.market.curve)||f.market.curve.some(x=>!Number.isFinite(x))||f.market.credit!==undefined&&!Number.isFinite(f.market.credit));
}
const invalidLadder=(c:Catalog,xs:readonly Bond[],month:number)=>xs.some(b=>!['government','other'].includes(b.kind)||!whole(b.par,b.due)||!b.par||b.due<=month||b.due>month+c.config.insurer.float.months.most||!(b.rate>=0&&Number.isFinite(b.rate)));
function malformed(w:Work){
 return !INSURANCE_PRICES.includes(w.price)||typeof w.cause!=='string'||!signed(w.commission,w.tax,w.group.commission)||
  !whole(w.ceiling,w.room,w.offered,w.portable,w.waiting,w.refused,w.renewed,w.won,w.placed,w.cancelled,w.moved,w.written,w.force,w.base,w.unearned,w.earned,w.covered,w.late,w.due,w.short,w.group.claim)||
  !pair(w.refunds,whole)||!pair(w.incurred,whole)||!pair(w.developed,signed)||!pair(w.paid,whole)||!pair(w.reserves,whole)||!pair(w.luck,positive)||!pair(w.error,positive)||
  w.storms!==undefined&&(!Array.isArray(w.storms)||!w.storms.length||w.storms.some(x=>!pair(x,whole)))||
  w.expected!==undefined&&(!whole(w.expected)||!w.expected||!!w.storms)||w.worst!==undefined&&!pair(w.worst,(...xs)=>xs.every(x=>Number.isFinite(x)&&Number(x)>=0))||!!w.cession&&malformedCession(w.cession)||!!w.float&&malformedFloat(w.float);
}
/** Cover as a reinsurer could have offered it on the last close: the least rate at least, less than it could lose, and priced for the property premium there was. What storms were expected to cost then is not kept. */
function unlikely(c:Catalog,x:Omit<Cover,'from'>,before:Work|undefined){
 const q=c.config.insurer.cover,kind=q.reinsurers[(x.reinsurer-1)%q.reinsurers.length];
 return !kind||x.premium<Math.ceil(kind.least*x.limit)||x.premium>=x.limit||x.basis!==basisOf(c,before);
}
const failuresBefore=(s:GameState,month:number)=>(s.entityBooks?.insurers??[]).flatMap(d=>d.history.flatMap(h=>h.month<month?h.work?.cession?.failed??[]:[]));
/** A close at another market than the economy's own of that month, as far back as the save keeps it. */
function otherMarket(c:Catalog,s:GameState,f:Float|undefined,month:number,latest:boolean){
 if(!f?.market)return false;
 const ago=s.macro?s.macro.historyFirstMonth+s.macro.historyRows-1-month:-1;
 return latest&&!same(f.market,bondMarket(c,s.rates))||!!s.macro&&ago>=0&&ago<s.macro.historyRows&&!same(f.market,bondMarket(c,pastRatesOf(c.macro,s.macro).at(ago)));
}
/**
 * A market of another size than the one its last close was offered customers in, in all the state's counties together:
 * what outside agents and a hired team's customers brought follows from it to the cent. `before` is what outside agents
 * looked after as that month opened, `ended` what of it left, `most` what a hired team's customers could bring. Where the
 * group's agency had come to sell so much of a county that the company's own policies no longer fitted in, what they were
 * there is known only within bounds.
 */
function otherSize(c:Catalog,s:GameState,d:Desk,book:NonNullable<Desk['book']>,route:BusinessCase['terms']['route'],h:Close,w:Work,before:number,ended:number,most:number){
 const q=c.config.insurer,ticket=ticketOf(c.config),markets=s.entityBooks?.services?.markets.filter(p=>p.pool==='insurance')??[];
 const left=Array.from(book.counties,(county,k)=>Math.max(0,Number(book.pool[k])-ticket*sum(markets.find(p=>p.county===county)?.awards??[],x=>x.stock)-
  sum(s.entityBooks?.insurers??[],x=>x===d?0:Number(x.book?.own[x.book.counties.indexOf(county)]??0))));
 const reach=sum(left,n=>n),agents=q.agents.share*reach/q.agents.volume,stay=before?(before-ended+w.renewed)/before:1;
 const over=left.map((x,k)=>{const now=Number(book.own[k]),had=now+(now>=Math.floor(x)?w.moved:0)+2;return Math.max(0,Math.min(before,stay>0?had/stay:before)-x);});
 const share=agents?book.rate*q.agents.share*Math.min(1,reachOf(c,d,route,h.seats,h.month)/agents)/q.agents.carriers*q.policies.offers[w.price]*factorOf(c.config,w.price):0;
 const others=[Math.max(0,reach-before),Math.max(0,reach-before+sum(over,n=>n))] as const,[few,many]=others;
 return w.offered-w.portable<few*share-1||w.offered-w.portable>many*share+1||w.portable<Math.min(most,few/YEAR)-1;
}
export function invalidPolicies(c:Catalog,s:GameState,d:Desk,b:BusinessCase,packet:boolean,tick:boolean){
 const child=s.entityBooks?.children.find(x=>x.scope===d.id),{route}=b.terms,name=b.terms.insurer?.company??'',{history}=d,book=d.book,last=history.at(-1),q=c.config.insurer;
 if(!child)return true;
 const {ledger}=child,first=ledger.firstPeriod??OPENING_PERIOD,written=history.length?!!history[0]?.work:!!book;
 if(d.completed!==undefined?!!book:written!==!!book)return true;
 if(!written)return d.moves!==undefined||d.appointment!==undefined||d.cover!==undefined||d.failed!==undefined||balances(c,undefined).some(([code])=>ledger.balances[leafOf(c.chart,code)])||history.some(h=>h.work||h.stock||h.queue||h.places);
 const free=route.mode==='liftout'?1-route.disputeRisk:0,arrived=history.some(h=>h.seats);
 if(!whole(d.moves??0)&&d.moves!==free||Number(d.moves??0)>1||(d.moves!==undefined)!==(route.mode==='liftout'&&(arrived||packet&&d.moves!==undefined)))return true;
 // From the first month on record every policy and claim is worked again; a bounded copy starts in the middle, and a month's own check reads what it has just written.
 const replay=!packet&&!tick,from=tick?Math.max(0,history.length-2):0;
 let now:Policies={outside:[],agency:[],accidents:[]},ladder:Bond[]=[];
 for(let i=from;i<history.length;i++){
  const h=history[i] as Close,prev=history[i-1],w=h.work,m=h.month,before=prev?.work;
  if(h.estate!==undefined){
   // The last close of a company its state took over: all of its balances go at once, for what they came to.
   const record=m>=first?periodRecord(ledger,m):null,prior=m>first?periodRecord(ledger,m-1).closing:null,tax=child.history.find(z=>z.period===m-1)?.tax.payable,off=(values:Float64Array)=>([code,n]:[string,number])=>values[leafOf(c.chart,code)]!==n;
   // Where the policies it handed over lie, to the cent of what its last month had in force.
   if(before&&(before.force?!h.places||!whole(...h.places)||sum(h.places,x=>x)!==before.force:h.places!==undefined))return true;
   if(record&&(balances(c,undefined).some(off(record.closing))||flows(c,undefined,undefined).some(x=>off(record.activity)(x[0]===INSURANCE.claims?[x[0],Number(h.estate)]:x)))||
     prior&&tax!==undefined&&estateOf(c,prior,tax,prev?.unpaid??0).net!==h.estate)return true;
   continue;
  }
  if(!w||h.places||malformed(w)||prev&&!before)return true;
  // Winding down with nobody covered, it faces no storm any more.
  if(h.reason==='runoff'&&!w.force&&w.worst?.[1])return true;
  // The storm it could face goes from close to close; no storm costs more than all the buildings it stands for.
  if(before&&(w.worst?.[0]??0)!==(before.worst?.[1]??0)||w.worst&&w.storms?.some(x=>x[0]>w.base*q.policies.mix.property*q.catastrophe.values*q.catastrophe.insured+1))return true;
  const factor=factorOf(c.config,w.price),refunds=w.refunds[0]+w.refunds[1],open=openTo(h);
  if(h.stock!==policiesOf(c.config,w.base)||h.queue!==policiesOf(c.config,w.waiting/factor)||w.written!==w.renewed+w.won+w.placed||
    !open&&(w.offered||w.renewed||w.won||w.room)||w.luck.some((x,k)=>x!==1&&!w.covered||w.error[k]!==1&&!w.covered)||w.late&&h.paid)return true;
  const record=m>=first?periodRecord(ledger,m):null,off=(values:Float64Array)=>([code,n]:[string,number])=>values[leafOf(c.chart,code)]!==n;
  if(record&&(balances(c,w).some(off(record.closing))||(!prev&&m!==Number(d.paid)+1?flows(c,w,before).slice(0,-1):flows(c,w,before)).some(off(record.activity))))return true;
  if(!prev&&m!==Number(d.paid)+1)continue;
  if(w.unearned!==(before?.unearned??0)+w.written-refunds-w.earned||w.reserves.some((x,k)=>x!==(before?.reserves[k]??0)+Number(w.incurred[k])+Number(w.developed[k])-Number(w.paid[k])))return true;
  // The cover the player signed, until it ends, its reinsurer fails or nobody is left to cover; what it costs; and what reinsurers owe, each part of it once.
  const x=w.cession,x0=before?.cession,signedCover=h.order?.cover,standing=signedCover?{...signedCover,from:m}:inForce(x0?.cover,m)?x0?.cover:undefined;
  const cover=standing&&!x?.failed?.includes(standing.reinsurer)&&(h.reason!=='runoff'||w.covered)?standing:undefined,charge=chargeOf(x0,cover,m,propertyOf(c,w.force));
  if(!same(x?.cover,cover)||(['cost','paid','prepaid','payable'] as const).some(k=>(x?.[k]??0)!==charge[k])||(x?.recoverable??0)!==(x0?.recoverable??0)+(x?x.borne-x.lost-x.collected:0))return true;
  if(signedCover&&unlikely(c,signedCover,before))return true;
  const f=w.float,f0=before?.float;
  if((f?f.held[0]+f.held[1]:0)!==(f0?f0.held[0]+f0.held[1]:0)+(f?f.bought[0]+f.bought[1]-f.matured-f.sold[0]:0)||!f&&holds(f0)||otherMarket(c,s,f,m,last===h&&d.completed===undefined))return true;
  // Who came, against the room there was; those who waited come first and nobody waits twice.
  const sales=take(w.offered,stillWaiting(c,before,w.price),Math.max(0,w.room-w.renewed-w.placed));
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
   const quote=quoteOf(c,{policy:h.policy,price,reason:h.reason,seats:h.seats,cost:h.cost,kept,renewals:renewable(c.config,now,m,price),balances:periodRecord(ledger,m-1).closing,prior:prev,worst:w.worst?.[0],cover:standing});
   if(quote.cause!==w.cause||quote.ceiling!==w.ceiling||quote.room!==w.room||register&&agencySoldIn(s,w.appointment,m)?.room!==quote.agency)return true;
  }
  const policies=register?now:handedOver(now),renewed=open?Math.min(w.room,renewable(c.config,policies,m,price)):0;
  if(w.renewed!==renewed||w.cancelled!==cancelling(c.config,policies,m)||w.moved>premiumOf(policies.outside)-ending(policies.outside,m)-w.cancelled+w.renewed+w.won)return true;
  // A hired team's customers who may follow it do, where any are to be had at all.
  const brings=followers(c,d,route,w.price,m);
  if(open&&(d.hire!==undefined&&brings>=1&&w.offered&&!w.portable||book&&i===history.length-1&&otherSize(c,s,d,book,route,h,w,premiumOf(policies.outside),ending(policies.outside,m)+w.cancelled,brings)))return true;
  const done=turn(c.config,now,m,{price,renewed,won:w.won,moved:w.moved,agency:register}),all=[...done.policies.outside,...done.policies.agency];
  if(done.placed!==w.placed||!same(done.refunds,w.refunds)||done.earned!==w.earned||done.covered!==w.covered||premiumOf(all)!==w.force||sum(all,x=>x.base)!==w.base)return true;
  const failed=x?.failed??[],lost=forsaken(c.config,done.policies.accidents,failed,m);
  if(failed.length&&(!same(reliedOn(standing,now.accidents).filter(n=>failed.includes(n)),failed)))return true;
  const booked=claimsOf(c.config,{...done.policies,accidents:lost.accidents},m,done.covered,w.luck,w.error,w.storms,cover,w.expected);
  const claims={...booked,...ceded(c.config,booked.accidents,{month:m,prior:x0,cover,property:propertyOf(c,w.force),lost:lost.lost,failed})},due=claimsDue(c.config,claims.accidents,m),settled=payClaims(c.config,claims.accidents,m,w.paid[0]+w.paid[1]);
  if(!same(x,claims.cession&&{...claims.cession,open:openPart(c.config,settled.accidents,m)}))return true;
  if(signedCover&&!reinsurers(c.config,failuresBefore(s,m)).includes(signedCover.reinsurer))return true;
  // The month's cash, from the last close on, with the agency's bill in full, since a whole save keeps each of its closes: what bonds had to bring, what was paid, and the trades that were left to make.
  const opened=comingDue(ladder,m),was=child.history.find(z=>z.period===m-1)?.tax.payable;
  if(m>first&&was!==undefined){
   const {closing}=periodRecord(ledger,m-1),at=(code:string)=>Number(closing[leafOf(c.chart,code)]),unpaid=prev?.unpaid??0,raw=at(c.roles.cash)-was+at(c.roles.accruedExpenses)+unpaid;
   const books=money(c,{sold:w.renewed+w.won,placed:w.placed,refunds:w.refunds,bill:billOf(s,w.appointment,m)}),coming=(before?.due??0)+books.cash+passing(opened,w);
   const cashed=cashFor({raw,coming,claims:due,cost:h.cost,unpaid}),y=f?.market&&yieldsOf(c,s.rates.curveMonths,f.market);
   const forced=y&&cashed.need&&opened.bonds.length?sell(opened.bonds,m,y,{cash:cashed.need}):{bonds:opened.bonds,sold:[0,0]},free=cashed.free(Number(forced.sold[1])),paid=Math.min(due,Math.max(0,free));
   const left=raw+coming+Number(forced.sold[1])-paid;
   if(w.short!==Math.max(0,-free)||w.paid[0]+w.paid[1]!==paid||h.paid!==Math.min(unpaid+w.short+h.cost,Math.max(0,left+w.short)))return true;
   const standing=statutoryAt(c,s.entityBooks,d.id,m-1),yields=y??(()=>0);
   const t=trade(c,forced.bonds,m,yields,tradeFor(c,{month:m,policy:h.policy,reason:h.reason,cost:h.cost,work:w,stood:prev&&handedTo(c,s,{id:d.id,policy:prev.policy,history:[prev]},h.policy.mode),standing,spare:left-unpaid-h.cost}));
   ladder=t.bonds;
   if(!!t.bonds.length&&!y||!!f!==(holds(f0)||!!t.bonds.length)||f&&!same([f.coupons,f.matured,f.sold,f.bought,f.held,f.value],
     [opened.coupons,opened.matured,[Number(forced.sold[0])+t.sold[0],Number(forced.sold[1])+t.sold[1]],t.bought,parOf(t.bonds),valueOf(yields,t.bonds,m)]))return true;
  }else if(f)return true;
  if(!same([claims.incurred,claims.developed,settled.paid],[w.incurred,w.developed,w.paid])||w.late!==due-w.paid[0]-w.paid[1])return true;
  now={...done.policies,accidents:settled.accidents};
 }
 if(replay?!same(d.failed??[],history.flatMap(h=>h.work?.cession?.failed??[])):d.failed!==undefined&&(!Array.isArray(d.failed)||!whole(...d.failed)))return true;
 if(!book)return d.appointment!==undefined||d.cover!==undefined;
 const w=last?.work,m=last?.month??Number(d.paid),all=[...book.outside,...book.agency];
 if(d.appointment?!same(d.appointment,w?.appointment)||!stillAppointed(s,d,book.agency,w):!!w?.appointment&&stillAppointed(s,{...d,appointment:w.appointment},book.agency,w))return true;
 if(replay&&!same([now.outside,now.agency,now.accidents,ladder],[book.outside,book.agency,book.accidents,book.ladder]))return true;
 const f=w?.float,x=w?.cession,owed=book.accidents.filter(a=>a.cover);
 if(!same(d.cover,x?.cover)||invalidLadder(c,book.ladder,m)||!same(parOf(book.ladder),f?.held??[0,0])||f?.market&&!same(valueOf(yieldsOf(c,s.rates.curveMonths,f.market),book.ladder,m),f.value)||
   owed.some(a=>!a.storm||a.line!=='property'||!a.cover||!whole(a.cover.reinsurer,a.cover.retention,a.cover.limit,a.cover.received))||
   sum(owed,a=>bears(a.cover as Held,estimate(c.config,a,m))-Number(a.cover?.received))!==(x?.recoverable??0)||openPart(c.config,owed,m)!==(x?.open??0))return true;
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
/** What only the map and the law of its storms can prove, at the last close: the storm of a hundred years, and what a month that drew none expected. */
export function stormProblem(parts:Sky,s:GameState){
 return !!s.entityBooks?.insurers?.some(d=>{
  const b=d.book,h=d.history.at(-1),w=h?.work,ended=d.history.at(-2)?.work;
  // One its state has ended says where the policies it handed over lie, and its storm at the close before is worked from that.
  if(h?.places&&ended?.force){
   const counties=countiesOf(parts,s,d.id);
   return h.places.length!==counties.length||(ended.worst?.[1]??0)!==worstAt(parts,{counties,pool:new Float64Array(counties.length)},h.places,ended.base/ended.force);
  }
  if(!b)return false;
  const places=h?premiumByCounty(s,d,b,h.month):b.own,rate=w?.force?w.base/w.force:1,worst=h?.reason==='runoff'&&!w?.force?0:worstAt(parts,b,places,rate);
  return (b.worst??0)!==worst||!!w&&((w.worst?.[1]??0)!==worst||!!w.expected&&!!h&&
   w.expected!==expectedOf(parts,b.counties,h.month,places.map(x=>x*parts.config.insurer.policies.mix.property*rate),w.cession?.cover));
 });
}
