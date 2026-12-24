// year.mts TREE RATE LEAST: a company through storm years, every figure worked again by own.py, which uses no line of the engine.
import {mkdtempSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
const [,,tree,rate='.6',least='.01']=process.argv,R=tree+'/packages/sim/';
const {marketBench,stormAssets,desk,last,child}=await import(R+'bin/insurer-market.ts');
const b=marketBench(undefined,stormAssets(Number(rate),Number(least))),{engine,play,sign}=b as any,c=engine.catalog;
const s=b.writer(undefined,700000000),at=(l:any,k:string)=>Number(l[c.chart.leafByCode.get(k)]);
const fine=()=>s.compliance.strength.fill(.95);
fine();play(s,3);sign(s,b.policy(s,{invest:{share:.8,own:.5,other:0,months:24}}));fine();play(s);
const layer={retention:60000000,limit:600000000};const signed:any[]=[];
const cover=()=>{const o=engine.insurerCover(s,desk(s).id,layer);sign(s,{insurer:{id:desk(s).id,month:s.meta.monthIndex,cover:o[1]}});signed.push({...o[1],from:s.meta.monthIndex});};cover();
for(let m=0;m<30;m++){{const v=desk(s).cover;if(m&&(!v||s.meta.monthIndex>=v.from+12))cover();}fine();play(s);if(m%9===0)engine.load(engine.save(s));}
const d=desk(s),ch=child(s);const statutory=await import(R+'src/businesses/insurer-capital.ts');
const rows=d.history.map((h:any)=>{const i=h.month-(ch.ledger.firstPeriod??-1),p=ch.ledger.periods.find((x:any)=>x.period===h.month)??ch.ledger.periods[i],w=h.work,x=statutory.statutoryAt(c,s.entityBooks,d.id,h.month),t=ch.history.find((y:any)=>y.period===h.month);
 return {month:h.month,seats:h.seats,officers:h.officers,review:h.review,policy:h.policy,reason:h.reason,order:t.order,base:w.base,force:w.force,won:w.won,renewed:w.renewed,cancelled:w.cancelled,refunds:w.refunds,luck:w.luck,error:w.error,storms:w.storms??[],worst:w.worst,price:w.price,market:w.float?.market,
  engine:{incurred:w.incurred,developed:w.developed,paid:w.paid,reserves:w.reserves,cession:w.cession,float:w.float,commission:w.commission,tax:w.tax,due:w.due,unearned:w.unearned,earned:w.earned,taxLate:(()=>{const l=s.entityBooks.children.find((q:any)=>q.scope===1).history.find((q:any)=>q.period===h.month)?.late;return l?l.federal+l.state:0;})(),unpaid:h.unpaid,hpaid:h.paid,surplus:x.surplus,authorized:x.authorized,required:x.required,
   cash:at(p.closing,'1120'),taxPaid:t.settlement,taxNow:t.tax,ni:p.netIncome}};});
const cs=s.businesses.cases[0];
const file=mkdtempSync(tmpdir()+'/year-')+'/year.json';
writeFileSync(file,JSON.stringify({paid:d.paid,cover:signed,rows,opened:{cash:Number(at(ch.ledger.periods[d.paid-(ch.ledger.firstPeriod??-1)].closing,'1120'))},curveMonths:s.rates.curveMonths,effective:cs.effective}));
console.log(rows.filter((r:any)=>r.storms.length).map((r:any)=>r.month+' '+JSON.stringify(r.storms)+' borne '+r.engine.cession?.borne+' S '+r.engine.surplus).join('\n'));const out=execFileSync('python3',[import.meta.dirname+'/own.py',file],{encoding:'utf8'});console.log(out);
console.log(/^  none$/m.test(out)?'PLAY storm years '+rate+' '+least+': '+rows.length+' months, no cent of difference':'BAD storm years '+rate+' '+least);
process.exit(0);
