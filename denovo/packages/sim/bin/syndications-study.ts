/**
 * Independent worksheet for the syndications break-even study (catalog 20, Phase 9 stage 26).
 * Every figure is written out here as the frozen config has it and worked credit by credit,
 * without the production formulas, then set beside `study` case by case: a difference stops
 * the example. Cents; months count from the first month the desk could lead.
 */
import type { Catalog } from '../src/bank/catalog';
import { againstBands, study, type Quote, type Resources } from '../src/businesses/syndication-economics';

// The frozen figures (syndications.json, material.json, sales.json), by hand.
const LIMIT = 0.15, SKIN_TENTHS = 1n, MEMBERS = 12, PART = 500_000_000, MONTHLY = 20_000_000_000;
const SEAT = 1_600_000, PLATFORM = 900_000, ADMINISTER = 15_000, STEP = 400_000, SPAN = 25, LEADS = 4;
const LIFE = 60, SERVICING = 0.0025, LOSS = 0.004, CAPITAL = 0.12, HORIZON = 120, RAMP = 12, STRAINED = 0.5;
export const SIZES = [100_000_000_000, 300_000_000_000, 1_000_000_000_000];
export const TICKETS = [1_000_000_000, 2_500_000_000, 7_500_000_000];
export const FEES = [0.0025, 0.005, 0.01];
export const PACES = [6, 12, 24];
export const SEATS = [1, 2, 3];
export const BANDS = { annual: [3_000_000_000, 12_000_000_000], months: [24, 72] } as const;

const share = (amount: number, left: number) => Number((BigInt(amount) * BigInt(left)) / BigInt(LIFE));
const nearest = (v: number) => (v < 0 ? -Math.round(-v) : Math.round(v));

/** One case worked by hand: a credit's terms, a year at every pace, and the path month by month from an explicit list of credits. */
export function worksheet(r: Resources, x: Quote) {
  const legal = Math.floor(r.capital * LIMIT), own = Math.floor(legal * r.house);
  const limit = Math.min(own, Math.floor(legal * x.hold));
  const room = Math.min(MEMBERS * PART, x.stress ? MONTHLY * STRAINED : MONTHLY);
  const least = Number((BigInt(x.ticket) * SKIN_TENTHS + 9n) / 10n);
  const reason = x.ticket <= limit ? 'Within the hold' : least > limit ? 'Lending limit' : x.ticket - limit > room ? 'Panel' : '';
  const retained = reason ? 0 : limit, placed = reason ? 0 : x.ticket - limit;
  const fee = nearest(placed * x.fee);
  // A month's servicing fee by hand, in whole cents: 25 in 10,000 a year on half the two month-ends, a twelfth of it a month, on the share still
  // paying after 4 in 1,000 a year have stopped (8 in strained markets). Written as one fraction and rounded once, at the half cent upward.
  const stopped = x.stress ? 8n : 4n;
  if (SERVICING !== 25 / 10_000 || LOSS !== 4 / 1_000 || STRAINED !== 0.5) throw Error('The worksheet’s figures changed');
  const monthFee = (age: number) => {
    const paying = 12_000n - stopped * BigInt(age);
    if (paying <= 0n) return 0;
    const top = BigInt(share(placed, LIFE - age + 1) + share(placed, LIFE - age)) * 25n * paying, bottom = 24n * 10_000n * 12_000n;
    return Number((2n * top + bottom) / (2n * bottom));
  };
  let life = 0;
  for (let age = 1; age <= LIFE; age++) life += monthFee(age);
  const costs = (credits: number) => x.staff * SEAT + PLATFORM + r.shared + ADMINISTER * credits + STEP * Math.floor(credits / SPAN);
  const team = Math.min(12 * LEADS * x.staff, Math.floor((x.staff * SPAN * 12) / LIFE));
  const offered = x.stress ? Math.floor(x.credits * STRAINED) : x.credits;
  const panel = reason ? 0 : 12 * Math.floor(room / placed);
  const available = Math.min(team, offered, panel);
  const year = (n: number) => n * (fee + life) - 12 * costs(Math.ceil((n * LIFE) / 12));
  const annual = Array.from({ length: team + 1 }, (_, n) => year(n));
  const signs = annual.flatMap((after, n) => (n && (annual[n - 1] as number) >= 0 !== after >= 0 ? [n] : []));
  const first = annual.findIndex((v) => v >= 0);
  // The path: each credit with the month it opened; a credit is on the desk for the sixty months after that one.
  const opened: number[] = [];
  let value = -r.setup, low = value, lastLoss = 0, capital = 0, losses = 0;
  const pace = (m: number) => Math.floor((available * (m <= RAMP ? (m * (m + 1)) / 2 : (RAMP * (RAMP + 1)) / 2 + RAMP * (m - RAMP))) / (12 * RAMP));
  for (let m = 1; m <= HORIZON; m++) {
    const add = pace(m) - pace(m - 1);
    let credits = 0, fees = 0, pieces = add * retained;
    for (const at of opened) {
      const age = m - at;
      if (age > LIFE) continue;
      credits += 1;
      fees += monthFee(age);
      pieces += share(retained, LIFE - age);
    }
    const income = add * fee + fees - costs(credits);
    if (income < 0) losses -= income;
    value += income;
    low = Math.min(low, value);
    if (value < 0) lastLoss = m;
    capital = Math.max(capital, Math.ceil(pieces * CAPITAL));
    for (let i = 0; i < add; i++) opened.push(m);
  }
  const sustained = lastLoss < HORIZON && year(available) > 0 ? lastLoss + 1 : null;
  const cashGap = Math.max(0, -low - r.cash), capitalGap = Math.max(0, capital - r.headroom);
  return { reason, retained, placed, fee, life, unit: fee + life, team, offered, panel, available, annual, signs, first: first < 0 ? null : first,
    breakEven: first < 0 ? null : first * placed, distance: first < 0 ? null : first - available, low, value, losses, capital, cashGap, capitalGap, led: opened.length,
    sustained, funded: cashGap || capitalGap ? null : sustained };
}

const inBand = (v: number | null, [low, high]: readonly [number, number]) => (v === null ? null : v < low ? 'below' : v > high ? 'above' : 'within');

/** Sets one case beside the production study and throws where any figure differs. */
export function agree(c: Catalog, r: Resources, x: Quote) {
  const z = study(c, r, x), w = worksheet(r, x);
  const same = (z.terms.led ? '' : z.terms.reason) === w.reason && z.retained === w.retained && z.placed === w.placed && z.fee === w.fee && z.skim === w.life && z.unit === w.unit &&
    z.physical === w.team && z.bounds.demand === w.offered && z.bounds.panel === w.panel && z.available === w.available &&
    JSON.stringify(z.curve.map((row) => row.annual)) === JSON.stringify(w.annual) && JSON.stringify(z.crossings.map((k) => k.to.count)) === JSON.stringify(w.signs) &&
    z.first === w.first && z.breakEven === w.breakEven && z.distance === w.distance && z.trough === w.low && z.cumulative === w.value && z.losses === w.losses &&
    z.capitalNeed === w.capital && z.cashGap === w.cashGap && z.capitalGap === w.capitalGap && z.led === w.led && z.sustained === w.sustained && z.funded === w.funded;
  const bands = againstBands(c, z);
  if (!same || bands.annual !== inBand(w.breakEven, BANDS.annual) || bands.months !== inBand(w.sustained, BANDS.months)) throw Error('Syndication study mismatch ' + JSON.stringify([r, x]));
  return { z, bands };
}

/** The three invented banks of the study: capital of twelve cents on the dollar of assets, and whatever else a funded installation showed. */
export function bankOf(assets: number, rest: Omit<Resources, 'capital' | 'house'>): Resources {
  return { capital: Math.round(assets * CAPITAL), house: 1, ...rest };
}

/** Every case of the study at the house's hold, each agreed with the worksheet, and what they come to. */
export function sweep(c: Catalog, bank: (assets: number) => Resources, hold: number) {
  const rows = SIZES.flatMap((assets) => TICKETS.flatMap((ticket) => FEES.flatMap((fee) => PACES.flatMap((credits) => SEATS.flatMap((staff) => [false, true].map((stress) => {
    const { z, bands } = agree(c, bank(assets), { ticket, fee, credits, staff, hold, stress });
    // A credit's sixty monthly servicing fees are left out of the table; the curve is kept as pace, year and whether it is on offer.
    return { assets, ...z, schedule: undefined, curve: z.curve.map((row) => [row.count, row.annual, row.attainable] as const), bands };
  }))))));
  const count = (f: (row: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const tally = (key: 'annual' | 'months') => ({ below: count((x) => x.bands[key] === 'below'), within: count((x) => x.bands[key] === 'within'), above: count((x) => x.bands[key] === 'above'), none: count((x) => x.bands[key] === null) });
  return {
    cases: rows.length,
    led: count((x) => x.terms.led),
    notLed: SIZES.flatMap((assets) => TICKETS.flatMap((ticket) => {
      const row = rows.find((x) => x.assets === assets && x.x.ticket === ticket && !x.x.stress);
      return row && !row.terms.led ? [{ assets, ticket, reason: row.terms.reason }] : [];
    })),
    breakEven: count((x) => x.first !== null),
    attainable: count((x) => x.distance !== null && x.distance <= 0),
    none: count((x) => x.first === null),
    crossings: rows.reduce((n, x) => n + x.crossings.length, 0),
    reversals: count((x) => x.crossings.length > 1),
    sustained: count((x) => x.sustained !== null),
    funded: count((x) => x.funded !== null),
    bands: { frozen: BANDS, annual: tally('annual'), months: tally('months') },
    rows,
  };
}
