import type {GameState} from '../game/state';
import type {Catalog} from '../bank/catalog';
import {roundHalfAway as round} from '../core/money';
import {newPool,strip,loanCost} from './servicing-economics';
import type {Pool} from './trust-pool';

// Private-label custodial balances stay at the outside custodian.
// Only the servicing right and outstanding advances belong to the bank.
export interface Rights {
 owner:number;transferred:boolean;month:number;right:number;escrow:number;advances:number;advanced:number;paid:number;
 writeoff:number;expense:number;float:number;market:number;overnight:number;
 due:{month:number;amount:number}[];
}
export function serviceTrust(c:Catalog,p:Pool,owner:number,month:number,market:number,overnight:number,prior?:Rights,transfer=false):Rights{
 const q=c.config.servicing,par=transfer?0:p.stock;
 const i=c.loans.findIndex(x=>x.id===p.t.product);
 const cohort=newPool(c,month,i,'external',false,p.t.coupon,par);
 cohort.miss=transfer?0:p.late;
 const age=Math.max(0,Number(c.loanTermMonths[i])-p.remaining);
 const right=par?strip(c,cohort,age,market,overnight).value:0;
 const escrow=round(par*q.escrow);
 const advanced=prior?round(cohort.miss*(q.escrow+p.t.coupon)/12):0;
 const due=(prior?.due??[]).filter(x=>x.month>month);
 if(advanced)due.push({month:month+q.delay,amount:advanced});
 const settles=prior?.due.find(x=>x.month===month)?.amount??0;
 const writeoff=round(settles*q.advanceLoss);
 return {owner,transferred:transfer,month,right,escrow,advanced,paid:settles-writeoff,writeoff,
  expense:prior?loanCost(q,cohort.files,cohort.miss/Math.max(1,par)):0,
  float:prior?round(escrow*Math.max(0,overnight)*q.floatShare/12):0,market,overnight,
  due,advances:due.reduce((n,x)=>n+x.amount,0)};
}

// At lock, read the opening deals. Replay reads those same openings
// from dated receipts. An accepted successor takes over at 11a and
// outstanding advance collections remain with the original servicer.
export function obligations(s:GameState,owner:number,month:number,replay=false){
 let stock=0,late=0,due=0,advances=0,transferring=0;
 for(const desk of s.entityBooks?.trusts??[]){
  const h=desk.history.findLast(x=>x.month===month);
  if(!h)continue;
  const opening=replay?h.receipts.map(r=>r.opening):desk.deals;
  for(const {rights,pool} of opening){
   if(rights?.owner!==owner)continue;
   advances+=rights.advances;
   if(rights.transferred)continue;
   stock+=pool.stock;
   late+=pool.late;
   due+=pool.due;
   if(h.order?.successor)transferring+=pool.stock;
  }
 }
 return stock||due||advances?{stock,late,due,advances,transferring}:undefined;
}
