import { pathToFileURL } from 'node:url';
const S=(p:string)=>import(pathToFileURL(process.argv[2]+'/'+p).href);
const {bankConfig}=await S('packages/config/src/index.ts');
const {createEngine,money}=await S('packages/sim/src/index.ts');
const {fixtureAssets}=await S('packages/sim/test/macro-fixture.ts');const $=money.fromDollars;
const e=createEngine(bankConfig,{checkInvariants:true,assets:fixtureAssets()});
const L=(g:any)=>{let h=0;for(const x of g.bank.ledger.balances)h=(h*31+x)%9007199254740881;return h;};
for(const [k,style] of ['balanced','handsOn','delegated','handsOn','balanced'].entries()){
 let g:any;try{g=e.newGame({seed:'S'+k,bankName:'P',homeState:'CA',countyDeposits:2e9,commonStock:$(3e6),surplus:$(27e6+k*1e7),preOpeningCosts:$(1.5e6),style:style as any});}catch(err){console.log(style,(err as Error).message);continue;}
 if(k===3)e.submitDecisions(g,{modes:{funding:'manual',securities:'policy'},spareCash:'fedFundsSold',homeLoanBank:true,securitiesPolicy:{method:'ladder',heldToMaturityShare:.4,targetShareOfAssets:.2}} as any);
 if(k===4)e.submitDecisions(g,{modes:{securities:'policy'},securitiesPolicy:{mix:{agency_mbs_30:.5,ust_note:.5},heldToMaturityShare:.5}} as any);
 for(let m=0;m<30&&g.status==='active';m++){e.advanceMonth(g);if(m%3===2)console.log(k,style,m,e.hash(g),L(g));}
}
process.exit(0);
