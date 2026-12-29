import {args,orders,sound,tally,T} from './kit.mts';
/** orders.mts DENOVO PART OF : what is accepted as it is signed is done in its month. Every order alone and beside a drop of the file reviews, either first, in 40 months of a thin company and of an earning one. An advance its cash does not secure is the one exception. */
const part=Number(args[0]??0),of=Number(args[1]??1),b=T.busyBench(),e=b.engine,one={...T.sells,route:{...T.route,producers:1,platformCents:2000000}};
let n=0,taken=0,bad=0;
for(const [name,capital] of [['thin',9000000],['earning',60000000]] as const){
 const s=b.start(one,capital);
 for(let m=0;m<40;m++){
  if(n++%of===part){
   const bytes=e.save(s),names=orders(b,s).map(x=>x[0]).filter(x=>/^(capitalize|advance|distribute|commit|restart)/.test(x));
   for(const order of names)for(const pair of [[order],['blind',order],[order,'blind']]){
    const x=e.load(bytes);if(!pair.every(k=>{const o=orders(b,x).find(y=>y[0]===k)?.[1];return !!o&&e.submitDecisions(x,o).ok;}))continue;
    taken++;const at=x.meta.monthIndex;
    try{
     b.play(x);e.load(e.save(x));tally(b,x);
     const told=x.businesses.events.filter((v:any)=>v.month===at).map((v:any)=>v.message);
     if(order==='restart'?T.line(x).status!=='effective':!told.some((v:string)=>v.endsWith('settled'))&&!(order.startsWith('advance')&&told.some((v:string)=>/collateral|fee cover|arrears/.test(v))))throw Error(told.join(' | '));
    }catch(error){bad++;console.log('BAD',name,at,pair.join('+'),String(error).slice(0,300));}
   }
  }
  if(m%8===0)sound(b,s);
  b.play(s);
  if(T.line(s).status==='suspended'&&m%5===4&&b.allowed(s,b.act(s,'restart')))b.sign(s,b.act(s,'restart'));
 }
}
console.log('PLAY orders',part,'months',n,'taken',taken,'bad',bad);
process.exit(0);
