import type {Catalog} from '../bank/catalog';
import {roundHalfAway as round} from '../core/money';
import {newPool,strip,loanCost} from './servicing-economics';
import type {Pool} from './trust-pool';

// Private-label custodial balances stay at the outside custodian.
// Only the servicing right and outstanding advances belong to the bank.
export interface Rights {
 owner:number;month:number;right:number;escrow:number;advances:number;advanced:number;paid:number;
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
 return {owner,month,right,escrow,advanced,paid:settles-writeoff,writeoff,
  expense:prior?loanCost(q,cohort.files,cohort.miss/Math.max(1,par)):0,
  float:prior?round(escrow*Math.max(0,overnight)*q.floatShare/12):0,market,overnight,
  due,advances:due.reduce((n,x)=>n+x.amount,0)};
}
