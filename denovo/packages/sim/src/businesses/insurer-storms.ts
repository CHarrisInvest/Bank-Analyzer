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
 * The nation's events are drawn once a month in this shape (`shocks/disasters.ts`) and passed to every
 * reader, an insurer's `lossOf` among them.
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
 const out:Strike[]=[];
 eachStrike(c,regional,counties,near,month,(hazard,rate,shape,hits,least,from,to)=>{
  const at:Strike['hits']=[];
  for(let i=from;i<to;i++)at.push({county:Number(hits[i]),least:Number(least[i])});
  out.push({hazard,rate,shape,hits:at});
 });
 return out;
}
/** By county an event centers on, whether or not it is one of these: whom it may reach, and where each center's own begin in one list. The map never changes, so a caller that asks month after month with the same lists has it once. */
interface Around {near:Near;centers:number[][];last:number;count:Int32Array}
const reached=new WeakMap<readonly number[],Around>();
function aroundOf(counties:readonly number[],near:Near):Around{
 const known=reached.get(counties);
 if(known?.near===near)return known;
 const centers=counties.map(county=>[county,...near(county)]),last=centers.reduce((n,xs)=>xs.reduce((m,x)=>Math.max(m,x),n),-1);
 const count=new Int32Array(last+2);
 for(const xs of centers)for(const o of xs)count[o+1]=Number(count[o+1])+1;
 for(let o=0;o<=last;o++)count[o+1]=Number(count[o+1])+Number(count[o]);
 const found={near,centers,last,count};
 reached.set(counties,found);
 return found;
}
/** The same, one at a time and in the same order: `hits` and `least` hold the counties struck from `from` up to `to`, until the next. The nation has too many ways to be struck to keep each as an object. */
export function eachStrike(c:Config,regional:RegionalModel|null,counties:readonly number[],near:Near,month:number|undefined,
 strike:(hazard:string,rate:number,shape:number,hits:ArrayLike<number>,least:ArrayLike<number>,from:number,to:number)=>void){
 if(!regional)return;
 const {reach}=c.insurer.catastrophe,{damagingLossShare,tailShape}=regional.config.hazards,size=counties.length;
 const rate=new Float64Array(size),alone=new Float64Array(size),least=new Float64Array(size),level=new Float64Array(size);
 const {centers,last,count}=aroundOf(counties,near);
 // Those an event centered on each county may reach, the most exposed first.
 const list=new Int32Array(Number(count[last+1])),filled=new Int32Array(last+1);
 for(const h of regional.hazards){
  const shape=Number(tailShape[h.id]),wide=reach[h.id]??0;
  let any=false;
  for(let k=0;k<size;k++){
   const county=Number(counties[k]),n=Number(h.damagingPerYear[county]??0)*(month===undefined?1:h.seasons[Number(h.season[county])]?.months[month-1]??0);
   rate[k]=alone[k]=n>0?n:0;
   if(!(n>0))continue;
   any=true;
   level[k]=n/Number(centers[k]?.length);
   least[k]=Math.min(1,Math.max(damagingLossShare,Number(h.lossRate[county])/Number(h.frequency[county])*(shape-1)/shape));
  }
  if(!any)continue;
  // The strikes that reach several counties, in turn: how often, and where each ends among those it hits.
  const rates:number[]=[],ends:number[]=[],hit:number[]=[],low:number[]=[];
  if(wide){
   filled.fill(0);
   for(let k=0;k<size;k++)if(Number(rate[k])>0)for(const o of centers[k] as number[]){
    // In order as it goes in: those of one level stay as `counties` has them.
    const from=Number(count[o]),x=Number(level[k]);
    let at=from+Number(filled[o]);
    filled[o]=Number(filled[o])+1;
    for(;at>from&&Number(level[Number(list[at-1])])<x;at--)list[at]=Number(list[at-1]);
    list[at]=k;
   }
   for(let o=0;o<=last;o++){
    const from=Number(count[o]),to=from+Number(filled[o]);
    for(let i=from+1;i<to;i++){
     const n=wide*(Number(level[Number(list[i])])-(i+1<to?Number(level[Number(list[i+1])]):0));
     if(!(n>0))continue;
     for(let j=from;j<=i;j++){const k=Number(list[j]);alone[k]=Number(alone[k])-n;hit.push(Number(counties[k]));low.push(Number(least[k]));}
     rates.push(n);ends.push(hit.length);
    }
   }
  }
  for(let k=0;k<size;k++)if(Number(rate[k])>0&&Number(alone[k])>0)strike(h.id,Number(alone[k]),shape,counties,least,k,k+1);
  for(let i=0;i<rates.length;i++)strike(h.id,Number(rates[i]),shape,hit,low,Number(ends[i-1]??0),Number(ends[i]));
 }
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
 return drawEvents(ends,draw,k=>strikes[k] as Strike);
}
/** The same from strikes kept in another form: `ends` holds the rates up to and with each, and `strike` reads one. */
export function drawEvents(ends:ArrayLike<number>,draw:Rng,strike:(k:number)=>Omit<Strike,'rate'>):Event[]{
 const all=ends.length?Number(ends[ends.length-1]):0,events:Event[]=[];
 for(let t=0;all>0;){
  t-=log(1-draw.uniform());
  if(t>=all)break;
  const which=draw.uniform()*all;
  let low=0,high=ends.length-1;
  while(low<high){const mid=(low+high)>>1;if(which<Number(ends[mid]))high=mid;else low=mid+1;}
  const x=strike(low),up=pow(1-draw.uniform(),-1/x.shape);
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
