/** Each repair apart. `steps.mts TREE [game]` plays the same invented games on a tree and prints their money as JSON, one line a game:
 *  the two pinned games (24 and 120 months), a bank in three counties, one that lends for home construction (checks off, so that the base plays on), and one that owns a company.
 *  `steps.mts TREE compare FILE...` sets such outputs side by side, the first the base. */
import {readFileSync} from 'node:fs';
const [,,tree,mode,...rest]=process.argv,R=tree+'/packages/sim/';
if(mode==='compare'){
 const all=rest.map(f=>new Map(readFileSync(f,'utf8').trim().split('\n').filter(l=>l.startsWith('{')).map(l=>{const x=JSON.parse(l);return [x.game,x];})));
 for(const [game,base] of all[0]!){
  console.log('\n## '+game);console.log('hash | '+all.map(a=>a.get(game)?.hash).join(' | '));
  for(const k of Object.keys(base.money)){
   const v=all.map(a=>a.get(game)?.money[k]);if(v.every(x=>x===v[0]))continue;
   console.log(k+' | '+v.map((x,i)=>i?((x-v[i-1])/100).toFixed(2):(x/100).toFixed(2)).join(' | '));
  }
  // To the cent, account by account and month by month.
  console.log('ledger closes that differ from the step before | '+all.map((a,i)=>i?String(a.get(game)?.closes.reduce((n:number,h:string,m:number)=>n+Number(h!==all[i-1]!.get(game)?.closes[m]),0)):base.closes.length).join(' | '));
 }
 process.exit(0);
}
const {createEngine,ledgerBalance}=await import(R+'src/index.ts'),{bankConfig}=await import(R+'../config/src/index.ts').catch(()=>import(tree+'/packages/config/src/index.ts')),{setup}=await import(R+'bin/servicing.ts');
const $=(n:number)=>Math.round(n*100);
function report(game:string,engine:any,s:any,seen:any){
 const c=engine.catalog,b=(code:string)=>ledgerBalance(c,s.bank.ledger,code),sum=(x:ArrayLike<number>)=>Array.from(x).reduce((a,v)=>a+v,0),last=s.summaries.at(-1),cap=s.bank.capital;
 const closes=s.bank.ledger.periods.filter(Boolean).map((p:any)=>{let h=0;for(const x of p.closing)h=(Math.imul(h,31)+(x%2147483647|0))|0;return String(h);});
 console.log(JSON.stringify({game,hash:engine.hash(s),closes,money:{loans:sum(s.bank.loans.grid.balance),deposits:last.deposits,equity:last.equity,allowance:sum(s.bank.loans.allowance),
  'net income, all months':seen.net,'quarter to month 36':seen.q36,'interest paid on catching up':seen.cured,'charge-offs':seen.off,provision:seen.provision,'late loans':sum(s.bank.loans.grid.late),
  'interest missed and still owed':sum(s.bank.loans.grid.arrears??[]),'risk-weighted assets':Math.round(cap?.riskWeightedAssets??0),'total capital':cap?.totalCapital??0,'leverage assets':Math.round(cap?.leverageAssets??0),cash:b('1120')}}));
}
function run(game:string,engine:any,s:any,months:number,at:readonly number[]=[months],each=(_:any)=>{}){
 const seen={net:0,q36:0,cured:0,off:0,provision:0},sum=(x:ArrayLike<number>)=>Array.from(x).reduce((a,v)=>a+v,0);
 while(s.meta.monthIndex<months&&s.status==='active'){
  each(s);engine.advanceMonth(s);const x=s.summaries.at(-1),m=s.meta.monthIndex;
  seen.net+=x.netIncome;if(m>33&&m<=36)seen.q36+=x.netIncome;seen.cured+=sum(s.bank.loans.curedInterest);seen.off+=sum(s.bank.loans.chargedOff);seen.provision+=sum(s.bank.loans.provision);
  if(at.includes(m))report(game+' '+m+' months',engine,s,seen);
 }
}
const games:Record<string,()=>Promise<void>>={
 // The very games `save.test.ts` and `economy-game.test.ts` pin: on the base their hashes are the pinned ones.
 async golden(){
  const {marketRatesFromMacro}=await import(R+'src/index.ts'),rates=marketRatesFromMacro({fedFundsEffective:.0363,interestOnReserves:.0365,sofr:.0363,primeRate:.0675,mortgage30y:.0649,treasury3m:.0381,treasury6m:.0387,treasury1y:.0391,treasury2y:.0411,treasury5y:.0421,treasury10y:.0447,treasury30y:.0495});
  const e=createEngine(bankConfig,{checkInvariants:true}),s=e.newGame({seed:'GOLDEN-1',bankName:'Golden State Bank',homeState:'CA',countyDeposits:2_000_000_000,commonStock:$(3e6),surplus:$(27e6),preOpeningCosts:$(1.5e6),rates});
  e.submitDecisions(s,{modes:{depositPricing:'manual'},depositRates:{mmda:.03,cd_12m:.041},loanPricingLevel:{ci_term:2},loanStandardsLevel:{auto_direct:4},cblrElected:true});
  run('save.test, fixed economy',e,s,120,[24,120],g=>{if(g.meta.monthIndex===24)e.submitDecisions(g,{orders:[{kind:'sell',classIndex:1,share:.25}],securitiesPolicy:{maturityMonths:60}});});
 },
 async economy(){
  const {fixtureAssets}=await import(R+'test/macro-fixture.ts'),e=createEngine(bankConfig,{checkInvariants:true,assets:fixtureAssets()});
  const s=e.newGame({seed:'GOLDEN-2',bankName:'Tidewater Bank',homeState:'CA',countyDeposits:2_000_000_000,commonStock:$(3e6),surplus:$(27e6),preOpeningCosts:$(1.5e6)});
  e.submitDecisions(s,{loanPricingLevel:{ci_term:2},cblrElected:true});
  run('economy-game.test, moving economy',e,s,120,[24,120]);
 },
 async counties(){
  const {shockBench}=await import(R+'bin/shocks.ts'),b=shockBench();run('three counties',b.engine,b.open(),60,[36,60]);
 },
 async homes(){
  const {standin}=bankConfig,p='construction_1to4',e=createEngine({...bankConfig,standin:{...standin,loans:{...standin.loans,annualDemandShareOfDeposits:{...standin.loans.annualDemandShareOfDeposits,[p]:.2}}}},{checkInvariants:false});
  const s=e.newGame({...setup,seed:'HOMES-1'});e.submitDecisions(s,{modes:{loanPricing:'manual'},loanOffered:{[p]:true}});
  run('home construction',e,s,36,[12,36]);
 },
 async company(){
  const {bench,sub}=await import(R+'bin/community.ts'),b=bench(),s=b.working(sub,200000000);run('owns a company',b.engine,s,40,[24,40]);
 },
};
for(const [name,play] of Object.entries(games))if(!mode||mode===name)await play();
process.exit(0);
