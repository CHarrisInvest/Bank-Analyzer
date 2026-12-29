import { stopReason } from '../shocks/interrupted';
import {
  mortgageBook,
  mortgageOrder,
  mortgageRow,
  type MortgageDesk,
  type MortgageMonth,
  type MortgageOrder,
  type DeskPolicy,
  type BusinessCase,
} from '@denovo/config';
import { credit, debit, post, openPeriod } from '../accounting/ledger';
import { classTotal } from '../bank/measures';
import { cashBalance } from '../bank/bank';
import { hedgingOpen } from '../bank/hedges';
import { intoPipeline, type Closings } from '../bank/loan-book';
import type { LoanPlan } from '../bank/demand';
import type { Catalog } from '../bank/catalog';
import { buySecurities } from '../bank/securities-book';
import { exp } from '../core/dmath';
import { cents, roundHalfAway as round } from '../core/money';
import type { ValidationResult } from '../game/decisions';
import type { GameState } from '../game/state';
import { loanAddable } from '../game/programs';
import { decisionsOf } from '../game/month/parts';
import { fundingStandingOf, saleMarketOf } from '../game/sales';
import { past } from '../macro/state';
import { atWorkBar, DESK_CLOSING, DESK_SIGNED, NO_DESK } from './desk-bar';
import { ANOTHER_MONTH, firstOf, NOT_FILLED_IN, refused } from './refusals';

type Params = Catalog['config']['mortgage'];
type Route = DeskPolicy['execution'];
type Channel = DeskPolicy['channel'];
const productOf = (c: Catalog, b: BusinessCase) =>
  c.loans.findIndex((p) => p.id === b.terms.mortgage?.product);
function mandate(s: GameState, d: MortgageDesk) {
  const b = s.businesses.cases.find((x) => x.id === d.id);
  if (!b?.terms.mortgage) throw Error('Mortgage office without mandate');
  return b;
}
export function issuerBars(c: Catalog, s: GameState, b: BusinessCase) {
  const m = b.terms.mortgage;
  if (!m) return [];
  const p = productOf(c, b);
  const bars: string[] = [];
  if (!c.loanSale[p] || !loanAddable(c, s.programs.approvals.status, p))
    bars.push('Product approval required');
  if (m.agency === 'ginnie') {
    const cfg = c.config.mortgage;
    const retained=s.entityBooks?.servicing?.reduce((v,d)=>v+d.cohorts.reduce((n,x)=>n+(x.ginnie?x.par:0),0),0)??0;
    const pools = s.mortgages?.reduce((n, d) => n + d.pools.reduce((v, x) => v + x.par, 0), 0) ?? 0;
    if (classTotal(c, s.bank.ledger.balances, 'equity') < cfg.issuerBase + round(cfg.issuerShare * (pools+retained)))
      bars.push('Issuer net worth');
  }
  return bars;
}
export function openMortgage(c: Catalog, b: BusinessCase, paid: number): MortgageDesk {
  const r = b.terms.route;
  const processors = 'producers' in r ? r.producers : 1;
  return {
    id: b.id,
    paid,
    portableUsed: false,
    policy: {
      channel: 'retail',
      execution: 'aggregator',
      limit: c.config.mortgage.ticket * c.config.mortgage.files * processors,
      hedge: 1,
      processors,
    },
    processors: 0,
    pools: [],
    history: [],
  };
}
function allowed(b: BusinessCase, p: DeskPolicy) {
  const a = b.terms.mortgage?.agency;
  return (
    (p.execution === 'aggregator' || (p.execution === 'ginnie' ? a === 'ginnie' : a === 'gse')) &&
    (b.terms.route.mode !== 'partner' || p.channel !== 'correspondent')
  );
}
export function submitMortgage(c: Catalog, s: GameState, input: MortgageOrder): ValidationResult | null {
  const parsed = mortgageOrder.safeParse(input);
  if (!parsed.success) return refused('mortgage', NOT_FILLED_IN);
  const o = parsed.data,
    d = s.mortgages?.find((x) => x.id === o.id);
  const why = o.month !== s.meta.monthIndex ? ANOTHER_MONTH : d ? mortgageBar(c, s, d, o) : NO_DESK;
  if (why !== null || !d || !s.mortgages) return refused('mortgage', why ?? NO_DESK);
  s.mortgages = s.mortgages.map((x) => (x === d ? { ...d, pending: o } : x));
  return null;
}
/** Why a desk would not take such an order, whatever month it is made out for: the first of its checks that fails. */
export function mortgageBar(c: Catalog, s: GameState, d: MortgageDesk, o: Pick<MortgageOrder, 'policy' | 'purchase'>): string | null {
  const b = mandate(s, d),
    p = o.policy ?? d.policy,
    bars = issuerBars(c, s, b);
  return firstOf([
    [() => d.pending, DESK_SIGNED],
    [() => b.terms.route.mode === 'partner' && p.channel === 'correspondent', PARTNER_BUYS],
    [() => !allowed(b, p), 'Its agreement does not let it sell its loans that way.'],
    [() => b.status !== 'effective', atWorkBar(b) ?? ''],
    [() => b.pending, DESK_CLOSING],
    [() => bars.length, bars[0] ?? ''],
    [() => o.purchase && p.channel !== 'correspondent', 'It buys loans only while its loans come from other lenders. Set that first, or with the order.'],
    [() => o.purchase && o.purchase > p.limit, 'It is more than the most it may take on in a month.'],
    [() => o.purchase && d.history.at(-1)?.locked, d.policy.channel === 'correspondent' ? 'Loans it promised its own borrowers are still to be made. It can buy the month after.' : 'Loans it has promised its own borrowers are still to be made, and while it serves them it promises more each month. Set its loans to come from other lenders first: it can buy the month after.'],
  ]);
}
const PARTNER_BUYS = 'An outside company runs the business. Only a desk of the bank’s own buys loans from other lenders.';

// Pull only from the applications already awarded by the market. The S
// curve changes the mix and acceptance of those leads, never county TAM.
export function response(q: Params, fall: number, channel: Channel) {
  const refi = (q.refi * 2) / (1 + exp(-q.response * fall));
  const purchase = q.purchase * Math.min(1, exp(q.purchaseResponse * fall));
  const reach = channel === 'direct' ? q.directReach : channel === 'broker' ? q.brokerReach : 1;
  return { share: Math.min(1, (refi + purchase) * reach), refi: refi / (refi + purchase || 1) };
}
export function tba(notional: number, years: number, move: number, cost: number) {
  const fee = round(notional * cost);
  return { fee, net: round(notional * years * move) - fee };
}
export function executionPrice(q: Params, route: Route) {
  // The old bid is all-in, including SRP and the aggregator's fee allowance.
  const guarantee = route === 'ginnie' ? q.gnFee : q.gFee;
  const gross =
    q.gFee - q.srp + (route === 'aggregator' ? 0 : route === 'swap' ? 2 * q.delivery : q.delivery);
  return { gross, guarantee, srp: q.srp, adjustment: gross + q.srp - guarantee };
}
export function buyout(q: Params, par: number, stress: number, insured: number) {
  const paid = round(par * Math.min(1, q.delinquency * stress));
  const liquidation = round(paid * q.recovery);
  const insurance = round((paid - liquidation) * insured);
  return { paid, claim: liquidation + insurance, loss: paid - liquidation - insurance };
}
export function deskExpense(
  q: Params,
  processors: number,
  channel: Channel,
  volume: number,
  partner: boolean,
) {
  const files = volume / q.ticket;
  const variable = round(files * q[channel]);
  const fixed = partner ? 0 : q.fixed + processors * q.seat + (files > q.threshold ? q.step : 0);
  return { variable, fixed, total: variable + fixed };
}

export function lockMortgage(c: Catalog, s: GameState) {
  const chosen = decisionsOf(s),
    month = s.meta.monthIndex,
    q = c.config.mortgage;
  for (const d of s.mortgages ?? []) {
    const b = mandate(s, d),
      r = b.terms.route,
      last = d.history.at(-1),
      p = productOf(c, b);
    const mode = chosen.modes.mortgageSales;
    const request = d.pending;
    if (request?.policy) d.policy = request.policy;
    delete d.pending;
    const pol = d.policy;
    const h = mortgageRow(month, pol, s.rates.mortgage30y);
    const live = b.status === 'effective',
      partner = r.mode === 'partner';
    // In automatic modes prior application volume may reduce the signed
    // team limit. Unlike intake the staffing response takes months.
    const automatic = mode !== 'manual' && last && last.applications > 0;
    const target = live
      ? automatic
        ? Math.min(pol.processors, Math.ceil(last.applications / (q.files * q.ticket)))
        : pol.processors
      : 0;
    const hiring = c.config.staffing.hiring;
    if (d.change && d.change.target !== target) delete d.change;
    if (d.change && d.change.due <= month) {
      if (d.change.target < d.processors)
        h.severance = round((d.processors - target) * q.seat * hiring.severanceMonths);
      if (target < d.processors || !chosen.staffing.hiringFreeze) d.processors = target;
      delete d.change;
    }
    if (partner) d.processors = target;
    else if (!d.change && target !== d.processors && (target < d.processors || !chosen.staffing.hiringFreeze))
      d.change = {
        target,
        due: month + (target < d.processors ? hiring.staffMonths : hiring.producerMonths),
      };
    const ramp = 'rampMonths' in r ? Math.min(1, (month - d.paid) / r.rampMonths) : 1;
    h.processors = d.processors;
    h.forwardShare = chosen.mortgageForwardShare;
    h.sell = Number(chosen.loanSales.mortgageShare[p]);
    h.hedge = hedgingOpen(c, fundingStandingOf(c, s)) ? (mode === 'delegated' ? 1 : pol.hedge) : 0;
    const constrained = mode !== 'manual' && (!s.bank.capital?.wellCapitalized || s.runs.player.months > 0);
    const halt = stopReason(s, d.id);
    if (!live) h.reason = b.status;
    else if (!chosen.loanOffered[p]) h.reason = 'Product closed';
    else if (constrained) h.reason = 'Capital or run';
    else if (halt !== null) h.reason = halt;
    else if (!h.processors) h.reason = 'Waiting for processing';
    else if (pol.channel === 'correspondent' && (!request?.purchase || h.sell !== 1))
      h.reason = 'Dated purchase and sale authority required';
    else if (cashBalance(c, s.bank) <= 0) h.reason = 'Cash unavailable';
    else if (s.mortgages?.some((x) => x.id < d.id && (x.history.at(-1)?.locked || x.history.at(-1)?.hfs)))
      h.reason = 'Prior delivery';
    const capacity = round(h.processors * q.files * q.ticket * ramp);
    h.capacity = h.reason ? 0 : Math.min(pol.limit, capacity, request?.purchase ?? Infinity);
    if (last?.locked) {
      h.closingChannel = last.channel;
      h.closingExecution = last.execution;
    }
    d.history.push(h);
    if (
      request ||
      last?.reason !== h.reason ||
      last?.hedge !== h.hedge ||
      last?.capacity !== h.capacity ||
      (mode !== 'manual' && h.capacity)
    )
      s.changes.push({
        month,
        area: 'mortgageSales',
        mode,
        kind: 'action',
        control: 'business.mortgage.' + d.id,
        to: [h.channel, h.execution, h.reason || 'ready', h.capacity + ' cents', h.hedge + ' hedge'].join(
          ' / ',
        ),
        unit: 'text',
      });
    if (request?.purchase)
      s.changes.push({
        month,
        area: 'mortgageSales',
        mode: 'manual',
        kind: 'action',
        control: 'business.purchase',
        to: String(request.purchase),
        unit: 'text',
      });
  }
}

function cash(
  c: Catalog,
  s: GameState,
  d: MortgageDesk,
  h: MortgageMonth,
  source: string,
  account: string,
  amount: number,
  phase: 'originations' | 'opex' = 'originations',
) {
  if (!amount) return;
  const dims = { line: 'business.' + d.id, channel: h.closingChannel };
  const value = cents(Math.abs(amount));
  post(c.chart, s.bank.ledger, {
    phase,
    period: h.month,
    source: 'mortgage.' + source,
    lines: [
      (amount > 0 ? debit : credit)(c.roles.cash, value, dims),
      (amount > 0 ? credit : debit)(account, value, dims),
    ],
  });
}

// Prior-month forward deliveries clear before today's funding test.
// Retain only the uncommitted swap slice, exchanged into current-coupon
// pass-throughs at par with a cash equalization for the price difference.
export function settleMortgages(c: Catalog, s: GameState) {
  const q = c.config.mortgage,
    book = s.bank.loans.sales;
  for (const d of s.mortgages ?? []) {
    const h = d.history.at(-1),
      last = d.history.at(-2);
    if (!h) continue;
    const b = mandate(s, d),
      p = productOf(c, b);
    const terms = c.loanSale[p];
    if (!terms) throw Error('No secondary terms');
    if (last) {
      const result = tba(last.hedged, terms.years, s.rates.mortgage30y - last.rate, q.tbaCost);
      h.tba = result.net;
      h.hedgeCost = result.fee;
      h.settled = last.hedged;
      cash(c, s, d, h, 'tba', c.roles.loanSaleGains, h.tba);
      h.recovered = last.claim;
      cash(c, s, d, h, 'collection', c.config.authority.books.investment, h.recovered);
      if (last.hfs) {
        h.delivered = Number(book.month.sold[p]);
        h.delivery = last.closingExecution;
        h.gain = Number(book.month.gain[p]);
        h.forwardGain = Number(book.month.forwardGain[p]);
        h.forwardCost = round(last.forward * c.config.hedges.forwardSales.cost);
        h.carrying = last.basis - last.marked;
        h.interest = last.accrued;
        h.cash = h.carrying + h.gain + h.interest - h.msr;
        const price = executionPrice(q, h.delivery);
        h.srp = h.msr?0:round(h.delivered * price.srp);
        h.guarantee = round(h.delivered * price.guarantee);
        if (h.delivery === 'swap') {
          h.security = h.delivered - last.forward;
          const classIndex = c.securities.findIndex(
            (x) =>
              x.id === (b.terms.mortgage?.product === 'res_1st_fixed15' ? 'agency_mbs_15' : 'agency_mbs_30'),
          );
          buySecurities(c, s.bank.securities, s.bank.ledger, h.month, s.rates, {
            classIndex,
            designation: 'afs',
            amount: h.security,
            maturityMonths: Number(c.loanTermMonths[p]),
          });
          h.cash -= h.security;
        }
        if (!h.msr && h.delivery === 'ginnie') d.pools.push({ due: h.month + q.buyoutDelay, par: h.delivered });
        if (b.terms.route.mode === 'partner') {
          h.partner = round(Math.max(0, h.gain - last.marked) * (1 - b.terms.route.bankShare));
          cash(c, s, d, h, 'share', c.config.authority.books.expense, -h.partner);
        }
      }
    }
    for (const x of d.pools)
      if (x.due === h.month) {
        const a = buyout(q, x.par, saleMarketOf(c, s.macro).stress, c.loans[p]?.guarantee?.share ?? 0);
        h.buyout += a.paid;
        h.loss += a.loss;
        h.claim += a.claim;
      }
    d.pools = d.pools.filter((x) => x.due > h.month);
    h.exposure = d.pools.reduce((v, x) => v + x.par, 0);
    if (h.claim && s.entityBooks)
      (s.entityBooks.insuredReceivables ??= []).push({ month: h.month, amount: h.claim });
    cash(c, s, d, h, 'buyout', c.config.authority.books.investment, -h.claim);
    cash(c, s, d, h, 'shortfall', c.roles.loanSaleGains, -h.loss);
  }
}

function current(s: GameState) {
  return s.mortgages?.find((d) => d.history.at(-2)?.locked) || s.mortgages?.at(-1);
}
export function prepareMortgage(c: Catalog, s: GameState, plan: LoanPlan, capacity: Float64Array) {
  const d = current(s),
    h = d?.history.at(-1);
  if (!d || !h) return;
  const last = d.history.at(-2),
    b = mandate(s, d),
    p = productOf(c, b),
    q = c.config.mortgage;
  const terms = c.loanSale[p],
    pipe = s.bank.loans.pipeline;
  if (!terms) throw Error('No delivery terms');
  const from = p * c.tiers,
    slots = c.pipelineSlots;
  h.rate = s.rates.mortgage30y;
  h.fall = s.macro ? past(c.macro.layout, s.macro, c.macro.layout.at.mortgage30y, 12) - h.rate : 0;
  const funnel = response(q, h.fall, h.channel);
  const purchase = h.channel === 'correspondent';
  // Drain legacy vintages before changing ownership of this product.
  const legacy =
    !last?.locked && pipe.volume.subarray(from * slots, (from + c.tiers) * slots).some((x) => x > 0);
  if (legacy) {
    h.reason = 'Clearing earlier applications';
    h.capacity = 0;
  }
  let total = 0;
  for (let t = 0; t < c.tiers; t++) {
    const row = from + t;
    h.applications += Number(plan.applications[row]);
    h.approved += Number(plan.approved[row]);
    if (!purchase || t < terms.tiers) total += Number(plan.volume[row]);
  }
  const r = b.terms.route;
  const portable =
    r.mode === 'liftout' && h.capacity && !d.portableUsed
      ? round(r.portableClients * q.ticket * (1 - r.attrition) * (1 - r.disputeRisk))
      : 0;
  if (portable) d.portableUsed = true;
  const demand = Math.min(total, round(total * funnel.share) + portable);
  h.refiDemand = round(demand * funnel.refi);
  h.purchaseDemand = demand - h.refiDemand;
  if (purchase)
    h.capacity = Math.min(
      h.capacity,
      Math.floor(Math.max(0, cashBalance(c, s.bank)) / (1 + q.purchasePremium)),
    );
  const load = demand > 0 ? Math.max(0, 1 - h.capacity / demand) : 0;
  const take = total ? Math.min(h.capacity, demand * (1 - load * q.overload)) / total : 0;
  h.capacityLost = Math.max(0, demand - h.capacity);
  h.due = last?.locked ?? 0;
  for (let t = 0; t < c.tiers; t++) {
    const row = from + t,
      at = row * slots + 1;
    if (h.due && last) {
      const move = h.rate - last.rate;
      const pull = Math.min(1, q.through * exp(q.response * Math.min(0, move)));
      pipe.volume[at] = round(Number(pipe.volume[at]) * pull);
    }
    const amount = Math.floor(Number(plan.volume[row]) * take);
    if (h.channel === 'broker') {
      plan.coupon[row] = Math.max(0, Number(plan.coupon[row]) - q.discount);
      plan.spread[row] = Number(plan.spread[row]) - q.discount;
    }
    plan.risk[row] =
      Number(plan.risk[row]) + q.selection * (load + (purchase || h.channel === 'broker' ? 1 : 0));
    if (purchase) {
      plan.volume[row] = 0;
      if (amount && t < terms.tiers) {
        intoPipeline(pipe, at, amount, plan, row);
        h.due += amount;
      }
    } else {
      plan.volume[row] = amount;
      h.locked += amount;
      if (t < terms.tiers) h.eligible += Math.floor(amount * h.sell);
    }
  }
  if (purchase && !last?.locked) {
    const f = Number(c.loanFamily[p]);
    capacity[f] = Number(capacity[f]) + h.due;
  }
  h.hedged = round(h.eligible * q.through * h.hedge);
  return legacy ? undefined : p;
}

export function closeMortgage(
  c: Catalog,
  s: GameState,
  closing: Closings,
  own: Float64Array,
  p: number | undefined,
) {
  if (p === undefined) return;
  const d = current(s),
    h = d?.history.at(-1);
  if (!d || !h) return;
  const last = d.history.at(-2),
    q = c.config.mortgage;
  const sold = last?.locked ? last.sell : h.sell;
  for (let t = 0; t < c.tiers; t++) {
    const row = p * c.tiers + t;
    const a = Number(closing.volume[row]);
    h.fundingLost += Math.max(0, Number(own[row]) - a);
    if (h.closingChannel === 'correspondent') {
      h.bought += a;
      own[row] = 0;
    } else {
      h.closed += a;
      own[row] = a;
    }
  }
  h.fallout = h.due - h.closed - h.bought;
  h.commission = round(h.closed * Number(c.loanCommission[p]));
  const shares = Array.from(decisionsOf(s).loanSales.mortgageShare);
  shares[p] = sold;
  return {
    shares,
    execution: {
      product: p,
      adjustment: executionPrice(q, h.closingExecution).adjustment,
      purchased: h.bought > 0,
    },
  };
}

export function finishMortgage(c: Catalog, s: GameState, p: number | undefined) {
  if (p === undefined) return;
  const d = current(s),
    h = d?.history.at(-1);
  if (!d || !h) return;
  const sales = s.bank.loans.sales;
  h.hfs = Number(sales.month.made[p]);
  h.hfi = h.closed + h.bought - h.hfs;
  h.basis = Number(sales.cost[p]);
  h.forward = Number(sales.forward[p]);
  h.fee = h.bought ? 0 : h.hfs - h.basis + round(h.hfi * Number(c.loans[p]?.fees.upfront));
  h.insurance = round(h.closed * Number(c.loanGuaranteeUpfront[p]));
  // Borrower-funded upfront insurance passes through to the guarantor.
  cash(c, s, d, h, 'insuranceReceived', c.roles.loanGuaranteeFees, h.insurance);
  cash(c, s, d, h, 'insuranceRemitted', c.roles.loanGuaranteeFees, -h.insurance);
  h.overhedged = Math.max(0, h.settled - h.hfs);
  if (h.bought) h.acquisitionCost = h.basis - h.bought;
}
export function mortgageCosts(c: Catalog, s: GameState) {
  const q = c.config.mortgage;
  for (const d of s.mortgages ?? []) {
    const h = d.history.at(-1);
    if (!h) continue;
    const b = mandate(s, d),
      p = productOf(c, b);
    const costs = deskExpense(
      q,
      h.processors,
      h.closingChannel,
      h.closed + h.bought,
      b.terms.route.mode === 'partner',
    );
    h.variable = costs.variable;
    h.expense =
      h.variable +
      h.severance +
      (d.exit !== undefined && d.exit < h.month ? h.processors * q.seat : costs.fixed);
    if (b.terms.route.mode === 'partner' && d.exit === h.month) h.expense += d.history.at(-2)?.partner ?? 0;
    cash(c, s, d, h, 'operations', c.config.authority.books.expense, -h.expense, 'opex');
    if (h.hfs) {
      h.marked = Number(s.bank.loans.sales.month.marked[p]);
      h.accrued = Number(s.bank.loans.sales.accrued[p]);
    }
    h.stock = h.hfs + h.exposure + h.claim;
    h.queue = h.locked;
    if (h.buyout || h.overhedged || h.fallout) {
      const message =
        'Mortgage #' +
        d.id +
        ' fallout ' +
        h.fallout +
        ', excess hedge ' +
        h.overhedged +
        ', buyout ' +
        h.buyout +
        ' cents';
      s.businesses.events.push({ id: d.id, month: h.month, message });
      if (h.buyout || h.overhedged)
        s.alerts.push({ month: h.month, kind: 'organization', severity: 'amber', policy: message });
    }
  }
}
export function mortgageProblem(c: Catalog, s: GameState, packet: boolean, tick: boolean) {
  if (
    !s.entityBooks ||
    !Array.isArray(s.businesses?.cases) ||
    !Array.isArray(s.mortgages) ||
    !mortgageBook.safeParse(
      tick ? s.mortgages.map((d) => ({ ...d, history: d.history.slice(-2) })) : s.mortgages,
    ).success
  )
    return true;
  const next = openPeriod(s.bank.ledger);
  for (const d of s.mortgages ?? []) {
    const b = s.businesses.cases.find((x) => x.id === d.id);
    if (
      !b?.terms.mortgage ||
      b.effective === null ||
      d.paid <= b.effective ||
      d.paid >= next ||
      !allowed(b, d.policy) ||
      (d.exit !== undefined) !== (b.status === 'runoff') ||
      (d.pending &&
        (d.pending.id !== d.id || d.pending.month !== next || !allowed(b, d.pending.policy ?? d.policy))) ||
      (!packet && !tick && d.history.length !== next - 1 - d.paid)
    )
      return true;
    const p = productOf(c, b),
      h = d.history.at(-1);
    if (
      d.pending?.purchase &&
      ((d.pending.policy ?? d.policy).channel !== 'correspondent' ||
        d.pending.purchase > (d.pending.policy ?? d.policy).limit ||
        h?.locked)
    )
      return true;
    if (h?.locked) {
      let locked = 0;
      for (let tier = 0; tier < c.tiers; tier++)
        locked += Number(s.bank.loans.pipeline.volume[(p * c.tiers + tier) * c.pipelineSlots + 1]);
      if (locked !== h.locked) return true;
    }
    if (h?.hfs) {
      const e = s.bank.loans.sales.execution;
      if (
        e?.purchased !== h.bought > 0 ||
        e.adjustment !== executionPrice(c.config.mortgage, h.closingExecution).adjustment
      )
        return true;
    }
    if (
      (h && h.month !== next - 1) ||
      d.pools.some((x) => x.due < next) ||
      d.pools.reduce((n, x) => n + x.par, 0) !== (h?.exposure ?? 0)
    )
      return true;
    if (
      h?.hfs &&
      (h.hfs !== s.bank.loans.sales.par[p] ||
        h.basis !== s.bank.loans.sales.cost[p] ||
        s.bank.loans.sales.execution?.product !== p ||
        h.forward !== s.bank.loans.sales.forward[p] ||
        h.marked !== s.bank.loans.sales.writtenDown[p])
    )
      return true;
    for (let i = tick ? Math.max(0, d.history.length - 1) : 0; i < d.history.length; i++) {
      const a = d.history[i];
      if (!a) return true;
      const prev = d.history[i - 1];
      if (
        a.forward !== Math.floor(a.hfs * a.forwardShare) ||
        a.bought > a.hfs ||
        a.marked < 0 ||
        a.marked > a.basis ||
        a.commission !== round(a.closed * Number(c.loanCommission[p])) ||
        a.overhedged !== Math.max(0, a.settled - a.hfs) ||
        a.acquisitionCost !== round(a.bought * c.config.mortgage.purchasePremium) ||
        a.basis !==
          a.hfs + a.acquisitionCost - round((a.hfs - a.bought) * Number(c.loans[p]?.fees.upfront)) ||
        a.month !== next - d.history.length + i ||
        a.eligible > a.locked ||
        a.hedged !== round(a.eligible * c.config.mortgage.through * a.hedge) ||
        a.due !== a.closed + a.bought + a.fallout ||
        a.closed + a.bought !== a.hfs + a.hfi ||
        (a.bought && a.commission) ||
        a.srp!==(a.msr?0:round(a.delivered*c.config.mortgage.srp)) ||
        a.cash + a.security + a.msr !== a.carrying + a.gain + a.interest ||
        a.buyout !== a.claim + a.loss ||
        (prev &&
          (a.tba !==
            tba(prev.hedged, c.loanSale[p]?.years ?? 0, a.rate - prev.rate, c.config.mortgage.tbaCost).net ||
            a.recovered !== prev.claim ||
            a.delivered !== prev.hfs ||
            a.settled !== prev.hedged))
      )
        return true;
    }
  }
  return !!s.bank.loans.sales.execution && !s.mortgages?.some((d) => d.history.at(-1)?.hfs);
}
