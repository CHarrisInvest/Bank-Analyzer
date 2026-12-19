import { sbaBook, sbaPositions } from '@denovo/config';
import { openPeriod } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { seven } from './sba-economics';

export function invalidSba(c: Catalog, s: GameState, packet: boolean, tick: boolean) {
  const ds = s.entityBooks?.sba,
    book = s.bank.loans,
    positions = book.sba,
    next = openPeriod(s.bank.ledger);
  if (
    ds !== undefined &&
    (!Array.isArray(ds) ||
      !sbaBook.safeParse(tick ? ds.map((d) => ({ ...d, history: d?.history?.slice(-2) })) : ds).success ||
      new Set(ds.map((d) => d.id)).size !== ds.length)
  )
    return true;
  if (positions !== undefined) {
    if (!sbaPositions.safeParse(positions).success) return true;
    const { grid, material } = book,
      p = seven(c);
    const ids = new Set<number>(),
      totals = new Map<number, number>();
    for (const loan of material.loans) {
      if (
        loan.sbaSeverity !== undefined &&
        (!Number.isFinite(loan.sbaSeverity) || loan.sbaSeverity < 0 || loan.product !== p)
      )
        return true;
      if (
        loan.sbaSold !== undefined &&
        (!Number.isSafeInteger(loan.sbaSold) ||
          loan.sbaSold <= 0 ||
          loan.sbaSold >= loan.lent ||
          loan.participated ||
          loan.product !== p)
      )
        return true;
    }
    for (const x of positions) {
      if (
        x.tier >= c.tiers ||
        x.month >= next ||
        x.quarter > material.quarter ||
        !x.held ||
        x.held > x.original ||
        x.discount > x.held ||
        (x.loan && x.units !== 1) ||
        (x.transferred && x.right > 0) ||
        x.nonaccrual > x.late ||
        x.liquidating > x.nonaccrual ||
        x.late > x.held ||
        x.liquidGuarantee > x.liquidating ||
        x.guarantee > x.held ||
        x.liquidGuarantee > x.guarantee ||
        x.sold + x.held > x.original ||
        x.right > x.sold ||
        (x.loan && ids.has(x.loan)) ||
        (!x.desk && (x.sold || x.right || x.discount)) ||
        (x.desk && !ds?.some((d) => d.id === x.desk && x.month > d.paid))
      )
        return true;
      if (x.loan) ids.add(x.loan);
      const i =
        (p * c.tiers + x.tier) * grid.buckets + Math.min(grid.buckets - 1, material.quarter - x.quarter);
      totals.set(i, (totals.get(i) ?? 0) + x.held);
    }
    if (positions.reduce((v, x) => v + x.discount, 0) !== book.deferredFees[p]) return true;
    for (const [i, v] of totals) if (v > Number(grid.balance[i])) return true;
  }
  for (const d of ds ?? []) {
    const b = s.businesses.cases.find((b) => b.id === d.id),
      o = d.pending,
      last = d.history.at(-1);
    if (
      !b ||
      b.terms.line !== 'sba' ||
      b.effective === null ||
      b.effective >= d.paid ||
      d.paid >= next ||
      (b.status === 'runoff') !== (d.exit !== undefined) ||
      (d.exit !== undefined && (d.exit <= d.paid || d.exit >= next)) ||
      (o &&
        (o.id !== d.id ||
          o.month !== next ||
          (o.transfer
            ? b.status !== 'runoff' || !last?.stock || !!last.late || !!last.claim
            : b.status !== 'effective'))) ||
      (!packet && !tick && d.history.length !== next - d.paid - 1)
    )
      return true;
    const stock = positions?.filter((x) => x.desk === d.id) ?? [];
    for (const k of ['held', 'right', 'sold', 'discount'] as const)
      if (
        stock.reduce((v, x) => v + (k === 'sold' && x.transferred ? 0 : x[k]), 0) !==
        (last?.[k === 'sold' ? 'stock' : k] ?? 0)
      )
        return true;
    for (let i = tick ? Math.max(0, d.history.length - 1) : 0; i < d.history.length; i++) {
      const h = d.history[i],
        prior = d.history[i - 1];
      if (
        !h ||
        h.month !== next - d.history.length + i ||
        h.sold > h.covered ||
        h.basis < h.sold ||
        h.basis > h.gross ||
        h.discount > h.held ||
        h.files + h.estimatedFiles > h.capacity ||
        (h.files && h.estimatedFiles) ||
        !!h.gross !== !!(h.files + h.estimatedFiles) ||
        h.transfer !== Boolean(h.transferred) ||
        (h.transfer && (h.refusal || h.late || h.claim || h.stock || h.right)) ||
        ((h.transfer || h.refusal) && (d.exit === undefined || h.month <= d.exit)) ||
        (h.refusal === 'claim' && !h.claim) ||
        (h.refusal === 'arrears' && !h.late) ||
        (h.refusal === 'repaid' && (h.stock || h.claim)) ||
        h.covered > h.gross ||
        h.sold + h.retained !== h.gross ||
        h.exposed + h.covered !== h.gross ||
        (h.sold && (!h.secondary || !h.share)) ||
        (h.secondary && !h.plp) ||
        (h.plp && (!h.lender || h.track < c.config.sba.record || h.reason)) ||
        h.sold + h.premium !== h.proceeds ||
        h.gain !== h.proceeds + h.created - h.basis ||
        h.stock !== h.opening + h.sold - h.prepaid - h.scheduled - h.defaulted - h.transferred ||
        h.late > h.stock ||
        h.claim !== h.defaulted ||
        h.collections + h.reimbursed !== h.servicing + h.remitted ||
        ((prior || !packet) &&
          (h.reimbursed !== (prior?.claim ?? 0) ||
            h.opening !== (prior?.stock ?? 0) ||
            h.discount + h.accreted + h.discountApplied !== (prior?.discount ?? 0) + h.basis - h.sold ||
            h.right + h.amortization !== h.created + (prior?.right ?? 0))) ||
        (d.exit !== undefined && h.month >= d.exit && (h.gross || h.first || h.usda))
      )
        return true;
    }
  }
  return false;
}
