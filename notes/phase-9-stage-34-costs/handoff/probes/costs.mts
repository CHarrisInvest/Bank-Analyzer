/** Random play of each line's company, its bank's common costs shared by hand every month by both methods. Arguments: the tree's `denovo` folder; a line, a seed, months. */
import {random} from './probe.mts';
const D=process.argv[2]!+'/packages/sim/',line=process.argv[3]??'cdc',seed=Number(process.argv[4]??1),months=Number(process.argv[5]??24);
const {allocate,unpack}=await import(D+'src/businesses/profit.ts');
const co=await import(D+'bin/community.ts'),ib=await import(D+'bin/investment-bank.ts'),ins=await import(D+'bin/insurer.ts'),ti=await import(D+'bin/title-company.ts'),da=await import(D+'bin/data-services.ts');
const open:any={cdc:()=>{const b=co.bench();return {b,s:b.working(co.sub,200000000)};},cdcCompany:()=>{const b=co.bench();return {b,s:b.working(co.company,200000000,b.opening(true))};},desk:()=>{const b=co.bench();return {b,s:b.working()};},
 investmentBank:()=>{const b=ib.bankBench();return {b,s:b.working()};},insurer:()=>{const b=ins.insurerBench();return {b,s:b.working()};},title:()=>{const b=ti.titleBench();return {b,s:b.working()};},processing:()=>{const b=da.bench();return {b,s:b.working()};}};
const {b,s}=open[line](),c=b.engine.catalog,id=s.businesses.cases.at(-1).id;let at=0,off=0;
function after(s:any){
 const h=s.management.history.at(-1),rows=unpack(c,h);
 for(const method of ['revenue','rwa'] as const){
  const out=allocate(rows,method),rev=(r:any)=>r.interestIncome-r.interestExpense+r.noninterestIncome+r.securitiesGains+r.ftp;
  const kids=rows.filter((r:any)=>r.entity>2&&/^business\./.test(r.product)),bank=rows.filter((r:any)=>r.entity===1&&!['tax','legacy','shared'].includes(r.line)),num=(r:any)=>r.product.split('.')[1];
  const busy=(r:any)=>r&&r.fte+r.transactions+r.accounts+r.originations+r.platform>0,mine=(k:any)=>bank.find((r:any)=>r.line===k.line&&r.product.includes('.')&&num(r)===num(k)),live=kids.filter((k:any)=>busy(k)||busy(mine(k)));
  const want=new Map<any,number>();let pools=0,n=0;
  for(const p of rows)if(p.driver){
   const w=(r:any,kid:boolean)=>p.driver==='overhead'?Math.max(0,method==='rwa'?r.rwa:rev(r)):kid&&p.driver==='platform'?Math.min(1,r.platform):r[p.driver],all=bank.reduce((v:number,r:any)=>v+w(r,false),0)+live.reduce((v:number,r:any)=>v+w(r,true),0);
   if(!all)continue;pools+=p.noninterestExpense;n++;
   for(const k of live){const m=mine(k);want.set(k,(want.get(k)??0)+p.noninterestExpense*(w(k,true)+(m?w(m,false):0))/all);}
  }
  const took=(xs:any[])=>xs.reduce((v,r)=>v+r.allocated+r.overhead,0);
  if(took(out.filter((r:any)=>!r.driver))!==pools)throw Error('The lines do not carry the pools');
  if(kids.length&&took(out.filter((r:any)=>r.entity>2))!==0)throw Error('A company carries common costs on its own row');
  for(const k of kids){const got=took(out.filter((r:any)=>r.entity===1&&r.line===k.line&&r.product.includes('.')&&num(r)===num(k)&&(live.includes(k)))),due=want.get(k)??0;if(Math.abs(got-due)>n+1)throw Error(k.line+' '+method+': '+got+' against '+due);}
  if(live.length)at++;else off++;
 }
}
const fund=(action:string,amount:number)=>(s:any)=>({entityOrders:[{id,month:s.meta.monthIndex,action,amount}]}),act=(action:string)=>(s:any)=>({business:{id,month:s.meta.monthIndex,action}});
const O:any={...(line==='desk'?{}:{capitalize:fund('capitalize',30000000),advance:fund('advance',2000000),distribute:fund('distribute',1000000)}),runoff:(s:any)=>s.meta.monthIndex%7?({modes:{staffing:s.meta.monthIndex%2?'policy':'delegated'}}):act('runoff')(s),restart:act('restart'),renew:act('renew'),method:(s:any)=>({allocation:{month:s.meta.monthIndex,method:s.meta.monthIndex%2?'rwa':'revenue'}}),
 ...(line.startsWith('cdc')||line==='desk'?{take:(s:any)=>b.order(s,co.takes(...(co.last(s).offers.slice(0,2)))),bounds:(s:any)=>b.order(s,{policy:co.bounds})}:{})};
const ok=random(b,s,O,{seed,months,chance:.25,after});
console.log(`PLAY ${line} seed ${seed}: ${at/2} months at work, ${off/2} without`);process.exit(ok?0:1);
