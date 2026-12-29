import {originate,waterfall} from '../packages/sim/src/businesses/trust-pool.ts'
import q from '../packages/config/data/businesses/securitization.json' with {type:'json'};
const m={base:.04,stress:1,noise:0}
const t={product:'auto_direct',kind:'auto',amount:1e10,weight:1,severity:.5,coupon:.08,loss:.006,remaining:48,weak:0,prepay:.08,fees:0,costs:0,acl:6e7};
const o={product:t.product,senior:.8,mezzanine:.10,retain:.05,limit:.15,isolated:false,exchange:true,control:false,fundInstead:true,bid:q.demand,trustee:'trustee',rating:'A',servicing:'retained',picks:[{tier:1,vintage:0,amount:t.amount}]};
let {pool,reason}=originate(q,t,o,m);
console.log(reason,pool.notes)
let lost=0;
for(let i=1;i<=49;i++){
const {out,expense,pool:next}=waterfall(q,pool,{...m,stress:i<=16?3:1});
if(pool.notes[2].par===0&&out[2].interest>0){
const promised=out.slice(0,2).reduce((n,x)=>n+x.interest-x.keptInterest,0);
console.log(i,out[2].interest,expense,promised); lost+=expense-promised;
}
pool=next;
}
console.log("lost",lost)
