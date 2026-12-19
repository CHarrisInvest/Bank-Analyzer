import { z } from 'zod';
import { MARKETING_CHANNELS, type CardContract } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { ServiceClose } from './service';
import { invoice } from './cards';
import { costLevel } from '../game/marketing';
import { roundHalfAway as round } from '../core/money';

const amount = z.int().nonnegative(),
  count = z.number().nonnegative();
const cardRecord = z.strictObject({
  purchases: amount,
  reversals: amount,
  qualifying: amount,
  share: amount,
  bounty: amount,
  earned: amount,
  applications: count,
  approvals: count,
  baseline: count,
  marginal: count,
  channels: z.array(count).length(MARKETING_CHANNELS.length),
  attributed: count,
  incremental: count,
  organic: count,
  activated: count,
  active: count,
  inactive: count,
  utilization: count.max(1),
  disrupted: z.boolean(),
  due: amount,
  settled: amount,
  receivable: amount,
  media: amount,
  disclosure: amount,
  review: amount,
  commission: amount,
  acquisitionPay: amount,
  acquisition: amount,
  level: z.number().positive(),
});
const same = (x: number, y: number) => Math.abs(x - y) < 1e-8;
export function invalidCards(c: Catalog, h: ServiceClose, prior: ServiceClose | undefined, t?: CardContract) {
  const r = h.cards;
  if (!t || !r) return t !== undefined || r !== undefined;
  const q = c.config.cards;
  if (
    !cardRecord.safeParse(r).success ||
    (h.month >= t.expires && h.authority) ||
    (r.disrupted && h.room > 0) ||
    !same(r.applications, h.asked) ||
    r.approvals > h.asked + 1e-8 ||
    h.won > r.approvals * q.completion + 1e-8 ||
    !same(r.activated, h.won * q.activation) ||
    !same(r.active + r.inactive, h.stock) ||
    r.utilization !== q.utilization * (h.stock ? h.served / h.stock : 0) ||
    r.level !== costLevel(c, h.month) ||
    r.attributed > h.won + 1e-8 ||
    !same(
      r.attributed,
      r.channels.reduce((x, y) => x + y, 0),
    ) ||
    !same(r.incremental, Math.max(0, h.won - r.baseline)) ||
    !same(r.organic + r.incremental, h.won) ||
    r.settled !== (r.disrupted ? 0 : r.due) ||
    r.receivable !== r.due - r.settled + r.earned ||
    (prior &&
      (r.due !== prior.cards?.receivable ||
        !same(r.active, prior.cards.active * (h.opening ? 1 - h.lost / h.opening : 0) + r.activated)))
  )
    return true;
  const flow = invoice(q, t, r.active, r.activated, h.prices, r.utilization);
  const payout = c.config.service.pools.cards.payout;
  const distribution = MARKETING_CHANNELS.reduce(
    (n, k, i) =>
      k === 'coBrand' || k === 'partnership' ? n + Number(r.channels[i]) * q.activation * t.bounty * q[k] : n,
    0,
  );
  return (
    Object.entries(flow).some(([key, value]) => r[key as keyof typeof flow] !== value) ||
    r.earned !== h.revenue ||
    h.gross !== h.revenue ||
    h.payout !== round(h.revenue * payout) ||
    r.commission !== round(distribution) ||
    r.review !== round((h.asked * q.review * h.prices) / c.config.service.pricing[h.price]) ||
    r.acquisitionPay !== round((h.payroll * h.asked) / Math.max(1, h.done + h.asked)) ||
    r.acquisition !==
      r.acquisitionPay + r.media + r.disclosure + r.review + r.commission + round(r.bounty * payout)
  );
}
