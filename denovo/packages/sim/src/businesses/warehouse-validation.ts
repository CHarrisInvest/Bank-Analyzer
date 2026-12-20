import { warehouseInput, warehouseOrders, type BusinessCase } from '@denovo/config';
import { entriesBetween, journalFrom, periodRecord } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { basis, clearWarehouse, invalidOrders, warehousePosition, warehouseProduct } from './warehouse';
import type { Desk, ServiceClose } from './service';

export function invalidWarehouseBook(c: Catalog, s: GameState, next: number) {
  const ds = s.entityBooks?.services?.desks.filter(d => d.pool === 'warehouse') ?? [];
  if (ds.filter(d => d.completed === undefined).length > 1) return true;
  for (const d of s.entityBooks?.services?.desks ?? []) {
    const o = d.warehouseOrders;
    if (o && (d.pool !== 'warehouse' || d.completed !== undefined || !warehouseOrders.safeParse(o).success ||
      invalidOrders(o, d.history.at(-1)?.warehouse?.book, next, d.exit !== undefined))) return true;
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

export function invalidWarehouse(c: Catalog, s: GameState, d: Desk, b: BusinessCase, h: ServiceClose, prev: ServiceClose | undefined, packet: boolean) {
  const x = h.warehouse, t = b.terms.warehouse;
  if (!x || !t) return !!x !== !!t;
  const u = x.input, old = prev?.warehouse, r = h.reserves;
  const exit = d.exit !== undefined && d.exit <= h.month;
  if (!warehouseInput.safeParse(u).success || u.capital !== Math.max(0, Math.min(u.cet1, u.total)) || u.exit !== exit || h.stock !== x.stock || h.won !== x.won || h.lost !== x.lost ||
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
