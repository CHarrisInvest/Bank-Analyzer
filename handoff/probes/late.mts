/** `late.mts TREE seed`: random play, by an even seed of a bank in three counties under a stormy coast, by an odd one of a bank that lends for home construction too: each month up to three random orders on its loans (restructure by each program, sell, share, secure, let go, sales of pools and
 *  of loans in default), then a save, a load and an identical continuation. Beside it, by hand from the books: half a month's interest at each end on what is behind, against what was paid on catching up, what is still owed and
 *  what was given up; and every home construction loan at a whole number of twelfths of its commitment. Checks on. */
import {random} from './probe.mts';
const [,,tree,seed='1']=process.argv,R=tree+'/packages/sim/';
const {shockBench,PREMIUM}=await import(R+'bin/shocks.ts'),{stormAssets}=await import(R+'bin/insurer-market.ts'),{bankConfig}=await import(tree+'/packages/config/src/index.ts');
const {standin}=bankConfig,p='construction_1to4',config={...bankConfig,material:{...bankConfig.material,threshold:{...bankConfig.material.threshold,shareOfCapital:.001}},standin:{...standin,loans:{...standin.loans,annualDemandShareOfDeposits:{...standin.loans.annualDemandShareOfDeposits,[p]:.1}}}};
const n=Number(seed),counties=n%2===0,{createEngine}=await import(R+'src/index.ts'),{setup}=await import(R+'bin/servicing.ts');
function plain(){const engine=createEngine(config,{checkInvariants:true});return {engine,play:(s:any,k=1)=>{for(;k--&&s.status==='active';)engine.advanceMonth(s);return s;},open:(seed:string)=>engine.newGame({...setup,seed})};}
const b:any=counties?shockBench({config,assets:stormAssets(1.2,.05,PREMIUM)}):plain(),{engine}=b,s=b.open('LATE-'+n);
if(!engine.submitDecisions(s,{modes:{loanPricing:'manual',creditAdministration:'manual'},loanOffered:{[p]:true}}).ok)throw Error('Not offered');b.play(s,6);
const c=engine.catalog,H=c.loans.findIndex((x:any)=>x.id===p),pick=(g:any,f:(l:any)=>boolean)=>g.bank.loans.material.loans.filter(f).sort((x:any,y:any)=>(x.id*7919+g.meta.monthIndex*31)%101-(y.id*7919+g.meta.monthIndex*31)%101)[0]?.id??0;
const act=(action:string,f:(l:any)=>boolean,more={})=>(g:any)=>({loanActions:[{loan:pick(g,f),action,...more}]}),late=(l:any)=>l.stage>=0&&l.stage<4,paying=(l:any)=>l.stage===-1;
// The largest loan behind of a cohort in which another kept by itself is behind too: its cut moves the other's rate.
const key=(l:any)=>[l.product,l.tier,l.cohort].join(),beside=(g:any)=>{const L=g.bank.loans.material.loans.filter(late);return L.filter((l:any)=>L.some((x:any)=>x!==l&&key(x)===key(l))).sort((x:any,y:any)=>y.balance-x.balance)[0]?.id??0;};
const orders:any={
 restructure:act('restructure',late),rateCut:act('restructure',late,{program:'rateReduction'}),cutLarge:(g:any)=>({loanActions:[{loan:beside(g),action:'restructure',program:'rateReduction'}]}),forgive:act('restructure',late,{program:'forgiveness'}),defer:act('restructure',late,{program:'forbearance'}),note:act('restructure',late,{program:'abNote'}),sellLate:act('sell',late),sell:act('sell',paying),share:act('participate',l=>paying(l)&&l.share===1,{share:.3}),shareHome:act('participate',l=>paying(l)&&l.product===H,{share:.4}),sellHome:act('sell',l=>l.product===H),
 secure:act('secure',()=>true),letGo:act('exitAtMaturity',paying),pool:()=>({poolSales:[{product:'ci_term',share:.3,kind:'paying'}]}),homes:()=>({poolSales:[{product:p,share:.5,kind:'paying'}]}),notes:()=>({poolSales:[{product:'ci_term',share:.5,kind:'defaulted'}]}),
};
const sum=(x:ArrayLike<number>)=>Array.from(x).reduce((a,v)=>a+v,0);let owed=sum(s.bank.loans.grid.arrears),parts=0,cured=0,eased=0;const rate=new Map<number,number>();
const after=(g:any)=>{
 const {grid,material,arrears}=g.bank.loans,now=sum(grid.arrears);
 if(now!==owed+sum(arrears.missed)-sum(arrears.paid)-sum(arrears.forgone))throw Error(`missed interest: ${owed} and the month's do not make ${now}`);
 if(sum(arrears.begin)!==owed)throw Error('missed interest began at another figure');
 let half=0,behind=0;for(let cell=0;cell<grid.cells;cell++)for(let k=0;k<4;k++){half+=grid.late[cell*5+k]*grid.coupon[cell]/24;behind++;}
 if(sum(arrears.missed)<half-behind)throw Error('less was missed than half a month on what is behind');
 for(const l of material.loans){
  if((l.stage>=0&&l.stage<4)!==!!l.arrears)throw Error(`loan ${l.id} in stage ${l.stage} has ${JSON.stringify(l.arrears)}`);
  const r=grid.coupon[(l.product*grid.tiers+l.tier)*grid.buckets+Math.min(grid.buckets-1,material.quarter-l.cohort)];if(l.arrears?.months>0&&r<(rate.get(l.id)??0)-.001)eased++;rate.set(l.id,r);
  if(l.product!==H)continue;const k=l.committed?l.balance*12/l.committed:12;if(Math.abs(k-Math.round(k))>.001)throw Error(`loan ${l.id} has drawn ${k} parts`);parts++;
 }
 owed=now;cured+=sum(arrears.paid);
};
random(b,s,orders,{seed:n,months:48,chance:.3,after});
// Then the case random orders seldom meet: a pair of one cohort behind, the larger given a rate cut each time there is one. Many more loans miss a payment, so that there are pairs.
c.credit.late.fill(.15);c.credit.lateCure.fill(.2);
random(b,s,{cutLarge:orders.cutLarge},{seed:n,months:12,chance:.9,after});
if(!counties&&!parts){console.log('BAD no home construction loan was seen');}
console.log(`loans kept one by one that stayed behind as their cohort's rate fell by a tenth of a point or more: ${eased}; home construction records seen ${parts}, interest paid on catching up ${cured} cents`);process.exit(0);
