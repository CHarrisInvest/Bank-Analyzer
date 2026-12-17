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
import { classMarketValues, heldToMaturityOpen, holdingPrice, securitiesCost, securityYield, shiftRates, type SecuritiesBook, type SecurityPurchase } from './securities-book';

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
  /** The share of the portfolio, at cost, the rule holds to maturity: each purchase is split so as to bring the portfolio toward it. */
  readonly heldToMaturityShare: number;
}

/** A rule that buys one class at one maturity. */
export function bulletRule(catalog: Catalog, classIndex: number, maturityMonths: number, designation: SecurityDesignation): InvestRule {
  const house = catalog.config.player.securitiesPolicy;
  return { mix: catalog.securities.map((_, c) => (c === classIndex ? 1 : 0)), method: 'bullet', maturityMonths, ladderStepMonths: house.ladderStepMonths, durationYears: house.durationYears, heldToMaturityShare: designation === 'htm' ? 1 : 0 };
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

type Notes=readonly {cost:number; mark:number; duration:number; convexity:number}[];
export function portfolioMeasures(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, notes:Notes=[]): PortfolioMeasures {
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
  let years=0,curvature=0;
  const corporate=SECURITY_SECTORS.indexOf('corporate');
  for(const note of notes){
    const price=note.cost+note.mark;
    value+=price;
    sectors[corporate]=Number(sectors[corporate])+price;
    years+=price*note.duration;
    curvature+=price*note.convexity;
  }
  if (!(value > 0)) return { value, byClass, sectorShare: sectors.map(() => 0), durationYears: 0, convexity: 0 };
  const down = portfolioValue(catalog, book, shiftRates(rates, -shock), true);
  const up = portfolioValue(catalog, book, shiftRates(rates, shock), true);
  const marked=notes.reduce((v,h)=>v+h.cost+h.mark,0);
  return { value, byClass, sectorShare: sectors.map((held) => held / value),
    durationYears: (down - up) / (2 * value * shock)+years/value,
    convexity: (down + up - 2 * (value-marked)) / (value * shock * shock)+curvature/value };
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
 * A rule's mix held to the investment policy (09 §2): nothing of a class the policy does not
 * allow, and no more of a sector than keeps it within its share of the portfolio once `amount` is
 * invested. What a class may not take goes to the rule's other classes in their proportions; what
 * none of them may take is not invested. Returns the mix of what is invested, and how much that is.
 */
export function mixWithinPolicy(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, mix: readonly number[], amount: number, limits: InvestmentLimits, notes:Notes=[]): { readonly mix: number[]; readonly amount: number } {
  const C = catalog.securities.length;
  const open = new Set<number>();
  for (let c = 0; c < C; c++) if ((mix[c] ?? 0) > 0 && limits.allowed[c] === true) open.add(c);
  const placed = new Array<number>(C).fill(0);
  if (!(amount > 0) || open.size === 0) return { mix: placed, amount: 0 };
  const afs = new Float64Array(C);
  const htm = new Float64Array(C);
  classMarketValues(catalog, book, rates, afs, htm);
  // What each sector may still take: its share of the portfolio as it will stand, less what it holds.
  const room = SECURITY_SECTORS.map(() => 0);
  let value = 0;
  for (let c = 0; c < C; c++) {
    const held = (afs[c] as number) + (htm[c] as number);
    value += held;
    room[catalog.securitySector[c] as number] = (room[catalog.securitySector[c] as number] as number) - held;
  }
  for(const note of notes){
    const sector=SECURITY_SECTORS.indexOf('corporate');
    value+=note.cost+note.mark;
    room[sector]=Number(room[sector])-note.cost-note.mark;
  }
  SECURITY_SECTORS.forEach((sector, s) => (room[s] = Math.max(0, (room[s] as number) + limits.sectors[sector] * (value + amount))));
  let left = amount;
  while (left > 0 && open.size > 0) {
    let weight = 0;
    const wanted = SECURITY_SECTORS.map(() => 0);
    for (const c of open) {
      weight += mix[c] as number;
      wanted[catalog.securitySector[c] as number] = (wanted[catalog.securitySector[c] as number] as number) + (mix[c] as number);
    }
    // A sector asked for more than it may take is filled to what it may, and the rest is shared among the others.
    let capped = false;
    const before = left;
    SECURITY_SECTORS.forEach((_, s) => {
      const share = wanted[s] as number;
      if (!(share > 0) || (before * share) / weight <= (room[s] as number) + 1e-6) return;
      for (const c of [...open]) {
        if (catalog.securitySector[c] !== s) continue;
        placed[c] = (placed[c] as number) + ((room[s] as number) * (mix[c] as number)) / share;
        open.delete(c);
      }
      left -= room[s] as number;
      room[s] = 0;
      capped = true;
    });
    if (capped) continue;
    for (const c of open) {
      const part = (left * (mix[c] as number)) / weight;
      placed[c] = (placed[c] as number) + part;
      room[catalog.securitySector[c] as number] = (room[catalog.securitySector[c] as number] as number) - part;
    }
    left = 0;
  }
  const invested = Math.floor(amount - Math.max(0, left));
  let total = 0;
  for (const part of placed) total += part;
  return { mix: total > 0 ? placed.map((part) => part / total) : placed, amount: total > 0 ? invested : 0 };
}

/**
 * What a rule buys with `amount`, cents, in `period`: its mix of classes, a pool as a new issue at
 * its full term, a bullet where the rule's method puts it. Each purchase is split between held to
 * maturity and for sale so as to bring the portfolio toward the share the rule holds to maturity;
 * while the bank may hold nothing to maturity, all of it is bought for sale. With `limits`, the
 * rule is held to the investment policy: its mix (`mixWithinPolicy`), and where what it would buy
 * would take the portfolio past the policy's duration, its bullets are bought at the maturity
 * that keeps it there.
 */
export function plannedPurchases(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, rule: InvestRule, amount: number, period: number, limits: InvestmentLimits | null = null, notes:Notes=[]): SecurityPurchase[] {
  if (!(amount > 0)) return [];
  const held = limits ? mixWithinPolicy(catalog, book, rates, rule.mix, amount, limits,notes) : { mix: rule.mix, amount };
  const invested = held.amount;
  if (!(invested > 0)) return [];
  const parts = allocate(cents(invested), held.mix);
  type Bought = { classIndex: number; maturityMonths: number; amount: number };
  const plan = (method: InvestMethod, durationYears: number): Bought[] => {
    const bought: Bought[] = [];
    // The maturity that brings the portfolio to its duration, where that is the method: what the pools bought add is allowed for.
    let wanted = 0;
    if (method === 'duration') {
      const now = portfolioMeasures(catalog, book, rates,notes);
      let pools = 0;
      let poolYears = 0;
      parts.forEach((part, c) => {
        const term = catalog.securities[c]?.maxMaturityMonths ?? 0;
        if (part > 0 && catalog.securityPool[c]) {
          pools += part;
          poolYears += part * newIssueDuration(catalog, rates, c, term);
        }
      });
      const bullets = invested - pools;
      wanted = bullets > 0 ? (durationYears * (now.value + invested) - now.durationYears * now.value - poolYears) / bullets : 0;
    }
    parts.forEach((part, classIndex) => {
      const c = catalog.securities[classIndex];
      if (!c || !(part > 0)) return;
      if (catalog.securityPool[classIndex]) bought.push({ classIndex, maturityMonths: c.maxMaturityMonths, amount: part });
      else if (method === 'ladder') for (const rung of ladderPurchases(catalog, book, classIndex, 'afs', ladderRungs(catalog, classIndex, rule.ladderStepMonths, rule.maturityMonths), part)) bought.push({ classIndex, maturityMonths: rung.maturityMonths, amount: rung.amount });
      else if (method === 'duration') bought.push({ classIndex, maturityMonths: maturityForDuration(catalog, rates, classIndex, wanted), amount: part });
      else bought.push({ classIndex, maturityMonths: within(rule.maturityMonths, c.minMaturityMonths, c.maxMaturityMonths), amount: part });
    });
    return bought;
  };
  let bought = plan(rule.method, limits ? Math.min(rule.durationYears, limits.durationYears) : rule.durationYears);
  if (limits && rule.method !== 'duration') {
    // The portfolio is measured only where what is bought is itself longer than the policy allows: nothing shorter can take a portfolio past it.
    let years = 0;
    for (const entry of bought) years += entry.amount * newIssueDuration(catalog, rates, entry.classIndex, entry.maturityMonths);
    if (years > limits.durationYears * invested) {
      const now = portfolioMeasures(catalog, book, rates,notes);
      if (now.durationYears * now.value + years > limits.durationYears * (now.value + invested)) bought = plan('duration', limits.durationYears);
    }
  }
  // The same share of every purchase is held to maturity: what brings the portfolio, at cost, to the rule's share.
  const cost = securitiesCost(catalog, book);
  const toMaturity = rule.heldToMaturityShare > 0 && heldToMaturityOpen(book, period) ? Math.min(invested, Math.max(0, Math.round(rule.heldToMaturityShare * (cost.afs + cost.htm + invested+notes.reduce((v,h)=>v+h.cost,0))) - cost.htm)) : 0;
  const purchases: SecurityPurchase[] = [];
  let kept = 0;
  bought.forEach((entry, at) => {
    const last = at === bought.length - 1;
    const part = toMaturity >= invested ? entry.amount : last ? Math.min(entry.amount, toMaturity - kept) : Math.min(entry.amount, Math.floor((entry.amount * toMaturity) / invested));
    kept += part;
    if (part > 0) purchases.push({ classIndex: entry.classIndex, designation: 'htm', maturityMonths: entry.maturityMonths, amount: part });
    if (entry.amount > part) purchases.push({ classIndex: entry.classIndex, designation: 'afs', maturityMonths: entry.maturityMonths, amount: entry.amount - part });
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
