/**
 * Independent worksheet for the break-even studies of the capital markets lines (catalog 32 and 33, Phase 9
 * stage 28). Every figure is written out here as the frozen config has it and each mandate worked month by
 * month without the production formulas, then set beside `studyIssues` and `studyMandates` case by case: a
 * difference of more than a dollar in an amount, or of anything in a count, stops the example. Cents; months count from the closing.
 */
import type {Catalog} from '../src/bank/catalog';
import {againstBands,studyIssues,studyMandates,type IssueQuote,type MandateQuote,type Resources,type Study} from '../src/businesses/capital-markets-economics';

const $=100,M=1_000_000*$,ROUND=(v:number)=>v<0?-Math.round(-v):Math.round(v),SUM=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0);
const LOADING=1.32,HORIZON=120,RAMP=12,CAPITAL=.12,STRESS=2,RISE=.02,FALL=.25,TREND=.055;

// Catalog 33, by hand (capital-markets.json).
export const ISSUES={assets:[1000*M,5000*M,15000*M],tickets:[3*M,10*M,30*M],spreads:[.005,.007,.009],unsold:[.05,.15,.35],bankers:[1,2,3]};
export const ISSUE_BANDS={annual:[200*M,600*M],months:[24,84]} as const;
const DESK={team:850_000*$,platform:20_000*$,review:4_000*$,monitor:150*$,places:3,payout:.2};
// Catalog 32, by hand (investment-bank.json): four kinds, each in three sizes with their weight and fee.
export const MANDATES={assets:[3000*M,10000*M,30000*M],mandates:[4,9,18],fees:[.8,1,1.2],unsold:[.05,.1,.3],bankers:[1,2,3]};
export const MANDATE_BANDS={annual:[3*M,8*M],months:[24,84]} as const;
const HOUSE={team:1_200_000*$,platform:60_000*$,review:8_000*$,monitor:500*$,places:6,payout:.3};
const KINDS=[
 {name:'bonds',a:3,sizes:[[10,.5,.01],[25,.35,.009],[60,.15,.0075]],wider:.25,documents:75_000*$,execution:.0002,months:84,quiet:1-.02*20-.35-.5*(FALL+TREND)},
 {name:'shares',a:1.2,sizes:[[10,.5,.06],[25,.35,.055],[50,.15,.05]],wider:.1,documents:150_000*$,execution:0,months:0,quiet:1-.4-3*(FALL+TREND)},
 {name:'placements',a:2.4,sizes:[[10,.4,.02],[30,.4,.015],[75,.2,.01]],wider:.25,documents:30_000*$,execution:0,months:84,quiet:1-.02*10-.25-.5*(FALL+TREND)},
 {name:'sales',a:2.4,sizes:[[25,.5,.026],[75,.35,.018],[200,.15,.0125]],wider:0,documents:25_000*$,execution:0,months:9,quiet:1-.02*10-.3-1.5*(FALL+TREND)},
] as const;
export type KindName=(typeof KINDS)[number]['name'];
const NAMES={bonds:{kind:'underwriting',security:'corporate'},shares:{kind:'underwriting',security:'equity'},placements:{kind:'placement',security:'corporate'},sales:{kind:'advice',security:'company'}} as const;

/** What a bond is worth per unit of par at a yield: each coupon and the principal discounted one by one. */
export function worth(coupon:number,yearly:number,months:number){
 let value=0,factor=1;
 for(let m=1;m<=months;m++){factor/=1+yearly/12;value+=coupon/12*factor;}
 return value+factor;
}
interface Line {fee:number;flow:number[];held:number[];bought:number;shock:number;rwa:number;places:number}
interface Paper {par:number;fee:number;documents:number;payout:number;unit:number;unsold:number;bid:number;clear:number;pace:number;age:number;coupon:number;monitor:number;funding:number;weight:number;/** What a unit of par loses in the fall, so many months after closing. */drop:(age:number)=>number}
/** One issue bought and sold on: the closing, then the bonds left over month by month until the last is gone. */
export function issue(x:Paper):Line {
 const sold=Math.floor(x.par*(1-x.unsold)/x.unit+1e-9)*x.unit;
 let par=x.par-sold,value=ROUND(par*(1-x.bid)),shock=x.par*x.drop(0),rwa=0;
 const flow=[x.fee-x.documents-ROUND(x.fee*x.payout)+value-par],held=[value];
 for(let age=1;par>0;age++){
  shock+=par*x.drop(age-1);rwa+=value*x.weight;
  const all=age>=x.age,out=all?par:Math.min(par,Math.max(x.unit,Math.floor(par*x.pace/x.unit)*x.unit)),left=par-out,after=ROUND(left*(1-x.bid));
  flow.push(ROUND(par*x.coupon/12)+ROUND(out*(1-(all?x.clear:x.bid)))+after-value-x.monitor-ROUND(value*x.funding/12));
  par=left;value=after;held.push(value);
 }
 return {fee:x.fee,flow,held,bought:x.par,shock,rwa,places:1};
}
function schedule(r:Resources,u:Line,x:{house:typeof DESK;bankers:number;demand:number;room:number;stress:boolean;size:number;equity:number|null}){
 const unit=SUM(u.flow),month=(k:number)=>ROUND(x.house.team*k*LOADING/12)+x.house.platform+x.house.review+r.shared;
 const carries=(k:number)=>Math.floor(12*k*x.house.places/u.places),year=(n:number,k=x.bankers)=>ROUND(n*unit-12*month(k));
 const pace=Math.min(carries(x.bankers),Math.floor(x.demand),x.room);
 const signs=(xs:number[])=>xs.flatMap((v,n)=>n&&(xs[n-1] as number)>=0!==v>=0?[n]:[]);
 const annual=Array.from({length:carries(x.bankers)+1},(_,n)=>year(n)),steps=Array.from({length:carries(3)+1},(_,n)=>year(n,[1,2,3].find(k=>carries(k)>=n)));
 // The path, mandate by mandate.
 const opened:number[]=[];
 let value=-r.setup,low=value,losses=0,last=0;
 const led=(m:number)=>Math.floor(pace*(m<=RAMP?m*(m+1)/2:RAMP*(RAMP+1)/2+RAMP*(m-RAMP))/(12*RAMP));
 for(let m=1;m<=HORIZON;m++){
  for(let i=led(m-1);i<led(m);i++)opened.push(m);
  const income=SUM(opened.map(at=>u.flow[m-at]??0))-month(x.bankers)-(x.stress&&m===RAMP+1?u.shock*pace/12:0);
  if(income<0)losses-=income;
  value+=income;low=Math.min(low,value);if(value<0)last=m;
 }
 const first=annual.findIndex(v=>v>=0),need=Math.ceil(x.equity??pace/12*u.rwa*CAPITAL),cash=Math.max(0,ROUND(-low+Math.ceil(pace/12)*u.bought+pace/12*SUM(u.held)-r.cash)),capital=Math.max(0,need-r.headroom);
 const sustained=last<HORIZON&&year(pace)>0?last+1:null;
 return {unit,fixed:month(x.bankers),pace,annual,signs:signs(annual),steps,turns:signs(steps),first:first<0?null:first,breakEven:first<0?null:first*x.size,atOffer:year(pace),led:led(HORIZON),losses,low,value,need,cash,capital,sustained,funded:cash||capital?null:sustained};
}
/** Catalog 33 by hand, at one level of Treasury yields. */
export function issueSheet(r:Resources,level:number,x:IssueQuote){
 const m=x.stress?STRESS:1,small=x.ticket<=10*M,yields=(t:number)=>small?.74*t+.001*m:.76*t+.0015*m,coupon=yields(level);
 const u=issue({par:x.ticket,fee:ROUND(x.ticket*x.spread*(x.stress?1.25:1)),documents:7_500*$+ROUND(x.ticket*.0005),payout:DESK.payout,unit:5_000*$,unsold:Math.min(1,x.unsold+.2*(m-1)),
  bid:.0025*m,clear:.01*m,pace:.33,age:12,coupon,monitor:DESK.monitor,funding:r.funding,weight:.2,drop:age=>1-worth(coupon,yields(level+RISE),120-age)});
 const busy=x.stress?Math.max(.05,1-25*RISE-.3*(m-1)):1,rate=12*(4+(x.bankers-1))*busy*.9;
 return {u,...schedule(r,u,{house:DESK,bankers:x.bankers,demand:rate+1e-9,room:x.ticket>r.capital*.25?0:Math.floor(12*r.capital*.5/(x.ticket+SUM(u.held))),stress:x.stress,size:x.ticket,equity:null})};
}
/** Catalog 32 by hand: twelve sorts of mandate, each in its share of the flow. */
export function mandateSheet(r:Resources,level:number,x:Omit<MandateQuote,'only'>&{only?:KindName}){
 const m=x.stress?STRESS:1,coupon=level+.011*m,kinds=KINDS.filter(k=>!x.only||k.name===x.only),pace=(k:(typeof KINDS)[number])=>k.a*(x.stress?Math.max(.05,k.quiet):1);
 const rows=kinds.flatMap(k=>k.sizes.map(([millions,weight,fee])=>{
  const par=millions*M,spread=k.name==='sales'?Math.min(.03,Math.max(.01,fee*x.fees)):fee*x.fees*(1+k.wider*(m-1)),documents=k.documents+ROUND(par*k.execution);
  const agent=(paid:number,months:number):Line=>({fee:paid,flow:Array.from({length:months+1},(_,i)=>(i===months?paid*(1-HOUSE.payout):0)-(i===0?documents:0)),held:[0],bought:0,shock:0,rwa:0,places:months?months+1:1});
  const line=k.name==='sales'?agent(ROUND(par*spread)*(x.stress?.1:.6),9):
   k.name==='placements'?agent(ROUND(Math.floor(par*(.85-.25*(m-1))/(1_000*$)+1e-9)*1_000*$*spread),0):
   issue({par,fee:ROUND(par*spread),documents,payout:HOUSE.payout,unit:1_000*$,unsold:x.unsold+.2*(m-1),monitor:HOUSE.monitor,funding:0,
    ...(k.name==='bonds'?{bid:.005*m,clear:.015*m,pace:.33,age:6,coupon,weight:1,drop:(age:number)=>1-worth(coupon,coupon+RISE,84-age)}:{bid:.02*m,clear:.05*m,pace:.5,age:3,coupon:0,weight:3,drop:()=>1.2*FALL})});
  return {weight:weight*pace(k),line};
 }));
 const all=SUM(rows.map(q=>q.weight)),mean=(f:(l:Line)=>number)=>SUM(rows.map(q=>q.weight*f(q.line)))/all,long=Math.max(...rows.map(q=>q.line.flow.length));
 const spread=(f:(l:Line)=>number[])=>Array.from({length:long},(_,i)=>mean(l=>f(l)[i]??0));
 const u:Line={fee:mean(l=>l.fee),flow:spread(l=>l.flow),held:spread(l=>l.held),bought:mean(l=>l.bought),shock:mean(l=>l.shock),rwa:mean(l=>l.rwa),places:mean(l=>l.places)};
 const ordinary=SUM(kinds.map(k=>k.a)),demand=x.mandates*ordinary/9*(1+.6*(x.bankers-1))*SUM(kinds.map(pace))/ordinary;
 const largest=Math.max(0,...kinds.map(k=>k.name==='bonds'?60*M:k.name==='shares'?50*M:0));
 const room=largest>r.capital*.25?0:u.bought?Math.floor(12*r.capital*.5/(u.bought+SUM(u.held))):12*3*HOUSE.places;
 return {u,...schedule(r,u,{house:HOUSE,bankers:x.bankers,demand:demand+1e-9,room,stress:x.stress,size:u.fee,equity:Math.max(250_000*$,largest/.25)})};
}
const inBand=(v:number|null,[low,high]:readonly [number,number])=>v===null?null:v<low?'below':v>high?'above':'within';
const near=(a:number,b:number)=>Math.abs(a-b)<=$;
const all=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((v,i)=>near(v,b[i] as number));
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function check(c:Catalog,line:string,z:Study,w:ReturnType<typeof schedule>&{u:Line}){
 const bands=againstBands(c,line,z),own=line==='investmentBank'?MANDATE_BANDS:ISSUE_BANDS;
 const wrong=Object.entries({unit:near(z.unit.contribution,w.unit),flow:all(z.unit.flow,w.u.flow),held:all(z.unit.held,w.u.held),fee:near(z.unit.fee,w.u.fee),shock:near(z.unit.shock,w.u.shock),fixed:z.fixed===w.fixed,pace:z.available===w.pace,
  curve:all(z.curve,w.annual),crossings:same(z.crossings,w.signs),stepped:all(z.stepped.curve,w.steps)&&same(z.stepped.crossings,w.turns),first:z.first===w.first,breakEven:z.breakEven===null?w.breakEven===null:near(z.breakEven,w.breakEven??NaN),
  path:near(z.trough,w.low)&&near(z.cumulative,w.value)&&near(z.losses,w.losses)&&z.led===w.led,needs:near(z.capitalNeed,w.need)&&near(z.cashGap,w.cash)&&near(z.capitalGap,w.capital),
  payback:z.sustained===w.sustained&&z.funded===w.funded,bands:bands.annual===inBand(w.breakEven,own.annual)&&bands.months===inBand(w.sustained,own.months)}).filter(([,ok])=>!ok).map(([k])=>k);
 if(wrong.length)throw Error('Capital markets study mismatch: '+wrong.join(', ')+' '+JSON.stringify(z.x));
 return {z,bands};
}
const levelOf=(r:Resources)=>Number(r.rates.curveYields[r.rates.curveMonths.indexOf(120)]);
export const agreeIssue=(c:Catalog,r:Resources,x:IssueQuote)=>check(c,'muniDealer',studyIssues(c,r,x),issueSheet(r,levelOf(r),x));
export function agreeMandate(c:Catalog,r:Resources,x:Omit<MandateQuote,'only'>&{only?:KindName}){
 const {only,...rest}=x;
 return check(c,'investmentBank',studyMandates(c,r,{...rest,...(only?{only:NAMES[only]}:{})}),mandateSheet(r,levelOf(r),x));
}
/** What a bank of the examples has free, in cash and in capital: the study's 12% of its assets over the total capital a well capitalized bank must keep. */
export function free(c:Catalog,assets:number){
 const well=c.config.capital.pca.find(x=>x.category==='wellCapitalized')?.total;
 if(!well)throw Error('No capital category');
 return Math.round(assets*(CAPITAL-well));
}
/** A bank of so many assets, with the study's capital, and whatever else a funded installation showed. */
export const bankOf=(assets:number,rest:Omit<Resources,'capital'>):Resources=>({capital:Math.round(assets*CAPITAL),...rest});

type Row={assets:number;z:Study;bands:ReturnType<typeof againstBands>};
/** What the cases of a sweep come to: how many pay, where, and how they stand against the bands. */
export function tally(rows:readonly Row[]){
 const count=(f:(x:Row)=>boolean)=>rows.filter(f).length,part=(xs:readonly Row[],key:'annual'|'months')=>Object.fromEntries(['below','within','above',null].map(v=>[v??'none',xs.filter(x=>x.bands[key]===v).length]));
 const of=(xs:readonly Row[])=>({cases:xs.length,breakEven:xs.filter(x=>x.z.first!==null).length,attainable:xs.filter(x=>x.z.distance!==null&&x.z.distance<=0).length,sustained:xs.filter(x=>x.z.sustained!==null).length,annual:part(xs,'annual'),months:part(xs,'months')});
 return {...of(rows),funded:count(x=>x.z.funded!==null),crossings:rows.reduce((n,x)=>n+x.z.crossings.length,0),stepped:rows.reduce((n,x)=>n+x.z.stepped.crossings.length,0),undone:count(x=>x.z.stepped.crossings.length>1),
  bySize:[...new Set(rows.map(x=>x.assets))].map(assets=>({assets,sustained:count(x=>x.assets===assets&&x.z.sustained!==null),funded:count(x=>x.assets===assets&&x.z.funded!==null)})),
  ordinary:of(rows.filter(x=>!x.z.x.stress)),adverse:of(rows.filter(x=>x.z.x.stress))};
}
/** One case in a few lines: how many mandates a year it takes to cover the year's costs, whether or not the team could close as many, how many there are, and what the year comes to. */
export function inShort({z}:Pick<Row,'z'>){
 const {contribution}=z.unit;
 return {contribution:Math.round(contribution),costAYear:12*z.fixed,needed:contribution>0?Math.ceil(12*z.fixed/contribution):null,available:z.available,atOffer:z.atOffer,first:z.first,payback:z.sustained,funded:z.funded};
}
const cross=<A,B>(xs:readonly A[],ys:readonly B[])=>xs.flatMap(x=>ys.map(y=>[x,y] as const));
export function sweepIssues(c:Catalog,bank:(assets:number)=>Resources):Row[]{
 return ISSUES.assets.flatMap(assets=>cross(ISSUES.tickets,ISSUES.spreads).flatMap(([ticket,spread])=>cross(ISSUES.unsold,ISSUES.bankers).flatMap(([unsold,bankers])=>[false,true].map(stress=>({assets,...agreeIssue(c,bank(assets),{ticket,spread,unsold,bankers,stress})})))));
}
export function sweepMandates(c:Catalog,bank:(assets:number)=>Resources):Row[]{
 return MANDATES.assets.flatMap(assets=>cross(MANDATES.mandates,MANDATES.fees).flatMap(([mandates,fees])=>cross(MANDATES.unsold,MANDATES.bankers).flatMap(([unsold,bankers])=>[false,true].map(stress=>({assets,...agreeMandate(c,bank(assets),{mandates,fees,unsold,bankers,stress})})))));
}
/** One kind of mandate as a banker's whole business: what each earns, how many a year cover the team, and whether one team can do as many. */
export function kindsAlone(c:Catalog,r:Resources){
 return KINDS.map(({name})=>{
  const z=agreeMandate(c,r,{mandates:MANDATES.mandates[1] as number,fees:1,unsold:MANDATES.unsold[1] as number,bankers:1,stress:false,only:name}).z;
  return {kind:name,fee:Math.round(z.unit.fee),contribution:Math.round(z.unit.contribution),shock:Math.round(z.unit.shock),offered:z.bounds.demand,team:z.bounds.team,first:z.first,feesToBreakEven:z.breakEven===null?null:Math.round(z.breakEven)};
 });
}
