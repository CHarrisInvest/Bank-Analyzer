import { obligations } from './trust-service';
import { roundHalfAway as round } from '../core/money';
import { servicingBook, type ServicingCohort } from '@denovo/config';
import { openPeriod } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { arrears, fixed } from './servicing-economics';

// The least months a loan in each late stage has missed by a close, and the most: it can first fall behind the month after its delivery.
function missedFits(x: ServicingCohort, next: number) {
  const months = next - x.month - 2;
  return (
    !!x.missed?.some((n) => n) &&
    [x.miss, x.trouble, x.sixty, x.ninety].every((amount, i) => {
      const missed = x.missed?.[i] ?? 0;
      return i === 1 ? !missed : missed <= amount * months && missed >= amount * (LEAST[i] ?? 0);
    })
  );
}
const LEAST = [0, 0, 1, 2];

export function servicingProblem(c: Catalog, s: GameState, packet: boolean, tick: boolean) {
  const ds = s.entityBooks?.servicing,
    next = openPeriod(s.bank.ledger);
  if (ds === undefined)
    return !!(s.bank.msr || s.bank.msrReserve || s.mortgages?.some((d) => d.history.at(-1)?.msr));
  if (
    !Array.isArray(ds) ||
    !servicingBook.safeParse(tick ? ds.map((d) => ({ ...d, history: d?.history?.slice(-2) })) : ds).success
  )
    return true;
  let rights = 0,
    reserve = 0;
  for (const d of ds) {
    const b = s.businesses.cases.find((x) => x.id === d.id),
      h = d.history.at(-1),
      o = d.pending;
    if (
      !b?.terms.servicing ||
      b.effective === null ||
      b.effective >= d.paid ||
      d.paid >= next ||
      (d.exit !== undefined) !== (b.status === 'runoff') ||
      (o &&
        (o.id !== d.id ||
          o.month !== next ||
          (o.transfer
            ? !h?.stock ||
              b.status !== 'runoff' ||
              d.cohorts.some((x) => x.ginnie && o.month < x.month + c.config.mortgage.buyoutDelay)
            : b.status !== 'effective' || (o.contract && o.contract > (o.policy ?? d.policy).limit)))) ||
      (!packet && !tick && d.history.length !== next - d.paid - 1)
    )
      return true;
    if (
      (b.terms.line === 'servicingOffice' && (d.policy.retain || o?.policy?.retain)) ||
      (o?.contract && b.terms.route.mode === 'partner') ||
      new Set(d.cohorts.map((x) => x.month + ':' + (x.channel === 'external'))).size !== d.cohorts.length
    )
      return true;
    let stock = 0,
      escrow = 0,
      right = 0,
      value = 0,
      allowance = 0,
      late = 0,
      files = 0;
    for (const x of d.cohorts) {
      if (
        x.month <= d.paid ||
        x.month >= next ||
        !x.par ||
        x.par > x.original ||
        x.escrow !== Math.round(x.par * c.config.servicing.escrow) ||
        (!packet &&
          !tick &&
          x.original !==
            d.history[x.month - d.paid - 1]?.[x.channel === 'external' ? 'external' : 'added']) ||
        (x.channel !== 'external' && x.ginnie !== !!c.loans[x.product]?.guarantee) ||
        (b.terms.servicing.fairValue && x.basis !== x.value) ||
        x.product >= c.loans.length ||
        !c.loanSale[x.product] ||
        x.month + Number(c.loanTermMonths[x.product]) < next ||
        arrears(x) > x.par ||
        (!!x.missed && !missedFits(x, next)) ||
        x.right !== Math.min(x.value, x.basis) ||
        (x.channel === 'external'
          ? x.right || x.value || x.basis || x.ginnie
          : b.terms.line !== 'servicing') ||
        (x.ginnie && !b.terms.servicing.government)
      )
        return true;
      stock += x.par;
      escrow += x.escrow;
      right += x.right;
      value += x.value;
      allowance += x.basis - x.right;
      late += arrears(x);
      files += x.files;
    }
    if (
      d.due.some(
        (a, i) =>
          (!packet &&
            !tick &&
            d.history[a.month - c.config.servicing.delay - d.paid - 1]?.advanced !== a.amount) ||
          a.month < next ||
          a.month >= next + c.config.servicing.delay ||
          a.month <= (d.due[i - 1]?.month ?? 0),
      ) ||
      d.due.reduce((v, a) => v + a.amount, 0) !== (h?.advances ?? 0) ||
      stock !== (h?.stock ?? 0) ||
      escrow !== (h?.escrow ?? 0) ||
      right !== (h?.right ?? 0) ||
      value !== (h?.value ?? 0) ||
      allowance !== (h?.reserve ?? 0) ||
      late !== (h?.late ?? 0) ||
      files !== (h?.files ?? 0)
    )
      return true;
    rights += right;
    reserve += allowance;
    for (let i = tick ? Math.max(0, d.history.length - 1) : 0; i < d.history.length; i++) {
      const a = d.history[i],
        prev = d.history[i - 1];
      if (
        !a ||
        a.month !== next - d.history.length + i ||
        (a.initial &&
          (!a.retain ||
            (!packet &&
              !s.mortgages?.some((m) =>
                m.history.some((x) => x.month === a.month && x.msr === a.initial && x.delivered === a.added),
              )))) ||
        (a.transferred && !a.transfer) ||
        (a.transfer && (d.exit === undefined || d.exit >= a.month)) ||
        a.beginning + a.added + a.external !==
          a.scheduled + a.prepaid + a.liquidated + a.buyout + a.transferred + a.stock ||
        a.external !== a.admitted ||
        a.buyout !== a.claim + a.loss ||
        a.defaults !== a.liquidated + a.buyout ||
        a.escrowOpen + a.escrowIn !== a.escrowOut + a.escrow ||
        a.collections + a.advanced !== a.fees + a.remitted ||
        a.added > 0 !== a.initial > 0 ||
        a.late > a.stock
      )
        return true;
      if (a.trust || s.entityBooks?.trusts) {
        const work = obligations(s, d.id, a.month, true);
        if (JSON.stringify(a.trust) !== JSON.stringify(work)) return true;
        if (work || prev?.trust) {
          const q = c.config.servicing, route = b.terms.route;
          const seats = 'producers' in route ? route.producers : 1;
          const done = d.exit !== undefined && d.exit <= a.month && !a.stock && !a.claim && !a.advances && !work;
          if (a.seats !== seats || (h === a && d.seats !== (done ? 0 : seats))) return true;
          if (prev) {
            const salary = route.mode === 'partner' ? 0 : seats * q.seat;
            const platform = route.mode === 'partner' ? 0 : fixed(q, 0, prev.files + (work?.stock ?? 0) / q.ticket);
            const exit = (d.exit === a.month ? q.termination : 0) + (a.transfer ? round(prev.files * q.transfer) : 0)
              + round(((work?.transferring ?? 0) / q.ticket) * q.transfer);
            const severance = done ? round(salary * c.config.staffing.hiring.severanceMonths) : 0;
            if (a.exitCost !== exit || a.penalty !== a.queue * q.overload ||
                a.cost !== platform + salary + severance + a.variable + a.partner + a.penalty + exit) return true;
          }
        }
      }
      if (prev || a.month === d.paid + 1) {
        if (
          a.beginning !== (prev?.stock ?? 0) ||
          a.insurance !== (prev?.claim ?? 0) ||
          a.escrowOpen !== (prev?.escrow ?? 0) ||
          a.advances + a.recovered + a.writtenOff !== (prev?.advances ?? 0) + a.advanced ||
          a.right !== (prev?.right ?? 0) + a.initial - a.amortization - a.impairment + a.mark
        )
          return true;
      }
    }
  }
  for (const m of s.mortgages ?? [])
    for (const sale of tick ? m.history.slice(-1) : m.history) {
      if (
        sale.msr &&
        !ds.some((d) =>
          d.history.some(
            (a) => a.month === sale.month && a.initial === sale.msr && a.added === sale.delivered,
          ),
        )
      )
        return true;
    }
  return rights !== (s.bank.msr ?? 0) || reserve !== (s.bank.msrReserve ?? 0);
}
