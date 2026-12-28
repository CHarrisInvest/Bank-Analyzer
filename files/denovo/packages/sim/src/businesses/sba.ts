import { stopReason } from '../shocks/interrupted';
import { sbaOrder, sbaRow, type SbaDesk, type SbaPosition, type SbaOrder } from '@denovo/config';
import { credit, debit, post } from '../accounting/ledger';
import { cashBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import type { LoanPlan } from '../bank/demand';
import type { Closings } from '../bank/loan-book';
import { PAYING, type MaterialLoan } from '../bank/material';
import { cents, roundHalfAway as round } from '../core/money';
import type { ValidationResult } from '../game/decisions';
import { decisionsOf } from '../game/month/parts';
import { loanAddable } from '../game/programs';
import type { GameState } from '../game/state';
import { lateIn, LATE, LATE_SLOTS } from '../kernels/loan-grid';
import { atWorkBar, DESK_CLOSING, DESK_SIGNED, NO_DESK, windingBar } from './desk-bar';
import { ANOTHER_MONTH, firstOf, NOT_FILLED_IN, refused } from './refusals';
import { seven, quote, terms, programs } from './sba-economics';

const authority = (s: GameState, d: SbaDesk) => {
  const b = s.businesses.cases.find((x) => x.id === d.id && x.terms.line === 'sba');
  if (!b) throw Error('Missing SBA mandate');
  return b;
};
function current(d: SbaDesk) {
  const h = d.history.at(-1);
  if (!h) throw Error('Missing SBA close');
  return h;
}

export function submitSba(s: GameState, order: SbaOrder): ValidationResult | null {
  const parsed = sbaOrder.safeParse(order),
    books = s.entityBooks;
  if (!parsed.success) return refused('sba', NOT_FILLED_IN);
  const o = parsed.data,
    d = books?.sba?.find((x) => x.id === o.id);
  const why = !d ? NO_DESK : o.month !== s.meta.monthIndex ? ANOTHER_MONTH : guaranteedBar(s, d, o);
  if (why !== null || !d || !books?.sba) return refused('sba', why ?? NO_DESK);
  s.entityBooks = { ...books, sba: books.sba.map((x) => (x === d ? { ...d, pending: o } : x)) };
  return null;
}
/** Why the desk would not take such an order in the month to come: the first of its checks that fails. */
export function guaranteedBar(s: GameState, d: SbaDesk, o: Pick<SbaOrder, 'transfer'>): string | null {
  const b = authority(s, d),
    last = d.history.at(-1);
  const checks: [() => unknown, string][] = o.transfer
    ? [
        [() => b.status !== 'runoff', windingBar(b) ?? ''],
        [() => !last?.stock, 'It has sold no guaranteed parts that it still services.'],
        [() => last?.late, 'Some of the loans it has sold parts of are behind. All of them have to be paid up first.'],
        [() => last?.claim, 'It has bought back a part it had sold, and waits for the government to pay for it.'],
      ]
    : [[() => b.status !== 'effective', atWorkBar(b) ?? '']];
  return firstOf([[() => d.pending, DESK_SIGNED], [() => b.pending, DESK_CLOSING], ...checks]);
}
export function lockSba(c: Catalog, s: GameState, forecast = false) {
  const q = c.config.sba,
    month = s.meta.monthIndex,
    chosen = decisionsOf(s),
    p = seven(c);
  for (const d of s.entityBooks?.sba ?? []) {
    const h = sbaRow(month),
      b = authority(s, d),
      r = b.terms.route,
      order = d.pending,
      prior = d.history.at(-1);
    delete d.pending;
    if (order?.policy) d.policy = order.policy;
    h.transfer = !!order?.transfer;
    h.opening = prior?.stock ?? 0;
    h.reimbursed = prior?.claim ?? 0;
    h.mode = chosen.modes.loanPricing;
    h.fee = d.policy.fee;
    h.collectedInterest = Number(s.bank.loans.accrued[p]);
    h.lender = loanAddable(c, s.programs.approvals.status, p);
    const partner = r.mode === 'partner';
    if (!d.seats && b.status === 'effective' && !chosen.staffing.hiringFreeze) {
      d.hire ??= partner ? month : month + c.config.staffing.hiring.staffMonths;
      if (month >= d.hire) {
        d.seats = 'producers' in r ? r.producers : 1;
        delete d.hire;
      }
    }
    h.seats = d.seats;
    const ramp = 'rampMonths' in r ? Math.min(1, (month - d.paid) / r.rampMonths) : 1;
    const workload =
      (s.bank.loans.sba ?? []).reduce((n, x) => n + (x.desk === d.id ? x.units : 0), 0) / q.serviceLoad;
    h.capacity = Math.max(0, Math.floor((d.seats * q.files * ramp - workload) * d.policy.utilization));
    const group = s.organization.parent?.review;
    const trail = d.history.slice(-q.window);
    // A forecast can sustain an earned designation. Only demonstrated
    // closings can establish it or restore it after loss of eligibility.
    const maintaining = forecast && prior?.plp;
    h.track = trail.reduce((sum, x) => sum + x.files + (maintaining ? x.estimatedFiles : 0), 0);
    const adverse = trail.some(
      (x) =>
        x.chargeOff > q.delinquency * x.held ||
        x.late > q.delinquency * x.stock ||
        x.arrears > q.delinquency * x.held,
    );
    const halt = stopReason(s, d.id);
    if (b.status !== 'effective') h.reason = b.status;
    else if (
      !chosen.loanOffered.some(
        (on, i) =>
          on &&
          c.loans[i]?.family === 'commercial' &&
          c.loans[i]?.id !== 'sba_7a' &&
          c.loans[i]?.id !== 'usda_bi',
      )
    )
      h.reason = 'Commercial lending';
    else if (halt !== null) h.reason = halt;
    else if (!h.seats) h.reason = 'Awaiting team';
    else if (
      !s.bank.capital?.wellCapitalized ||
      s.bank.capital.deNovoLeverageShortfall ||
      s.runs.player.months ||
      (group &&
        (group.restricted || group.plan.deficient || (!group.size.small && !group.capital.minimumMet)))
    )
      h.reason = 'Capital or run';
    else if (cashBalance(c, s.bank) <= q.platform + d.seats * q.seat) h.reason = 'Liquidity';
    else if (!h.capacity) h.reason = 'Capacity';
    else if (h.mode !== 'manual' && prior && prior.chargeOff > prior.servicing + prior.gain)
      h.reason = 'Prior losses';
    h.plp =
      h.lender &&
      !h.reason &&
      !adverse &&
      h.track >= q.record &&
      trail.length >= q.season &&
      trail.slice(-q.season).every((x) => x.lender);
    h.secondary = h.plp && !!chosen.loanOffered[p] && workload < d.seats * q.files;
    h.share = h.secondary
      ? h.mode === 'delegated'
        ? Math.min(q.shares[1], d.policy.share)
        : d.policy.share
      : 0;
    if (!h.reason && r.mode === 'liftout' && !d.portable) {
      h.portable = round(r.portableClients * (1 - r.disputeRisk) * (1 - r.attrition));
      d.portable = true;
    }
    d.history.push(h);
    const message = [
      h.reason || (!h.lender ? 'SBA lender approval required' : h.plp ? 'PLP' : 'standard review'),
      h.track + ' prior files',
      h.capacity + ' slots',
      h.share + ' sale share',
      h.fee + ' fee',
      h.transfer ? 'transfer requested' : '',
    ].join(' ');
    if (
      order ||
      prior?.plp !== h.plp ||
      prior.reason !== h.reason ||
      prior.secondary !== h.secondary ||
      h.mode !== 'manual'
    ) {
      s.changes.push({
        month,
        area: 'loanPricing',
        mode: order?.transfer ? 'manual' : h.mode,
        kind: 'action',
        control: 'business.sba.' + d.id,
        to: message,
        unit: 'text',
      });
      if (prior?.plp !== h.plp || order?.transfer) {
        s.businesses.events.push({ month, id: d.id, message });
        s.alerts.push({ month, kind: 'organization', severity: 'amber', policy: message });
      }
    }
  }
}
// Use only awarded, underwritten applications. A portable lead improves
// pull-through within awards. No second demand pool.
export function intake(c: Catalog, s: GameState, plan: LoanPlan) {
  const d = s.entityBooks?.sba?.at(-1);
  if (!d) return;
  const h = current(d),
    p = seven(c),
    chosen = decisionsOf(s);
  const room = h.capacity * c.config.sba.ticket;
  const rows: number[] = [];
  let demand = 0,
    leads = h.portable * c.config.sba.ticket;
  for (const id of programs) {
    const i = c.loans.findIndex((x) => x.id === id);
    const ok =
      authority(s, d).status === 'effective' &&
      !h.reason &&
      chosen.loanOffered[i] &&
      loanAddable(c, s.programs.approvals.status, i);
    for (let row = i * c.tiers; row < (i + 1) * c.tiers; row++) {
      const requested = Number(plan.volume[row]);
      if (i === p && ok) {
        h.applications += Number(plan.applications[row]);
        h.approved += Number(plan.approved[row]);
      }
      const extra = ok ? Math.min(leads, Math.max(0, Number(plan.approved[row]) - requested)) : 0;
      leads -= extra;
      plan.volume[row] = ok ? requested + extra : 0;
      rows.push(row);
      demand += Number(plan.volume[row]);
    }
  }
  // Scale the awarded mix proportionally. Higher-numbered tiers and
  // the two companion products must not disappear behind a busy first row.
  if (demand > room) {
    h.queue = demand - room;
    let sum = 0,
      used = 0;
    for (const row of rows) {
      sum += Number(plan.volume[row]);
      const allowed = round(room * (sum / demand));
      plan.volume[row] = allowed - used;
      used = allowed;
    }
  }
  return h.plp ? p : undefined;
}
export function limitSba(c: Catalog, s: GameState, closing: Closings) {
  const d = s.entityBooks?.sba?.at(-1);
  if (!d) return;
  const h = current(d);
  for (const id of programs) {
    const i = c.loans.findIndex((x) => x.id === id);
    if (
      authority(s, d).status !== 'effective' ||
      h.reason ||
      !loanAddable(c, s.programs.approvals.status, i)
    ) {
      closing.volume.fill(0, i * c.tiers, (i + 1) * c.tiers);
      s.bank.loans.material.pending[i] = 0;
      s.bank.loans.material.forming[i] = 0;
    }
  }
}
export type File = { tier: number; asked: number; lent: number; id: number };
function entry(
  c: Catalog,
  s: GameState,
  id: number,
  phase: 'originations' | 'feesAndCustomers' | 'opex',
  dr: string,
  cr: string,
  n: number,
) {
  if (!n) return;
  const dims = { line: 'business.' + id, product: 'sba_7a' };
  post(c.chart, s.bank.ledger, {
    period: s.meta.monthIndex,
    phase,
    source: 'sba.' + id,
    lines: [debit(dr, cents(n), dims), credit(cr, cents(n), dims)],
  });
}
// Material formation already reserved the full funding and applied house
// limits. Book the bank balance net, gross up the two cash legs explicitly.
export function place(c: Catalog, s: GameState, closing: Closings, files: File[], drawn: boolean) {
  const book = s.bank.loans,
    d = s.entityBooks?.sba?.at(-1),
    h = d ? current(d) : undefined;
  const p = seven(c),
    product = c.loans[p],
    month = s.meta.monthIndex;
  if (!product?.guarantee) return;
  const base = p * c.tiers;
  if (h) {
    for (const [i, x] of c.loans.entries()) {
      if (x.id !== 'sba_504_first' && x.id !== 'usda_bi') continue;
      const amount = closing.volume.slice(i * c.tiers, (i + 1) * c.tiers).reduce((a, b) => a + b, 0);
      if (x.id === 'sba_504_first') h.first = amount;
      else h.usda = amount;
    }
  }
  // Model pooled volume as ticket equivalents. A single estimate for
  // the whole delivery avoids charging once per nonempty credit tier.
  let projected = 0;
  if (!drawn && h) {
    for (let t = 0; t < c.tiers; t++) {
      const lent = Number(closing.volume[base + t]);
      if (lent) files.push({ tier: t, asked: lent, lent, id: 0 });
      projected += lent;
    }
    if (projected)
      h.estimatedFiles = Math.min(h.capacity, Math.max(1, round(projected / c.config.sba.ticket)));
  }
  for (let t = 0; t < c.tiers; t++) {
    const row = base + t;
    const portfolio = files.filter((x) => x.tier === t);
    if (!portfolio.length) continue;
    let net = 0,
      uninsured = 0,
      weighted = 0;
    for (const f of portfolio) {
      const a = terms(c, f.asked, drawn);
      const covered = round((a.covered * f.lent) / f.asked);
      const spread = Math.min(Number(closing.spread[row]), drawn ? a.cap : Number(c.loanSpreadCap[p]));
      // Overlines stay in Programs, never place the same file twice.
      const share =
        h?.secondary &&
        f.lent === f.asked &&
        spread >= h.fee &&
        !decisionsOf(s).poolSales.some((o) => o.product === p)
          ? h.share
          : 0;
      const fee = h?.fee ?? c.config.sba.minimum;
      const months = Math.max(1, round(Number(closing.amort[row])));
      const x = quote(c, f.lent, covered, share, fee, spread, months);
      const loan = f.id ? book.material.loans.find((l) => l.id === f.id) : undefined;
      if (loan)
        loan.sbaSeverity =
          (product.credit.lgd * Number(closing.severity[row]) * (f.lent - covered)) /
          x.held /
          (1 - product.guarantee.share);
      if (loan && x.sold) {
        loan.balance = x.held;
        loan.sbaSold = x.sold;
      }
      net += x.held;
      uninsured += f.lent - covered;
      weighted += spread * x.held;
      (book.sba ??= []).push({
        desk: d?.id ?? 0,
        month,
        quarter: book.material.quarter,
        tier: t,
        loan: f.id,
        original: f.lent,
        units: projected && h ? (h.estimatedFiles * f.lent) / projected : 1,
        discount: x.discount,
        held: x.held,
        guarantee: covered - x.sold,
        sold: x.sold,
        right: x.right,
        fee,
        late: 0,
        liquidating: 0,
        liquidGuarantee: 0,
        nonaccrual: 0,
        remaining: months,
        spread,
        upfront: a.upfront,
      });
      if (!h || !d) continue;
      h.files += drawn ? 1 : 0;
      h.gross += f.lent;
      h.exposed += f.lent - covered;
      h.covered += covered;
      h.borrowerFee += a.upfront;
      h.retained += x.held;
      h.sold += x.sold;
      h.basis += x.basis;
      h.proceeds += x.proceeds;
      h.premium += x.premium;
      h.gain += x.gain;
      h.created += x.right;
    }
    closing.volume[row] = net;
    if (net) {
      closing.spread[row] = weighted / net;
      closing.coupon[row] = s.rates.prime + weighted / net;
      closing.floor[row] = Math.min(Number(closing.floor[row]), Number(closing.coupon[row]));
      closing.severity[row] =
        (Number(closing.severity[row]) * uninsured) / net / (1 - product.guarantee.share);
    }
  }
  if (!h || !d || !h.sold) return;
  const { cash, loanSaleGains, deferredLoanFees } = c.roles;
  const dims = { line: 'business.' + d.id, product: product.id };
  const discount = h.basis - h.sold;
  book.deferredFees[p] = Number(book.deferredFees[p]) + discount;
  post(c.chart, s.bank.ledger, {
    period: month,
    phase: 'originations',
    source: 'sba.delivery',
    lines: [
      debit(product.ledger.balance, cents(h.sold), dims),
      credit(cash, cents(h.sold), dims),
      debit(cash, cents(h.proceeds), dims),
      credit(product.ledger.balance, cents(h.sold), dims),
      ...(discount ? [credit(deferredLoanFees, cents(discount), dims)] : []),
      ...(h.created ? [debit(c.config.authority.books.investment, cents(h.created), dims)] : []),
      ...(h.gain ? [credit(loanSaleGains, cents(h.gain), dims)] : []),
    ],
  });
}
// Read the same stage and principal that the credit engine owns. Individual
// records take priority. Distribute the pooled remainder within each vintage
// by cumulative cents (including a record dropped from the top 500).
function balances(c: Catalog, s: GameState, before?: Map<SbaPosition, { individual: boolean }>) {
  const { grid, material, sba } = s.bank.loans,
    p = seven(c);
  const pools = new Map<number, SbaPosition[]>(),
    out = new Map<
      SbaPosition,
      {
        held: number;
        late: number;
        liquidating: number;
        nonaccrual: number;
        individual: boolean;
        /** What a loan kept one by one has missed, while it may catch up. */
        arrears?: MaterialLoan['arrears'];
      }
    >();
  for (const x of sba ?? []) {
    const cell =
      (p * c.tiers + x.tier) * grid.buckets + Math.min(grid.buckets - 1, material.quarter - x.quarter);
    const xs = pools.get(cell) ?? [];
    xs.push(x);
    pools.set(cell, xs);
  }
  for (const [cell, xs] of pools) {
    let amount = Number(grid.balance[cell]),
      late = grid.late ? lateIn(grid.late, cell) : 0;
    let liq = Number(grid.late?.[cell * LATE_SLOTS + LATE.liquidation] ?? 0);
    let bad = Number(grid.late?.[cell * LATE_SLOTS + LATE.days90] ?? 0);
    const rest = [];
    for (const x of xs) {
      const loan = x.loan && material.loans.find((l) => l.id === x.loan);
      if (!loan) {
        if (before?.get(x)?.individual) {
          // A disappearing individual loan is discharged, not pooled.
          out.set(x, { held: 0, late: 0, liquidating: 0, nonaccrual: 0, individual: true });
        } else if (x.month === s.meta.monthIndex) {
          out.set(x, { held: x.held, late: 0, liquidating: 0, nonaccrual: 0, individual: false });
          amount -= x.held;
        } else rest.push(x);
        continue;
      }
      const behind = loan.stage === PAYING ? 0 : loan.balance;
      const liquidating = loan.stage === LATE.liquidation ? behind : 0;
      const ninety = loan.stage === LATE.days90 ? behind : 0;
      out.set(x, {
        individual: true,
        ...(loan.arrears && { arrears: loan.arrears }),
        held: loan.balance,
        late: behind,
        liquidating,
        nonaccrual: liquidating + ninety,
      });
      liq -= liquidating;
      bad -= ninety;
      amount -= loan.balance;
      late -= behind;
    }
    let weight = rest.reduce((v, x) => v + x.held, 0);
    for (const x of rest) {
      const held = weight ? Math.min(x.held, round((amount * x.held) / weight)) : 0;
      const behind = amount ? Math.min(held, round((late * held) / amount)) : 0;
      const liquidating = late ? Math.min(behind, round((liq * behind) / late)) : 0;
      const ninety =
        late > liq ? Math.min(behind - liquidating, round((bad * (behind - liquidating)) / (late - liq))) : 0;
      out.set(x, {
        individual: false,
        held,
        late: behind,
        liquidating,
        nonaccrual: liquidating + ninety,
      });
      liq -= liquidating;
      bad -= ninety;
      amount -= held;
      late -= behind;
      weight -= x.held;
    }
  }
  return out;
}
function surviving(x: SbaPosition, principal: number) {
  const live = x.held - x.liquidating;
  return live ? Math.min(x.sold, round((x.sold * principal) / live)) : 0;
}
export function beforeCredit(c: Catalog, s: GameState) {
  const positions = balances(c, s);
  for (const [x, a] of positions) {
    const d = s.entityBooks?.sba?.find((d) => d.id === x.desk);
    const sold = surviving(x, a.held - a.liquidating);
    if (d && !x.transferred) {
      const h = current(d),
        p = seven(c),
        flows = s.bank.loans.flows;
      const prepaid = Number(flows.prepaid[p]),
        paid = Number(flows.scheduled[p]) + prepaid;
      const principal = x.sold - sold;
      const early = paid ? round((principal * prepaid) / paid) : 0;
      h.prepaid += early;
      h.scheduled += principal - early;
    }
    // Preserve start-of-month amounts for the paying average.
  }
  return positions;
}
// Straight-line approximation on the paying residual. Accelerate early
// principal and apply the defaulted share to charge-offs, never to fees.
// A collection shortfall cannot consume another position's discount.
export function releaseDiscount(
  x: Pick<SbaPosition, 'discount' | 'held' | 'remaining'>,
  afterPayments: number,
  closing: number,
  late: number,
  entering: number,
  chargedOff: number,
  earlyShare: number,
) {
  const opening = x.discount;
  const prepaid = Math.max(0, x.held - afterPayments) * earlyShare;
  const early = Math.min(opening, round((opening * prepaid) / x.held));
  const loss = afterPayments
    ? Math.min(chargedOff, round((opening - early) * Math.min(1, entering / afterPayments)))
    : 0;
  const waiting = opening - early - loss;
  const paying = closing - late;
  const time = closing ? round((waiting * paying) / closing / x.remaining) : 0;
  // Release the final cents at payoff. Retain no more than the
  // residual principal even after an unusually large partial payment.
  return { loss, accreted: early + Math.max(time, waiting - closing) };
}

// The order is signed on prior information. The whole portfolio must
// still qualify after this month's collections and credit, before fees.
function settleTransfer(s: GameState, d: SbaDesk) {
  const h = current(d);
  h.refusal = h.claim ? 'claim' : h.late ? 'arrears' : !h.stock ? 'repaid' : '';
  if (h.refusal) {
    h.transfer = false;
    const message = 'SBA servicing transfer refused for ' + h.refusal;
    s.businesses.events.push({ id: d.id, month: h.month, message });
    s.alerts.push({ month: h.month, kind: 'organization', severity: 'amber', policy: message });
    s.changes.push({
      month: h.month,
      area: 'loanPricing',
      mode: 'manual',
      kind: 'action',
      control: 'business.sba.' + d.id,
      to: message,
      unit: 'text',
    });
    return;
  }
  for (const x of s.bank.loans.sba ?? []) {
    if (x.desk !== d.id || !x.sold || x.transferred) continue;
    x.transferred = true;
    x.right = 0;
  }
  h.amortization += h.right;
  h.right = 0;
  h.transferred = h.stock;
  h.stock = 0;
}

/** What a dollar the bank holds of each loan behind was paid as its borrower caught up this month: its interest, and the months it covers, by position. */
function caughtUp(c: Catalog, s: GameState, prior: NonNullable<ReturnType<typeof beforeCredit>>) {
  const { grid, material, guaranteedPaid } = s.bank.loans, p = seven(c);
  delete s.bank.loans.guaranteedPaid;
  const cellOf = (x: SbaPosition) => (p * c.tiers + x.tier) * grid.buckets + Math.min(grid.buckets - 1, material.quarter - x.quarter);
  // Those of a cohort are behind in one proportion, so each is paid on what it had behind.
  const behind = new Map<number, number>();
  for (const [x, a] of prior) if (!a.individual) behind.set(cellOf(x), (behind.get(cellOf(x)) ?? 0) + a.late - a.liquidating);
  return (x: SbaPosition) => {
    const was = prior.get(x), none = { interest: 0, months: 0 };
    if (!was?.held) return none;
    if (was.individual) {
      const pays = was.arrears && material.loans.find((l) => l.id === x.loan)?.stage === PAYING;
      return pays && was.arrears ? { interest: was.arrears.interest / was.held, months: was.arrears.months } : none;
    }
    const cell = cellOf(x), all = behind.get(cell) ?? 0, rate = Number(grid.coupon[cell]);
    const mine = was.late - was.liquidating;
    const interest = mine > 0 ? (Number(guaranteedPaid?.get(cell) ?? 0) * mine) / all / (was.held - was.liquidating) : 0;
    return { interest, months: rate > 0 ? (interest * 12) / rate : 0 };
  };
}

export function serviceSba(c: Catalog, s: GameState, prior: ReturnType<typeof beforeCredit> | undefined) {
  const book = s.bank.loans,
    p = seven(c);
  const desks = s.entityBooks?.sba ?? [];
  const rate = c.config.programs.guarantees.sba_7a?.annualFee ?? 0;
  let pooledCash = Number(book.liquidated[p]),
    pooledCover = 0,
    pooledPrincipal = 0;
  let lossRoom = Number(book.chargedOff[p]);
  const caught = prior && caughtUp(c, s, prior);
  for (const [x, a] of balances(c, s, prior)) {
    const run = prior?.get(x) ?? a;
    const d = desks.find((y) => y.id === x.desk);
    const live = x.held - x.liquidating,
      performing = a.held - a.liquidating;
    const after = surviving(x, run.held - run.liquidating),
      sold = surviving(x, performing);
    const ratio = live ? (x.guarantee - x.liquidGuarantee) / live : 0;
    // Business 90s default next month. Guarantee purchases on the bank
    // portion are included in cash when collateral liquidates, never added.
    const entering = Math.max(0, run.held - run.liquidating - performing);
    const retainedLiquid = run.individual
      ? Math.min(run.liquidating, a.liquidating)
      : Math.max(
          0,
          run.liquidating - Math.max(1, round(run.liquidating * Number(c.credit.liquidationRate[p]))),
        );
    const priorCover = run.liquidating ? round((x.liquidGuarantee * retainedLiquid) / run.liquidating) : 0;
    const liquidGuarantee = Math.min(a.liquidating, priorCover + round(entering * ratio));
    const guarantee = liquidGuarantee + Math.min(performing, round(performing * ratio));
    // An identified loan exits at its own pace, including its last
    // installment. Only the remaining credit-grid cash lacks a borrower.
    const resolved = Math.max(0, run.liquidating - retainedLiquid);
    if (run.individual && resolved) {
      const paid = x.liquidGuarantee - priorCover;
      pooledCash -= resolved;
      const owner = d ?? desks.at(-1);
      if (owner) {
        current(owner).purchase += paid;
        current(owner).collateral += resolved - paid;
      }
    } else if (!run.individual) {
      pooledCover += x.liquidGuarantee;
      pooledPrincipal += x.liquidating;
    }
    x.liquidGuarantee = liquidGuarantee;
    x.nonaccrual = a.nonaccrual;
    if (d) {
      const h = current(d);
      if (x.discount && x.month < h.month) {
        const payments = Number(book.flows.prepaid[p]) + Number(book.flows.scheduled[p]);
        const early = payments ? Number(book.flows.prepaid[p]) / payments : 0;
        const applied = Math.min(lossRoom, Math.max(0, run.held - a.held - resolved));
        const change = releaseDiscount(x, run.held, a.held, a.late, entering, applied, early);
        x.discount -= change.accreted + change.loss;
        h.accreted += change.accreted;
        h.discountApplied += change.loss;
        lossRoom -= change.loss;
      }
      h.discount += x.discount;
      h.arrears += a.late;
      h.held += a.held;
      h.insured += guarantee;
      h.annualFee += sold + guarantee;
      if (!x.transferred) {
        const late = performing ? round((sold * (a.late - a.liquidating)) / performing) : 0;
        const opening =
          x.month === h.month ? 0 : x.sold - (live ? round((x.sold * (x.late - x.liquidating)) / live) : 0);
        const paying = (opening + sold - late) / 2;
        // Investors are paid their share of all the borrower had missed, and the bank its fee for the same months.
        const back = live && caught ? caught(x) : { interest: 0, months: 0 };
        const interest = round((paying * (s.rates.prime + x.spread)) / 12 + after * back.interest);
        const fee = Math.min(interest, round(((paying + after * back.months) * x.fee) / 12));
        h.servicing += fee;
        h.collections += interest;
        h.defaulted += after - sold;
        h.claim += after - sold;
        h.stock += sold;
        h.late += late;
        const right =
          x.sold && x.month < h.month
            ? round(((x.right * sold) / x.sold) * Math.max(0, 1 - 1 / x.remaining))
            : x.right;
        h.amortization += x.right - right;
        h.right += right;
        x.right = right;
      }
    }
    if (x.month < s.meta.monthIndex) x.remaining = Math.max(1, x.remaining - 1);
    x.held = a.held;
    x.late = a.late;
    x.guarantee = guarantee;
    x.liquidating = a.liquidating;
    x.sold = sold;
  }
  if (book.sba) book.sba = book.sba.filter((x) => x.held);
  for (const d of desks) {
    const h = current(d);
    if (h.transfer) settleTransfer(s, d);
    h.annualFee = round((h.annualFee * rate) / 12);
    h.collections += h.scheduled + h.prepaid;
    h.remitted = h.collections + h.reimbursed - h.servicing;
    // Claims on sold principal are investor money held outside the bank.
    // The retained guarantee is already inside liquidation proceeds.
    if (d === desks.at(-1)) {
      if (pooledCash < 0) throw Error('SBA liquidation exceeds credit cash');
      const purchase = pooledPrincipal
        ? Math.min(pooledCover, round((pooledCash * pooledCover) / pooledPrincipal))
        : 0;
      h.purchase += purchase;
      h.collateral += pooledCash - purchase;
      h.chargeOff = lossRoom;
    }
  }
  // The defaulted loan was written down at face. Its unearned
  // discount absorbs loss before the ACL is replenished. No cash.
  const applied = Number(book.chargedOff[p]) - lossRoom;
  if (applied) {
    book.chargedOff[p] = lossRoom;
    book.deferredFees[p] = Number(book.deferredFees[p]) - applied;
    book.allowance[p] = Number(book.allowance[p]) + applied;
    const dims = { product: 'sba_7a' };
    post(c.chart, s.bank.ledger, {
      period: s.meta.monthIndex,
      phase: 'credit',
      source: 'sba.discountApplied',
      lines: [
        debit(c.roles.deferredLoanFees, cents(applied), dims),
        credit(c.roles.allowance, cents(applied), dims),
      ],
    });
  }
}
export function postSba(c: Catalog, s: GameState) {
  for (const d of s.entityBooks?.sba ?? []) {
    const h = current(d);
    const income = c.roles.loanServicingFees;
    entry(c, s, d.id, 'feesAndCustomers', c.roles.cash, income, h.servicing);
    entry(c, s, d.id, 'feesAndCustomers', income, c.config.authority.books.investment, h.amortization);
    if (h.sold || h.claim || h.reimbursed || h.transferred)
      s.businesses.events.push({
        id: d.id,
        month: h.month,
        message:
          'SBA cents sold ' +
          h.sold +
          ', remitted ' +
          h.remitted +
          ', claim ' +
          h.claim +
          ', transferred ' +
          h.transferred,
      });
  }
}
export function costSba(c: Catalog, s: GameState) {
  const q = c.config.sba;
  for (const d of s.entityBooks?.sba ?? []) {
    const h = current(d),
      r = authority(s, d).terms.route;
    const files = s.bank.loans.sba?.filter((x) => x.desk === d.id) ?? [];
    // Existing credit staff handle the runoff. Pay file and workout costs
    // until discharge. Release specialist seats after their notice period.
    const done = d.exit !== undefined && h.month >= d.exit + c.config.staffing.hiring.staffMonths;
    const payroll = r.mode === 'partner' ? 0 : h.seats * q.seat;
    if (d.exit === h.month) h.exitCost = q.termination;
    if (h.transfer) h.exitCost += q.transfer;
    if (done) {
      h.exitCost += round(payroll * c.config.staffing.hiring.severanceMonths);
      d.seats = 0;
    }
    if (r.mode === 'partner') h.partner = round((h.gain + h.servicing) * (1 - r.bankShare));
    const platform = r.mode === 'partner' || (done && !h.seats) ? 0 : q.platform;
    const count = h.files + h.estimatedFiles;
    const year = d.history.slice(-1 - (h.month % 12), -1).reduce((v, a) => v + a.files + a.estimatedFiles, 0);
    const step =
      Math.floor((year + count) / Math.max(1, h.seats * q.stepAt)) -
      Math.floor(year / Math.max(1, h.seats * q.stepAt));
    h.cost =
      h.partner +
      h.exitCost +
      payroll +
      platform +
      step * q.step +
      count * q.processing +
      round(files.reduce((v, x) => v + x.units * (x.late ? q.lateCost : q.perFile), 0));
    const salary = c.config.opex.lines.find((l) => l.id === c.config.staffing.line)?.account;
    if (!salary) throw Error('Missing payroll');
    entry(c, s, d.id, 'opex', salary, c.roles.cash, payroll);
    entry(c, s, d.id, 'opex', c.config.authority.books.expense, c.roles.cash, h.cost - payroll);
  }
}
