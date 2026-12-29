import {heldByBank} from './merchant';
import { groupConfig, warehouseInput, warehouseOrders, type BusinessCase } from '@denovo/config';
import { entriesBetween, journalFrom, periodRecord } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import { totalDeposits } from '../bank/measures';
import { hashString, hex64 } from '../core/hash';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { basis, clearWarehouse, conflictingRenewal, invalidOrders, warehousePosition, warehouseProduct } from './warehouse';
import type { Desk, ServiceClose } from './service';

export function invalidWarehouseBook(c: Catalog, s: GameState, next: number) {
  const ds = s.entityBooks?.services?.desks.filter(d => d.pool === 'warehouse') ?? [];
  if (ds.filter(d => d.completed === undefined).length > 1) return true;
  for (const d of s.entityBooks?.services?.desks ?? []) {
    const o = d.warehouseOrders;
    if (o && (d.pool !== 'warehouse' || d.completed !== undefined || !warehouseOrders.safeParse(o).success ||
      conflictingRenewal(s, d.id, o) || invalidOrders(o, d.history.at(-1)?.warehouse?.book, next, d.exit !== undefined))) return true;
  }
  const last = ds.findLast(d => d.completed === undefined && d.history.length)?.history.at(-1);
  const { loans } = s.bank;
  const x = last?.warehouse, w = loans.grid.warehouse;
  if (!x) return !!w;
  const i = c.loans.findIndex(p => p.id === warehouseProduct);
  return !w || JSON.stringify(w) !== JSON.stringify(warehousePosition(c, x)) ||
    loans.deferredFees[i] !== x.deferred || loans.allowance[i] !== (last.reserves?.acl ?? 0) ||
    loans.unfunded[i] !== (last.reserves?.unused ?? 0) || loans.interest[i] !== x.interest ||
    loans.drawn[i] !== x.draw || loans.chargedOff[i] !== x.charged || loans.recovered[i] !== x.recovered;
}

// Reconstruct pre-bid limits separately from award and collateral replay.
// Forecast packets may have discarded the prior GL and capital series.
function invalidUnderwriting(c: Catalog, s: GameState, desk: Desk, h: ServiceClose, limit: number, prev: ServiceClose | undefined, packet: boolean) {
  const x = h.warehouse;
  if (!x) return true;
  const u = x.input, v = u.underwriting, prior = h.month - 1, ledger = s.bank.ledger;
  const cap = s.closes[prior]?.bank.capital;
  if ((!packet && !cap) || (cap && (cap.cet1 !== v.equity || cap.tier1 !== v.tier1 || cap.totalCapital !== v.totalCapital ||
    cap.riskWeightedAssets !== v.rwa || cap.leverageAssets !== v.leverageAssets))) return true;
  if ((!packet || ledger.periods[prior - (ledger.firstPeriod ?? -1)]) && prior >= (ledger.firstPeriod ?? 0) && (!v.openingEntries || h.month >= journalFrom(ledger))) {
    const balances = periodRecord(ledger, prior).closing.slice();
    if (v.openingEntries) {
      const rows = entriesBetween(ledger, h.month, h.month);
      if (v.openingEntries > rows.length) return true;
      for (const e of rows.slice(0, v.openingEntries)) for (const l of e.lines) balances[l.account] = Number(balances[l.account]) + l.amount;
    }
    const net = [c.roles.cash, c.roles.taxesPayable, c.roles.accruedExpenses, c.roles.accruedInterestPayable, groupConfig.dividendPayable]
      .reduce((n, code) => n + Number(balances[leafOf(c.chart, code)]), 0);
    if (net+heldByBank(s.entityBooks?.services,prior) !== v.netCash || v.deposits !== totalDeposits(c, balances)) return true;
  }
  const team = c.config.service.pools.warehouse, q = c.config.warehouse;
  const other = s.entityBooks?.services?.desks.filter(d => d.bank && d.id !== desk.id && d.paid < h.month && (d.completed === undefined || d.completed >= h.month)) ?? [];
  if (!other.length && (v.seniorRisk || v.seniorCash !== c.config.service.sharedCents)) return true;
  const claims = other.reduce((sum, d) => {
    const r = d.pool === 'correspondent' ? d.history.findLast(row => row.month === prior)?.interbank : undefined;
    return sum + (d.history.findLast(row=>row.month===prior)?.ndfi?.unused??0) + (d.history.findLast(row=>row.month===prior)?.abl?.unused??0) + (r?.unused ?? 0) + (r?.payable ?? 0) + (r?.accrued ?? 0);
  }, 0);
  if (((desk.completed ?? Infinity) >= h.month && v.seniorCash < claims) || v.serviceRoom > h.growth) return true;
  if (!other.length && !u.disrupted) {
    const operational = h.authority && h.operational && h.staffing && h.funding;
    const cashRoom = (v.netCash - v.seniorCash - h.payroll - h.severance - h.fixed - Math.round(team.step * h.prices)) /
      Math.max(1, team.each * h.prices);
    const staffRoom = h.limit * h.policy.utilization;
    const room = operational ? Math.max(0, Math.min(h.growth, Math.min(staffRoom, cashRoom) - h.opening - h.backlog)) : 0;
    if (v.serviceRoom !== room) return true;
  }
  const free = Math.floor(v.netCash - v.seniorCash - v.deposits * v.cashFloor - h.fixed - h.payroll - h.severance - h.termination -
    h.prices * (team.step + (h.opening + v.serviceRoom) * team.each) - v.priorUnused);
  const risk = v.seniorRisk + v.priorUnused * (1 - Number(c.loanCommitmentConversion[c.loans.findIndex(p => p.id === warehouseProduct)]));
  const equity = Math.floor(Math.round(v.equity / u.cet1Target - v.rwa) - risk);
  const total = Math.floor(Math.round(v.totalCapital / u.totalTarget - v.rwa) - risk);
  const leverage = Math.floor(Math.round(v.tier1 / v.leverageTarget - v.leverageAssets) * v.leverageTarget);
  const aggregate = Math.max(0, Math.floor(v.totalCapital * q.aggregate));
  const eligible = v.authorized && Math.min(free, equity, total, leverage) >= 0;
  const room = eligible ? Math.max(0, Math.floor(Math.min(v.serviceRoom, free / limit, Math.min(equity, total) / limit, aggregate / limit - h.opening))) : 0;
  return ((prev || !packet) && v.priorUnused !== (prev?.warehouse?.unused ?? 0)) ||
    u.stress !== Math.max(0, Math.min(1, 1 - u.demand)) || u.cash !== Math.max(0, free) || u.cet1 !== equity || u.total !== total ||
    u.single !== Math.max(0, Math.floor(v.totalCapital * Math.min(q.house, c.config.material.lendingLimit.shareOfCapital * v.houseLimitShare))) ||
    u.leverage !== leverage || u.aggregate !== aggregate || u.eligible !== eligible || h.room !== room ||
    x.inputCheck !== hex64(hashString(JSON.stringify(u)));
}

function invalidTenders(h: ServiceClose, id: number, second: number) {
  const x = h.warehouse;
  if (!x) return true;
  let pending = 0, queued = 0, frozen = 0;
  for (const f of x.book.lines) for (const p of f.parcels) {
    const [, , month, start] = p.id.split('/').map(Number);
    if (month === undefined || (start !== 0 && start !== second) || p.id !== [id, f.id, month, start].join('/') ||
      !Number.isSafeInteger(p.waiting) || p.waiting < 0 || p.age + p.waiting !== (h.month + 1 - month) * 30 - start) return true;
    if (p.pending) {
      if (p.age || p.late || p.deferred) return true;
      pending += p.amount;
      if (f.failedAt !== undefined) frozen += p.amount;
      if (p.releaseAt !== undefined) {
        if (!Number.isSafeInteger(p.releaseAt) || p.releaseAt <= month || p.releaseAt > h.month) return true;
        queued += p.amount;
      }
    } else if (p.releaseAt !== undefined || p.ineligible) return true;
  }
  return x.pending !== pending || x.queued !== queued || x.frozen !== frozen;
}

export function invalidWarehouse(c: Catalog, s: GameState, d: Desk, b: BusinessCase, h: ServiceClose, prev: ServiceClose | undefined, packet: boolean) {
  const x = h.warehouse, t = b.terms.warehouse;
  if (!x || !t) return !!x !== !!t;
  const u = x.input, old = prev?.warehouse, r = h.reserves;
  const exit = d.exit !== undefined && d.exit <= h.month;
  if (!warehouseInput.safeParse(u).success || invalidUnderwriting(c, s, d, h, t.limit, prev, packet) || invalidTenders(h, d.id, c.config.warehouse.second) ||
    u.capital !== Math.max(0, Math.min(u.cet1, u.total)) || u.exit !== exit || h.stock !== x.stock || h.won !== x.won || h.lost !== x.lost ||
    h.asked !== x.asked || h.moved !== x.moved || h.cross || h.referrals || h.attached ||
    (!u.eligible && h.room) || h.room * t.limit > Math.min(u.cash, u.capital) ||
    (u.eligible && (!h.authority || !h.funding || !h.staffing || !h.operational || u.disrupted || !t.reviewed ||
      h.month >= t.expires || t.limit > u.single)) || x.pending > x.unused || x.consumed > x.flowLimit ||
    new Set(x.tape.map(p => p.id)).size !== x.tape.length ||
    x.tape.some(p => p.amount > basis(p.face, t.advance) || p.days < 0 || p.days > 30 - p.start) ||
    x.book.lines.some(f => f.parcels.reduce((n, p) => n + p.amount, 0) > t.limit)) return true;
  if (old || h.month === d.paid + 1 || !packet) {
    const opening = old?.book ?? { lines: [], next: 1 };
    if (invalidOrders(u.orders, opening, h.month, exit) || new Set(u.defaults).size !== u.defaults.length ||
      u.defaults.some(id => !opening.lines.some(f => f.id === id && f.failedAt === undefined)) ||
      x.balance !== (old?.balance ?? 0) + x.draw - x.paid - x.charged ||
      x.deferred !== (old?.deferred ?? 0) + x.fees - x.earned ||
      x.face + x.book.lines.reduce((n, f) => n + f.collateral, 0) !== (old?.face ?? 0) + opening.lines.reduce((n, f) => n + f.collateral, 0) + x.consumed - x.released ||
      JSON.stringify(clearWarehouse(c, b, h, opening, u)) !== JSON.stringify(x)) return true;
  }
  if (d.completed !== undefined && h.month > d.completed) return !!(r || x.stock || x.draw || x.balance || x.unused);
  if (!r || r.acl !== Math.round(x.acl * (1 + r.overlay)) || r.unused !== x.frozen + Math.round((x.reserve - x.frozen) * (1 + r.overlay)) ||
    ((prev || !packet) && r.provision !== r.acl + r.unused + x.charged - x.recovered - (prev?.reserves?.acl ?? 0) - (prev?.reserves?.unused ?? 0))) return true;
  const l = s.bank.ledger;
  if (h.month >= (l.firstPeriod ?? 0) && periodRecord(l, h.month).closing[leafOf(c.chart, '1473')] !== x.balance) return true;
  if (h.month < journalFrom(l)) return false;
  const rows = entriesBetween(l, h.month, h.month).flatMap(e => e.lines).filter(v => v.dims?.product === warehouseProduct);
  const sum = (code: string, sign = 0) => rows.reduce((n, v) => n + (v.account === leafOf(c.chart, code) && (!sign || Math.sign(v.amount) === sign) ? v.amount : 0), 0);
  return sum('1473', 1) !== x.draw || sum('1473', -1) !== -x.paid - x.charged || sum('4140') !== -x.interest - x.earned ||
    sum(c.roles.cash, 1) !== x.interest + x.paid + x.fees + x.recovered || sum(c.roles.cash, -1) !== -x.draw ||
    sum(c.roles.deferredLoanFees) !== x.earned - x.fees;
}
