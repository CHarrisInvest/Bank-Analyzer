import {coverage,tracking,sectorReturn,discover} from '../src/corporate/exchange';
import {electorate} from '../src/corporate/shareholders';
/** Single bank at constant rates. Keep the archive, measure the worker handover separately. */
import {floatEvidence} from '../src/corporate/access';
import { ownershipTest } from '../src/corporate/register';
import assert from 'node:assert/strict';
import { bankConfig } from '@denovo/config';
import { post, credit, debit, createEngine, encodeTree, incomeStatement, journalFrom, marketRatesFromMacro, money } from '../src/index';

const engine = createEngine(bankConfig, { checkInvariants: true });
const access=process.argv.includes('--public');
const group = process.argv.includes('--bhc');
const state = engine.newGame({
  seed: 'GOLDEN-1', bankName: 'Golden State Bank', homeState: 'CA', countyDeposits: 2_000_000_000,
  commonStock: money.fromDollars(10_000_000), surplus: money.fromDollars(access?230_000_000:90_000_000), preOpeningCosts: money.fromDollars(1_500_000),
  rates: marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0421, treasury5y: 0.0411, treasury10y: 0.0447, treasury30y: 0.0495 }),
});
if (group) assert.ok(engine.submitDecisions(state, { filings: { bhc: true } }).ok);
if (process.argv.includes("--distributions")) {
  // Invented one-time service revenue creates earned capacity. Keep cash in reserves.
  assert.ok(engine.submitDecisions(state,{modes:{securities:'manual',funding:'manual'},minimumCashShareOfDeposits:0.15}).ok);
  const roles = engine.catalog.roles;
  const revenue = money.fromDollars(20_000_000);
  post(engine.catalog.chart,state.bank.ledger,{period:0,phase:'accrual',source:'fixture.revenue',
    lines:[debit(roles.cash,revenue),credit(roles.serviceCharges,revenue)]});
  engine.advance(state,{target:{months:6},stopOn:[]});
  for (const entity of (group ? [1,2] : [1]) as (1|2)[]) assert.ok(engine.submitDecisions(state,{dividend:{
    action:"policy",entity,authorized:true,lag:1,seekExcess:true,mode:"policy",policy:{kind:"fixed",cents:entity === 1 ? 2 : 1},limit:money.fromDollars(500000)
  }}).ok);
}
if(process.argv.includes('--ratings')){
  if(group&&state.meta.monthIndex===0) engine.advance(state,{target:{months:6},stopOn:[]});
  for(const entity of (group?[1,2]:[1]) as (1|2)[]) assert.ok(engine.submitDecisions(state,{rating:{action:'request',entity,authorized:true}}).ok);
}
if(process.argv.includes('--instruments')){
  if(!state.meta.monthIndex)engine.advanceMonth(state);
  assert.ok(engine.submitDecisions(state,{instrument:{action:'issue',authorized:true,entity:1,
    amount:money.fromDollars(1000000),kind:'perpetual',months:0,rate:'hybrid'}}).ok);
}
function median(run: () => unknown) {
  run();
  const times = Array.from({ length: 5 }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  });
  return times.sort((a,b) => a-b)[2];
}
const size = (value: unknown) => {
  const { json, binary } = encodeTree(value);
  return Buffer.byteLength(json) + binary.length;
};
if (process.argv.includes('--common')) {
  if (!state.meta.monthIndex) engine.advanceMonth(state);
  // A single controlling subscription followed by dated participation.
  const issuer = group ? 2 : 1;
  for (const action of ['placement','rights','employee','director'] as const) {
    const quote = engine.common(state).prices.find(p => p.action === action)?.quote;
    if (!quote?.available) {
      console.log({action,unavailable:true,price:quote?.price,reason:quote?.reason});
      continue;
    }
    const shares = action === 'placement' ? 30000000 : 50000;
    const command = { authorized: true, action, issuer, price: quote.price, shares, minimum: 1,
      settle: state.meta.monthIndex + 2 } as const;
    const preview = () => engine.previewCommon(state, command, { months: 12 });
    const ms = median(preview);
    const start = performance.now();
    assert.ok(engine.submitDecisions(state, { common: command }).ok);
    const authorizeMs = performance.now() - start;
    engine.advance(state, {target:{months:3},stopOn:[]});
    const order = state.common.orders.at(-1);
    assert.equal(order?.status, 'settled', order?.reason);
    const register = state.common.registers.at(-1);
    assert.ok(register);
    console.log({action,authorizeMs,previewMs:ms,holders:register.positions.length,net:order.result?.net,
      ownershipMs: median(()=>ownershipTest(state.common.registers.slice(0,-1),register,bankConfig.common)),
      shift:order.result?.shift.shift,limits:state.bank.tax.limits?.length});
  }
}
if (process.argv.includes("--common") && group) {
  assert.ok(state.bank.tax.limits?.length);
  assert.ok(state.organization.parent?.tax.limits?.length);
}
let programOpening: typeof state | undefined;
if(access){
  engine.advance(state,{target:{months:24-state.meta.monthIndex},stopOn:[]});
  const price=engine.common(state).prices.find(x=>x.action==='ipo')?.quote?.price;
  assert.ok(price);
  const issuer=group?2:1;
  const start=engine.hash(state);
  for(const tier of ['private','otc','national','premier'] as const){
    const copy=structuredClone(state);
    if(tier!=='private'){
      const common={authorized:true,action:'ipo',issuer,tier,shares:10000000,price,minimum:1,settle:26} as const;
      const preview=()=>engine.previewCommon(state,common,{months:24});
      const projected=preview();
      assert.equal(engine.hash(state),start);
      const ms=median(preview);
      const t=performance.now();
      assert.ok(engine.submitDecisions(copy,{common}).ok);
      const authorizeMs=performance.now()-t;
      engine.advance(copy,{target:{months:3},stopOn:[]});
      const o=copy.common.orders.at(-1);
      assert.equal(o?.status,'settled',o?.reason);
      console.log({tier,authorizeMs,previewMs:ms,price,gross:o.final?.gross,net:o.final?.net,fees:o.final?.fees,
        shares:o.final?.filled,dilution:o.result?.dilution,epsMonths:projected.comparison?.epsMonths,
        bookMonths:projected.comparison?.bookMonths});
      if (tier === 'premier') {
        if (process.argv.includes('--programs')) programOpening = structuredClone(copy);
        Object.assign(state, copy);
      }
    }
    engine.advance(copy,{target:{months:39-copy.meta.monthIndex},stopOn:[]});
    const book=copy.access.at(-1);
    const annual=(book?.recurring??0)*12;
    const v=copy.valuation.history.at(-1);
    const row=copy.common.registers.at(-1);
    assert.ok(v&&row);
    console.log({tier,annual,revenue:book?.revenue,income:v.power.reportedCommon,eps:v.power.reportedCommon/row.shares,
      tbvps:v.result.tbvps,price:v.result.price,leverage:copy.bank.capital?.leverageRatio,cet1:copy.bank.capital?.cet1,
      records:book?.records,positions:row.positions.length,float:book?.evidence.float,
      floatMs:median(()=>floatEvidence(bankConfig.access,row,book?.evidence.value??null,row.shares))});
    if(tier!=='private'){
      const start=structuredClone(copy);
      for(let n=0;!start.trading.rows.at(-1)?.volume&&n<12;n++)engine.advanceMonth(start);
      const x=start.trading.rows.at(-1);
      if(x?.price)for(const action of ['followOn','atm','market','tender','accelerated','split'] as const){
        const trial=structuredClone(start);
        const settle=trial.meta.monthIndex+2;
        const common={authorized:true,issuer,action,settle,
          price:action==='split'?0:Math.round(x.price*(action==='tender'?1.15:action==='market'||action==='accelerated'?1.3:action==='atm'?.7:.92)),
          shares:action==='split'?x.shares:action==='atm'||action==='followOn'?500000:10000,minimum:action==='split'?0:1,
          ...(action==='market'||action==='atm'?{until:settle+2}:{})} as const;
        const preview=()=>engine.previewCommon(start,common,{months:12});
        const comparison=preview().comparison;
        if(!engine.submitDecisions(trial,{common}).ok){
          console.log('Program',JSON.stringify({tier,action,status:'refused'}));continue;
        }
        const restore=engine.load(engine.save(trial));
        for(const s of [trial,restore])engine.advance(s,{target:{months:6},stopOn:[]});
        assert.equal(engine.hash(trial),engine.hash(restore));
        const o=trial.common.orders.find(y=>y.terms.settle===settle);
        const book=o?.final,e=o?.result;
        console.log('Program',JSON.stringify({tier,action,status:o?.status,reason:o?.reason,volume:book?.q.market?.volume,price:book?.price,
          gross:book?.gross,fees:book?.fees,net:e?.net,impact:e?.impact,filled:book?.filled,
          dilution:e?.dilution,tbv:e?e.proFormaTbvps-e.tbvps:null,eps:e?e.proFormaEps-e.forwardEps:null,
          epsMonths:comparison?.epsMonths,bookMonths:comparison?.bookMonths,
          transactions:trial.common.orders.filter(y=>y.result&&y.terms.action===action).length,
          cet1:trial.bank.capital?.cet1,earnings:trial.valuation.history.at(-1)?.power.reportedCommon,
          bytes:engine.save(trial).length,packet:engine.forecastPacket(trial).length,previewMs:median(preview)}));
      }
    }
    const paired=structuredClone(copy);
    engine.advance(paired,{target:{months:48},stopOn:[]});
    const rows=paired.trading.rows;
    const returns=tracking(rows);
    const gaps=rows.filter(x=>x.earningsEffect);
    const mean=(values:number[])=>values.reduce((a,x)=>a+x,0)/Math.max(1,values.length);
    const closes=rows.filter(x=>x.price);
    const r=bankConfig.trading;
    console.log('Performance',JSON.stringify({tier,...returns,analysts:mean(rows.map(x=>x.analysts)),
      deviation:mean(closes.map(x=>Math.abs(x.deviation??0))),volume:mean(rows.map(x=>x.volume)),announcements:gaps.length,
      response:mean(gaps.map(x=>Math.abs(x.earningsEffect))),beta:tier==='private'?null:r[tier].beta,
      equityShock:tier==='private'?null:r[tier].beta*sectorReturn(r.sector,{equity:-0.1,slope:0,stress:0,credit:0,failures:0}),
      last:rows.at(-1)?.price,indices:rows.at(-1)?.index.members,meetings:paired.trading.meetings.length}));
    if(tier!=='private'){
      // Same starting ownership. Hold two cents, then cut to one or maintain.
      const policy=(cents:number)=>({action:'policy',entity:1,authorized:true,mode:'policy',lag:1,
        seekExcess:true,limit:money.fromDollars(500000),policy:{kind:'fixed',cents}} as const);
      const path=structuredClone(copy);
      assert.ok(engine.submitDecisions(path,{dividend:policy(2)}).ok);
      engine.advance(path,{target:{months:6},stopOn:[]});
      const control=structuredClone(path);
      assert.ok(engine.submitDecisions(path,{dividend:policy(1)}).ok);
      for(const sample of [path,control])engine.advance(sample,{target:{months:3},stopOn:[]});
      const cut=path.trading.rows.findLast(x=>x.dividend.kind==='cut');
      console.log('Distribution',JSON.stringify({tier,cut:cut?.dividend,control:control.trading.rows.at(-1)?.price,changed:path.trading.rows.at(-1)?.price}));
    }
  }
}
// Keep the ordinary public checkpoints untouched. This is a separate
// repeated-program continuation on the same invented premier issuer.
if (process.argv.includes('--programs')) {
  assert.equal(state.organization.listing, 'premier');
  assert.ok(programOpening);
  const repeated = programOpening;
  assert.equal(repeated.meta.monthIndex,27);
  for (const years of [10, 30, 50]) {
    while (repeated.meta.monthIndex < years * 12) {
      const m = repeated.meta.monthIndex;
      if (m % 12 === 6 && repeated.trading.rows.at(-1)?.volume) {
        engine.submitDecisions(repeated, { common: {
          issuer: 1, action: 'atm', authorized: true, shares: 500_000, price: 100,
          minimum: 1, settle: m + 2, until: m + 5,
        } });
      }
      engine.advanceMonth(repeated);
    }
    const bytes = engine.save(repeated);
    const restored = engine.load(bytes);
    const packet = engine.forecastPacket(repeated);
    assert.equal(engine.hash(restored), engine.hash(repeated));
    assert.deepEqual(engine.forecastPacket(restored), packet);
    assert.deepEqual(engine.forecast(engine.loadForecast(packet), { months: 24 }), engine.forecast(repeated, { months: 24 }));
    console.log('Repeated programs', JSON.stringify({
      years, orders: repeated.common.orders.length, registers: repeated.common.registers.length,
      positions: engine.common(repeated).holders.length, bytes: bytes.length, packet: packet.length,
      commonMs: median(() => engine.common(repeated)), pricesMs: median(() => engine.prices(repeated, 100_000)),
    }));
    for (const game of [repeated, restored]) engine.advance(game, { target: { months: 6 }, stopOn: [] });
    assert.equal(engine.hash(restored), engine.hash(repeated));
  }
}
for (const years of [10, 30, 50]) {
  const months = years * 12;
  engine.advance(state, { target: { months: months - state.meta.monthIndex }, stopOn: [] });
  assert.equal(state.meta.monthIndex, months);
  const ledger = state.bank.ledger;
  if (group) assert.ok(state.organization.parent);
  const hash = engine.hash(state);
  const bytes = engine.save(state);
  const copy = engine.load(bytes);
  assert.equal(engine.hash(copy), hash);
  const snapshot = () => engine.forecastPacket(state);
  const held = engine.loadForecast(snapshot());
  assert.deepEqual(engine.forecast(held, { months: 24 }), engine.forecast(state, { months: 24 }));
  assert.equal(engine.hash(state), hash);
  for (let from = 0; from < months; from += 12) {
    const statement = (book: typeof ledger) => incomeStatement(engine.catalog.chart, book, from, from + 11);
    assert.deepEqual(statement(copy.bank.ledger), statement(ledger));
    for (const scope of group ? ['company', 'parent', 'consolidated'] as const : ['bank'] as const) {
      const request = { scope, to: from + 11, span: 'year' } as const;
      assert.deepEqual(engine.statements(copy, request), engine.statements(state, request));
    }
  }
  if(access){
    const last=state.trading.rows.at(-1), reg=state.common.registers.at(-1);
    assert.ok(last&&reg);
    const r=bankConfig.trading;
    const january=structuredClone(state);
    engine.advance(january,{target:{months:6},stopOn:[]});
    const guide={action:'issue',year:engine.calendar.year(january.meta.monthIndex),issuer:1,authorized:true,ranges:{eps:[20,40] as [number,number]}} as const;
    const preview=()=>engine.previewDisclosure(january,guide,{months:12});
    console.log('Tape',JSON.stringify({years,trading:size(state.trading),rows:state.trading.rows.length,
      releases:state.trading.releases.length,meetings:state.trading.meetings.length,
      registerUs:1000*Number(median(()=>electorate(reg,r.market.passive))),
      coverageUs:1000*Number(median(()=>coverage(r,last.tier,last.cap,true,false))),
      discoveryUs:1000*Number(median(()=>discover(r.market,last.base??1,last.fair,last.liquidity?.speed??0,last.sector,last.news,last.shock,0,last.overlay,0,last.shares))),
      investorMs:median(()=>engine.trading(state)),previewMs:preview().result.ok?median(preview):null}));
  }
  global.gc?.();
  const { heapUsed, arrayBuffers, rss } = process.memoryUsage();
  console.log({ years, hash, heapUsed, arrayBuffers, rss, bytes: bytes.length, periods: ledger.periods.length,
    access:size(state.access), common:size(state.common), registers:state.common.registers.length,
    restrictions:size(state.bank.tax.limits??[]), valuations:state.valuation.history.length, appraisals:state.valuation.appraisals.length, valuationBytes:size(state.valuation),
    instruments:size(state.bank.finance), postings:state.bank.finance.postings.length, ratings:size(state.ratings), reviews:state.ratings.bank.history.length, distributions: size(state.distributions), paid: state.distributions.orders.filter(o => o.paid !== null).length, governance: size(state.governance), archive: size(ledger.periods), schedules: size(state.closes), parent: size(state.organization.parent), journal: size(ledger.journal), retained: months - journalFrom(ledger),
    summaries: state.summaries.length, snapshot: snapshot().length, handoverMs: median(() => engine.loadForecast(snapshot())),
    publicCopyMs: median(() => engine.forecastState(state)), forecastMs: median(() => engine.forecast(state, { months: 24 })) });
  engine.advanceMonth(state);
  engine.advanceMonth(copy);
  assert.equal(engine.hash(copy), engine.hash(state));
}
