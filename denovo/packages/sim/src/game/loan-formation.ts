/** Phase 5, stochastic play only. Work on the tentative month's material
 * book, against the immutable opening industry and the same lock used by
 * secondary orders. No delivery is final until the joint 11a settlement. */
import type { Catalog } from '../bank/catalog';
import type { Closings } from '../bank/loan-book';
import type { FormationFunding, LeadDesk } from '../bank/material';
import type { Plan } from '../businesses/syndications';
import { log } from '../core/dmath';
import { cents } from '../core/money';
import type { BookConditions } from '../credit/conditions';
import { exposureAt, exposureMultiple, monthlyHazard } from '../credit/losses';
import { lossGivenCover, probabilityAt } from '../credit/model';
import { subscribeLoan, type SubscriptionRequest } from '../industry/loan-subscriptions';
import type { IndustryModel } from '../industry/model';
import type { IndustryRuns } from '../industry/runs';
import type { IndustryState } from '../industry/state';

type Funded = Extract<ReturnType<typeof subscribeLoan>, { funded: true }>;
export interface FormationLock extends Pick<SubscriptionRequest, 'mode' | 'month' | 'book' | 'rates' | 'market' | 'failed'> {
  /** C6 remaining AFTER signed trades and paid looks, BEFORE these closings.
   * Include the player's monthly lending and cash limits and one opening
   * balance per borrower and holder, including existing material loans. */
  readonly room: SubscriptionRequest['room'] & Required<Pick<SubscriptionRequest['room'], 'exposure'>>;
  readonly conditions: BookConditions;
  /** The independent monthly pipeline (including available waterfall
   * sources). Never increases room.player for a new subscription. */
  readonly capacity?: number;
  readonly approve?: (product: number, tier: number, lent: number) => boolean;
  /** The cleared plan, with effective policy and limits from leadingDesk.
   * Only led may change, on the tentative book, as in ordinary formLoans. */
  readonly desk?: {
    id: number;
    plan: Pick<Plan, 'month' | 'policy' | 'expires' | 'reason' | 'room' | 'slots' | 'legal' | 'house' | 'led'>;
  };
}

// credit/losses at issue. Bucket zero, full original principal, collateral
// at original value. Only the file grade reflects the individual draw.
// The price uses cohort risk, never the private health or a later shock.
function atIssue(c: Catalog, closing: Closings, conditions: BookConditions, p: number, tier: number) {
  const m = c.credit, row = p * c.tiers + tier, k = p * m.buckets;
  const cycle = Number(m.scale[p]) * Number(conditions.amplify[p]) * Number(conditions.cycle[p]);
  let short = 0, lost = Number(m.lgd[p]);
  if (Number(m.collateral[p]) >= 0) {
    lost = lossGivenCover(Number(m.recovery[p]), Number(m.elasticity[p]), Number(m.floor[p]), 1);
    const limit = m.config.shortfallLimit;
    if (Number(m.shortfall[p]) > 0)
      short = Number(m.shortfall[p]) * Math.max(-limit, Math.min(limit, log(Number(m.ordinaryCover[k]))));
  }
  const level = Number(m.intercept[row]) + Number(closing.risk[row]) + short;
  const hazard = monthlyHazard(probabilityAt(level + cycle + Number(m.seasoning[k])));
  const use = Number(m.useAtClosing[p]);
  const multiple = Number(m.use[p]) > 0 && use > 0 ? exposureAt(m, p, conditions.stress, use) : exposureMultiple(m, p, conditions.stress);
  const severity = Math.min(1, lost * Number(closing.severity[row]));
  return { coupon: Number(closing.coupon[row]), remaining: Number(closing.amort[row]),
    monthlyLoss: hazard * Math.min(1, severity * multiple) };
}

/** Construct once per attempt, before formLoans rewrites closing.volume.
 * Pass lead and funding as its last two arguments. On a repeat use the
 * original lock with cumulative failures and reconciled completed looks. */
export function loanFormation(c: Catalog, model: IndustryModel, opening: IndustryState, runs: IndustryRuns,
  lock: FormationLock, closing: Closings) {
  const { month, conditions, book, rates, market } = lock;
  if (lock.mode !== 'game') throw new RangeError('Formation requires stochastic play');
  const funded: Funded[] = [];
  // Approved advances, before formLoans can return small files to their
  // cohorts. A subscription already accounts for its retained principal.
  const ordinary: { principal: number; borrower?: string }[] = [];
  const refusals: { product: number; asked: number; reason: string }[] = [];
  const d = lock.desk, plan = d?.plan, q = c.config.syndications;
  if (plan && ((plan.policy.mode === 'policy' && plan.policy.hold < q.hold.least) ||
    (plan.policy.mode === 'delegated' && plan.policy.hold !== q.hold.standard)))
    throw new RangeError('Expected the policy in force');
  const reason = !plan ? 'No desk' : plan.reason || (!plan.policy.lead ? 'Paused' :
    plan.month !== month || month >= plan.expires ? 'Expired' : '');
  const lead: LeadDesk | undefined = d && plan && !reason ? {
    desk: d.id, products: new Set(q.products.map(id => c.loans.findIndex(p => p.id === id))),
    hold: plan.policy.hold, skin: q.skin, room: plan.room, slots: plan.slots, led: plan.led,
  } : undefined;

  // Non-material closings are already final. Protect later products until
  // their turn. A current product can spend its own budget plus spare.
  let later = 0, other = 0;
  for (const [row, n] of closing.volume.entries()) {
    const p = Math.floor(row / c.tiers);
    if (n < 0) throw new RangeError('Negative closing');
    if (c.materialSizes[p] && !c.loans[p]?.id.startsWith('credit_card_')) later += cents(n);
    else other += cents(n);
  }
  const player = lock.room.player;
  if (!player || cents(player.perBorrower) < 0 || Math.min(cents(player.cash), cents(player.principal)) < 0)
    throw new RangeError('Invalid formation room');
  let capacity: number = cents(lock.capacity ?? Math.min(player.cash, player.principal));
  if (other > capacity)
    throw new RangeError('Unfunded prior closings');
  const initial = capacity;
  let required = 0;
  capacity -= other;
  if (other) ordinary.push({ principal: other });
  const seen = new Set<string>();
  for (const { buyer, borrower, principal } of lock.room.exposure) {
    const key = buyer + ':' + borrower;
    if (seen.has(key) || !borrower || cents(principal) < 0) throw new RangeError('Invalid opening loan exposure');
    seen.add(key);
  }
  let remaining: SubscriptionRequest['room'] = other ? { ...lock.room,
    player: { ...player, cash: Math.max(0, player.cash - other), principal: Math.max(0, player.principal - other) } } : lock.room;
  const funding: FormationFunding = {
    beginProduct(closed) {
      later -= closed;
      if (later < 0) throw new RangeError('Unreserved closing');
    },
    refused(product, asked, reason) {
      refusals.push({ product, asked, reason });
    },
    reserve({ file, product, asked, lent, house, legal }) {
      const funds = remaining.player;
      const reject = (reason: string) => {
        refusals.push({ product, asked, reason });
        return false;
      };
      if (!funds || lent > capacity - later)
        return reject('Retention');
      if (file?.agent !== undefined) {
        if (lock.failed?.has('player') || lent > Math.min(funds.cash, funds.principal) - later ||
          (lock.approve && !lock.approve(product, file.tier, lent))) return reject('Retention');
        if (!plan || !lead || file.agent !== lead.desk || plan.legal !== legal || plan.house !== house)
          return reject('Desk');
        const result = subscribeLoan(c, model, opening, runs, {
          mode: 'game', month, rates, market, book, room: remaining, fee: plan.policy.fee, ...(lock.failed && { failed: lock.failed }),
          desk: { id: lead.desk, month: plan.month, expires: plan.expires, reason, legal, house,
            hold: lead.hold, slots: lead.slots, room: lead.room },
          loan: { ...file, asked, ...atIssue(c, closing, conditions, product, file.tier) },
        });
        if (!result.funded) return reject(result.reason);
        if (result.retained !== lent || result.placed !== file.participated ||
          result.desk.room !== lead.room - result.placed || result.desk.slots !== lead.slots - 1)
          throw new RangeError('Subscription differs from cleared desk');
        // Highest commitment at a subscription. Protect what is still
        // due to later products without counting the current row twice.
        required = Math.max(required, initial - capacity + lent + later);
        capacity -= lent;
        funded.push(result);
        remaining = result.remaining;
        return true;
      }

      // Independently eligible ordinary lending spends the same cash and
      // principal. Keep named exposures visible to every later subscription.
      if (lent > Math.min(legal, house, funds.perBorrower)) return reject('Lending limit');
      let exposure = remaining.exposure ?? [];
      if (file) {
        const i = exposure.findIndex(x => x.buyer === 'player' && x.borrower === file.borrower);
        const principal = (exposure[i]?.principal ?? 0) + lent;
        if (principal > Math.min(legal, house, funds.perBorrower)) return reject('Lending limit');
        const next = exposure.slice();
        next[i < 0 ? next.length : i] = { buyer: 'player', borrower: file.borrower, principal };
        exposure = next;
      }
      capacity -= lent;
      ordinary.push({ principal: lent, ...(file && { borrower: file.borrower }) });
      remaining = { ...remaining, player: { ...funds, cash: Math.max(0, funds.cash - lent), principal: Math.max(0, funds.principal - lent) }, exposure };
      return true;
    },
  };
  return { lead, funding, funded, ordinary, refusals, reason, get required() { return required; }, get remaining() { return remaining; } };
}
