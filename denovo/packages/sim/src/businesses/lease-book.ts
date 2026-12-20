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
const sum = (a: number[]) => a.reduce((v, x) => v + x, 0);

// Expected portions of one vintage. Delinquency is held at amortized
// cost without accrual. A cure rejoins the paying pool at today's basis.
// At maturity unpaid portions stay in workout until cured or repossessed.
export function collectLease(
  q: Rules,
  x: Vintage,
  h: LeaseFlows,
  hazard: number,
  lgd: number,
  cpr: number,
  modify: boolean,
) {
  const opening = x.investment;
  const [a = 0, b = 0, c = 0] = x.late;
  const cured = round(a * q.cure),
    modified = modify ? round(b * q.modification) : 0;
  const missed = x.remaining
    ? round(((opening - a - b - c) * hazard) / (1 - q.cure) / (modify ? 1 - q.modification : 1))
    : 0;
  x.late = [Math.min(opening - a - b - c, missed), a - cured, b - modified];
  h.missed += Number(x.late[0]);
  h.cured += cured;
  h.modified += modified;
  h.chargeOff += c;
  h.repo += round(c * (1 - lgd));
  const late = sum(x.late);
  h.late += late;
  const paying = opening - c - late;
  const early = x.remaining > 1 ? round(paying * cpr) : 0;
  const left = opening - c - early;
  // Extinguish exactly the share of the contractual amounts that left.
  const face = round((x.principal * left) / opening);
  const payoff = round((x.principal * early) / opening);
  h.early += early;
  h.interest += payoff - early;
  h.penalty += round(payoff * q.penalty);
  x.units *= left / opening;
  x.residual = Math.min(left, round((x.residual * left) / opening));
  x.rent = round((x.rent * left) / opening);
  x.investment = left;
  x.principal = face;
  if (!left) return;
  const active = left - late;
  const earned = round((active * x.rate) / 12);
  const due = round((x.residual * active) / left);
  const final = x.remaining <= 1;
  const extend = x.remaining === 1 && x.option === 'renew' && due > 0;
  const principal = final
    ? active - due
    : Math.min(active - due, Math.max(0, round((x.rent * active) / left) - earned));
  const rent = principal + earned;
  h.rents += rent;
  h.interest += earned;
  h.principal += principal;
  x.investment -= principal;
  x.principal = Math.max(
    x.investment,
    face - Math.max(0, rent - round((((face * active) / left) * x.coupon) / 12)),
  );
  x.remaining = Math.max(0, x.remaining - 1);
  if (final) {
    x.principal = x.investment;
    if (extend) {
      // Only the paying share renews. Arrears retain their workout clocks.
      // Scale rent to the full pool since every payment uses the active fraction.
      h.renewed += due;
      x.option = 'purchase';
      x.remaining = q.extension;
      x.residual = 0;
      x.rent = round(payment(x.investment, 0, x.remaining, x.rate));
    } else {
      if (x.option !== 'purchase') h.returned += due;
      else h.purchase += due;
      x.residual -= due;
      x.investment = x.principal = late;
      x.units *= late / left;
    }
  }
  // Remaining performing exposure uses the average of outstanding and
  // balloon, with a separate lifetime reserve on the delinquent slice.
  const duration = (x.investment - late + Math.min(x.residual, x.investment - late)) / 2;
  h.acl += Math.min(x.investment, round(lgd * (late + duration * (1 - pow(1 - hazard, x.remaining)))));
}

export function sellEquipment(basis: number, bid: number, q: Rules) {
  const proceeds = round(basis * bid * (1 - q.saleCost));
  return { proceeds, gain: proceeds - basis };
}
