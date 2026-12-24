/**
 * Independent worksheet for the break-even study of the insurer (catalog 31, Phase 9 stage 29). Every figure is
 * written out here as the frozen config has it, and one policy is followed from its writing to its last claim by
 * sums that use none of the production formulas; then each case is set beside `studyInsurer`: a difference of more
 * than a dollar in an amount, or of anything in a count, stops the example. Cents; months count from the setup.
 */
import {INSURANCE_PRICES,type InsurancePrice} from '@denovo/config';
import type {Catalog} from '../src/bank/catalog';
import {insurerBands,studyInsurer,type InsurerQuote,type InsurerStudy,type Resources} from '../src/businesses/insurer-economics';

const $=100,M=1_000_000*$,ROUND=(v:number)=>v<0?-Math.round(-v):Math.round(v),SUM=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0);
/** The cases (insurer.json, `study`), by hand. */
export const CASES={assets:[1_000*M,3_000*M,10_000*M],volumes:[.5,1,2],storms:[[1,.035],[3,.022],[2,.075]] as [number,number][],teams:[1,2,3]};
export const BANDS={premium:[8*M,25*M],months:[24,84]} as const;
const PRICE={discount:.9,standard:1,premium:1.1},COMERS={discount:1.4,standard:1,premium:.6},STAY={discount:.92,standard:.89,premium:.85};
const OFFICERS=3*220_000*$,TEAM=(105_000+65_000)*$,LOADING=1.32,SYSTEMS=56_000*$,MINIMUM=5*M,TICKET=2_000*$,TAX=.27;
const KNOTS={property:[[0,.35],[2,.72],[5,.92],[11,1]],casualty:[[0,.05],[5,.22],[11,.42],[15,.5],[23,.75],[35,1]]} as const;
/** The share of a month's claims paid by an age, on the straight lines between the ages given. */
export function paidBy(line:keyof typeof KNOTS,age:number){
 let [a,v]:readonly [number,number]=KNOTS[line][0];
 for(const [b,w] of KNOTS[line]){if(age<=b)return b===a?w:v+(w-v)*(age-a)/(b-a);a=b;v=w;}
 return 1;
}
/** A year's storms on a cent of property premium at standard rates, from the law of their tail: events a year, each striking a part of the business, 84 cents of insured buildings behind each cent. */
export function storms([rate,part]:readonly [number,number],bare=false){
 const most=84*part,least=most*.0025,shape=1.3;
 // The average of what is over `from` and no more than `to`: the least damage in full, then the tail.
 const over=(from:number,to:number)=>rate*(Math.max(0,Math.min(to,least)-from)+(to>least?least/(shape-1)*(Math.pow(Math.max(from,least)/least,1-shape)-Math.pow(Math.min(to,most)/least,1-shape)):0));
 const gross=over(0,most),worst=Math.min(most,least*Math.pow(rate/-Math.log(.99),1/shape)),limit=bare?0:Math.max(0,worst-.1);
 const borne=limit?over(.1,.1+limit):0;
 return {gross,borne,cover:limit?Math.max(.02*limit,1.75*borne):0,worst,kept:worst-limit};
}
interface Life {flow:number[];held:number[];force:number[];due:number;reserves:[number,number];premium:number;storm:ReturnType<typeof storms>}
/** One policy: a five-hundredth of those left cancel each month, a twelfth of what is left is earned, claims come as it is covered and are paid by their curves. */
export function policy(x:InsurerQuote,yearly:number):Life{
 const premium=TICKET*PRICE[x.price],storm=storms(x.storms,x.bare),worse=x.stress?1.1:1,left=(m:number)=>m<0||m>11?0:Math.pow(.998,m);
 const home=TICKET*.45/12*(.58*worse+storm.gross-storm.borne),other=TICKET*.55/12*.74*worse,flow:number[]=[],held:number[]=[],reserves:[number,number]=[0,0];
 for(let m=0;m<47;m++){
  const back=m&&m<12?premium*(left(m-1)-left(m))*(12-m)/12:0,sold=m?0:premium;
  const earned=premium*left(m)/12,unearned=premium*left(m)*Math.max(0,11-m)/12;
  let property=0,casualty=0;
  for(let at=0;at<=Math.min(m,11);at++){property+=home*left(at)*(1-paidBy('property',m-at));casualty+=other*left(at)*(1-paidBy('casualty',m-at));}
  const owed=sold*.86;
  flow.push(earned-.14*(sold-back)-.02*(sold-back)-left(m)*(home+other+TICKET*.45/12*storm.cover)+(held[m-1]??0)*.8*yearly/12);
  held.push(unearned+property+casualty-owed);reserves[0]+=property;reserves[1]+=casualty;
 }
 return {flow,held,force:Array.from({length:12},(_,m)=>left(m)),due:premium*.86,reserves,premium,storm};
}
export function sheet(r:Resources,yearly:number,x:InsurerQuote){
 const u=policy(x,yearly),lived=SUM(u.force),share=(v:number)=>v/lived,wages=(t:number)=>ROUND((OFFICERS+t*TEAM)*LOADING/12),month=(t:number)=>wages(t)+SYSTEMS+r.shared;
 const unit=12*share(SUM(u.flow)),bonds=.8*share(SUM(u.held));
 function stands(n:number){
  const property=n*TICKET*.45,premium=n*u.premium,credit=.05*n*share(u.due),assets=.003*MINIMUM+.01*.4*n*bonds;
  const reserves=.2*n*share(u.reserves[0])+.3*n*share(u.reserves[1]),written=.25*Math.max(0,.45*premium-property*u.storm.cover)+.2*.55*premium,storm=property*u.storm.kept;
  // To the next cent, as a state counts it.
  const required=Math.max(MINIMUM,Math.ceil(Number((Math.sqrt(assets**2+credit**2+reserves**2+written**2+storm**2)/2).toFixed(4)))),need=Math.max(required,(premium-property*u.storm.cover)/3);
  return {required,need,interest:(need-required)*yearly};
 }
 const year=(n:number,t:number)=>ROUND(n*unit+stands(n).interest-12*month(t)),sizes=(t:number)=>Array.from({length:100*t+1},(_,k)=>50*k);
 const annual=sizes(x.teams).map(n=>year(n,x.teams)),hired=sizes(3).map(n=>year(n,Math.max(1,Math.ceil(n/5000)))),signs=(v:number[])=>v.flatMap((y,k)=>k&&(y>=0)!==((v[k-1] as number)>=0)?[50*k]:[]);
 // Forty agencies a team, $15,000,000 of premium each, of which so many change companies in a year and see one of eight.
 const come=x.teams*40*15*M/TICKET*r.changing/12/8*COMERS[x.price]*x.volume*(x.stress?.75:1),again=STAY[x.price]*Math.pow(.998,11);
 const afford=Math.max(0,...sizes(3).filter(n=>stands(n).need<=r.headroom)),room=Math.min(5000*x.teams,Math.floor(come/(1-again)*lived),afford);
 const written:number[]=[];
 let value=-r.setup,low=value,losses=0,last=0,put=MINIMUM+r.setup,given=put,open=0;
 for(let m=1;m<=120;m++){
  const alive=()=>SUM(written.map((w,at)=>w*(u.force[m-1-at]??0)));
  written.push(0);
  if(m>3)written[m-1]=Math.max(0,Math.min(room-alive(),again*(written[m-13]??0)+come*Math.min(12,m)/12));
  open=alive();
  const s=stands(open),income=SUM(written.map((w,at)=>w*(u.flow[m-1-at]??0)))+s.interest/12-month(m>3?x.teams:0)-(x.stress&&m===36?open*TICKET*.45*u.storm.kept:0);
  if(income<0)losses-=income;
  value+=income;low=Math.min(low,value);if(value<0)last=m;
  put=Math.max(put,s.need-value);given=Math.max(given,s.required-Math.min(0,value));
 }
 const k=annual.findIndex(v=>v>=0),first=k<0?null:50*k,offer=year(room,x.teams),paid=last<120&&offer>0?last+1:null,gaps=[Math.max(0,ROUND(put-r.cash)),Math.max(0,ROUND(given-r.headroom))];
 return {u,unit,fixed:month(x.teams),room,annual,signs:signs(annual),hired,turns:signs(hired),first,breakEven:first===null?null:ROUND(first*u.premium),offer,open,losses,low,value,put,given,gaps,paid,funded:gaps.some(Boolean)?null:paid,
  returned:offer*(1-TAX)/stands(room).need};
}
const inBand=(v:number|null,[low,high]:readonly [number,number])=>v===null?null:v<low?'below':v>high?'above':'within';
const near=(a:number,b:number)=>Math.abs(a-b)<=$,same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const all=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((v,i)=>near(v,b[i] as number));
/** The study and the worksheet at one case, or an error that names what differs. */
export function agree(c:Catalog,r:Resources,yearly:number,x:InsurerQuote){
 const z=studyInsurer(c,r,x),w=sheet(r,yearly,x),bands=insurerBands(c,z);
 const wrong=Object.entries({unit:near(z.unit.contribution,w.unit),flow:z.unit.flow.length<=47&&w.u.flow.every((v,i)=>near(v,z.unit.flow[i]??0)),held:w.u.held.every((v,i)=>near(v,z.unit.held[i]??0)),storm:Object.entries(w.u.storm).every(([k,v])=>Math.abs(v-z.unit.storm[k as keyof typeof w.u.storm])<1e-6),
  fixed:z.fixed===w.fixed,room:z.available===w.room,curve:all(z.curve,w.annual),crossings:same(z.crossings,w.signs),stepped:all(z.stepped.curve,w.hired)&&same(z.stepped.crossings,w.turns),first:z.first===w.first,breakEven:z.breakEven===w.breakEven,
  offer:near(z.atOffer,w.offer),path:near(z.trough,w.low)&&near(z.cumulative,w.value)&&near(z.losses,w.losses)&&Math.abs(z.inForce-w.open)<.01,capital:near(z.capital,w.put)&&near(z.given,w.given)&&near(z.cashGap,Number(w.gaps[0]))&&near(z.capitalGap,Number(w.gaps[1])),
  payback:z.sustained===w.paid&&z.funded===w.funded,returned:Math.abs(z.returned-w.returned)<1e-6,bands:bands.premium===inBand(w.breakEven,BANDS.premium)&&bands.months===inBand(w.paid,BANDS.months)}).filter(([,ok])=>!ok).map(([k])=>k);
 if(wrong.length)throw Error('Insurer study mismatch: '+wrong.join(', ')+' '+JSON.stringify(x));
 return {z,bands};
}
type Row={assets:number;z:InsurerStudy;bands:ReturnType<typeof insurerBands>};
/** Every case of the study for groups of each size. */
export function sweep(c:Catalog,group:(assets:number)=>Resources,yearly:number):Row[]{
 return CASES.assets.flatMap(assets=>INSURANCE_PRICES.flatMap(price=>CASES.volumes.flatMap(volume=>CASES.storms.flatMap(storms=>CASES.teams.flatMap(teams=>[false,true].map(stress=>({assets,...agree(c,group(assets),yearly,{price,volume,storms,teams,stress})})))))));
}
/** What the cases of a sweep come to: how many pay, where, and how they stand against the bands. */
export function tally(rows:readonly Row[]){
 const count=(xs:readonly Row[],f:(x:Row)=>boolean)=>xs.filter(f).length,part=(xs:readonly Row[],key:'premium'|'months')=>Object.fromEntries(['below','within','above',null].map(v=>[v??'none',count(xs,x=>x.bands[key]===v)]));
 const of=(xs:readonly Row[])=>({cases:xs.length,breakEven:count(xs,x=>x.z.first!==null),attainable:count(xs,x=>x.z.distance!==null&&x.z.distance<=0),paidBack:count(xs,x=>x.z.sustained!==null),funded:count(xs,x=>x.z.funded!==null),premium:part(xs,'premium'),months:part(xs,'months')});
 const by=<K>(f:(x:Row)=>K)=>[...new Map(rows.map(x=>[JSON.stringify(f(x)),f(x)])).entries()].map(([key,at])=>{const xs=rows.filter(x=>JSON.stringify(f(x))===key);return {at,breakEven:count(xs,x=>x.z.first!==null),paidBack:count(xs,x=>x.z.sustained!==null),funded:count(xs,x=>x.z.funded!==null)};});
 return {...of(rows),crossings:rows.reduce((n,x)=>n+x.z.crossings.length,0),stepped:rows.reduce((n,x)=>n+x.z.stepped.crossings.length,0),undone:count(rows,x=>x.z.stepped.crossings.length>1),
  ordinary:of(rows.filter(x=>!x.z.x.stress)),adverse:of(rows.filter(x=>x.z.x.stress)),byGroup:by(x=>x.assets),byPrice:by(x=>x.z.x.price),byVolume:by(x=>x.z.x.volume),byStorms:by(x=>x.z.x.storms),byTeams:by(x=>x.z.x.teams)};
}
/** One case in a few lines, amounts in cents. */
export function inShort({z,bands}:Pick<Row,'z'|'bands'>){
 return {contributionAPolicy:ROUND(z.unit.contribution),costAYear:12*z.fixed,available:z.available,heldBy:z.binding,premium:z.premium,breakEvenPolicies:z.first,breakEvenPremium:z.breakEven,crossings:z.crossings,hiring:z.stepped.crossings,
  atOffer:z.atOffer,returnOnCapital:Math.round(1e4*z.returned)/1e4,trough:z.trough,capital:z.capital,groupGivesUp:z.given,payback:z.sustained,funded:z.funded,bands};
}
/** What a group of so many assets has to spare: the study's 12% of capital over the total capital a well capitalized bank must keep, in regulatory capital and in cash. */
export function groupOf(c:Catalog,assets:number,rest:Omit<Resources,'cash'|'headroom'>):Resources{
 const well=c.config.capital.pca.find(x=>x.category==='wellCapitalized')?.total;
 if(!well)throw Error('No capital category');
 const free=Math.round(assets*(.12-well));
 return {cash:free,headroom:free,...rest};
}
export const base:InsurerQuote={price:'standard' satisfies InsurancePrice,volume:1,storms:CASES.storms[1] as [number,number],teams:2,stress:false};
