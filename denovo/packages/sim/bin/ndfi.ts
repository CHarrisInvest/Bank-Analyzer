import { closingMatch } from '../src/businesses/transfer';
import { study } from './ndfi-study';
import { entriesBetween, periodRecord } from '../src/accounting/ledger';
import { leafOf } from '../src/accounting/coa';


import { bankConfig, type BusinessTerms, type NdfiOrders } from '@denovo/config';
import { createEngine, type DecisionPatch, type GameState } from '../src/index';
import { setup, markets as template } from './treasury';
import { fixtureAssets } from '../test/macro-fixture';
import { industryFixture } from '../test/industry-fixture';
const markets = structuredClone(template);
for (const p of markets.loanTam.meta.nationalPools)
  if (p.id==='fundFinance' || p.id==='otherNonbankFinancial') p.banks=120e6;
export const engine = createEngine(bankConfig, { assets: { ...fixtureAssets(), industry: industryFixture(), markets }, checkInvariants: true });
export const line = 'fund_finance';
export const contract = { binding:true, exclusive:true, segment:'fund', reviewed: true, accepted: true, limit: 200000000, advance: 0.8, expires: 180 } as const;
export const terms: BusinessTerms = { line, route: { mode: 'build', platformCents: 1000000, rampMonths: 3, producers: 1 }, ndfi: contract };
export function sign(s: GameState, p: DecisionPatch) {
  const result = engine.submitDecisions(s, p);
  if (!result.ok) throw Error(JSON.stringify([p, result, s.businesses.cases]));
}
export const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
export const desk = (s: GameState) => s.entityBooks?.services?.desks[0];
export const row = (s: GameState) => desk(s)?.history.at(-1);
export function opening(t = terms, retainCash = true) {
  const s = engine.newGame(setup);
  if (retainCash) sign(s, { modes: { securities: "manual" } });
  play(s);
  sign(s, { business: { month: 1, id: 1, action: 'launch', terms: t } });
  play(s, 9);
  if (s.businesses.cases[0]?.status === 'expired') sign(s, { business: { month: 10, id: 1, action: 'renew' } });
  play(s);
  const r = t.route;
  if (r.mode !== 'buy' && s.businesses.cases[0]?.status === 'effective') {
    sign(s, {
      entityOrders: [
        {
          month: 11,
          id: 1,
          action: 'commit',
          amount:
            r.mode === 'build'
              ? r.platformCents
              : r.mode === 'partner'
                ? r.setupCents
                : r.signingCents + r.guaranteesCents,
        },
      ],
    });
    play(s);
  }
  return s;
}
export function notices(s: GameState, ndfi: NdfiOrders) {
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: desk(s)?.policy ?? bankConfig.service.defaults, ndfi }],
    },
  });
  play(s);
}

const c = engine.catalog;
const cash = leafOf(c.chart, c.roles.cash), principal = leafOf(c.chart, '1474'), income = leafOf(c.chart, '4140');

// Only tagged external cash belongs in the cumulative financing requirement.
function entries(s: GameState, id: number, month: number) {
  const rows = entriesBetween(s.bank.ledger, month, month).flatMap(e => e.lines);
  const product = rows.filter(l => l.dims?.product === 'ndfi_fund_finance');
  const service = rows.filter(l => l.dims?.line === 'business.' + id);
  const total = (account: number) => product.reduce((v, l) => v + (l.account === account ? l.amount : 0), 0);
  const expense = -service.reduce((v, l) => v + (l.account === cash ? l.amount : 0), 0);
  return {
    expense, receipts: total(cash), income: -total(income), change: total(principal),
    closing: periodRecord(s.bank.ledger, month).closing[principal]
  };
}

function signs(values: number[], start: number) {
  return values.flatMap((after, i) => {
    const before = values[i - 1];
    return before !== undefined && (before < 0) !== (after < 0) ? [{ month: start + i, before, after }] : [];
  });
}


export function installed(competing: boolean, retain = true, segment:'fund'|'specialty'='fund') {
  const s = opening({...terms,ndfi:{...contract,segment}}, retain), id = 1;
  const start = s.meta.monthIndex, setup = entries(s, id, start - 1).expense;
  if (setup !== 1000000) throw Error('Unfunded installation');
  let balance = 0, unused = 0, allowance = 0, external = -setup, peak = setup;
  const months = Array.from({ length: 36 }, () => {
    const month = s.meta.monthIndex;
    if (competing && (month === 12 || month === 23)) sign(s, {
      business: {
        month, id: month === 12 ? 2 : 3, action: 'launch', terms: {
          line: 'correspondent_banking', route: { mode: 'partner', counterparty: 'vendor', bankShare: 0.7, setupCents: 10000 },
          correspondent: { domestic: true, accepted: true, expires: 180, reviewed: true, limit: 10000000, placement: 5000000 }
        }
      }
    });
    if (competing && month === 32) sign(s, { service: { month, lines: [{ id: 1, policy: { ...bankConfig.service.defaults, growth: 1 } }] } });
    if (competing && month >= 31 && !s.entityBooks?.services?.desks.some(d => d.id === 3)) sign(s, { entityOrders: [{ month, id: 3, action: 'commit', amount: 10000 }] });
    play(s);
    const desks = s.entityBooks?.services?.desks;
    const h = desks?.find(d => d.id === id)?.history.at(-1), x = h?.ndfi;
    if (!x || !h?.reserves || h.month !== month) throw Error('Missing funded desk');
    const j = entries(s, id, month), u = x.input, v = u.underwriting;
    const next = h.reserves.acl + h.reserves.unused;
    const provision = next - allowance + x.charged - x.recovered;
    const cost = h.payroll + h.severance + h.termination + h.fixed + h.step + h.unitCost + x.cost;
    if (j.change !== x.draw - x.paid - x.charged || balance + j.change !== j.closing || j.closing !== x.balance ||
      j.receipts !== x.paid + x.received + x.fees + x.recovered - x.draw || j.income !== x.interest + x.earned ||
      j.expense !== cost + h.shared || h.reserves.provision !== provision) throw Error('Ndfi GL reconciliation');
    const contributions = (['revenue', 'rwa'] as const).map(method => {
      const result = engine.profitability(s, { span: 'month', method }).health.find(r => r.name === line);
      if (!result) throw Error('No allocation');
      const pretax = j.income + result.ftp - cost - result.allocated - result.overhead - provision;
      if (pretax !== result.pretax) throw Error(JSON.stringify({ month, pretax, reported: result.pretax, cost, direct: result.direct }));
      return { method, pretax, ftp: result.ftp, allocated: result.allocated + result.overhead };
    });
    const bank = desks?.find(d => d.pool === 'correspondent')?.history.at(-2)?.interbank;
    const competingBook = desks?.find(d => d.pool === 'correspondent')?.history.at(-1)?.interbank;
    const claims = (bank?.unused ?? 0) + (bank?.payable ?? 0) + (bank?.accrued ?? 0);
    const audit = x.tape.filter(f => f.audit).length;
    const prior = desks?.find(d=>d.id===id)?.history.at(-2)?.ndfi;
    const called = (r:typeof x | undefined) => r?.book.lines.reduce((sum,f)=>sum+f.investors.reduce((v,i)=>v+i.called,0),0)??0;
    if (x.cost !== Math.round(150000 * audit * h.prices) || h.unitCost !== Math.round(30000 * h.done * h.prices) ||
      called(prior)+x.calls-x.collections-x.failedCalls!==called(x)) throw Error('Monitoring or call reconciliation');
    for (const f of x.book.lines) {
      const remaining=f.investors.reduce((n,i)=>n+i.uncalled,0);
      const eligible=f.investors.reduce((n,i)=>n+Math.min(i.uncalled,Math.floor(remaining/5)),0);
      const base=f.specialty?Math.floor(f.limit*(1-u.stress/2)):Math.min(f.limit,Math.floor(Math.floor(eligible*(1-u.stress/2))*4/5));
      if (x.tape.find(r=>r.id===f.id)?.available!==base) throw Error('LP base mismatch');
    }
    const add = x.won * contract.limit;
    const capacity = {
      staff: Math.max(0, Math.floor(h.limit * h.policy.utilization - h.opening - h.backlog)),
      growth: Math.floor(h.growth), demand: u.eligible?Math.floor(12*u.demand/3):0,
      national: Math.floor((segment==='fund'?u.fund:u.specialty)/contract.limit)-h.opening,
      aggregate: Math.max(0, Math.floor(u.aggregate / contract.limit) - h.opening), cash: Math.floor(u.cash / contract.limit),
      risk: Math.floor(u.capital / contract.limit), approval: u.eligible ? 200 : 0, sponsor: Math.max(0, 8 * Math.floor(u.single / contract.limit)-h.opening)
    };
    const minimum = Math.min(...Object.values(capacity));
    if (x.won !== minimum || v.seniorCash < claims || v.priorUnused !== unused) throw Error('Unexplained bid or prior claim');
    const binding = Object.entries(capacity).filter(([, n]) => n === minimum).map(([key]) => key);
    const cashGap = Math.max(0, Math.ceil(unused + add + cost + v.seniorCash + v.deposits * v.cashFloor - v.netCash));
    const capitalGap = Math.max(0, -u.leverage, Math.ceil((add - u.cet1) * u.cet1Target), Math.ceil((add - u.total) * u.totalTarget));
    peak = Math.max(peak, unused + add + j.expense - external);
    external += j.receipts - j.expense;
    balance = x.balance; unused = x.unused; allowance = next;
    peak = Math.max(peak, unused - external);
    return {
      month, capacity, binding, claims, respondents: competingBook?.stock, otherCredit: competingBook?.drawn, seniorCash: v.seniorCash, physical: h.limit,
      policy: Math.floor(h.limit * h.policy.utilization), asked: x.asked, won: x.won, stock: x.stock,
      balance, unused, audits: audit, auditCost: x.cost, monitoring: h.unitCost, base: x.base, pending: x.pending, flow: u.flow, calls:x.calls, collections:x.collections, draw: x.draw, provision, j, external, peak, cashGap, capitalGap, contributions,
      suspended: s.businesses.cases.find(b => b.id === id)?.status === 'suspended'
    };
  });
  engine.load(engine.save(s));
  const blocked = months.find(h => h.suspended || h.cashGap || h.capitalGap)?.month ?? null;
  const results = (['revenue', 'rwa'] as const).map((method, i) => {
    const monthly = months.map(m => Number(m.contributions[i]?.pretax));
    let cumulative = -setup;
    const accumulated = monthly.map(n => cumulative += n);
    const lastLoss = accumulated.findLastIndex(v => v < 0);
    return {
      method, cumulative, trough: Math.min(-setup, ...accumulated), best: Math.max(...monthly),
      crossings: signs(monthly, start), reversalsAndRecoveries: signs([-setup, ...accumulated], start - 1),
      fundedRecovery: blocked === null && lastLoss + 1 < months.length ? start + lastLoss + 1 : null
    };
  });
  return { segment, events: s.businesses.events.filter(e => e.id === 3), reviews: s.businesses.cases.map(b => ({ id: b.id, status: b.status, reviews: b.reviews })), competing, retain, start, setup, blocked, peak, results, months };
}
export function example() {
  const s = opening();
  play(s, 16);
  const active = row(s), x = active?.ndfi;
  if (!x?.balance || !active) throw Error('Missing ndfi draw');
  engine.load(engine.save(s));
  const report = engine.businesses(s).cases[0]?.ndfi;
  const methods = report?.methods ?? [];
  const grid = study(methods.flatMap(m => m.model ? [m.model] : []), {
    ...contract, sofr: s.rates.sofr, ftp: closingMatch(engine.catalog, s).overnight,
    growth: active.growth, utilization: active.policy.utilization, months: 36, live: x
  });
  const specialty = opening({...terms,ndfi:{...contract,segment:'specialty'}});
  play(specialty,16);
  const quote = engine.businesses(specialty).cases[0]?.ndfi;
  if(!quote?.statement) throw Error('Missing specialty installation');
  const specialtyGrid=study(quote.methods.flatMap(m=>m.model?[m.model]:[]),{
    ...contract, segment:'specialty',sofr:specialty.rates.sofr,ftp:closingMatch(engine.catalog,specialty).overnight,
    growth:active.growth,utilization:active.policy.utilization,months:36,live:quote.statement
  });
  const evidence = (['month', 'quarter', 'ytd', 'trailing'] as const).flatMap(span =>
    (['revenue', 'rwa'] as const).map(method => {
      const { statement, health, peer, totals } = engine.profitability(s, { span, method });
      const product=engine.profitability(s,{span,method,dimension:'product'}).health.find(x=>x.name==='ndfi_fund_finance');
      return { span, method, statement, peer, totals, product, line: health.find(x => x.name === line) };
    }));
  const bands = bankConfig.ndfi.bands;
  const comparison = methods.map(m => {
    const normal = m.curves?.find(r => r.price === 'standard' && r.cost === 1);
    const units = normal?.first ?? null, months = normal?.cases.at(-1)?.payback ?? null;
    return {
      method: m.method, units, months, unitBand: units !== null && units >= bands.units[0] && units <= bands.units[1],
      timeBand: months !== null && months >= bands.months[0] && months <= bands.months[1]
    };
  });
  const scenario = opening({...terms,ndfi:{...contract,segment:'mixed'}});
  play(scenario,7);
  notices(scenario,{notices:[{id:2,status:'missed'},{id:3,status:'normal',hold:true}],delayed:[1]});
  const adverse=row(scenario);
  notices(scenario,{notices:[{id:2,status:'failed'}],defaults:[1]});
  const failure=row(scenario);
  notices(scenario,{notices:[{id:2,status:'liquidate',verified:true,failedAt:20,proceeds:71500000}]});
  const recovery=row(scenario);
  sign(scenario,{business:{id:1,month:22,action:'runoff'}});
  play(scenario);
  notices(scenario,{notices:[],successor:{name:'successor',accepted:true,consent:true}});
  const transfer=row(scenario);
  play(scenario,40);
  engine.load(engine.save(scenario));
  return {
    bands, comparison, active, report, grid, specialtyGrid, evidence, adverse, failure, recovery, transfer, completed: desk(scenario)?.completed, final: row(scenario),
    installations: [installed(false), installed(false, false), installed(true),installed(false,true,'specialty')]
  };
}
