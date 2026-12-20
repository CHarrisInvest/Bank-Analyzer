import type { LeaseContract, equipmentConfig } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { pow } from '../core/dmath';

type Rules = typeof equipmentConfig;
export function payment(cost: number, residual: number, months: number, rate: number) {
  const factor = pow(1 + rate / 12, -months);
  return rate === 0 ? (cost - residual) / months : ((cost - residual * factor) * rate) / 12 / (1 - factor);
}
// The fee reduces net investment. Solve for the yield on the signed rents
// and final option, retaining the rounding difference for the last rent.
export function vintage(
  t: LeaseContract,
  month: number,
  tier: number,
  cost: number,
  coupon: number,
  fee: number,
  risk: number,
  severity: number,
) {
  const residual = round(cost * t.residual),
    rent = round(payment(cost, residual, t.months, coupon));
  let low = 0,
    high = 1;
  for (let i = 0; i < 48; i++) {
    const mid = (low + high) / 2;
    if (payment(cost - fee, residual, t.months, mid) > rent) high = mid;
    else low = mid;
  }
  return {
    month,
    tier,
    cost,
    coupon,
    fee,
    risk,
    severity,
    residual,
    rent,
    rate: low,
    remaining: t.months,
    investment: cost - fee,
    principal: cost,
    option: t.option,
    late: [0, 0, 0],
    arrears: [empty(), empty(), empty()],
    units: cost / t.ticket,
  };
}
export type Vintage = ReturnType<typeof vintage>;
export function flows() {
  return {
    principal: 0,
    interest: 0,
    rents: 0,
    early: 0,
    penalty: 0,
    purchase: 0,
    returned: 0,
    renewed: 0,
    missed: 0,
    cured: 0,
    modified: 0,
    chargeOff: 0,
    repo: 0,
    late: 0,
    acl: 0,
  };
}
export type LeaseFlows = ReturnType<typeof flows>;
// Each ageing bucket owns its share of the signed schedule, including
// unearned fees. Amortization of other machines cannot change those rights.
function empty() {
  return { basis: 0, fee: 0, residual: 0, rent: 0, units: 0, expired: false, returnOnCure: false };
}
type Slice = ReturnType<typeof empty>;
function join(a: Slice, b: Slice, sign = 1) {
  a.basis += sign * b.basis;
  a.fee += sign * b.fee;
  a.residual += sign * b.residual;
  a.rent += sign * b.rent;
  a.units = Math.max(0, a.units + sign * b.units);
  if (!a.basis) Object.assign(a, empty());
}
function take(a: Slice, amount: number) {
  if (!amount) return empty();
  const fraction = amount / a.basis;
  const part = {
    basis: amount,
    fee: round(a.fee * fraction),
    residual: round(a.residual * fraction),
    rent: round(a.rent * fraction),
    units: a.units * fraction,
    expired: a.expired,
    returnOnCure: a.returnOnCure,
  };
  join(a, part, -1);
  return part;
}
export function performing(x: Vintage) {
  const p = {
    basis: x.investment,
    fee: x.principal - x.investment,
    residual: x.residual,
    rent: x.rent,
    units: x.units,
    expired: false,
    returnOnCure: false,
  };
  for (const slice of x.arrears) join(p, slice, -1);
  return p;
}

// Current payments accrue on performing cost only. A late cure after the
// signed option date settles its own balloon. It cannot join an extension.
export function collectLease(
  q: Rules,
  x: Vintage,
  h: LeaseFlows,
  hazard: number,
  lgd: number,
  cpr: number,
  modify: boolean,
) {
  const p = performing(x);
  const [a = empty(), b = empty(), c = empty()] = x.arrears;
  const missed = take(
    p,
    x.remaining
      ? Math.min(p.basis, round((p.basis * hazard) / (1 - q.cure) / (modify ? 1 - q.modification : 1)))
      : 0,
  );
  h.missed += missed.basis;
  const cured = take(a, round(a.basis * q.cure));
  const changed = take(b, modify ? round(b.basis * q.modification) : 0);
  h.cured += cured.basis;
  h.modified += changed.basis;
  h.chargeOff += c.basis;
  h.repo += round(c.basis * (1 - lgd));
  for (const part of [cured, changed]) {
    if (!part.expired) join(p, part);
    else {
      h.principal += part.basis - part.residual;
      h.interest += part.fee;
      h.rents += part.basis - part.residual + part.fee;
      if (x.option === 'purchase' && !part.returnOnCure) h.purchase += part.residual;
      else h.returned += part.residual;
    }
  }
  x.arrears = [missed, a, b];
  x.late = x.arrears.map((v) => v.basis);
  const late = missed.basis + a.basis + b.basis;
  h.late += late;
  const early = take(p, x.remaining > 1 ? round(p.basis * cpr) : 0);
  h.early += early.basis;
  h.interest += early.fee;
  h.penalty += round((early.basis + early.fee) * q.penalty);
  const final = x.remaining <= 1;
  const earned = round((p.basis * x.rate) / 12);
  const principal = final
    ? p.basis - p.residual
    : Math.min(p.basis - p.residual, Math.max(0, p.rent - earned));
  const rent = principal + earned;
  const coupon = round(((p.basis + p.fee) * x.coupon) / 12);
  const fee = final ? p.fee : Math.min(p.fee, Math.max(0, earned - coupon));
  // Release any final cent difference in the contractual and book schedules.
  const adjustment = final ? fee + coupon - earned : 0;
  h.rents += rent + adjustment;
  h.interest += earned + adjustment;
  h.principal += principal;
  p.basis -= principal;
  p.fee -= fee;
  x.remaining = Math.max(0, x.remaining - 1);
  if (final) {
    for (const part of x.arrears)
      if (part.basis && !part.expired) {
        part.expired = true;
        part.returnOnCure = x.option !== 'purchase';
      }
    if (x.option === 'renew' && p.residual) {
      h.renewed += p.residual;
      x.option = 'purchase';
      x.remaining = q.extension;
      p.residual = 0;
      p.rent = round(payment(p.basis, 0, x.remaining, x.rate));
    } else {
      if (x.option === 'purchase') h.purchase += p.residual;
      else h.returned += p.residual;
      Object.assign(p, empty());
    }
  }
  const duration = (p.basis + p.residual) / 2;
  h.acl += Math.min(p.basis + late, round(lgd * (late + duration * (1 - pow(1 - hazard, x.remaining)))));
  for (const part of x.arrears) join(p, part);
  x.investment = p.basis;
  x.principal = p.basis + p.fee;
  x.units = p.units;
  x.residual = p.residual;
  x.rent = p.rent;
}

export function sellEquipment(basis: number, bid: number, q: Rules) {
  const proceeds = round(basis * bid * (1 - q.saleCost));
  return { proceeds, gain: proceeds - basis };
}
