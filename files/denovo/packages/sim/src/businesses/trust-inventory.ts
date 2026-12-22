import {LOAN_LENDERS,type PoolOrder} from '@denovo/config';
import {loansApart} from '../bank/material';
import {loanCollateral,securedBorrowing} from '../bank/pledging';
import type {Catalog} from '../bank/catalog';
import {roundHalfAway as round} from '../core/money';
import type {GameState} from '../game/state';
import {lateIn,LATE_SLOTS} from '../kernels/loan-grid';
import {performing} from './lease-book';
import {pools,type Tape} from './trust-pool';

export interface Lot {
 tier:number; vintage:number; cell:number; age:number; coupon:number; remaining:number; owned:number;
 late:number; eligible:number; excluded:string; risk:number; severity:number;
}
export function inventory(c:Catalog,s:GameState,product:string,closed=false){
 const kind=pools[product],p=c.loans.findIndex(x=>x.id===product),loan=c.loans[p],q=c.config.securitization;
 const lots:Lot[]=[];
 const book=s.bank.loans,g=book.grid,month=s.meta.monthIndex,asOf=month-(closed?0:1);
 let stock=0;
 function add(x:Omit<Lot,'excluded'|'eligible'>,available:number){
  const excluded=x.age<q.minimumAge?'Seasoning':x.tier>=q.tiers?'Tier':x.late>x.owned*q.maxLate?'Arrears':
   !available?'No current unencumbered receivables':x.remaining<1?'Matured':'';
  lots.push({...x,eligible:excluded?0:available,excluded});
 }
 if(!loan||!kind||loan.guarantee)return {lots,stock,free:0,p};
 if(kind==='equipment'){
  const desk=s.entityBooks?.leases?.find(d=>s.businesses.cases.some(b=>b.id===d.id&&b.terms.line==='equipment')&&!d.completed);
  for(const x of desk?.cohorts??[]){
   const performingBasis=performing(x).basis;
   stock+=x.investment;
   add({tier:x.tier,vintage:x.month,cell:-1,age:asOf-x.month,coupon:x.rate,remaining:x.remaining,
    owned:x.investment,late:x.investment-performingBasis,risk:x.risk,severity:x.severity},desk?.transfer?0:performingBasis);
  }
  return {lots,stock,free:stock,p};
 }
 if(!g.late||kind==='card'&&!g.issuing?.[p])return {lots,stock,free:0,p};
 const apart=book.material.loans.length?loansApart(g,book.material,asOf,{paying:new Float64Array(g.cells),late:new Float64Array(g.cells*LATE_SLOTS)}):null;
 for(let tier=0;tier<g.tiers;tier++)for(let k=0;k<g.buckets;k++){
  const row=p*g.tiers+tier,cell=row*g.buckets+k,owned=Number(g.balance[cell]);
  if(!owned)continue;
  stock+=owned;
  const vintage=(Math.floor(asOf/3)-k)*3;
  const late=lateIn(g.late,cell);
  const available=Math.max(0,owned-late-(k?0:Number(g.fresh[row]))-Number(apart?.paying[cell]??0)-Number(g.modified?.[cell]??0));
  add({tier,vintage,cell,age:asOf-vintage-2,coupon:Number(g.coupon[cell]),remaining:kind==='card'?q.cardLife:Math.floor(Number(g.remTerm[cell])),
   owned,late,risk:Number(g.risk?.[cell]??0),severity:Number(g.severity?.[cell]??1)},vintage<0||k===g.buckets-1?0:available);
 }
 const owed=securedBorrowing(s.bank),collateral=loanCollateral(c,book),lender=LOAN_LENDERS[Number(c.loanLender[p])];
 const pledged=lender==='homeLoanBank'?owed.advances:owed.discountWindow;
 const free=pledged&&lender&&c.loanLendable[p]?Math.max(0,Math.floor((collateral[lender]-pledged)/Number(c.loanLendable[p]))):stock;
 return {lots,stock,free:Math.min(stock,free),p};
}
export function assemble(c:Catalog,s:GameState,o:Pick<PoolOrder,'product'|'picks'>,closed=false){
 const {product,picks}=o,kind=pools[product],q=c.config.securitization;
 const {lots,free,stock,p}=inventory(c,s,product,closed),loan=c.loans[p];
 if(!loan||!kind||!stock||!picks.length)return;
 let amount=0,weighted=0,term=0,weak=0,loss=0,severity=0;
 const rows=[];
 for(const pick of picks){
  const x=lots.find(x=>x.tier===pick.tier&&x.vintage===pick.vintage);
  if(!x||pick.amount>x.eligible)return;
  rows.push({...x,amount:pick.amount});
  amount+=pick.amount;
  weighted+=pick.amount*x.coupon;term+=pick.amount*x.remaining;
  if(x.tier===q.tiers-1)weak+=pick.amount;
  const i=p*c.tiers+x.tier;
  const lgd=Math.min(1,loan.credit.lgd*x.severity);
  loss+=pick.amount*lgd*probabilityAt(Number(c.credit.intercept[i])+x.risk);
  severity+=pick.amount*lgd;
 }
 if(amount>free||weak>amount*q.weakShare)return;
 const b=s.bank.loans;
 let equipmentAcl=0,remaining=stock,prior=b.equipment?.acl??0;
 if(kind==='equipment')for(const row of rows){
   const part=round(prior*(row.amount/remaining));equipmentAcl+=part;prior-=part;remaining-=row.amount;
 }
 const prorate=(a:number)=>round(a*(amount/stock));
 const t:Tape={product,kind,amount,coupon:weighted/amount,remaining:Math.max(1,round(term/amount)),loss:loss/amount,
  severity:severity/amount,weak:weak/amount,weight:Number(c.loanRiskWeight[p]),prepay:loan.prepayment.model==='constantCpr'?loan.prepayment.cpr:loan.prepayment.model==='constantSmm'?12*loan.prepayment.smm:q.prepay,
  fees:prorate(Number(b.deferredFees[p])),costs:prorate(Number(b.sales.deferredCosts[p])),
  acl:kind==='equipment'?equipmentAcl:prorate(Number(b.allowance[p])-(b.matched?.products[p]?.acl??0))};
 return {t,rows,p,stock,free};
}
import {probabilityAt} from '../credit/model';
export type Assignment=NonNullable<ReturnType<typeof assemble>>;
