import { MARKETING_CHANNELS, MARKETING_TARGETS, type CardConfig, type CardContract } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import type { MarketingMonth } from '../game/marketing';
import type { ServiceClose, Services } from './service';
import { clearPool, type Bid, type Contest } from './demand';

export const target = MARKETING_TARGETS.indexOf('cards');
const T = MARKETING_TARGETS.length;
export function newFunnel(issuing = false) {
  return {
    ...(issuing ? { paidApplications: MARKETING_CHANNELS.map(() => 0) } : {}),
    applications: 0,
    approvals: 0,
    baseline: 0,
    marginal: 0,
    channels: MARKETING_CHANNELS.map(() => 0),
  };
}
type Funnel = ReturnType<typeof newFunnel>;

// Clear the same county, switches, capacity and organic bids three times.
// Only the middle contest changes any stock. Admissions that the issuer
// declines remain unserved. A paid introduction can displace an organic win.
export function cardContest(
  c: Catalog,
  market: Contest,
  bids: Bid[],
  growth: number,
  leads: { channel: number; applications: number; more: number }[],
  funnel: Funnel,
  approval = c.config.cards.approval,
) {
  const q = c.config.cards;
  const bid = bids.at(-1);
  if (!bid) throw Error('Expected one card mandate');
  const clear = (scale: number) => {
    const paid = leads.map((x) =>
      bid.room ? (scale === 0 ? 0 : x.applications + (scale === 1 ? 0 : x.more)) : 0,
    );
    const volume = paid.reduce((a, b) => a + b, 0);
    const result = clearPool(
      market,
      [...bids.slice(0,-1),{ ...bid, room: Number.MAX_SAFE_INTEGER, referrals: bid.referrals + volume }],
      growth,
    );
    const a = result.awards.at(-1);
    if (!a) throw Error('Missing issuer award');
    const paidApplications = volume ? (a.referrals * volume) / (bid.referrals + volume) : 0;
    const organic = Math.max(0, a.asked - paidApplications);
    const accepted = leads.map(({ channel }, i) => {
      const v = Number(paid[i]);
      const id = MARKETING_CHANNELS[channel];
      if (!id) throw Error('Unknown introduction channel');
      const quality = c.config.marketing.channels[id].leadQuality;
      return volume
        ? ((paidApplications * v) / volume) * Math.min(1, approval * (1 - q.quality * quality))
        : 0;
    });
    const approvals = organic * approval + accepted.reduce((n, x) => n + x, 0);
    const won = Math.min(bid.room, approvals * q.completion);
    const take = approvals ? won / approvals : 0;
    if (scale === 1) {
      funnel.applications += a.asked;
      funnel.approvals += approvals;
      leads.forEach(({ channel: k }, i) => {
        const v = Number(accepted[i]);
        if (funnel.paidApplications && volume)
          funnel.paidApplications[k] = Number(funnel.paidApplications[k]) + paidApplications * Number(paid[i]) / volume;
        funnel.channels[k] = Number(funnel.channels[k]) + v * take;
      });
    }
    // Restore origin proportions before the room cap, then apply issuer decisions.
    const ratio = approval * take;
    a.cross *= ratio;
    a.portable *= ratio;
    a.referrals = Math.max(0, a.referrals - paidApplications) * ratio;
    a.competitive = Math.max(0, won - a.cross - a.referrals - a.portable);
    result.unserved += a.won - won;
    a.stock = bid.stock - a.lost + won;
    a.won = won;
    a.refused = a.asked - won;
    return { result, won };
  };
  const baseline = clear(0).won;
  const result = clear(1);
  funnel.baseline += baseline;
  funnel.marginal += Math.max(0, clear(2).won - result.won);
  return result.result;
}

export function residual(spend: number, bps: number) {
  return round((spend * bps) / 10000);
}
export function invoice(
  q: CardConfig,
  terms: CardContract,
  active: number,
  activated: number,
  prices: number,
  utilization: number,
) {
  const purchases = round(active * q.opportunity * prices * utilization);
  const reversals = round(purchases * q.returns);
  const qualifying = purchases - reversals;
  const share = residual(qualifying, terms.bps);
  const bounty = round(activated * terms.bounty);
  return { purchases, reversals, qualifying, share, bounty, earned: share + bounty };
}

export function closeCards(
  c: Catalog,
  h: ServiceClose,
  prior: ServiceClose | undefined,
  terms: CardContract,
  f: Funnel,
  work: MarketingMonth,
  disrupted: boolean,
) {
  const q = c.config.cards;
  const activation = q.activation;
  const activated = h.won * activation;
  const active: number = Math.min(
    h.stock,
    (prior?.cards?.active ?? 0) * (h.opening ? 1 - h.lost / h.opening : 0) + activated,
  );
  const utilization = q.utilization * (h.stock ? h.served / h.stock : 0);
  const flow = invoice(q, terms, active, activated, h.prices, utilization);
  const due: number = prior?.cards?.receivable ?? 0;
  const settled = disrupted ? 0 : due;
  const attributed = f.channels.reduce((a, b) => a + b, 0);
  const incremental = Math.max(0, h.won - f.baseline);
  let distribution = 0;
  MARKETING_CHANNELS.forEach((id, i) => {
    const wins = Number(f.channels[i]);
    work.won[i * T + target] = attributed ? (wins * incremental) / attributed : 0;
    if (id === 'partnership' || id === 'coBrand') distribution += wins * activation * terms.bounty * q[id];
  });
  work.more[target] = f.marginal;
  // Discount positioning buys more application assistance. Neither the
  // issuer's APR nor the signed bounty is a recurring pricing control.
  const review = round((f.applications * q.review * h.prices) / c.config.service.pricing[h.price]);
  const payout = round(flow.earned * c.config.service.pools.cards.payout);
  h.payout = payout;
  h.gross = h.revenue = flow.earned;
  if (!work.cardCosts) throw Error('Missing card campaign ledger');
  const { media, disclosure, level } = work.cardCosts;
  const commission = round(distribution);
  const acquisitionPay = round((h.payroll * f.applications) / Math.max(1, h.done + f.applications));
  const acquisition =
    acquisitionPay +
    media +
    disclosure +
    review +
    commission +
    round(flow.bounty * c.config.service.pools.cards.payout);
  return {
    ...f,
    ...flow,
    attributed,
    incremental,
    organic: h.won - incremental,
    activated,
    active,
    inactive: h.stock - active,
    utilization,
    disrupted,
    due,
    settled,
    receivable: due - settled + flow.earned,
    media,
    disclosure,
    review,
    commission,
    acquisitionPay,
    acquisition,
    level,
  };
}
export type CardClose = ReturnType<typeof closeCards>;
export function cardReceivable(book: Services | undefined, month: number) {
  return (
    book?.desks.find((d) => d.pool === 'cards')?.history.findLast((h) => h.month === month)?.cards
      ?.receivable ?? 0
  );
}
export function cardCAC(c: CardConfig, spend: number, wins: number) {
  const cac = wins > 0 ? spend / 100 / wins : null;
  return {
    cac,
    comparison: cac === null ? 'undefined' : cac < c.cac[0] ? 'below' : cac > c.cac[1] ? 'above' : 'within',
  };
}
export function cardYears(c: CardConfig, history: ServiceClose[]) {
  const years = new Map<number, { spend: number; wins: number; organic: number; attributed: number }>();
  for (const h of history) {
    const card=h.cards??h.issuing;
    if (!card) continue;
    const year = Math.floor(h.month / 12) + 1;
    const row = years.get(year) ?? { spend: 0, wins: 0, organic: 0, attributed: 0 };
    row.spend += card.acquisition / card.level;
    row.wins += card.incremental;
    row.organic += card.organic;
    row.attributed += card.attributed;
    years.set(year, row);
  }
  return Array.from(years, ([year, row]) => ({
    year,
    ...row,
    complete: (history.at(-1)?.month ?? 0) >= year * 12 - 1,
    ...(year >= 2 ? cardCAC(c, row.spend, row.wins) : { cac: null, comparison: 'opening' }),
  }));
}
