/** Single bank at constant rates. Keep the archive, measure the worker handover separately. */
import { ownershipTest } from '../src/corporate/register';
import assert from 'node:assert/strict';
import { bankConfig } from '@denovo/config';
import { post, credit, debit, createEngine, encodeTree, incomeStatement, journalFrom, marketRatesFromMacro, money } from '../src/index';

const engine = createEngine(bankConfig, { checkInvariants: true });
const group = process.argv.includes('--bhc');
const state = engine.newGame({
  seed: 'GOLDEN-1', bankName: 'Golden State Bank', homeState: 'CA', countyDeposits: 2_000_000_000,
  commonStock: money.fromDollars(10_000_000), surplus: money.fromDollars(90_000_000), preOpeningCosts: money.fromDollars(1_500_000),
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
  global.gc?.();
  const { heapUsed, arrayBuffers, rss } = process.memoryUsage();
  console.log({ years, hash, heapUsed, arrayBuffers, rss, bytes: bytes.length, periods: ledger.periods.length,
    common:size(state.common), registers:state.common.registers.length,
    restrictions:size(state.bank.tax.limits??[]), valuations:state.valuation.history.length, appraisals:state.valuation.appraisals.length, valuationBytes:size(state.valuation),
    instruments:size(state.bank.finance), postings:state.bank.finance.postings.length, ratings:size(state.ratings), reviews:state.ratings.bank.history.length, distributions: size(state.distributions), paid: state.distributions.orders.filter(o => o.paid !== null).length, governance: size(state.governance), archive: size(ledger.periods), schedules: size(state.closes), parent: size(state.organization.parent), journal: size(ledger.journal), retained: months - journalFrom(ledger),
    summaries: state.summaries.length, snapshot: snapshot().length, handoverMs: median(() => engine.loadForecast(snapshot())),
    publicCopyMs: median(() => engine.forecastState(state)), forecastMs: median(() => engine.forecast(state, { months: 24 })) });
  engine.advanceMonth(state);
  engine.advanceMonth(copy);
  assert.equal(engine.hash(copy), engine.hash(state));
}
