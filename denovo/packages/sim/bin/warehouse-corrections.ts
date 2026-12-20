import { contract, desk, engine, line, opening, play, sign, terms } from './warehouse';
import { entriesBetween, periodRecord } from '../src/accounting/ledger';
import { leafOf } from '../src/accounting/coa';
import type { GameState } from '../src/index';

const c = engine.catalog;
const cash = leafOf(c.chart, c.roles.cash), principal = leafOf(c.chart, '1473'), income = leafOf(c.chart, '4140');

function installation(replace: boolean, competing: boolean, retain: boolean) {
  const s = opening(terms, retain);
  if (!replace) return { s, id: 1 };
  play(s, 10);
  sign(s, { business: { month: 22, id: 1, action: 'runoff' } });
  play(s);
  if (competing) {
    sign(s, { business: { month: 23, id: 2, action: 'launch', terms: {
      line: 'correspondent_banking', route: { mode: 'partner', counterparty: 'vendor', bankShare: 0.7, setupCents: 10000 },
      correspondent: { domestic: true, accepted: true, expires: 180, reviewed: true, limit: 10000000, placement: 5000000 }
    } } });
    play(s, 8);
    sign(s, { entityOrders: [{ id: 2, month: 31, action: 'commit', amount: 10000 }] });
    play(s, 2);
  } else play(s, 10);
  if (desk(s)?.completed !== 32) throw Error('Replacement requires actual discharge');
  const id = competing ? 3 : 2;
  sign(s, { business: { month: 33, id, action: 'launch', terms } });
  play(s, 9);
  if (s.businesses.cases.find(b => b.id === id)?.status === 'expired')
    sign(s, { business: { month: 42, id, action: 'renew' } });
  play(s);
  sign(s, { entityOrders: [{ id, month: 43, action: 'commit', amount: 1000000 }] });
  play(s);
  return { s, id };
}

// Independent journal worksheet. Count the paid installation exactly once.
// Only tagged external cash belongs in the cumulative financing requirement.
function entries(s: GameState, id: number, month: number) {
  const rows = entriesBetween(s.bank.ledger, month, month).flatMap(e => e.lines);
  const product = rows.filter(l => l.dims?.product === 'ndfi_warehouse');
  const service = rows.filter(l => l.dims?.line === 'business.' + id);
  const total = (account: number) => product.reduce((v, l) => v + (l.account === account ? l.amount : 0), 0);
  const expense = -service.reduce((v, l) => v + (l.account === cash ? l.amount : 0), 0);
  return { expense, receipts: total(cash), income: -total(income), change: total(principal),
    closing: periodRecord(s.bank.ledger, month).closing[principal] };
}

function signs(values: number[], start: number) {
  return values.flatMap((after, i) => {
    const before = values[i - 1];
    return before !== undefined && (before < 0) !== (after < 0) ? [{ month: start + i, before, after }] : [];
  });
}

export function installed(replace: boolean, competing: boolean, retain = true) {
  const { s, id } = installation(replace, competing, retain);
  const start = s.meta.monthIndex, setup = entries(s, id, start - 1).expense;
  if (setup !== 1000000) throw Error('Unfunded installation');
  let balance = 0, unused = 0, allowance = 0, external = -setup, peak = setup;
  const months = Array.from({ length: 12 }, () => {
    const month = s.meta.monthIndex;
    play(s);
    const desks = s.entityBooks?.services?.desks;
    const h = desks?.find(d => d.id === id)?.history.at(-1), x = h?.warehouse;
    if (!x || !h?.reserves || h.month !== month) throw Error('Missing funded desk');
    const j = entries(s, id, month), u = x.input, v = u.underwriting;
    const next = h.reserves.acl + h.reserves.unused;
    const provision = next - allowance + x.charged - x.recovered;
    const cost = h.payroll + h.severance + h.termination + h.fixed + h.step + h.unitCost;
    if (j.change !== x.draw - x.paid - x.charged || balance + j.change !== j.closing || j.closing !== x.balance ||
      j.receipts !== x.paid + x.interest + x.fees + x.recovered - x.draw || j.income !== x.interest + x.earned ||
      j.expense !== cost + h.shared || h.reserves.provision !== provision) throw Error('Warehouse GL reconciliation');
    const contributions = (['revenue', 'rwa'] as const).map(method => {
      const result = engine.profitability(s, { span: 'month', method }).health.find(r => r.name === line);
      if (!result) throw Error('No allocation');
      const pretax = j.income + result.ftp - cost - result.allocated - result.overhead - provision;
      if (pretax !== result.pretax) throw Error(JSON.stringify({ month, pretax, reported: result.pretax, cost, direct: result.direct }));
      return { method, pretax, ftp: result.ftp, allocated: result.allocated + result.overhead };
    });
    const bank = desks?.find(d => d.pool === 'correspondent')?.history.at(-2)?.interbank;
    const claims = (bank?.unused ?? 0) + (bank?.payable ?? 0) + (bank?.accrued ?? 0);
    const competingDesk = desks?.find(d => d.pool === 'correspondent')?.history.at(-1);
    const t = c.config.service.pools.correspondent;
    const priorCash = 60000 + claims + (competingDesk ?
      15000000 * Math.floor(competingDesk.room) + competingDesk.payroll + competingDesk.severance + competingDesk.termination +
      competingDesk.fixed + Math.round(t.step * competingDesk.prices) +
      Math.round((competingDesk.opening + competingDesk.room + competingDesk.backlog) * t.each * competingDesk.prices) : 0);
    if (priorCash !== v.seniorCash) throw Error('Competing desk reservation differs');
    const add = x.won * contract.limit;
    const capacity = {
      staff: Math.max(0, Math.floor(h.limit * h.policy.utilization - h.opening - h.backlog)),
      growth: Math.floor(h.growth), contacts: x.pace, pool: Math.max(0, Math.floor(u.stock / contract.limit) - h.opening),
      aggregate: Math.max(0, Math.floor(u.aggregate / contract.limit) - h.opening), cash: Math.floor(u.cash / contract.limit),
      risk: Math.floor(u.capital / contract.limit), approval: u.eligible ? x.cap : 0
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
    return { month, capacity, binding, claims, seniorCash: v.seniorCash, physical: h.limit,
      policy: Math.floor(h.limit * h.policy.utilization), asked: x.asked, won: x.won, stock: x.stock,
      balance, unused, provision, j, external, peak, cashGap, capitalGap, contributions,
      suspended: s.businesses.cases.find(b => b.id === id)?.status === 'suspended' };
  });
  engine.load(engine.save(s));
  const blocked = months.find(h => h.suspended || h.cashGap || h.capitalGap)?.month ?? null;
  const results = (['revenue', 'rwa'] as const).map((method, i) => {
    const monthly = months.map(m => Number(m.contributions[i]?.pretax));
    let cumulative = -setup;
    const accumulated = monthly.map(n => cumulative += n);
    const lastLoss = accumulated.findLastIndex(v => v < 0);
    return { method, cumulative, trough: Math.min(-setup, ...accumulated), best: Math.max(...monthly),
      crossings: signs(monthly, start), reversalsAndRecoveries: signs([-setup, ...accumulated], start - 1),
      fundedRecovery: blocked === null && lastLoss + 1 < months.length ? start + lastLoss + 1 : null };
  });
  return { replace, competing, retain, start, setup, blocked, peak, results, months };
}
export function corrections() {
  return [installed(false, false), installed(false, false, false), installed(true, false), installed(true, true)];
}
