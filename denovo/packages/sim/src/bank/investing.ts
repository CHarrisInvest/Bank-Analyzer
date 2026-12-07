/**
 * Investing by rule, and the investment policy (09_securities_alm_irr.md §2). A rule says what
 * spare cash buys: a mix of classes, and for the bullets among them one maturity, a ladder of
 * maturities, or whatever maturity brings the whole portfolio to a duration. The investment
 * policy is the board's: the classes the bank may hold, the longest duration of the portfolio and
 * the most of it in each sector. A holding outside it is flagged, and nothing more.
 */
import { SECURITY_SECTORS, type InvestMethod, type SecuritySector } from '@denovo/config';
import { allocate, cents } from '../core/money';
import { securityLadder, type Catalog, type SecurityDesignation } from './catalog';
import type { MarketRates } from './market-rates';
import { classMarketValues, heldToMaturityOpen, holdingPrice, securityYield, shiftRates, type SecuritiesBook, type SecurityPurchase } from './securities-book';

/** The rule spare cash is invested by. */
export interface InvestRule {
  /** By class: the share of what is invested that buys it; the shares add to 1. */
  readonly mix: readonly number[];
  readonly method: InvestMethod;
  /** The maturity bought (bullet), or the ladder's longest rung, months. A class takes the nearest maturity it comes in. */
  readonly maturityMonths: number;
  /** A ladder has a rung every so many months, up to `maturityMonths`. */
  readonly ladderStepMonths: number;
  /** The duration the portfolio is brought toward, years. */
  readonly durationYears: number;
  readonly designation: SecurityDesignation;
}

/** A rule that buys one class at one maturity. */
export function bulletRule(catalog: Catalog, classIndex: number, maturityMonths: number, designation: SecurityDesignation): InvestRule {
  const house = catalog.config.player.securitiesPolicy;
  return { mix: catalog.securities.map((_, c) => (c === classIndex ? 1 : 0)), method: 'bullet', maturityMonths, ladderStepMonths: house.ladderStepMonths, durationYears: house.durationYears, designation };
}

/** The class a rule buys most of: the first of them where several share the lead. */
export function leadClass(rule: Pick<InvestRule, 'mix'>): number {
  let lead = 0;
  rule.mix.forEach((share, c) => {
    if (share > (rule.mix[lead] ?? 0)) lead = c;
  });
  return lead;
}

const within = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** The rungs of a ladder for a class: every `step` months up to `longest`, each moved to the nearest maturity the class comes in. */
export function ladderRungs(catalog: Catalog, classIndex: number, stepMonths: number, longestMonths: number): number[] {
  const c = catalog.securities[classIndex];
  if (!c) throw new RangeError(`no security class ${classIndex}`);
  const rungs: number[] = [];
  const add = (months: number) => {
    const rung = within(months, c.minMaturityMonths, c.maxMaturityMonths);
    if (rungs[rungs.length - 1] !== rung) rungs.push(rung);
  };
  for (let months = stepMonths; months < longestMonths; months += stepMonths) add(months);
  add(longestMonths);
  return rungs;
}

/**
 * `amount` spread over the rungs of a ladder so as to level what the bank holds of the class
 * from rung to rung: the emptiest rungs are filled first. A new ladder is built evenly; a full
 * one puts what comes due back at its long end.
 */
export function ladderPurchases(catalog: Catalog, book: SecuritiesBook, classIndex: number, designation: SecurityDesignation, rungs: readonly number[], amount: number): SecurityPurchase[] {
  if (!(amount > 0) || rungs.length === 0) return [];
  // What is held, of either designation, between each rung and the one before it.
  const held = rungs.map(() => 0);
  for (const kind of ['afs', 'htm'] as const) {
    const l = securityLadder(classIndex, kind);
    const start = book.ladder.offsets[l] as number;
    let r = 0;
    for (let k = 0, length = book.ladder.months[l] as number; k < length && r < rungs.length; k++) {
      while (r < rungs.length && k + 1 > (rungs[r] as number)) r++;
      if (r < rungs.length) held[r] = (held[r] as number) + (book.ladder.balance[start + k] as number);
    }
  }
  // The level every rung filled comes up to.
  const order = held.map((_, r) => r).sort((a, b) => (held[a] as number) - (held[b] as number) || a - b);
  let level = 0;
  let below = 0;
  for (let n = 1; n <= order.length; n++) {
    below += held[order[n - 1] as number] as number;
    level = (amount + below) / n;
    const next = order[n];
    if (next === undefined || level <= (held[next] as number)) break;
  }
  const buys = rungs.map((_, r) => Math.max(0, Math.floor(level - (held[r] as number))));
  let placed = 0;
  for (const part of buys) placed += part;
  // The cents that rounding leaves go to the longest rung that is being bought.
  let last = buys.length - 1;
  while (last > 0 && buys[last] === 0) last--;
  buys[last] = (buys[last] as number) + (amount - placed);
  return rungs.flatMap((maturityMonths, r) => ((buys[r] as number) > 0 ? [{ classIndex, designation, maturityMonths, amount: buys[r] as number }] : []));
}

/** What every holding of the bank would fetch at given rates, cents. `passing` is for rates asked about once, such as a shock (`classMarketValue`). */
export function portfolioValue(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, passing = false): number {
  const afs = new Float64Array(catalog.securities.length);
  const htm = new Float64Array(catalog.securities.length);
  classMarketValues(catalog, book, rates, afs, htm, passing);
  let value = 0;
  for (let c = 0; c < afs.length; c++) value += (afs[c] as number) + (htm[c] as number);
  return value;
}

/** Where the portfolio stands, at market value. */
export interface PortfolioMeasures {
  /** Cents. */
  readonly value: number;
  /** By class, cents. */
  readonly byClass: readonly number[];
  /** By sector of `SECURITY_SECTORS`: its share of the portfolio. */
  readonly sectorShare: readonly number[];
  /** How far the portfolio's worth moves for a point on every rate, as a share of it, a year; and how that itself changes. Below zero convexity is a portfolio that loses more to a rise than it gains from a fall. */
  readonly durationYears: number;
  readonly convexity: number;
}

export function portfolioMeasures(catalog: Catalog, book: SecuritiesBook, rates: MarketRates): PortfolioMeasures {
  const shock = catalog.config.investment.durationShock;
  const afs = new Float64Array(catalog.securities.length);
  const htm = new Float64Array(catalog.securities.length);
  classMarketValues(catalog, book, rates, afs, htm);
  const byClass = catalog.securities.map((_, c) => (afs[c] as number) + (htm[c] as number));
  let value = 0;
  for (const held of byClass) value += held;
  const sectors = SECURITY_SECTORS.map(() => 0);
  byClass.forEach((held, c) => {
    const s = catalog.securitySector[c] as number;
    sectors[s] = (sectors[s] as number) + held;
  });
  if (!(value > 0)) return { value, byClass, sectorShare: sectors.map(() => 0), durationYears: 0, convexity: 0 };
  const down = portfolioValue(catalog, book, shiftRates(rates, -shock), true);
  const up = portfolioValue(catalog, book, shiftRates(rates, shock), true);
  return { value, byClass, sectorShare: sectors.map((held) => held / value), durationYears: (down - up) / (2 * value * shock), convexity: (down + up - 2 * value) / (value * shock * shock) };
}

/** The duration, years, of a new issue of a class bought today at a maturity, as it will be measured once it is in the book. */
export function newIssueDuration(catalog: Catalog, rates: MarketRates, classIndex: number, maturityMonths: number): number {
  const shock = catalog.config.investment.durationShock;
  const coupon = securityYield(catalog, rates, classIndex, maturityMonths);
  const k = maturityMonths - 1;
  const price = (at: MarketRates) => holdingPrice(catalog, at, classIndex, coupon, k, 1, 1);
  const base = price(rates);
  return base > 0 ? (price(shiftRates(rates, -shock)) - price(shiftRates(rates, shock))) / (2 * base * shock) : 0;
}

/** The maturity a bullet class comes in whose duration is nearest `years`. */
export function maturityForDuration(catalog: Catalog, rates: MarketRates, classIndex: number, years: number): number {
  const c = catalog.securities[classIndex];
  if (!c) throw new RangeError(`no security class ${classIndex}`);
  let low = c.minMaturityMonths;
  let high = c.maxMaturityMonths;
  // The shortest maturity whose duration is at least what is wanted; duration lengthens with maturity.
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (newIssueDuration(catalog, rates, classIndex, middle) >= years) high = middle;
    else low = middle + 1;
  }
  if (low > c.minMaturityMonths && Math.abs(newIssueDuration(catalog, rates, classIndex, low - 1) - years) <= Math.abs(newIssueDuration(catalog, rates, classIndex, low) - years)) return low - 1;
  return low;
}

/**
 * What a rule buys with `amount`, cents, in `period`: its mix of classes, a pool as a new issue at
 * its full term, a bullet where the rule's method puts it. While the bank may hold nothing to
 * maturity, what the rule would hold to maturity is bought for sale.
 */
export function plannedPurchases(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, rule: InvestRule, amount: number, period: number): SecurityPurchase[] {
  if (!(amount > 0)) return [];
  const designation: SecurityDesignation = rule.designation === 'htm' && !heldToMaturityOpen(book, period) ? 'afs' : rule.designation;
  const parts = allocate(cents(amount), rule.mix);
  const purchases: SecurityPurchase[] = [];
  // The maturity that brings the portfolio to its duration, where that is the method: what the pools bought add is allowed for.
  let wanted = 0;
  if (rule.method === 'duration') {
    const now = portfolioMeasures(catalog, book, rates);
    let pools = 0;
    let poolYears = 0;
    parts.forEach((part, c) => {
      const term = catalog.securities[c]?.maxMaturityMonths ?? 0;
      if (part > 0 && catalog.securityPool[c]) {
        pools += part;
        poolYears += part * newIssueDuration(catalog, rates, c, term);
      }
    });
    const bullets = amount - pools;
    wanted = bullets > 0 ? (rule.durationYears * (now.value + amount) - now.durationYears * now.value - poolYears) / bullets : 0;
  }
  parts.forEach((part, classIndex) => {
    const c = catalog.securities[classIndex];
    if (!c || !(part > 0)) return;
    if (catalog.securityPool[classIndex]) purchases.push({ classIndex, designation, maturityMonths: c.maxMaturityMonths, amount: part });
    else if (rule.method === 'ladder') purchases.push(...ladderPurchases(catalog, book, classIndex, designation, ladderRungs(catalog, classIndex, rule.ladderStepMonths, rule.maturityMonths), part));
    else if (rule.method === 'duration') purchases.push({ classIndex, designation, maturityMonths: maturityForDuration(catalog, rates, classIndex, wanted), amount: part });
    else purchases.push({ classIndex, designation, maturityMonths: within(rule.maturityMonths, c.minMaturityMonths, c.maxMaturityMonths), amount: part });
  });
  return purchases;
}

/** The investment policy: what the board lets the portfolio be. */
export interface InvestmentLimits {
  /** The longest duration of the portfolio, years. */
  durationYears: number;
  /** The most of the portfolio, at market value, in each sector. */
  sectors: Record<SecuritySector, number>;
  /** By class: whether the bank may hold it. */
  allowed: boolean[];
}

/** The policy a bank opens with. */
export function houseInvestmentLimits(catalog: Catalog): InvestmentLimits {
  const { limits } = catalog.config.investment;
  return { durationYears: limits.durationYears.house, sectors: Object.fromEntries(SECURITY_SECTORS.map((sector) => [sector, limits.sectors[sector].house])) as Record<SecuritySector, number>, allowed: [...catalog.securityAllowed] };
}

/** The limits of the policy, in the order `investmentBreaches` gives them: the duration, each sector, each class. */
export function investmentLimitIds(catalog: Catalog): string[] {
  return ['duration', ...SECURITY_SECTORS.map((sector) => `sector.${sector}`), ...catalog.securities.map((c) => `class.${c.id}`)];
}

/** By limit: true where the portfolio stands outside it. A bank that holds nothing is outside none. */
export function investmentBreaches(catalog: Catalog, measures: PortfolioMeasures, limits: InvestmentLimits): boolean[] {
  const held = measures.value > 0;
  // A share is outside its limit by more than the rounding of a cent.
  const over = (share: number, most: number) => held && share > most + 1e-9;
  return [held && measures.durationYears > limits.durationYears + 1e-9, ...SECURITY_SECTORS.map((sector, s) => over(measures.sectorShare[s] ?? 0, limits.sectors[sector])), ...catalog.securities.map((_, c) => (measures.byClass[c] ?? 0) > 0 && limits.allowed[c] !== true)];
}

/** What each limit is measured by: the portfolio's duration in years, a sector's share of it, a class's share of it. */
export function investmentMeasure(catalog: Catalog, measures: PortfolioMeasures, at: number): number {
  if (at === 0) return measures.durationYears;
  if (at <= SECURITY_SECTORS.length) return measures.sectorShare[at - 1] ?? 0;
  return measures.value > 0 ? (measures.byClass[at - 1 - SECURITY_SECTORS.length] ?? 0) / measures.value : 0;
}

/** What a ticket quotes for a class at a maturity: the yield of a new issue, and its duration in years. */
export function quotedYield(catalog: Catalog, rates: MarketRates, classIndex: number, maturityMonths: number): { readonly yield: number; readonly durationYears: number } {
  return { yield: securityYield(catalog, rates, classIndex, maturityMonths), durationYears: newIssueDuration(catalog, rates, classIndex, maturityMonths) };
}
