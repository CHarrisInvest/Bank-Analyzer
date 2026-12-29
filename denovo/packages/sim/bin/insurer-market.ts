/**
 * Catalog 31 at work on invented markets (12 §4.5): an insurer of a financial holding company in a state
 * of two counties, with outside agents and an agency of its own group. No shipped data, and no real company.
 */
import {bankConfig,regionalModelConfig,servicePools,serviceConfig,type AgencyContract,type BusinessTerms,type InsurerAppointment,type InsurerPolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import {exposure} from '../src/businesses/powers';
import {claimsDue,claimsOf,payClaims,reservesOf,sum,type Accident,type Pair} from '../src/businesses/insurer-book';
import {ceded,type Cession} from '../src/businesses/insurer-cover';
import {grossAndNet,ratios} from '../src/businesses/insurer-policies';
import {need} from './capital-markets';
import {child,desk,house,insurerBench,last,route,terms} from './insurer';
import {fixtureAssets} from '../test/macro-fixture';
import {industryFixture} from '../test/industry-fixture';
import {marketsFixture} from '../test/markets-fixture';
import {regionalFixture} from '../test/regional-fixture';

/** A year's property and casualty premium of the three counties, dollars: two in the bank's state, one over the border. */
export const PREMIUM=[900e6,300e6,500e6];
/** The macro, industry and county fixtures, with a fee pool of each kind in every county. */
export function marketAssets(premium=PREMIUM){
 const markets=marketsFixture(),column=(id:keyof typeof serviceConfig.pools)=>id==='insurance'?premium:premium.map(()=>10000*serviceConfig.pools[id].unit);
 markets.loanTam.meta.fees=servicePools.map(id=>({id,label:id,unit:id==='treasury'?'count' as const:'dollars' as const,poolColumn:id,
  national:id==='insurance'?1040e9:30000*serviceConfig.pools[id].unit,nationalBanks:id==='wealth'?3000*250000:null,switchRate:id==='insurance'?.1:.12}));
 for(const id of servicePools)Object.assign(markets.loanTam.table.columns,{[id]:Float64Array.from(column(id))});
 return {...fixtureAssets(),industry:industryFixture(),markets};
}
/** The same three counties in a row along a shore: hurricanes so many times a year, each destroying at the least this share of buildings. A storm in one of the first two strikes the other nine times in ten. */
export function stormAssets(hurricanes=.5,least=.005,premium=PREMIUM){
 const assets=marketAssets(premium),each=(x:number)=>[x,x,x],shape=regionalModelConfig.hazards.tailShape['hurricane'] as number;
 assets.markets.geo.counties.forEach((county,k)=>{county.adjacent=[k-1,k+1].filter(n=>n>=0&&n<3);});
 return {...assets,regional:regionalFixture({counties:3,columns:{hurricaneFrequency:each(hurricanes),hurricaneLossRate:each(hurricanes*least*shape/(shape-1)),hurricaneSeason:each(0),
  hailFrequency:each(0),hailLossRate:each(0),earthquakeFrequency:each(0),earthquakeLossRate:each(0)}})};
}
export const agent:AgencyContract={state:'CA',licenses:['casualty','life'],expires:300,carrier:'First outside carrier',accepted:true,appointmentEnd:290,consent:true,disclosures:true,
 alternate:{carrier:'Second outside carrier',share:.25,end:280},mix:[{product:'personal',share:.6},{product:'commercial',share:.3},{product:'life',share:.1}]};
export const agency:BusinessTerms={line:'agency',agency:agent,route:{mode:'build',producers:2,rampMonths:3,platformCents:3000000}};
export const writing={price:'standard',premium:3000000000,utilization:1} as const;
export const work=(s:GameState,i=0)=>need(last(s,i).work);
export const agencyDesk=(s:GameState)=>need(s.entityBooks?.services?.desks.find(d=>d.pool==='insurance'));

export function marketBench(config=bankConfig,assets=marketAssets()){
 const b=insurerBench(config,assets),{play,sign}=b;
 const bounds=(s:GameState,w:Partial<NonNullable<InsurerPolicy['writing']>>={},p:Partial<InsurerPolicy>={})=>b.policy(s,{...p,writing:{...writing,...desk(s).policy.writing,...w}});
 const appoint=(s:GameState,share:number,id=agencyDesk(s).id)=>({insurer:{id:desk(s).id,month:s.meta.monthIndex,appointment:{agency:id,share} satisfies InsurerAppointment}});
 /** A set-up company told what it may write, before its team is hired, with this much added to its first capital. */
 function writer(t:BusinessTerms=terms,more=400000000,w:Partial<NonNullable<InsurerPolicy['writing']>>={},p:Partial<InsurerPolicy>={},seed?:string){
  const s=b.open(t,800000000,seed);
  sign(s,bounds(s,w,p));
  if(more)sign(s,b.fund(s,'capitalize',more));
  play(s);
  return s;
 }
 /** Opens the group's agency beside whatever there is. */
 function withAgency(s:GameState,t:BusinessTerms=agency,capital=60000000){
  const id=s.businesses.next;
  sign(s,b.launch(s,t));play(s);b.clear(s);
  sign(s,b.fund(s,'capitalize',capital,id));play(s);
  sign(s,b.fund(s,'commit',exposure(t.route),id));play(s);
  need(s.entityBooks?.services?.desks.find(d=>d.id===id));
  return s;
 }
 return {...b,bounds,appoint,writer,withAgency};
}
/** A year of the company's policies and claims, in cents. */
function year(rows:ReturnType<typeof last>[]){
 const all=rows.flatMap(h=>h.work?[h.work]:[]),total=(f:(w:(typeof all)[number])=>number)=>all.reduce((n,w)=>n+f(w),0),end=need(all.at(-1));
 return {from:need(rows[0]).month,prices:[...new Set(all.map(w=>w.price))],heldBy:[...new Set(all.map(w=>w.cause))],offered:total(w=>w.offered),won:total(w=>w.won),renewed:total(w=>w.renewed),fromTheGroupsAgency:total(w=>w.placed),
  refused:total(w=>w.refused),cancelled:total(w=>w.cancelled),written:total(w=>w.written),claims:total(w=>w.incurred[0]+w.incurred[1]),corrected:total(w=>w.developed[0]+w.developed[1]),paid:total(w=>w.paid[0]+w.paid[1]),
  commissionInsideTheGroup:total(w=>w.group.commission),inForce:end.force,unearned:end.unearned,reserves:end.reserves,...ratios(rows)};
}
/** Three years of policies through outside agents and the group's own agency, the state's formula with them, what changed and why, and the way out to the last claim. */
export function written(){
 const b=marketBench(),s=b.withAgency(b.writer()),from=()=>desk(s).history.length;
 b.sign(s,b.appoint(s,.5));
 const start=from();
 b.play(s,36);
 const rows=desk(s).history.slice(start),x=b.standing(s),view=need(b.engine.businesses(s).cases[0]?.insurer?.book),at=s.meta.monthIndex;
 const {surplus,parts,authorized,required,level}=x,changes=s.changes.filter(c=>c.control==='business.insurer.1').map(c=>c.month+': '+c.to);
 b.sign(s,b.act(s,'runoff',1));
 while(desk(s).completed===undefined)b.play(s);
 const last=desk(s).history.slice(-1);
 return {years:[0,1,2].map(i=>year(rows.slice(12*i,12*i+12))),share:view.share,standing:{surplus,parts,authorized,required,level},claimsByMonth:view.claims.filter(a=>a.line==='casualty').slice(0,6),changes,
  exit:{from:at,completed:desk(s).completed,claimsAfter:desk(s).history.filter(h=>h.month>=at).reduce((n,h)=>n+(h.work?h.work.paid[0]+h.work.paid[1]:0),0),open:last.map(h=>[h.work?.force,h.work?.reserves])}};
}
/** One storm of $3,000,000, first put at $3,300,000, over a retention of $2,000,000: the claim whole, and beside it what the reinsurer bears, owes and pays. */
function oneStorm(){
 const cover={reinsurer:2,retention:200000000,limit:500000000,premium:10000000,basis:100000000,from:0},months:object[]=[];
 let xs:Accident[]=claimsOf(bankConfig,{outside:[],agency:[],accidents:[]},0,0,[1,1],[1,1],[[300000000,330000000]],cover).accidents,prior:Cession|undefined;
 for(let month=0;month<14&&xs.length;month++){
  const x=ceded(bankConfig,xs,{month,prior,cover:month<12?cover:undefined,property:0,lost:0,failed:[]}),due=claimsDue(bankConfig,x.accidents,month),{accidents}=payClaims(bankConfig,x.accidents,month,due);
  prior=x.cession;xs=accidents;
  months.push({month,paid:due,reserved:reservesOf(bankConfig,xs,month)[0],borne:prior?.borne,collected:prior?.collected,owed:prior?.recoverable});
 }
 return {cover,months};
}
/** Two years of a company that buys cover and puts its float in bonds: what reinsurers ask, what cover costs, and what the bonds pay and are worth. No storm is drawn in them; one is followed by itself. */
export function reinsured(){
 const b=marketBench(),s=b.writer(),layer={retention:50000000,limit:500000000};
 b.play(s,2);
 b.sign(s,b.policy(s,{invest:{share:.8,other:.4,months:24}}));b.play(s);
 const asked=b.engine.insurerCover(s,desk(s).id,layer);
 const start=desk(s).history.length;
 for(let year=0;year<2;year++){
  b.sign(s,{insurer:{id:desk(s).id,month:s.meta.monthIndex,cover:need(b.engine.insurerCover(s,desk(s).id,layer)[1])}});
  b.play(s,12);
 }
 const rows=desk(s).history.slice(start),two=(x:Pair)=>x[0]+x[1],year=(from:number)=>{
  const part=rows.slice(from,from+12),floats=part.flatMap(h=>h.work?.float?[h.work.float]:[]),end=need(floats.at(-1));
  return {...grossAndNet(part),interest:sum(floats,f=>two(f.coupons)),matured:sum(floats,f=>f.matured),realized:sum(floats,f=>f.sold[1]-f.sold[0]),bought:sum(floats,f=>two(f.bought)),held:end.held,worth:end.value};
 };
 const capital=need(s.organization.parent?.review).capital;
 return {asked,years:[year(0),year(12)],group:{bonds:capital.items.filter(i=>i.id.startsWith('insurer:')),marks:capital.subsidiaryOci??0},storm:oneStorm()};
}
export {child,desk,house,last,need,route,terms};
