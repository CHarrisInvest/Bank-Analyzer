import type { ServicingCohort, ServicingMonth, Servicer, BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { cohortCpr, cprOf } from '../bank/prepayment';
import { balanceLeft } from '../credit/model';
import { pow } from '../core/dmath';
import { roundHalfAway as round } from '../core/money';
import { indication } from './economics';
import { allocate, unpack } from './profit';
import type { GameState } from '../game/state';
import { exposure } from './powers';

type Params = Catalog['config']['servicing'];
export function loanCost(q: Params, files: number, late: number) {
  return round((files * ((1 - late) * q.performing + late * q.delinquent)) / 12);
}
export function speed(c: Catalog, x: ServicingCohort, market: number, age: number, left: number) {
  const response = c.loanPrepayResponse[x.product],
    base = Number(c.loanSmm[x.product]);
  return response
    ? 1 -
        pow(
          1 -
            cohortCpr(response, c.config.prepayment.highestCpr, cprOf(base), x.coupon - market, age, left, 1),
          1 / 12,
        )
    : base;
}
// A market participant buys the net strip, not the lender's platform.
// Project the surviving file count separately from scheduled principal.
export function strip(c: Catalog, x: ServicingCohort, age: number, market: number, overnight: number) {
  const q = c.config.servicing,
    term = Number(c.loanTermMonths[x.product]);
  const rate = x.ginnie ? q.ginnie : q.conventional;
  const late = Math.max(q.arrears, arrears(x) / (x.par || 1));
  const unit = q.ancillary - (1 - late) * q.performing - late * q.delinquent;
  const net =
    rate * (1 - late) +
    q.escrow * Math.max(0, overnight) * q.floatShare -
    late * (x.coupon + q.escrow) * (q.advanceLoss + (q.delay * Math.max(0, overnight)) / 12);
  let pv = 0,
    weight = 0,
    flow = 0,
    first = 0,
    df = 1,
    files = x.files,
    par = x.par;
  let scheduled = balanceLeft(x.coupon, term - age, term);
  for (let i = 1; i <= term - age && par >= 1; i++) {
    df /= 1 + q.discount / 12;
    const cash = (par * net + files * unit) / 12;
    if (i === 1) first = Math.max(0, cash);
    flow += Math.max(0, cash);
    pv += cash * df;
    weight += i * cash * df;
    const stay = 1 - speed(c, x, market, age + i, par / (x.original * scheduled));
    const next = balanceLeft(x.coupon, term - age - i, term);
    par *= (stay * next) / scheduled;
    scheduled = next;
    files *= stay;
  }
  return {
    value: Math.max(0, round(pv)),
    life: pv > 0 ? Math.max(1, weight / pv) : 0,
    share: flow ? first / flow : 1,
  };
}
export const arrears = (x: ServicingCohort) => x.miss + x.trouble + x.sixty + x.ninety;
export function newPool(
  c: Catalog,
  month: number,
  product: number,
  channel: ServicingCohort['channel'],
  ginnie: boolean,
  coupon: number,
  par: number,
): ServicingCohort {
  return {
    month,
    product,
    channel,
    ginnie,
    coupon,
    original: par,
    par,
    files: par / c.config.servicing.ticket,
    miss: 0,
    trouble: 0,
    sixty: 0,
    ninety: 0,
    basis: 0,
    right: 0,
    value: 0,
    life: 0,
    escrow: 0,
  };
}
// Credit migrations use the same conditional rolls as the loan grid.
// The investor owns ordinary principal losses. Ginnie default triggers
// one purchase in lieu of investor liquidation.
export function collect(
  c: Catalog,
  x: ServicingCohort,
  h: ServicingMonth,
  market: number,
  overnight: number,
  stress: number,
  fair: boolean,
) {
  const q = c.config.servicing,
    p = x.product,
    term = Number(c.loanTermMonths[p]),
    age = h.month - x.month;
  const before = x.par,
    late = arrears(x),
    paying = before - late,
    external = x.channel === 'external';
  const risk = c.loans[p]?.credit;
  if (!risk || age < 1 || age > term) throw Error('Invalid servicing term');
  const previous = balanceLeft(x.coupon, term - age + 1, term);
  const scheduled = round(paying * (1 - balanceLeft(x.coupon, term - age, term) / previous));
  const prepaid = round((paying - scheduled) * speed(c, x, market, age, before / (x.original * previous)));
  // Apply the issuer's one-time early delinquency proxy only to surviving
  // current principal. Subsequent defaults belong to different balances.
  const early =
    x.ginnie && age === c.config.mortgage.buyoutDelay
      ? Math.min(
          paying - scheduled - prepaid,
          round(x.original * Math.min(1, c.config.mortgage.delinquency * stress)),
        )
      : 0;
  const left = paying - scheduled - prepaid - early;
  const a = c.credit;
  const hazard = 1 - pow(1 - Math.min(1, (risk.ttcNco * stress) / risk.lgd), 1 / 12);
  const trouble = Math.min(left, round((left * hazard) / Number(a.reaches[p])));
  const missed = round((left - trouble) * Number(a.late[p]));
  const cure30 = round(x.miss * Number(a.lateCure[p]));
  const cure60 = round(x.sixty * Number(a.cure60[p]));
  const cure90 = round(x.ninety * Number(a.cure90[p]));
  const roll = Math.min(x.sixty - cure60, round(x.sixty * Number(a.roll60[p])));
  const defaults = Math.min(x.ninety - cure90, round(x.ninety * Number(a.roll90[p])));
  // A loan late as the month opens pays nothing in it. What it has missed, principal times months, moves with it by stage: one that catches up
  // pays all of it, one that defaults never does.
  const portion = (n: number, part: number, whole: number) => (part ? round((n * part) / whole) : 0);
  const old = x.missed ?? [0, 0, 0, 0];
  let miss = old[0] + x.miss,
    sixty = old[2] + x.sixty,
    ninety = old[3] + x.ninety;
  const paid30 = portion(miss, cure30, x.miss),
    paid60 = portion(sixty, cure60, x.sixty),
    paid90 = portion(ninety, cure90, x.ninety);
  miss -= paid30;
  sixty -= paid60;
  ninety -= paid90;
  const rolled = portion(sixty, roll, x.sixty - cure60);
  sixty += old[1] + x.trouble - rolled;
  ninety += rolled - portion(ninety, defaults, x.ninety - cure90);
  let caught = paid30 + paid60 + paid90;
  x.ninety += roll - cure90 - defaults;
  x.sixty += x.trouble - roll - cure60;
  x.miss += missed - cure30;
  x.trouble = trouble;
  h.entered += trouble + missed;
  h.cured += cure30 + cure60 + cure90;
  h.defaults += defaults + early;
  x.par -= scheduled + prepaid + defaults + early;
  const balloon = age === term ? x.par : 0;
  x.par -= balloon;
  // What is paid off at maturity pays what it missed too.
  if (balloon) caught += miss + sixty + ninety;
  if (x.par && miss + sixty + ninety) x.missed = [miss, 0, sixty, ninety];
  else delete x.missed;
  h.scheduled += scheduled + balloon;
  h.prepaid += prepaid;
  const bought = x.ginnie ? defaults + early : 0;
  h.buyout += bought;
  h.liquidated += defaults + early - bought;
  if (bought) {
    const collateral = round(bought * c.config.mortgage.recovery);
    const claim = collateral + round((bought - collateral) * (c.loans[p]?.guarantee?.share ?? 0));
    h.claim += claim;
    h.loss += bought - claim;
  }
  const fee = round((paying * (x.ginnie ? q.ginnie : q.conventional)) / 12);
  const interest = round((paying * x.coupon) / 12);
  const collected = scheduled + prepaid + balloon + interest;
  const advance = external ? 0 : round((late * (x.coupon + q.escrow)) / 12);
  // The investors were advanced their part month by month (`advance`), so only the fee is new to the servicer. Loans another party services
  // for a fee per file have had no advance: all their interest goes on to the investors.
  const back = round((caught * (external ? x.coupon : x.ginnie ? q.ginnie : q.conventional)) / 12);
  h.collections += collected + back;
  h.advanced += advance;
  h.remitted += collected + advance - (external ? -back : fee);
  if (external) h.contractFees += round((x.files * q.subfee) / 12);
  else {
    h.fees += fee + back;
    h.ancillary += round((x.files * (1 - late / before) * q.ancillary) / 12);
    h.float += round((x.escrow * Math.max(0, overnight) * q.floatShare) / 12);
  }
  h.variable += loanCost(q, x.files, late / before);
  const next = round(x.par * q.escrow);
  const receipts = round((paying * q.escrow) / 12);
  h.escrowIn += receipts;
  h.escrowOut += x.escrow + receipts - next;
  x.escrow = next;
  x.files *= x.par ? x.par / (before - scheduled) : 0;
  if (!x.par) x.miss = x.trouble = x.sixty = x.ninety = 0;
  if (h.transfer) {
    h.transferred += x.par;
    h.escrowOut += x.escrow;
    x.escrow = x.par = x.files = x.miss = x.trouble = x.sixty = x.ninety = 0;
    delete x.missed;
  }
  if (external) return;
  const prior = x.right,
    allowance = x.basis - prior;
  const { value, life, share } = strip(c, x, age, market, overnight);
  x.value = value;
  x.life = life;
  if (fair) {
    h.mark += value - prior;
    x.basis = x.right = value;
  } else {
    const amort = x.par ? round(x.basis * share) : x.basis;
    h.amortization += amort;
    x.basis -= amort;
    x.right = Math.min(x.basis, value);
    h.impairment += x.basis - x.right - allowance;
  }
}

export function fixed(q: Params, seats: number, files: number) {
  return q.platform + seats * q.seat + (files > q.threshold ? q.step : 0);
}
export function servicingQuote(q: Params, b?: BusinessCase, d?: Servicer, shared = q.shared) {
  const r = b?.terms.route,
    partner = r?.mode === 'partner';
  const seats = r && 'producers' in r ? r.producers : 2;
  const setup = r ? exposure(r) : q.setup;
  const ramp = r && 'rampMonths' in r ? r.rampMonths : q.ramp;
  const h = d?.history.at(-1);
  return q.prices.flatMap((price) =>
    [false, true].map((stress) => {
      const late = stress ? q.stress : q.arrears;
      const capacity = Math.floor((q.capacity * seats) / (stress ? 2 : 1));
      const net = (files: number) => {
        const gross = round(
          (files *
            (b?.terms.line === 'servicingOffice' ? q.subfee : q.ticket * price * (1 - late) + q.ancillary)) /
            12,
        );
        const operating = partner
          ? round(gross * (1 - r.bankShare) + (files * q.outsourced) / 12)
          : fixed(q, seats, files) + loanCost(q, files, late);
        return (
          gross -
          operating -
          shared -
          (b?.terms.line === 'servicingOffice' ? 0 : round((files * q.funding) / 12))
        );
      };
      const crossings = [];
      let before = net(0);
      for (let n = 1; n <= capacity; n++) {
        const after = net(n);
        if (before < 0 !== after < 0) crossings.push({ n, before, after });
        before = after;
      }
      const cases = [0.25, 0.5, 1].map((share) => {
        const files = Math.floor(capacity * share);
        let cumulative = -setup,
          payback = null;
        for (let i = 1; i <= q.horizon; i++) {
          cumulative += net(Math.floor(files * Math.min(1, i / ramp)));
          if (cumulative >= 0) {
            payback = i;
            break;
          }
        }
        return { files, contribution: net(files), payback };
      });
      const current = Math.round(h?.files ?? 0);
      return {
        price,
        stress,
        capacity,
        crossings,
        cases,
        current,
        distance: crossings[0] ? crossings[0].n - current : null,
      };
    }),
  );
}

export function servicingEconomics(c: Catalog, s: GameState, b: BusinessCase, d?: Servicer) {
  const history = d?.history.slice(-12) ?? [],
    h = history.at(-1);
  const facts = history.flatMap((x) => {
    const a = s.management.history[x.month];
    return a
      ? allocate(unpack(c, a), a.method).filter((f) => f.entity > 0 && f.product === 'business.' + b.id)
      : [];
  });
  const annual = 12 / Math.max(1, history.filter((x) => s.management.history[x.month]).length);
  const revenue = round(annual * facts.reduce((n, f) => n + f.noninterestIncome, 0));
  const profit = round(annual * facts.reduce((n, f) => n + f.pretax, 0));
  const quality = h?.stock ? 1 - h.late / h.stock : 0,
    first = history[0]?.stock;
  const estimate = (stress: boolean) =>
    indication(c.config.profit, revenue, profit, quality, first && h ? h.stock / first - 1 : 0, stress);
  const latest = facts.at(-1);
  return {
    basis:
      'Annualized posted fees net of marks and direct and allocated costs. Indications require a buyer. Transfer is surrender at zero price.',
    indication: estimate(false),
    adverse: estimate(true),
    offer: b.offer ?? null,
    proceeds: 0,
    curves: servicingQuote(c.config.servicing, b, d, latest ? latest.allocated + latest.overhead : undefined),
  };
}
