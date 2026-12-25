/**
 * Independent worksheet for the break-even study of catalog 38 (Phase 9 stage 31). Every figure is written out here as
 * the frozen config has it, and each case is worked by sums that use none of the production formulas; then it is set
 * beside `studyTitleCompany`: a difference of more than a dollar a year, or of anything in a count, stops the example.
 */
import type {Catalog} from '../src/bank/catalog';
import {wouldShare} from './capital-markets';
import {busyBench,closes,desk,route,sells as policies} from './title-company';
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
/** Months from its setup to the end of the year measured: four until its closers are there, two of their ramp and of its first files, and twelve at work. Fixed before anything was measured. */
export const MEASURED=18;
export interface Shares {revenue:number;rwa:number}
/**
 * What a company of this kind with so many closers of its own would carry of the bank's common costs a month, cents, by either
 * method (`wouldShare`), over twelve months in all of which it is at work: every closer in place, open for files, closing some,
 * no setup and no winding down. The accounts charge it none (9.28.39).
 */
export function commonCosts(sells:boolean,closers:number):Shares{
 const b=busyBench(),t=sells?policies:closes,s=b.start({...t,route:{...route,producers:closers}},undefined,MEASURED),rows=desk(s).history.slice(-12);
 if(rows.length!==12||rows.some(h=>h.reason||h.seats!==closers||h.severed||!(h.closed[0]+h.closed[1]))||s.status!=='active')throw Error('Not a year at work');
 return wouldShare(b as never,s,t.line);
}
/** Closers a case keeps in an ordinary year: one for each 25 files. */
const staff=(x:TitleQuote)=>Math.max(1,Math.ceil(x.files/25));
/**
 * Every case on three bases, each judged against the same bands: its own costs, and beside them what a company of its kind and
 * its staff would carry of the bank's common costs, by revenue and by risk weight. The base case stands on the shares of a
 * company with three closers too. The example's bank is small and closes 13 to 15 files a month, however many closers wait.
 */
export function study(c:Catalog){
 const sizes=[...new Set(titleCases(c).map(staff))].sort((a,b)=>a-b),shares=new Map([true,false].flatMap(sells=>sizes.map(n=>[sells+'/'+n,commonCosts(sells,n)] as const)));
 const share=(sells:boolean,n:number,basis:'own'|keyof Shares)=>{const x=shares.get(sells+'/'+n);if(!x)throw Error('No measure');return basis==='own'?0:x[basis]/100;};
 const isBase=(x:TitleQuote)=>x.files===25&&x.refi===.33&&x.price==='standard'&&!x.stress;
 const on=(basis:'own'|keyof Shares)=>{
  const cases=titleCases(c).map(x=>agree(c,x,share(x.sells,staff(x),basis))),count=(f:(r:(typeof cases)[number])=>string)=>Object.fromEntries([...new Set(cases.map(f))].sort().map(k=>[k,cases.filter(r=>f(r)===k).length]));
  return {cases:cases.length,files:count(r=>r.bands.files),months:count(r=>r.bands.months),base:[true,false].map(sells=>cases.find(r=>r.x.sells===sells&&isBase(r.x))),
   ...(basis==='own'?{}:{baseWithThreeClosersShare:[true,false].map(sells=>{const x=titleCases(c).find(x=>x.sells===sells&&isBase(x));return x&&agree(c,x,share(sells,3,basis));})}),
   each:cases.map(r=>[r.x.sells?'policies':'closings',r.x.price,r.x.files,r.x.refi,r.x.stress?'stress':'',r.unit,r.breakEven,r.crossings.join('/'),r.annual,r.payback,r.bands.files,r.bands.months].join(' '))};
 };
 return {commonCostsAMonth:[true,false].flatMap(sells=>sizes.map(closers=>({kind:sells?'policies':'closings',closers,...shares.get(sells+'/'+closers)}))),
  ownCosts:on('own'),wouldCarryByRevenue:on('revenue'),wouldCarryByRiskWeight:on('rwa'),
  shared:'The management accounts charge this company none of the bank’s common costs. The other two bases are what it would carry if its own people and work weighed them, as those of the broker-dealer of catalog 27 do.'};
}
