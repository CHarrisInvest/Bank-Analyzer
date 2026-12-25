/**
 * Independent worksheet for the break-even study of data processing (catalog 40, Phase 9 stage 32). Every
 * figure is written out here as the frozen config has it, the year is solved between the breaks in the
 * costs and not searched, and the path is walked by the month each group of clients signed, all without the
 * production formulas. It is then set beside `studyServices` case by case: a difference of more than a
 * dollar in an amount, or of anything in a count, stops the example. Cents.
 */
import type {Catalog} from '../src/bank/catalog';
import {againstBands,studyServices,type Resources,type ServiceQuote,type Study} from '../src/businesses/data-services-economics';

const $=100,MIX=[[2_000,.13],[5_300,.3],[12_900,.35],[33_600,.155],[85_200,.065]] as const;
const BASE=300,FLOOR=10_000*$,LEAST_SHARE=.75,RUN=120_000*$,STEP=40_000*$,SETUP=500_000*$,SIZE=100_000,PER=20_000,EACH=45+16*2;
const OUTAGE={year:.04,hours:48,free:4,hour:.01,cap:.35,fixed:150_000*$,each:50},FAIL=.003,HARD=.04,STRESS=.5,LEAVE=.1,TERM=.15*12/60;
const NEED=6,FIRST=3,HORIZON=120,STEPS=6,SLIP=.1;
export const CASES={prices:[.85,1,1.15],requests:[4,7,14]} as const;
export const BANDS={accounts:[75_000,250_000],months:[36,120]} as const;
const SUM=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0),near=(a:number,b:number,by=$)=>Math.abs(a-b)<=by;

export function sheet(r:Resources,x:ServiceQuote){
 const price=Math.round(BASE*x.price),accounts=SUM(MIX.map(([n,w])=>n*w)),bills=MIX.map(([n,w])=>[Math.max(FLOOR,Math.round(n*price*LEAST_SHARE),n*price),w] as const);
 const bill=SUM(bills.map(([v,w])=>v*w)),share=Math.min(OUTAGE.cap,(OUTAGE.hours-OUTAGE.free)*OUTAGE.hour),month=OUTAGE.year/12;
 const credit=month*SUM(bills.map(([v,w])=>Math.round(v*share)*w)),lost=(FAIL+(x.stress?HARD*STRESS:0))/12*bill;
 const unit=(bill-credit-lost)/accounts-EACH-month*OUTAGE.each;
 const costs=(n:number)=>RUN+Math.max(1,Math.ceil(n/SIZE))*STEP+Math.max(r.least,Math.ceil(n/PER))*r.wage+month*OUTAGE.fixed+r.charge+r.shared;
 const year=(n:number)=>12*(n*unit-costs(n));
 // Between two breaks (every 20,000 accounts a person, every 100,000 a step) costs stand still, so the year crosses nothing at most once.
 const crossings:number[]=[];
 let above=year(0)>=0;
 for(let from=1;from<=STEPS*SIZE;from+=PER){
  const to=from+PER-1,zero=Math.ceil((costs(to)-.5/12)/unit-1e-9),start=zero<=from;
  if(start!==above){crossings.push(from);above=start;}
  if(!above&&zero<=to){crossings.push(zero);above=true;}
 }
 const ladder=Array.from({length:STEPS},(_,k)=>({full:year((k+1)*SIZE),next:k+1<STEPS?year((k+1)*SIZE+1):null}));
 // The path, group by group: what signed in month j is converted over the six months from j and lives from j+6, a little fewer each month.
 const stay=1-(TERM+FAIL+(x.stress?LEAVE+HARD*STRESS:0))/12,monthly=x.requests*(x.stress?STRESS:1)*accounts/12,groups:{at:number;accounts:number}[]=[];
 const converted=SUM(MIX.map(([n,w])=>w*(25_000*$+800*n)))/accounts,standing=(m:number)=>SUM(groups.filter(g=>g.at+NEED<=m).map(g=>g.accounts*stay**(m-g.at-NEED))),coming=(m:number)=>SUM(groups.filter(g=>g.at+NEED>m).map(g=>g.accounts));
 let value=-r.setup,low=value,losses=0,last=0,steps=1;
 for(let m=1;m<=HORIZON;m++){
  // Room is judged on the platform as the month before left it, with this month's group of six still to go live.
  if(m>=FIRST)groups.push({at:m,accounts:Math.min(monthly,Math.max(0,STEPS*SIZE-standing(m-1)-SUM(groups.filter(g=>g.at>=m-NEED).map(g=>g.accounts))))});
  const n=standing(m),c=coming(m),wanted=Math.max(steps,Math.ceil((n+c)/SIZE)),people=m<FIRST?0:Math.max(r.least,Math.ceil(n/PER)+2*Math.ceil(c/accounts));
  const income=n*unit-(RUN+steps*STEP+people*r.wage+month*OUTAGE.fixed+r.charge+r.shared)-c*converted/NEED*(1+SLIP)-(wanted-steps)*SETUP;
  steps=wanted;
  if(income<0)losses-=income;
  value+=income;low=Math.min(low,value);if(value<0)last=m;
 }
 const reached=Math.floor(standing(HORIZON)),sustained=last<HORIZON&&year(reached)>=1?last+1:null;
 return {crossings,first:crossings[0]??null,ladder,reached,atReached:year(reached),losses,low,value,sustained,needed:unit>0?costs(PER)/unit:null};
}
const inBand=(v:number|null,[low,high]:readonly [number,number])=>v===null?null:v<low?'below':v>high?'above':'within';
export function agree(c:Catalog,r:Resources,x:ServiceQuote){
 const z=studyServices(c,r,x),w=sheet(r,x),bands=againstBands(c,z);
 const wrong=Object.entries({crossings:JSON.stringify(z.crossings)===JSON.stringify(w.crossings),first:z.first===w.first,reached:z.reached===w.reached,atReached:near(z.atReached,w.atReached),
  ladder:z.ladder.every((s,k)=>near(s.full,w.ladder[k]?.full??NaN)&&(s.next===null||near(s.next,w.ladder[k]?.next??NaN))),path:near(z.trough,w.low)&&near(z.value,w.value)&&near(z.losses,w.losses),
  payback:z.sustained===w.sustained,bands:bands.accounts===inBand(w.first,BANDS.accounts)&&bands.months===inBand(w.sustained,BANDS.months)}).filter(([,ok])=>!ok).map(([k])=>k);
 if(wrong.length)throw Error('Processing study mismatch: '+wrong.join(', ')+' '+JSON.stringify([x,z,w]));
 return {z,bands};
}
export type Basis='own'|'revenue'|'rwa'|'wouldRevenue'|'wouldRwa';
/** What a month at work bears of the bank's common costs beyond the charge it pays, cents: by the accounts as they are kept, and as they would be if the subsidiary's own people and work weighed the bank's pools too, the bank's row and its own together. */
export interface Shared {readonly kept:{revenue:number;rwa:number};readonly would:{revenue:number;rwa:number};readonly charge:number}
/** A processor of the study: its pay as it opens, the charge of the months the common costs are measured in, and those costs on one basis. On its own books it bears the charge alone. */
export function installed(costs:Shared,basis:Basis,wage:number,least:number):Resources{
 const by=basis==='revenue'||basis==='wouldRevenue'?'revenue' as const:'rwa' as const;
 return {wage,prices:1,charge:costs.charge,shared:basis==='own'?0:costs[basis==='revenue'||basis==='rwa'?'kept':'would'][by],setup:2_000_000*$,least};
}
export const BASES=['own','revenue','rwa','wouldRevenue','wouldRwa'] as const;
export type Row={basis:Basis;z:Study;bands:ReturnType<typeof againstBands>};
export const sweep=(c:Catalog,of:(basis:Basis)=>Resources):Row[]=>BASES.flatMap(basis=>{
 const r=of(basis);
 return CASES.prices.flatMap(price=>CASES.requests.flatMap(requests=>[false,true].map(stress=>({basis,...agree(c,r,{price,requests,stress})}))));
});
export function tally(rows:readonly Row[]){
 const part=(xs:readonly Row[],key:'accounts'|'months')=>Object.fromEntries(['below','within','above',null].map(v=>[v??'none',xs.filter(x=>x.bands[key]===v).length]));
 const of=(xs:readonly Row[])=>({cases:xs.length,breakEven:xs.filter(x=>x.z.first!==null).length,reached:xs.filter(x=>x.z.distance!==null&&x.z.distance<=0).length,sustained:xs.filter(x=>x.z.sustained!==null).length,accounts:part(xs,'accounts'),months:part(xs,'months')});
 return {...of(rows),ordinary:of(rows.filter(x=>!x.z.x.stress)),adverse:of(rows.filter(x=>x.z.x.stress)),byBasis:BASES.map(b=>({basis:b,...of(rows.filter(x=>x.basis===b))}))};
}
/** Each case that misses a band, and what puts it there: what the case has against the usual price, pace and calm. */
export function misses(rows:readonly Row[]){
 return rows.filter(x=>x.bands.accounts!=='within'||x.bands.months!=='within').map(({basis,z,bands})=>{
  const why=[z.x.price<1&&'a price '+Math.round(100*(1-z.x.price))+'% under the usual',z.x.requests<CASES.requests[1]&&z.x.requests+' requests a year in place of '+CASES.requests[1],z.x.stress&&'a downturn that never ends (half the requests, a tenth of the clients leaving each year)'].filter(Boolean).join(', ');
  return {basis,...z.x,first:z.first,accounts:bands.accounts,sustained:z.sustained,months:bands.months,reached:z.reached,atReached:z.atReached,value:z.value,
   cause:(why?why[0]?.toUpperCase()+why.slice(1)+'. ':'')+(z.first===null?'An account does not cover its part of the platform':z.reached<z.first?'Too few clients come in ten years to fill the platform to its break-even':
    bands.months===null&&bands.accounts!=='above'?'Pays its way at the end, too late to recover the opening and early losses in ten years':bands.accounts==='above'?(basis==='wouldRevenue'||basis==='wouldRwa'?'Above the band: its own people and work would weigh the bank’s common costs too, which the band’s estimate did not count':'The price leaves too little an account'):bands.accounts==='below'?'The price leaves more an account than the estimate':
    bands.months==='below'?'Twice the usual clients come: recovered sooner than the band':'Recovered later than the band')};
 });
}
