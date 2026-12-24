/**
 * Catalog 31 at work on invented markets (12 §4.5): an insurer of a financial holding company in a state
 * of two counties, with outside agents and an agency of its own group. No shipped data, and no real company.
 */
import {bankConfig,servicePools,serviceConfig,type AgencyContract,type BusinessTerms,type InsurerAppointment,type InsurerPolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import {exposure} from '../src/businesses/powers';
import {ratios} from '../src/businesses/insurer-policies';
import {need} from './capital-markets';
import {child,desk,house,insurerBench,last,route,terms} from './insurer';
import {fixtureAssets} from '../test/macro-fixture';
import {industryFixture} from '../test/industry-fixture';
import {marketsFixture} from '../test/markets-fixture';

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
  refused:total(w=>w.refused),cancelled:total(w=>w.cancelled),written:total(w=>w.written),earned:total(w=>w.earned),claims:total(w=>w.incurred[0]+w.incurred[1]),corrected:total(w=>w.developed[0]+w.developed[1]),paid:total(w=>w.paid[0]+w.paid[1]),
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
export {child,desk,house,last,need,route,terms};
