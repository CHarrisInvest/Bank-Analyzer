/** community.mts TREE pairs|play|altered LINE [part] [parts]. LINE: taxed (a bank desk with tax to pay and shares of tax credit funds), bank, cdc, company, both (a bank desk beside a corporation of the bank), group (a bank desk beside a corporation of its holding company). Odds of a failure are raised so that both kinds happen. */
import {pairs,random,altered} from './probe.mts';
const [,,tree,mode='pairs',line='bank',p='0',n='1']=process.argv,R=tree+'/packages/sim/',{bench,terms,sub,company,partner,desk,takes,ask,bounds,mandate}=await import(R+'bin/community.ts');
const {bankConfig}=await import(tree+'/packages/config/src/index.ts');
const F=bankConfig.community.funds,taxed=line==='taxed',own=taxed||line==='bank';
const config={...bankConfig,...(taxed?{staffing:{...bankConfig.staffing,pay:{...bankConfig.staffing.pay,loading:.35}}}:{}),community:{...bankConfig.community,funds:{...F,monthly:taxed?.6:F.monthly,bad:.2,lihtc:{...F.lihtc,failure:.2},nmtc:{...F.nmtc,failure:.15}},loan:{...bankConfig.community.loan,failure:.12},deposit:{...bankConfig.community.deposit,failure:.1}}};
const b=bench(config),{engine,play}=b,part=Number(p),parts=Number(n),t:any={bank:terms,cdc:sub,company,both:sub,group:company}[line as 'bank']??terms;
const save=(s:any)=>engine.save(s),copy=(s:any)=>engine.load(engine.save(s));
const second=()=>{for(let k=0;k<9;k++)try{return b.open(t,150000000,b.open(terms,0,b.opening(line==='group','PAIR-'+k)));}catch{/* a review refused it: another game */}throw Error('No game with both');};
const opened=()=>['both','group'].includes(line)?second():b.open(t,150000000);
const idx=['both','group'].includes(line)?1:0,month=(s:any)=>s.meta.monthIndex,d=(s:any,i=idx)=>{const xs=s.entityBooks.communities;return ['both','group'].includes(line)?xs[i]:xs.findLast((x:any)=>x.exit===undefined)??xs.at(-1);},newest=(s:any)=>s.businesses.cases.at(-1),id=(s:any,i=idx)=>d(s,i)?.id??1;
const offers=(s:any,i=idx)=>d(s,i)?.history.at(-1)?.offers??[];
const policyOf=(o:any)=>(s:any)=>({community:{id:id(s),month:month(s),policy:{...bounds,total:200000000,...o}}});
const take=(k:number,i=idx)=>(s:any)=>{const xs=offers(s,i).slice(0,k);return {community:{id:id(s,i),month:month(s),takes:xs.length?takes(...xs).takes:[]}};};
const O:Record<string,(s:any)=>any>={
 policy:policyOf({}),stop:policyOf({mode:'manual',total:0}),delegated:policyOf({mode:'delegated'}),unwatched:policyOf({mode:'manual',review:false}),
 takeOne:take(1),takeTwo:take(2),takeAll:take(9),...(own?{fund:(s:any)=>{const xs=offers(s).filter((o:any)=>o.fund);return {community:{id:id(s),month:month(s),takes:xs.length?takes(...xs).takes:[]}};},
  placement:(s:any)=>({common:{action:'placement',authorized:true,issuer:1,shares:9000000,price:engine.common(s).prices.find((p:any)=>p.action==='placement')?.quote?.price,minimum:1,settle:month(s)+2}})}:{}),renew:(s:any)=>({community:{id:id(s),month:month(s),renew:{source:mandate.source,expires:Math.max(d(s)?.expires??0,month(s))+60,accepted:true}}}),
 runoff:(s:any)=>b.act(s,'runoff',id(s)),restart:(s:any)=>b.act(s,'restart',id(s)),cancel:(s:any)=>b.act(s,'cancel',id(s)),
 convert:(s:any)=>({business:{id:id(s),month:month(s),action:'convert',counterparty:'lead',bankShare:.4,setupCents:1000000}}),offer:(s:any)=>({business:{id:id(s),month:month(s),action:'offer',share:1,askingCents:100000000}}),
 staffing:()=>({modes:{staffing:'delegated'}}),freeze:()=>({staffing:{hiringFreeze:true}}),
 ...(own?{}:{capitalize:(s:any)=>b.fund(s,'capitalize',60000000,id(s)),alittle:(s:any)=>b.fund(s,'capitalize',100000,id(s)),advance:(s:any)=>b.fund(s,'advance',5000000,id(s)),distribute:(s:any)=>b.fund(s,'distribute',1000,id(s)),empty:(s:any)=>b.fund(s,'distribute',40000000,id(s))}),
 commit:(s:any)=>b.fund(s,'commit',{partner:1000000,build:10000000}[newest(s).terms.route.mode as 'build'],newest(s).id),form:(s:any)=>b.fund(s,'capitalize',100000000,newest(s).id),
 relaunch:(s:any)=>({business:{id:s.businesses.next,month:month(s),action:'launch',terms:t}}),renewConsent:(s:any)=>b.act(s,'renew',newest(s).id),
 ...(['both','group'].includes(line)?{otherOne:take(1,0),otherAll:take(9,0),otherOut:(s:any)=>b.act(s,'runoff',id(s,0))}:{}),
};
/** The probe's own reckoning: register against ledger, the limit, and money in and out. */
function after(s:any){
 const at=month(s)-1,q=config.community,bal=(l:any,code:string)=>l.periods.at(-1).closing[engine.catalog.chart.leafByCode.get(code)];
 let held=0;
 for(const x of s.entityBooks?.communities??[]){
  const h=x.history.at(-1),kid=s.entityBooks.children.find((c:any)=>c.scope===x.id);
  if(!h)continue;
  for(const y of h.book){
   if(y.balance<0||y.funded>y.amount||y.funded<0||!Number.isSafeInteger(y.balance))throw Error('Impossible holding '+JSON.stringify(y));
   if(y.fund&&(y.fund.credits<0||y.fund.losses<0||y.fund.got.some((g:any)=>g[1]<=0)))throw Error('Impossible fund '+JSON.stringify(y));
   if(at>y.opened+Math.max(y.months,0)&&!y.late)throw Error('Outlived its term');
  }
  if(kid){
   if(bal(kid.ledger,'1476')!==h.book.filter((y:any)=>y.kind==='loan').reduce((n:number,y:any)=>n+y.balance,0)||bal(kid.ledger,'1132')!==h.book.filter((y:any)=>y.kind==='deposit').reduce((n:number,y:any)=>n+y.balance,0))throw Error('Untied corporation');
   if(bal(kid.ledger,'1120')<0)throw Error('Overdrawn corporation '+bal(kid.ledger,'1120'));
  }
  if(line!=='company'&&!(kid&&kid.owner===2))held+=h.book.reduce((n:number,y:any)=>n+y.balance+y.amount-y.funded,0);
 }
 // The table by year against everything the closes say was earned, taken back and paid: each cent once.
 const own=(s.entityBooks?.communities??[]).filter((x:any)=>!s.entityBooks.children.some((c:any)=>c.scope===x.id)).flatMap((x:any)=>x.history),rows=s.bank.tax.credits?.rows??[],sum=(xs:any[],f:any)=>xs.reduce((n,x)=>n+f(x),0);
 const back=sum(own,(h:any)=>sum(h.work.taken,(t:any)=>t[1]));
 if(sum(rows,(r:any)=>r.earned)!==sum(own,(h:any)=>h.work.credits)||sum(rows,(r:any)=>r.lost+r.back)!==back)throw Error('Credits lost or made');
 const paid=sum(own,(h:any)=>h.invested)-sum(own,(h:any)=>h.work.impaired+h.work.amortized);
 if(own.length&&paid!==bal(s.bank.ledger,'1478'))throw Error('Cost neither carried, run off nor written down '+paid);
 const last=s.closes.at(-1)?.bank;
 if(last?.tax.credits&&last.capital.deductedLossCarryforwardDta<last.tax.credits.support)throw Error('Credits in capital');
 const signed=(s.entityBooks?.communities??[]).some((x:any)=>x.history.at(-1)?.month===at&&x.history.at(-1).deals.length&&!x.history.at(-1).failed);
 if(signed&&held>Math.floor(q.limit*(s.closes[at-1]?.bank.capital.totalCapital??Infinity)))throw Error('Over the limit '+held);
}
if(mode==='play')random(b,taxed?(()=>{const s=b.working();b.sign(s,b.order(s,takes(...ask(s,[{kind:'nmtc',amount:50000000}]))));play(s);b.sign(s,b.order(s,takes(...ask(s,[{kind:'lihtc',amount:100000000}]))));play(s);return s;})():b.working(t,150000000),O,{seed:part+1,months:Number(n)>1?Number(n):60,chance:.2,after});
else{
 const s=opened(),starts:Record<string,Uint8Array>={first:save(s)};
 play(s);starts.second=save(s);play(s);starts.third=save(s);play(s,3);
 const some=()=>{const x=copy(s);for(let k=0;k<40&&!offers(x).length;k++)play(x);return x;};
 const live=some();b.sign(live,policyOf({})(live));play(live,4);starts.holding=save(live);
 // The same desk with three offers before it, one of them drawn in four parts; and one whose owner has little left.
 const mix=own?[{kind:'lihtc',amount:50000000},{amount:50000000,draws:4},{kind:'deposit',amount:25000000}]:[{amount:50000000,draws:4},{amount:25000000},{kind:'deposit',amount:25000000}];
 const asked=copy(live);if(['both','group'].includes(line))ask(asked,mix.slice(1,2),0);ask(asked,mix,asked.entityBooks.communities.indexOf(d(asked)));starts.asked=save(asked);
 const drawing=copy(asked);b.sign(drawing,(own?take(2):O.takeAll!)(drawing));play(drawing);starts.drawing=save(drawing);
 // Two years on: credits earned and used, a December behind.
 if(own){const later=copy(drawing);play(later,26);starts.later=save(later);}
 if(mode==='altered'){if(taxed){const x=engine.load(starts.later!);altered(b,x,y=>y.bank.tax.credits);altered(b,x,y=>({history:d(y).history.slice(-2)}));}else altered(b,live,x=>d(x));}
 else{
  const poor=copy(live);b.sign(poor,O.unwatched!(poor));play(poor);starts.suspended=save(poor);
  const leaving=copy(live);b.sign(leaving,O.runoff!(leaving));play(leaving);starts.leaving=save(leaving);play(leaving);starts.left=save(leaving);
  const closed=copy(s);b.sign(closed,O.runoff!(closed));play(closed,3);starts.closed=save(closed);
  pairs(b,starts,O,part,parts);
 }
}
process.exit(0);
