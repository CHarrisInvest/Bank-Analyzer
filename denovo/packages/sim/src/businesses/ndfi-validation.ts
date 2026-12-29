import {heldByBank} from './merchant';
import { conflictingRenewal } from './warehouse';
import { groupConfig, ndfiInput, ndfiOrders, type BusinessCase } from '@denovo/config';
import { entriesBetween, journalFrom, periodRecord } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import { totalDeposits } from '../bank/measures';
import { hashString, hex64 } from '../core/hash';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { clearNdfi, invalidNdfiOrders, ndfiPosition, ndfiProduct } from './ndfi';
import type { Desk, ServiceClose } from './service';

export function invalidNdfiBook(c: Catalog, s: GameState, next: number) {
  const ds = s.entityBooks?.services?.desks.filter(d => d.pool === 'ndfi') ?? [];
  if (ds.filter(d => d.completed === undefined).length > 1) return true;
  for (const d of s.entityBooks?.services?.desks ?? []) {
    const o = d.ndfiOrders;
    if (o && (d.pool !== 'ndfi' || d.completed !== undefined || !ndfiOrders.safeParse(o).success ||
      conflictingRenewal(s, d.id, o) || invalidNdfiOrders(o, d.history.at(-1)?.ndfi?.book, next, d.exit !== undefined))) return true;
  }
  const last = ds.findLast(d => d.completed === undefined && d.history.length)?.history.at(-1);
  const { loans } = s.bank;
  const x = last?.ndfi, w = loans.grid.ndfi;
  if (!x) return !!w;
  const i = c.loans.findIndex(p => p.id === ndfiProduct);
  return !w || JSON.stringify(w) !== JSON.stringify(ndfiPosition(c, x, last.month)) ||
    loans.deferredFees[i] !== x.deferred || loans.allowance[i] !== (last.reserves?.acl ?? 0) ||
    loans.unfunded[i] !== (last.reserves?.unused ?? 0) || loans.interest[i] !== x.interest ||
    loans.drawn[i] !== x.draw || loans.chargedOff[i] !== x.charged || loans.recovered[i] !== x.recovered;
}

// Reconstruct pre-bid limits separately from award and collateral replay.
// Forecast packets may have discarded the prior GL and capital series.
function invalidUnderwriting(c: Catalog, s: GameState, desk: Desk, h: ServiceClose, limit: number, prev: ServiceClose | undefined, packet: boolean) {
  const x = h.ndfi;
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
  const team = c.config.service.pools.ndfi, q = c.config.ndfi;
  const other = s.entityBooks?.services?.desks.filter(d => d.bank && d.id !== desk.id && d.paid < h.month && (d.completed === undefined || d.completed >= h.month)) ?? [];
  if (!other.length && (v.seniorRisk || v.seniorCash !== c.config.service.sharedCents)) return true;
  const claims = other.reduce((sum, d) => {
    const r = d.pool === 'correspondent' ? d.history.findLast(row => row.month === prior)?.interbank : undefined;
    return sum + (d.history.findLast(row => row.month === prior)?.abl?.unused ?? 0) + (d.history.findLast(row => row.month === prior)?.warehouse?.unused ?? 0) + (r?.unused ?? 0) + (r?.payable ?? 0) + (r?.accrued ?? 0);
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
  const risk = v.seniorRisk + v.priorUnused * (1 - Number(c.loanCommitmentConversion[c.loans.findIndex(p => p.id === ndfiProduct)]));
  const equity = Math.floor(Math.round(v.equity / u.cet1Target - v.rwa) - risk);
  const total = Math.floor(Math.round(v.totalCapital / u.totalTarget - v.rwa) - risk);
  const leverage = Math.floor(Math.round(v.tier1 / v.leverageTarget - v.leverageAssets) * v.leverageTarget);
  const aggregate = Math.max(0, Math.floor(v.totalCapital * q.aggregate));
  const eligible = v.authorized && Math.min(free, equity, total, leverage) >= 0;
  const room = eligible ? Math.max(0, Math.floor(Math.min(v.serviceRoom, free / limit, Math.min(equity, total) / limit, aggregate / limit - h.opening))) : 0;
  return ((prev || !packet) && v.priorUnused !== (prev?.ndfi?.unused ?? 0)) ||
    u.stress !== Math.max(0, Math.min(1, 1 - u.demand)) || u.cash !== Math.max(0, free) || u.cet1 !== equity || u.total !== total ||
    u.single !== Math.max(0, Math.floor(v.totalCapital * Math.min(q.house, c.config.material.lendingLimit.shareOfCapital * v.houseLimitShare))) ||
    u.leverage !== leverage || u.aggregate !== aggregate || u.eligible !== eligible || h.room !== room ||
    x.inputCheck !== hex64(hashString(JSON.stringify(u)));
}

export function invalidNdfi(c: Catalog, s: GameState, d: Desk, b: BusinessCase, h: ServiceClose, prev: ServiceClose | undefined, packet: boolean) {
  const x = h.ndfi, t = b.terms.ndfi;
  if (!x || !t) return !!x !== !!t;
  const u = x.input, old = prev?.ndfi, r = h.reserves;
  const exit = d.exit !== undefined && d.exit <= h.month;
  // These checks also apply at the first retained forecast close, where
  // the preceding book is unavailable for replay.
  const pledges = x.book.lines.flatMap(f=>f.investors.map(i=>i.pledge));
  if (new Set(pledges).size !== pledges.length || new Set(x.book.lines.map(f=>f.id)).size!==x.stock ||
      x.book.lines.some(f=>f.limit!==t.limit || f.funded+f.pending>f.limit || f.borrower!=='ndfi/'+b.id+'/'+f.id ||
        (f.specialty && f.investors.length) || (f.failedAt!==undefined && f.funded) ||
        (f.releaseAt!==undefined && (!f.pending || f.releaseAt>h.month)) ||
        f.investors.some((i,j)=> i.pledge!==f.borrower+'/'+j || i.original!==i.uncalled+i.called+i.collected+i.lost ||
          [i.uncalled,i.called,i.collected,i.lost].some(n=>!Number.isSafeInteger(n)||n<0))) ||
      u.demand!==Math.max(0,1+u.equityReturn-Math.max(0,u.tightening)) ||
      u.flow!==(t.segment==='fund'?0:u.specialty)+(t.segment==='specialty'?0:u.fund) ||
      x.estate!==x.book.lines.reduce((sum,f)=>sum+f.estate,0)) return true;
  if (!ndfiInput.safeParse(u).success || invalidUnderwriting(c, s, d, h, t.limit, prev, packet) ||
    u.capital !== Math.max(0, Math.min(u.cet1, u.total)) || u.exit !== exit || h.stock !== x.stock || h.won !== x.won || h.lost !== x.lost ||
    h.asked !== x.asked || h.moved !== x.moved || ((prev || !packet) && h.transferred !== (!!prev?.transferred || x.moved>0)) || h.cross || h.referrals || h.attached ||
    (!u.eligible && h.room) || h.room * t.limit > Math.min(u.cash, u.capital) ||
    (u.eligible && (!h.authority || !h.funding || !h.staffing || !h.operational || u.disrupted || !t.reviewed ||
      h.month >= t.expires || t.limit > u.single)) || x.pending > x.unused || x.recovered > (old?.estate ?? (packet ? Infinity : 0)) ||
    x.pending !== x.book.lines.reduce((n, f) => n + f.pending, 0) ||
    x.frozen !== x.book.lines.reduce((n, f) => n + (f.failedAt !== undefined ? f.pending : 0), 0)) return true;
  if (old || h.month === d.paid + 1 || !packet) {
    const opening = old?.book ?? { lines: [], next: 1 };
    if (invalidNdfiOrders(u.orders, opening, h.month, exit) || new Set(u.defaults).size !== u.defaults.length ||
      u.defaults.some(id => !opening.lines.some(f => f.id === id && f.failedAt === undefined)) ||
      x.balance !== (old?.balance ?? 0) + x.draw - x.paid - x.charged ||
      x.deferred !== (old?.deferred ?? 0) + x.fees - x.earned ||
      x.receivable !== (old?.receivable ?? 0) + x.interest - x.received ||
      JSON.stringify(clearNdfi(c, b, h, opening, u)) !== JSON.stringify(x)) return true;
  }
  if (d.completed !== undefined && h.month > d.completed) return !!(r || x.stock || x.draw || x.balance || x.unused);
  if (!r || r.acl !== Math.round(x.acl * (1 + r.overlay)) || r.unused !== x.frozen + Math.round((x.reserve - x.frozen) * (1 + r.overlay)) ||
    ((prev || !packet) && r.provision !== r.acl + r.unused + x.charged - x.recovered - (prev?.reserves?.acl ?? 0) - (prev?.reserves?.unused ?? 0))) return true;
  const l = s.bank.ledger;
  if (h.month >= (l.firstPeriod ?? 0) && periodRecord(l, h.month).closing[leafOf(c.chart, '1474')] !== x.balance) return true;
  if (h.month < journalFrom(l)) return false;
  const entries = entriesBetween(l, h.month, h.month);
  const receipts = entries.filter(e => e.source === 'loans.recovered' && e.lines.some(v => v.dims?.product === ndfiProduct));
  if (receipts.length !== Number(x.recovered > 0) || receipts.some(e =>
    e.lines.length !== 2 || !e.lines.some(v => v.account === leafOf(c.chart, c.roles.cash) &&
      v.dims?.kind === 'receipt' && v.dims.product === ndfiProduct && v.amount === x.recovered) ||
    !e.lines.some(v => v.account === leafOf(c.chart, c.roles.allowance) && v.amount === -x.recovered))) return true;
  const rows = entries.flatMap(e => e.lines).filter(v => v.dims?.product === ndfiProduct);
  const sum = (code: string, sign = 0) => rows.reduce((n, v) => n + (v.account === leafOf(c.chart, code) && (!sign || Math.sign(v.amount) === sign) ? v.amount : 0), 0);
  return sum('1474', 1) !== x.draw || sum('1474', -1) !== -x.paid - x.charged || sum('4140') !== -x.interest - x.earned ||
    sum(c.roles.accruedInterestReceivable) !== x.interest - x.received ||
    sum(c.roles.cash, 1) !== x.received + x.paid + x.fees + x.recovered || sum(c.roles.cash, -1) !== -x.draw ||
    sum(c.roles.deferredLoanFees) !== x.earned - x.fees;
}
