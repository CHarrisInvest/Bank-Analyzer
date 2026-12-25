/**
 * Independent worksheet for the break-even study of catalog 38 (Phase 9 stage 31). Every figure is written out here as
 * the frozen config has it, and each case is worked by sums that use none of the production formulas; then it is set
 * beside `studyTitleCompany`: a difference of more than a dollar a year, or of anything in a count, stops the example.
 */
import type {Catalog} from '../src/bank/catalog';
import {studyTitleCompany,titleBands,titleCases,type TitleQuote} from '../src/businesses/title-company-economics';

const FEE={discount:750,standard:900,premium:1100},CLOSER=62_000*1.32/12,SYSTEMS=6_000,AUDIT=1_500,SETUP=75_000,TAX=.27;
export const BANDS={title:[8,16],settlement:[20,45],months:[6,36]} as const;
/** One file, dollars: its fee, four fifths of $5 or $2.50 a thousand on $400,000, $300 of work, and one mistake in 250 (two in stress) of $15,000 on average, of which the company bears the first $10,000, or everything up to the loan. */
function file(x:TitleQuote){
 const policy=x.sells?.8*(2000*(1-x.refi)+1000*x.refi):0,most=x.sells?10_000:400_000;
 // The average of an exponential loss cut at `most`, by adding up its tail in steps of a dollar.
 let mean=0;for(let k=0;k<most;k++)mean+=Math.exp(-(k+.5)/15_000);
 return FEE[x.price]+policy-300-.004*(x.stress?2:1)*mean;
}
export function agree(c:Catalog,x:TitleQuote,shared=0){
 const z=studyTitleCompany(c,{shared:shared*100,setup:SETUP*100,cash:Infinity},x),unit=file(x);
 const month=(n:number)=>n*unit-Math.max(1,Math.ceil(n/25))*CLOSER-SYSTEMS-AUDIT-shared;
 let first:number|null=null;const turns:number[]=[];
 for(let n=0;n<=200;n++){
  const own=12*month(n);
  if(Math.abs(own-Number(z.curve[n]?.annual)/100)>1)throw Error('Study differs at '+n+' files');
  if(n&&own>=0!==(12*month(n-1)>=0))turns.push(n);
  if(first===null&&own>=0)first=n;
 }
 const volume=x.stress?x.files/2:x.files;let total=-SETUP,low=total,last=0,earned=0;
 for(let m=1;m<=120;m++){
  const now=month(volume*Math.min(1,m/6)),before=Math.max(0,earned);earned+=now;total+=now-TAX*(Math.max(0,earned)-before);low=Math.min(low,total);if(total<0)last=m;
 }
 const payback=last<120&&month(volume)>0?last+1:null;
 if(z.breakEven!==first||z.payback!==payback||z.crossings.map(k=>k.to).join()!==turns.join()||Math.abs(z.need/100+low)>1)throw Error('Study differs: '+JSON.stringify([x,z.breakEven,first,z.payback,payback]));
 return {x,unit:Math.round(unit),breakEven:first,crossings:turns,annual:Math.round(12*month(volume)),payback,need:Math.round(-low),bands:titleBands(c,z)};
}
/** Every case on its own costs and with $5,000 a month of the bank's common costs, which the management accounts do not charge it. */
export function study(c:Catalog){
 return [0,5_000].map(shared=>{
  const cases=titleCases(c).map(x=>agree(c,x,shared)),count=(f:(r:(typeof cases)[number])=>string)=>Object.fromEntries([...new Set(cases.map(f))].sort().map(k=>[k,cases.filter(r=>f(r)===k).length]));
  return {shared,cases:cases.length,files:count(r=>r.bands.files),months:count(r=>r.bands.months),
   base:[true,false].map(sells=>cases.find(r=>r.x.sells===sells&&r.x.files===25&&r.x.refi===.33&&r.x.price==='standard'&&!r.x.stress)),
   each:cases.map(r=>[r.x.sells?'policies':'closings',r.x.price,r.x.files,r.x.refi,r.x.stress?'stress':'',r.unit,r.breakEven,r.crossings.join('/'),r.annual,r.payback,r.bands.files,r.bands.months].join(' '))};
 });
}
