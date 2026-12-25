import {sound,tally,T} from './kit.mts';
/** freeze.mts DENOVO : hiring frozen in each of the first five months of every route and kind, for one month to five, by each mode; the team comes once it is lifted. */
const b=T.busyBench();
for(const [name,t] of [['build',T.sells],['closings',T.closes],['liftout',{...T.sells,route:T.liftout}],['partner',{...T.sells,route:T.partner}]] as const){
 const bytes=b.engine.save(b.start(t));let n=0,bad=0;
 for(const mode of ['manual','policy','delegated'])for(let wait=0;wait<5;wait++)for(const kept of [1,2,5]){
  const s=b.engine.load(bytes);n++;
  try{
   b.sign(s,b.policy(s,{mode}));
   const on=(k:number)=>{for(let i=0;i<k;i++){b.play(s);b.engine.load(b.engine.save(s));tally(b,s);}};
   on(wait);b.sign(s,{staffing:{hiringFreeze:true}});on(kept);sound(b,s);b.sign(s,{staffing:{hiringFreeze:false}});on(5);
   if(!T.last(s).seats)throw Error('Nobody came');
  }catch(e){bad++;console.log('BAD',name,mode,wait,kept,String(e).slice(0,300));}
 }
 console.log('PLAY freeze',name,'games',n,'bad',bad);
}
process.exit(0);
