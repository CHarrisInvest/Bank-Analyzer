import {expect,it} from 'vitest';
import fc from 'fast-check';
import {absOrder,bankConfig,securitizationSchema,classes,type PoolOrder} from '@denovo/config';
import {engine,sign,play} from '../bin/servicing';
import {reserves,arranger,route,openDesk,issue,ticket} from '../bin/securitization';
import {leafOf} from '../src/accounting/coa';
import {exposure,originate,waterfall,ssfa,type Tape} from '../src/businesses/trust-pool';
import {inventory} from '../src/businesses/trust-inventory';
const q=bankConfig.securitization;
const t:Tape={product:'auto_direct',kind:'auto',amount:1e10,weight:1,severity:.5,coupon:.08,loss:.01,remaining:48,weak:0,prepay:.1,fees:0,costs:0,acl:1e8};
const o:PoolOrder={product:t.product,senior:.8,mezzanine:.1,retain:.05,limit:.15,isolated:true,exchange:true,control:false,fundInstead:false,
  bid:1e11,trustee:'trustee',rating:'A',servicing:'retained',picks:[{tier:1,vintage:0,amount:t.amount}]};
const market={base:.04,stress:1,noise:0};
it('rejects stale or duplicate picks and insufficient retention',()=>{
 for(const issue of [{...o,retain:.049999},{...o,picks:[...o.picks,...o.picks]},{...o,senior:.9},{...o,extra:1}])
  expect(absOrder.safeParse({month:20,id:1,issue}).success).toBe(false);
 for(const p of [{...q,floor:.19},{...q,senior:{...q.senior,auto:.04}},{...q,schemaVersion:2},{...q,invented:true}])
  expect(securitizationSchema.safeParse(p).success).toBe(false);
});
it.each(classes)('reconciles %s, rating, stress and retention independently',kind=>{
 const z=originate(q,{...t,kind},o,market);
 expect(z.reason).toBe('');
 const [s,m,r]=z.pool.notes;
 expect(need(s).coupon).toBe(.04+q.senior[kind]);
 expect(z.cost).toBe(109500000);
 expect(z.sold).toBe(9500000000);
 expect(z.proceeds).toBe(8550000000+Math.round(950000000*need(r).price));
 expect(z.gain).toBe(z.proceeds+450000000+Math.round(50000000*need(r).price)-t.amount);
 expect(need(m).weight).toBeGreaterThan(need(s).weight);
 expect(need(s).weight).toBe(.2);
 const stressed=originate(q,{...t,kind},o,{...market,stress:3});
 expect(stressed.proceeds).toBeLessThan(z.proceeds);
 expect(need(stressed.pool.notes[0]).coupon).toBeGreaterThan(need(s).coupon);
 const f=waterfall(q,z.pool,market,t.amount);
 expect(f.refill>0).toBe(kind==='card');
 expect(f.out.reduce((v,x)=>v+x.interest,0)+f.fee).toBe(f.f.interest);
 expect(f.out.reduce((v,x)=>v+x.principal,0)+f.refill).toBe(f.f.scheduled+f.f.prepaid);
 expect(f.pool.stock+f.pool.due).toBe(f.pool.notes.reduce((n,x)=>n+x.par,0));
});
it('allocates exhausted support up to senior and never relieves failed control',()=>{
 const z=originate(q,t,{...o,control:true},market);
 expect(z.reason).toBe('Transfer failed');
 expect(exposure(z.pool).rwa).toBe(t.amount);
 const sale=originate(q,t,{...o,retain:.6},market);
 expect(sale.pool.sale).toBe(true);
 expect(sale.pool.transfer).toBe(false);
 const p=originate(q,t,o,market).pool;
 const f=waterfall(q,{...p,late:t.amount,remaining:1},{...market,stress:3});
 expect(f.out.map(x=>x.loss)).toEqual([3500000000,1000000000,1000000000]);
 expect(f.out.map(x=>x.keptLoss)).toEqual([175000000,50000000,50000000]);
 expect(f.pool.stock).toBe(0);
 expect(ssfa(q,0,.01,1,0)).toBeCloseTo(12.5);
});
it('conserves cents at attachment boundaries including the last remittance',()=>{
 fc.assert(fc.property(fc.integer({min:11,max:100000000}),fc.integer({min:5,max:99}),fc.boolean(),(amount,r,control)=>{
  let p=originate(q,{...t,amount,remaining:3,acl:0},{...o,retain:r/100,control},market).pool;
  for(let i=0;i<4;i++){
   const f=waterfall(q,p,market);
   expect(f.out.reduce((v,x)=>v+x.loss+x.principal,0)+f.pool.stock+f.pool.due).toBe(p.stock+p.due);
   f.pool.notes.forEach((x,j)=>{
    expect(x.held).toBeGreaterThanOrEqual(Math.ceil(x.par*r/100));
    expect(x.held+need(f.out[j]).keptLoss+need(f.out[j]).keptPrincipal).toBe(need(p.notes[j]).held);
   });
   p=f.pool;
  }
  expect(exposure(p).balance).toBe(0);
 }));
});
const at=(code:string)=>leafOf(engine.catalog.chart,code);
it('posts actual sale, ACL, retained, next secured and overlapping monthly distributions',()=>{
 const s=openDesk(),a=issue(s,ticket(s)),sale=need(a.placed).result;
 expect(sale).toMatchObject({proceeds:11750893,cost:100011943,gain:-202673,basis:12572036});
 const ledger=s.bank.ledger,record=need(ledger.periods.at(-1));
 expect(record.closing[at('1340')]).toBe(618470);
 expect(record.activity[at('7185')]).toBe(202673);
 expect(record.closing[at('2235')]).toBe(0);
 const entries=ledger.journal.filter(x=>x.period===17&&x.lines.some(y=>y.dims?.line==='business.1'));
 const sum=(source:string,code:string)=>entries.filter(x=>x.source===source).flatMap(x=>x.lines).reduce((n,l)=>l.account===at(code)?n+l.amount:n,0);
 expect(sum('trust.sale',engine.catalog.roles.cash)).toBe(11750893);
 expect(sum('loans.provision',engine.catalog.roles.allowance)).toBe(218703);
 expect(sum('trust.execution',engine.catalog.roles.cash)).toBe(-100011943);
 const b=issue(s,{...ticket(s),control:true,fundInstead:true});
 expect(need(b.placed).result).toMatchObject({gain:0,proceeds:13408139});
 expect(need(s.bank.ledger.periods.at(-1)).closing[at('2235')]).toBe(-13408139);
 play(s,3);
 const live=need(need(need(need(s.entityBooks).trusts)[0]).history.at(-1));
 expect(live.receipts.length).toBe(2);
 const f=need(live.receipts[1]);
 expect(need(s.bank.ledger.periods.at(-1)).closing[at('2235')]).toBe(need(need(s.bank.ledger.periods.at(-2)).closing[at('2235')])+f.flow.paid+f.flow.written);
 for(const method of ['revenue','rwa'] as const)for(const span of ['month','quarter','ytd','trailing'] as const){
  const report=engine.profitability(s,{method,span});
  expect(report.totals.ftp).toBe(0);
  expect(need(report.health.find(x=>x.name==='securitization')).rwa).toBeGreaterThan(0);
 }
 const copy=engine.load(engine.save(s));
 play(s);play(copy);expect(engine.hash(copy)).toBe(engine.hash(s));
 for(const corrupt of ['held','price','stock','tape','next']){
  const bad=structuredClone(s),d=need(need(need(bad.entityBooks).trusts)[0]);
  if(corrupt==='held'||corrupt==='price')need(need(d.deals[0]).pool.notes[0])[corrupt]++;
  if(corrupt==='stock')need(d.history.at(-1)).stock++;
  if(corrupt==='tape')need(need(need(d.history.find(h=>h.placed)).placed).tape.rows[0]).amount++;
  if(corrupt==='next')need(need(bad.bank.trustPositions)[0]).rwa++;
  expect(()=>engine.load(engine.save(bad))).toThrow();
 }
});
it('keeps projection isolated, rejects duplicate instructions and discharges after runoff',()=>{
 const s=openDesk(),h=engine.hash(s),order={month:17,id:1,issue:ticket(s)};
 const preview=engine.previewSecuritization(s,order,{months:2});
 expect(engine.hash(s)).toBe(h);
 sign(s,{securitization:order});
 expect(engine.submitDecisions(s,{securitization:order}).ok).toBe(false);
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(preview.forecast);
 play(s);
 sign(s,{business:{month:18,id:1,action:'runoff'}});play(s);
 sign(s,{securitization:{month:19,id:1,successor:{name:'other',verified:true,acceptsArrears:true}}});
 play(s,42);
 const packet=engine.loadForecast(engine.forecastPacket(s));
 expect(need(need(need(packet.entityBooks).trusts)[0]).history.length).toBe(36);
 expect(engine.forecast(packet,{months:2})).toEqual(engine.forecast(s,{months:2}));
 play(s,39);
 expect(need(need(need(s.entityBooks).trusts)[0]).completed).toBeDefined();
 expect(s.bank.trustPositions).toEqual([]);
 engine.load(engine.save(s));
});
it('keeps withdrawn orders, expired trustee, missing assets and underwriting failure out of proceeds',()=>{
 const s=openDesk();
 for(const product of ['res_fha_va','student_private','equipment_lease','ndfi_warehouse','participation_purchased_ci','credit_card_consumer'])
  expect(inventory(engine.catalog,s,product).lots).toEqual([]);
 const fail=issue(s,{...ticket(s),bid:1});
 expect(fail.reason).toBe('Investor declined');
 expect(fail.failed).toBe(60000000);
 expect(s.bank.trustPositions).toEqual([]);
 const a=ticket(s);
 sign(s,{securitization:{id:1,month:18,issue:a}});
 sign(s,{business:{id:1,month:18,action:'runoff'}});
 play(s);expect(s.bank.trustPositions).toEqual([]);
});
it('capitalizes a bank office without transferring bank collateral or pooling tax losses',()=>{
 const s=openDesk({line:'securitizationOffice',arranger,route});
 const h=issue(s,ticket(s));
 expect(h.placed?.result.pool.sale).toBe(true);
 const office=need(need(s.entityBooks).children[0]);
 expect(office.ledger.balances[at('1340')]).toBe(0);
 expect(need(office.history.at(-1)).tax.federal.loss).toBeGreaterThan(0);
 engine.load(engine.save(s));
});

import {openLease,engine as leasing} from '../bin/equipment';
import {launchIssuing} from '../bin/issuing';
import {engine as cards} from '../bin/treasury';
it.each(['equipment_lease','credit_card_consumer'])('assigns actual %s receipts without a second booking',product=>{
 const card=product==='credit_card_consumer',e=card?cards:leasing,s=card?launchIssuing():openLease(undefined,reserves);
 const advance=(months:number)=>e.advance(s,{target:{months},stopOn:[]});
 advance(1);
 const month=s.meta.monthIndex;
 const terms={line:'securitization',arranger,route:{mode:'partner',bankShare:.8,setupCents:1000000,counterparty:'firm'}} as const;
 expect(e.submitDecisions(s,{business:{month,id:2,action:'launch',terms}}).ok).toBe(true);
 advance(7);
 expect(e.submitDecisions(s,{entityOrders:[{id:2,action:'commit',month:s.meta.monthIndex,amount:1000000}]}).ok).toBe(true);
 advance(7);
 const picks=inventory(e.catalog,s,product).lots.filter(x=>x.eligible>1000&&x.tier<2)
  .map(x=>({tier:x.tier,vintage:x.vintage,amount:Math.floor(x.eligible/4)})).slice(0,1);
 expect(picks.length).toBe(1);
 expect(e.submitDecisions(s,{securitization:{month:s.meta.monthIndex,id:2,issue:{...o,product,picks}}}).ok).toBe(true);
 advance(1);
 const desk=need(need(need(s.entityBooks).trusts)[0]),last=need(desk.history.at(-1));
 expect(last.reason,JSON.stringify(last.funding)).toBe('');
 expect(need(last.placed).tape.t.amount).toEqual(need(picks[0]).amount);
 advance(3);
 e.load(e.save(s));
 if(card)expect(need(need(desk.history.at(-3)).receipts[0]).flow.refill).toBeGreaterThan(0);
});
it('pauses monitoring, cures, restarts and keeps manual control over issuance in all styles',()=>{
 const s=openDesk();
 sign(s,{securitization:{id:1,month:17,policy:{mode:'manual',utilization:.8,review:false,override:false}}});
 play(s);
 expect(s.businesses.cases[0]?.status).toBe('suspended');
 sign(s,{securitization:{id:1,month:18,policy:{mode:'policy',utilization:.8,review:true,override:false}}});play(s);
 expect(s.businesses.cases[0]?.status).toBe('suspended');
 sign(s,{business:{id:1,month:19,action:'restart'}});play(s);
 expect(s.businesses.cases[0]?.status).toBe('effective');
 sign(s,{style:'chair'});play(s);
 expect(need(need(need(s.entityBooks).trusts)[0]).policy.mode).toBe('delegated');
 expect(s.bank.trustPositions).toEqual([]);
 expect(engine.businesses(s).digest.some(x=>x.control==='business.trust.1')).toBe(true);
});

import {funded} from '../bin/servicing';
it('uses a funded private servicing line, strips the MSR once and keeps escrow custodial',()=>{
 const s=funded(true);
 sign(s,{loanSales:{mortgageShare:{res_1st_fixed30:0}},business:{month:13,id:3,action:'launch',terms:{
   line:'securitization',arranger,route:{mode:'partner',bankShare:.7,setupCents:10000,counterparty:'arranger'}}}});
 play(s,7);
 sign(s,{entityOrders:[{id:3,month:20,action:'commit',amount:10000}]});
 play(s,7);
 const offer=ticket(s,'res_1st_fixed30');
 expect(offer.picks.length).toBeGreaterThan(0);
 sign(s,{securitization:{month:27,id:3,issue:{...offer,servicing:'retained'}}});
 play(s);
 const h=need(need(need(need(s.entityBooks).trusts)[0]).history.at(-1));
 expect(h.reason).toBe('');
 expect(need(need(h.placed).rights).right).toBeGreaterThan(0);
 expect(need(need(h.placed).rights).escrow).toBe(Math.round(.012*need(h.placed).tape.t.amount));
 play(s,5);
 expect(need(need(s.bank.trustPositions)[0]).advances).toBeGreaterThan(0);
 engine.load(engine.save(s));
});

function need<T>(x:T|null|undefined){if(x===null||x===undefined)throw Error("Missing trust evidence");return x;}

import {opening as launch,engine as national,play as step,sign as apply} from '../bin/ndfi';
import {consensusPath} from '../src/index';
import {DECISION_AREAS} from '@denovo/config';
import {economics} from '../src/businesses/abs-economics';

it('separates Buy, external refusal and funded lift-out with no portable collateral',()=>{
 for(const buy of [true,false]){
  const s=launch({line:'securitization',arranger:{...arranger,accepted:buy},
   route:buy?{mode:'buy',seller:'seller',incomingBookCents:1e9,priceCents:1e6,integrationCents:1e5,integrationRisk:.1}:route});
  expect(s.businesses.cases[0]?.status).toBe(buy?'marketplace':'refused');
  expect(s.entityBooks?.trusts).toBeUndefined();
  national.load(national.save(s));
 }
 const s=launch({line:'securitization',arranger:{...arranger,expires:20},route:{mode:'liftout',
  producers:1,signingCents:5e6,guaranteesCents:5e6,portableClients:0,disputeRisk:.1,attrition:.2,rampMonths:2}});
 step(s,9);
 expect(s.businesses.cases[0]?.status).toBe('suspended');
 expect(national.submitDecisions(s,{business:{month:21,id:1,action:'restart'}}).ok).toBe(false);
 apply(s,{securitization:{month:21,id:1,renew:{expires:90,accepted:true,trustee:'trustee'}}});step(s);
 expect(s.businesses.cases[0]?.status).toBe('suspended');
 apply(s,{business:{month:22,id:1,action:'restart'}});step(s);
 expect(s.businesses.cases[0]?.status).toBe('effective');
 apply(s,{modes:Object.fromEntries(DECISION_AREAS.map(k=>[k,'policy']))});
 step(s);
 const h=need(s.entityBooks?.trusts?.[0]?.history.at(-1));
 expect(h.mode).toBe('policy');
 expect(h.stock).toBe(0);
 national.playAlong(s,consensusPath(need(s.macro).outlook),1);
 national.load(national.save(s));
});
it('blocks overcapacity, missing rating and unsupported control, then converts without releasing a live trust',()=>{
 const s=openDesk();
 sign(s,{securitization:{month:17,id:1,policy:{mode:'delegated',review:true,override:true,utilization:.000001}}});
 play(s);
 expect(issue(s,ticket(s)).reason).toBe('Capacity');
 sign(s,{securitization:{month:19,id:1,policy:{mode:'policy',review:true,override:false,utilization:1}}});
 play(s);
 expect(issue(s,{...ticket(s),rating:'none'}).reason).toBe('Rating');
 expect(issue(s,{...ticket(s),control:true}).reason).toBe('Transfer failed');
 expect(s.bank.trustPositions).toEqual([]);
 expect(issue(s,ticket(s)).placed?.result.pool.sale).toBe(true);
 sign(s,{business:{month:23,id:1,action:'convert',counterparty:'newvendor',bankShare:.6,setupCents:10000}});
 play(s,2);
 expect(s.businesses.cases[0]?.status).toBe('runoff');
 expect(s.bank.trustPositions?.length).toBe(1);
 engine.load(engine.save(s));
});
import {setup} from '../bin/servicing';
it('places actual private student and personal partner production and rejects impossible picks and forged expenses',()=>{
 const s=engine.newGame(setup);
 sign(s,{partners:{development:'active'},modes:{securities:'manual'}});
 const requested=new Set(['personal_installment','student_private']);
 for(let month=0;month<60;month++){
  if(month===1)sign(s,{business:{month,id:1,action:'launch',terms:{line:'securitization',arranger,route}}});
  if(month===10&&s.businesses.cases[0]?.status==='expired')sign(s,{business:{month,id:1,action:'renew'}});
  if(month===11)sign(s,{entityOrders:[{month,id:1,action:'commit',amount:1e6}]});
  const offers=engine.programs(s).offers.filter(x=>requested.delete(x.product));
  if(offers.length)sign(s,{partnerActions:offers.map(x=>({kind:'accept',offer:x.id,tiers:3}))});
  play(s);
 }
 expect([...requested]).toEqual([]);
 for(const product of ['personal_installment','student_private']){
  const offer=ticket(s,product);
  offer.picks=offer.picks.slice(0,1);
  expect(offer.picks.length,product).toBeGreaterThan(0);
  const a=need(offer.picks[0]);
  expect(engine.submitDecisions(s,{securitization:{month:s.meta.monthIndex,id:1,issue:{...offer,picks:[{...a,amount:1e12}]}}}).ok).toBe(false);
  const h=issue(s,offer);
  expect(h.reason).toBe('');
  const z=need(h.placed).result;
  expect(z.pool.t.fees+z.pool.t.costs).toBeGreaterThan(0);
  expect(z.basis).toBe(z.pool.t.amount-z.pool.t.fees+z.pool.t.costs);
  expect(z.pool.t.prepay).toBeCloseTo(product==='personal_installment'?.3:.08);
 }
 play(s,2);
 engine.load(engine.save(s));
 const d=need(s.entityBooks?.trusts?.[0]);
 need(d.history.at(-1)).monitor++;
 expect(()=>engine.load(engine.save(s))).toThrow();
});
it('reconstructs annual contribution from gross retained cash, checks adjacent cents, steps, erosion and funding',()=>{
 const r={cash:284658138,capital:2496294402,collateral:52504999,setup:1e6,physical:3e10,policy:24e9,shared:2544450};
 const x=economics(q,'mortgage',.075,1,r);
 expect(x.binding).toEqual(['collateral']);
 expect(x.crossings.map(a=>[a.lo.amount,a.hi.amount,a.lo.net,a.hi.net])).toEqual([
  [28106750413,28106750414,-1,0],[30000000000,30000000001,14127478,-6272523],[30840594080,30840594081,-1,0]]);
 for(const a of x.crossings){
  expect(a.attainable).toBe(false);
  for(const p of [a.lo,a.hi]){
   const desks=Math.ceil(p.amount/3e10);
   const expense=2400000+1700000*desks+500000+5*200000+1000000+2544450;
   expect(p.net).toBe(need(p.cash)-need(p.ftp)-12*expense);
  }
 }
 for(const a of x.ramps){
  const last=a.series.filter(m=>Math.min(m.cash,m.net)<0).at(-1)?.month??0;
  expect(a.sustained).toBe(last===120?null:last+1);
  expect(a.trough).toBe(Math.min(-r.setup,...a.series.map(m=>m.net)));
  expect(a.funded).toBeNull();
 }
 const short=economics(q,'auto',.075,1,{...r,cash:1});
 expect(short.attainable).toBe(0);
 expect(short.binding).toContain('cash');
});

import {equipmentFunding} from '../bin/securitization';
it('reserves competing cash at 11a and cannot use hoped-for proceeds to pay execution',()=>{
 const blocked=equipmentFunding(false);
 expect(blocked.close.reason).toBe('Pre-funding or capital');
 expect(blocked.close.funding).toEqual({cash:130936931,reserved:100638972,required:100000397,gap:69702438});
 expect(blocked.outstanding).toEqual([]);
 expect(blocked.close.placed).toBeUndefined();
});
