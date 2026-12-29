import { interrupted } from '../shocks/interrupted';
import { technologyEffects } from '../game/technology';
import { leaseOrder, type LeaseOrder, type BusinessCase } from '@denovo/config';
import { debit, credit, post } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import type { LoanPlan } from '../bank/demand';
import { materialThreshold } from '../bank/material';
import { cents, roundHalfAway as round } from '../core/money';
import { monthlyHazard } from '../credit/losses';
import type { BookConditions } from '../credit/conditions';
import { probabilityAt } from '../credit/model';
import { decisionsOf } from '../game/month/parts';
import type { GameState } from '../game/state';
import type { ValidationResult } from '../game/decisions';
import { ANOTHER_MONTH, firstOf, NOT_FILLED_IN, refused } from './refusals';
import { deskCash } from './service';
import { collectLease, flows, performing, sellEquipment, vintage, type Vintage } from './lease-book';

const NO_LEASING = 'The bank has no leasing business set up.';
export const product = (c: Catalog) => c.loans.findIndex((x) => x.id === 'equipment_lease');
export function leaseRow(month: number) {
  return {
    month,
    ...flows(),
    mode: 'manual',
    reason: '',
    seats: 0,
    support: 0,
    capacity: 0,
    queue: 0,
    utilization: 0,
    portable: 0,
    applications: 0,
    approved: 0,
    awarded: 0,
    opened: 0,
    fees: 0,
    vendor: 0,
    commission: 0,
    disputed: 0,
    reviewed: 0,
    opening: 0,
    stock: 0, ...({} as {assigned?:number}),
    face: 0,
    residual: 0,
    files: 0,
    life: 0,
    proceeds: 0,
    gain: 0,
    provision: 0,
    recovered: 0,
    cost: 0,
    paid: 0,
    unpaid: 0,
    cash: 0,
    score: 1,
    media: 0,
    campaign: 0,
    successor: '',
  };
}
type Row = ReturnType<typeof leaseRow>;
export interface LeaseEvidence {
  assigned?:{month:number;tier:number;amount:number}[];
  month: number;
  signed: Pick<Vintage, 'month' | 'tier' | 'cost' | 'coupon' | 'fee' | 'risk' | 'severity'>[];
  shock: number;
  stress: number;
  modify: boolean;
}
export interface LeaseDesk {
  evidence: LeaseEvidence[];
  transfer?: LeaseOrder;
  id: number;
  paid: number;
  seats: number;
  hire?: number;
  exit?: number;
  completed?: number;
  pending?: LeaseOrder;
  policy: NonNullable<LeaseOrder['policy']>;
  portable: boolean;
  history: Row[];
  cohorts: Vintage[];
}
export function leaseDesk(id: number, paid: number): LeaseDesk {
  return {
    id,
    paid,
    seats: 0,
    policy: { utilization: 1, review: false, modify: true },
    portable: false,
    evidence: [],
    history: [],
    cohorts: [],
  };
}
function mandate(s: GameState, d: LeaseDesk) {
  const b = s.businesses.cases.find((x) => x.id === d.id);
  if (!b?.terms.lease) throw Error('Missing equipment mandate');
  return { b, t: b.terms.lease, r: b.terms.route };
}
/** Why an order for a leasing desk would not be taken; null where it would. The checks as they always stood: the first that fails says why. */
export function leaseBar(s: GameState, d: LeaseDesk, o: Pick<LeaseOrder, 'policy' | 'successor'>): string | null {
  const { b } = mandate(s, d), h = d.history.at(-1), over = d.completed !== undefined;
  return firstOf([
    [() => d.pending, LEASE_SIGNED],
    [() => b.pending, 'It is to be closed, handed over or started again this month, and takes no order beside that.'],
    [() => o.policy && b.status !== 'effective', over ? 'It has wound down for good.' : b.status === 'runoff' ? 'It is winding down, and signs no new leases on any terms.' : 'It is not at work, and its terms cannot be changed.'],
    [() => !o.policy && b.status !== 'runoff', 'Its leases are handed over only while it winds down. Close it first.'],
    [() => !o.policy && !h?.stock, 'It has no leases left to hand over.'],
    [() => !o.policy && h?.late && !o.successor?.acceptsArrears, 'Some leases are behind. The other company has to take those too.'],
    [() => !o.policy && h?.unpaid, 'It has not paid all of its bills.'],
    [() => !o.policy && h?.successor, 'Its leases are served by another company already.'],
  ]);
}
export const LEASE_SIGNED = 'An order of its own is signed this month already. Withdraw that one to give another.';
export function submitLease(s: GameState, order: LeaseOrder): ValidationResult | null {
  const parsed = leaseOrder.safeParse(order),
    books = s.entityBooks;
  const no = (why: string) => refused('lease', why);
  if (!parsed.success) return no(NOT_FILLED_IN);
  if (!books?.leases) return no(NO_LEASING);
  const o = parsed.data,
    d = books.leases.find((x) => x.id === o.id);
  if (!d) return no(NO_LEASING);
  const why = o.month !== s.meta.monthIndex ? ANOTHER_MONTH : leaseBar(s, d, o);
  if (why) return no(why);
  s.entityBooks = { ...books, leases: books.leases.map((x) => (x === d ? { ...x, pending: o } : x)) };
  return null;
}
export function withdrawn(s: GameState, b: BusinessCase) {
  const v = b.terms.lease?.vendor;
  return b.status !== 'runoff' && !!v && v.expires <= s.meta.monthIndex && b.effective !== null;
}
export function lockEquipment(c: Catalog, s: GameState) {
  const q = c.config.equipment,
    month = s.meta.monthIndex,
    chosen = decisionsOf(s);
  for (const d of s.entityBooks?.leases ?? []) {
    const { b, t, r } = mandate(s, d),
      prior = d.history.at(-1),
      h = leaseRow(month);
    const order = d.pending;
    if (order?.policy) d.policy = order.policy;
    if (order?.successor) d.transfer = order;
    h.successor = d.transfer?.successor?.name ?? '';
    delete d.pending;
    h.mode = chosen.modes.loanPricing;
    h.opening = prior?.stock ?? 0;
    const freeze = chosen.staffing.hiringFreeze;
    if (!d.seats && b.status === 'effective' && !freeze) {
      d.hire ??= month + (r.mode === 'partner' ? 0 : c.config.staffing.hiring.producerMonths);
      if (month >= d.hire) {
        d.seats = 'producers' in r ? r.producers : 1;
        delete d.hire;
      }
    }
    h.seats = d.seats;
    const capital = s.bank.capital,
      group = s.organization.parent?.review;
    const ramp = 'rampMonths' in r ? Math.min(1, (month - d.paid) / r.rampMonths) : 1;
    const limit =
      c.config.material.lendingLimit.shareOfCapital *
      (capital?.totalCapital ?? 0) *
      chosen.material.houseLimitShare;
    const material = t.ticket >= materialThreshold(c.config.material, capital?.totalCapital ?? 0);
    const load = prior?.files ?? 0;
    const automatic = h.mode !== 'manual';
    if (b.status !== 'effective') h.reason = b.status;
    else if (!d.seats) h.reason = 'Hiring';
    else if (
      !s.compliance.strength.length ||
      !s.compliance.strength.every((x) => x >= c.config.service.compliance)
    )
      h.reason = 'Oversight';
    else if (interrupted(s, d.id) || s.runs.player.months || prior?.unpaid) h.reason = 'Service interruption';
    else if (
      !capital?.wellCapitalized ||
      capital.deNovoLeverageShortfall ||
      t.ticket > limit ||
      (group &&
        (group.restricted || group.plan.deficient || (!group.size.small && !group.capital.minimumMet)))
    )
      h.reason = 'Capital or house limit';
    else if (material && !d.policy.review) h.reason = 'Material review required';
    else if (automatic && prior && prior.chargeOff > prior.interest) h.reason = 'Prior losses';
    else if (t.vendor && t.vendor.expires <= month) h.reason = 'Vendor withdrawn';
    const pace = automatic ? Math.min(d.policy.utilization, prior?.score ?? 1) : d.policy.utilization;
    const productivity = Number(technologyEffects(c, s.technology).lenders[Number(c.loanFamily[product(c)])]);
    if (!h.reason)
      h.capacity = Math.max(
        0,
        Math.floor((ramp * d.seats * productivity - load / q.support) * pace * q.files),
      );
    if (!h.reason && !h.capacity) h.reason = 'Capacity';
    if (h.capacity && r.mode === 'liftout' && !d.portable) {
      h.portable = round(r.portableClients * (1 - r.disputeRisk) * (1 - r.attrition));
      d.portable = true;
    }
    d.history.push(h);
    if (order || prior?.reason !== h.reason || automatic) {
      const message = 'Equipment ' + d.id + ' ' + (h.reason || h.capacity + ' slots') + ' ' + h.successor;
      s.changes.push({
        month,
        area: 'loanPricing',
        mode: order?.successor ? 'manual' : chosen.modes.loanPricing,
        kind: 'action',
        control: 'business.lease.' + d.id,
        to: message,
        unit: 'text',
      });
      if (order || prior?.reason !== h.reason) s.businesses.events.push({ month, id: d.id, message });
    }
  }
}

// A single product competes in the common market. Remove every awarded
// cent from the ordinary loan pipeline before any business books a file.
export function equipmentOffer(c: Catalog, s: GameState, offered: readonly boolean[]) {
  if (!s.entityBooks?.leases) return offered;
  const copy = offered.slice();
  copy[product(c)] = s.entityBooks.leases.some((d) => d.history.at(-1)?.capacity);
  return copy;
}
export function leaseIntake(c: Catalog, s: GameState, plan: LoanPlan, room: number, paidLeads: number) {
  const p = product(c),
    q = c.config.equipment,
    loan = c.loans[p];
  if (!loan) throw Error('Missing lease product');
  const desks = s.entityBooks?.leases ?? [];
  const remaining = Array.from({ length: c.tiers }, (_, tier) => {
    const row = p * c.tiers + tier,
      value = Number(plan.volume[row]);
    plan.volume[row] = 0;
    return value;
  });
  let used = 0;
  for (const d of desks) {
    const { t, b, r } = mandate(s, d),
      h = d.history.at(-1);
    if (!h?.capacity) continue;
    const sub = b.terms.line !== 'equipment',
      v = t.vendor;
    const cost = h.seats * q.producerCost + q.platform + q.supportCost;
    const cash = Math.max(0, deskCash(c, s, d) - cost);
    const share = Math.min(v?.share ?? 0, q.vendorLimit);
    // Use the existing indirect dealer risk assumption only for externally
    // arranged files. Bank-underwritten referrals keep their own tier risk.
    const channel =
      r.mode === 'partner'
        ? c.config.programs.partners.types.find((x) => x.id === 'autoDealers')?.risk.mean
        : 0;
    if (channel === undefined) throw Error('Missing indirect dealer risk');
    let budget = Math.floor(Math.min(cash, h.capacity * t.ticket, sub ? Infinity : room - used));
    const material = t.ticket >= materialThreshold(c.config.material, s.bank.capital?.totalCapital ?? 0);
    let leads = h.portable * t.ticket;
    for (const [tier, amount] of remaining.entries()) {
      const row = p * c.tiers + tier;
      const extra = Math.min(leads, Math.max(0, Number(plan.approved[row]) - amount));
      leads -= extra;
      const demand = amount + extra;
      h.applications += Number(plan.applications[row]);
      h.approved += Number(plan.approved[row]);
      h.awarded += demand;
      const disputed = round(demand * share * (v?.dispute ?? 0));
      h.disputed += disputed;
      const gross = Math.min(budget, Math.max(0, Math.floor(demand - disputed)));
      if (!gross) continue;
      budget -= gross;
      const fee = round(gross * loan.fees.upfront);
      h.opened += gross;
      h.fees += fee;
      const vendor = round((gross * share * (1 - (v?.dispute ?? 0))) / (1 - share * (v?.dispute ?? 0)));
      h.vendor += vendor;
      if (material) h.reviewed += gross;
      d.cohorts.push(
        vintage(
          t,
          h.month,
          tier,
          gross,
          Number(plan.coupon[row]),
          fee,
          Number(plan.risk[row]) + (channel * vendor) / gross,
          Number(plan.severity[row]),
        ),
      );
    }
    h.media = round(h.opened * Math.min(1, (paidLeads * 100) / Math.max(1, h.applications)));
    h.commission =
      round(h.vendor * q.vendorFee) + (r.mode === 'partner' ? round(h.fees * (1 - r.bankShare)) : 0);
    h.queue = Math.max(0, h.awarded - h.disputed - h.opened);
    h.utilization = h.opened / (t.ticket * h.capacity);
    if (!sub) used += h.opened;
    break;
  }
  return used;
}
// Replay the booked schedule from the signed origination and dated credit inputs.
export function settleSchedule(
  c: Catalog,
  cohorts: Vintage[],
  h: Row,
  prior: Row | undefined,
  observation: LeaseEvidence,
) {
  const p = product(c),
    m = c.credit,
    loan = c.loans[p],
    q = c.config.equipment;
  if (!loan || loan.prepayment.model !== 'constantCpr') throw Error('Invalid equipment terms');
  const { stress, shock, modify } = observation;
  const bid = Math.max(0, 1 - stress);
  const resale = bid + Math.min(2 * q.saleCost, Math.max(0, -shock) * q.saleCost) * bid;
  Object.assign(h, sellEquipment(prior?.returned ?? 0, resale, q));
  h.recovered = round((prior?.repo ?? 0) * Math.min(1, bid));
  for (const x of cohorts) {
    const age = Math.min(m.buckets - 1, Math.floor((h.month - x.month) / 3));
    const hazard = monthlyHazard(
      probabilityAt(
        Number(m.intercept[p * m.tiers + x.tier]) + x.risk + shock + Number(m.seasoning[p * m.buckets + age]),
      ),
    );
    const lgd = Math.min(1, loan.credit.lgd * x.severity);
    if (x.month < h.month) collectLease(q, x, h, hazard, lgd, monthlyHazard(loan.prepayment.cpr), modify);
    else h.acl += round(((x.investment + x.residual) / 2) * lgd * Math.min(1, hazard * x.remaining));
    h.files += x.units;
    h.life += x.investment * x.remaining;
    h.stock += x.investment;
    h.face += x.principal;
    h.residual += x.residual;
  }
  h.life = h.stock ? h.life / h.stock : 0;
  h.stock += h.returned;
  if(observation.assigned)assignEquipment(cohorts,h,observation.assigned);
  h.provision = h.acl - (prior?.acl ?? 0) + h.chargeOff - h.recovered;
}
export function leaseExpense(
  c: Catalog,
  d: LeaseDesk,
  t: NonNullable<BusinessCase['terms']['lease']>,
  h: Row,
) {
  const q = c.config.equipment;
  const servicing = round(
    q.service * h.files * (h.successor ? 1 + c.config.service.partnerCost : 1) +
      (q.collection * h.late) / t.ticket,
  );
  const exiting = d.exit === h.month;
  return (
    h.commission +
    servicing +
    round((q.review * h.reviewed) / t.ticket) +
    (h.seats + h.support ? q.platform : 0) +
    h.seats * q.producerCost +
    h.support * q.supportCost +
    (exiting ? q.exit + h.seats * q.producerCost * c.config.profit.leavingMonths : 0) +
    (d.transfer?.month === h.month ? q.exit : 0)
  );
}
export function serviceEquipment(c: Catalog, s: GameState, conditions: BookConditions) {
  const p = product(c),
    q = c.config.equipment,
    loan = c.loans[p],
    m = c.credit;
  if (!loan || loan.prepayment.model !== 'constantCpr') throw Error('Invalid equipment terms');
  const shock = Number(m.scale[p]) * Number(conditions.amplify[p]) * Number(conditions.cycle[p]);
  for (const d of s.entityBooks?.leases ?? []) {
    const h = d.history.at(-1),
      prior = d.history.at(-2);
    if (!h) throw Error('Missing lease lock');
    const { t } = mandate(s, d);
    const observation = {
      month: h.month,
      shock,
      stress: conditions.stress,
      modify: d.policy.modify,
      signed: d.cohorts
        .filter((x) => x.month === h.month)
        .map(({ month, tier, cost, coupon, fee, risk, severity }) => ({
          month,
          tier,
          cost,
          coupon,
          fee,
          risk,
          severity,
        })),
    };
    d.evidence.push(observation);
    settleSchedule(c, d.cohorts, h, prior, observation);
    d.cohorts = d.cohorts.filter((x) => x.investment);
    h.score = Math.max(0, 1 - (h.queue + h.disputed) / Math.max(1, h.awarded));
    h.support = h.successor ? 0 : Math.ceil(h.files / q.support);
    h.cost = leaseExpense(c, d, t, h);
    if (d.exit === h.month) d.seats = 0;
  }
}
/** What of a desk's leases pays, by vintage: the net investment, the residual in it, the rate it earns and the months left. */
export function payingLeases(d: LeaseDesk): NonNullable<GameState['bank']['loans']['equipment']>['positions'] {
  return d.cohorts.flatMap((x) => {
    const { basis: amount, residual } = performing(x);
    return amount ? [{ amount, rate: x.rate, months: Math.max(1, x.remaining), residual }] : [];
  });
}
export function postEquipment(c: Catalog, s: GameState, phase: 'feesAndCustomers' | 'opex') {
  const loan = c.loans[product(c)];
  if (!loan) throw Error('Missing lease');
  const { cash, allowance, provision, accruedExpenses } = c.roles;
  const { balance, interestIncome } = loan.ledger;
  let investment = 0,
    acl = 0,
    late = 0,
    feeBasis = 0;
  const positions: NonNullable<typeof s.bank.loans.equipment>['positions'] = [];
  for (const d of s.entityBooks?.leases ?? []) {
    const sub = s.entityBooks?.children.find((x) => x.scope === d.id);
    const h = d.history.at(-1),
      prior = d.history.at(-2);
    if (!h) throw Error('Missing lease lock');
    if (!sub) {
      investment += h.stock;
      acl += h.acl;
      feeBasis += h.face + h.returned - h.stock;
      for (const x of d.cohorts) {
        late += x.late[2] ?? 0;
      }
      positions.push(...payingLeases(d));
    }
    const entry = (dr: string, cr: string, n: number, source = 'equipment.' + d.id) => {
      if (!n) return;
      const dims = { line: 'business.' + d.id },
        a = cents(Math.abs(n));
      post(c.chart, (sub ?? s.bank).ledger, {
        period: h.month,
        phase,
        source,
        lines: [debit(n > 0 ? dr : cr, a, dims), credit(n > 0 ? cr : dr, a, dims)],
      });
      if (dr === cash) h.cash += n;
      if (cr === cash) h.cash -= n;
    };
    if (phase === 'feesAndCustomers') {
      entry(balance, cash, h.opened - h.fees, 'equipment.invest');
      entry(cash, balance, h.principal + h.early + h.purchase + (prior?.returned ?? 0), 'equipment.invest');
      entry(cash, interestIncome, h.interest + h.penalty);
      entry(cash, c.config.authority.books.pickup, h.gain, 'equipment.invest');
      entry(allowance, balance, h.chargeOff);
      entry(cash, allowance, h.recovered, 'equipment.invest');
      entry(provision, allowance, h.provision, 'equipment.provision');
    } else {
      const payroll =
        h.seats * c.config.equipment.producerCost * (d.exit === h.month ? 1 + c.config.profit.leavingMonths : 1) +
        h.support * c.config.equipment.supportCost;
      const salary = c.config.opex.lines.find((x) => x.id === c.config.staffing.line)?.account;
      if (!salary) throw Error('Missing payroll');
      const owing = h.cost + (prior?.unpaid ?? 0);
      h.paid = sub ? Math.max(0, Math.min(owing, deskCash(c, s, d) + (prior?.unpaid ?? 0))) : owing;
      h.unpaid = owing - h.paid;
      if (d.exit !== undefined && !h.stock && !h.repo && !h.unpaid && !h.cost) d.completed ??= h.month;
      entry(salary, accruedExpenses, payroll);
      entry(c.config.authority.books.expense, accruedExpenses, h.cost - payroll);
      entry(accruedExpenses, cash, h.paid);
    }
  }
  s.bank.loans.equipment = { investment, acl, late, positions, feeBasis };
}

// Assign only performing slices. The original signed terms and arrears
// remain immutable. Replay applies the same instruction after collection.
export function assignEquipment(cohorts:Vintage[],h:Row,assignments:NonNullable<LeaseEvidence['assigned']>){
 for(const a of assignments){
  const x=cohorts.find(x=>x.month===a.month&&x.tier===a.tier);
  if(!x)throw Error('Unknown equipment vintage');
  const v=performing(x);
  if(a.amount>v.basis)throw Error('Assigned lease arrears');
  const ratio=a.amount/v.basis,fee=round(v.fee*ratio),residual=round(v.residual*ratio);
  const acl=round(h.acl*(a.amount/h.stock));
  h.assigned=(h.assigned??0)+a.amount;
  h.acl-=acl;h.provision-=acl;
  h.stock-=a.amount;h.face-=a.amount+fee;h.residual-=residual;
  x.investment-=a.amount;x.principal-=a.amount+fee;x.residual-=residual;
  x.rent-=round(v.rent*ratio);x.units=Math.max(0,x.units-v.units*ratio);
 }
}
