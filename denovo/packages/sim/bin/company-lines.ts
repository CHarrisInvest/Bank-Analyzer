/**
 * Every company the player's group may own, on one invented bank: launched, funded, set up and wound down through the
 * month runner. For what holds of all of them alike (Stage 34: orders, tax, restarts and exits). No shipped data.
 */
import {bankConfig,PLATFORMS,PLATFORM_TIERS,type BankConfig,type BusinessTerms,type EntityOrder} from '@denovo/config';
import type {DecisionPatch,EngineAssets,GameState} from '../src/index';
import {creditFiles} from '../src/businesses/agency';
import {deskAt,discharged} from '../src/businesses/companies';
import {exposure,profile} from '../src/businesses/powers';
import {sub as bankCorporation,company as corporation} from './community';
import {company as municipal} from './capital-markets';
import {swap,route as swapRoute} from './customer-derivatives';
import {terms as processor,today} from './data-services';
import {owned} from './dealer';
import {lease,route as leaseRoute} from './equipment';
import {terms as insurer} from './insurer';
import {terms as banker} from './investment-bank';
import {quote as merchant} from './merchant';
import {mandate as agency} from './agency';
import {arranger,route as trustRoute} from './securitization';
import {closes,need,sells,titleBench} from './title-company';
import {advice,team} from './wealth';

export {need};
export interface Line {id:string;terms:BusinessTerms;/** What it is formed on, cents: enough for its setup and some months' costs. */capital:number}
/** Credit insurance alone, tied to loans: all a bank holding company's agency may sell. */
const credit=Object.fromEntries(Object.entries({...agency,licenses:['credit'],mix:[{product:'credit',share:1}]}).filter(([k])=>k!=='alternate'&&k!=='annuities')) as unknown as BusinessTerms['agency'];
const small={mode:'build',producers:1,rampMonths:1,platformCents:1000000} as const;
export const LINES:readonly Line[]=[
 {id:'merchantSub',terms:merchant('iso','merchantSub'),capital:200000000},{id:'merchantCompany',terms:merchant('iso','merchantCompany'),capital:200000000},
 {id:'mortgageOffice',terms:{line:'mortgageOffice',mortgage:{product:'res_1st_fixed30',agency:'aggregator',rural:false},route:small},capital:20000000},
 {id:'servicingOffice',terms:{line:'servicingOffice',servicing:{fairValue:false,government:false},route:small},capital:60000000},
 {id:'leasingCompany',terms:{line:'leasingCompany',lease,route:leaseRoute},capital:200000000},{id:'leasing',terms:{line:'leasing',lease,route:leaseRoute},capital:200000000},
 {id:'brokerDealer',terms:{line:'brokerDealer',wealth:owned,route:team},capital:400000000},
 {id:'ria',terms:{line:'ria',wealth:advice,route:team},capital:200000000},{id:'advisory',terms:{line:'advisory',wealth:advice,route:team},capital:200000000},
 {id:'limitedAgency',terms:{line:'limitedAgency',agency:credit,route:team},capital:100000000},{id:'agency',terms:{line:'agency',agency,route:team},capital:100000000},
 {id:'securitizationOffice',terms:{line:'securitizationOffice',arranger,route:trustRoute},capital:100000000},{id:'swapOffice',terms:{line:'swapOffice',swap,route:swapRoute},capital:100000000},
 {id:'muniDealerCompany',terms:municipal,capital:200000000},{id:'investmentBank',terms:banker,capital:800000000},{id:'insurer',terms:insurer,capital:800000000},
 {id:'cdc',terms:bankCorporation,capital:150000000},{id:'cdcCompany',terms:corporation,capital:150000000},
 {id:'settlement',terms:closes,capital:60000000},{id:'title',terms:sells,capital:60000000},{id:'processing',terms:processor,capital:900000000},
];
export const lineOf=(id:string)=>need(LINES.find(x=>x.id===id));

/** An agency for credit insurance names the bank's loans it is tied to. */
export function tied(s:GameState,t:BusinessTerms):BusinessTerms{
 if(t.line!=='limitedAgency'||!t.agency)return t;
 const loans=s.bank.loans.material.loans.map(l=>l.id),mine=creditFiles(s,{...t.agency,loans}).filter(l=>l.eligible&&loans.includes(l.id)).map(l=>l.id);
 return {...t,agency:{...t.agency,...(mine.length?{loans:mine}:{})}};
}

export function companyBench(config:BankConfig=bankConfig,moving=false,assets?:EngineAssets){
 const b=titleBench(config,moving,assets),{engine,sign}=b,c=engine.catalog;
 const caseOf=(s:GameState,id:number)=>need(s.businesses.cases.find(x=>x.id===id)),child=(s:GameState,id:number)=>need(s.entityBooks?.children.find(x=>x.scope===id));
 const batch=(s:GameState,...xs:[number,EntityOrder['action'],number][]):DecisionPatch=>({entityOrders:xs.map(([id,action,amount])=>({id,month:s.meta.monthIndex,action,amount}))});
 const view=(s:GameState,id:number)=>need(engine.businesses(s).cases.find(x=>x.id===id)),entity=(s:GameState,id:number)=>need(view(s,id).entity);
 const cash=(s:GameState,id:number)=>b.balance(child(s,id).ledger,c.roles.cash);
 /** A financial holding company with money of its own, and a digital platform a dealer or an agency may run on. */
 function opening(seed?:string){const s=b.opening(true,seed);s.technology.tiers[PLATFORMS.indexOf('digital')]=PLATFORM_TIERS.indexOf('standard');return s;}
 /** Launches these lines and plays until each is in force. */
 function authorize(s:GameState,...lines:Line[]){
  const from=s.businesses.next;
  for(const x of lines)sign(s,b.launch(s,tied(s,today(s,x.terms))));
  const mine=()=>s.businesses.cases.filter(x=>x.id>=from);
  for(let k=0;mine().some(x=>x.status!=='effective');k++){
   const lost=mine().find(x=>['refused','cancelled'].includes(x.status));
   if(k>30||lost)throw Error('Never effective '+JSON.stringify(mine().map(x=>[x.terms.line,x.status]))+JSON.stringify(s.businesses.events.at(-1)));
   b.play(s);
   for(const x of mine())if(x.status==='expired')sign(s,b.act(s,'renew',x.id));
  }
  return mine().map(x=>x.id);
 }
 /** Formed on its capital: over several months where the board asks for that. */
 function form(s:GameState,id:number,capital=lineOf(caseOf(s,id).terms.line).capital){
  const least=caseOf(s,id).terms.insurer||caseOf(s,id).terms.wealth?.dealer||caseOf(s,id).terms.line==='investmentBank'?capital:Math.min(capital,300000000);
  for(let left=capital;left>0;){const n=Math.min(left,least);sign(s,batch(s,[id,'capitalize',n]));b.play(s);if(child(s,id).history.at(-1)?.order?.amount!==n)throw Error(JSON.stringify(s.businesses.events.at(-1)));left-=n;}
 }
 function open(s:GameState,id:number){
  sign(s,batch(s,[id,'commit',exposure(caseOf(s,id).terms.route)]));b.play(s);
  if(child(s,id).committed===null)throw Error(JSON.stringify(s.businesses.events.at(-1)));
 }
 /** Winds it down and plays until nothing is left to do. */
 function wind(s:GameState,id:number,most=60){
  if(caseOf(s,id).status!=='runoff'){sign(s,b.act(s,'runoff',id));b.play(s);}
  for(let k=0;!discharged(s,caseOf(s,id),s.meta.monthIndex);k++){if(k>most)throw Error('Never wound down '+caseOf(s,id).terms.line);b.play(s);}
  return s;
 }
 const settled=(s:GameState,id:number)=>child(s,id).history.at(-1)?.order??null;
 const owner=(line:string)=>profile(c,line).entity;
 return {...b,c,caseOf,child,batch,view,entity,cash,opening,authorize,form,open,wind,settled,owner,deskAt:(s:GameState,id:number)=>deskAt(s.entityBooks,id)};
}
