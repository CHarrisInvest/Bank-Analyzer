/** The same company through a fall in rates and a rise (catalog 38; 12 §4.3), beside its bank's mortgage desk, and what its way out leaves. Invented bank, no shipped data. */
import {consensusPath,type GameState} from '../src/index';
import {resultOf} from '../src/businesses/title-company';
import {busy,busyBench,desk,need,rowOf,selling,type last,type titleBench} from './title-company';

type Bench=ReturnType<typeof titleBench>;
const mortgage={line:'mortgage',mortgage:{product:'res_1st_fixed30',agency:'aggregator',rural:false},route:{mode:'build',producers:60,rampMonths:1,platformCents:1000000}} as const;
/** Opens the bank's mortgage desk and waits until it works. */
export function openMortgageDesk(b:Bench,s:GameState){
 const id=s.businesses.next;
 b.sign(s,b.launch(s,mortgage));b.play(s);b.clear(s);
 b.sign(s,{...b.fund(s,'commit',1000000,id),...selling});b.play(s);
 need(s.mortgages?.[0]);
 return s;
}
/** Drives mortgage and Treasury rates along a straight line for so many months. Nobody draws anything in them. */
function drive(b:Bench,s:GameState,months:number,move:number){
 for(let i=0;i<months;i++){
  const path=consensusPath(need(s.macro).outlook),values=path.values.slice(),{layout}=b.engine.catalog.macro,row=(s.meta.monthIndex-path.start)*layout.count;
  values[row+layout.at.mortgage30y]=Math.max(.02,s.rates.mortgage30y+move/months);
  b.calm(s);b.engine.playAlong(s,{...path,values},1);
 }
}
const of=(rows:ReturnType<typeof last>[])=>{const all=(f:(h:ReturnType<typeof last>)=>number)=>rows.reduce((n,h)=>n+f(h),0);return {from:need(rows[0]).month,to:need(rows.at(-1)).month,opened:all(h=>h.opened[0]+h.opened[1]),refinancings:all(h=>h.opened[1]),closed:all(h=>h.closed[0]+h.closed[1]),cancelled:all(h=>h.cancelled[0]+h.cancelled[1]),closers:rows.map(h=>h.seats),payroll:all(h=>h.payroll),mistakes:all(h=>h.incurred),paidOnMistakes:all(h=>h.claimsPaid),result:all(resultOf)};};
export function cycle(){
 // Loans of $100,000, so that a small bank's lending is work for more than one closer.
 const loans=busy.standin.loans,b=busyBench({...busy,mortgage:{...busy.mortgage,ticket:10000000},standin:{...busy.standin,loans:{...loans,annualDemandShareOfDeposits:{...loans.annualDemandShareOfDeposits,res_1st_fixed30:2}}}},true),s=b.start(undefined,60000000,1);
 openMortgageDesk(b,s);
 b.sign(s,b.policy(s,{mode:'policy'}));
 b.play(s,3);
 const rates:number[]=[s.rates.mortgage30y],leg=(months:number,move:number)=>{const from=desk(s).history.length;drive(b,s,months,move);rates.push(s.rates.mortgage30y);return desk(s).history.slice(from);};
 // Rates fall two points and stay low; then they rise three.
 const fall=leg(6,-.02),boom=leg(6,0),bust=leg(6,.03),after=leg(6,0);
 return {rates,fall:of(fall),boom:of(boom),bust:of(bust),after:of(after),months:[...fall,...boom,...bust,...after].map(rowOf)};
}
