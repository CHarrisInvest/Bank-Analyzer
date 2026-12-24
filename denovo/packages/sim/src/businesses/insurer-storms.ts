import type {BankConfig} from '@denovo/config';
import {exp,log,pow} from '../core/dmath';
import type {Rng} from '../core/rng';
import type {EngineParts} from '../game/month/parts';
import type {MarketModel} from '../markets/model';
import type {RegionalModel} from '../regional/model';

/**
 * The storms, floods and fires of a state (04 §5; 9.29), pure: what happens, apart from what it costs an
 * insurer. Each county is struck as often and as hard as its shipped law says (`regional/model.ts`:
 * damaging events a year, and a Pareto tail over the least damage). A share of a county's events, by kind,
 * are struck by its neighbors too, in the same month and at the same place in their own tails, so that a
 * bad event is bad everywhere it reaches. That changes no county's own odds or average, and makes the
 * worst year of a state worse than the same storms would be one county at a time.
 *
 * Stage 33 draws the nation's events once and passes them to `lossOf` in this shape: `eventsOf` is then
 * asked for every county instead of a state's.
 */
/** One event: its kind, and the share of the value of buildings destroyed in each county it reaches. */
export interface Event {hazard:string;damage:[county:number,share:number][]}
/** The counties that share a border with one. */
export type Near=(county:number)=>readonly number[];
/** One way a hazard may strike: how often in the time asked about, and in each county it strikes together the least share of buildings it destroys. All of them go up by the same draw of the tail. */
export interface Strike {hazard:string;rate:number;shape:number;hits:{county:number;least:number}[]}
type Config=Pick<BankConfig,'insurer'>;

/** Nothing is near where the game has no map. */
export const nearOf=(markets:Pick<MarketModel,'assets'>|null|undefined):Near=>county=>markets?.assets.geo.counties[county]?.adjacent??[];
/**
 * Every way these counties are struck in a year, or in one month of the year (1 = January) by its season.
 * A county's events are parted between those that stay in it and those that come from around a county: its
 * own or one of its neighbors'. Around each such county the wide events strike the more exposed of its
 * neighborhood each time and the others some of the time, so that a county's own rate is what it was.
 */
export function strikesOf(c:Config,regional:RegionalModel|null,counties:readonly number[],near:Near,month?:number):Strike[]{
 if(!regional)return [];
 const {reach}=c.insurer.catastrophe,{damagingLossShare,tailShape}=regional.config.hazards,at=new Map(counties.map((county,k)=>[county,k] as const));
 return regional.hazards.flatMap(h=>{
  const shape=Number(tailShape[h.id]),wide=reach[h.id]??0,rate=(county:number)=>Number(h.damagingPerYear[county]??0)*(month===undefined?1:h.seasons[Number(h.season[county])]?.months[month-1]??0);
  const struck=counties.flatMap(county=>{
   const n=rate(county),smallest=Number(h.lossRate[county])/Number(h.frequency[county])*(shape-1)/shape;
   return n>0?[{county,rate:n,alone:n,least:Math.min(1,Math.max(damagingLossShare,smallest))}]:[];
  });
  // By the county an event centers on, whether or not it is one of these: who it may reach.
  const around=new Map<number,{x:(typeof struck)[number];level:number}[]>();
  if(wide)for(const x of struck){
   const centers=[x.county,...near(x.county)],level=x.rate/centers.length;
   for(const o of centers){const list=around.get(o);if(list)list.push({x,level});else around.set(o,[{x,level}]);}
  }
  const together:Strike[]=[];
  for(const [,list] of [...around].sort((a,b)=>a[0]-b[0])){
   list.sort((a,b)=>b.level-a.level||Number(at.get(a.x.county))-Number(at.get(b.x.county)));
   for(let k=1;k<list.length;k++){
    const n=wide*(Number(list[k]?.level)-(list[k+1]?.level??0));
    if(!(n>0))continue;
    const hits=list.slice(0,k+1).map(({x})=>x);
    for(const x of hits)x.alone-=n;
    together.push({hazard:h.id,rate:n,shape,hits:hits.map(({county,least})=>({county,least}))});
   }
  }
  return [...struck.flatMap(({county,alone,least})=>alone>0?[{hazard:h.id,rate:alone,shape,hits:[{county,least}]}]:[]),...together];
 });
}
const known=new WeakMap<object,Map<string,Strike[]>>();
/** The same, worked out once for an engine: neither the map nor the law ever changes. `apart` takes each county by itself, which is enough where only what storms cost in all is asked. */
export function strikesFor(parts:Pick<EngineParts,'config'|'regional'|'markets'>,counties:readonly number[],month?:number,apart=false):Strike[]{
 const all=known.get(parts)??new Map<string,Strike[]>(),key=(month??0)+':'+apart+':'+counties.join();
 known.set(parts,all);
 const found=all.get(key)??strikesOf(parts.config,parts.regional,counties,apart?()=>[]:nearOf(parts.markets),month);
 all.set(key,found);
 return found;
}
/** What happens in a month in these counties: how many events, which, and how bad. */
export function eventsOf(strikes:readonly Strike[],draw:Rng):Event[]{
 const ends:number[]=[];
 let all=0;
 for(const x of strikes)ends.push(all+=x.rate);
 const events:Event[]=[];
 for(let t=0;all>0;){
  t-=log(1-draw.uniform());
  if(t>=all)break;
  const which=draw.uniform()*all;
  let low=0,high=ends.length-1;
  while(low<high){const mid=(low+high)>>1;if(which<Number(ends[mid]))high=mid;else low=mid+1;}
  const x=strikes[low] as Strike,up=pow(1-draw.uniform(),-1/x.shape);
  events.push({hazard:x.hazard,damage:x.hits.map(({county,least})=>[county,Math.min(1,least*up)])});
 }
 return events;
}
/** What an event costs those who insure buildings: the share destroyed, of the buildings behind each county's property premium, as far as insurers pay for such damage. Cents. */
export function lossOf(c:Config,event:Event,property:(county:number)=>number){
 const {values,insured}=c.insurer.catastrophe;
 return Math.round(event.damage.reduce((n,[county,share])=>n+share*property(county),0)*values*insured);
}

/** One way storms may cost a company something: how often in the time asked about, the least it would lose, the most, and the tail between; `more` holds the other counties struck with it. Money, or whatever the property premium is in. */
export interface Peril {hazard:string;county:number;rate:number;least:number;most:number;shape:number;more?:{county:number;least:number;most:number}[]}
/** The strikes that reach counties where the company has property premium, at what they would cost it. `property` goes by `counties`. */
export function perilsFrom(c:Config,strikes:readonly Strike[],counties:readonly number[],property:ArrayLike<number>):Peril[]{
 const {values,insured}=c.insurer.catastrophe,most=new Map(counties.map((county,k)=>[county,Number(property[k])*values*insured] as const));
 return strikes.flatMap(x=>{
  const [first,...more]=x.hits.flatMap(({county,least})=>{const top=most.get(county)??0;return top>0?[{county,least:top*least,most:top}]:[];});
  return first?[{hazard:x.hazard,county:first.county,rate:x.rate,least:first.least,most:first.most,shape:x.shape,...(more.length?{more}:{})}]:[];
 });
}
/** The pieces of what a peril costs as its draw of the tail goes up from one: `flat` for the counties wholly lost, and so much more for each step of the draw, from `up`. */
function pieces(x:Peril){
 const parts=[x,...(x.more??[])].sort((a,b)=>a.most/a.least-b.most/b.least);
 let flat=0,slope=parts.reduce((n,p)=>n+p.least,0),up=1;
 const out:{up:number;flat:number;slope:number}[]=[];
 for(const p of parts){
  out.push({up,flat,slope});
  up=p.most/p.least;flat+=p.most;slope-=p.least;
 }
 return {out,end:up,most:flat};
}
/** What storms are expected to cost between two amounts of each, in the time their rates are for. */
export function layerOf(xs:readonly Peril[],from:number,to:number){
 let all=0;
 for(const x of xs)all+=x.rate*(x.more?together(x,from,to):single(x,from,to));
 return all;
}
function single(x:Peril,from:number,to:number){
 const top=Math.min(to,x.most),start=Math.max(from,x.least),q=x.shape-1,tail=(at:number)=>pow(x.least/at,q);
 return Math.max(0,Math.min(top,x.least)-from)+(top>start?x.least/q*(tail(start)-tail(top)):0);
}
function together(x:Peril,from:number,to:number){
 const {out,end}=pieces(x),q=x.shape-1;
 let all=Math.max(0,Math.min(to,Number(out[0]?.slope))-from);
 out.forEach((p,i)=>{
  const low=Math.max(p.up,(from-p.flat)/p.slope),high=Math.min(out[i+1]?.up??end,(to-p.flat)/p.slope);
  if(high>low)all+=p.slope/q*(pow(low,-q)-pow(high,-q));
 });
 return all;
}
/** How often, in the time their rates are for, a storm costs more than this. */
export const oftenOver=(xs:readonly Peril[],loss:number)=>often(xs.map(x=>({x,p:pieces(x)})),loss);
function often(xs:readonly {x:Peril;p:ReturnType<typeof pieces>}[],loss:number){
 let all=0;
 for(const {x,p:{out,most}} of xs){
  if(loss>=most)continue;
  let at=out.length-1;
  while(at>=0){const p=out[at] as (typeof out)[number];if(p.flat+p.slope*p.up<=loss)break;at--;}
  const p=out[at];
  all+=p?x.rate*pow((loss-p.flat)/p.slope,-x.shape):x.rate;
 }
 return all;
}
/**
 * The storm so bad that a worse one comes only in so many years out of all: `odds` of a hundredth is once in a
 * hundred. No draw: the figure is closed in on from both sides, by the straight line between them on the scale
 * where such a tail is straight and every third time by halves, to a billionth of itself.
 */
export function worstOf(perils:readonly Peril[],odds:number){
 const rare=-log(1-odds),xs=perils.map(x=>({x,p:pieces(x)})),off=(loss:number)=>log(Math.max(often(xs,loss),1e-300)/rare);
 let high=xs.reduce((n,{p})=>Math.max(n,p.most),0),low=xs.reduce((n,{x})=>Math.min(n,x.least),high);
 if(often(xs,0)<=rare)return 0;
 for(let i=0,a=off(low),z=off(high);high-low>1e-9*high&&i<200;i++){
  const x=log(low),y=log(high),line=exp(x+(y-x)*a/(a-z)),mid=i%3===2||!(line>low&&line<high)?(low+high)/2:line,at=off(mid);
  if(at>0){low=mid;a=at;}else{high=mid;z=at;}
 }
 return high;
}
/** The storm of so many years as a share of property premium, where the premium lies as these weights do. */
export function worstShare(parts:Pick<EngineParts,'config'|'regional'|'markets'>,counties:readonly number[],weights:ArrayLike<number>){
 let all=0;
 for(let k=0;k<weights.length;k++)all+=Number(weights[k]);
 return all>0?worstOf(perilsFrom(parts.config,strikesFor(parts,counties),counties,Array.from(weights,w=>w/all)),parts.config.insurer.catastrophe.odds):0;
}
/** Mean one, by the lognormal: how far a storm's first estimate misses. */
export const missOf=(c:Config,z:number)=>{const {error}=c.insurer.catastrophe;return exp(error*z-error*error/2);};
