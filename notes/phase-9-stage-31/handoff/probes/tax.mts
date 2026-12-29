import {args,sound,tally,T} from './kit.mts';
/** tax.mts DENOVO FROM TO : one closer, thin money and many mistakes, until income tax has to wait for cash. */
const [from,to]=[Number(args[0]??0),Number(args[1]??6)];
for(let k=from;k<to;k++){
 const odds=[.05,.1,.15,.2,.25,.3][k%6],wild={...T.busy,titleCompany:{...T.busy.titleCompany,errors:{...T.busy.titleCompany.errors,odds,mean:3000000+100000*Math.floor(k/6)}}},b=T.busyBench(wild);
 const s=b.start({...T.sells,route:{...T.route,producers:1,platformCents:2000000}},[8000000,12000000,16000000][Math.floor(k/6)%3]);
 let seen='';
 try{for(let i=0;i<60;i++){
  const c=T.line(s);
  if(c.status==='suspended'&&b.allowed(s,b.act(s,'restart')))b.sign(s,b.act(s,'restart'));
  b.play(s);tally(b,s);b.engine.load(b.engine.save(s));
  const late=T.child(s).history.at(-1).late;
  if(late){seen+=' '+(s.meta.monthIndex-1)+':'+late.federal+'/'+late.state;sound(b,s);}
 }console.log('PLAY tax',k,seen||'none',T.line(s).status);}catch(e){console.log('BAD tax',k,s.meta.monthIndex,String(e).slice(0,300));}
}
process.exit(0);
