import { interrupted } from '../shocks/interrupted';
import {hashString,hex64} from '../core/hash';
import type {lock} from './clearing';
import {capitalRoom} from '../bank/capital';
import {totalDeposits} from '../bank/measures';
import {decisionsOf} from '../game/month/parts';
import {monthIndex} from '../core/ids';
import {COMPLIANCE_PROGRAMS, programAction,type BusinessCase,type ProgramAction,type kinds} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import {interchangePerPurchase} from '../bank/fees';
import {brokeredAllowed} from '../bank/wholesale';
import {waiverHeld} from '../game/applications';
import type {GameState} from '../game/state';
import type {EngineParts,MonthWork} from '../game/month/parts';
import type {Rng} from '../core/rng';
import type {Desk,Plan,ServiceClose} from './service';
import {z} from 'zod';

type Kind=typeof kinds[number];
interface Offer {
 id:number; partner:number; employer:number|null; county:number; kind:Kind;
 placement:'direct'|'exclusive'|'multiBankAuthority'; expires:number; ceiling:number; minimum:number; brokered:boolean;
}
interface Program extends Offer {
 fee:number; share:number; agency:boolean; records:boolean; linked:number|null;
 signed:number; end:number; failed:boolean; held:boolean; leaving:boolean;
 // Owners are disjoint intervals [first,next) within desk / program.
 first:number; next:number; registered:number; funded:number; active:number;
 balance:number; uninsured:number; pending:number;
}
const count=z.int().nonnegative(), unit=z.number().min(0).max(1);
const inputSchema=z.strictObject({
 free:z.int(),cash:z.int(),leverage:z.int(),depositRoom:count,month:count, counties:count, room:count, exit:z.boolean(), stopped:z.boolean(), interrupted:z.boolean(),
 permitted:z.boolean(), coverage:z.boolean(), rate:unit, adverse:unit, efficiency:unit,
 capacity:count, portable:count, digital:count,disclosure:count, search:z.number().positive(), prices:z.number().positive(),
 bid:programAction.nullable(), shocks:z.array(unit), available:z.array(count), reserve:z.array(count), footprint:count, quote:count
});
type Input=z.infer<typeof inputSchema>;
interface Book {offer:Offer|null; programs:Program[]}
// Spread invitations across the national county list. Each invitation
// represents one employer or one distributor's local rollout.
function territory(month:number,counties:number){
 return counties?Math.floor(month/3)*1009%counties:0;
}
const empty=():Book=>({offer:null,programs:[]});
export function productOf(line:string){return line==='hsa_custodian'?'hsa':'baas_program';}
/** Why an order for one of a desk's programs would not be taken; null where it would. */
export function programBar(book:Book|undefined,o:ProgramAction,month:number,exit:boolean):string|null{
 const p=book?.programs.find(p=>p.id===o.id);
 if(o.action==='decline'||o.action==='bid')return exit?'The business is winding down and answers no new program.':
   book?.offer?.id!==o.id||book.offer.expires<=month?'The program no longer waits for an answer.':null;
 if(!p)return 'The bank no longer carries that program.';
 switch(o.action){
  case 'renew':return exit?'The business is winding down and renews no program.':p.failed?'The company behind the program has failed.':
   p.held?'Its records and the bank’s differ. Check them first.':p.leaving?'The program is ending and cannot be renewed.':
   month!==p.end?'A program can be renewed only in the month it ends.':null;
  case 'verify':return !p.held?'Its records agree with the bank’s: there is nothing to check.':
   o.statement!==p.balance||o.owners!==p.registered?'The balance or the number of owners does not agree with the bank’s own records.':null;
  case 'failure':return p.failed?'The company behind the program has failed already.':null;
  case 'discrepancy':return p.held?'Its records are in doubt already.':null;
  case 'transfer':return !exit?'A program is handed over only while the business winds down. Close it first.':p.held?'Its records and the bank’s differ. Check them first.':null;
  default:return p.leaving?'The program is ending already.':null;
 }
}
export const invalidAction=(book:Book|undefined,o:ProgramAction,month:number,exit:boolean)=>programBar(book,o,month,exit)!==null;

/** The same of a desk as it stands in the game: whether it is open to any order, then to this one. */
export function conflictBar(s:GameState,d:Desk,o:ProgramAction):string|null{
 const b=s.businesses.cases.find(x=>x.id===d.id);
 if(d.pool!=='programs')return 'The bank has no such business set up.';
 if(d.completed!==undefined)return 'It has wound down for good.';
 if(['bid','renew'].includes(o.action)&&(b?.status!=='effective'||!!b.pending))return 'It is not at work, or is to be closed or started again this month.';
 return programBar(d.history.at(-1)?.program?.book,o,s.meta.monthIndex,d.exit!==undefined);
}
export const conflict=(s:GameState,d:Desk,o:ProgramAction)=>conflictBar(s,d,o)!==null;

export function coverage(limit:number,unitBalance:number,funded:number,verified:boolean,linked:number|null){
 return verified&&linked!==null?Math.min(unitBalance,Math.max(0,limit-linked))*funded:0;
}

// Each quarter one finite roster slot solicits a bank. A lost bid stays
// with outside providers. No renewal, release or approval by policy.
export function reconcile(c:Catalog,b:BusinessCase,prior:Book,x:Input){
 const q=c.config.baas, t=b.terms.platform;
 if(!t)throw Error('Missing platform');
 const book=structuredClone(prior), o=x.bid, m=x.month;
 let result='', reviewed=0,won=0,lost=0,asked=0,moved=0,transferred=0,loads=0,redemptions=0,
   payments=0,transactions=0,withdrawn=0,fled=0,fees=0,distribution=0,alerts=0;
 let room=x.room, capacity=x.capacity,remaining=x.depositRoom;
 const eligible=!x.stopped&&!x.exit&&!x.interrupted;
 const can=(p:Offer)=>eligible&&(!p.brokered||x.permitted);
 const accept=(p:Offer,fee:number,share:number)=>can(p)&&fee<=p.ceiling&&share>=p.minimum;
 if(o&&invalidAction(prior,o,m,x.exit))throw Error('Invalid program instruction');
 if(book.offer&&(o?.action==='bid'||o?.action==='decline')){
   const a=book.offer;
   if(o.action==='bid'){
     reviewed++;
     if(accept(a,o.fee,o.share)&&book.programs.length<t.maximum){
       book.programs.push({...a,fee:o.fee,share:o.share,agency:o.agency,records:o.records,linked:o.linked,
         signed:m,end:m+q.term,failed:false,held:false,leaving:false,first:1,next:1,
         registered:0,funded:0,active:0,balance:0,uninsured:0,pending:0});
       result='Approved. Onboarding';
     }else result='Bid refused';
   }else result='Declined';
   book.offer=null;
 }
 let bidders=book.programs.filter(p=>!p.leaving&&m>p.signed).length;
 const tape=book.programs.map((p,i)=>{
   const before=p.balance, old=p.registered, priorFunded=p.funded;
   const order=o?.id===p.id?o:null, spec=q.ticket[p.kind];
   const shock=x.shocks[i]??1;
   if(order?.action==='verify'&&!x.interrupted){
     p.held=false;p.records=true;p.linked=order.linked;result='Independent records verified';
   }else if(order?.action==='failure'||(!p.failed&&shock<q.failure)){
     p.failed=true;p.held=true;p.leaving=true;alerts++;result='Provider failed. Verify owner file';
   }else if(order?.action==='discrepancy'||(!p.held&&shock<q.failure+q.fraud)){
     p.held=true;p.records=false;alerts++;result='Records differ. Settlement held';
   }
   if(order?.action==='renew'){
     reviewed++;
     if(!p.held&&accept(p,order.fee,order.share)){
       p.end=m+q.term;p.fee=order.fee;p.share=order.share;result='Renewed';
     }else result='Renewal refused';
   }
   const transfer=order?.action==='transfer'&&!p.held&&!x.interrupted;
   p.leaving ||= x.exit||p.end<=m||order?.action==='terminate'||order?.action==='withdrawal';
   const block=p.held||x.interrupted;
   const force=transfer||p.failed||order?.action==='withdrawal';
   const over=p.balance?p.uninsured/p.balance:0;
   const flight=Math.ceil(priorFunded*x.rate*(over+(1-over)*c.config.runs.run.insuredShare));
   // A held instruction is a subset of deposits. A run and an exit can
   // demand the same dollars but can never redeem those dollars twice.
   const exits=Math.min(old,Math.max(p.pending,flight,Math.ceil(old*(force?1:p.leaving?q.withdraw:q.churn))));
   p.pending=block?exits:0;
   const closed=block?0:exits;
   const paid=Math.min(priorFunded,closed)*spec.balance;
   p.first+=closed;p.registered-=closed;p.funded-=Math.min(priorFunded,closed);
   lost+=closed;withdrawn+=paid;fled+=Math.min(paid,flight*spec.balance);
   if(transfer){transferred+=paid;result='Transfer settled';}
   const open=can(p)&&!block&&!p.leaving&&!x.rate&&m>p.signed;
   const leads=open?Math.floor((q.contacts+(x.digital-x.disclosure)/q.cac/x.search/Math.max(1,book.programs.length))*x.adverse*
     x.efficiency*c.config.service.pricing.standard/(c.config.service.outsideWeight+c.config.service.pricing.standard)*
     q.fees.standard/Math.max(x.quote,p.fee)):0;
   const portable=open?Math.max(0,x.portable-moved):0;
   const supply=Math.min(x.available[i]??0,Math.floor(remaining/spec.balance));
   // Assign space even to unfunded registrations, then activate last
   // month's registrations. Stock units and fee units never coincide by fiat.
   const allocation=Math.ceil(room/Math.max(1,bidders));
   if(!p.leaving&&m>p.signed)bidders--;
   const added=Math.min(leads+portable,allocation,Math.max(0,supply-(p.registered-p.funded)));
   moved+=Math.min(portable,added);asked+=leads+portable;won+=added;room-=added;
   const funded=open?Math.min(supply,Math.max(0,Math.floor(p.registered*q.funded)-p.funded)):0;
   remaining-=funded*spec.balance;
   p.registered+=added;p.next+=added;p.funded+=funded;
   p.active=open?Math.min(capacity,Math.floor(p.funded*q.active*x.adverse)):0;
   capacity-=p.active;
   p.balance=p.funded*spec.balance;
   const verified=!p.held&&p.records&&(p.kind==='hsa'||p.agency);
   p.uninsured=p.balance-coverage(q.insurance,spec.balance,p.funded,verified,p.linked);
   const items=p.active*spec.purchases;
   const load=p.active*spec.load, spend=Math.min(load,Math.round(items*c.config.fees.interchange.averageTicket*100*x.prices));
   const revenue=p.active*p.fee;
   fees+=revenue;distribution+=Math.round(revenue*p.share);
   transactions+=items;payments+=spend;loads+=load+funded*spec.balance;redemptions+=load-spend;
   return {id:p.id,county:p.county,residual:(x.reserve[i]??0)+paid-funded*spec.balance,before,old,added,closed,paid,load,spend,redemption:load-spend,
     initial:funded*spec.balance,ending:p.balance,fees:revenue,items};
 });
 book.programs=book.programs.filter(p=>p.registered||(!p.leaving&&m<p.end)||p.held);
 if(book.offer&&book.offer.expires<=m)book.offer=null;
 if(x.exit)book.offer=null;
 if(eligible&&m%3===0&&x.counties){
   const quarter=m/3, partner=quarter%q.partners+1;
   const kind:Kind=b.terms.line==='hsa_custodian'?'hsa':b.terms.line==='prepaid_payroll'?
    quarter%2?'payroll':'prepaid':quarter%3===0?'wallet':quarter%3===1?'prepaid':'payroll';
   // W8 roster alternates exclusive fintech agreements with
   // agreements giving the intermediary control across multiple banks.
   const placement=b.terms.line!=='baas_sponsor'?'direct':partner%2?'multiBankAuthority':'exclusive';
   if(!book.programs.some(p=>p.partner===partner))book.offer={
    id:quarter+1,partner,kind,placement,county:territory(m,x.counties),employer:kind==='payroll'||kind==='hsa'?partner:null,
    expires:m+3,ceiling:quarter%2?q.fees.standard:q.fees.premium,minimum:q.share,
    brokered:placement==='multiBankAuthority'};
 }
 const total=(k:'registered'|'active'|'funded'|'balance'|'uninsured')=>book.programs.reduce((v,p)=>v+p[k],0);
 const balance=total('balance'),stock=total('registered'),active=total('active'),uninsured=total('uninsured');
 const brokered=book.programs.reduce((v,p)=>v+(p.brokered?p.balance:0),0);
 const largest=Math.max(0,...book.programs.map(p=>p.balance));
 const interchange=Math.round(transactions*interchangePerPurchase(c,x.coverage,x.prices)*100);
 const gross=fees+interchange,processor=b.terms.route.mode==='partner'?Math.round((gross-distribution)*(1-b.terms.route.bankShare)):0;
 const network=Math.round(transactions*c.config.fees.interchange.costPerPurchase*100*x.prices);
 const fraud=Math.round(payments*c.config.fees.interchange.fraudLossShare);
 const monitoring=Math.round((reviewed*q.review+stock*q.monitor*(t.heightened?q.workload:1))*x.prices);
 return {input:x,inputCheck:hex64(hashString(JSON.stringify(x))),book,tape,result,won,lost,asked,moved,transferred,stock,funded:total('funded'),active,balance,
   uninsured,insured:balance-uninsured,brokered,largest,loads,withdrawn,fled,payments,redemptions,transactions,
   fees,interchange,gross,distribution,processor,network,fraud,monitoring,alerts,
   cost:monitoring+distribution+processor+network+fraud+x.digital};
}
export type ProgramClose=ReturnType<typeof reconcile>&{interest:number;paidInterest:number;due:number};

export function lockProgram(c:Catalog,s:GameState,d:Desk,a:Plan,available:number){
 const q=c.config.baas, prior=d.history.at(-1)?.program;
 const controls=Math.min(...['bsaAml','thirdParty'].map(k=>Number(s.compliance.strength[COMPLIANCE_PROGRAMS.indexOf(k as 'bsaAml'|'thirdParty')])));
 const provision=Math.round((a.opening*q.monitor*q.workload+(d.order?q.review:0))*a.prices);
 const chosen=decisionsOf(s),cap=s.bank.capital;
 const floor=Math.ceil(totalDeposits(c,s.bank.ledger.balances)*chosen.minimumCashShareOfDeposits);
 const leverage=Math.floor(cap?capitalRoom(cap,chosen.capitalTargets).byTarget.leverage:0);
 const team=c.config.service.pools.programs;
 const left=available-a.payroll-a.severance-a.fixed-provision-floor-Math.ceil(a.prices*(team.step+a.opening*team.each));
 if(left<0)a.funding=false;
 if(controls<c.config.service.compliance||prior?.book.programs.some(p=>p.held))a.operational=false;
 const digital=prior?.book.programs.some(p=>!p.leaving)&&a.authority&&a.operational&&a.staffing&&a.funding&&!s.runs.player.rate&&
   (a.policy.mode!=='delegated'||a.growth>0)?Math.min(d.digital??0,Math.floor(Math.max(0,left))):0;
 a.room=a.operational&&a.funding?Math.floor(Math.min(a.room,(left-digital)/((q.monitor*q.workload+c.config.service.pools.programs.each)*a.prices))):0;
 return {free:Math.floor(available-floor),cash:Math.floor(left-digital),leverage,digital,reserve:provision+digital,efficiency:Math.min(1,controls)};
}

export function clearPrograms(parts:EngineParts,s:GameState,work:MonthWork,plans:ReturnType<typeof lock>,remaining:number,rng:Rng|null){
 const {catalog:c,markets:model}=parts, q=c.config.baas, markets=s.markets;
 const S=c.marketSegments;
 if(markets)markets.programs=new Float64Array(markets.segments.length);
 for(const {d,b,a,last,platform} of plans){
   if(!platform||d.completed!==undefined)continue;
   const prior=last?.program?.book??empty(), product=productOf(b.terms.line);
   const segment=c.depositSegments.findIndex(v=>v.id===(product==='hsa'?'consumerSavings':'consumerTransaction'));
   const counties=model?.counties??last?.program?.input.counties??0;
   const accounts=[...prior.programs,...(prior.offer?[prior.offer]:[])];
   // On forecast packets only the last measured residual is portable.
   // Keep it by territory, consume it once and return settled exits.
   function residual(county:number){
     if(!markets||!model){
       const rows=last?.program?.tape.filter(r=>r.county===county);
       if(rows?.length)return rows.reduce((n,r)=>n+r.residual,0);
       return prior.offer?.county===county?last?.program?.input.footprint??0:0;
     }
     let total=0;
     for(let j=Number(model.countyStart[county]);j<Number(model.countyStart[county+1]);j++)
       total+=Number(markets.deposits[j*S+segment]);
     return Math.floor(total*100);
   }
   const reserve=accounts.map(p=>Math.floor(residual(p.county)/accounts.filter(v=>v.county===p.county).length));
   const available=accounts.map((p,i)=>Math.floor(Number(reserve[i])/q.ticket[p.kind].balance));
   const active=prior.programs.filter(p=>!p.leaving);
   const search=work.marketing.programPrices?.get(d.id)??last?.program?.input.search??1;
   const coverage=s.bank.fees.covered, rule=c.config.fees.interchange.covered;
   const depositRoom=Math.max(0,Math.floor(Math.min(remaining,platform.leverage)));
   const input:Input={
     reserve,footprint:a.month%3===0&&counties?residual(territory(a.month,counties)):0,
     free:platform.free,cash:platform.cash,leverage:platform.leverage,depositRoom,
     month:a.month,counties,room:a.room,exit:d.exit!==undefined,
     stopped:!a.authority||!a.funding||!a.operational||!a.staffing||!depositRoom,
     interrupted:interrupted(s, d.id),permitted:brokeredAllowed(c,s.bank.capital,waiverHeld(s,a.month)),
     coverage:parts.calendar.monthOfYear(monthIndex(a.month))===rule.fromMonthOfYear?s.bank.fees.yearEndAssets>=rule.fromAssets*100:coverage,
     rate:s.runs.player.rate,adverse:Math.max(0,Math.min(1,work.cycle.demandMultiple)),
     efficiency:platform.efficiency,capacity:Math.max(0,Math.floor(a.limit-a.backlog)),portable:Math.floor(a.portable),
     digital:platform.digital,disclosure:work.marketing.campaigns?.find(v=>v.id===d.id)?.disclosure??0,search,prices:a.prices,bid:d.order??null,available,
     shocks:prior.programs.map(()=>rng?.uniform()??1),quote:q.fees[a.price]
   };
   const r=reconcile(c,b,prior,input);
   if(markets&&model&&markets.programs)for(const row of r.tape){
     const at=row.county*S+segment;
     const from=Number(model.countyStart[row.county]),to=Number(model.countyStart[row.county+1]);
     let cash=0;
     for(let j=from;j<to;j++)cash+=Number(markets.deposits[j*S+segment]);
     const change=(row.ending-row.before)/100;
     if(change>cash+1e-6)throw Error('Program exceeds county deposits');
     // Net only across owners of the same program. Preserve rival shares.
     for(let j=from;j<to;j++){
       const cell=j*S+segment;
       markets.deposits[cell]=cash?Number(markets.deposits[cell])*Math.max(0,cash-change)/cash:j===from?-change:0;
     }
     markets.programs[at]=Number(markets.programs[at])+row.ending;
     markets.segments[at]=Number(markets.segments[at])+row.before/100;
   }
   const used=r.tape.reduce((n,row)=>n+row.initial,0);
   remaining-=used;
   work.hold.borrowRoom=Math.min(work.hold.borrowRoom,Math.max(0,remaining));
   const paidInterest=input.interrupted||r.book.programs.some(p=>p.held)?0:last?.program?.due??0;
   const close={...r,interest:0,paidInterest,due:(last?.program?.due??0)-paidInterest};
   (work.programs??=new Map()).set(d.id,close);
   if(r.input.bid||r.input.digital!==last?.program?.input.digital){
     s.changes.push({month:a.month,area:'staffing',mode:r.input.bid?'manual':a.policy.mode,kind:'action',
       control:'business.'+b.terms.line+'.program',to:(r.input.bid?.action??'search')+' '+r.result+', digital cents '+r.input.digital,unit:'text'});
   }
   if(r.result||r.alerts||active.length!==r.book.programs.length||r.book.offer?.id!==prior.offer?.id){
     const message=b.terms.line+' '+(r.result||'Quarterly offer update')+'. '+r.stock+' registrations, '+r.active+' active.';
     s.businesses.events.push({id:d.id,month:a.month,message});
     if(r.alerts)s.alerts.push({month:a.month,kind:'organization',severity:'red',policy:message});
   }
   delete d.order;
 }
}

export function placeProgram(c:Catalog,s:GameState,work:MonthWork,b:BusinessCase,x:ProgramClose){
 const book=s.bank.deposits,id=productOf(b.terms.line),i=c.deposits.findIndex(p=>p.id===id);
 const cell=i*c.depositSegments.length+c.depositSegments.findIndex(seg=>seg.id===(id==='hsa'?'consumerSavings':'consumerTransaction'));
 const plan=work.depositPlan;
 if(plan.inflow[cell]||plan.outflow[cell]||Number(book.balance[i])+x.loads-x.withdrawn-x.payments-x.redemptions!==x.balance)
   throw Error('Unreconciled program flow');
 plan.inflow[cell]=x.loads;
 plan.outflow[cell]=x.withdrawn+x.payments+x.redemptions;
 (book.programs??={})[id]={uninsured:x.uninsured,brokered:x.brokered,largest:x.largest,largestUninsured:x.book.programs.find(p=>p.balance===x.largest)?.uninsured??0,accounts:x.stock,paid:x.paidInterest};

 if(x.fled){
   const own=s.runs.player;
   own.fled+=x.fled;own.fledInRun+=x.fled;
   const alert=s.alerts.findLast(v=>v.month===x.input.month&&v.kind==='depositRun');
   if(alert)Object.assign(alert,{amount:own.fled});
 }
}

export function closePrograms(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.services?.desks??[]){
   const h=d.history.at(-1),x=h?.program;
   if(!x||d.completed!==undefined)continue;
   const id=productOf(s.businesses.cases.find(b=>b.id===d.id)?.terms.line??'');
   const i=c.deposits.findIndex(p=>p.id===id);
   x.interest=Number(s.bank.deposits.interest[i]);
   x.due+=x.interest;
   const breaches=x.alerts+Number(!!h?.queue||x.book.programs.some(p=>p.held));
   if(breaches)for(const key of ['bsaAml','thirdParty'] as const){
     const at=COMPLIANCE_PROGRAMS.indexOf(key);
     s.incidents.hits[at]=Number(s.incidents.hits[at])+breaches;
   }
 }
}
export function invalidProgram(c:Catalog,b:BusinessCase,h:ServiceClose,prev:typeof h|undefined,packet:boolean){
 const x=h.program;
 if(!x)return !!b.terms.platform&&!!prev?.program?.stock;
 if(!b.terms.platform||!inputSchema.safeParse(x.input).success||x.input.month!==h.month||
    x.input.disclosure>x.input.digital||x.input.room!==h.room||x.input.prices!==h.prices||x.input.quote!==c.config.baas.fees[h.price]||
    x.stock!==h.stock||x.won!==h.won||x.lost!==h.lost||x.gross!==h.gross||h.revenue!==h.gross||
    x.active>h.served||![x.interest,x.paidInterest,x.due].every(v=>Number.isSafeInteger(v)&&v>=0))return true;
 if(hex64(hashString(JSON.stringify(x.input)))!==x.inputCheck||
    new Set(x.book.programs.map(p=>p.id)).size!==x.book.programs.length||
    new Set(x.book.programs.map(p=>p.partner)).size!==x.book.programs.length||
    x.book.programs.some(p=>p.next-p.first!==p.registered||p.funded>p.registered||p.active>p.funded||
      p.balance!==p.funded*c.config.baas.ticket[p.kind].balance||p.county>=x.input.counties)||
    x.tape.some(r=>r.residual<0||r.ending!==r.before+r.initial+r.load-r.spend-r.redemption-r.paid))return true;
 if(!prev&&packet)return false;
 const before=prev?.program;
 if(x.paidInterest!==(x.input.interrupted||x.book.programs.some(p=>p.held)?0:before?.due??0)||x.due!==(before?.due??0)+x.interest-x.paidInterest)return true;
 try{
   return JSON.stringify(x)!==JSON.stringify({...reconcile(c,b,before?.book??empty(),x.input),interest:x.interest,paidInterest:x.paidInterest,due:x.due});
 }catch{return true;}
}
