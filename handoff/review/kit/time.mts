import {sound} from './probe.mts';
const R=process.argv[2]!+'/packages/sim/';let t=performance.now();const lap=(n:string)=>{console.log(n,Math.round(performance.now()-t),'ms');t=performance.now();};
const {insurerBench}=await import(R+'bin/insurer.ts');lap('import');const b=insurerBench(),{engine,play}=b;lap('bench');const s=b.licensed();lap('licensed '+s.meta.monthIndex);
const x=engine.save(s);lap('save '+x.length);const y=engine.load(x);lap('load');play(y);lap('month');const p=engine.forecastPacket(y);lap('packet');engine.forecast(engine.loadForecast(p),{months:2});lap('forecast');sound(b,y,2,false);lap('sound');process.exit(0);
