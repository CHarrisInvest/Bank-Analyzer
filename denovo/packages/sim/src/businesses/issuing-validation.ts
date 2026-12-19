import { z } from 'zod';
import { MARKETING_CHANNELS, issuePolicy, type Processor } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { ServiceClose } from './service';
import { economics, products, underwriting } from './issuing';
import { costLevel } from '../game/marketing';
import { roundHalfAway as round } from '../core/money';
import { lateIn, LATE, LATE_SLOTS } from '../kernels/loan-grid';

const cents = z.int().nonnegative(),
  count = z.number().nonnegative();
const record = z.strictObject({
  policy: issuePolicy,
  converted: count,
  invited: z.boolean(),
  disrupted: z.boolean(),
  share: count.max(1),
  active: count,
  activated: count,
  inactive: count,
  applications: count,
  approvals: count,
  channels: z.array(count).length(MARKETING_CHANNELS.length),
  baseline: count,
  marginal: count,
  anniversaries: z.array(count).length(12),
  annual: cents,
  transactors: count,
  revolvers: count,
  attributed: count,
  incremental: count,
  organic: count,
  direct: cents,
  acquisitionPay: cents,
  media: cents,
  disclosure: cents,
  level: count.positive(),
  acquisition: cents,
  interchange: cents,
  partner: cents,
  network: cents,
  processing: cents,
  fraud: cents,
  rewards: cents,
  brand: cents,
  settled: cents,
  payable: cents,
  outstanding: cents,
  cost: cents,
  collection: cents,
  books: z
    .array(
      z.strictObject({
        id: z.enum(products),
        accounts: count,
        active: count,
        opening: cents,
        limit: cents,
        apr: count,
        requested: cents,
        purchases: cents,
        reversals: cents,
        qualifying: cents,
        payments: cents,
        balance: cents,
        available: cents,
        utilization: count,
        late: cents,
        chargedOff: cents,
        recovered: cents,
        recoverable: cents,
        interest: cents,
        accrued: cents,
        provision: z.int(),
        allowance: cents,
        tiers: z
          .array(
            z.strictObject({ initial: cents, added: cents, retained: cents, change: z.int(), limit: cents }),
          )
          .length(5),
      }),
    )
    .length(2),
});
const same = (a: number, b: number) => Math.abs(a - b) < 1e-7;
export function invalidIssuing(
  c: Catalog,
  h: ServiceClose,
  prev: ServiceClose | undefined,
  t: Processor | undefined,
  share: number,
  first: boolean,
) {
  const r = h.issuing,
    prior = prev?.issuing;
  if (!r || !t) return !!r !== !!t;
  const q = c.config.issuing;
  if (
    !record.safeParse(r).success ||
    r.share !== share ||
    r.level !== costLevel(c, h.month) ||
    (t.coBrand && r.policy.reward.kind === 'none') ||
    (h.authority && h.month >= t.expires) ||
    (r.invited && !t.conversion) ||
    (prior?.invited && !r.invited) ||
    (r.converted && (!r.invited || prior?.invited || r.converted > h.cross + 1e-7)) ||
    !same(h.asked, r.converted + r.applications) ||
    r.approvals > r.applications + 1e-7 ||
    h.won > r.converted + r.approvals * c.config.cards.completion + 1e-7 ||
    !same(r.active + r.inactive, h.stock) ||
    !same(r.activated, h.won * c.config.cards.activation) ||
    !same(r.revolvers, r.active * q.revolve) ||
    !same(r.transactors, r.active * (1 - q.revolve)) ||
    !same(
      r.active,
      r.anniversaries.reduce((a, b) => a + b, 0),
    ) ||
    r.annual !== round(Number(r.anniversaries[h.month % 12]) * r.policy.annual) ||
    !same(
      r.attributed,
      r.channels.reduce((a, b) => a + b, 0),
    ) ||
    !same(r.incremental, Math.max(0, h.won - r.converted - r.baseline)) ||
    !same(r.organic + r.incremental + r.converted, h.won) ||
    r.acquisition !== r.direct + r.acquisitionPay + r.media + r.disclosure ||
    r.acquisitionPay !== round((h.payroll * h.asked) / Math.max(1, h.done + h.asked)) ||
    r.collection !== round(r.books.reduce((n, b) => n + b.late, 0) * q.collection) ||
    r.cost !== r.direct + r.collection + r.partner + r.network + r.processing + r.fraud + r.brand ||
    h.payout ||
    h.gross !== h.revenue ||
    h.revenue !== r.annual + r.interchange ||
    (r.disrupted && (h.room || r.interchange || r.settled)) ||
    ((first || prior) &&
      (r.settled !== (r.disrupted ? 0 : (prior?.payable ?? 0)) ||
        r.payable !== (prior?.payable ?? 0) + r.rewards - r.settled))
  )
    return true;
  const flows = economics(
    c,
    t,
    r.policy,
    r.books.reduce((n, x) => n + x.qualifying, 0),
    share,
  );
  if (
    Object.entries(flows).some(([k, v]) => v !== r[k as keyof typeof flows]) ||
    r.outstanding !== r.payable + r.books.reduce((n, x) => n + x.balance + x.recoverable + x.accrued, 0)
  )
    return true;
  const keep = h.opening ? Math.max(0, 1 - h.lost / h.opening) : 0;
  const review =
    h.month % q.reviewMonths === 0
      ? r.policy.review === 'raise'
        ? 1
        : r.policy.review === 'cut'
          ? -1
          : 0
      : 0;
  if (
    (prior || first) &&
    r.anniversaries.some(
      (n, i) => !same(n, (prior?.anniversaries[i] ?? 0) * keep + (i === h.month % 12 ? r.activated : 0)),
    )
  )
    return true;
  const { weights } = underwriting(c, r.policy);
  return r.books.some((b, i) => {
    const old = prior?.books[i],
      f = i ? t.businessShare : 1 - t.businessShare;
    return (
      b.id !== products[i] ||
      b.late > b.balance ||
      !same(b.accounts, h.stock * f) ||
      !same(b.active, r.active * f) ||
      b.limit !== b.tiers.reduce((n, v) => n + v.limit, 0) ||
      b.tiers.some(
        (v, k) =>
          ((old || first) && v.retained !== round((old?.tiers[k]?.limit ?? 0) * keep)) ||
          v.change !== round(v.retained * review * q.step) ||
          v.limit !== v.retained + v.added + v.change ||
          v.initial !== round(Number(q.income[i]) * Number(q.multiples[k]) * r.policy.line * h.prices) ||
          v.added !== round(v.initial * Number(weights[k]) * h.won * f),
      ) ||
      b.qualifying !== b.purchases - b.reversals ||
      b.balance !== b.opening + b.qualifying - b.payments - b.chargedOff ||
      b.utilization !== (b.limit ? b.balance / b.limit : 0) ||
      b.available !== (h.authority ? Math.max(0, b.limit - b.balance) : 0) ||
      ((old || first) &&
        (b.opening !== (old?.balance ?? 0) ||
          b.allowance !== (old?.allowance ?? 0) + b.provision + b.recovered - b.chargedOff))
    );
  });
}

export function invalidStatements(c: Catalog, s: GameState) {
  const loans = s.bank.loans,
    g = loans.grid,
    records = g.issuing;
  const r = s.entityBooks?.services?.desks.find((d) => d.issuing)?.history.at(-1)?.issuing;
  if (!r) return records !== undefined || s.bank.rewardPayable !== undefined;
  if (!records || Object.keys(records).length !== 2 || r.payable !== s.bank.rewardPayable) return true;
  const width = g.tiers * g.buckets;
  return r.books.some((b) => {
    const p = c.loans.findIndex((l) => l.id === b.id),
      v = records[p];
    if (
      !v ||
      v.payment !== c.config.issuing.payment ||
      v.interest !== b.accrued ||
      v.unused !== b.available ||
      b.allowance !== loans.allowance[p] ||
      loans.unfunded[p] ||
      !g.late ||
      [v.d120, v.d150, v.grace].some(
        (a) => !Array.isArray(a) || a.length !== width || a.some((n) => !Number.isSafeInteger(n) || n < 0),
      )
    )
      return true;
    let held = 0,
      late = 0;
    for (let j = 0; j < width; j++) {
      const cell = p * width + j,
        owed = Number(g.balance[cell]),
        behind = lateIn(g.late, cell);
      if (
        Number(v.d120[j]) + Number(v.d150[j]) > Number(g.late[cell * LATE_SLOTS + LATE.days90]) ||
        Number(v.grace[j]) > owed - behind
      )
        return true;
      held += owed;
      late += behind;
    }
    return held !== b.balance || late !== b.late;
  });
}
