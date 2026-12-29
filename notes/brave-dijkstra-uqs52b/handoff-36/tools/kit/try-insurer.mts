import {pairs,random,altered} from './probe.mts';
const R=process.argv[2]!+'/packages/sim/';const {insurerBench}=await import(R+'bin/insurer.ts');const b=insurerBench(),{engine,play,sign}=b,mode=process.argv[3],part=Number(process.argv[4]??0),parts=Number(process.argv[5]??1);
const lic=b.licensed();sign(lic,b.fund(lic,'capitalize',800000000));play(lic);const formed=engine.save(lic);sign(lic,b.fund(lic,'commit',50000000));play(lic);const first=engine.save(lic);play(lic,5);const later=engine.save(lic);
const O:any={policy:(s:any)=>({insurer:{id:1,month:s.meta.monthIndex,policy:{...s.entityBooks.insurers[0].policy,margin:4}}}),capitalize:(s:any)=>b.fund(s,'capitalize',800000000,1),advance:(s:any)=>b.fund(s,'advance',50000000,1),distribute:(s:any)=>b.fund(s,'distribute',1000,1),
 runoff:(s:any)=>b.act(s,'runoff',1),restart:(s:any)=>b.act(s,'restart',1),cancel:(s:any)=>b.act(s,'cancel',1),convert:(s:any)=>({business:{id:1,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}}),staffing:()=>({modes:{staffing:'delegated'}})};
if(mode==='pairs')pairs(b,{formed,first,later},O,part,parts);if(mode==='play')random(b,engine.load(later),O,{seed:part+1,months:24,chance:.12});if(mode==='altered')altered(b,engine.load(later),s=>s.entityBooks.insurers[0].history.at(-1));
process.exit(0);
