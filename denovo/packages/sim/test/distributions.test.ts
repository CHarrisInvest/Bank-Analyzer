import { bankConfig, dividendSchema, ENFORCEMENT_ACTIONS, type DividendCommand } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createEngine, credit, debit, marketRatesFromMacro, money, post, type GameState, type NewGameSetup } from '../src/index';
import { maxPayoutShare } from '../src/bank/capital';
import { groupPayout } from '../src/corporate/capital';
import { allocations, policyAmount } from '../src/corporate/dividends';
import { capacity, incomeWindow, remaining } from '../src/corporate/payout';
import { earningsRoom } from '../src/corporate/settlement';
const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'APPLICATIONS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
const file = (s: GameState, kind: 'bhc' | 'fhc') => engine.submitDecisions(s, { filings: { [kind]: true } }).ok;
const reload = (s: GameState) => {
  const copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(engine.hash(s));
  return copy;
};
function required<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) throw Error('Missing fixture value');
  return value;
}
function profitable(group=false) {
  const s = engine.newGame(setup);
  expect(engine.submitDecisions(s,{modes:{securities:"manual",funding:"manual"},minimumCashShareOfDeposits:0.15}).ok).toBe(true);
  if (group) expect(file(s,'bhc')).toBe(true);
  post(catalog.chart,s.bank.ledger,{period:0,phase:'accrual',source:'fixture.revenue',
    lines:[debit(catalog.roles.cash,$(10e6)),credit(catalog.roles.serviceCharges,$(10e6))]});
  play(s,group ? 4 : 3);
  if (group) expect(s.organization.issuer).toBe(2);
  return s;
}
const submit = (s: GameState,dividend: DividendCommand) => engine.submitDecisions(s,{dividend}).ok;
const special = (s: GameState,entity: 1|2,lag=0,amount=10000123): DividendCommand =>
  ({ action:'special',entity,amount,authorized:true,lag,declare:s.meta.monthIndex,seekExcess:false });
const policy = {action:'policy',entity:1,authorized:true,lag:0,seekExcess:false,mode:'policy',
  policy:{kind:'fixed',cents:1},limit:$(100000)} as const;
const last = (s:GameState) => required(s.distributions.orders.at(-1));
describe('common authority and delivery',() => {
  it.each(['manual','policy','delegated'] as const)('always asks in %s and observes the ordinary mandate',mode => {
    const s = profitable();
    const dividend = { ...policy,mode };
    const before = engine.hash(s);
    expect(dividendSchema.safeParse({...dividend,authorized:false}).success).toBe(false);
    expect(engine.previewBoard(s,{dividend}).result.ok).toBe(true);
    expect(engine.previewDividend(s,dividend).forecast?.distributions.flat().length).toBeGreaterThan(0);
    expect(engine.hash(s)).toBe(before);
    expect(submit(s,dividend)).toBe(true);
    play(s,2);
    expect(last(s)).toMatchObject(mode === 'manual' ? {status:'omitted'} : {declared:4,paid:4,amount:3000000});
    if (mode === 'manual') {
      play(s);
      expect(submit(s,{action:'declare',entity:1,authorized:true})).toBe(true);
      play(s,2);
      expect(last(s).paid).toBe(7);
    }
    reload(s);
  });
  it('preserves a pending non-objection and deferred external obligation through recovery',() => {
    let s = profitable();
    expect(submit(s,special(s,1,2))).toBe(true);
    play(s);
    expect(last(s)).toMatchObject({status:'pending',review:{filed:3,decides:4,nonObjection:true}});
    const before = engine.hash(s);
    const f = engine.forecast(s,{months:5});
    expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:5})).toEqual(f);
    expect(engine.hash(s)).toBe(before);
    s = reload(s);
    play(s);
    expect(last(s)).toMatchObject({declared:4,due:6,paid:null});
    expect(submit(s,{action:'cancel',entity:1,id:1,authorized:true})).toBe(false);
    const paid = reload(s);
    play(s,4);
    play(paid,4);
    expect(engine.hash(paid)).toBe(engine.hash(s));
    expect(s.governance.quarters.map(q => q.distributions)).toEqual([0,0,last(s).amount]);
    expect(s.bank.ledger.periods.flatMap(r => r.equityMoves).filter(m => m.source === 'bank.dividendDeclared')).toHaveLength(1);
    expect(engine.statements(s,{scope:'bank',to:6}).cashFlow.detail.financing.capitalAndDistributions).toBe(-last(s).amount);
    expect(engine.distributions(s).company.years.map(y => y.paid)).toEqual([0,last(s).amount]);
    reload(s);
  });
  it('cancels only before declaration and blocks stale and refused mandates',() => {
    const s = profitable();
    expect(submit(s,{...special(s,1),seekExcess:true} as DividendCommand)).toBe(true);
    play(s);
    expect(submit(s,{action:'cancel',entity:1,id:1,authorized:true})).toBe(true);
    expect(submit(s,{...policy,limit:$(10e6)})).toBe(false);
    expect(s.governance.minutes.at(-1)?.decision).toBe('counter');
    expect(submit(s,{...special(s,1),declare:10} as DividendCommand)).toBe(true);
    play(s,7);
    expect(s.distributions.orders.map(o => o.status)).toEqual(['cancelled','omitted']);
    expect(last(s).reason).toMatch(/Expired/);
    expect(s.bank.ledger.journal.filter(e => e.source.includes('dividend'))).toHaveLength(0);
    reload(s);
  });
  it('keeps a denied proposal out of the books and retries a constrained payment once',() => {
    const s = profitable();
    expect(submit(s,special(s,1,1))).toBe(true);
    play(s,2);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
    play(s);
    expect(last(s).status).toBe('arrears');
    const copy = reload(s);
    copy.enforcement.action = 0;
    play(copy,2);
    expect(last(copy).paid).toBe(6);
    expect(copy.distributions.events.filter(e => e.status === 'paid')).toHaveLength(1);
  });
  it('rejects a loss-funded de novo dividend even with excess review',() => {
    const s = engine.newGame(setup);
    play(s);
    expect(submit(s,{...special(s,1),seekExcess:true} as DividendCommand)).toBe(true);
    play(s,3);
    expect(last(s)).toMatchObject({status:'denied',declared:null,review:{decides:3,excess:true}});
    expect(last(s).reason).toMatch(/retained/);
  });
  it('eliminates upstream accrual and payment, clears parent bills and counts only the external leg',() => {
    let s = profitable(true);
    expect(submit(s,special(s,1,1,$(500000)))).toBe(true);
    play(s,2);
    expect(last(s),last(s).reason).toMatchObject({internal:true,declared:5,due:6,paid:null});
    expect(engine.organization(s).books).toMatchObject({due:$(500000),parent:{cash:0}});
    s = reload(s);
    play(s);
    const books = required(engine.organization(s).books);
    expect(books.parent.cash).toBeGreaterThan($(480000));
    expect(books.consolidated.cash).toBe(books.bank.cash+books.parent.cash);
    expect(s.organization.parent?.unpaidSince).toBeNull();
    expect(engine.statements(s,{scope:'company',to:6}).cashFlow.detail.financing.capitalAndDistributions).toBe(0);
    s = reload(s);
    const prior = engine.hash(s);
    const limits = engine.distributions(s,10000123).limits;
    const parentLimit = required(limits[1]);
    expect(parentLimit.statutory).toBeNull();
    expect(parentLimit.cash).toBe(books.parent.cash);
    expect(parentLimit.measured.group?.capital).toEqual(s.organization.parent?.review?.capital);
    expect(parentLimit.after?.group?.capital.tangibleEquity).toBe(books.consolidated.equity-10000123);
    expect(limits[0]?.after?.group?.capital.tangibleEquity).toBe(books.consolidated.equity);
    expect(engine.hash(s)).toBe(prior);
    expect(submit(s,special(s,2,1))).toBe(true);
    expect(s.governance.minutes.at(-1)).toMatchObject({entity:2,cash:books.parent.cash,equity:books.parent.equity});
    play(s);
    expect(last(s).declared,last(s).reason).toBe(7);
    const parent = required(engine.organization(s).books).parent;
    expect(s.organization.parent?.review?.capacity).toBe(parent.cash - last(s).amount);
    s = reload(s);
    play(s);
    const report = engine.statements(s,{scope:'company',to:8,span:'quarter'});
    expect(report.cashFlow.detail.financing.capitalAndDistributions).toBe(-last(s).amount);
    expect(s.governance.quarters.at(-1)?.distributions).toBe(last(s).amount);
    expect(engine.distributions(s).company.years.at(-1)?.special).toBe(last(s).amount);
    reload(s);
  });
});
describe('capacity and exact allocation',() => {
  it.each([[0.025,0.6,1],[0.01875,0.4,0.6],[0.0125,0.2,0.4],[0.00625,0,0.2]])('holds the exact %s boundary',(edge,at,above) => {
    expect([-Number.EPSILON,0,Number.EPSILON].map(delta => maxPayoutShare(bankConfig.capital,Number(edge)+delta))).toEqual([at,at,above]);
  });
  it('never spends CBLR grace or payroll twice',() => {
    const s = profitable();
    const before = engine.hash(s);
    const position = capacity(catalog,s,3,{entity:1,internal:false,amount:10000});
    expect(position.after?.cap.period).toBe(3);
    expect(engine.hash(s)).toBe(before);
    expect(position.statutory).toBe(position.window.income-setup.preOpeningCosts);
    expect(remaining({...incomeWindow(s,3,true),eligible:101,used:13,bonus:5},0.4)).toBe(22);
  });
  it('retains only two prior calendar years plus closed YTD',() => {
    const s = profitable();
    play(s,29);
    const window = s.bank.ledger.periods.filter(r => r.period >= 6);
    expect(earningsRoom(s.bank.ledger,{calendar:engine.calendar,month:s.meta.monthIndex})).toBe(Math.max(0,window.reduce((v,r)=>v+r.netIncome,0)));
  });
  it('uses calendar anniversaries and precise shareholder cents',() => {
    expect(policyAmount({kind:'fixed',cents:10,growth:{rate:0.15}},0,5,2)).toBe(70);
    expect(policyAmount({kind:'fixed',cents:10,growth:{cents:2}},0,5,2)).toBe(70);
    expect(policyAmount({kind:'payout',rate:0.29},50,5,1)).toBe(15);
    expect(policyAmount({kind:'payout',rate:0.5},-1,5,1)).toBe(0);
    const s = profitable();
    submit(s,special(s,1));
    fc.assert(fc.property(fc.integer({min:1,max:Number.MAX_SAFE_INTEGER}),amount => {
      expect(allocations({...last(s),amount}).reduce((v,r)=>v+r.amount,0)).toBe(amount);
    }));
  });
});

it('tracks consecutive ordinary increases, cuts, omissions and resumption independently of specials',() => {
  const s = profitable();
  const growth = { ...policy,limit:$(200000),seekExcess:true,policy:{kind:'fixed',cents:1,growth:{cents:1}} } as const;
  expect(submit(s,growth)).toBe(true);
  play(s,39);
  const years = engine.distributions(s).company.years;
  expect(engine.valuation(s).current?.claim.streak).toBe(years.at(-1)?.streak);
  expect(years.map(y => y.streak),JSON.stringify(s.distributions.events.filter(e => e.status === "omitted" || e.status === "denied"))).toEqual([0,0,1,2]);
  expect(submit(s,{...policy,seekExcess:true})).toBe(true);
  play(s,3);
  expect(submit(s,{...policy,policy:{kind:'none'}})).toBe(true);
  expect(submit(s,{...special(s,1),seekExcess:true} as DividendCommand)).toBe(true);
  play(s,3);
  expect(submit(s,{...policy,seekExcess:true})).toBe(true);
  play(s,3);
  const history = engine.distributions(s).company;
  expect(history.events.slice(-3).map(e => e.kind)).toEqual(['cut','suspension','resumption']);
  expect(history.years.at(-1)?.special).toBeGreaterThan(0);
  reload(s);
});
it('retains the external record date through a share exchange and discards predecessor authority',() => {
  const s = engine.newGame(setup);
  expect(file(s,'bhc')).toBe(true);
  post(catalog.chart,s.bank.ledger,{period:0,phase:'accrual',source:'fixture.revenue',
    lines:[debit(catalog.roles.cash,$(10e6)),credit(catalog.roles.serviceCharges,$(10e6))]});
  play(s);
  expect(submit(s,special(s,1,2))).toBe(true);
  play(s,3);
  expect(s.organization.issuer).toBe(2);
  expect(last(s)).toMatchObject({internal:false,declared:2,paid:null});
  const copy = reload(s);
  play(copy,2);
  expect(copy.distributions.events).toContainEqual(expect.objectContaining({month:4,status:"arrears"}));
  expect(last(copy).paid).toBe(5);
  expect(copy.governance.quarters.at(-1)?.distributions).toBe(last(copy).amount);
  expect(engine.statements(copy,{scope:'company',to:5}).cashFlow.detail.financing.capitalAndDistributions).toBe(-last(copy).amount);
  reload(copy);
});

it('rejects altered payout instructions, forged clearances and duplicate delivery on load',() => {
  const s = profitable();
  expect(submit(s,special(s,1,2))).toBe(true);
  play(s,2);
  for (const change of [
    (g:GameState) => last(g).amount++,
    (g:GameState) => required(last(g).review).result = 'denied',
    (g:GameState) => last(g).paid = 5,
    (g:GameState) => g.distributions.orders.push(last(g)),
    (g:GameState) => g.governance.minutes.pop(),
  ]) {
    const copy = structuredClone(s);
    change(copy);
    expect(() => engine.load(engine.save(copy))).toThrow();
  }
});
it('counts previous declarations once, separately from the new quarter and parent plan',() => {
  const s = profitable(true);
  expect(submit(s,special(s,1,0,$(300000)))).toBe(true);
  play(s,2);
  expect(last(s).paid).toBe(5);
  expect(incomeWindow(s,6,true)).toMatchObject({previous:$(300000),used:0});
  expect(incomeWindow(s,6,false)).toMatchObject({previous:0,used:0});
  expect(engine.statements(s,{scope:'bank',to:5}).distributions.declared).toBe($(300000));
  expect(engine.statements(s,{scope:'company',to:5}).distributions.declared).toBe(0);
  expect(engine.organization(s).liquidity?.unpaid).toBe(0);
  expect(submit(s,special(s,2,0,$(400000)))).toBe(true);
  play(s);
  expect(last(s).reason).toMatch(/cash/);
  expect(last(s).declared).toBeNull();
  reload(s);
});

it('lets a memorandum extend existing review without creating a new prohibition',() => {
  const s = profitable();
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('informal');
  expect(submit(s,special(s,1))).toBe(true);
  play(s);
  expect(last(s).review?.decides).toBe(5);
  play(s,32);
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('informal');
  expect(capacity(catalog,s,36,{entity:1,internal:false,amount:1}).nonObjection).toBe(false);
});

it('lapses a bank proposal submitted before the exchange in the effective month',() => {
  const s = engine.newGame(setup);
  expect(file(s,'bhc')).toBe(true);
  play(s,3);
  expect(submit(s,special(s,1))).toBe(true);
  play(s);
  expect(last(s)).toMatchObject({status:'omitted',declared:null,internal:false});
  reload(s);
});

it.each([[0.053,0.6,1],[0.03975,0.4,0.6],[0.0265,0.2,0.4],[0.01325,0,0.2]])(
  'keeps the exact boundary under stress and surcharge at %s',(edge,at,above) => {
    expect([-Number.EPSILON,0,Number.EPSILON].map(delta => groupPayout(catalog,Number(edge)+delta,0.053))).toEqual([at,at,above]);
  });

it('keeps a cancelled quarterly instruction out of automatic forecasts and the next close',() => {
  const s = profitable();
  expect(submit(s,policy)).toBe(true);
  expect(submit(s,{action:'declare',entity:1,authorized:true})).toBe(true);
  expect(submit(s,{action:'cancel',entity:1,id:1,authorized:true})).toBe(true);
  const copy = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(copy,{months:3}).distributions.flat()).toEqual([]);
  play(s,3);
  expect(s.distributions.orders.map(o=>o.status)).toEqual(['cancelled']);
  reload(s);
});

it('clears excess over a rolled-off opening profit without waiving a later enforcement hold',() => {
  const s = profitable();
  play(s,27);
  const request = { ...special(s,1),seekExcess:true } as DividendCommand;
  expect(submit(s,request)).toBe(true);
  play(s,2);
  expect(last(s)).toMatchObject({status:'pending',review:{excess:true,nonObjection:true,decides:32}});
  const blocked = reload(s);
  blocked.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
  play(blocked);
  expect(last(blocked)).toMatchObject({status:'denied',declared:null});
  expect(last(blocked).reason).toMatch(/enforcement/);
  play(s);
  expect(last(s),last(s).reason).toMatchObject({status:'paid',declared:32,review:{result:'approved'}});
  reload(s);
});

it('does not turn a repeated special instruction into two payable claims', () => {
  const s = profitable();
  const request = special(s, 1, 1);
  expect(submit(s, request)).toBe(true);
  const saved = reload(s);
  const hash = engine.hash(saved);
  expect(submit(saved, request)).toBe(false);
  // A later rejection must also discard earlier valid parts of the draft.
  const rating = { entity: 1, action: 'request', authorized: true } as const;
  expect(engine.submitDecisions(structuredClone(saved), { rating }).ok).toBe(true);
  expect(engine.submitDecisions(saved, { rating, dividend: request }).ok).toBe(false);
  expect(engine.hash(saved)).toBe(hash);
  expect(submit(saved, { action: 'cancel', entity: 1, id: last(saved).id, authorized: true })).toBe(true);
  expect(submit(saved, request)).toBe(true);
  play(saved, 3);
  expect(saved.distributions.orders.map(o => o.status)).toEqual(['cancelled', 'paid']);
  expect(reload(saved).bank.ledger).toEqual(saved.bank.ledger);
});
