// play.mts TREE SEED MONTHS ROUTE: random play through storms with the group's agency, investment bank, municipal company and broker-dealer beside the insurer, a loss of the holding company's standing now and then, and a reckoning of this script's own each month.
import {random} from './probe.mts';
import {setUp} from './bench.mts';
const [,,tree,seed='1',months='60',route='build']=process.argv,x=await setUp(tree!),{b,engine,month,line,sign,steady}=x,s=x.open(route);
// They are applied for before the first month of play, and stand by the time the insurer has policies.
for(let i=0;i<14;i++){x.beside(s,[x.agency,x.banker,x.company,x.broker]);x.go(s);}
// The other businesses are opened, given money and ended by the same dice.
const others=(y:any)=>y.businesses.cases.filter((k:any)=>!k.terms.insurer),pick=(y:any,n:number)=>others(y)[(month(y)*31+n)%Math.max(1,others(y).length)]??{id:99,terms:x.agency};
const rare=(f:(y:any)=>any,n:number)=>(y:any)=>(month(y)*7+n)%6?{}:f(y),at=(y:any)=>line(y).id;
const orders:any={...x.orders,
 reopen:(y:any)=>b.launch(y,{...x.terms,route:x.routes[['build','liftout','partner'][month(y)%3]!]}),form:(y:any)=>b.fund(y,'capitalize',900000000,at(y)),setup:(y:any)=>b.fund(y,'commit',x.exposure(line(y).terms.route),at(y)),big:(y:any)=>b.fund(y,'capitalize',300000000,at(y)),again:(y:any)=>b.act(y,'restart',at(y)),renew:(y:any)=>b.act(y,'renew',at(y)),
 otherMoney:(y:any)=>{const k=pick(y,1);return b.fund(y,'capitalize',k.terms.agency?60000000:300000000,k.id);},otherSetup:(y:any)=>{const k=pick(y,2);return b.fund(y,'commit',x.exposure(k.terms.route),k.id);},otherSetup2:(y:any)=>{const k=pick(y,3);return b.fund(y,'commit',x.exposure(k.terms.route),k.id);},
 otherRenew:(y:any)=>b.act(y,'renew',pick(y,4).id),otherRestart:(y:any)=>b.act(y,'restart',pick(y,5).id),otherEnd:rare(y=>b.act(y,'runoff',pick(y,6).id),1)};
for(const k of ['runoff','convert','agRunoff','agTransfer'])orders[k]=rare(orders[k],k.length);
const seen:Record<string,number>={},hit=(k:string)=>{seen[k]=(seen[k]??0)+1;};
const all=[x.agency,x.banker,x.company,x.broker],on=(y:any)=>{x.beside(y,all);return steady(y);};
random({engine,play:on},s,orders,{seed:Number(seed),months:Number(months),chance:.55,after:(y:any)=>{x.own(y);
 for(const d of y.entityBooks?.insurers??[]){const h=d.history.at(-1),w=h?.work;if(!w)continue;hit('company months');if(w.storms)hit('with storms');if(w.force)hit('with policies');if(w.cession?.cover)hit('covered');if(w.float?.held[0])hit('with bonds');if(d.seized===h.month)hit('taken over');}
 for(const u of y.entityBooks?.underwriters??[])if(u.history.length)hit('capital markets months');if(y.entityBooks?.services?.desks.length)hit('months beside an agency or dealer');}});
console.log('SEEN',JSON.stringify(seen),y_(s));
function y_(y:any){return y.businesses.cases.map((k:any)=>k.terms.line+':'+k.status).join(' ');}
process.exit(0);
