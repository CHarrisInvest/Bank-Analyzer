import {pairs,random} from './probe.mts';
const R=process.argv[2]!+'/packages/sim/';const {insurerBench}=await import(R+'bin/insurer.ts');const b=insurerBench(),{engine,play,sign}=b;
const s=b.licensed();sign(s,b.fund(s,'capitalize',800000000));play(s);sign(s,b.fund(s,'commit',50000000));play(s);const first=engine.save(s);
const O:any={runoff:(s:any)=>b.act(s,'runoff',1),convert:(s:any)=>({business:{id:1,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}})};
pairs(b,{first},O);random(b,engine.load(first),O,{seed:3,months:4,chance:.5});process.exit(0);
