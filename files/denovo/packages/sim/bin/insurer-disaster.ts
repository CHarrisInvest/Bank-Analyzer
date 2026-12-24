/**
 * Catalog 31 through storms, a takeover and its ways out (12 §4.5, §5), and its break-even study with every cost
 * the management accounts charge it and could charge it. Invented markets and groups; no shipped data.
 */
import {bankConfig,INSURANCE_PRICES} from '@denovo/config';
import {exposure} from '../src/businesses/powers';
import {studyYield} from '../src/businesses/insurer-economics';
import type {Work} from '../src/businesses/insurer-policies';
import {consensusPath} from '../src/macro/outlook';
import {need,wouldShare} from './capital-markets';
import {child,desk,last,line,route,terms} from './insurer';
import {marketAssets,marketBench,stormAssets} from './insurer-market';
import {agree,base,CASES,groupOf,inShort,policy,sweep,tally} from './insurer-study';
import {setup} from './servicing';

const M=100_000_000,LAYER={retention:M,limit:8*M};
/** One group on one shore: three years with a cover bought each year, or with none. Hurricanes come once in five years in each county and take at least a twentieth of its buildings. */
function throughStorms(covered:boolean){
 const b=marketBench(bankConfig,stormAssets(.2,.05)),s=b.writer(undefined,700_000_000),bank=()=>need(s.bank.capital),months=[];
 for(let m=0;m<36&&desk(s).completed===undefined;m++){
  // The bank's compliance is not what is shown here.
  s.compliance.strength.fill(.95);
  if(covered&&desk(s).book&&!desk(s).cover&&desk(s).seized===undefined&&last(s).seats){const offer=b.engine.insurerCover(s,1,LAYER)[1];if(offer)b.sign(s,{insurer:{id:1,month:s.meta.monthIndex,cover:offer}});}
  b.play(s);
  const h=last(s),w=h.work,x=b.standing(s);
  if(w?.storms||desk(s).seized===h.month||h.estate!==undefined)months.push({month:h.month,storms:w?.storms?.map(([cost,first])=>({cost,first})),inForce:w?.force,borne:w?.cession?.borne,surplus:x.surplus,authorized:x.authorized,required:x.required,floor:x.floor,level:x.level,...(desk(s).seized===h.month?{takenOver:true}:{}),...(h.estate===undefined?{}:{handedOver:h.estate})});
 }
 const {cet1,riskWeightedAssets,category}=bank(),rows=desk(s).history,sum=(f:(h:(typeof rows)[number])=>number)=>rows.reduce((n,h)=>n+f(h),0);
 return {s,b,months,covers:sum(h=>h.work?.cession?.cost??0),collected:sum(h=>h.work?.cession?.collected??0),surplus:b.standing(s).surplus,bank:{cet1,riskWeightedAssets,category}};
}
/** The way out of a company at work: what it might fetch, a sale nobody makes, an end to the last claim, and what goes home. */
function wayOut(){
 const b=marketBench(),s=b.writer();
 for(let i=0;i<20;i++){s.compliance.strength.fill(.95);b.play(s);}
 const view=()=>need(b.engine.businesses(s).cases[0]?.insurer).valuation,worth=view(),cash=b.balance(child(s).ledger,'1120');
 b.sign(s,{business:{id:1,month:s.meta.monthIndex,action:'offer',share:1,askingCents:Math.max(1,worth.sale.indication)}});b.play(s);
 const asked=view(),from=s.meta.monthIndex;
 b.sign(s,b.act(s,'runoff'));
 while(desk(s).completed===undefined)b.play(s);
 const home=need(b.engine.businesses(s).cases[0]?.entity).distributionCeiling,severance=desk(s).history.at(-2);
 b.sign(s,b.fund(s,'distribute',home));b.play(s);
 return {valuation:worth,offered:{offer:asked.sale.offer,buyer:asked.sale.buyer,proceeds:asked.sale.proceeds},cash,runoff:{from,completed:desk(s).completed,lastCost:severance?.cost,home,left:b.balance(child(s).ledger,'1120')}};
}
/**
 * The month runner's own company beside the study's policy, where no luck and no storm comes: what it earned each
 * month of a given economy before its people and systems, and what its own sales come to through the policy the study follows.
 */
export function followedPolicies(){
 const b=marketBench(),s=b.writer(undefined,undefined,{},{mode:'manual'}),from=s.meta.monthIndex;
 b.engine.playAlong(s,consensusPath(need(s.macro).outlook),30);
 const rows=desk(s).history.filter(h=>h.month>=from),u=policy({...base,storms:[1e-9,.022]},0);
 // The cover, the storms and the interest are left out on both sides.
 const earned=(w:Work)=>w.earned-w.incurred[0]-w.incurred[1]-w.developed[0]-w.developed[1]-w.commission-w.tax;
 return {rows:rows.map(h=>h.work?earned(h.work):0),study:rows.map((_,m)=>rows.slice(0,m+1).reduce((n,h,i)=>n+(h.work?(h.work.renewed+h.work.won)/200_000*(u.flow[m-i]??0):0),0))};
}
/**
 * What a month's shared costs of the bank would be to an insurer at work: the accounts charge it nothing (`allocate`,
 * 9.28.39), and by the drivers of the bank's own lines it would carry this. The company is of the base case's size, run by
 * hand at standard rates beside the example's bank, in a market with agencies enough for its two teams and no storm. The
 * months are the first twelve closes in a row with nine tenths of what its teams can look after in force, and it is open in all of them.
 */
export function carried(){
 const b=marketBench(bankConfig,marketAssets([9e9,3e9,5e9])),{policies,study:{teams}}=bankConfig.insurer,producers=need(teams[1]),full=.9*producers*policies.team;
 const s=b.writer({...terms,route:{...route,producers}},700_000_000,{premium:producers*policies.team*200_000},{mode:'manual'}),from=()=>desk(s).history.findIndex(h=>h.stock>=full);
 for(let i=0;i<120&&(from()<0||desk(s).history.length<from()+12);i++){
  s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);s.supervision.nextExam=400;s.supervision.reportDue=-1;
  // Its owner sees that it never wants for capital.
  if(b.standing(s).surplus<1_000_000_000)b.engine.submitDecisions(s,b.fund(s,'capitalize',500_000_000));
  b.play(s);
 }
 const months=desk(s).history.slice(-12);
 if(months.length<12||months.some(h=>h.reason||h.stock<full))throw Error('Not a company at work');
 return {...wouldShare(b as never,s,'insurer'),from:need(months[0]).month,premium:months.map(h=>h.work?.force??0)};
}
/** The study on its own costs and with the bank's shared costs as either method would divide them. */
export function study(shared:ReturnType<typeof carried>){
 const c=marketBench().engine.catalog,rates=need(setup.rates),yearly=studyYield(c,rates),rest=(more:number)=>({shared:more,setup:exposure(route)+bankConfig.insurer.license.filing,changing:.1,rates}),middle=Number(CASES.assets[1]);
 const on=(more:number)=>{
  const at=(x:Partial<typeof base>)=>inShort(agree(c,groupOf(c,middle,rest(more)),yearly,{...base,...x}));
  return {sharedAMonth:more,sweep:tally(sweep(c,assets=>groupOf(c,assets,rest(more)),yearly)),base:at({}),corners:Object.fromEntries([...CASES.teams.map(teams=>['teams '+teams,at({teams})] as const),...INSURANCE_PRICES.map(price=>['price '+price,at({price})] as const),
   ...CASES.volumes.map(volume=>['customers × '+volume,at({volume})] as const),...CASES.storms.map(storms=>['storms '+storms.join(' a year over '),at({storms})] as const),['adverse',at({stress:true})] as const,['no cover',at({bare:true})] as const,
   ['worst of all',at({price:'discount',volume:.5,storms:CASES.storms[2] as [number,number],teams:1,stress:true})] as const,['best of all',at({price:'premium',volume:2,storms:CASES.storms[0] as [number,number],teams:3})] as const])};
 };
 // The smallest group: the board pays no more at once than a tenth of its equity, and the first payment is the minimum surplus and the setup.
 const first=bankConfig.insurer.license.surplus+exposure(route),equity=first/bankConfig.governance.costLimit;
 let small=1e9*100/4;
 while(agree(c,groupOf(c,small,rest(0)),yearly,base).z.funded===null&&small<1e13)small+=1e9;
 return {yield:yearly,basis:'The management accounts charge an insurer none of the bank’s common costs. The other two bases are what it would carry if its own people and work weighed them, as those of the broker-dealer of catalog 27 do: the average of twelve months of a company with both teams nine tenths full or more.',measured:{from:shared.from,premium:shared.premium},
  ownCosts:on(0),wouldCarryByRevenue:on(shared.revenue),wouldCarryByRiskWeight:on(shared.rwa),smallest:{firstPayment:first,equityToForm:equity,assetsThatFundTheBaseCase:small}};
}
export function example(){
 const bare=throughStorms(false),covered=throughStorms(true),out=({s:_s,b:_b,...x}:typeof bare)=>x;
 return {bare:out(bare),covered:out(covered),status:[line(bare.s).status,line(covered.s).status],exit:wayOut(),study:study(carried())};
}
