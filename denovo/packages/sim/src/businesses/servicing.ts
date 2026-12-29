import { stopReason } from '../shocks/interrupted';
import { obligations } from './trust-service';
import {
  servicingOrder,
  servicingRow,
  type Servicer,
  type ServicingOrder,
  type ServicingMonth,
} from '@denovo/config';
import { credit, debit, post } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { cents, roundHalfAway as round } from '../core/money';
import type { ValidationResult } from '../game/decisions';
import { decisionsOf } from '../game/month/parts';
import { saleMarketOf } from '../game/sales';
import type { GameState } from '../game/state';
import { atWorkBar, DESK_CLOSING, DESK_SIGNED, NO_DESK, windingBar } from './desk-bar';
import { ANOTHER_MONTH, firstOf, NOT_FILLED_IN, refused } from './refusals';
import { deskCash } from './service';
import { arrears, collect, fixed, newPool, strip } from './servicing-economics';

function authority(s: GameState, d: Servicer) {
  const b = s.businesses.cases.find((b) => b.id === d.id);
  if (!b?.terms.servicing) throw Error('Missing servicing mandate');
  return b;
}
export function servicingAssets(ds: Servicer[] | undefined, month: number) {
  return (
    ds?.reduce((v, d) => {
      const h = d.history.findLast((h) => h.month === month);
      return v + (h ? h.right + h.advances + h.claim : 0);
    }, 0) ?? 0
  );
}
export function submitServicing(c: Catalog, s: GameState, input: ServicingOrder): ValidationResult | null {
  const parsed = servicingOrder.safeParse(input);
  const books = s.entityBooks;
  if (!parsed.success) return refused('servicing', NOT_FILLED_IN);
  const o = parsed.data,
    d = books?.servicing?.find((d) => d.id === o.id);
  const why = !d ? NO_DESK : s.meta.monthIndex !== o.month ? ANOTHER_MONTH : servicingBar(c, s, d, o);
  if (why !== null || !d || !books?.servicing) return refused('servicing', why ?? NO_DESK);
  s.entityBooks = { ...books, servicing: books.servicing.map((x) => (x === d ? { ...x, pending: o } : x)) };
  return null;
}
/** Why a desk would not take such an order in the month to come: the first of its checks that fails. */
export function servicingBar(c: Catalog, s: GameState, d: Servicer, o: Pick<ServicingOrder, 'policy' | 'contract' | 'transfer'>): string | null {
  const b = authority(s, d), early = d.cohorts.filter((x) => x.ginnie).reduce((last, x) => Math.max(last, x.month), -Infinity) + c.config.mortgage.buyoutDelay;
  const checks: [() => unknown, string][] = o.transfer
    ? [
        [() => b.status !== 'runoff', windingBar(b) ?? ''],
        [() => !d.cohorts.length, 'It has no loans left to hand over.'],
        [() => s.meta.monthIndex < early, 'Government loans it took on lately stay with the bank until their first months are over.'],
      ]
    : [
        [() => b.status !== 'effective', atWorkBar(b) ?? ''],
        [() => b.terms.line === 'servicingOffice' && o.policy?.retain, 'An office of the holding company keeps no rights to the bank’s loans.'],
        [() => o.contract && b.terms.route.mode === 'partner', 'An outside company runs the business. Only a desk of the bank’s own takes contracts from other owners.'],
        [() => o.contract && o.contract > (o.policy ?? d.policy).limit, 'It is more than the most it may take on in a month.'],
      ];
  return firstOf([[() => d.pending, DESK_SIGNED], [() => b.pending, DESK_CLOSING], ...checks]);
}
export function lockServicing(c: Catalog, s: GameState) {
  const q = c.config.servicing,
    month = s.meta.monthIndex,
    chosen = decisionsOf(s);
  for (const d of s.entityBooks?.servicing ?? []) {
    const b = authority(s, d),
      r = b.terms.route,
      partner = r.mode === 'partner',
      last = d.history.at(-1);
    const h = servicingRow(month),
      mode = chosen.modes.mortgageSales;
    const order = d.pending;
    delete d.pending;
    if (order?.policy) d.policy = order.policy;
    const policy = d.policy;
    h.beginning = last?.stock ?? 0;
    h.escrowOpen = last?.escrow ?? 0;
    h.insurance = last?.claim ?? 0;
    h.transfer = !!order?.transfer;
    const seats = 'producers' in r ? r.producers : 1;
    if (!d.seats && d.exit === undefined && b.status === 'effective' && !chosen.staffing.hiringFreeze) {
      if (partner) d.seats = seats;
      else {
        d.hire ??= month + c.config.staffing.hiring.staffMonths;
        if (month >= d.hire) {
          d.seats = seats;
          delete d.hire;
        }
      }
    }
    h.seats = d.seats;
    const ramp = 'rampMonths' in r ? Math.min(1, (month - d.paid) / r.rampMonths) : 1;
    const files = last?.files ?? 0;
    const trust = obligations(s, d.id, month);
    if (trust) h.trust = trust;
    const trustWork = trust?.stock ?? 0;
    const workload = (trustWork + (trust?.late ?? 0) * (q.delinquent / q.performing - 1)) / q.ticket +
      files * (1 + ((last?.late ?? 0) / (h.beginning || 1)) * (q.delinquent / q.performing - 1));
    h.capacity = Math.floor(d.seats * q.capacity * ramp);
    h.queue = Math.ceil(Math.max(0, workload - h.capacity));
    const funding =
      deskCash(c, s, d) - round(trustWork*q.reserve) -
      (partner ? round((files * q.outsourced) / 12) : fixed(q, seats, files + trustWork / q.ticket)) -
      round(d.cohorts.reduce((n, x) => n + (x.channel === 'external' ? 0 : x.par), 0) * q.reserve);
    const capital = s.bank.capital,
      group = s.organization.parent?.review;
    const delegated = mode === 'delegated';
    const halt = stopReason(s, d.id);
    if (b.status !== 'effective') h.reason = b.status;
    else if (halt !== null) h.reason = halt;
    else if (!d.seats) h.reason = 'Awaiting team';
    else if (
      !capital?.wellCapitalized ||
      capital.deNovoLeverageShortfall ||
      s.runs.player.months ||
      (group &&
        (group.restricted || group.plan.deficient || (!group.size.small && !group.capital.minimumMet)))
    )
      h.reason = 'Capital or run';
    else if (funding <= 0 || last?.unpaid) h.reason = 'Advance liquidity';
    else if (workload >= h.capacity * policy.utilization) h.reason = 'Capacity';
    else if (mode !== 'manual' && last && last.loss + last.writtenOff > last.fees + last.contractFees)
      h.reason = 'Prior credit losses';
    const room = (h.capacity * policy.utilization - workload) * q.ticket;
    h.room = h.reason
      ? 0
      : Math.max(
          0,
          Math.floor(
            Math.min(policy.limit, room, b.terms.line === 'servicingOffice' ? Infinity : funding / q.reserve),
          ),
        );
    h.retain = !!h.room && b.terms.line === 'servicing' && policy.retain && (!delegated || !last?.impairment);
    // A portable book supplies leads only. Only an owner's dated external
    // contract can bring subservicing work. No transfer of principal.
    if (order?.contract && h.room) {
      const portable =
        r.mode === 'liftout' && !d.portable
          ? round(q.ticket * r.portableClients * (1 - r.disputeRisk) * (1 - r.attrition))
          : 0;
      const leads =
        r.mode === 'liftout'
          ? Math.floor(q.ticket * h.capacity * (1 - r.attrition)) + portable
          : order.contract;
      h.admitted = Math.min(h.room, order.contract, leads);
      if (portable) d.portable = true;
      h.room -= h.admitted;
    }
    d.history.push(h);
    if (order || last?.reason !== h.reason || last.retain !== h.retain || mode !== 'manual')
      s.changes.push({
        month,
        area: 'mortgageSales',
        mode,
        kind: 'action',
        control: 'business.servicing.' + d.id,
        to: [
          h.transfer ? 'surrender' : h.retain ? 'retain' : 'release',
          h.reason || 'ready',
          h.room + ' cents available',
          h.admitted + ' contract cents',
        ].join(' / '),
        unit: 'text',
      });
  }
}

// Called before the HFS entry. The forward is unchanged. Replace only the
// embedded SRP on the signed product. No servicing fees on the delivery turn.
export function retainDelivery(c: Catalog, s: GameState) {
  const sales = s.bank.loans.sales,
    p = sales.execution?.product;
  if (p === undefined) return;
  const par = Number(sales.par[p]);
  const office = s.mortgages?.find((x) => x.history.at(-2)?.hfs);
  const prev = office?.history.at(-2);
  if (!par || !prev) return;
  const q = c.config.servicing;
  for (const d of s.entityBooks?.servicing ?? []) {
    const h = d.history.at(-1),
      b = authority(s, d);
    if (!h?.retain) continue;
    if (par > h.room) {
      h.reason = 'Delivery exceeds remaining capacity';
      continue;
    }
    if (c.loans[p]?.guarantee && (!b.terms.servicing?.government || prev.closingExecution !== 'ginnie')) {
      h.reason = 'Government servicing and issuer approval required';
      continue;
    }
    const x = newPool(
      c,
      h.month,
      p,
      prev.closingChannel,
      prev.closingExecution === 'ginnie',
      Number(sales.coupon[p]),
      par,
    );
    const { value, life } = strip(c, x, 0, s.rates.mortgage30y, s.rates.sofr);
    const capital = s.bank.capital;
    const srp = round(par * c.config.mortgage.srp);
    const floor = c.config.capital.pca.find((x) => x.category === 'wellCapitalized');
    const group = s.organization.parent?.review;
    const risk = value * c.config.capital.riskWeights.deferredTaxAssets;
    const minimum = c.config.capital.pca.find((x) => x.category === 'adequatelyCapitalized');
    const groupShort =
      group &&
      !group.size.small &&
      group.capital.cet1 - srp < (minimum?.cet1 ?? 1) * (group.capital.riskWeightedAssets + risk);
    if (
      groupShort ||
      !capital ||
      !floor?.cet1 ||
      !value ||
      deskCash(c, s, d) < srp + round(par * q.reserve) ||
      capital.cet1 - srp < floor.cet1 * (capital.riskWeightedAssets + risk) ||
      capital.tier1 - srp < (floor.tier1 ?? 1) * (capital.riskWeightedAssets + risk) ||
      capital.totalCapital - srp < (floor.total ?? 1) * (capital.riskWeightedAssets + risk)
    ) {
      h.reason = 'Delivery value, cash or capital';
      continue;
    }
    x.life = life;
    x.basis = x.right = x.value = h.initial = value;
    d.cohorts.push(x);
    h.added = par;
    h.room -= par;
    const sale = office?.history.at(-1);
    if (!sale) throw Error('Missing delivery');
    sale.msr = value;
    return { product: p, srp, value };
  }
}
export function postServicing(c: Catalog, s: GameState, phase: 'feesAndCustomers' | 'opex') {
  const q = c.config.servicing;
  let rights = 0,
    reserve = 0;
  for (const d of s.entityBooks?.servicing ?? []) {
    const b = authority(s, d),
      r = b.terms.route,
      sub = s.entityBooks?.children.find((x) => x.scope === d.id);
    const h = d.history.at(-1),
      last = d.history.at(-2);
    if (!h || !!sub !== (b.terms.line === 'servicingOffice')) throw Error('Missing servicing owner');
    const month = h.month;
    const entry = (dr: string, cr: string, n: number) => {
      if (!n) return;
      const dims = { line: 'business.' + d.id },
        a = cents(Math.abs(n));
      post(c.chart, (sub ?? s.bank).ledger, {
        period: month,
        phase,
        source: 'servicing.' + d.id,
        lines: [debit(n > 0 ? dr : cr, a, dims), credit(n > 0 ? cr : dr, a, dims)],
      });
    };
    const { cash, loanServicingFees: income, accruedExpenses: due } = c.roles;
    const asset = c.config.authority.books.investment;
    if (phase === 'feesAndCustomers') {
      if (h.admitted)
        d.cohorts.push(
          newPool(
            c,
            month,
            c.loans.findIndex((p) => p.id === 'res_1st_fixed30'),
            'external',
            false,
            s.rates.mortgage30y,
            h.admitted,
          ),
        );
      if (h.retain && !h.initial && h.reason) {
        s.changes.push({
          month,
          area: 'mortgageSales',
          mode: decisionsOf(s).modes.mortgageSales,
          kind: 'action',
          control: 'business.servicing.' + d.id,
          to: 'Released / ' + h.reason,
          unit: 'text',
        });
      }
      const stress = saleMarketOf(c, s.macro).stress;
      for (const x of d.cohorts) {
        if (x.month === month) {
          if (x.channel === 'external') h.external += x.par;
          x.escrow = round(x.par * q.escrow);
          h.escrowIn += x.escrow;
        } else collect(c, x, h, s.rates.mortgage30y, s.rates.sofr, stress, !!b.terms.servicing?.fairValue);
        h.stock += x.par;
        h.files += x.files;
        h.escrow += x.escrow;
        h.late += arrears(x);
        h.right += x.right;
        h.value += x.value;
        h.reserve += x.basis - x.right;
        h.life += x.right * x.life;
      }
      if (h.right) h.life /= h.right;
      d.cohorts = d.cohorts.filter((x) => x.par);
      if (h.advanced) d.due.push({ month: month + q.delay, amount: h.advanced });
      for (const a of d.due) {
        if (a.month === month) {
          h.writtenOff = round(a.amount * q.advanceLoss);
          h.recovered = a.amount - h.writtenOff;
        } else h.advances += a.amount;
      }
      d.due = d.due.filter((a) => a.month > month);
      entry(cash, income, h.fees + h.float + h.ancillary + h.contractFees);
      entry(asset, income, h.mark - h.amortization - h.impairment);
      entry(asset, cash, h.advanced + h.claim);
      entry(income, cash, h.loss);
      entry(cash, asset, h.recovered + h.insurance);
      entry(income, asset, h.writtenOff);
      rights += h.right;
      reserve += h.reserve;
      continue;
    }
    const files = last?.files ?? 0;
    if (r.mode === 'partner') {
      h.variable = round((files * q.outsourced) / 12);
      h.partner = round((h.fees + h.float + h.ancillary) * (1 - r.bankShare));
    }
    h.penalty = h.queue * q.overload;
    if (d.exit === month) h.exitCost = q.termination;
    if (h.transfer) h.exitCost += round(files * q.transfer);
    if (h.trust) h.exitCost += round((h.trust.transferring / q.ticket) * q.transfer);
    // The 11a remittance is later than payroll. Verify its close before release.
    const done = d.exit !== undefined && !h.stock && !h.claim && !h.advances && !h.trust;
    const payroll = r.mode === 'partner' ? 0 : h.seats * q.seat;
    const severance = done ? round(payroll * c.config.staffing.hiring.severanceMonths) : 0;
    if (done) d.seats = 0;
    const platform =
      r.mode === 'partner' || (d.exit !== undefined && d.exit < month && !h.seats) ? 0 : fixed(q, 0, files + (h.trust?.stock ?? 0) / q.ticket);
    h.cost = platform + payroll + severance + h.variable + h.partner + h.penalty + h.exitCost;
    const salary = c.config.opex.lines.find((l) => l.id === c.config.staffing.line)?.account;
    if (!salary) throw Error('Missing payroll account');
    const owing = h.cost + (last?.unpaid ?? 0);
    const paid = sub ? Math.max(0, Math.min(owing, deskCash(c, s, d) + (last?.unpaid ?? 0))) : owing;
    entry(salary, due, payroll + severance);
    entry(c.roles.amortizationExpense, due, h.cost - payroll - severance);
    entry(due, cash, paid);
    h.unpaid = owing - paid;
    if (
      h.added ||
      h.external ||
      h.transferred ||
      h.impairment ||
      h.loss ||
      h.unpaid ||
      h.queue ||
      (done && (last?.trust || last?.stock || last?.advances || last?.claim || last?.unpaid))
    ) {
      const message =
        'Servicing #' +
        d.id +
        ' added ' +
        (h.added + h.external) +
        ', transferred ' +
        h.transferred +
        ', advances ' +
        h.advances +
        ', impairment ' +
        h.impairment +
        ', unpaid ' +
        h.unpaid +
        ' cents' +
        (h.trust ? ', opening trust principal ' + h.trust.stock + ', advances ' + h.trust.advances + ' cents' : '') +
        (done && !h.unpaid ? ' / duties discharged' : '');
      s.businesses.events.push({ month, id: d.id, message });
      if (h.unpaid || h.loss || h.queue)
        s.alerts.push({ month, kind: 'organization', severity: 'amber', policy: message });
    }
  }
  if (phase === 'feesAndCustomers') {
    s.bank.msr = rights;
    s.bank.msrReserve = reserve;
  }
}
export function servicingNet(h: ServicingMonth) {
  return (
    h.fees +
    h.contractFees +
    h.float +
    h.ancillary +
    h.mark -
    h.amortization -
    h.impairment -
    h.loss -
    h.writtenOff
  );
}
