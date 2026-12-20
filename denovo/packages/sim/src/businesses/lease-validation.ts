import { leaseBooks } from '@denovo/config';
import { leafOf } from '../accounting/coa';
import { openPeriod, periodRecord } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { roundHalfAway as round } from '../core/money';
import { vintage } from './lease-book';
import { product } from './equipment';

export function invalidEquipment(c: Catalog, s: GameState, packet: boolean, tick: boolean) {
  const desks = s.entityBooks?.leases,
    book = s.bank.loans.equipment;
  if (!desks) return !!book;
  if (
    !Array.isArray(desks) ||
    !leaseBooks.safeParse(tick ? desks.map((d) => ({ ...d, history: d.history.slice(-2) })) : desks)
      .success ||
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
        const amount = x.investment - arrears;
        late += Number(x.late[2]);
        if (amount)
          positions.push({
            amount,
            rate: x.rate,
            months: Math.max(1, x.remaining),
            residual: Math.min(amount, x.residual),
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
        a.acl > a.stock ||
        a.repo > a.chargeOff ||
        a.opened > a.awarded ||
        a.awarded > a.approved ||
        a.approved > a.applications ||
        a.vendor > a.opened ||
        a.opened > a.capacity * t.ticket ||
        (a.opened && (a.reason || (d.exit !== undefined && d.exit <= a.month))) ||
        a.stock !==
          a.opening +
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
