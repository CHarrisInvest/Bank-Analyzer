import {args,orders,rng,sound,tally,T} from './kit.mts';
/** random.mts DENOVO SEED MONTHS : an owner who gives any order at all, on a busy or a quiet bank, thinly or well funded. */
const seed=Number(args[0]??1),months=Number(args[1]??60),r=rng(seed),wild={...T.busy,titleCompany:{...T.busy.titleCompany,errors:{...T.busy.titleCompany.errors,odds:[.004,.1,.4][seed%3]}}};
const b=T.busyBench(seed%4?wild:undefined),t=[T.sells,T.closes,{...T.sells,route:T.partner},{...T.closes,route:T.liftout}][seed%4===0?0:seed%4],s=b.start(t,[9000000,20000000,60000000][seed%3]);
let taken=0,said='';
// Hiring frozen in one of the first four months, and lifted or not: the months in which a new team is on its way.
const frozen=Math.floor(r()*4),thaw=r()<.5?frozen+1+Math.floor(r()*4):-1;
try{
 for(let i=0;i<months;i++){
  said='';
  if(i===frozen||i===thaw)b.sign(s,{staffing:{hiringFreeze:i===frozen}});
  for(let k=Math.floor(r()*3);k>0;k--){
   const xs=orders(b,s),[name,o]=xs[Math.floor(r()*xs.length)];
   if((name==='runoff'||name==='convert')&&r()<.8)continue;
   if(b.engine.submitDecisions(s,o).ok){taken++;said+=name+' ';}
  }
  if(i%3===0)sound(b,s);
  b.play(s);b.engine.load(b.engine.save(s));tally(b,s);
 }
 console.log('PLAY',seed,'orders',taken,'month',s.meta.monthIndex,s.businesses.cases.map((x:any)=>x.terms.line+':'+x.status).join(' '));
}catch(e){console.log('BAD',seed,s.meta.monthIndex,said,String(e).slice(0,400),T.line(s).status);if(args[2])console.log(e);}
process.exit(0);
