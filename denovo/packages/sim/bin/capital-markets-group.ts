/**
 * Every line that deals, places or leads in one group on an invented bank with other banks and
 * counties around it: a municipal department and a syndications desk at the bank; a municipal
 * company, an investment bank and a retail broker-dealer (catalog 27) under one financial holding
 * company. No shipped data and no real company.
 */
import {bankConfig,CRA_RATINGS,PLATFORMS,PLATFORM_TIERS,type BusinessTerms} from '@denovo/config';
import {createEngine,type DecisionPatch,type GameState} from '../src/index';
import {exposure} from '../src/businesses/powers';
import {company,need,terms as department} from './capital-markets';
import {owned} from './dealer';
import {terms as banker} from './investment-bank';
import {legalOf,terms as syndications} from './syndications';
import {markets,setup} from './treasury';
import {team} from './wealth';
import {fixtureAssets} from '../test/macro-fixture';
import {lockTermPipeline,participantIndustry} from '../test/syndication-funding';

/** Among the other banks are three with money for a part of a credit the desk leads. */
export const engine=createEngine(bankConfig,{assets:{...fixtureAssets(),industry:participantIndustry(),markets},checkInvariants:true});
export const play=(s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
export function sign(s:GameState,o:DecisionPatch){
 const r=engine.submitDecisions(s,o);
 if(!r.ok)throw Error(JSON.stringify([s.meta.monthIndex,o,r,s.businesses.cases.map(b=>[b.terms.line,b.status]),s.businesses.events.at(-1)]));
}
/** Case numbers, in the order the lines are filed. */
export const IDS={department:1,company:2,banker:3,dealer:4,syndications:5} as const;
const LINES:BusinessTerms[]=[department,company,banker,{line:'brokerDealer',wealth:owned,route:team},syndications];
/** What each subsidiary is given in its months of funding, cents. */
const FUNDS=[[IDS.company,300000000,3],[IDS.banker,800000000,4],[IDS.dealer,150000000,1]] as const;

export function openGroup(seed=setup.seed){
 const s=engine.newGame({...setup,seed,charter:'national'});
 sign(s,{modes:{securities:'manual',funding:'manual'},spareCash:'reserves',securitiesPolicy:{targetCashShareOfAssets:.25},filings:{bhc:true}});
 play(s,4);
 // Two offerings: investors take only so much of a new holding company at once, and it has three subsidiaries to fund.
 for(let i=0;i<2;i++){
  const price=need(engine.common(s).prices.find(p=>p.action==='placement')?.quote).price;
  sign(s,{common:{action:'placement',authorized:true,issuer:2,shares:45000000,price,minimum:1,settle:s.meta.monthIndex+2}});
  play(s,4);
 }
 // Examiners find nothing wrong for as long as a test does not say otherwise.
 s.supervision.ratings.fill(1);s.cra.ratings[0]=CRA_RATINGS.indexOf('outstanding')+1;
 s.supervision.nextExam=400;s.supervision.reportDue=-1;
 s.technology.tiers[PLATFORMS.indexOf('digital')]=PLATFORM_TIERS.indexOf('standard');
 sign(s,{filings:{fhc:true}});play(s,2);
 for(const t of LINES){sign(s,{business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch',terms:t}});play(s);}
 const given=new Map<number,number>(),done=new Set<number>(),from=s.meta.monthIndex;
 while(done.size<LINES.length){
  const month=s.meta.monthIndex,spent=s.businesses.cases.find(b=>b.status==='expired');
  if(month>from+40)throw Error(JSON.stringify([s.businesses.cases.map(b=>[b.terms.line,b.status]),s.businesses.events.slice(-4)]));
  if(spent)sign(s,{business:{id:spent.id,month,action:'renew'}});
  else for(const b of s.businesses.cases)if(b.status==='effective'&&!done.has(b.id)){
   const fund=FUNDS.find(([id])=>id===b.id),n=given.get(b.id)??0;
   if(fund&&n<fund[2]){sign(s,{entityOrders:[{id:b.id,month,action:'capitalize',amount:fund[1]}]});given.set(b.id,n+1);}
   else{sign(s,{entityOrders:[{id:b.id,month,action:'commit',amount:exposure(b.terms.route)}]});done.add(b.id);}
   break;
  }
  play(s);
 }
 play(s,5);
 return s;
}
/** A borrower who asks the bank's lenders for so many legal limits in the coming month, at a rate the other banks will take a part at. */
export function credit(s:GameState,limits:number){
 const p=engine.catalog.loans.findIndex(l=>l.id==='ci_term'),{material}=s.bank.loans;
 lockTermPipeline(engine.catalog,s,p);
 material.forming[p]=material.pending[p]=Math.floor(legalOf(s)*limits);
}
