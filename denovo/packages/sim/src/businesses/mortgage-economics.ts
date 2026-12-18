import type { BankConfig, BusinessCase, DeskPolicy, MortgageDesk } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import type { GameState } from '../game/state';
import type { Catalog } from '../bank/catalog';
import { deskExpense, executionPrice } from './mortgage';
import { indication } from './economics';
import { allocate, unpack } from './profit';
import { exposure } from './powers';

interface Quote {
  policy: DeskPolicy;
  product: string;
  share: number;
  forward: number;
  ramp: number;
  upfront: number;
  current: number;
  overhead: number | null;
}
// Constant rates, no marks. Carry at matched interest. Stress cuts
// attainable demand and increases fulfillment cost, never the sale price.
export function mortgageCurves(c: BankConfig, x: Quote) {
  const q = c.mortgage,
    pol = x.policy;
  const loan = c.loanProducts.find((p) => p.id === x.product);
  if (!loan) throw Error('Unknown product');
  const bought = pol.channel === 'correspondent';
  const partner = x.share < 1;
  const fee = bought ? -q.purchasePremium : loan.fees.upfront;
  const commission = bought ? 0 : c.staffing.commission.rate;
  const capacity = Math.min(pol.processors * q.files, Math.floor(pol.limit / q.ticket));
  const execution = executionPrice(q, pol.execution);
  return q.prices.flatMap((margin) =>
    [false, true].map((stress) => {
      const limit = stress ? Math.floor(capacity * c.profit.stressVolume) : capacity;
      const unit = round(
        q.ticket *
          (margin * Number(c.sales.mortgage.products[x.product]?.margin) +
            execution.adjustment +
            fee -
            c.hedges.forwardSales.cost * x.forward),
      );
      const payout = round(Math.max(0, unit) * (1 - x.share));
      const hedge = bought ? 0 : round(q.ticket * pol.hedge * q.tbaCost);
      function result(n: number) {
        const cost = deskExpense(q, pol.processors, pol.channel, n * q.ticket, partner);
        const allIn =
          round((cost.total + (x.overhead ?? q.shared * n)) * (stress ? q.adverse : 1)) +
          round(q.ticket * commission * n);
        return { files: n, allIn, contribution: (unit - payout - hedge) * n - allIn };
      }
      let last = result(0).contribution;
      const crossings = [];
      for (let n = 1; n <= limit; n++) {
        const after = result(n).contribution;
        if (last < 0 !== after < 0) crossings.push({ n, before: last, after });
        last = after;
      }
      const at = Math.min(limit, Math.floor(x.current / q.ticket));
      const cases = [0.5, 0.75, 1].map((u) => {
        const volume = Math.floor(limit * u);
        let cash = -x.upfront,
          payback: number | null = null;
        for (let m = 1; m <= q.horizon; m++) {
          cash += result(Math.floor(volume * Math.min(1, m / x.ramp))).contribution;
          if (cash < 0) payback = null;
          else payback ??= m;
        }
        return { ...result(volume), payback };
      });
      const next = crossings.find((x) => x.after >= 0 && x.n > at);
      return {
        margin,
        stress,
        capacity,
        limit,
        unit,
        payout,
        hedge,
        crossings,
        cases,
        current: result(at),
        distance: result(at).contribution >= 0 ? 0 : next ? next.n - at : null,
      };
    }),
  );
}
export function mortgageQuote(c: Catalog, s: GameState, b: BusinessCase, d?: MortgageDesk) {
  const m = b.terms.mortgage,
    r = b.terms.route;
  if (!m || r.mode === 'buy') return null;
  const q = c.config.mortgage,
    processors = 'producers' in r ? r.producers : 1;
  const history = d?.history.slice(-12) ?? [],
    h = history.at(-1);
  const closes = history.map((x) => {
    const record = s.management.history[x.month];
    if (!record) return { revenue: 0, pretax: 0, overhead: 0 };
    const rows = allocate(unpack(c, record), record.method).filter(
      (f) => f.line === 'mortgage' && (f.product === m.product || f.product === 'business.' + b.id),
    );
    return rows.reduce(
      (a, f) => ({
        revenue: a.revenue + f.noninterestIncome,
        pretax: a.pretax + f.pretax,
        overhead: a.overhead + f.allocated + f.overhead,
      }),
      { revenue: 0, pretax: 0, overhead: 0 },
    );
  });
  const annual = 12 / Math.max(1, closes.length);
  const revenue = round(annual * closes.reduce((n, a) => n + a.revenue, 0));
  const pretax = round(annual * closes.reduce((n, a) => n + a.pretax, 0));
  const quality = h?.due ? 1 - h.fallout / h.due : 1,
    first = history[0]?.stock;
  const quote = (stress: boolean) =>
    indication(c.config.profit, revenue, pretax, quality, h && first ? h.stock / first - 1 : 0, stress);
  return {
    basis:
      'Monthly files at par coupon. Matched carry. Latest allocated overhead when available. Sale requires a buyer.',
    indication: quote(false),
    adverse: quote(true),
    offer: b.offer ?? null,
    proceeds: 0,
    curves: mortgageCurves(c.config, {
      policy: d?.policy ?? {
        channel: 'retail',
        execution: 'aggregator',
        processors,
        limit: q.ticket * q.files * processors,
        hedge: 1,
      },
      product: m.product,
      share: r.mode === 'partner' ? r.bankShare : 1,
      ramp: 'rampMonths' in r ? r.rampMonths : 1,
      upfront: exposure(r),
      forward: h?.forwardShare ?? 1,
      current: h?.hfs ?? 0,
      overhead: closes.at(-1)?.overhead ?? null,
    }),
  };
}
