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
 for(const p of [{...q,floor:.19},{...q,senior:{...q.senior,auto:.04}},{...q,schemaVersion:1},{...q,invented:true}])
  expect(securitizationSchema.safeParse(p).success).toBe(false);
});
it.each(classes)('reconciles %s, rating, stress and retention independently',kind=>{
 const z=originate(q,{...t,kind},o,market);
 expect(z.reason).toBe('');
 const [s,m]=z.pool.notes;
 expect(need(s).coupon).toBe(.04+q.senior[kind]);
 expect(z.cost).toBe(109500000);
 expect(z.sold).toBe(9500000000);
 // Independently discount actual held and outside cash, including recoveries.
 const cash=z.pool.notes.map(()=>({held:0,sold:0}));
 let live=z.pool;
 for(let month=1;live.stock+live.due;month++){
  const step=waterfall(q,live,market);
  step.out.forEach((x,i)=>{
   const v=need(cash[i]),factor=(1+need(z.pool.notes[i]).yield/12)**month;
   const kept=x.keptInterest+x.keptPrincipal;
   v.held+=kept/factor;
   v.sold+=(x.interest+x.principal-kept)/factor;
  });
  live=step.pool;
 }
 expect(z.pool.notes.map(x=>x.offered)).toEqual(cash.map(x=>Math.round(x.sold)));
 expect(z.pool.notes.map(x=>x.value)).toEqual(cash.map(x=>Math.round(x.held)));
 expect(z.proceeds).toBe(cash.reduce((n,v)=>n+Math.round(v.sold),0));
 expect(z.gain).toBe(z.proceeds+cash.reduce((n,v)=>n+Math.round(v.held),0)-t.amount);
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
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: -494012, 100011943, 11474116, 12572036, 603908, 494012, 218703, -100011943, 13408139, -13408139.
it('posts actual sale, ACL, retained, next secured and overlapping monthly distributions',()=>{
 const s=openDesk(),a=issue(s,ticket(s)),sale=need(a.placed).result;
 // 2026-12-26, Stage 34, on the owner’s word: a borrower who catches up now pays all the interest missed, to a pool that was sold as to the bank. Was
 // -493208, 11455428, 602915, 493208, 11455428.
 expect(sale).toMatchObject({proceeds:11457019,cost:100011924,gain:-491528,basis:12551551});
 const ledger=s.bank.ledger,record=need(ledger.periods.at(-1));
 expect(record.closing[at('1340')]).toBe(603004);
 expect(record.activity[at('7185')]).toBe(491528);
 expect(record.closing[at('2235')]).toBe(0);
 const entries=ledger.journal.filter(x=>x.period===17&&x.lines.some(y=>y.dims?.line==='business.1'));
 const sum=(source:string,code:string)=>entries.filter(x=>x.source===source).flatMap(x=>x.lines).reduce((n,l)=>l.account===at(code)?n+l.amount:n,0);
 expect(sum('trust.sale',engine.catalog.roles.cash)).toBe(11457019);
 // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 218336; repair 1 alone moves
 // it.
 expect(sum('loans.provision',engine.catalog.roles.allowance)).toBe(221711);
 expect(sum('trust.execution',engine.catalog.roles.cash)).toBe(-100011924);
 const b=issue(s,{...ticket(s),control:true,fundInstead:true});
 expect(need(b.placed).result).toMatchObject({gain:0,proceeds:13391355});
 expect(need(s.bank.ledger.periods.at(-1)).closing[at('2235')]).toBe(-13391355);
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
function retained(){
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
 return s;
}
it('uses a funded private servicing line, strips the MSR once and keeps escrow custodial',()=>{
 const s=retained();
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
 expect(x.crossings).toEqual([]);
 expect(x.best.amount).toBe(0);
 expect(x.comparison.map(a=>[a.target,a.firstGap,a.sustained])).toEqual(Array(3).fill([9e10,1,null]));
 const refused=economics(q,'auto',.055,3,r);
 expect(refused.fundable).toBe(52504999);
 expect(refused.attainable).toBe(0);
 expect(refused.binding).toContain('Rated cash shortfall');
 expect(refused.attempt.proceeds).toBe(0);
 // 2026-12-26, Stage 34, on the owner’s word: a borrower who catches up now pays all the interest missed, to a pool that was sold as to the bank. Was
 // -806111513, -806111514, -826511514.
 expect(x.points.filter(p=>Math.abs(p.amount-3e10)<2).map(p=>p.net)).toEqual([-788877664,-788877664,-809277665]);
 // Outside the frozen study, an invented higher coupon exercises both reversals.
 // 2026-12-26, Stage 34, on the owner’s word: a borrower who catches up now pays all the interest missed, so at 9.35% the sale crosses once and reverses
 // nowhere; 9.30%, a case set beside it, shows both reversals. Was the crossings [28469059870,28469059871,-1,0],
 // [30000000000,30000000001,11278534,-9121467], [31238141308,31238141309,-1,0].
 const high=economics(q,'mortgage',.0935,1,r),both=economics(q,'mortgage',.093,1,r);
 expect(high.crossings.map(a=>[a.lo.amount,a.hi.amount,a.lo.net,a.hi.net])).toEqual([[25946741359,25946741360,-3,2]]);
 expect(both.crossings.map(a=>[a.lo.amount,a.hi.amount,a.lo.net,a.hi.net])).toEqual([
  [28562321609,28562321610,-1,1],[30000000000,30000000001,10556880,-9843121],[31340473789,31340473790,-3,0]]);
 for(const a of [...high.crossings,...both.crossings]){
  expect(a.attainable).toBe(false);
  for(const p of [a.lo,a.hi]){
   const desks=Math.ceil(p.amount/3e10);
   const expense=2400000+1700000*desks+500000+5*200000+1000000+2544450;
   expect(p.net).toBe(need(p.cash)-need(p.ftp)-12*expense);
  }
 }
 for(const a of [...x.ramps,...high.ramps]){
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
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 100638972, 130936931, 69702438.
it('reserves competing cash at 11a and cannot use hoped-for proceeds to pay execution',()=>{
 const blocked=equipmentFunding(false);
 expect(blocked.close.reason).toBe('Pre-funding or capital');
 // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 130762021, 100512354, 69750730;
 // with repair 1 alone 130772175, 100513591, 69741813.
 expect(blocked.close.funding).toEqual({cash:130820901,reserved:100512492,required:100000397,gap:69691988});
 expect(blocked.outstanding).toEqual([]);
 expect(blocked.close.placed).toBeUndefined();
});

it('prices only collectible interest and refuses uncovered rated sale and debt before settlement',()=>{
 const tape={...t,amount:9e9,coupon:.055,loss:.006,prepay:.08};
 const shock={...market,stress:3};
 for(const control of [true,false]){
  const z=originate(q,tape,{...o,control,fundInstead:true},shock);
  expect(z.pool.grade).toBe('AAA');
  expect(z).toMatchObject({reason:'Rated cash shortfall',proceeds:0,gain:0});
  const month=waterfall(q,z.pool,shock);
  expect([month.f.interest,month.fee]).toEqual([40425000,1875000]);
  expect(month.out.map(r=>[r.interest,r.short])).toEqual([[34800000,0],[3750000,6225000],[0,0]]);
  expect(need(z.pool.notes[1]).price).toBeLessThan(1);
  expect(need(z.pool.notes[1]).short).toBeGreaterThan(6225000);
 }
 const delayed=originate(q,{...tape,coupon:.065},o,shock);
 expect(waterfall(q,delayed.pool,shock).out.map(r=>r.short)).toEqual([0,0,0]);
 expect(delayed.reason).toBe('Rated cash shortfall');
 const normal=originate(q,tape,o,market);
 expect(normal.reason).toBe('');
 const later=waterfall(q,normal.pool,shock);
 expect(later.change).toBeLessThan(0);
 expect(need(later.pool.notes[1]).price).toBeLessThan(need(normal.pool.notes[1]).price);
});

it('reconciles a declined live rated bid and rejects invented proceeds on reload',()=>{
 const s=openDesk(),h=issue(s,{...ticket(s),mezzanine:.224});
 expect(h.reason).toBe('Rated cash shortfall');
 expect(h.placed).toBeUndefined();
 expect(s.bank.trustPositions).toEqual([]);
 const entries=s.bank.ledger.journal.filter(x=>x.period===17&&x.source.startsWith('trust.'));
 expect(entries.map(x=>x.source)).toEqual(['trust.office','trust.failed']);
 expect(entries.find(x=>x.source==='trust.failed')?.lines.map(l=>l.amount)).toEqual([-60000000,60000000]);
 const copy=engine.load(engine.save(s));
 need(h.declined).result.proceeds++;
 expect(()=>engine.load(engine.save(s))).toThrow();
 play(copy);
 expect(copy.bank.trustPositions).toEqual([]);
});

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 101427001, 96723, 100596510, 1194622, 21131, 99771961, 1182469.
it('retains the host through interruption, verified handoff and delayed advance recovery',()=>{
 const s=retained();
 play(s,5);
 sign(s,{business:{month:33,id:2,action:'runoff'}});
 play(s,7);
 const host=()=>need(s.entityBooks?.servicing?.find(x=>x.id===2));
 const close=()=>need(host().history.at(-1));
 const receipt=()=>need(s.entityBooks?.trusts?.[0]?.history.at(-1)?.receipts[0]);
 const discharges=()=>s.businesses.events.filter(x=>x.id===2&&x.message.includes('duties discharged')).map(x=>x.month);
 const posted=(m:number,source:string,code:string)=>s.bank.ledger.journal.filter(x=>x.period===m&&x.source===source)
  .flatMap(x=>x.lines).reduce((n,l)=>n+(l.account===at(code)?l.amount:0),0);
 const cash=engine.catalog.roles.cash;
 expect(close()).toMatchObject({month:39,stock:0,queue:0,seats:2,cost:2300000,trust:{stock:101421202,late:96718,advances:1137}});
 expect(host().seats).toBe(2);
 expect(receipt().flow.pool.stock).toBe(100590759);
 expect(receipt().rights).toMatchObject({right:1194554,advances:1127,transferred:false});
 expect(posted(39,'servicing.2',cash)).toBe(-2300000);
 expect(posted(39,'trust.service',cash)).toBe(21129);
 expect(discharges()).toEqual([]);
 expect(engine.submitDecisions(s,{servicing:{month:40,id:2,transfer:true}}).ok).toBe(false);
 sign(s,{business:{month:40,id:3,action:'runoff'}});play(s);
 const successor={name:'buyer',acceptsArrears:true,verified:true} as const;
 expect(engine.submitDecisions(s,{securitization:{month:41,id:3,successor:{...successor,acceptsArrears:false}}}).ok).toBe(false);
 sign(s,{securitization:{month:41,id:3,successor}});play(s);
 expect(close()).toMatchObject({exitCost:12471,cost:2312471,trust:{transferring:99766258}});
 expect(receipt().rights).toMatchObject({transferred:true,right:0,escrow:0,paid:533,writeoff:28,advances:557});
 expect(posted(41,'trust.service',cash)).toBe(0);
 expect(posted(41,'trust.servicingRight','7160')).toBe(1182401);
 expect(posted(41,'trust.advance',cash)).toBe(533);
 expect(posted(41,'servicing.2',cash)).toBe(-2312471);
 expect(discharges()).toEqual([]);
 const copy=engine.load(engine.save(s));
 for(const field of ['host','owner','expense','transfer','advance']){
  const bad=structuredClone(s),desk=need(bad.entityBooks?.servicing?.find(x=>x.id===2));
  const h=need(desk.history.at(-1)),r=need(bad.entityBooks?.trusts?.[0]?.history.at(-1)?.receipts[0]);
  if(field==='host')desk.seats=0;
  if(field==='expense')h.cost--;
  if(field==='owner')need(r.rights).owner=3;
  if(field==='transfer')r.transfer=false;
  if(field==='advance')need(h.trust).advances=0;
  expect(()=>engine.load(engine.save(bad))).toThrow();
 }
 play(s);
 expect(close()).toMatchObject({seats:2,cost:2300000,trust:{stock:0,advances:557}});
 expect(receipt().rights).toMatchObject({advances:0,paid:529,writeoff:28});
 expect(posted(42,'trust.advance',cash)).toBe(529);
 expect(discharges()).toEqual([]);
 play(s,2);play(copy,3);
 expect(engine.hash(copy)).toBe(engine.hash(s));
 expect(discharges()).toEqual([43]);
 expect(posted(43,'servicing.2',cash)).toBe(-6500000);
 expect(close()).toMatchObject({seats:0,cost:0,queue:0});
 expect(s.bank.trustPositions?.[0]?.stock).toBeGreaterThan(0);
 expect(s.bank.trustPositions?.[0]?.servicer).toBeUndefined();
 engine.load(engine.save(s));
});

import {obligations} from '../src/businesses/trust-service';

it('keeps a zero-value strip and final recovery in scope and carries the host in bounded forecasts',()=>{
 const s=retained();
 sign(s,{business:{month:28,id:2,action:'runoff'}});
 play(s,39);
 const d=need(s.entityBooks?.trusts?.[0]),h=need(d.history.at(-1));
 const a=need(s.entityBooks?.servicing?.[0]);
 expect(a.seats).toBe(2);
 expect(a.history.at(-1)?.trust?.stock).toBeGreaterThan(0);
 const packet=engine.loadForecast(engine.forecastPacket(s));
 expect(packet.entityBooks?.trusts?.[0]?.history.length).toBe(36);
 expect(engine.forecast(packet,{months:2})).toEqual(engine.forecast(s,{months:2}));
 engine.load(engine.save(s));
 // Isolate the opening workload rule with a fully impaired strip.
 const opening=need(h.receipts[0]).opening,rights=need(opening.rights);
 rights.right=0;
 expect(obligations(s,2,h.month,true)?.stock).toBe(opening.pool.stock);
 opening.pool.stock=opening.pool.late=rights.advances=0;
 opening.pool.due=1;
 expect(obligations(s,2,h.month,true)?.due).toBe(1);
 opening.pool.due=0;
 expect(obligations(s,2,h.month,true)).toBeUndefined();
});
