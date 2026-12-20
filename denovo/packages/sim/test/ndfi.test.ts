import { ndfiCurves } from '../src/businesses/ndfi-economics';
import { study } from '../bin/ndfi-study';
import { hex64, hashString } from '../src/core/hash';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import { bankConfig as cfg, businessCommandSchema, DECISION_AREAS, ndfiSchema, ndfiOrders } from '@denovo/config';
import { contract, engine, opening, play, sign, desk, row, terms, notices, line, installed } from '../bin/ndfi';
import { setup } from '../bin/treasury';
import { consensusPath, delegationDigest, type GameState } from '../src/index';
import { investorBase, clearNdfi, ndfiProduct as product } from '../src/businesses/ndfi';
import { postMortemView } from '../src/game/failure-views';
import { leafOf } from '../src/accounting/coa';
import { entriesBetween, post, debit, credit } from '../src/accounting/ledger';
import { cents } from '../src/core/money';

const c = engine.catalog, i = c.loans.findIndex(p => p.id === product);
function need<T>(v: T | null | undefined) {
  if (v === null || v === undefined) throw Error('Missing ndfi evidence');
  return v;
}
const statement = (s: GameState) => need(row(s)?.ndfi);
let saved: ReturnType<typeof engine.save> | undefined;
function active() {
  if (!saved) {
    const s = opening();
    play(s, 16);
    saved = engine.save(s);
  }
  return engine.load(saved);
}
it('keeps eight-month consent distinct from the six-month build, effectiveness and funding', () => {
  const s = engine.newGame(setup);
  play(s); sign(s, { business: { id: 1, month: 1, action: 'launch', terms } });
  play(s, 8);
  expect(s.businesses.cases[0]).toMatchObject({ filed: 1, earliest: 9, effective: null });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('expired');
  sign(s, { business: { id: 1, month: 10, action: 'renew' } }); play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(engine.businesses(s).cases[0]?.ndfi?.recommended).toBe(false);
  expect(desk(s)).toBeUndefined();
  expect(s.bank.loans.grid.ndfi).toBeUndefined();
  expect(engine.forecast(s, { months: 1 }).months).toHaveLength(1);
});
it('refuses the provider, leaves a Buy as proposed terms, and blocks unreviewed intake', () => {
  const refused = opening({ ...terms, ndfi: { ...contract, accepted: false } });
  expect(refused.businesses.cases[0]?.status).toBe('refused');
  engine.load(engine.save(refused));
  const buy = opening({ ...terms, route: { mode: 'buy', seller: 'other', priceCents: 100000, incomingBookCents: 5000000, integrationCents: 5000, integrationRisk: 0.1 } });
  expect(buy.businesses.cases[0]?.status).toBe('marketplace');
  expect(desk(buy)).toBeUndefined();
  const s = opening({ ...terms, ndfi: { ...contract, reviewed: false } });
  play(s, 9);
  expect(statement(s)).toMatchObject({ balance: 0, unused: 0, fees: 0, draw: 0 });
});
it('does not lend the policy floor or the matched funding credit', () => {
  const s = opening(terms, false);
  play(s, 16);
  expect(statement(s).input.cash).toBeLessThan(contract.limit);
  expect(statement(s)).toMatchObject({draw:0, won:0});
});
it('replays a signed hold once, preserves style, policy, manual overrides and preview isolation', () => {
  const s = active();
  sign(s, { style: 'chair' }); play(s);
  expect(row(s)?.policy.mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map(k => [k, 'policy'])) }); play(s);
  expect(row(s)?.policy.mode).toBe('policy');
  const service = { month: s.meta.monthIndex, lines: [{ id: 1, policy: { ...cfg.service.defaults, producers: 0 }, ndfi: { notices: [{ id: 1, status: 'normal' as const, hold: true }] } }] };
  const hash = engine.hash(s), preview = engine.previewService(s, service, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service });
  expect(engine.submitDecisions(s, { service }).ok).toBe(false);
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(copy)), { months: 2 })).toEqual(preview.forecast);
  play(s); play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(row(s)?.queue).toBeGreaterThan(0);
  expect(s.changes.some(x => x.control === 'business.fund_finance.service')).toBe(true);
  sign(s, { style: 'chair' }); play(s);
  expect(delegationDigest(s).some(x => x.control === 'business.fund_finance.service')).toBe(true);
});
it('protects a long active history, bounded packet and forced outlook without new random failures', () => {
  const s = active(); play(s, 37);
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(need(desk(packet)).history.length).toBeLessThan(need(desk(s)).history.length);
  expect(engine.forecast(packet, { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
  engine.playAlong(s, consensusPath(need(s.macro).outlook), 1);
  expect(statement(s).input.defaults).toEqual([]);
  play(s);
  engine.load(engine.save(s));
});
it('rejects altered collateral, duplicate cash, history, unused, fee and reserve evidence', () => {
  for (const change of [
    (s: GameState) => need(need(statement(s).book.lines[0]).investors[0]).uncalled++,
    (s: GameState) => statement(s).tape.push(need(statement(s).tape[0])),
    (s: GameState) => need(desk(s)?.history[5]?.ndfi).earned++,
    (s: GameState) => need(s.bank.loans.grid.ndfi).unused++,
    (s: GameState) => need(row(s)?.reserves).acl++,
    (s: GameState) => { const l = need(s.bank.ledger.journal.flatMap(e => e.lines).find(l => l.dims?.product === product)); Object.assign(l, { amount: l.amount + 1 }); }
  ]) {
    const s = active(); change(s);
    expect(() => engine.load(engine.save(s))).toThrow();
  }
});
it('carries retained draws through conversion and bars a double commitment', () => {
  const s = active();
  sign(s, { business: { action: 'convert', month: 28, id: 1, counterparty: 'provider', bankShare: 0.7, setupCents: 10000 } });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('runoff');
  expect(s.businesses.cases[1]?.terms.ndfi).toEqual(contract);
  expect(statement(s).won).toBe(0);
  expect(statement(s).balance).toBeGreaterThan(0);
  expect(engine.businesses(s).cases[0]?.economics?.sale.availableProceeds).toBe(0);
  play(s, 6);
  expect(engine.submitDecisions(s, { entityOrders: [{ month: 35, id: 2, action: 'commit', amount: 10000 }] }).ok).toBe(false);
  engine.load(engine.save(s));
});
it('keeps ndfi claims on bank failure without resolving independent lenders', () => {
  const s = active(), amount = cents(100000000000);
  post(c.chart, s.bank.ledger, { period: 28, phase: 'opex', source: 'test.loss', lines: [debit('8390', amount), credit(c.roles.cash, amount)] });
  play(s);
  expect(s.failure).toBeTruthy();
  const x = statement(s);
  expect(postMortemView(c, s)?.ndfi).toMatchObject({ funded: x.balance / 100, unused: x.unused / 100 });
  expect(x.charged).toBe(0);
});
it('reconciles the bank desk through a holding company, including parent eliminations and dated peers', () => {
  const s = active();
  sign(s, { filings: { bhc: true } }); play(s, 6);
  expect(engine.organization(s).structure).toBe('bhc');
  // Consolidation starts at legal formation. Reconcile the partial span
  // separately, then compare four full common periods.
  const initial = engine.profitability(s, { scope: 'consolidated', span: 'trailing' });
  expect(initial.from).toBeGreaterThan(engine.profitability(s, { scope: 'bank', span: 'trailing' }).from);
  expect(initial.health.find(x => x.name === line)?.interestIncome).toBe(need(desk(s)).history.filter(h => h.month >= initial.from)
    .reduce((n, h) => n + need(h.ndfi).interest + need(h.ndfi).earned, 0));
  play(s, 12);
  for (const method of ['revenue', 'rwa'] as const) for (const span of ['month', 'quarter', 'ytd', 'trailing'] as const) {
    const consolidated = engine.profitability(s, { scope: 'consolidated', span, method });
    const group = consolidated.health.find(x => x.name === line);
    expect(group).toBeDefined();
    const bank = engine.profitability(s, { scope: 'bank', span, method });
    expect(bank.health.find(x => x.name === line)?.interestIncome).toBe(group?.interestIncome);
    expect(bank.totals.net).toBe(bank.statement.income.totals.netIncome);
    expect(bank.totals.ftp).toBe(0);
    const records = need(desk(s)).history.filter(h => h.month >= bank.from && h.month <= bank.to);
    expect(group?.interestIncome).toBe(records.reduce((n, h) => n + need(h.ndfi).interest + need(h.ndfi).earned, 0));
    expect(group?.provision).toBe(records.reduce((n, h) => n + need(h.reserves).provision, 0));
    const parent = engine.profitability(s, { scope: 'parent', span });
    expect(parent.health.some(x => x.name === line)).toBe(false);
    expect(consolidated.totals.net).toBe(consolidated.statement.income.totals.netIncome);
    expect(consolidated.totals.ftp + consolidated.totals.allocated + consolidated.totals.overhead).toBe(0);
    if (consolidated.peer) expect(consolidated.peer.published).toBeLessThanOrEqual(consolidated.to);
    const productRows = engine.profitability(s, { span, scope: 'consolidated', dimension: 'product' }).health;
    expect(productRows.find(x => x.name === product)?.interestIncome).toBe(group?.interestIncome);
    expect(consolidated.statement.cashFlow.opening + consolidated.totals.cash).toBe(consolidated.statement.cashFlow.closing);
  }
  engine.load(engine.save(s));
});

it('checks the signed mandate, original term conversion, and independent specialty parameters',()=>{
  expect(c.loans[i]).toMatchObject({
    rate:{type:'floating',benchmark:'sofr',spread:0.02},fees:{upfront:0.0025},
    riskWeight:1,credit:{ttcNco:0.0001,severeNco:0.001,lgd:0.1,pdModel:'institutional',tiers:'commercial'},
    term:{months:24,ioMonths:24,amortMonths:60,balloon:true,refinancedShare:0.8},prepayment:{cpr:0},
    ledger:{balance:'1474',interestIncome:'4140'},callReport:{rcLine:'RC-C 9.a',y9cLine:'HC-C 9.a'}
  });
  expect(c.loanCommitmentConversion[i]).toBe(0.5);
  expect(cfg.material.sizes.ndfi_fund_finance?.median).toBe(2000000);
  expect(ndfiSchema.safeParse({...cfg.ndfi,extra:0}).success).toBe(false);
  for(const change of [{exclusive:false},{binding:false},{advance:0.8000001},{pledge:'warehouse/1'}])
    expect(businessCommandSchema.safeParse({id:1,month:1,action:'launch',terms:{...terms,ndfi:{...contract,...change}}}).success).toBe(false);
  expect(ndfiOrders.safeParse({notices:[{id:1,status:'liquidate',proceeds:1,failedAt:1}]}).success).toBe(false);
});

it('floors current LP eligibility, caps each investor and never counts excluded commitments',()=>{
  fc.assert(fc.property(fc.array(fc.record({uncalled:fc.integer({min:0,max:100000000}),failed:fc.boolean(),excluded:fc.boolean()}),{maxLength:10}),xs=>{
    const total=xs.reduce((n,x)=>n+x.uncalled,0);
    const eligible=xs.reduce((n,x)=>n+(x.failed||x.excluded?0:Math.min(x.uncalled,Math.floor(total/5))),0);
    const after=Number(BigInt(eligible)*14999994n/20000000n);
    expect(investorBase(xs,200000000,cfg.ndfi,0.8,0.5000006)).toEqual({uncalled:total,eligible,available:Math.min(200000000,Math.floor(after*4/5))});
  }));
});
it.each(['partner', 'liftout'] as const)('uses the %s route without a second advance or fee', mode => {
  const route = mode === 'partner' ? { mode, counterparty: 'processor', bankShare: 0.7, setupCents: 10000 } :
    { mode, producers: 1, rampMonths: 1, signingCents: 10000, guaranteesCents: 20000, portableClients: 10, disputeRisk: 0.2, attrition: 0.25 };
  const s = opening({ ...terms, route });
  play(s, 18);
  const rows = need(desk(s)).history;
  const signed = rows.reduce((n, h) => n + h.won*contract.limit, 0);
  expect(signed).toBeGreaterThan(0);
  expect(rows.some(h=>need(h.ndfi).balance>0)).toBe(true);
  expect(rows.reduce((n, h) => n + need(h.ndfi).fees + need(h.ndfi).partner, 0)).toBe(Math.round(signed * 0.0025));
  if (mode === 'partner') {
    expect(s.businesses.cases[0]?.earliest).toBe(6);
    expect(rows.some(h => need(h.ndfi).partner > 0)).toBe(true);
  } else {
    expect(rows.every(h => h.moved <= h.won)).toBe(true);
    expect(rows.reduce((v,h)=>v+h.moved,0)).toBeGreaterThan(0);
  }
  engine.load(engine.save(s));
});

function early(month=16,segment:'mixed'|'specialty'|'fund'='fund'){
  const s=opening({...terms,ndfi:{...contract,segment}});
  play(s,month-12);
  return s;
}
it('reconstructs commitment, coupons, deferred fees, reserve, capital and collection cash in cents',()=>{
  const s=early(), x=statement(s);
  expect(x).toMatchObject({won:4,fees:2000000,earned:83332,balance:0,pending:440000000,unused:800000000,reserve:160000});
  expect(s.bank.capital?.items.find(r=>r.id==='commitment:'+product)).toMatchObject({exposure:400000000,weight:1});
  play(s);
  const y=statement(s);
  expect(y).toMatchObject({balance:440000000,draw:440000000,fees:2000000,unused:1160000000,pending:440000000});
  expect(y.interest).toBe(4*Math.round(110000000*(y.input.sofr+0.02)/12));
  expect(y.acl).toBe(4*Math.round(110000000*23/120000));
  expect(y.reserve).toBe(160000+4*Math.round(90000000*23/120000));
  expect(row(s)?.reserves?.provision).toBe(y.acl+y.reserve-160000);
  expect(s.bank.capital?.items.find(r=>r.id==='loan:'+product)?.exposure).toBe(440000000-y.deferred);
  play(s,2);
  const z=statement(s);
  expect(z.calls).toBe(440000000);
  expect(z.book.lines[0]?.investors[0]).toMatchObject({uncalled:0,called:66666667,collected:0});
  play(s);
  const collected=statement(s);
  expect(collected).toMatchObject({collections:440000000,paid:440000000,calls:440000000});
  expect(collected.book.lines[0]?.investors[0]).toMatchObject({uncalled:0,called:0,collected:66666667});
  for(const h of need(desk(s)).history){
    const a=need(h.ndfi), rows=entriesBetween(s.bank.ledger,h.month,h.month).flatMap(e=>e.lines);
    const sum=(code:string,tag=false)=>rows.filter(l=>(tag?l.dims?.line==='business.1':l.dims?.product===product)&&l.account===leafOf(c.chart,code)).reduce((v,l)=>v+l.amount,0);
    expect(sum('1474')).toBe(a.draw-a.paid);
    expect(sum('4140')).toBe(0-a.interest-a.earned);
    expect(sum(c.roles.cash)).toBe(a.paid+a.received+a.fees-a.draw);
    expect(sum(c.roles.deferredLoanFees)).toBe(a.earned-a.fees);
    expect(0-sum(c.roles.cash,true)).toBe(h.payroll+h.shared+h.fixed+h.step+h.unitCost+Math.round(150000*a.audits*h.prices));
  }
});

it('distinguishes a shared LP failure from fund default and isolates specialty credit',()=>{
  const s=early(19,'mixed');
  notices(s,{notices:[],delayed:[1]});
  expect(statement(s).collections).toBe(2*43333333);
  notices(s,{notices:[],defaults:[1]});
  const x=statement(s);
  expect(x).toMatchObject({failedCalls:4*66666667,charged:0,late:0});
  expect(x.book.lines.filter(f=>f.investors[0]?.failed)).toHaveLength(4);
  expect(x.book.lines[1]).toMatchObject({investors:[],funded:130000000,spread:0.0325,expires:51});
  expect(x.book.lines[0]).toMatchObject({spread:0.02,expires:39});
  expect(engine.submitDecisions(s,{service:{month:21,lines:[{id:1,policy:cfg.service.defaults,ndfi:{notices:[{id:2,status:'normal',call:1}]}}]}}).ok).toBe(false);
  notices(s,{notices:[],sponsors:[2]});
  expect(statement(s)).toMatchObject({charged:130000000,estate:130000000,recovered:0});
});

it('keeps frozen tender separate through interrupted liquidation and discharge',()=>{
  const s=early(17);
  notices(s,{notices:[{id:1,status:'normal',amount:50000000}]});
  notices(s,{notices:[{id:1,status:'failed',hold:true}]});
  const loss=statement(s);
  expect(loss).toMatchObject({charged:110000000,estate:110000000,frozen:50000000});
  expect(loss.reserve).toBeGreaterThanOrEqual(50000000);
  notices(s,{notices:[{id:1,status:'liquidate',verified:true,failedAt:18,proceeds:99000000,hold:true}]});
  expect(statement(s).recovered).toBe(0);
  const saved=engine.load(engine.save(s));
  play(saved);play(s);
  expect(engine.hash(saved)).toBe(engine.hash(s));
  expect(statement(s)).toMatchObject({recovered:99000000,estate:0,frozen:50000000});
  notices(s,{notices:[{id:1,status:'discharge',verified:true,failedAt:18,hold:true}]});
  expect(statement(s).frozen).toBe(50000000);
  play(s);
  expect(statement(s)).toMatchObject({discharged:50000000,recovered:0,frozen:0});
  expect(statement(s).book.lines.some(f=>f.id===1)).toBe(false);
});

it('separates stale authority, blocked settlement, cure and nonaccrual',()=>{
  const s=early();
  s.incidents.tail=1;play(s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(statement(s)).toMatchObject({draw:0,late:0,charged:0,pending:440000000});
  s.incidents.tail=0;
  notices(s,{notices:[{id:1,status:'normal',enforceable:false}]});
  expect(statement(s).blocked).toBe(110000000);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  sign(s,{business:{id:1,month:18,action:'restart'}});
  notices(s,{notices:[{id:1,status:'normal',enforceable:true,verified:true}]});
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(statement(s).tape[0]?.advance).toBe(110000000);
  const t=early(17,'specialty');
  notices(t,{notices:[{id:1,status:'missed',hold:true}]});
  expect(statement(t).late).toBe(130000000);
  expect(statement(t).receivable).toBeGreaterThan(0);
  play(t,2);
  expect(t.bank.loans.grid.ndfi?.positions[0]?.nonaccrual).toBe(true);
  expect(statement(t).receivable).toBe(0);
  notices(t,{notices:[{id:1,status:'cure',verified:true,hold:true}]});
  play(t);
  expect(statement(t).late).toBe(0);
});

it('enforces stock, sponsor group and tightening limits without a county carve',()=>{
  const s=early(),h=need(row(s)),x=statement(s),b=need(s.businesses.cases[0]);
  const result=clearNdfi(c,b,{...h,room:20},{next:1,lines:[]},{...x.input,fund:450000000,specialty:0,flow:450000000});
  expect(result.won).toBe(2);
  expect(result.remaining.fund).toBe(50000000);
  const adverse=clearNdfi(c,b,{...h,month:16,room:0},x.book,{...x.input,stress:1,orders:{notices:[],excluded:[1,7,8,9]}});
  expect(adverse.tape[0]?.available).toBeLessThan(110000000);
  expect(adverse.tape[0]?.advance).toBe(0);
  expect(adverse.pending).toBeLessThanOrEqual(adverse.unused);
  const full=clearNdfi(c,b,{...h,room:20},{next:1,lines:[]},{...x.input,single:200000000,demand:5});
  expect(full.won).toBe(8);
  const failures=clearNdfi(c,b,{...h,room:20},{next:1,lines:[]},{...x.input,single:400000000,demand:5});
  expect(failures.won).toBe(16);
  const failed=clearNdfi(c,b,{...h,month:16,room:0},failures.book,{...x.input,orders:{notices:[],sponsors:[1]}});
  expect(failed.frozen).toBe(220000000);
});

it('rejects overlapping pledges, forged calls and rewritten cash limits even with an updated input checksum',()=>{
  for(const corrupt of [(s:GameState)=>{need(need(statement(s).book.lines[0]).investors[0]).pledge='ndfi/1/2/0';},
    (s:GameState)=>{need(need(statement(s).book.lines[0]).investors[0]).called++;},
    (s:GameState)=>{statement(s).input.cash++;},(s:GameState)=>{statement(s).input.underwriting.netCash++;}]){
    const s=active();corrupt(s);const x=statement(s);x.inputCheck=hex64(hashString(JSON.stringify(x.input)));
    expect(()=>engine.load(engine.save(s))).toThrow();
  }
});

it('reconstructs every price, stress and allocation path and refuses unsupported payback',()=>{
  const live=statement(active()), model={capacity:32,prices:1,current:0,ramp:1,share:1,upfront:10000,fixed:2500000};
  Object.assign(live.input,{eligible:true,fund:1e10,demand:1,single:1e10,aggregate:1e10,cash:1e10,capital:1e10,cet1:1e10,total:1e10,leverage:1e10});
  const quote={live,...contract,sofr:0.04,ftp:0.04,months:24,growth:32,utilization:1};
  expect(study([model,model],quote).funded).toBeGreaterThan(0);
  live.input.cash=0;
  const normal=need(ndfiCurves(cfg,model,quote)[2]);
  expect(normal.attainableFirst).toBeNull();
  expect(normal.proof.length).toBeGreaterThan(0);
  expect(normal.proof.every(x=>x.funded===null&&x.cashGap>0)).toBe(true);
});
it('funds competing credit on the same bank books',()=>{
  const run=installed(true);
  expect(run.months.some(x=>x.claims>0&&x.balance>0&&Number(x.otherCredit)>0)).toBe(true);
  expect(run.results.map(x=>x.fundedRecovery)).toEqual([null,null]);
});

it('rejects exit conflicts atomically and rolls a clean specialty balloon only by signature',()=>{
  const s=opening({...terms,ndfi:{...contract,segment:'specialty',limit:100000000}});
  play(s,4);
  sign(s,{service:{month:16,lines:[{id:1,policy:{...cfg.service.defaults,mode:'manual',growth:0}}]}});
  play(s,34);
  notices(s,{notices:[need(statement(s).book.lines[0]).pending?{id:1,status:'withdraw',verified:true}:{id:1,status:'normal',amount:0}]});
  const service={month:51,lines:[{id:1,policy:need(desk(s)).policy,ndfi:{notices:[{id:1,status:'renew' as const}]}}]};
  const business={id:1,month:51,action:'runoff' as const};
  for(const first of [null,{service},{business}]){
    const copy=engine.load(engine.save(s));
    if(first)sign(copy,first);
    const hash=engine.hash(copy);
    expect(engine.submitDecisions(copy,!first?{service,business}:first.service?{business}:{service}).ok).toBe(false);
    expect(engine.hash(copy)).toBe(hash);
  }
  const copy=engine.load(engine.save(s));
  play(copy);
  expect(statement(copy).book.lines.some(f=>f.id===1)).toBe(false);
  sign(s,{service});play(s);
  expect(statement(s).renewed,JSON.stringify([statement(s).input,statement(s).tape[0]])).toBe(1);
  expect(statement(s).book.lines[0]?.expires).toBe(87);
});

it('does not expire a blocked bank tender with the mandate',()=>{
  const s=early();
  notices(s,{notices:[{id:1,status:'normal',enforceable:false}]});
  sign(s,{business:{month:17,id:1,action:'runoff'}});
  play(s,24);
  expect(statement(s)).toMatchObject({pending:111471120,unused:111471120});
  const noticesDue=statement(s).book.lines.filter(f=>f.pending).map(f=>({id:f.id,status:'withdraw' as const,verified:true as const,hold:true}));
  notices(s,{notices:noticesDue});
  expect(statement(s).pending).toBe(111471120);
  play(s);
  expect(statement(s)).toMatchObject({pending:0,discharged:111471120,unused:0});
  engine.load(engine.save(s));
});

it('carries a dated capital call through interruption and collects it only once',()=>{
  const s=early(17);
  notices(s,{notices:[{id:1,status:'normal',call:10000000,hold:true}]});
  expect(statement(s).book.lines[0]?.callOrder).toEqual({month:17,amount:10000000});
  const copy=engine.load(engine.save(s));
  play(copy);
  expect(statement(copy).tape[0]?.called).toBe(10000000);
  play(copy);
  expect(statement(copy).tape[0]?.collected).toBe(10000000);
  play(copy);
  expect(statement(copy).tape[0]?.collected).toBe(0);
});
