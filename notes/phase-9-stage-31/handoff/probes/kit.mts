/** Started from packages/sim as `pnpm exec tsx SCRIPT PATH_OF_DENOVO [args]`. Loads the engine by that path. */
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export const root=resolve(process.argv[2]??'.');
export const args=process.argv.slice(3);
const at=(p:string)=>import(pathToFileURL(resolve(root,'packages/sim',p)).href);
export const T=await at('bin/title-company.ts');
export const M=await at('bin/servicing.ts');
export const F=await at('test/macro-fixture.ts');
export type State=any;
export function rng(seed:number){let x=seed*2654435761>>>0||1;return ()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296;};}
/** Saves, loads, sees the same from the worker's packet, and goes on alike. */
export function sound(b:any,s:State,months=1){
 const {engine}=b,copy=engine.load(engine.save(s));
 if(engine.hash(copy)!==engine.hash(s))throw Error('save differs');
 const x=JSON.stringify(engine.forecast(s,{months:3})),y=JSON.stringify(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3}));
 if(x!==y)throw Error('packet differs');
 const one=engine.load(engine.save(s));b.play(one,months);b.play(copy,months);
 if(engine.hash(one)!==engine.hash(copy))throw Error('continuation differs');
 engine.load(engine.save(one));
 return one;
}
/** Every order the company, its case or its owner can be given, with amounts at and over what is due. */
export function orders(b:any,s:State):[string,any][]{
 const c=T.line(s),id=c.id,m=s.meta.monthIndex,d=s.entityBooks?.titleCompanies?.find((x:any)=>x.id===id),out:[string,any][]=[];
 const act=(action:string)=>out.push([action,{business:{id,month:m,action}}]);
 for(const a of ['renew','restart','runoff','cancel'])act(a);
 out.push(['convert',b.convert(s,id)],['offer',{business:{id,month:m,action:'offer',share:1,askingCents:1000000}}]);
 out.push(['relicense',{business:{id,month:m,action:'relicense',evidence:{state:'CA',licenses:['title'],expires:m+24}}}]);
 for(const [k,a] of [['capitalize',1],['capitalize',500000],['capitalize',30000000],['commit',7500000],['commit',2000000],['advance',1000000],['advance',20000000],['distribute',100000]] as const)out.push([k+a,b.fund(s,k,a,id)]);
 const child=s.entityBooks?.children.find((x:any)=>x.scope===id),view=child&&b.engine.businesses(s).cases.find((x:any)=>x.id===id)?.entity;
 if(view?.distributionCeiling)out.push(['distributeAll',b.fund(s,'distribute',view.distributionCeiling,id)]);
 if(d){
  const p=(x:object)=>({titleCompany:{id,month:m,policy:{...d.policy,...x}}}),most='producers' in c.terms.route?c.terms.route.producers:1;
  out.push(['closers0',p({closers:0})],['closersAll',p({closers:most})],['cheap',p({price:'discount'})],['dear',p({price:'premium'})],['none',p({share:0})],['every',p({share:1})],['rule',p({mode:'policy'})],['head',p({mode:'delegated'})],['hand',p({mode:'manual'})],['blind',p({review:false})],['seen',p({review:true})]);
  for(const state of ['CA','NV','ZZ'])out.push(['license'+state,b.license(s,state)]);
 }
 out.push(['launchTitle',b.launch(s,T.sells)],['launchClosings',b.launch(s,T.closes)],['launchPartner',b.launch(s,{...T.sells,route:T.partner})],['freeze',{staffing:{hiringFreeze:true}}],['thaw',{staffing:{hiringFreeze:false}}]);
 return out;
}
/** Sums of the probe's own over a company's whole record. */
export function tally(b:any,s:State){
 for(const d of s.entityBooks?.titleCompanies??[]){
  const c=b.engine.catalog,child=s.entityBooks.children.find((x:any)=>x.scope===d.id),q=c.config.titleCompany,cash=b.balance(child.ledger,'1120');
  if(cash<0)throw Error('cash under nothing '+cash);
  if(cash<d.book.held)throw Error('premiums spent');
  let open=0,claims=0,unpaid=0,held=0,inn=0,out=0;
  for(const h of d.history){
   const opened=h.opened[0]+h.opened[1],gone=h.closed[0]+h.closed[1]+h.cancelled[0]+h.cancelled[1];
   if(open+opened-gone!==h.stock)throw Error('files do not roll '+h.month);
   open=h.stock;claims+=h.incurred-h.claimsPaid;unpaid+=h.cost-h.paid;held+=h.held-h.remitted;inn+=h.fees+h.premium;out+=h.claimsPaid+h.paid+h.remitted;
   if(h.bank.before+h.bank.taken!==h.bank.closed+h.bank.fell+h.bank.left)throw Error('loans do not roll '+h.month);
   if(h.closed[0]+h.closed[1]>0&&!h.bank.closed)throw Error('closed without a loan');
  }
  if(claims!==d.book.claims.reduce((n:number,x:any)=>n+x.amount,0)||held!==d.book.held||unpaid!==(d.history.at(-1)?.unpaid??0))throw Error('owed does not roll');
  let owner=0,tax=0;
  for(const h of child.history){const o=h.order;owner+=o?o.action==='capitalize'?o.amount:o.action==='advance'?0:-o.amount:0;owner-=h.fee;tax+=h.settlement.federal.paid+h.settlement.state.paid-h.settlement.federal.refunded-h.settlement.state.refunded;}
  const lent=child.history.at(-1)?.order?.action==='advance'?child.history.at(-1).order.amount:0;
  if(owner+lent+inn-out-tax!==cash)throw Error('cash is '+cash+', reckoned '+(owner+lent+inn-out-tax));
 }
}
