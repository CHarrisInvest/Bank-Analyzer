// storms.mts TREE play|pairs|altered PART PARTS: random play, pairs of orders and altered saves on a coast struck most months of its season.
import {pairs,random,altered} from './probe.mts';
const R=process.argv[2]!+'/packages/sim/',mode=process.argv[3],part=Number(process.argv[4]??0),parts=Number(process.argv[5]??1);
const {shockBench,PREMIUM}=await import(R+'bin/shocks.ts'),{stormAssets}=await import(R+'bin/insurer-market.ts');
// Some seeds meet many small storms, others few that destroy a tenth of a county or more.
const mild=part%2===0,b=shockBench({assets:stormAssets(mild?1.5:.6,mild?.01:.08,PREMIUM)}),{engine}=b;
const O:any={
 openSecond:()=>({offices:[{county:1,kind:'branch',tenure:'lease'}]}),openAway:()=>({offices:[{county:2,kind:'lpo',tenure:'lease'}]}),noOffices:()=>({offices:[]}),
 remodel:(s:any)=>({officeActions:[{office:s.premises.offices[0]?.id??0,action:'remodel'}]}),close:(s:any)=>({officeActions:[{office:s.premises.offices.at(-1)?.id??0,action:'close'}]}),
 manual:()=>({modes:Object.fromEntries(['creditAdministration','funding','staffing','branchNetwork'].map(k=>[k,'manual']))}),policy:()=>({style:'balanced'}),delegate:()=>({modes:Object.fromEntries(['creditAdministration','funding','staffing','branchNetwork'].map(k=>[k,'delegated']))}),
 tighter:()=>({loanStandardsLevel:4}),looser:()=>({loanStandardsLevel:2}),marketing:()=>({marketing:{budget:.002}}),frozen:()=>({staffing:{hiringFreeze:true}}),
};
const after=(s:any)=>{
 const S=s.shocks;if(S&&!S.struck.every((x:any)=>x.month<s.meta.monthIndex&&x.damage>0&&x.damage<=1&&x.value>=0))throw Error('a row out of bounds');
 const bad=(x:any)=>x&&Array.from(x as number[]).some(v=>!Number.isFinite(v)||v<0);
 if(bad(s.markets.segments)||bad(s.markets.loanLocal)||bad(s.markets.loanRemote)||bad(s.industry.late)||bad(s.franchise.deposits)||bad(s.franchise.lending))throw Error('a balance under nothing');
 const w=s.bank.loans.workouts;if(bad(s.bank.loans.grid.value)||bad(s.bank.loans.grid.late)||bad(w.foreclosing)||bad(w.value)||w.properties.some((x:any)=>x.value<0||x.carrying>x.cost)||s.bank.loans.material.loans.some((x:any)=>!(x.cover>0)))throw Error('collateral or a loan out of bounds');
};
const at=(n:number)=>engine.save(b.play(b.open('PROBE'+part),n));
if(mode==='pairs')pairs(b,{first:at(1),second:at(2),struck:at(4),later:at(15),grown:at(26)},O,part,parts);
if(mode==='play')random(b,b.open('PROBE'+part),O,{seed:part+1,months:40,chance:.12,after});
if(mode==='altered')altered(b,b.play(b.open('PROBE0'),17),(s:any)=>s.shocks);
process.exit(0);
