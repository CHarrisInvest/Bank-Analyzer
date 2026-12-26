/** `owned-saves.mts TREE line`: a company the bank owns, on one of the five lines, played for 60 months in good times and bad: every save loads, plays on alike and makes the same forecast packet, and the bank's
 *  capital takes in all the company holds, worked out here from both ledgers. */
import {sound} from './probe.mts';
const [,,tree,line]=process.argv,R=tree+'/packages/sim/';
const {periodRecord}=await import(R+'src/accounting/ledger.ts'),{classTotal}=await import(R+'src/bank/measures.ts'),{leafOf}=await import(R+'src/accounting/coa.ts');
const make:Record<string,()=>Promise<{engine:any;play:any;s:any}>>={
 async merchant(){const x=await import(R+'bin/merchant.ts');return {engine:x.engine,play:x.play,s:x.competing(false)};},
 async leasing(){const x=await import(R+'bin/equipment.ts');return {engine:x.engine,play:x.play,s:x.openLease({line:'leasing',lease:x.lease,route:x.route})};},
 async securitization(){const x=await import(R+'bin/securitization.ts'),{engine,play}=await import(R+'bin/community.ts').then(m=>m.bench());return {engine,play,s:x.openDesk({line:'securitizationOffice',arranger:x.arranger,route:x.route})};},
 async swaps(){const x=await import(R+'bin/customer-derivatives.ts');return {engine:x.engine,play:x.play,s:x.openDesk({line:'swapOffice',swap:x.swap,route:x.route})};},
 async community(){const x=await import(R+'bin/community.ts'),b=x.bench(),s=b.working(x.sub,200000000);b.send(s,x.takes(...x.ask(s,[{amount:25000000,months:60}])));return {engine:b.engine,play:b.play,s};},
};
const b=await make[line!]!(),{engine,s}=b,c=engine.catalog;let bad=0,owing=0,m=0;
for(;m<60&&s.status==='active';m++){
 const cap=s.bank.capital,basis=s.bank.capitalBasis,p=cap.period;
 const total=(l:any,k:string)=>classTotal(c,periodRecord(l,p).closing,k);
 let assets=total(s.bank.ledger,'asset');
 for(const x of s.entityBooks.children)if(x.owner===1&&x.since<=p){const o=x.history.find((h:any)=>h.period===p)?.order;assets+=total(x.ledger,'asset')-Number(periodRecord(x.ledger,p).closing[leafOf(c.chart,c.roles.allowance)])-total(x.ledger,'equity')-(o?.action==='advance'?o.amount:0);}
 const items=cap.items.reduce((n:number,x:any)=>n+(x.offBalance?0:x.exposure),0),want=assets+basis.allowance-basis.excludedFromAssets-cap.deductedLossCarryforwardDta-cap.deductedTimingDta-(cap.deductedInvestments??0);
 if(items!==want){bad++;console.log(`BAD ${line} month ${p}: weighed ${items}, by hand ${want}`);}
 if(cap.companyDebts?.owed)owing++;
 try{sound(b,s,0,m%6===0);b.play(s);}catch(e:any){bad++;console.log(`BAD ${line} month ${p}: ${String(e.message).slice(0,300)}`);break;}
}
console.log(`PLAY ${line}: ${m} months, ${owing} of them owing, ${s.status}, ${bad} bad`);process.exit(0);
