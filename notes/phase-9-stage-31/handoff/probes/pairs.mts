import {args,orders,sound,tally,T} from './kit.mts';
/** pairs.mts DENOVO PART OF STATE : every order alone, beside every other in the month, and in the month after it, from saves of one kind. */
const part=Number(args[0]??0),of=Number(args[1]??1),which=String(args[2]??'working');
const wild={...T.busy,titleCompany:{...T.busy.titleCompany,errors:{...T.busy.titleCompany.errors,odds:.2}}},b=T.busyBench(wild),e=b.engine;
const states:Record<string,()=>any>={
 formed:()=>{const s=b.licensed();b.sign(s,{...b.fund(s,'capitalize',60000000),...T.selling});return b.play(s);},
 first:()=>b.start(),second:()=>b.start(undefined,60000000,1),hired:()=>b.start(undefined,60000000,4),
 working:()=>b.start(undefined,60000000,12),closings:()=>b.start(T.closes,60000000,12),partner:()=>b.start({...T.sells,route:T.partner},60000000,8),
 poor:()=>b.start(undefined,17000000,8),
 lapsed:()=>b.start({...T.sells,titleCompany:{...T.mandate,expires:36}},60000000,12),
 third:()=>b.start(undefined,60000000,2),liftoutFirst:()=>b.start({...T.sells,route:T.liftout},60000000,1),partnerFirst:()=>b.start({...T.sells,route:T.partner},60000000,1),
 stopped:()=>{const s=b.start(undefined,60000000,8);s.cra.ratings[0]=3;return b.play(s);},
 runoff:()=>{const s=b.start(undefined,60000000,10);b.sign(s,b.act(s,'runoff'));return b.play(s);},
 poorRunoff:()=>{const s=b.start(undefined,17000000,8);b.sign(s,b.act(s,'runoff'));return b.play(s,2);},
 closed:()=>{const s=b.start(undefined,60000000,8);b.sign(s,b.act(s,'runoff'));while(T.desk(s).completed===undefined)b.play(s);return b.play(s);},
 converting:()=>{const s=b.start(undefined,60000000,10);b.sign(s,b.convert(s));return b.play(s);},
};
const start=need(states[which])(),bytes=e.save(start),list=orders(b,start).map(x=>x[0]);
function need<X>(x:X|undefined){if(!x)throw Error('No such state');return x;}
let n=0,taken=0,bad=0;
for(const [i,first] of list.entries())for(const [j,second] of ['',...list].entries())for(const later of [false,true]){
 if(!second&&later||n++%of!==part)continue;
 const s=e.load(bytes),give=(name:string)=>{const o=orders(b,s).find(x=>x[0]===name)?.[1];return !!o&&e.submitDecisions(s,o).ok;};
 try{
  if(!give(first))continue;
  if(later){sound(b,s);b.play(s);}
  if(second&&!give(second))continue;
  taken++;
  const x=sound(b,s);b.play(x);e.load(e.save(x));tally(b,x);
 }catch(error){bad++;console.log('BAD',which,first,later?'then':'with',second,String(error).slice(0,300));}
}
console.log('PAIRS',which,part,'tried',n,'taken',taken,'bad',bad);
process.exit(0);
