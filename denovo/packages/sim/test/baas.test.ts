import { expect,it } from 'vitest';
import fc from 'fast-check';
import { bankConfig, baasSchema, businessCommandSchema, programAction, DECISION_AREAS } from '@denovo/config';
import { competing,engine,opening,order,bid,play,sign,desk,row,terms } from '../bin/baas';
import { coverage,reconcile } from '../src/businesses/baas';
import { consensusPath,delegationDigest,type GameState } from '../src/index';
import { entriesBetween,post,credit,debit } from '../src/accounting/ledger';
import { cents } from '../src/core/money';
import { postMortemView } from '../src/game/failure-views';
import { brokeredPosition } from '../src/bank/wholesale';
import { leafOf } from '../src/accounting/coa';
const c=engine.catalog;
function need<T>(value:T|undefined|null){
 if(value===undefined||value===null)throw Error('Missing program');
 return value;
}
const current=(s:GameState)=>need(row(s)?.program);
const first=(s:GameState)=>need(current(s).book.programs[0]);
const saves=new Map<string,ReturnType<typeof engine.save>>();
function active(line=terms.line){
 const saved=saves.get(line);
 if(saved)return engine.load(saved);
 const s=opening({...terms,line});
 play(s,4);
 order(s,bid(need(current(s).book.offer).id),1,45000);
 play(s,3);
 saves.set(line,engine.save(s));
 return engine.load(need(saves.get(line)));
}
it('requires the sponsor program and a reviewed, whole-cent bid within Appendix B',()=>{
 expect(baasSchema.safeParse({...bankConfig.baas,unknown:true}).success).toBe(false);
 expect(businessCommandSchema.safeParse({month:1,id:1,action:'launch',terms:{...terms,platform:{...terms.platform,heightened:false}}}).success).toBe(false);
 for(const fee of [49,50.1,201])expect(programAction.safeParse({...bid(1),fee}).success).toBe(false);
 expect(programAction.safeParse({...bid(1),reviewed:false}).success).toBe(false);
});
it('aggregates same-category balances to the last cent only on supported files',()=>{
 fc.assert(fc.property(fc.integer({min:0,max:30000000}),fc.integer({min:0,max:10000}),(held,n)=>{
   const cap=25000000;
   expect(coverage(cap,50000,n,true,held)).toBe(n*(Math.min(held+50000,cap)-Math.min(held,cap)));
   expect(coverage(cap,50000,n,false,held)).toBe(0);
 }));
 expect(coverage(25000000,50000,2,true,24999999)).toBe(2);
 expect(coverage(25000000,50000,2,true,null)).toBe(0);
});
it('rebuilds gross loading, redemptions, card clearing and revenue from journal dimensions',()=>{
 const s=active(),x=current(s);
 expect(first(s)).toMatchObject({kind:'payroll',registered:3964,funded:1669,active:1168,balance:125175000});
 expect(x).toMatchObject({fees:146000,distribution:36500,loads:417175000,transactions:9344,uninsured:0,brokered:0});
 expect(x.input.search).toBeGreaterThan(1);
 expect(x.input.disclosure).toBe(x.input.digital-Math.floor(45000/1.02));
 const rows=entriesBetween(s.bank.ledger,18,18).flatMap(e=>e.lines);
 function amount(code:string,desk:boolean){
  return rows.filter(l=>l.account===leafOf(c.chart,code)&&(desk?l.dims?.line==='business.1':l.dims?.product==='baas_program')).reduce((v,l)=>v+l.amount,0);
 }
 expect(amount('2110',false)).toBe(-125175000);
 expect(amount('7190',true)).toBe(-146000);
 expect(amount('7120',true)).toBe(-Math.round(9344*52*x.input.prices));
 expect(amount(c.roles.cash,false)).toBe(125175000);
 expect(x.payments+x.redemptions).toBe(292000000);
 expect(s.markets?.programs?.reduce((v,n)=>v+n,0)).toBe(x.balance);
 expect(engine.businesses(s).cases[0]?.program?.recommended).toBe(false);
});
it('retains a discrepancy through failure, rejects unverifiable release and returns principal exactly once',()=>{
 const s=active(),p=first(s),id=p.id;
 order(s,{action:'failure',id});play(s);
 expect(first(s)).toMatchObject({balance:p.balance,active:0,held:true,failed:true,uninsured:p.balance});
 const verify={action:'verify',id,statement:p.balance,owners:p.registered,linked:0,independent:true} as const;
 expect(()=>order(s,{...verify,statement:p.balance-1})).toThrow();
 sign(s,{business:{id:1,month:20,action:'runoff'}});play(s,2);
 expect(current(s).balance).toBe(p.balance);
 order(s,verify);play(s);
 expect(current(s).withdrawn).toBe(p.balance);
 play(s,5);
 expect(desk(s)?.completed).toBeDefined();
 engine.load(engine.save(s));
});
it('blocks unsupported insurance, separates broker status and stresses a run with a withdrawal',()=>{
 const s=active();
 order(s,{...bid(7),records:false} as ReturnType<typeof bid>);play(s,3);
 const x=current(s),p=need(x.book.programs[1]);
 expect(p.brokered).toBe(true);expect(p.balance).toBeGreaterThan(0);expect(p.uninsured).toBe(p.balance);
 expect(brokeredPosition(c,s.bank).brokered).toBeGreaterThanOrEqual(p.balance);
 const input={...x.input,month:22,rate:1,bid:{action:'withdrawal' as const,id:p.id},shocks:[1,1]};
 const result=reconcile(c,need(s.businesses.cases[0]),x.book,input);
 expect(result.fled).toBe(result.withdrawn);
 expect(result.withdrawn).toBeLessThanOrEqual(x.balance);
 const held=reconcile(c,need(s.businesses.cases[0]),x.book,{...input,interrupted:true});
 expect(held.balance).toBe(x.balance);expect(held.active).toBe(0);
});
it('traces HSA savings accrual, payout and final interest through runoff',()=>{
 const s=active('hsa_custodian'),x=current(s);
 expect(s.businesses.cases[0]).toMatchObject({earliest:4,reviews:[]});
 expect(x.interest).toBeGreaterThan(0);expect(x.interchange).toBe(0);
 sign(s,{modes:{depositPricing:'manual'},depositRates:{hsa:0.012}});play(s);
 expect(current(s).paidInterest).toBe(x.interest);
 expect(current(s).interest).toBe(Math.round((x.balance+current(s).balance)/2000));
 play(s,3);sign(s,{business:{id:1,month:23,action:'runoff'}});play(s);
 order(s,{id:first(s).id,action:'transfer',successor:'receiving-bank',consent:true});play(s);
 expect(current(s).transferred).toBeGreaterThan(0);expect(current(s).due).toBeGreaterThan(0);
 expect(desk(s)?.completed).toBeUndefined();play(s,5);
 expect(desk(s)?.completed).toBeDefined();engine.load(engine.save(s));
});
it('replays signed orders once, bounds worker history and isolates modes and previews',()=>{
 const s=active();sign(s,{modes:{staffing:"manual"}});play(s);sign(s,{style:"chair"});play(s);
 expect(row(s)?.policy.mode).toBe('delegated');
 expect(delegationDigest(s).some(x=>x.control==='business.baas_sponsor.service')).toBe(true);
 sign(s,{modes:Object.fromEntries(DECISION_AREAS.map(k=>[k,'policy']))});play(s);
 expect(row(s)?.policy.mode).toBe('policy');
 const service={month:22,lines:[{id:1,policy:{...bankConfig.service.defaults,producers:0},program:{action:'discrepancy' as const,id:first(s).id}}]};
 const hash=engine.hash(s),preview=engine.previewService(s,service,{months:2});
 expect(engine.hash(s)).toBe(hash);sign(s,{service});expect(engine.submitDecisions(s,{service}).ok).toBe(false);
 const copy=engine.load(engine.save(s));
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(copy)),{months:2})).toEqual(preview.forecast);
 play(copy);play(s);expect(engine.hash(copy)).toBe(engine.hash(s));expect(row(s)?.queue).toBeGreaterThan(0);
});
it('rejects corrupt subledger, fee, classification, county or settlement records',()=>{
 for(const bad of [(s:GameState)=>{current(s).input.cash++;},(s:GameState)=>{first(s).next++;},(s:GameState)=>{current(s).fees++;},
 (s:GameState)=>{need(s.bank.deposits.programs?.baas_program).brokered++;},
 (s:GameState)=>{need(s.markets?.programs)[0]=10;},
 (s:GameState)=>{current(s).tape.push(need(current(s).tape[0]));}]){
   const s=active();bad(s);expect(()=>engine.load(engine.save(s))).toThrow();
 }
});
it('separates bank failure from a failed processor',()=>{
 const s=active(),amount=cents(100000000000);
 post(c.chart,s.bank.ledger,{period:19,phase:'opex',source:'test.loss',lines:[debit('8390',amount),credit(c.roles.cash,amount)]});
 play(s);expect(s.failure).toBeTruthy();
 expect(postMortemView(c,s)?.programs?.[0]?.deposits).toBe(current(s).balance/100);
 expect(first(s).failed).toBe(false);
});
it('keeps the live book across a forced path, a long history and a bounded forecast',()=>{
 const s=active();order(s,bid(7));play(s,2);
 engine.playAlong(s,consensusPath(need(s.macro).outlook),1);
 expect(current(s).input.shocks.every(v=>v===1)).toBe(true);
 play(s,35);
 const packet=engine.loadForecast(engine.forecastPacket(s));
 expect(need(desk(packet)).history.length).toBeLessThan(need(desk(s)).history.length);
 expect(engine.forecast(packet,{months:2})).toEqual(engine.forecast(s,{months:2}));
 engine.load(engine.save(s));
});

it.each(['partner','liftout'] as const)('installs %s specialists and reconciles signed processor compensation',mode=>{
 const route=mode==='partner'?{mode,counterparty:'platform',bankShare:0.7,setupCents:10000}:
 {mode,producers:1,rampMonths:1,signingCents:10000,guaranteesCents:20000,portableClients:100,disputeRisk:0.2,attrition:0.25};
 const s=opening({...terms,route});play(s,4);
 expect(s.businesses.cases[0]?.earliest).toBe(mode==='partner'?6:9);
 order(s,bid(need(current(s).book.offer).id));play(s,4);
 const x=current(s);
 expect(x.active).toBeGreaterThan(0);
 if(mode==='partner')expect(x.processor).toBe(Math.round((x.gross-x.distribution)*(1-0.7)));
 else expect(desk(s)?.history.reduce((n,h)=>n+h.moved,0)).toBe(60);
 engine.load(engine.save(s));
});
it('keeps proposals unfunded, permits provider refusal and requires explicit restart',()=>{
 const buy=opening({...terms,route:{mode:'buy',seller:'other',incomingBookCents:100000,priceCents:1000,integrationCents:100,integrationRisk:0.2}});
 expect(buy.businesses.cases[0]?.status).toBe('marketplace');expect(desk(buy)).toBeUndefined();
 const refusal=opening({...terms,platform:{...need(terms.platform),accepted:false}});
 expect(refusal.businesses.cases[0]?.status).toBe('refused');
 const s=active();s.incidents.tail=1;play(s);expect(s.businesses.cases[0]?.status).toBe('suspended');
 expect(current(s).active).toBe(0);s.incidents.tail=0;play(s);
 expect(s.businesses.cases[0]?.status).toBe('suspended');
 sign(s,{business:{id:1,month:21,action:'restart'}});play(s);
 expect(s.businesses.cases[0]?.status).toBe('effective');
 sign(s,{business:{id:1,month:22,action:'offer',share:1,askingCents:10000}});play(s);
 expect(s.businesses.cases[0]?.offer?.askingCents).toBe(10000);
 sign(s,{business:{id:1,month:23,action:'convert',counterparty:'processor',bankShare:0.7,setupCents:10000}});play(s);
 expect(s.businesses.cases[0]?.status).toBe('runoff');expect(s.businesses.cases[1]?.terms.platform).toEqual(terms.platform);
 expect(current(s).won).toBe(0);engine.load(engine.save(s));
});
it('renews only by explicit consent and refuses conflicting runoff atomically',()=>{
 const s=active();play(s,9);
 const p=first(s),id=p.id;
 expect(p.end).toBe(28);
 const renewal={action:'renew' as const,id,reviewed:true as const,fee:125,share:0.25};
 const service={month:28,lines:[{id:1,policy:need(desk(s)).policy,program:renewal}]};
 const business={id:1,action:'runoff' as const,month:28};
 const hash=engine.hash(s);
 expect(engine.submitDecisions(s,{business,service}).ok).toBe(false);expect(engine.hash(s)).toBe(hash);
 const other=engine.load(engine.save(s));play(other);
 expect(first(other).leaving).toBe(true);
 order(s,renewal);expect(engine.submitDecisions(s,{business}).ok).toBe(false);play(s);
 expect(first(s).end).toBe(40);expect(current(s).result).toBe('Renewed');
});
it('ties all four spans to bank and consolidated returns with zero internal allocations',()=>{
 const s=active();sign(s,{filings:{bhc:true}});play(s,6);play(s,12);
 expect(s.organization.parent).toBeTruthy();
 for(const span of ['month','quarter','ytd','trailing'] as const)for(const method of ['revenue','rwa'] as const){
   for(const scope of ['bank','consolidated','parent'] as const){
     const r=engine.profitability(s,{span,method,scope});
     expect(r.totals.ftp).toBe(0);
     expect(r.totals.net).toBe(r.statement.income.totals.netIncome);
     const line=r.health.find(f=>f.name===terms.line);
     const months=need(desk(s)).history.filter(h=>h.month>=r.from&&h.month<=r.to);
     if(scope==='parent')expect(line).toBeUndefined();
     else expect(line?.fees).toBe(months.reduce((v,h)=>v+h.gross,0));
   }
 }
});
it('conserves two rails through a continuing run and an entire partner redemption',()=>{
 const r=competing();
 expect(r.flight).toBe(r.after.reduce((n,x)=>n+x.fled,0));
 expect(r.total).toBeGreaterThan(r.flight);
 expect(r.after.every(x=>x.fled>0&&x.active===0&&x.won===0)).toBe(true);
});
it('quarantines HSA interest with held principal and pays it exactly once',()=>{
 const s=active('hsa_custodian'),p=first(s);
 order(s,{action:'discrepancy',id:p.id});play(s,2);
 const x=current(s);
 expect(x.due).toBeGreaterThan(x.interest);
 expect(x.paidInterest).toBe(0);
 order(s,{action:'verify',id:p.id,independent:true,owners:p.registered,statement:p.balance,linked:0});
 play(s);
 expect(current(s).paidInterest).toBe(x.due);
 expect(current(s).due).toBe(current(s).interest);
 engine.load(engine.save(s));
});
it('refuses an ineligible brokered placement and charges one review at the bid boundary',()=>{
 const s=active(),prior=current(s),b=need(s.businesses.cases[0]),offer=need(prior.book.offer);
 expect(offer.placement).toBe('multiBankAuthority');
 const input={...prior.input,month:19,bid:bid(offer.id),permitted:false};
 const x=reconcile(c,b,prior.book,input);
 expect(x.result).toBe('Bid refused');
 expect(x.book.programs).toHaveLength(1);
 expect(x.monitoring).toBe(Math.round((150000+x.stock*37.5)*x.input.prices));
 const declined=reconcile(c,b,prior.book,{...input,bid:{action:'decline',id:offer.id}});
 expect(declined.result).toBe('Declined');
 expect(declined.monitoring).toBe(Math.round(declined.stock*37.5*x.input.prices));
});
it('finds adjacent crossings on a low-cost counterfactual and refuses to spend the FTP credit',async()=>{
 const {worksheet}=await import('../bin/baas-study');
 const live=structuredClone(current(active()));
 live.input.free=0;
 const curves=worksheet({current:0,capacity:15000,fixed:100000,upfront:100000,prices:1,ramp:3,share:1},
   {live,kind:'payroll',ftp:.03,rate:0,growth:2000,utilization:.9,share:.25,interchange:52,heightened:true});
 expect(curves.some(x=>x.crossings.some(r=>r.before<0&&r.after>=0))).toBe(true);
 expect(curves.flatMap(x=>x.paths).every(p=>p.funded===null&&p.suspended===1)).toBe(true);
 expect(curves.some(x=>x.paths.some(p=>p.recovery))).toBe(true);
});
it('reserves a product once even when different case IDs sign one atomic batch',async()=>{
 const {duplicateProgram}=await import('../src/businesses/settle');
 const s=active(),a=need(s.businesses.cases[0]);
 const b=structuredClone(a);
 b.id=2;b.terms.line='prepaid_payroll';s.businesses.cases.push(b);
 const orders=[1,2].map(id=>({id,action:'commit' as const,month:19,amount:1000000}));
 expect(duplicateProgram(s,orders)).toBe(true);
 b.terms.line='hsa_custodian';
 expect(duplicateProgram(s,orders)).toBe(false);
});
