import type { LeaseContract } from '@denovo/config';
import { leaseBooks } from '@denovo/config';
import { leafOf } from '../accounting/coa';
import { openPeriod, periodRecord } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { roundHalfAway as round } from '../core/money';
import { performing, vintage, type Vintage } from './lease-book';
import { leaseExpense, leaseRow, product, settleSchedule, type LeaseDesk } from './equipment';

// The worker retains the oldest possible live vintage plus its three
// delinquency months and the next sale. A full import replays every close.
function invalidRights(c: Catalog, d: LeaseDesk, t: LeaseContract, next: number, packet: boolean) {
  const count = next - d.paid - 1;
  if (d.evidence.length !== (packet ? Math.min(count, d.history.length + 101) : count)) return true;
  let cohorts: Vintage[] = [];
  let previous: ReturnType<typeof leaseRow> | undefined;
  for (const [i, record] of d.evidence.entries()) {
    if (record.month !== next - d.evidence.length + i) return true;
    const row = leaseRow(record.month);
    for (const x of record.signed) {
      if (
        x.month !== record.month ||
        x.tier >= c.tiers ||
        x.fee !== round(x.cost * (c.loans[product(c)]?.fees.upfront ?? 0))
      )
        return true;
      cohorts.push(vintage(t, x.month, x.tier, x.cost, x.coupon, x.fee, x.risk, x.severity));
      row.opened += x.cost;
      row.fees += x.fee;
    }
    settleSchedule(c, cohorts, row, previous, record);
    cohorts = cohorts.filter((x) => x.investment);
    const booked = d.history[record.month - next + d.history.length];
    if (booked)
      for (const k of [
        'assigned',
        'opened',
        'fees',
        'stock',
        'face',
        'files',
        'life',
        'residual',
        'rents',
        'principal',
        'interest',
        'early',
        'penalty',
        'renewed',
        'purchase',
        'returned',
        'missed',
        'cured',
        'modified',
        'late',
        'chargeOff',
        'acl',
        'provision',
        'repo',
        'recovered',
        'gain',
        'proceeds',
      ] as const)
        if (row[k] !== booked[k]) return true;
    previous = row;
  }
  return JSON.stringify(d.cohorts) !== JSON.stringify(cohorts);
}

export function invalidEquipment(c: Catalog, s: GameState, packet: boolean, tick: boolean) {
  const desks = s.entityBooks?.leases,
    book = s.bank.loans.equipment;
  if (!desks) return !!book;
  if (
    !Array.isArray(desks) ||
    !leaseBooks.safeParse(
      tick
        ? desks.map((d) => ({ ...d, history: d.history.slice(-2), evidence: d.evidence.slice(-1) }))
        : desks,
    ).success ||
    new Set(desks.map((d) => d.id)).size !== desks.length
  )
    return true;
  const next = openPeriod(s.bank.ledger),
    p = c.loans[product(c)];
  if (!p) return true;
  let investment = 0,
    acl = 0,
    late = 0,
    feeBasis = 0;
  const positions = [];
  for (const d of desks) {
    const b = s.businesses.cases.find((x) => x.id === d.id),
      t = b?.terms.lease,
      h = d.history.at(-1),
      o = d.pending;
    const sub = s.entityBooks?.children.find((x) => x.scope === d.id);
    if (
      !t ||
      !b ||
      b.effective === null ||
      d.paid <= b.effective ||
      d.paid >= next ||
      (b.terms.line === 'equipment') === !!sub ||
      (d.exit !== undefined) !== (b.status === 'runoff') ||
      (o &&
        (o.month !== next ||
          o.id !== d.id ||
          (o.policy
            ? b.status !== 'effective'
            : !h?.stock ||
              (h.late && !o.successor?.acceptsArrears) ||
              h.unpaid ||
              h.successor ||
              b.status !== 'runoff'))) ||
      (!packet && d.history.length !== next - d.paid - 1) ||
      new Set(d.cohorts.map((x) => x.month + ':' + x.tier)).size !== d.cohorts.length
    )
      return true;
    const order = d.transfer;
    if (
      order &&
      (!order.successor ||
        order.id !== d.id ||
        d.exit === undefined ||
        order.month <= d.exit ||
        order.month >= next)
    )
      return true;
    if (
      d.seats !== (d.exit === undefined ? (h?.seats ?? 0) : 0) ||
      (!tick && invalidRights(c, d, t, next, packet))
    )
      return true;
    let stock = h?.returned ?? 0,
      residual = 0,
      face = 0,
      delinquent = 0;
    for (const x of d.cohorts) {
      const signed = d.history.find((a) => a.month === x.month);
      if (
        (signed && x.cost > signed.opened) ||
        (x.option !== t.option &&
          !(t.option === 'renew' && x.option === 'purchase' && next > x.month + t.months))
      )
        return true;
      const arrears = x.late.reduce((a, v) => a + v, 0);
      if (
        x.tier >= c.tiers ||
        x.month <= d.paid ||
        x.month >= next ||
        x.investment > x.principal ||
        x.principal > x.cost ||
        x.residual > x.investment ||
        x.investment < arrears ||
        x.fee !== round(x.cost * p.fees.upfront) ||
        x.remaining !==
          Math.max(
            0,
            x.month +
              t.months -
              next +
              1 +
              (t.option === 'renew' && x.option === 'purchase' ? c.config.equipment.extension : 0),
          ) ||
        (!tick && x.rate !== vintage(t, x.month, x.tier, x.cost, x.coupon, x.fee, x.risk, x.severity).rate)
      )
        return true;
      stock += x.investment;
      residual += x.residual;
      face += x.principal;
      delinquent += arrears;
      if (!sub) {
        const { basis: amount, residual: balloon } = performing(x);
        late += Number(x.late[2]);
        if (amount)
          positions.push({
            amount,
            rate: x.rate,
            months: Math.max(1, x.remaining),
            residual: balloon,
          });
      }
    }
    if (
      stock !== (h?.stock ?? 0) ||
      face !== (h?.face ?? 0) ||
      residual !== (h?.residual ?? 0) ||
      delinquent !== (h?.late ?? 0)
    )
      return true;
    const completed = d.history.find(
      (a) => d.exit !== undefined && a.month >= d.exit && !a.stock && !a.repo && !a.unpaid && !a.cost,
    )?.month;
    if (
      (!packet && completed !== d.completed) ||
      (d.completed !== undefined &&
        (d.exit === undefined ||
          d.completed < d.exit ||
          d.completed >= next ||
          stock ||
          h?.repo ||
          h?.unpaid ||
          h?.cost))
    )
      return true;
    if (!sub) {
      investment += stock;
      acl += h?.acl ?? 0;
      feeBasis += face + (h?.returned ?? 0) - stock;
    }
    for (let i = tick ? d.history.length - 1 : 0; i >= 0 && i < d.history.length; i++) {
      const a = d.history[i],
        prev = d.history[i - 1];
      if (
        !a ||
        a.month !== next - d.history.length + i ||
        a.successor !== (order && a.month >= order.month ? order.successor?.name : '') ||
        (order?.month === a.month &&
          (!packet || prev) &&
          (!prev?.stock || prev.unpaid || (prev.late && !order.successor?.acceptsArrears))) ||
        a.support !== (a.successor ? 0 : Math.ceil(a.files / c.config.equipment.support)) ||
        a.cost !== leaseExpense(c, d, t, a) ||
        a.commission !==
          round(a.vendor * c.config.equipment.vendorFee) +
            (b.terms.route.mode === 'partner' ? round(a.fees * (1 - b.terms.route.bankShare)) : 0) ||
        a.acl > a.stock ||
        a.repo > a.chargeOff ||
        a.opened > a.awarded ||
        a.awarded > a.approved ||
        a.approved > a.applications ||
        a.vendor > a.opened ||
        a.opened > a.capacity * t.ticket ||
        (a.opened && (a.reason || (d.exit !== undefined && d.exit <= a.month))) ||
        a.stock !==
          a.opening - (a.assigned??0) +
            a.opened -
            a.fees -
            a.principal -
            a.early -
            a.chargeOff -
            a.purchase +
            a.gain -
            a.proceeds ||
        a.cash !==
          a.interest +
            a.penalty +
            a.principal +
            a.purchase +
            a.early +
            a.proceeds +
            a.recovered -
            a.opened +
            a.fees -
            a.paid
      )
        return true;
      if (
        (!packet || prev) &&
        (a.opening !== (prev?.stock ?? 0) ||
          a.acl !== (prev?.acl ?? 0) + a.provision - a.chargeOff + a.recovered ||
          a.unpaid !== (prev?.unpaid ?? 0) + a.cost - a.paid ||
          a.gain !== a.proceeds - (prev?.returned ?? 0) ||
          a.recovered > (prev?.repo ?? 0) ||
          a.proceeds >
            round(
              (prev?.returned ?? 0) *
                (1 + 2 * c.config.equipment.saleCost) *
                (1 - c.config.equipment.saleCost),
            ))
      )
        return true;
      if (sub) {
        const r = periodRecord(sub.ledger, a.month);
        if (
          r.closing[leafOf(c.chart, p.ledger.balance)] !== a.stock ||
          r.closing[leafOf(c.chart, c.roles.allowance)] !== -a.acl ||
          r.activity[leafOf(c.chart, p.ledger.interestIncome)] !== -a.interest - a.penalty
        )
          return true;
      }
    }
  }
  return book
    ? book.feeBasis !== feeBasis ||
        book.acl !== acl ||
        book.investment !== investment ||
        book.late !== late ||
        JSON.stringify(book.positions) !== JSON.stringify(positions)
    : desks.some((d) => d.history.length);
}
