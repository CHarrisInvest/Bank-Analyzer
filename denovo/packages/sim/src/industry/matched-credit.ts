/** The month's credit on every matched right but a primary (07 §§7–9,
 * 14 §4.5). Nothing is drawn and nothing is written. The loans go on
 * losing what the book they left would have lost on them: the same model,
 * economy and seller's record, loss taken the same way.
 *
 * No stages are saved on a right. Only paying loans are sold, so what is
 * behind is worked out again each month: what has fallen behind since the
 * sale, at each age the loans have been and in the economy of the time,
 * read off its history. The factor lenders share beyond the drivers has no
 * history, nor have a seller's record and area: those stand as they do now.
 */
import type { AllowanceBasis } from '../bank/loan-book';
import type { Catalog } from '../bank/catalog';
import type { MarketRates } from '../bank/market-rates';
import { benchmarkRate } from '../bank/market-rates';
import type { MatchedCredit } from '../bank/matched-book';
import { ageMonth, titleMonth, type TitleRate } from '../bank/title-rates';
import { mulDivFloor } from '../businesses/syndication-book';
import { exp, log, pow } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { addLifetimeLosses, createAllowanceWork } from '../credit/allowance';
import { createBookConditions, createDrivers, cycleOf, nationalDrivers, ordinaryConditions, SERIES, stressOf, type BookConditions, type SeriesSource } from '../credit/conditions';
import { createLossRates, lossRates } from '../credit/losses';
import { balanceLeft, COLLATERAL_AT, type CreditModel } from '../credit/model';
import { createLoanGrid, LATE, LATE_SLOTS, type BucketScheme } from '../kernels/loan-grid';
import { scheduledPrincipalShare } from '../kernels/loan-kernels';
import type { CreditConcentration, IndustryCreditEnv } from './credit';
import { marketBook, successor, type LoanLot } from './loan-market';
import { matchedBalances, soldAs, type MatchedLoan, type MatchedMonth } from './matched-loans';
import { monthlyPrepayment, TIER_SETS, type IndustryModel } from './model';
import { bookIndex, bookReference, floatingShareOf, titledBooks, type IndustryState, type PastRates } from './state';

const DAY_COUNT_BASIS = 365;
/** Precision of the stages rebuilt each month, not a judgment on credit. */
const FORGOTTEN = 1 / 1000;

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid matched credit');
}

export interface MatchedCreditEnv {
  readonly month: number;
  readonly daysInMonth: number;
  /** at(0) is the month in hand. A rate is read back to the close before the sale. */
  readonly past: PastRates;
  /** Exactly what the ordinary credit pass is given. */
  readonly credit?: IndustryCreditEnv;
  /** On the player's model. Required once the player has sold loans to a bank. */
  readonly player?: BookConditions;
}

type Loans = { readonly loan: MatchedLoan };
type Closing = { readonly issued: readonly { readonly loans: readonly MatchedLoan[] }[]; readonly serviced: readonly Loans[] };
export interface MatchedCreditPass {
  readonly receipts: MatchedMonth[];
  /** After settle, on its result. ACL is on the closing balance. */
  assess(closing: Closing, player: { readonly conditions: BookConditions; readonly basis: AllowanceBasis }): MatchedCredit[];
}

/** One credit model read at the average age of each cohort, in this
 * month's economy. As credit.ts reads the banks' books. */
function createReference(credit: CreditModel, ages: readonly number[], scheme: BucketScheme) {
  const { products: P, tiers: T, buckets: K } = credit;
  const shape = createLoanGrid({ banks: 1, products: P, tiers: T, scheme, quantized: false });
  check(shape.buckets === K && ages.length === K);
  const grid = { ...shape, value: new Float32Array(shape.cells), risk: new Float32Array(shape.cells), severity: new Float32Array(shape.cells).fill(1) };
  grid.balance.fill(1);
  grid.coupon.fill(credit.config.referenceCoupon);
  const term = (p: number, k: number) => Math.max(1, Number(credit.amortMonths[p]) - Number(ages[k]));
  for (let i = 0; i < shape.cells; i++) {
    const p = Math.floor(i / (T * K));
    grid.remTerm[i] = term(p, i % K);
    if (grid.amort) grid.amort[i] = Number(credit.amortMonths[p]);
  }

  function series(p: number) {
    const index = Number(credit.collateral[p]);
    if (index < 0) return -1;
    if (index === COLLATERAL_AT.housePrices) return SERIES.housePrices;
    if (index === COLLATERAL_AT.vehiclePrices) return SERIES.vehiclePrices;
    if (index === COLLATERAL_AT.farmPrices) return SERIES.farmPrices;
    const type = Number(credit.propertyType[p]);
    return type >= 0 && type < credit.propertyTypes.length ? SERIES.property + 1 + type : SERIES.property;
  }

  function grown(source: SeriesSource, at: number, from: number, age: number, reach: number, trend: number) {
    const back = Math.min(age, reach);
    const then = source.value(at, back), now = source.value(at, from);
    return (then > 0 && now > 0 ? now / then : 1) * (age > back ? pow(1 + trend, age - back) : 1);
  }

  /** What prices did over a loan's life against their ordinary pace. */
  function against(env: IndustryCreditEnv, played: number, p: number, age: number) {
    const at = series(p), { source } = env;
    if (at < 0 || !source) return 1;
    const trend = Number(credit.trend[p]), reach = env.historyMonths ?? 0;
    const moved = at > SERIES.property && age > played
      ? grown(source, at, 0, played, reach, trend) * grown(source, SERIES.property, Math.min(played, reach), age, reach, trend)
      : grown(source, at, 0, age, reach, trend);
    return moved / pow(1 + trend, age);
  }

  function read(env: IndustryCreditEnv, played: number, conditions: BookConditions, start: BookConditions | null) {
    const value = new Float32Array(shape.cells);
    for (let p = 0; p < P; p++) for (let k = 0; k < K; k++) {
      const left = balanceLeft(credit.config.referenceCoupon, term(p, k), Number(credit.amortMonths[p]));
      const worth = Number(credit.collateral[p]) < 0 ? 1
        : Number(credit.ordinaryCover[p * K + k]) * left * against(env, played, p, Number(ages[k]));
      for (let t = 0; t < T; t++) value[(p * T + t) * K + k] = worth;
    }
    grid.value.set(value);
    const now = createLossRates(grid), before = start ? createLossRates(grid) : now;
    lossRates(credit, grid, 0, conditions, now);
    if (start) lossRates(credit, grid, 0, start, before);
    return { hazard: now.hazard, loss: now.loss, before: before.hazard };
  }

  /** The month's rates `ago` months back, and the hazard of the `start`'s
   * economy on the same collateral. Without a history, today's. */
  function history(env: IndustryCreditEnv, played: number, conditions: BookConditions, start: BookConditions | null) {
    const { source, historyMonths = 0 } = env, now = read(env, played, conditions, start);
    const rows = [now];
    const today = source && nationalDrivers(credit, source, createDrivers(credit));
    const beyond = today && Array.from(conditions.cycle, (x, p) => x - cycleOf(credit, p, today));
    return (ago: number) => {
      if (!source || !beyond) return now;
      const back = Math.min(ago, historyMonths);
      let row = rows[back];
      if (!row) {
        const then: SeriesSource = { value: (series, months) => source.value(series, Math.min(historyMonths, months + back)) };
        const drivers = nationalDrivers(credit, then, createDrivers(credit));
        const past = { ...conditions, stress: stressOf(credit, drivers), cycle: Float64Array.from(beyond, (x, p) => x + cycleOf(credit, p, drivers)) };
        row = rows[back] = read({ source: then, historyMonths: historyMonths - back }, Math.max(0, played - back), past, start);
      }
      return row;
    };
  }

  return { history, against };
}

/** Life of a right since its sale, on one dollar of its loans. */
interface Path {
  readonly credit: CreditModel;
  readonly product: number;
  readonly coupon: number;
  readonly smm: number;
  /** A paying loan's chance of coming to a charge-off, by month. */
  readonly defaults: ArrayLike<number>;
  readonly loss: number;
  /** A bank's filed yield is over all its loans, those behind included,
   * so they all pay down and earn. A player's coupon is the contract's:
   * only what is paying does, and arrears are caught up on a cure. */
  readonly filed: boolean;
}

/** Months until all but a thousandth of what enters a stage has left it. */
const memory = (...left: number[]) => {
  const slowest = Math.max(...left);
  return slowest > 0 && slowest < 1 ? Math.max(1, Math.ceil(log(FORGOTTEN) / log(slowest))) : slowest <= 0 ? 1 : Infinity;
};
/** How far back this month's charge-offs reach. Older months count as the oldest of these. */
const lagOf = (m: CreditModel, p: number) => 2 + memory(1 - Number(m.roll90[p]) - Number(m.cure90[p]), 1 - Number(m.roll60[p]) - Number(m.cure60[p]));

/** What was behind before this has left every stage. */
const reachOf = (m: CreditModel, p: number) => Math.max(lagOf(m, p), memory(1 - Number(m.liquidationRate[p]), 1 - Number(m.lateCure[p])));

/** `terms` holds the months left as each month since the sale opened. The
 * stages move in the order of credit.ts, on shares of the last month's
 * opening balance. `stage` is how far behind they were when sold. */
function follow(x: Path, terms: Float64Array, stage?: number) {
  const { credit: m, product: p, filed } = x;
  let [missed, troubled, days60, days90, liquidation] = [LATE.missed, LATE.troubled, LATE.days60, LATE.days90, LATE.liquidation].map(at => Number(at === stage)) as [number, number, number, number, number];
  const { [p]: reaches = 1 } = m.reaches, { [p]: lateShare = 0 } = m.late, { [p]: lateCure = 0 } = m.lateCure;
  const { [p]: roll60 = 0 } = m.roll60, { [p]: cure60 = 0 } = m.cure60, { [p]: roll90 = 0 } = m.roll90, { [p]: cure90 = 0 } = m.cure90;
  const { [p]: selling = 0 } = m.liquidationRate;
  // What each stage has missed, in months of a dollar's interest: it moves with its loans, and is all paid on a cure. Sold while behind, they had missed the least their stage takes.
  let [owed30, owed60, owed90] = [0, days60, days90 * 2];
  const behind = () => missed + troubled + days60 + days90 + liquidation;
  const written = m.collections[p] !== 1 && selling < 1;
  let total = 1, opened = 1, scheduled = 0, prepaid = 0, off = 0, lost = 0, collected = 0, caught = 0, paying = 1 - behind();
  // scheduledPrincipalShare as the term runs down a month at a time.
  const step = 1 + x.coupon / MONTHS_PER_YEAR;
  let grown = 0, left = -1;
  function share(term: number) {
    if (term <= 1 || step <= 1 + 1e-6) return scheduledPrincipalShare(x.coupon, term);
    grown = term === left - 1 ? grown / step : 1 + (step - 1) / scheduledPrincipalShare(x.coupon, term);
    left = term;
    return (step - 1) / (grown - 1);
  }
  // Nothing has happened yet to a right issued this month.
  for (let i = 0; i < terms.length; i++) {
    opened = total;
    const first = Math.max(0, filed ? total : total - behind());
    scheduled = first * share(Number(terms[i]));
    prepaid = (first - scheduled) * x.smm;
    total = Math.max(0, total - scheduled - prepaid);
    const over = behind();
    if (over > total) {
      const keep = total / over;
      missed *= keep;
      troubled *= keep;
      days60 *= keep;
      days90 *= keep;
      liquidation *= keep;
      owed30 *= keep;
      owed60 *= keep;
      owed90 *= keep;
    }
    const performing = Math.max(0, total - behind());
    collected = liquidation * selling;
    liquidation -= collected;
    off = days90 * roll90;
    lost = off * x.loss;
    if (written) liquidation += off - lost;
    else collected += off - lost;
    const back90 = Math.min(days90 - off, days90 * cure90);
    const on = days60 * roll60, back60 = Math.min(days60 - on, days60 * cure60), back30 = missed * lateCure;
    if (!filed) {
      // Another month missed by all that opened it behind, then what leaves each stage takes its part.
      const [all30, all60, all90] = [owed30 + missed, owed60 + days60, owed90 + days90];
      const [rate30, rate60, rate90] = [missed > 0 ? all30 / missed : 0, days60 > 0 ? all60 / days60 : 0, days90 > 0 ? all90 / days90 : 0];
      caught = back90 * rate90 + back60 * rate60 + back30 * rate30;
      owed90 = all90 - (off + back90) * rate90 + on * rate60;
      owed60 = all60 - (on + back60) * rate60 + troubled;
      owed30 = all30 - back30 * rate30;
    }
    days90 += on - off - back90;
    days60 += troubled - on - back60;
    troubled = Math.min(performing, performing * Number(x.defaults[i]) / reaches);
    missed += (performing - troubled) * lateShare - back30;
    total = Math.max(0, total - lost - collected);
    paying = (first + Math.max(0, filed ? total : total - behind())) / 2;
  }
  const late = [missed, troubled, days60, days90, liquidation].map(v => total > 0 ? v / total : 0);
  return { opened, scheduled, prepaid, off, lost, collected, caught, paying, late };
}

/** What a right has of an amount of its slice, by its principal. */
function partOf(held: number, value: number, opened: number) {
  return opened > 0 ? cents(roundHalfAway(held * value / opened)) : 0;
}
/** Pays down what is left by what is wanted, and says by how much. */
function repay(movements: MatchedMonth['movements'][number][], kind: 'scheduled' | 'prepaid', left: number, wanted: number) {
  const face = Math.min(left, wanted);
  if (face) movements.push({ kind, before: left, face });
  return face;
}

/** Read the seller's own estimate off a panel. Valid until it moves. */
export type LoanEstimate = (lot: Pick<LoanLot, 'owner' | 'product' | 'tier' | 'bucket'>) => number;

export function createMatchedCredit(c: Catalog, model: IndustryModel, concentration: CreditConcentration | null) {
  const { books, tiers: T, buckets: K, sheet, credit } = model;
  const B = books.length, S = model.cohortTiers;
  const settings = model.config.behavior.credit;
  const reference = createReference(credit, model.bucketAge.map(x => Math.round(x)),
    { kind: 'seasoning', widthsMonths: model.seasoningWidths });
  const quarters = c.credit.buckets - 1;
  let own: ReturnType<typeof createReference> | undefined;
  const ownReference = () => own ??= createReference(c.credit,
    Array.from({ length: quarters + 1 }, (_, k) => k * MONTHS_PER_QUARTER), { kind: 'vintage', quarters });
  // One dollar in a bucket, as ageSeasoning moves it on month by month.
  // It depends on the widths alone, so keep it between months.
  const seasoned = model.bucketAge.map((_, bucket) => [Float64Array.from({ length: K }, (_x, k) => k === bucket ? 1 : 0)]);
  function agesOf(bucket: number, months: number) {
    const rows = seasoned[bucket];
    check(rows);
    while (rows.length <= months) {
      const next = Float64Array.from(rows[rows.length - 1] ?? []);
      ageMonth(next, model.seasoningWidths);
      rows.push(next);
    }
    const row = rows[months];
    check(row);
    return row;
  }
  const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

  const bookAt = new Map<number, number>();
  function bookOf(product: number) {
    const known = bookAt.get(product);
    if (known !== undefined) return known;
    const id = marketBook(c, product);
    const book = books.findIndex(b => b.id === id);
    check(book >= 0);
    bookAt.set(product, book);
    return book;
  }

  function panel(s: IndustryState, env: IndustryCreditEnv) {
    const conditions = env.conditions ?? ordinaryConditions(credit, createBookConditions(credit));
    const first = s.creditMonths === 0;
    const start = createBookConditions(credit);
    if (first) start.cycle.set(conditions.cycle);
    else start.cycle.set(s.startCycle);
    start.stress = first ? conditions.stress : s.startStress;
    const history = reference.history(env, s.creditMonths, conditions, start), now = history(0);
    const spreads = new Map<number, number>();
    const amplified = new Map<number, number>();
    const group = (b: number) => clamp(Number(model.peerGroup[b]), 0, model.peerGroups.length - 1);
    const titled = titledBooks(model, s), { loans: { balance }, tierMix } = s;
    const owed = (b: number, p: number) => titled[b * B + p]?.ordinary ?? Number(s.sheet[b * sheet.count + Number(books[p]?.line)]);

    function mixed(b: number, p: number) {
      let hazard = 0, lost = 0, before = 0;
      for (let t = 0; t < T; t++) {
        const share = S === 1 ? Number(tierMix[(b * B + p) * T + t]) : 1;
        const cells = (b * B + p) * S * K + (S === 1 ? 0 : t * K), row = (p * T + t) * K;
        if (share) for (let k = 0; k < K; k++) {
          const w = Number(balance[cells + k]) * share, h = w * Number(now.hazard[row + k]);
          hazard += h;
          lost += h * Number(now.loss[row + k]);
          before += w * Number(now.before[row + k]);
        }
      }
      return { hazard, lost, before };
    }

    // The first pass sets the record from the filing. A sale at the first
    // lock comes before it.
    function record(b: number, p: number) {
      if (!first) return Number(s.record[b * B + p]);
      const held = owed(b, p), { lost } = mixed(b, p);
      const expected = held > 0 ? lost / held * MONTHS_PER_YEAR : 0;
      const reported = Math.max(0, Number(books[p]?.chargeOff[b]));
      return expected > 0 ? clamp(reported / expected, settings.record.lowest, settings.record.highest) : 1;
    }
    const peers = (b: number, p: number) => first ? record(b, p) : Number(s.peerRecord[group(b) * B + p]);

    function weight(b: number, p: number) {
      const norm = peers(b, p), { standing } = settings.record;
      let value = clamp(norm > 0 ? record(b, p) / norm : 1, standing.lowest, standing.highest);
      if (concentration && credit.concentrated[p] === 1) {
        let more = amplified.get(b);
        if (more === undefined) {
          more = 1;
          if (model.filed[b] === 1 && Number(s.closed[b]) < 0) {
            const capital = concentration.totalCapital(s, b);
            const times = capital > 0 ? concentration.measure(s, b, capital) : Infinity;
            more = Math.min(settings.concentration.highest, 1 + settings.concentration.perMultiple * Math.max(0, times - 1));
          }
          amplified.set(b, more);
        }
        value *= more;
      }
      return value;
    }

    // The economy's addition is the model's for the industry. Reckon it
    // only for a book that is sold in, in a month that adds anything.
    function spread(p: number) {
      const known = spreads.get(p);
      if (known !== undefined) return known;
      let added = 0, weighted = 0;
      for (let b = 0; b < model.count; b++) {
        const held = owed(b, p);
        if (!(held > 0)) continue;
        const { hazard, before } = mixed(b, p);
        if (!(hazard > before)) continue;
        let behind = 0;
        for (let i = 0; i < LATE_SLOTS; i++) behind += Number(s.late[(b * B + p) * LATE_SLOTS + i]);
        const more = Math.max(0, held - behind) * (hazard - before) / held;
        added += more;
        weighted += more * weight(b, p);
      }
      const value = weighted > 0 ? added / weighted : 1;
      spreads.set(p, value);
      return value;
    }

    // What sets one seller's loans of a book apart from the model's.
    const standings = new Map<number, { record: number; weight: number; multiple: number }>();
    function standing(seller: number, p: number) {
      const known = standings.get(seller * B + p);
      if (known) return known;
      // A buyer of the whole bank merged the two books' records. With no
      // successor the last record fades to the peers' as it would have.
      const from = Number(s.closed[seller]) === -1 ? seller : successor(s, seller as Parameters<typeof successor>[1]);
      const b = from ?? seller, norm = peers(b, p);
      let mine = record(b, p);
      if (from === null) {
        const fade = settings.record.fadePerYear;
        const monthly = (mine > norm ? fade.above : fade.below) / MONTHS_PER_YEAR;
        mine = norm + (mine - norm) * pow(1 - monthly, Math.max(0, s.creditMonths - Number(s.closed[seller])));
      }
      const area = env.areaFactor ? Number(env.areaFactor[b]) : 0;
      const row = { record: mine, weight: from === null ? 1 : weight(b, p),
        multiple: exp(Number(s.risk[b * B + p])) * (area ? exp(Number(credit.scale[p]) * Number(credit.areaLoading[p]) * area) : 1) };
      standings.set(seller * B + p, row);
      return row;
    }

    /** `ages` spread one dollar of the loans over the seasoning buckets. */
    function rates(seller: number, p: number, tier: number, ages: ArrayLike<number>) {
      let hazard = 0, lost = 0;
      for (let k = 0; k < K; k++) {
        const at = (p * T + tier) * K + k, h = Number(ages[k]) * Number(now.hazard[at]);
        hazard += h;
        lost += h * Number(now.loss[at]);
      }
      const { 0: defaults = 0 } = series(seller, p, tier, 1, () => ages, 0);
      return { defaults, loss: hazard > 0 ? lost / hazard : 0, multiple: hazard > 0 ? defaults / hazard : 1 };
    }

    /** Chances of default over the months to this one, which is the last. */
    function series(seller: number, p: number, tier: number, months: number, agesAgo: (ago: number) => ArrayLike<number>, lag: number) {
      // The economy's addition takes every bank's book: work it out only where one is added.
      const own = standing(seller, p), from = (p * T + tier) * K;
      const out = new Float64Array(months);
      for (let ago = 0; ago < months; ago++) {
        const seen = history(Math.min(lag, ago)), ages = agesAgo(ago);
        let hazard = 0, before = 0;
        for (let k = 0; k < K; k++) {
          const w = Number(ages[k]);
          hazard += w * Number(seen.hazard[from + k]);
          before += w * Number(seen.before[from + k]);
        }
        let rate = own.record * before;
        if (hazard > before) rate += (hazard - before) * (own.weight * spread(p));
        else if (before > 0) rate *= hazard / before;
        out[months - 1 - ago] = Math.min(settings.mostDefaultsPerMonth, rate * own.multiple);
      }
      return out;
    }
    return { rates, series };
  }

  /** At lock, on the prior close and its economy: the expected monthly
   * loss of a dollar of the slice, on the footing of loanQuote's ordinary
   * loss (a month's chance of default times the loss on one). */
  function estimate(s: IndustryState, env: IndustryCreditEnv = {}): LoanEstimate {
    const read = panel(s, env);
    return ({ owner, product, tier, bucket }) => {
      check(typeof owner === 'number');
      const ages = new Float64Array(K);
      ages[bucket] = 1;
      const { defaults, loss } = read.rates(owner, bookOf(product), tier, ages);
      return defaults * loss;
    };
  }

  /** Just before the industry's runOff, on the panel and economy that pass
   * is about to read. Hold the result to settle with the month at 11a. To
   * assess the player's rights then, give it the opening the month keeps:
   * a right bought this month is read off the same panel as the others. */
  function open(s: IndustryState, env: MatchedCreditEnv): MatchedCreditPass {
    const { month, daysInMonth, past } = env;
    check(Number.isSafeInteger(month) && month === s.creditMonths && past.months > 0 && daysInMonth > 0);
    const conditions = env.credit ?? {}, played = s.creditMonths;
    let banks: ReturnType<typeof panel> | undefined, player: ReturnType<ReturnType<typeof ownReference>['history']> | undefined;
    const rates = new Map<number, MarketRates>();
    const then = (m: number) => {
      const ago = clamp(month - m, 0, past.months - 1);
      const row = rates.get(ago) ?? past.at(ago);
      rates.set(ago, row);
      return row;
    };

    // What of a dollar sold in a bucket has kept its first rate, and what
    // the rest was set again at, weighted by its share.
    const priced = new Map<string, { kept: number; reset: number }>();
    function repriced(p: number, community: boolean, bucket: number, sold: number) {
      const book = books[p], last = K - 1;
      check(book && bucket <= last);
      if (!(book.resetBucket >= 0 && book.resetShare > 0)) return { kept: 1, reset: 0 };
      const key = [p, community, bucket, sold].join(':');
      const known = priced.get(key);
      if (known) return known;
      const open = book.resetMonths > 0 ? book.resetShare / book.resetMonths : 0;
      let old = bucket === last ? 1 : 0, reset = 0;
      for (let m = sold; m < month; m++) {
        const ages = agesOf(bucket, m - sold), benchmark = bookReference(book, then(m), community);
        reset += open * (Number(ages[last]) * benchmark - reset);
        old -= open * old;
        const moving = Number(ages[last - 1]) / Number(model.seasoningWidths[last - 1]);
        const set = last - 1 === book.resetBucket ? book.resetShare : 0;
        reset += moving * set * benchmark;
        old += moving * (1 - set);
      }
      const row = { kept: 1 - Number(agesOf(bucket, month - sold)[last]) + old, reset };
      priced.set(key, row);
      return row;
    }

    function trace(loan: MatchedLoan) {
      const { lot, month: sold, grade } = soldAs(loan), { product, tier } = lot;
      const p = bookOf(product), n = month - sold;
      check(!loan.primary && !loan.follows && lot.agent === undefined && n >= 0 && loan.remaining > 0 && lot.owner !== undefined);
      const back = (length: number) => {
        const terms = new Float64Array(length);
        for (let ago = 0; ago < length; ago++)
          terms[length - 1 - ago] = loan.remaining > 1 || !ago ? loan.remaining + ago : Math.max(1, lot.remaining - n + ago);
        return terms;
      };
      if (typeof lot.owner === 'number') {
        const seller = lot.owner, book = books[p], community = model.banks[seller]?.flags.communityBank;
        check(book && community !== undefined);
        const { kept, reset } = repriced(p, community, lot.bucket, sold);
        // Set the rate again on the seller's own margin over the benchmark.
        const margin = Number(s.bookSpread[seller * B + p]) +
          (S === 1 ? 0 : Number(model.tierRateAdd[(seller * TIER_SETS.length + book.tierSet) * T + tier]));
        const coupon = clamp(kept * (lot.coupon - bookIndex(book, then(sold - 1), community)) +
          bookIndex(book, then(month), community) + reset + (1 - kept) * margin, 0, model.config.rates.maxLoanCoupon);
        const read = banks ??= panel(s, conditions), lag = lagOf(credit, p);
        const terms = back(Math.min(n, reachOf(credit, p)));
        const { loss, multiple } = read.rates(seller, p, tier, agesOf(lot.bucket, n));
        const defaults = read.series(seller, p, tier, terms.length, ago => agesOf(lot.bucket, n - ago), lag);
        const path: Path = { credit, product: p, coupon, defaults, loss, filed: true, smm: monthlyPrepayment(book) };
        // What the player would go on being paid by it, should it hold a part.
        const now = then(month), floats = book.floatingBenchmark === null ? 0 : floatingShareOf(book, community);
        const over = coupon - bookIndex(book, now, community);
        const pays = (): TitleRate => titleMonth(c, product, { floats, over, ...(book.resetBucket >= 0 && book.resetShare > 0 && {
          resets: { ages: Array.from(agesOf(lot.bucket, n)), first: lot.coupon - bookIndex(book, then(sold - 1), community), margin } }) }, now);
        return { path, multiple, age: Number(model.bucketAge[lot.bucket]) + n, year: daysInMonth / DAY_COUNT_BASIS, row: follow(path, terms), pays };
      }
      check(env.player);
      player ??= ownReference().history(conditions, s.creditMonths, env.player, null);
      const quarter = (m: number) => Math.floor(m / MONTHS_PER_QUARTER);
      const bucket = Math.min(quarters, lot.bucket + quarter(month) - quarter(sold));
      const graded = Math.min(T - 1, grade ?? tier);
      const cell = (product * T + graded) * (quarters + 1);
      const seen = player, { loss } = seen(0), lag = lagOf(c.credit, product);
      const terms = back(Math.min(n, reachOf(c.credit, product)));
      const defaults = terms.map((_, i) => {
        const ago = terms.length - i - 1;
        return Number(seen(Math.min(lag, ago)).hazard[cell + Math.min(quarters, lot.bucket + quarter(month - ago) - quarter(sold))]);
      });
      const terms0 = c.loans[product];
      check(terms0);
      const moved = terms0.rate.type === 'floating' ? benchmarkRate(then(month), terms0.rate.benchmark) - benchmarkRate(then(sold - 1), terms0.rate.benchmark) : 0;
      const path: Path = { credit: c.credit, product, coupon: Math.max(terms0.rate.floor ?? 0, lot.coupon + moved),
        defaults, loss: Number(loss[cell + bucket]), filed: false, smm: Number(c.loanSmm[product]) };
      return { path, multiple: 1, age: bucket * MONTHS_PER_QUARTER, year: 1 / MONTHS_PER_YEAR,
        // What was behind when it was sold has left every stage by the time the months read back stop short of the sale.
        row: follow(path, terms, terms.length === n ? loan.joined?.stage : undefined),
        pays: (): TitleRate => ({ floats: 0, over: path.coupon }) };
    }

    // A slice sold to many is one record of the same loans, whoever holds each part of it.
    const slices = new Map<LoanLot['owner'], { loan: MatchedLoan; row: ReturnType<typeof trace> }[]>();
    function traceOnce(loan: MatchedLoan) {
      const { lot, month: sold, grade } = soldAs(loan);
      check(!loan.primary && lot.agent === undefined);
      const known = slices.get(lot.owner) ?? [];
      if (!known.length) slices.set(lot.owner, known);
      for (const { loan: other, row } of known) {
        const { lot: l, month: m, grade: g } = soldAs(other), { remaining } = other;
        if (other.joined?.stage === loan.joined?.stage && m === sold && l.bucket === lot.bucket && l.product === lot.product && l.tier === lot.tier && l.coupon === lot.coupon &&
          l.remaining === lot.remaining && g === grade && remaining === loan.remaining) return row;
      }
      const row = trace(loan);
      known.push({ loan, row });
      return row;
    }

    const traced = new Map<string, ReturnType<typeof trace>>();
    const receipts: MatchedMonth[] = [];
    for (const { loan } of s.matched?.rights ?? []) {
      if (loan.primary || loan.follows) continue;
      check(loan.month === month - 1 && soldAs(loan).month < month && !traced.has(loan.id));
      const held = loan.balance;
      if (!held) {
        check(loan.claims.length);
        receipts.push({ id: loan.id, month, paying: false, interest: 0, skim: 0, movements: [] });
        continue;
      }
      const x = traceOnce(loan), { row, path } = x;
      traced.set(loan.id, x);
      const { opened } = row;
      const movements: MatchedMonth['movements'][number][] = [];
      let left = held;
      left -= repay(movements, 'scheduled', left, partOf(held, row.scheduled, opened));
      left -= repay(movements, 'prepaid', left, partOf(held, row.prepaid, opened));
      // A bank's book takes a loss net of what comes back, which it has at
      // once. The player's writes the loan off whole and collects later.
      const whole = !path.filed && c.credit.collections[path.product] === 1;
      const face = Math.min(left, partOf(held, whole ? row.off : row.lost, opened));
      if (face) {
        movements.push({ kind: 'charged', before: left, face, back: whole ? face - Math.min(face, partOf(held, row.lost, opened)) : 0 });
        left -= face;
      }
      if (!whole) left -= repay(movements, 'prepaid', left, partOf(held, row.collected, opened));
      // Past maturity the last cents would never round to a payment.
      if (!movements.length && loan.remaining <= 1) left -= repay(movements, 'prepaid', left, left);

      const accruing = path.filed || !(row.opened > 0) ? (held + left) / 2 : held * row.paying / row.opened;
      const interest = cents(roundHalfAway(accruing * path.coupon * x.year) +
        (path.filed || !(row.opened > 0) ? 0 : roundHalfAway(held * row.caught / row.opened * path.coupon / MONTHS_PER_YEAR)));
      let skim = 0;
      if (loan.listing.right === 'part') {
        const total = loan.shares.reduce((n, y) => cents(n + y.face), 0);
        const sold = loan.joined ? total : cents(total - Number(loan.shares[0]?.face));
        skim = Math.min(mulDivFloor(sold, interest, total),
          roundHalfAway(accruing * (sold / total) * c.config.sales.participations.servicingFee * x.year));
      }
      // What is behind of what the month leaves, in the stages the pass has it in.
      const { late } = row, serious = Math.min(left, roundHalfAway(left * (Number(late[LATE.days90]) + Number(late[LATE.liquidation]))));
      const early = Math.min(left - serious, roundHalfAway(left * (Number(late[LATE.missed]) + Number(late[LATE.troubled]) + Number(late[LATE.days60]))));
      receipts.push({ id: loan.id, month, paying: accruing > 0, interest, skim, movements, ...(early + serious > 0 && { late: { early, serious } }) });
    }

    // The player's lifetime loss, on what these loans in fact are: their
    // own rate, months, turnover and seller's record.
    const assess: MatchedCreditPass['assess'] = (closing, { conditions: local, basis }) => {
      const held = [...closing.issued.flatMap(x => x.loans), ...closing.serviced.map(x => x.loan)]
        .filter(l => !l.primary && l.balance && l.shares.some(y => y.owner === 'player'));
      if (!held.length) return [];
      const m = c.credit;
      const grid = createLoanGrid({ banks: 1, products: m.products, tiers: m.tiers, scheme: { kind: 'vintage', quarters }, quantized: true });
      const none = new Int32Array(m.products);
      const lives = { interestOnlyQuarters: none, balloonQuarter: none, smm: new Float64Array(m.products) };
      const funded = new Float64Array(m.products), unfunded = new Float64Array(m.products);
      const out = createLossRates(grid), work = createAllowanceWork(m);
      const { late, value, risk, severity, amort } = grid;
      check(late && value && risk && severity && amort);
      const width = m.tiers * m.buckets;
      for (let p = 0; p < m.products; p++) amort.fill(Number(m.amortMonths[p]), p * width, (p + 1) * width);
      severity.fill(1);
      const seen = new Set<string>();
      return held.map((loan) => {
        const { lot } = loan.listing, { product } = lot;
        check(loan.month === month && !seen.has(loan.id));
        seen.add(loan.id);
        // A title of this month is read off the opening panel. Once that has moved on, only what was read as the month opened can be.
        const kept = traced.get(loan.id);
        check(kept || s.creditMonths === played);
        const x = kept ?? traceOnce(loan);
        const balances = matchedBalances(loan);
        const face = loan.shares.reduce((n, y, i) => y.owner === 'player' ? cents(n + Number(balances[i])) : n, 0);
        if (!face) return null;
        const bucket = Math.min(quarters, Math.floor(x.age / MONTHS_PER_QUARTER));
        const tier = typeof lot.owner === 'number' ? lot.tier : Math.min(T - 1, loan.listing.grade ?? lot.tier);
        const cell = (product * m.tiers + tier) * m.buckets + bucket;
        grid.balance[cell] = face;
        grid.coupon[cell] = x.path.coupon;
        grid.remTerm[cell] = loan.remaining;
        value[cell] = Number(m.collateral[product]) < 0 ? 1 : Number(m.ordinaryCover[product * m.buckets + bucket]) *
          balanceLeft(x.path.coupon, loan.remaining, Number(m.amortMonths[product])) *
          ownReference().against(conditions, played, product, Math.round(x.age));
        risk[cell] = x.multiple > 0 ? log(x.multiple) : 0;
        x.row.late.forEach((share, i) => { late[cell * LATE_SLOTS + i] = face * share; });
        lives.smm[product] = x.path.smm;
        lossRates(m, grid, 0, local, out);
        funded[product] = 0;
        for (const { weight, forecast } of basis.forecasts) if (weight > 0)
          addLifetimeLosses(m, grid, 0, out, lives, forecast, basis.amplify, weight, work, funded, unfunded);
        grid.balance[cell] = 0;
        late.fill(0, cell * LATE_SLOTS, (cell + 1) * LATE_SLOTS);
        const serious = Number(x.row.late[LATE.days90]) + Number(x.row.late[LATE.liquidation]);
        // The bank that services a part keeps its fee out of what the part is paid.
        const fee = loan.listing.right === 'part' ? c.config.sales.participations.servicingFee : 0, { floats, over, resets } = x.pays();
        // The flag is for the whole right: set once most of it is.
        return { id: loan.id, acl: cents(Math.min(face, roundHalfAway(Number(funded[product]) * (1 + basis.overlay)))),
          pastDue: serious > 1 / 2, rate: Math.max(0, x.path.coupon - fee), smm: x.path.smm,
          ...{ floats, over: over - fee, ...(resets && { resets: { ...resets, first: resets.first - fee, margin: resets.margin - fee } }) } };
      }).filter(row => row !== null);
    };
    return { receipts, assess };
  }
  return { estimate, open };
}

/** After settle and before the next lock. A pooled book keeps one mix of
 * tiers, and settlement takes the slice out of the cell alone. Without
 * this the pool goes on losing as if it still held the tier it sold. */
export function removeSoldTiers(c: Catalog, model: IndustryModel, s: IndustryState,
  deliveries: readonly { readonly match: { readonly listing: { readonly lot: LoanLot; readonly right: 'whole' | 'part' }; readonly fills: readonly { readonly principal: number }[] }; readonly stock: number }[]): void {
  if (model.cohortTiers !== 1) return;
  const { tiers: T, books, sheet } = model;
  const gone = new Map<number, Float64Array>();
  for (const { match: { listing: { lot, right }, fills }, stock } of deliveries) {
    if (typeof lot.owner !== 'number') continue;
    const book = books.findIndex(b => b.id === marketBook(c, lot.product)), bp = lot.owner * books.length + book;
    check(book >= 0 && lot.tier < T);
    const row = gone.get(bp) ?? new Float64Array(T);
    gone.set(bp, row);
    row[lot.tier] = Number(row[lot.tier]) + (right === 'part' ? stock : fills.reduce((n, f) => cents(n + f.principal), 0)) / 100;
  }
  for (const [bp, sold] of gone) {
    const bank = Math.floor(bp / books.length), line = Number(books[bp % books.length]?.line);
    const after = s.matched?.positions[bp]?.ordinary ?? Number(s.sheet[bank * sheet.count + line]);
    if (!(after > 0)) continue;
    const before = after + sold.reduce((a, b) => a + b, 0);
    const left = Array.from(sold, (n, t) => Math.max(0, Number(s.tierMix[bp * T + t]) * before - n));
    const total = left.reduce((a, b) => a + b, 0);
    if (total > 0) left.forEach((n, t) => { s.tierMix[bp * T + t] = n / total; });
  }
}

