/**
 * Catalog 20 (12 §3, §4.6; 9.P1 common contract): what the agent desk would earn, on stated
 * conditions. A read model for the break-even study: nothing here is drawn, posted or kept.
 *
 * The contribution is the line's own row (the piece kept, its interest, allowance and capital
 * stay with the loan product): the agent fee once on what is placed, the servicing fee on what
 * the participants still hold, less the desk's people, platform, administration and its share
 * of shared costs. A credit's parts are taken to be repaid in equal monthly steps over
 * `study.life`; `study.loss` of what is serviced stops paying each year and pays no servicing
 * fee. Stress (`study.stress`) halves the credits on offer and the panel's monthly room and
 * raises that loss in the same proportion. The other banks are taken to find every part worth its
 * face, so that the desk keeps its whole fee. In a game a loan made under the day's rate costs the
 * desk some or all of it, puts off some of the rest, and one further under is not led. `study.capital` is what the pieces kept need of the
 * bank's capital: it is shown and tested against the capital to spare, never charged to the desk.
 */
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import { leadTerms, mulDivFloor } from './syndication-book';

const PPM = 1_000_000;
/** The bank the desk would sit in. Cents; `house` is the bank's own limit as a share of the legal one, `shared` a month's allocated costs. */
export interface Resources {
  readonly capital: number;
  readonly house: number;
  readonly cash: number;
  readonly headroom: number;
  readonly shared: number;
  readonly setup: number;
}
/** One case: the credit asked for, the fee on what is placed, credits offered a year, seats, the hold out of the legal limit, and whether markets are strained. */
export interface Quote {
  readonly ticket: number;
  readonly fee: number;
  readonly credits: number;
  readonly staff: number;
  readonly hold: number;
  readonly stress: boolean;
  /** What the bank keeps of the agent fee where a partner arranges, as the desk's month divides it. Its own desk leaves it out. */
  readonly share?: number;
}

/**
 * The desk at one quote: each credit's terms, the yearly contribution at every pace from none
 * to what the team can carry, every change of sign along it, how far the pace on offer is from
 * breaking even, and the cumulative path from the setup cost through the ramp.
 */
export function study(c: Catalog, r: Resources, x: Quote) {
  const q = c.config.syndications, a = q.study, life = a.life;
  const factor = x.stress ? a.stress : 1;
  const legal = Math.max(0, Math.floor(r.capital * c.config.material.lendingLimit.shareOfCapital));
  const house = Math.floor(legal * r.house);
  const room = Math.min(q.panel.members * q.panel.ticket, Math.floor(q.panel.monthly * factor));
  const terms = leadTerms(x.ticket, { legal, house, hold: x.hold, skin: q.skin, room, slots: 1 });
  const retained = terms.led ? terms.retained : 0, placed = terms.led ? terms.placed : 0;
  const lossRate = a.loss / factor, servicing = c.config.sales.participations.servicingFee;
  const fee = round(placed * x.fee), agency = fee - round(fee * (1 - (x.share ?? 1)));
  // What the participants and the bank hold of one credit at each age, and the servicing fee of each month of its life.
  const others = (age: number) => mulDivFloor(placed, Math.max(0, life - age), life);
  const kept = (age: number) => mulDivFloor(retained, Math.max(0, life - age), life);
  // In whole numbers, the rates read to the millionth: half the two month-ends, a twelfth of the yearly fee, on the share still paying. A float product can land a cent from this at an exact half cent.
  const feePpm = BigInt(Math.round(servicing * PPM)), lossPpm = BigInt(Math.round(lossRate * PPM)), year = 12n * BigInt(PPM);
  const schedule = Array.from({ length: life }, (_, i) => {
    const paying = year - lossPpm * BigInt(i + 1);
    if (paying <= 0n) return 0;
    const top = BigInt(others(i) + others(i + 1)) * feePpm * paying, bottom = 24n * BigInt(PPM) * year;
    return Number((2n * top + bottom) / (2n * bottom));
  });
  const skim = schedule.reduce((n, v) => n + v, 0);
  const unit = agency + skim;
  const fixed = (credits: number) => x.staff * q.staff + q.platform + r.shared + q.administer * credits + q.step * Math.floor(credits / q.span);
  // Credits a year: what the team can lead, what it can administer at once, what the panel takes whole, and what is on offer.
  const bounds = {
    leading: 12 * x.staff * q.capacity,
    span: Math.floor((x.staff * q.span * 12) / life),
    panel: terms.led ? 12 * Math.floor(room / placed) : 0,
    demand: Math.floor(x.credits * factor),
  };
  const physical = Math.min(bounds.leading, bounds.span);
  const available = Math.min(...Object.values(bounds));
  const binding = Object.entries(bounds).filter(([, v]) => v === available).map(([k]) => k);
  const curve = Array.from({ length: physical + 1 }, (_, count) => {
    const outstanding = Math.ceil((count * life) / 12);
    return { count, placed: count * placed, outstanding, annual: count * unit - 12 * fixed(outstanding), attainable: count <= available };
  });
  const crossings = curve.flatMap((to, i) => {
    const from = curve[i - 1];
    return from && from.annual >= 0 !== to.annual >= 0 ? [{ from, to, distance: to.count - available }] : [];
  });
  const first = curve.find((row) => row.annual >= 0) ?? null;
  const at = curve[available];
  let cumulative = -r.setup, trough = cumulative, lastLoss = 0, capitalNeed = 0, paced = 0, led = 0, losses = 0;
  const weight = Number(c.loanRiskWeight[c.loans.findIndex((l) => l.id === q.products[0])]);
  const starts: number[] = [];
  for (let m = 1; m <= a.horizon; m++) {
    // The pace on offer is reached in equal steps over the ramp; credits come whole.
    paced += Math.min(a.ramp, m);
    const target = Math.floor((available * paced) / (12 * a.ramp)), add = target - led;
    led = target;
    let credits = 0, servicingFees = 0, pieces = add * retained;
    for (let age = 1; age <= life; age++) {
      const n = starts[m - 1 - age] ?? 0;
      if (!n) continue;
      credits += n;
      servicingFees += n * (schedule[age - 1] as number);
      pieces += n * kept(age);
    }
    const income = add * agency + servicingFees - fixed(credits);
    if (income < 0) losses -= income;
    cumulative += income;
    trough = Math.min(trough, cumulative);
    if (cumulative < 0) lastLoss = m;
    capitalNeed = Math.max(capitalNeed, Math.ceil(pieces * weight * a.capital));
    starts.push(add);
  }
  const peak = -trough, cashGap = Math.max(0, peak - r.cash), capitalGap = Math.max(0, capitalNeed - r.headroom);
  const sustained = lastLoss < a.horizon && !!at && at.annual > 0 ? lastLoss + 1 : null;
  return {
    x, legal, house, room, terms, retained, placed, fee, skim, unit, schedule, bounds, physical, available, binding, curve, crossings,
    first: first?.count ?? null, breakEven: first ? first.placed : null, distance: first ? first.count - available : null,
    atOffer: at?.annual ?? null, led, losses, trough, cumulative, peak, capitalNeed, cashGap, capitalGap, sustained,
    funded: cashGap || capitalGap ? null : sustained,
  };
}
export type Study = ReturnType<typeof study>;

/** Where a study's break-even stands against the bands frozen in config: dollars placed a year, and months to recover setup and ramp. */
export function againstBands(c: Catalog, z: Pick<Study, 'breakEven' | 'sustained'>) {
  const { annual, months } = c.config.syndications.bands;
  const within = (v: number | null, [low, high]: readonly [number, number]) => (v === null ? null : v < low ? 'below' : v > high ? 'above' : 'within');
  return { annual: within(z.breakEven, annual), months: within(z.sustained, months) };
}
