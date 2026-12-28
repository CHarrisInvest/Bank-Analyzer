import { interrupted } from '../shocks/interrupted';
import {capitalRoom} from '../bank/capital';
import {totalDeposits,classTotal} from '../bank/measures';
import {merchantAction,type MerchantAction,type BusinessCase,type BankConfig} from '@denovo/config';
import type {Desk,Plan,ServiceClose,Services} from './service';
import type {Catalog} from '../bank/catalog';
import type {GameState} from '../game/state';
import {roundHalfAway as round} from '../core/money';
import type {Rng} from '../core/rng';
import {NOT_FILLED_IN} from './refusals';
import {ruleHolds} from './who-decides';

interface Lot {
  due:number;
  withheld:number;
  dispute:number;
  covered:number;
  defaulted:number;
}
interface Carry {
  lots:Lot[];
  settlement:number;
  estate:number;
  held:boolean;
  expires:number;
}
interface Input {
  order:MerchantAction|null;
  interrupted:boolean;
  failed:boolean;
  provider:boolean;
  stress:boolean;
  runoff:boolean;
}
export type MerchantClose=ReturnType<typeof acquiringClose>;

// Calendar time is measured from processing. Refunds precede capture,
// chargebacks are settled only on adjudication. No cross-collateralization
// between the defaulting block and performing merchants.
export function acquiringClose(c:BankConfig,b:BusinessCase,h:ServiceClose,prior:Carry|undefined,input:Input){
  const q=c.merchant,t=b.terms.merchant,r=b.terms.route;
  const model=t?.model??'referral', own=model==='own';
  const risk=own?1:model==='iso'?q.isoRisk:0;
  const share=r.mode==='partner'?r.bankShare:1;
  const opening=prior??{lots:[],settlement:0,estate:0,held:false,expires:t?.expires??Number.MAX_SAFE_INTEGER};
  const {order,interrupted,provider,failed,stress,runoff}=input;
  const expires=order?.action==='renew'?order.expires:opening.expires;
  const held=provider||interrupted||(opening.held&&order?.action!=='reconcile');
  const stopped=held||h.month>=expires||!h.operational||!h.staffing||(!h.authority&&!runoff&&model!=='referral');
  const onboarded=Math.min(h.served,h.won);
  const active=stopped?0:Math.max(0,h.served-onboarded*(1-q.activation));
  // An award owns only its fraction of county processing potential.
  const volume=round(active*c.service.pools.merchant.unit*100/12);
  const refunds=round(volume*q.refund), capture=volume-refunds;
  const margin=Math.min(.006,Math.max(.003,(t?.margin??q.legacy)*(1+(c.service.pricing[h.price]-1)*q.concession)));
  const interchange=round(capture*q.interchange),network=round(capture*q.network),processor=round(capture*q.processor);
  const net=round(capture*margin),charges=net+network+processor+interchange;
  const residual=round(net*share),partner=net-residual;
  const bounty=t&&model==='referral'&&!stopped?round(onboarded*q.activation*q.bounty):0;
  const income=residual+bounty;
  const payouts=round(income*c.service.pools.merchant.payout);
  const largest=Math.min(capture,round(capture*(t?.concentration??0)));
  const adverse=stress?q.stress:1;
  const defaulted=failed?largest:0;
  const disputes=round((capture-defaulted)*q.dispute*adverse);
  const dispute=round(disputes*q.upheld*risk)+round(defaulted*q.severity*risk);
  const fraud=round(capture*q.fraud*risk*adverse);
  const expected=round(risk*adverse*(capture*q.fraud+largest*q.failure*Math.max(0,q.severity-q.withhold)*(1-q.recovery)));
  const withheld=round(capture*q.withhold*risk);
  const covered=Math.min(withheld,round(defaulted*q.withhold*risk)+round(disputes*q.upheld*risk));
  const lots:Lot[]=[];
  let released=0,applied=0,chargebacks=0;
  for(const lot of opening.lots){
    if(held||lot.due>h.month)lots.push(lot);
    else {
      applied+=lot.covered;
      released+=lot.withheld-lot.covered;
      chargebacks+=lot.dispute;
    }
  }
  if(withheld||dispute)lots.push({due:h.month+q.delay,withheld,dispute,covered,defaulted});
  const loss=chargebacks-applied;
  const recovered=held?0:opening.estate;
  const estate=opening.estate-recovered+round(loss*q.recovery);
  const reserve=lots.reduce((v,x)=>v+x.withheld,0);
  // ISO sponsor settles principal. Only its contractual reserve slice
  // is entrusted to the ISO. Own proceeds clear the following month.
  const received=own?capture-charges-withheld:0;
  const paid=held?0:opening.settlement;
  const settlement=opening.settlement+received-paid;
  const restricted=reserve+settlement;
  const finding=!!(held||loss||h.queue||(!h.compliance&&h.stock));
  const monitoring=round((h.stock*q.monitor+(own&&h.fixed?q.pci:0)+h.won*q.review+(finding?q.correction:0))*h.prices);
  const cost=monitoring+fraud+loss;
  const carry:Carry={lots,settlement,estate,held,expires};
  return {input,opening,carry,model,active,locations:h.stock,volume,transactions:round(volume/q.ticket),
    margin,refunds,capture,charges,interchange,network,processor,net,partner,residual,bounty,income,payouts,
    largest,disputes,defaulted,fraud,expected,withheld,applied,chargebacks,loss,recovered,released,
    received,paid,reserve,restricted,monitoring,cost,finding,outstanding:!!(restricted||lots.length||estate||held)};
}

/** Why a desk may not be given this order, by the first thing that stands against it; null where it may. A restart, or a runoff after a reconciliation, signed after it in the same month takes nothing from it. */
export function merchantBar(b:BusinessCase,d:Desk,o:MerchantAction,month:number):string|null{
  const x=d.history.at(-1)?.merchant,t=b.terms.merchant;
  if(!t||!x)return 'It has not closed a month on this agreement yet. Orders for it can be given once it has.';
  if(d.completed!==undefined)return 'It has wound down, and takes no more orders.';
  if(!merchantAction.safeParse(o).success)return NOT_FILLED_IN;
  if(o.action==='transfer')return d.exit===undefined?'Its merchants are handed over only while it winds down. Close it first.':!d.history.at(-1)?.stock?'It has no merchants left to hand over.':
    x.carry.held?'The processor’s last statement is held. Settle it first.':o.counterparty===t.processor?'Its merchants are handed to another company than the processor they have.':null;
  if(o.processor!==t.processor)return 'The agreement is with the card processor that signed it, and with no other.';
  if(o.action==='reconcile')return !x.carry.held?'The processor’s last statement is settled: there is nothing to put right.':o.held!==x.restricted?'The sum does not agree with what the bank’s own records say is held.':null;
  return d.exit!==undefined?'It is winding down, and its agreement is not made longer.':x.carry.held?'The processor’s last statement is held. Settle it first.':o.expires<=Math.max(month,x.carry.expires)?'The agreement has to run longer than it does now.':null;
}
export const badOrder=(b:BusinessCase,d:Desk,o:MerchantAction,month:number)=>merchantBar(b,d,o,month)!==null;

/** The month its agreement with the processor ends in, as the month to be played reads it. One renewed in its last month carries a business at work on; signed earlier, or for one that is stopped, the renewal counts once its month has closed. */
export function processorEnds(b:BusinessCase,d:Desk|undefined,month:number):number{
  const ends=d?.history.at(-1)?.merchant?.carry.expires??b.terms.merchant?.expires??Infinity;
  return b.status==='effective'&&ends===month&&d?.merchant?.action==='renew'?d.merchant.expires:ends;
}
export function merchantResources(c:Catalog,s:GameState,d:Desk,available:number){
  const choices=s.decisions??s.settings;
  const sub=s.entityBooks?.children.find(x=>x.scope===d.id);
  const cap=s.bank.capital;
  const floor=sub?0:Math.ceil(totalDeposits(c,s.bank.ledger.balances)*choices.minimumCashShareOfDeposits);
  const target=choices.capitalTargets;
  const rooms=cap?capitalRoom(cap,target).byTarget:null;
  const room=sub?Math.floor(classTotal(c,sub.ledger.balances,'equity')/target.cet1):
    rooms?Math.min(rooms.leverage,rooms.cet1,rooms.total):0;
  return {cash:available-floor,floor,room,target:target.cet1};
}
export function lockMerchant(c:Catalog,d:Desk,a:Plan,b:BusinessCase,s:GameState,available:number){
  const q=c.config.merchant,x=d.history.at(-1)?.merchant;
  const t=b.terms.merchant,own=t?.model==='own';
  if(interrupted(s, b.id)||x?.carry.held||a.month>=processorEnds(b,d,a.month)){
    a.operational=false;a.room=0;
  }
  const extra=own&&a.fixed?q.pci:0;
  const needed=round((extra+a.opening*q.monitor)*a.prices);
  const team=c.config.service.pools.merchant;
  const resources=merchantResources(c,s,d,available);
  a.resources=resources;
  // Original residual-only mandate has no processing or reserve commitment.
  if(!t)return 0;
  const funds=resources.cash-needed-a.fixed-a.payroll-a.severance-a.termination-
    round((team.step+(a.opening+a.backlog)*team.each)*a.prices);
  if(t&&t.model!=='referral'){
    const weight=own?1+q.delay*q.withhold:q.isoRisk*q.delay*q.withhold;
    const per=team.unit*100/12*weight;
    a.room=Math.min(a.room,Math.max(0,(resources.room+(x?.restricted??0))/per-a.opening));
  }
  if(funds<0)a.funding=false;
  if(a.policy.mode==='delegated'&&t){
    if(!a.funding||s.runs.player.months||x?.finding)a.growth=0;
    a.room=Math.min(a.room,a.growth);
  }
  if(a.policy.mode!=='manual'&&ruleHolds(d.history.at(-1)))a.room=0;
  a.room=Math.max(0,Math.min(a.room,q.maximumGrowth,funds/((q.monitor+q.review+team.each)*a.prices)));
  if(!a.room){a.portable=0;a.transferred=!!d.history.at(-1)?.transferred;}
  if(d.merchant?.action==='transfer'){
    const o=d.merchant;
    if(!interrupted(s, b.id)&&!s.runs.player.months&&!a.backlog&&!d.history.at(-1)?.unpaid&&o.cost<=funds)
      a.handoff={...o,id:d.id,month:a.month};
  }
  return needed+round(a.room*(q.monitor+q.review)*a.prices)+(a.handoff?.cost??0);
}

export function closeMerchant(c:Catalog,s:GameState,d:Desk,b:BusinessCase,h:ServiceClose,input:Input){
  const x=acquiringClose(c.config,b,h,d.history.at(-1)?.merchant?.carry,input);
  h.merchant=x;
  h.gross=x.net+x.bounty;
  h.revenue=x.income;
  h.payout=x.payouts;
  if(x.finding||x.defaulted||x.recovered||input.order||!h.opening&&h.won){
    const message='Merchant '+x.model+', processing '+x.volume+' cents, held '+x.restricted+
      ', loss '+x.loss+', recovery '+x.recovered+(x.carry.held?'. Reconcile processor statement.':'')+
      (input.order?.action==='transfer'?(h.handoff?' Transferred.':' Transfer refused.'):'');
    s.businesses.events.push({id:d.id,month:h.month,message});
    s.changes.push({month:h.month,area:'staffing',mode:input.order?'manual':h.policy.mode,kind:'action',control:'business.'+b.terms.line+'.settlement',to:message,unit:'text'});
    if(x.finding)s.alerts.push({month:h.month,kind:'organization',severity:'red',policy:message});
  }
  delete d.merchant;
}

export function riskInput(c:BankConfig,d:Desk,b:BusinessCase,incident:boolean,stress:boolean,rng:Rng|null):Input{
  if(d.completed!==undefined)return {order:null,interrupted:false,failed:false,provider:false,stress,runoff:true};
  const q=c.merchant;
  const live=!!b.terms.merchant&&(d.exit===undefined||!!d.history.at(-1)?.stock||!!d.history.at(-1)?.merchant?.outstanding);
  const provider=live&&!d.history.at(-1)?.merchant?.carry.held&&!!rng&&rng.uniform()<q.provider;
  return {order:d.merchant??null,interrupted:live&&incident,provider,stress,runoff:d.exit!==undefined,
    failed:!!b.terms.merchant&&!!rng&&rng.uniform()<q.failure*(stress?q.stress:1)};
}

export function heldByBank(book:Services|undefined,m:number){
  let amount=0;
  for(const d of book?.desks??[])if(d.bank&&d.pool==='merchant')
    amount+=d.history.findLast(h=>h.month===m)?.merchant?.restricted??0;
  return amount;
}

// Prior-close leads compete at the ordinary commercial price. Realized
// links are a subset of new DDA wins. Never create a second deposit.
export function merchantAppeal(c:Catalog,s:GameState){
  let leads=0;
  for(const d of s.entityBooks?.services?.desks??[]){
    const h=d.history.at(-1);
    if(h?.resources&&s.businesses.cases.find(b=>b.id===d.id)?.terms.merchant&&h.merchant&&h.authority&&h.merchant.active)leads+=Math.max(0,h.won-h.cross)*c.config.merchant.crossSell;
  }
  return Math.min(1,leads)*c.config.merchant.appeal;
}

export function linkAccounts(c:Catalog,s:GameState,inflow:ArrayLike<number>){
  const desks=s.entityBooks?.services?.desks;
  if(!desks?.some(d=>d.pool==='merchant'))return;
  const i=c.deposits.findIndex(p=>p.id==='dda_business'),j=c.depositSegments.findIndex(p=>p.id==='commercial');
  const book=s.bank.deposits;
  let cash=Math.min(Math.round(Number(inflow[i*c.depositSegments.length+j])),Number(book.inflow[i]),Number(book.segmentBalance[i*c.depositSegments.length+j]));
  const ticket=Number(c.depositSegments[j]?.averageBalance)*100;
  for(const d of desks){
    const h=d.history.at(-1),prior=d.history.at(-2);
    if(!h?.merchant||!prior?.merchant||!s.businesses.cases.find(b=>b.id===d.id)?.terms.merchant)continue;
    const unit=ticket*h.prices;
    const leads=prior.authority&&prior.merchant.active?Math.max(0,prior.won-prior.cross)*c.config.merchant.crossSell:0;
    const balance=Math.min(cash,Math.floor(Math.min(leads,Math.max(0,h.stock-h.attached))*unit));
    h.merchantLinks={leads,accounts:balance/unit,balance,unit};
    cash-=balance;
    h.attached+=balance/unit;
  }
}
