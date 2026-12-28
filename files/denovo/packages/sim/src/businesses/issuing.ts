import { issuingDesk } from './card-desks';
import { MARKETING_CHANNELS, MARKETING_TARGETS, type IssuePolicy, type Processor } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { Closings } from '../bank/loan-book';
import type { GameState } from '../game/state';
import type { MarketingMonth } from '../game/marketing';
import { lateIn } from '../kernels/loan-grid';
import { roundHalfAway as round } from '../core/money';
import type { ServiceClose } from './service';
import { type newFunnel, target } from './cards';

export const products = ['credit_card_consumer', 'credit_card_business'] as const;
export function privileges(h: Pick<ServiceClose, 'authority' | 'operational'>, disrupted: boolean) {
  return h.authority && h.operational && !disrupted;
}
export function cardSpread(c: Catalog, policy: IssuePolicy, product: string) {
  const contract = c.loans.find((l) => l.id === product)?.rate;
  const retail = c.loans.find((l) => l.id === products[0])?.rate;
  if (contract?.type !== 'floating' || retail?.type !== 'floating')
    throw Error('Expected prime card contracts');
  return policy.spread + (contract.spread - retail.spread);
}
export function underwriting(c: Catalog, p: IssuePolicy) {
  const q = c.config.issuing;
  const accepted = q.mix.map((v, t) => (t < p.tier ? v * Number(q.approve[t]) : 0));
  const approval = accepted.reduce((a, b) => a + b, 0);
  return { approval, weights: accepted.map((v) => v / approval) };
}
export function rewardRate(c: Catalog, p: IssuePolicy) {
  return p.reward.kind === 'cash'
    ? p.reward.rate
    : p.reward.kind === 'premium'
      ? c.config.issuing.premium
      : 0;
}
export function economics(c: Catalog, t: Processor, p: IssuePolicy, net: number, share: number) {
  const q = c.config.issuing;
  const interchange = round(net * t.interchange);
  return {
    interchange,
    partner: round(interchange * (1 - share)),
    network: round(net * q.network),
    processing: round(net * t.processing),
    fraud: round(net * q.fraud),
    rewards: round(net * rewardRate(c, p)),
    brand: t.coBrand ? round(net * q.coBrand) : 0,
  };
}
/** Its terms in a line of the change list. */
export const issueSays = (p: IssuePolicy) => 'Issue up to tier ' + p.tier + ', prime + ' + (100 * p.spread).toFixed(2) + '%, ' + p.review + ' lines, ' + p.reward.kind + ' rewards';
export function lockIssue(c: Catalog, p: IssuePolicy, mode: string, pricing: string, last?: ServiceClose) {
  const q = c.config.issuing;
  const defensive = !!last?.queue || !!last?.issuing?.books.some((b) => b.chargedOff > b.balance * q.step);
  const adjust = pricing === 'discount' ? -1 : pricing === 'premium' ? 1 : 0;
  return mode === 'manual'
    ? p
    : {
        ...p,
        spread: Math.max(0.02, Math.min(0.3, p.spread + adjust * q.premiumPrice)),
        tier: mode === 'delegated' && defensive ? Math.max(1, p.tier - 1) : p.tier,
        review: defensive ? ('cut' as const) : p.review,
      };
}
export function openIssue(
  c: Catalog,
  h: ServiceClose,
  prior:
    | {
        issuing?: {
          invited: boolean;
          active: number;
          anniversaries: number[];
          payable: number;
          books: { balance: number; tiers: { limit: number }[] }[];
        };
      }
    | undefined,
  t: Processor,
  policy: IssuePolicy,
  f: ReturnType<typeof newFunnel>,
  work: MarketingMonth,
  converted: number,
  disrupted: boolean,
  share: number,
  invite: boolean,
) {
  const q = c.config.issuing,
    a = c.config.cards,
    prev = prior?.issuing;
  const keep = h.opening ? Math.max(0, 1 - h.lost / h.opening) : 0;
  const activated = h.won * a.activation;
  const active = Math.min(h.stock, (prev?.active ?? 0) * keep + activated);
  const anniversaries = Array.from({ length: 12 }, (_, i) => (prev?.anniversaries[i] ?? 0) * keep);
  const slot = h.month % 12;
  anniversaries[slot] = Number(anniversaries[slot]) + activated;
  // A surviving statement is not a renewal. Never back-bill a missed anniversary.
  const annual = privileges(h, disrupted) ? round(Number(anniversaries[slot]) * policy.annual) : 0;
  const attributed = f.channels.reduce((a, b) => a + b, 0);
  const incremental = Math.max(0, h.won - converted - f.baseline);
  let distribution = 0;
  MARKETING_CHANNELS.forEach((id, i) => {
    const n = Number(f.channels[i]);
    work.won[i * MARKETING_TARGETS.length + target] = attributed ? (incremental * n) / attributed : 0;
    if (id === 'coBrand' || id === 'partnership') distribution += n * q.issue * a[id];
  });
  work.more[target] = f.marginal;
  if (!work.cardCosts) throw Error('Missing issuing campaign');
  const { media, disclosure, level } = work.cardCosts;
  const acquisitionPay = round((h.payroll * h.asked) / Math.max(1, h.done + h.asked));
  const direct = round(
    (h.asked * a.review + q.issue * h.won + converted * q.conversion + distribution) * h.prices,
  );
  const { weights } = underwriting(c, policy);
  const books = products.map((id, i) => {
    const before = prev?.books[i],
      fraction = i ? t.businessShare : 1 - t.businessShare;
    const accounts = h.stock * fraction;
    const review =
      h.month % q.reviewMonths === 0 ? (policy.review === 'raise' ? 1 : policy.review === 'cut' ? -1 : 0) : 0;
    const tiers = weights.map((w, k) => {
      const initial = round(Number(q.income[i]) * Number(q.multiples[k]) * policy.line * h.prices);
      const added = round(initial * w * h.won * fraction);
      const retained = round((before?.tiers[k]?.limit ?? 0) * keep);
      const change = round(retained * review * q.step);
      return { initial, added, retained, change, limit: retained + change + added };
    });
    const limit = tiers.reduce((v, r) => v + r.limit, 0);
    const opening = before?.balance ?? 0;
    return {
      id,
      accounts,
      active: active * fraction,
      opening,
      limit,
      tiers,
      apr: 0,
      requested: 0,
      purchases: 0,
      reversals: 0,
      qualifying: 0,
      payments: 0,
      balance: 0, ...({} as {assigned?:number;pooled?:number}),
      available: 0,
      utilization: 0,
      late: 0,
      chargedOff: 0,
      recovered: 0,
      recoverable: 0,
      accrued: 0,
      interest: 0,
      provision: 0,
      allowance: 0,
    };
  });
  return {
    ...f,
    paidApplications: f.paidApplications ?? MARKETING_CHANNELS.map(() => 0),
    prime: 0,
    stress: 0,
    policy,
    converted,
    invited: invite || !!prev?.invited,
    disrupted,
    share,
    active,
    activated,
    inactive: h.stock - active,
    anniversaries,
    annual,
    transactors: active * (1 - q.revolve),
    revolvers: active * q.revolve,
    attributed,
    incremental,
    organic: h.won - converted - incremental,
    direct,
    acquisitionPay,
    media,
    disclosure,
    level,
    acquisition: media + disclosure + direct + acquisitionPay,
    books,
    ...economics(c, t, policy, 0, share),
    settled: disrupted ? 0 : (prev?.payable ?? 0),
    payable: disrupted ? (prev?.payable ?? 0) : 0,
    outstanding: 0,
    cost: 0,
    collection: 0,
  };
}
export type IssuingClose = ReturnType<typeof openIssue>;

export function requestedSpend(
  c: Catalog,
  h: ServiceClose,
  r: IssuingClose,
  t: Processor,
  i: number,
  calendarMonth: number,
) {
  if (!privileges(h, r.disrupted) || !h.stock) return 0;
  const q = c.config.issuing,
    a = c.config.cards;
  const lift = 1 + q.lift * (Number(!!t.coBrand) + Number(r.policy.reward.kind !== 'none'));
  return round(
    Number(r.books[i]?.active) *
      a.opportunity *
      a.utilization *
      h.prices *
      Number(q.season[calendarMonth - 1]) *
      (h.served / h.stock) *
      lift *
      (i ? q.businessSpend : 1) *
      (1 + r.stress * q.stressDraw),
  );
}

function current(s: GameState) {
  const desk = issuingDesk(s.entityBooks?.services?.desks);
  const h = desk?.history.at(-1);
  const t = desk && s.businesses.cases.find((b) => b.id === desk.id)?.terms.issuing;
  return h?.issuing && t ? { desk, h, r: h.issuing, t } : null;
}
/** The statement of cards of the bank's own that are over, and have others after them. */
function idle(c: Catalog, s: GameState, r: IssuingClose | undefined, stress: number) {
  if (!r) return;
  r.prime = s.rates.prime;
  r.stress = stress;
  for (const b of r.books) b.apr = Math.max(0, r.prime + cardSpread(c, r.policy, b.id));
}
// Submit purchases before the shared growth and cash constraints. No
// ordinary loan pipeline, material file or loan officer commission.
export function authorize(c: Catalog, s: GameState, x: Closings, calendarMonth: number, stress: number) {
  const live = current(s);
  if (!live) return;
  const { h, r, t } = live,
    q = c.config.issuing,
    a = c.config.cards;
  // Of cards that are over nothing is drawn: their month's statement has the rates and no more.
  for (const old of s.entityBooks?.services?.desks ?? [])
    if (old.issuing && old !== live.desk) idle(c, s, old.history.at(-1)?.issuing, stress);
  const { weights } = underwriting(c, r.policy);
  const g = s.bank.loans.grid;
  const width = g.tiers * g.buckets;
  const ledger = (g.issuing ??= {});
  r.prime = s.rates.prime;
  r.stress = stress;
  for (const [i, b] of r.books.entries()) {
    const p = c.loans.findIndex((l) => l.id === b.id);
    const empty = () => Array<number>(width).fill(0);
    const statement = (ledger[p] ??= {
      unused: 0,
      interest: 0,
      payment: q.payment,
      grace: empty(),
      d120: empty(),
      d150: empty(),
    });
    statement.interest = 0;
    const spread = cardSpread(c, r.policy, b.id);
    b.apr = Math.max(0, r.prime + spread);
    b.requested = requestedSpend(c, h, r, t, i, calendarMonth);
    for (const [k, v] of b.tiers.entries()) {
      const row = p * g.tiers + k;
      // The funnel is in line dollars, funding is net purchases only.
      const f = i ? t.businessShare : 1 - t.businessShare;
      s.bank.loans.applied[row] = round(
        v.initial * f * (r.applications * Number(q.mix[k]) + r.converted * Number(weights[k])),
      );
      s.bank.loans.approved[row] = round(v.initial * f * (r.approvals + r.converted) * Number(weights[k]));
      s.bank.loans.booked[row] = v.added;
      let held = (s.bank.trustPositions??[]).filter(x=>x.product===b.id).reduce((n,x)=>n+(x.tiers.reduce((v,t)=>v+(t.tier===k?t.amount:0),0)),0);
      for (let j = row * g.buckets; j < (row + 1) * g.buckets; j++) {
        held += Number(g.balance[j]);
        if (g.balance[j]) {
          g.coupon[j] = b.apr;
          g.spread[j] = spread;
        }
      }
      const purchase = Math.min(
        Math.max(0, v.limit - held),
        b.limit ? Math.floor((b.requested * v.limit) / b.limit) : 0,
      );
      const net = purchase - round(purchase * a.returns);
      if (x.volume[row]) throw Error('Duplicated card credit');
      x.volume[row] = net;
      x.coupon[row] = b.apr;
      x.spread[row] = spread;
      x.floating[row] = 1;
      x.severity[row] = 1;
    }
  }
}
// Only booked purchases earn interchange. Refunds reverse all purchase
// economics in the same statement before any reward becomes payable.
export function completeIssue(c: Catalog, s: GameState) {
  const live = current(s);
  if (!live) return;
  const { h, r, t } = live,
    q = c.config.issuing,
    book = s.bank.loans,
    g = book.grid;
  const width = g.tiers * g.buckets;
  for (const b of r.books) {
    const p = c.loans.findIndex((l) => l.id === b.id);
    const statement = g.issuing?.[p];
    if (!statement || !g.late) throw Error('Missing open-end statement');
    b.qualifying = Number(book.flows.originated[p]);
    b.purchases = round(b.qualifying / (1 - c.config.cards.returns));
    b.reversals = b.purchases - b.qualifying;
    b.payments = Number(book.flows.scheduled[p]);
    b.chargedOff = Number(book.chargedOff[p]);
    b.recovered = Number(book.recovered[p]);
    const span = c.credit.config.recoveries.toMonth;
    b.recoverable = book.recoveries.subarray(p * span, (p + 1) * span).reduce((a, b) => a + b, 0);
    b.accrued = statement.interest;
    b.interest = statement.interest + Number(book.curedInterest[p]);
    b.allowance = Number(book.allowance[p]);
    b.provision = Number(book.provision[p]);
    for (let j = 0; j < width; j++) {
      const cell = p * width + j;
      b.balance += Number(g.balance[cell]);
      b.late += lateIn(g.late, cell);
      if (j % g.buckets === 0)
        statement.grace[j] = round(Number(g.fresh[cell / g.buckets]) * (1 - q.revolve));
      if (g.used) g.used[cell] = 0;
    }
    b.available = statement.unused = h.authority ? Math.max(0, b.limit - b.balance) : 0;
    b.utilization = b.limit ? b.balance / b.limit : 0;
    r.outstanding += b.balance + b.recoverable + statement.interest;
  }
  const net = r.books.reduce((v, b) => v + b.qualifying, 0);
  Object.assign(r, economics(c, t, r.policy, net, r.share));
  r.collection = round(r.books.reduce((v, b) => v + b.late, 0) * q.collection);
  r.cost = r.direct + r.collection + r.partner + r.network + r.processing + r.fraud + r.brand;
  r.payable += r.rewards;
  s.bank.rewardPayable = r.payable;
  r.outstanding += r.payable;
  h.payout = 0;
  h.revenue = h.gross = r.interchange + r.annual;
}
