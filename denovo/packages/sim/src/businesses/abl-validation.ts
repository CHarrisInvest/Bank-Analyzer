import {heldByBank} from './merchant';
import { conflictingRenewal } from './warehouse';
import { groupConfig, ablInput, ablOrders, type BusinessCase } from '@denovo/config';
import { entriesBetween, journalFrom, periodRecord } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import { totalDeposits } from '../bank/measures';
import { hashString, hex64 } from '../core/hash';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { basis, clearAbl, invalidAblOrders, ablPosition, ablProduct } from './abl';
import type { Desk, ServiceClose } from './service';

export function invalidAblBook(c: Catalog, s: GameState, next: number) {
  const ds = s.entityBooks?.services?.desks.filter(d => d.pool === 'abl') ?? [];
  if (ds.filter(d => d.completed === undefined).length > 1) return true;
  for (const d of s.entityBooks?.services?.desks ?? []) {
    const o = d.ablOrders;
    if (o && (d.pool !== 'abl' || d.completed !== undefined || !ablOrders.safeParse(o).success ||
      conflictingRenewal(s, d.id, o) || invalidAblOrders(o, d.history.at(-1)?.abl?.book, next, d.exit !== undefined))) return true;
  }
  const last = ds.findLast(d => d.completed === undefined && d.history.length)?.history.at(-1);
  const { loans } = s.bank;
  const x = last?.abl, w = loans.grid.abl;
  if (!x) return !!w;
  const i = c.loans.findIndex(p => p.id === ablProduct);
  return !w || JSON.stringify(w) !== JSON.stringify(ablPosition(c, x, last.month)) ||
    loans.deferredFees[i] !== x.deferred || loans.allowance[i] !== (last.reserves?.acl ?? 0) ||
    loans.unfunded[i] !== (last.reserves?.unused ?? 0) || loans.interest[i] !== x.interest ||
    loans.drawn[i] !== x.draw || loans.chargedOff[i] !== x.charged || loans.recovered[i] !== x.recovered;
}

// Reconstruct pre-bid limits separately from award and collateral replay.
// Forecast packets may have discarded the prior GL and capital series.
function invalidUnderwriting(c: Catalog, s: GameState, desk: Desk, h: ServiceClose, limit: number, prev: ServiceClose | undefined, packet: boolean) {
  const x = h.abl;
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
  const team = c.config.service.pools.abl, q = c.config.abl;
  const other = s.entityBooks?.services?.desks.filter(d => d.bank && d.id !== desk.id && d.paid < h.month && (d.completed === undefined || d.completed >= h.month)) ?? [];
  if (!other.length && (v.seniorRisk || v.seniorCash !== c.config.service.sharedCents)) return true;
  const claims = other.reduce((sum, d) => {
    const r = d.pool === 'correspondent' ? d.history.findLast(row => row.month === prior)?.interbank : undefined;
    return sum + (d.history.findLast(row=>row.month===prior)?.ndfi?.unused??0) + (d.history.findLast(row => row.month === prior)?.warehouse?.unused ?? 0) + (r?.unused ?? 0) + (r?.payable ?? 0) + (r?.accrued ?? 0);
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
    h.prices * (team.step + (h.opening + v.serviceRoom) * (team.each + q.audit)) - v.priorUnused);
  const risk = v.seniorRisk + v.priorUnused * (1 - Number(c.loanCommitmentConversion[c.loans.findIndex(p => p.id === ablProduct)]));
  const equity = Math.floor(Math.round(v.equity / u.cet1Target - v.rwa) - risk);
  const total = Math.floor(Math.round(v.totalCapital / u.totalTarget - v.rwa) - risk);
  const leverage = Math.floor(Math.round(v.tier1 / v.leverageTarget - v.leverageAssets) * v.leverageTarget);
  const aggregate = Math.max(0, Math.floor(v.totalCapital * q.aggregate));
  const eligible = v.authorized && Math.min(free, equity, total, leverage) >= 0;
  const room = eligible ? Math.max(0, Math.floor(Math.min(v.serviceRoom, free / limit, Math.min(equity, total) / limit, aggregate / limit - h.opening))) : 0;
  return ((prev || !packet) && v.priorUnused !== (prev?.abl?.unused ?? 0)) ||
    u.stress !== Math.max(0, Math.min(1, 1 - u.demand)) || u.cash !== Math.max(0, free) || u.cet1 !== equity || u.total !== total ||
    u.single !== Math.max(0, Math.floor(v.totalCapital * Math.min(q.house, c.config.material.lendingLimit.shareOfCapital * v.houseLimitShare))) ||
    u.leverage !== leverage || u.aggregate !== aggregate || u.eligible !== eligible || h.room !== room ||
    x.inputCheck !== hex64(hashString(JSON.stringify(u)));
}

export function invalidAbl(c: Catalog, s: GameState, d: Desk, b: BusinessCase, h: ServiceClose, prev: ServiceClose | undefined, packet: boolean) {
  const x = h.abl, t = b.terms.abl;
  if (!x || !t) return !!x !== !!t;
  const u = x.input, old = prev?.abl, r = h.reserves;
  const exit = d.exit !== undefined && d.exit <= h.month;
  // These checks also apply at the first retained forecast close, where
  // the preceding book is unavailable for replay.
  const invalidDate = (date: number | undefined, start: number) =>
    date !== undefined && (!Number.isSafeInteger(date) || date < start || date > h.month);
  if (x.book.lines.some(f =>
    invalidDate(f.failedAt, f.opened) || invalidDate(f.releaseAt, f.opened) ||
    invalidDate(f.verificationAt, f.opened) || invalidDate(f.cureAt, f.opened) ||
    (f.releaseAt !== undefined && !f.pending) || (f.cureAt !== undefined && f.failedAt !== undefined) ||
    !Number.isSafeInteger(f.estate) || f.estate < 0 || f.estate > f.limit ||
    (f.estate > 0 && f.failedAt === undefined) || (f.failedAt !== undefined && f.funded !== 0) ||
    (f.proceeds === undefined) !== (f.proceedsAt === undefined) ||
    (f.proceeds !== undefined && (f.failedAt === undefined || !f.estate ||
      invalidDate(f.proceedsAt, f.failedAt + 1) || !Number.isSafeInteger(f.proceeds) ||
      f.proceeds < 0 || f.proceeds > f.estate)) || !(f.mark >= 0 && f.mark <= 1)) ||
    x.estate !== x.book.lines.reduce((n, f) => n + f.estate, 0) ||
    x.recovered !== x.tape.reduce((n, f) => n + f.liquidated, 0)) return true;
  if (!ablInput.safeParse(u).success || invalidUnderwriting(c, s, d, h, t.limit, prev, packet) ||
    u.capital !== Math.max(0, Math.min(u.cet1, u.total)) || u.exit !== exit || h.stock !== x.stock || h.won !== x.won || h.lost !== x.lost ||
    h.asked !== x.asked || h.moved !== x.moved || ((prev || !packet) && h.transferred !== (!!prev?.transferred || x.moved>0)) || h.cross || h.referrals || h.attached ||
    (!u.eligible && h.room) || h.room * t.limit > Math.min(u.cash, u.capital) ||
    (u.eligible && (!h.authority || !h.funding || !h.staffing || !h.operational || u.disrupted || !t.reviewed ||
      h.month >= t.expires || t.limit > u.single)) || x.pending > x.unused || x.recovered > (old?.estate ?? (packet ? Infinity : 0)) ||
    u.sources.length !== (h.room > 0 ? 2 * c.tiers : 0) ||
    u.sources.some((r, j) => r.product !== (j < c.tiers ? 'ci_line' : 'ci_term') || r.tier !== j % c.tiers ||
      r.before - r.after !== basis(r.before, c.loans.find(p => p.id === 'abl')?.marketShare ?? 0)) ||
    u.flow !== u.sources.reduce((n, r) => n + r.before - r.after, 0) ||
    new Set(x.book.lines.map(f => f.pledge)).size !== x.stock ||
    x.book.lines.some(f => f.funded + f.pending > f.limit || f.limit > t.limit || f.borrower !== 'abl/' + b.id + '/' + f.id ||
      f.pledge !== f.borrower + '/working-capital' || f.certificate > h.month || f.audited > h.month ||
      f.ar.length > c.config.abl.age || f.ar.some(n => !Number.isSafeInteger(n) || n < 0)) ||
    x.pending !== x.book.lines.reduce((n, f) => n + f.pending, 0) ||
    x.frozen !== x.book.lines.reduce((n, f) => n + (f.failedAt !== undefined ? f.pending : 0), 0)) return true;
  if (old || h.month === d.paid + 1 || !packet) {
    const opening = old?.book ?? { lines: [], next: 1, pipeline: 0 };
    if (invalidAblOrders(u.orders, opening, h.month, exit) || new Set(u.defaults).size !== u.defaults.length ||
      u.defaults.some(id => !opening.lines.some(f => f.id === id && f.failedAt === undefined)) ||
      x.balance !== (old?.balance ?? 0) + x.draw - x.paid - x.charged ||
      x.deferred !== (old?.deferred ?? 0) + x.fees - x.earned ||
      x.book.pipeline + x.consumed + x.refused + x.outside !== opening.pipeline + u.flow ||
      JSON.stringify(clearAbl(c, b, h, opening, u)) !== JSON.stringify(x)) return true;
  }
  if (d.completed !== undefined && h.month > d.completed) return !!(r || x.stock || x.draw || x.balance || x.unused);
  if (!r || r.acl !== Math.round(x.acl * (1 + r.overlay)) || r.unused !== x.frozen + Math.round((x.reserve - x.frozen) * (1 + r.overlay)) ||
    ((prev || !packet) && r.provision !== r.acl + r.unused + x.charged - x.recovered - (prev?.reserves?.acl ?? 0) - (prev?.reserves?.unused ?? 0))) return true;
  const l = s.bank.ledger;
  if (h.month >= (l.firstPeriod ?? 0) && periodRecord(l, h.month).closing[leafOf(c.chart, '1423')] !== x.balance) return true;
  if (h.month < journalFrom(l)) return false;
  const entries = entriesBetween(l, h.month, h.month);
  const receipts = entries.filter(e => e.source === 'loans.recovered' && e.lines.some(v => v.dims?.product === ablProduct));
  if (receipts.length !== Number(x.recovered > 0) || receipts.some(e =>
    e.lines.length !== 2 || !e.lines.some(v => v.account === leafOf(c.chart, c.roles.cash) &&
      v.dims?.kind === 'receipt' && v.dims.product === ablProduct && v.amount === x.recovered) ||
    !e.lines.some(v => v.account === leafOf(c.chart, c.roles.allowance) && v.amount === -x.recovered))) return true;
  const rows = entries.flatMap(e => e.lines).filter(v => v.dims?.product === ablProduct);
  const sum = (code: string, sign = 0) => rows.reduce((n, v) => n + (v.account === leafOf(c.chart, code) && (!sign || Math.sign(v.amount) === sign) ? v.amount : 0), 0);
  return sum('1423', 1) !== x.draw || sum('1423', -1) !== -x.paid - x.charged || sum('4120') !== -x.interest - x.earned ||
    sum(c.roles.accruedInterestReceivable) !== x.interest - x.received ||
    sum(c.roles.cash, 1) !== x.received + x.paid + x.fees + x.recovered || sum(c.roles.cash, -1) !== -x.draw ||
    sum(c.roles.deferredLoanFees) !== x.earned - x.fees;
}
