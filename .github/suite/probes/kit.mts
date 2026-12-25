/** Started from packages/sim as `pnpm exec tsx SCRIPT PATH_OF_DENOVO [args]`. Loads the engine by that path. */
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export const root=resolve(process.argv[2]??'.'),args=process.argv.slice(3);
export const at=(p:string)=>import(pathToFileURL(resolve(root,'packages/sim',p)).href);
export const D=await at('bin/data-services.ts');
export const month=(s:any)=>s.meta.monthIndex;
/** A world where everything can happen often: many requests, slips, outages, failures, late payers. At three times the usual price, so that some months earn. */
export const rough=D.with_({flow:{monthly:3},outage:{annual:.6},failure:{annual:.15},late:{monthly:.2},leave:{cause:.4,term:.5,recession:.9},convert:{slip:.2},price:{account:900}});
/** Every order the processor, its desk and its owner can be given; `id` is its case. */
export const orders=(e:any,id=1):Record<string,(s:any)=>any>=>{
 const d=(s:any)=>s.entityBooks?.dataServices?.filter((x:any)=>x.id===id).at(-1),view=(s:any)=>e.businesses(s).cases.find((c:any)=>c.id===id),desk=(s:any,o:object)=>({dataServices:{id,month:month(s),...o}});
 const act=(action:string)=>(s:any)=>({business:{id,month:month(s),action}}),fund=(action:string,amount:(s:any)=>number)=>(s:any)=>({entityOrders:[{id,month:month(s),action,amount:amount(s)}]});
 const due=(s:any)=>Math.max(1,(d(s)?.history.at(-1)?.unpaid??0)+(d(s)?.history.at(-1)?.owed??0)),free=(s:any)=>Math.max(1,view(s)?.dataServices?.free??1),ceiling=(s:any)=>view(s)?.entity?.distributionCeiling??0;
 const policy=(mode:string,people:number,most:number,steps:number)=>(s:any)=>desk(s,{policy:{mode,people,most,steps}});
 return {
  runoff:act('runoff'),restart:act('restart'),renew:act('renew'),cancel:act('cancel'),offer:s=>({business:{id,month:month(s),action:'offer',share:1,askingCents:1000000}}),
  launch:s=>({business:{id:s.businesses.next,month:month(s),action:'launch',terms:D.today(s,D.terms)}}),
  cap:fund('capitalize',s=>Math.min(free(s),150000000)),capOver:fund('capitalize',s=>free(s)+1),capDue:fund('capitalize',due),capDueOver:fund('capitalize',s=>due(s)+1),
  commit:fund('commit',()=>200000000),advance:fund('advance',()=>1000000),advanceBig:fund('advance',()=>180000000),
  home:fund('distribute',s=>Math.max(1,ceiling(s))),homeOver:fund('distribute',s=>ceiling(s)+1),
  sign:s=>desk(s,{signs:(d(s)?.history.at(-1)?.offers??[]).map(D.paper)}),signOne:s=>desk(s,{signs:(d(s)?.history.at(-1)?.offers??[]).slice(0,1).map(D.paper)}),
  step:s=>desk(s,{step:true}),stop:s=>desk(s,{stop:(d(s)?.history.at(-1)?.book.clients??[]).slice(0,1).map((x:any)=>x.client)}),
  hand:policy('manual',6,10,2),bare:policy('manual',0,0,0),rule:policy('policy',4,12,3),head:policy('delegated',4,12,3),
  modes:()=>({modes:{staffing:'policy'}}),handled:()=>({modes:{staffing:'manual'}}),freeze:()=>({staffing:{hiringFreeze:true}}),thaw:()=>({staffing:{hiringFreeze:false}}),
 };
};
/** The company's money and accounts reckoned again from its whole record. */
export function tally(b:any,s:any){
 for(const d of s.entityBooks?.dataServices??[]){
  const child=s.entityBooks.children.find((x:any)=>x.scope===d.id),cash=D.balance(b.engine,child.ledger,'1120'),h=d.history.at(-1);
  if(cash<0||h&&cash<h.held)throw Error('cash '+cash+' under the deposits '+h?.held);
  let owner=0,tax=0,inn=0,out=0,held=0,owes=0,bills=0,n=0;
  for(const x of d.history){
   inn+=x.received+x.collected+x.fees;out+=x.paid+x.settled;held+=x.received-x.applied-x.refunded;owes+=x.cost+x.refunded-x.paid+x.charge-x.settled-x.struck;bills+=x.gross-x.credit-x.applied-x.collected-x.lost;
   if(n+x.volume.arrived+x.volume.grown-x.volume.departed!==x.accounts||x.served+x.queue!==x.accounts)throw Error('accounts do not roll '+x.month);
   n=x.accounts;
  }
  if(h&&(held!==h.held||owes!==h.unpaid+h.owed||bills!==h.bills))throw Error('what it owes or is owed does not roll');
  for(const x of child.history){const o=x.order;owner+=o?o.action==='capitalize'?o.amount:o.action==='advance'?0:-o.amount:0;owner-=x.fee;tax+=x.settlement.federal.paid+x.settlement.state.paid-x.settlement.federal.refunded-x.settlement.state.refunded;}
  const last=child.history.at(-1)?.order,lent=last?.action==='advance'?last.amount:0;
  if(owner+lent+inn-out-tax!==cash)throw Error('cash is '+cash+', reckoned '+(owner+lent+inn-out-tax));
 }
 for(const scope of ['consolidated','company','bank'])b.engine.statements(s,{scope});
 for(const method of ['revenue','rwa'])b.engine.profitability(s,{method,span:'trailing'});
}
/** Starts: the first months of its life, at work, unpaid, stopped, cured, leaving, closed. */
export function starts(only?:string){
 const b=D.bench(D.with_({convert:{slip:1e-12},outage:{annual:1e-12},leave:{cause:1e-12,term:1e-12,recession:1e-12},failure:{annual:1e-12,stress:1e-12},late:{monthly:1e-12,stress:1e-12},price:{account:900}})),{engine:e,play,sign}=b;
 const O=orders(e),out:Record<string,()=>any>={
  formed:()=>{const s=b.clear(b.launch());sign(s,{entityOrders:[{id:1,month:month(s),action:'capitalize',amount:300000000}]});play(s);return s;},
  first:()=>b.open(),second:()=>{const s=b.open();play(s);return s;},third:()=>{const s=b.open();play(s,2);return s;},hired:()=>b.open({...D.terms,route:D.lifted}),
  working:()=>work(9),earning:()=>work(16),unpaid:()=>short(0),stopped:()=>short(1),cured:()=>{const s=short(1);for(let k=0;k<3;k++){e.submitDecisions(s,O.cap!(s));play(s);}return s;},
  closing:()=>{const s=short(0);sign(s,O.runoff!(s));play(s);return s;},leaving:()=>{const s=work(9);sign(s,O.runoff!(s));play(s);return s;},closed:()=>D.windDown(b,work(9)),old:()=>work(50),
 };
 const ask=D.asking(b.engine.catalog.config.dataServices);
 function work(n:number){const s=b.working();sign(s,{dataServices:{id:1,month:month(s),policy:{mode:'manual',people:7,most:7,steps:1}}});play(s,2);sign(s,{dataServices:{id:1,month:month(s),signs:ask(s,{accounts:60000},{accounts:33600}).map(D.paper)}});play(s,n);return s;}
 function short(n:number){const s=b.working(D.terms,210000000);while(D.rent(b,s));for(let k=0;!D.last(s).unpaid;k++){if(k>20)throw Error('Never short');play(s);}if(n)play(s,n);return s;}
 const names=only?[only]:Object.keys(out);
 return {b,O,names:Object.keys(out),saves:Object.fromEntries(names.map(k=>[k,e.save(out[k]!())]))};
}
