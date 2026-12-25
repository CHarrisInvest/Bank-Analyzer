/** The whole of catalog 38 on invented banks, for `pnpm sim:run --title-example`: both kinds of company, a year in the red, the way out, a rise in rates and the study. */
import {exposure} from '../src/businesses/powers';
import {dueOf} from '../src/businesses/title-company';
import {busy,busyBench,child,closes,desk,last,line,need,rowOf,sells} from './title-company';
import {cycle} from './title-company-cycle';
import {study} from './title-company-study';

export function example(){
 const b=busyBench(),kinds=[sells,closes].map(t=>{
  const s=b.start(t,undefined,14),c=line(s),v=need(b.engine.businesses(s).cases.at(-1)?.titleCompany),none=b.start(t);
  b.sign(none,b.policy(none,{share:0}));b.play(none,14);
  // The bank's own books are the same without a single file.
  if(s.bank.ledger.balances.some((n,i)=>n!==none.bank.ledger.balances[i]))throw Error('The bank noticed');
  return {line:t.line,owner:child(s).kind,filed:c.filed,reviews:c.reviews.map(r=>({kind:r.kind,due:r.due,cost:r.cost})),effective:c.effective,setup:exposure(t.route),months:desk(s).history.map(rowOf),
   cash:b.balance(child(s).ledger,'1120'),held:v.held,study:v.study,valuation:v.valuation};
 });
 // Too little money: what it cannot pay waits, the title insurer's premiums stay, and it starts again once it is paid.
 const thin=b.start(sells,12000000);while(!last(b.play(thin)).unpaid);
 const steps=[rowOf(last(thin))];b.play(thin,3);steps.push(rowOf(last(thin)));
 const due=dueOf(thin,1,thin.meta.monthIndex);
 b.sign(thin,b.fund(thin,'capitalize',due+20000000));b.play(thin,2);b.sign(thin,b.act(thin,'restart'));b.play(thin);steps.push(rowOf(last(thin)));
 // One closing in five goes wrong, and it winds down.
 const e=busyBench({...busy,titleCompany:{...busy.titleCompany,errors:{...busy.titleCompany.errors,odds:.2}}}),out=e.start(sells,150000000,10);
 e.sign(out,e.act(out,'runoff'));while(desk(out).completed===undefined)e.play(out);e.play(out);
 const left=need(e.engine.businesses(out).cases[0]?.entity).distributionCeiling;e.sign(out,e.fund(out,'distribute',left));e.play(out);
 return {basis:'Invented bank with ten times a small bank’s home loans, all sold. Cents.',kinds,short:{due,steps,events:thin.businesses.events.slice(-4).map(x=>x.month+': '+x.message)},
  exit:{from:desk(out).exit,completed:desk(out).completed,months:desk(out).history.filter(h=>h.month>=Number(desk(out).exit)).map(rowOf),sentHome:left,left:e.balance(child(out).ledger,'1120')},
  cycle:cycle(),study:study(b.engine.catalog)};
}
