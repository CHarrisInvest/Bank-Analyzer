import {companyBench,lineOf} from '../bin/company-lines';
import {describe,it,expect} from 'vitest';
import {engine,install,play,row,desk,models,competing} from '../bin/merchant';

it.each(models)('funds %s through open books',model=>{
  const s=install(model);
  play(s,10);
  expect(row(s)?.merchant?.volume).toBeGreaterThan(0);
  expect(desk(s)?.history.length).toBe(10);
  const copy=engine.load(engine.save(s));
  play(s);play(copy);
  expect(engine.hash(copy)).toEqual(engine.hash(s));
});
it.each([true,false])('competes with parent route %s',parent=>{
  const s=competing(parent);
  const d=s.entityBooks?.services?.desks??[];
  expect(d).toHaveLength(2);
  for(const x of d)expect(x.history.at(-1)?.merchant?.volume).toBeGreaterThan(0);
  engine.load(engine.save(s));
  for(const span of ['month','quarter','ytd','trailing'] as const)for(const method of ['revenue','rwa'] as const){
    const scopes=parent?['bank','parent','consolidated'] as const:['bank','company'] as const;
    for(const scope of scopes){
      const r=engine.profitability(s,{scope,method,span});
      expect(r.totals.net).toBe(r.statement.income.totals.netIncome);
      expect(r.totals.ftp).toBe(0);
      const child=r.health.find(f=>f.name===(parent?'merchantCompany':'merchantSub'));
      // 2026-12-25, Stage 34 (C5): at the bank there was nothing of it. Now its line has a row there that bears its share of the common costs, and earns and spends nothing.
      if(scope==='parent')expect(child).toBeUndefined();
      else if(scope==='bank'){
        expect(child).toMatchObject({fees:0,direct:0,provision:0,ftp:0,rwa:0});
        expect(child?.allocated).toBeGreaterThan(0);
      }
      else expect(child?.fees).toBe(need(d[1]).history.filter(h=>h.month>=r.from&&h.month<=r.to).reduce((v,h)=>v+h.revenue,0));
    }
    const r=engine.profitability(s,{entity:need(s.entityBooks?.children[0]).id,method,span,dimension:'product'});
    expect(r.totals.net).toBe(r.statement.income.totals.netIncome);
  }
});

import fc from 'fast-check';
import {acquiring,bankConfig,businessCommandSchema,merchantSchema,DECISION_AREAS} from '@denovo/config';
import {adverseOpening,order,sign,quote,setup,installation} from '../bin/merchant';
import {acquiringClose} from '../src/businesses/merchant';
import {consensusPath,delegationDigest,type GameState} from '../src/index';

function need<T>(x:T|null|undefined){
  if(x===null||x===undefined)throw Error('Incomplete merchant fixture');
  return x;
}
const merchant=(s:GameState)=>need(row(s)?.merchant);
const command=(s:GameState,action:'restart'|'runoff'|'renew')=>({business:{month:s.meta.monthIndex,id:1,action}});
it('enforces processor, network, PCI, share and margin at signature independently of advice',()=>{
  const terms=quote('own');
  for(const bad of [{pci:false},{network:undefined},{margin:.0029999},{margin:.0060001},{approved:true}])
    expect(acquiring.safeParse({...terms.merchant,...bad}).success).toBe(false);
  expect(merchantSchema.safeParse({...bankConfig.merchant,cap:1}).success).toBe(false);
  for(const [model,bankShare,ok] of [['iso',.25,false],['iso',.45,true],['referral',.1,true],['referral',.25,true],['referral',.25001,false]] as const){
    const t=quote(model);
    expect(businessCommandSchema.safeParse({id:1,month:1,action:'launch',terms:{...t,route:{...t.route,bankShare}}}).success).toBe(ok);
  }
});
it.each(models)('conserves every cent of %s and never consumes performing security for a failed block',model=>{
  const s=install(model);
  play(s,8);
  const h=need(row(s)),b=need(s.businesses.cases[0]);
  fc.assert(fc.property(fc.integer({min:0,max:1000000000}),n=>{
    const service={...h,served:n/2500000,won:0,staffing:true,operational:true,authority:true};
    const input={...merchant(s).input,provider:false,interrupted:false,failed:true,stress:false};
    const x=acquiringClose(bankConfig,b,service,undefined,input);
    expect(x.volume).toBe(n);
    expect(x.charges).toBe(x.interchange+x.network+x.processor+x.partner+x.residual);
    expect(x.net).toBe(Math.round((n-Math.round(n*.02))*.0045));
    expect(x.restricted).toBe(x.withheld+x.received);
    const risk={referral:0,iso:.35,own:1}[model];
    const adjudicated=acquiringClose(bankConfig,b,{...service,month:h.month+2,served:0},x.carry,input);
    expect(adjudicated.loss).toBe(Math.round(x.defaulted*.18*risk)+Math.round(x.disputes*.5*risk)-adjudicated.applied);
    expect(adjudicated.released+adjudicated.applied+adjudicated.paid).toBe(x.restricted);
    if(!risk)expect(x.fraud+x.expected+x.reserve+adjudicated.loss).toBe(0);
  }));
});
it('holds the full failed settlement until an exact reconciliation and a separate restart',()=>{
  const s=adverseOpening('ACQUIRE-2162');
  play(s,13);
  const held=merchant(s).restricted;
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 322270861; with repair 1 alone
  // 322270527.
  // 2026-12-26, Stage 34, on the owner’s word: the other banks’ fees now follow their own volume and not their size, so they spend and compete a little
  // differently. Was 322270630.
  expect(held).toBe(322443154);
  expect(merchant(s)).toMatchObject({volume:0,paid:0,input:{provider:true}});
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(engine.submitDecisions(s,command(s,'restart')).ok).toBe(false);
  const ticket={action:'reconcile',processor:'atlas',verified:true,held} as const;
  expect(()=>order(s,{...ticket,held:held-1})).toThrow();
  order(s,ticket);
  expect(()=>order(s,ticket)).toThrow();
  const copy=engine.load(engine.save(s));
  play(copy);play(s);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(merchant(s).restricted).toBe(0);
  expect(row(s)?.won).toBe(0);
  sign(s,command(s,'restart'));play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
});
it('settles an adjudicated charge after transfer, receives the estate once, then discharges',()=>{
  const r=installation('own',true,true);
  const tape=r.months.map(m=>need(m.h.merchant));
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 98453009, 15260217, 3052043;
  // with repair 1 alone 98452960, 15260209, 3052042.
  // 2026-12-26, Stage 34, on the owner’s word: the other banks’ fees now follow their own volume and not their size, so they spend and compete a little
  // differently. Was 98453052, 15260223, 3052045.
  expect(tape[12]?.defaulted).toBe(98507562);
  expect(tape[14]?.loss).toBe(15268672);
  expect(tape[14]?.outstanding).toBe(true);
  expect(tape.reduce((v,x)=>v+x.recovered,0)).toBe(3053734);
  expect(tape.at(-1)?.outstanding).toBe(false);
  expect(r.events.filter(e=>e.message.includes('duties discharged'))).toHaveLength(1);
});
it('preserves the outgoing book when signing a separately reviewed partner conversion',()=>{
  const s=install('own');play(s,9);
  const terms=quote('referral');
  const held=merchant(s).restricted;
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'convert',merchant:terms.merchant,counterparty:'atlas',bankShare:.15,setupCents:1000000}});
  play(s);
  expect(merchant(s).opening.settlement+merchant(s).opening.lots.reduce((v,l)=>v+l.withheld,0)).toBe(held);
  expect(row(s)?.won).toBe(0);
  expect(s.businesses.cases[1]?.converts).toBe(1);
  engine.load(engine.save(s));
});
it.each(['referral','iso'] as const)('reviews a funded %s upgrade for a quarter after review',model=>{
  const s=install(model);play(s,6);
  const terms=quote(model==='referral'?'iso':'own');
  sign(s,{business:{id:2,action:'launch',month:s.meta.monthIndex,terms:{...terms,merchant:{...need(terms.merchant),upgradeFrom:1}}}});
  play(s);
  const b=need(s.businesses.cases[1]);
  expect(b.earliest).toBe(3+Math.max(need(b.filed),...b.reviews.map(x=>x.due)));
  engine.load(engine.save(s));
});
it('keeps the decision draft private, reproduces a bounded packet and preserves actual service arrears',()=>{
  const s=install('own');play(s,10);
  sign(s,{modes:{staffing:'manual'}});play(s);sign(s,{style:'chair'});play(s);
  expect(row(s)?.policy.mode).toBe('delegated');
  expect(delegationDigest(s).some(x=>x.control==='business.merchant.service')).toBe(true);
  sign(s,{modes:Object.fromEntries(DECISION_AREAS.map(k=>[k,'policy']))});play(s);
  expect(row(s)?.policy.mode).toBe('policy');
  const service={month:s.meta.monthIndex,lines:[{id:1,policy:{...bankConfig.service.defaults,producers:0}}]};
  const before=engine.hash(s),preview=engine.previewService(s,service,{months:2});
  expect(engine.hash(s)).toBe(before);
  sign(s,{service});
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(preview.forecast);
  play(s);
  expect(row(s)?.queue).toBeGreaterThan(0);
  expect(merchant(s).volume).toBe(0);
  expect(engine.submitDecisions(s,{service}).ok).toBe(false);
});
it('keeps long history and forced paths isolated and rejects corrupted account, market and claim evidence',()=>{
  const s=install('own');play(s,10);
  engine.playAlong(s,consensusPath(need(s.macro).outlook),1);
  expect(merchant(s).input.failed).toBe(false);
  play(s,32);
  const packet=engine.loadForecast(engine.forecastPacket(s));
  expect(need(desk(packet)).history.length).toBeLessThan(need(desk(s)).history.length);
  expect(engine.forecast(packet,{months:2})).toEqual(engine.forecast(s,{months:2}));
  const saved=engine.save(s);
  for(const corrupt of [(v:GameState)=>merchant(v).charges++,(v:GameState)=>merchant(v).restricted++,
    (v:GameState)=>merchant(v).recovered++,(v:GameState)=>need(need(row(v)).merchantLinks).balance++,
    (v:GameState)=>{v.bank.merchantPayable=1;},(v:GameState)=>need(v.entityBooks?.services?.markets.find(p=>p.pool==='merchant')).tam++,
    (v:GameState)=>need(need(desk(v)).history[8]?.merchant).carry.lots.push({due:99,dispute:1,withheld:0,covered:0,defaulted:0})]){
    const copy=engine.load(saved);corrupt(copy);
    expect(()=>engine.load(engine.save(copy))).toThrow();
  }
});
it('refuses a processor without paying and keeps Buy a proposal',()=>{
  for(const buy of [false,true]){
    const s=engine.newGame(setup);play(s);
    const terms=quote(buy?'own':'referral');
    if(buy)terms.route={mode:'buy',seller:'seller',incomingBookCents:100000000,priceCents:1000000,integrationCents:100000,integrationRisk:.1};
    else need(terms.merchant).accepted=false;
    sign(s,{business:{month:1,id:1,action:'launch',terms}});play(s,9);
    if(s.businesses.cases[0]?.status==='expired'){sign(s,command(s,'renew'));play(s);}
    expect(s.businesses.cases[0]?.status).toBe(buy?'marketplace':'refused');
    expect(desk(s)).toBeUndefined();
    engine.load(engine.save(s));
  }
});

import {opening} from '../bin/ndfi';
it('renews only by dated instruction and keeps an expired desk suspended until explicit restart',()=>{
  const t=quote('iso');
  need(t.merchant).expires=20;
  const s=opening(t);play(s,9);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(merchant(s).volume).toBe(0);
  expect(engine.submitDecisions(s,command(s,'restart')).ok).toBe(false);
  order(s,{action:'renew',processor:'atlas',expires:90,verified:true});
  expect(engine.submitDecisions(s,command(s,'runoff')).ok).toBe(false);
  play(s);
  expect(row(s)?.won).toBe(0);
  sign(s,command(s,'restart'));play(s);
  expect(merchant(s).volume).toBeGreaterThan(0);
  engine.load(engine.save(s));
});
it('funds the signing and guarantees once and admits portable files through the same finite contest',()=>{
  const t=quote('own');
  t.route={mode:'liftout',producers:1,signingCents:5000000,guaranteesCents:5000000,
    portableClients:20,disputeRisk:.25,attrition:.2,rampMonths:2};
  const s=opening(t);play(s,9);
  const portable=need(desk(s)).history.filter(h=>h.moved>0);
  expect(portable.length).toBe(1);
  expect(portable[0]?.moved).toBeLessThanOrEqual(12);
  for(const p of need(s.entityBooks?.services).markets.filter(p=>p.pool==='merchant')){
    expect(p.awards.reduce((n,r)=>n+r.stock,p.ai+p.outside+p.unserved)).toBeCloseTo(p.tam,8);
    expect(p.providers.reduce((v,r)=>v+r.stock,0)).toBeCloseTo(p.ai,8);
  }
  engine.load(engine.save(s));
});
it('retains obligations during simultaneous interruption, runoff and delayed default',()=>{
  const s=adverseOpening();play(s,13);
  sign(s,command(s,'runoff'));
  s.incidents.tail=2;play(s,2);
  expect(merchant(s).carry.held).toBe(true);
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 15260217; with repair 1 alone
  // 15260209.
  expect(merchant(s).loss).toBe(0);
  expect(merchant(s).restricted).toBeGreaterThan(0);
  order(s,{action:'reconcile',processor:'atlas',verified:true,held:merchant(s).restricted});
  play(s);
  // 2026-12-26, Stage 34, on the owner’s word: the other banks’ fees now follow their own volume and not their size, so they spend and compete a little
  // differently. Was 15260223.
  expect(merchant(s).loss).toBe(15268672);
  engine.load(engine.save(s));
});

import {worksheet} from '../bin/merchant-study';
it('detects both crossings around the staff step and denies payback without external funds',()=>{
  // Deliberately cheap invented contract. At 249 files, margin after
  // payout and monitoring is $1,838.56. The next file triggers $750.
  const m={capacity:500,current:250,fixed:180000,share:.15,prices:1,upfront:100000,ramp:3};
  const quote={model:'referral' as const,margin:.0045,concentration:.25,growth:100,utilization:1,
    offers:200,cash:100000000,room:100000000,target:.1,months:180,open:true};
  const funded=need(worksheet(m,quote)[2]);
  expect(funded.crossings.map(x=>x.volume)).toEqual([244,250,346]);
  expect(funded.distance).toBe(96);
  expect(funded.paths[2]?.funded).toBeGreaterThan(0);
  const empty=need(worksheet(m,{...quote,cash:0})[2]);
  expect(empty.paths[2]?.funded).toBeNull();
  expect(empty.paths[2]?.suspended).toBe(1);
  expect(empty.paths[2]?.cashGap).toBeGreaterThan(0);
});

describe('an agreement renewed in its last month',()=>{
  const END=20,MORE=60;
  const month=(s:GameState)=>s.meta.monthIndex,one=(s:GameState)=>need(s.businesses.cases[0]);
  const opened=(model:Parameters<typeof quote>[0])=>{const t=quote(model),s=opening({...t,merchant:{...need(t.merchant),expires:END}},true);while(month(s)<END-1)play(s);return s;};
  const renew=(s:GameState,expires=MORE)=>{order(s,{action:'renew',processor:'atlas',expires,verified:true});};
  it.each(models)('carries the business on without a stop, as one signed for so long from the start: %s',model=>{
    const s=opened(model),long=structuredClone(s),left=structuredClone(s);
    play(s);
    expect([month(s),one(s).status]).toEqual([END,'effective']);
    renew(s);
    expect(engine.businesses(s).cases[0]?.bars).not.toContain('processor expired');
    expect(engine.familyView(s,1)).toMatchObject({expires:MORE});
    const copy=engine.load(engine.save(s)),packet=engine.loadForecast(engine.forecastPacket(s));
    const ahead=engine.forecast(s,{months:3});
    expect(engine.forecast(packet,{months:3})).toEqual(ahead);
    // Renewed a month earlier, it is as it was: the renewal has counted since that month closed.
    renew(long);play(long);
    for(let n=0;n<6;n++){
      play(s);play(copy);play(long);
      expect(engine.hash(copy)).toBe(engine.hash(s));
      const books=(x:GameState)=>({status:one(x).status,...x.entityBooks?.services,balances:[...x.bank.ledger.balances]});
      const plain=(x:GameState)=>JSON.parse(JSON.stringify(books(x),(key,value:unknown)=>['expires','order'].includes(key)?undefined:value)) as object;
      expect(plain(s)).toEqual(plain(long));
    }
    expect(one(s).status).toBe('effective');
    expect(row(s)?.operational).toBe(true);
    expect(s.businesses.events.some(e=>e.message.includes('suspended'))).toBe(false);
    // Not renewed, it stops in that month.
    play(left,2);
    expect(one(left).status).toBe('suspended');
  });
  it('is as if it was never signed once it is withdrawn, and starts nothing that has stopped',()=>{
    const s=opened('iso');play(s);
    const before=engine.hash(s);
    renew(s);
    const [signed]=engine.signedOrders(s);
    expect(engine.withdraw(s,{key:need(signed).key,action:need(signed).action,id:need(signed).id}).ok).toBe(true);
    expect(engine.hash(s)).toBe(before);
    play(s);
    expect(one(s).status).toBe('suspended');
    // The month after, it is renewed and started again a month later, as before.
    renew(s);
    const restart=()=>engine.submitDecisions(structuredClone(s),{business:{action:'restart',id:1,month:month(s)}}).ok;
    expect(restart()).toBe(false);
    play(s);
    expect(one(s).status).toBe('suspended');
    expect(restart()).toBe(true);
  });
  it('lets its company be given capital in that month, as the other families do',()=>{
    const s=competing(),now=month(s),capital=()=>engine.submitDecisions(structuredClone(s),{entityOrders:[{id:2,month:now,action:'capitalize',amount:1000000}]}).ok;
    const carry=need(s.entityBooks?.services?.desks.find(d=>d.id===2)?.history.at(-1)?.merchant).carry;
    expect(capital()).toBe(true);
    carry.expires=now;
    expect(capital()).toBe(false);
    const d=need(s.entityBooks?.services?.desks.find(x=>x.id===2));
    sign(s,{service:{month:now,lines:[{id:2,policy:d.policy,merchant:{action:'renew',processor:'atlas',expires:MORE,verified:true}}]}});
    expect(capital()).toBe(true);
  });
  it('and goes on taking it past the month it was first signed to, once renewed',()=>{
    const b=companyBench(),s=b.opening(),x=lineOf('merchantSub'),ends=month(s)+16;
    const id=need(b.authorize(s,{...x,terms:{...x.terms,merchant:{...need(x.terms.merchant),expires:ends}}})[0]);
    b.form(s,id);b.open(s,id);b.play(s,2);
    const d=need(s.entityBooks?.services?.desks.find(y=>y.id===id));
    b.sign(s,{service:{month:month(s),lines:[{id,policy:d.policy,merchant:{action:'renew',processor:need(x.terms.merchant).processor,expires:ends+40,verified:true}}]}});
    while(month(s)<=ends+1)b.play(s);
    expect(b.caseOf(s,id).status).toBe('effective');
    b.sign(s,b.batch(s,[id,'capitalize',1000000]));b.play(s);
    expect(b.settled(s,id)).toMatchObject({action:'capitalize',amount:1000000});
  });
  it('does not start a business that an incident had stopped in the month its agreement ends',()=>{
    const s=opened('iso');play(s);
    one(s).status='suspended';
    renew(s);
    expect(engine.submitDecisions(structuredClone(s),{business:{action:'restart',id:1,month:month(s)}}).ok).toBe(false);
    play(s);
    expect([one(s).status,row(s)?.operational]).toEqual(['suspended',false]);
  });
});
