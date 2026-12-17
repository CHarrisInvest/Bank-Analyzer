/**
 * Read model for Treasury > Securities and the trade ticket (09_securities_alm_irr.md §7;
 * 19_ui_ux_spec.md §3): the holdings lot by lot and class by class, what they are worth and how
 * they answer to rates, the principal they will repay month by month, what a new issue of each
 * class yields today, the investment policy and where the portfolio stands against it, and the
 * bank's capital all in. Dollars.
 */
import { SECURITY_SECTORS, type SecuritySector, type SecurityTax } from '@denovo/config';
import { securityLadder, type Catalog, type SecurityDesignation } from '../bank/catalog';
import { investmentBreaches, investmentLimitIds, investmentMeasure, portfolioMeasures, quotedYield } from '../bank/investing';
import { hedgeOci } from '../bank/hedges';
import { totalAssets } from '../bank/measures';
import { collateralPosition } from '../bank/pledging';
import { cprOf } from '../bank/prepayment';
import { heldToMaturityGain, heldToMaturityOpen, holdingPrice, poolSmm, securitiesCost, securityYield, shiftRates, spreadMultiple } from '../bank/securities-book';
import { balanceLeft } from '../credit/model';
import { scheduledPrincipalShare } from '../kernels/loan-kernels';
import type { SecurityOrder } from './decisions';
import type { GameState } from './state';

const CENTS = 100;
/** The maturities a ticket quotes, months: each class shows those it comes in. */
const QUOTED_MONTHS = [3, 6, 12, 24, 36, 60, 84, 120, 180, 360];

/** One holding: a class, a designation and a month due, with the average coupon of what is in it. */
export interface SecurityLotView {
  readonly classId: string;
  readonly issuer?:number;
  readonly designation: SecurityDesignation;
  /** The month of the game at whose start it comes due (a pool: makes its last payment), and the months from the coming month until then. */
  readonly dueMonth: number;
  readonly monthsLeft: number;
  readonly par: number;
  /** What it pays, and what a new issue like it would yield today. */
  readonly coupon: number;
  readonly marketYield: number;
  readonly marketValue: number;
  /** Market value less what it is carried at. */
  readonly unrealized: number;
  readonly durationYears: number;
  readonly convexity: number;
  /** For a holding moved to held to maturity: what it was worth over (below zero: under) its cost when moved, not yet amortized. */
  readonly frozen: number;
  /** For a pool: the share that prepays in a year at today's rates, once it is old enough to answer to them in full: the pace its price is reckoned on. */
  readonly prepaymentCpr: number | null;
}

export interface SecurityClassView {
  readonly id: string;
  readonly name: string;
  readonly sector: SecuritySector;
  readonly pool: boolean;
  readonly tax: SecurityTax;
  readonly riskWeight: number;
  readonly minMaturityMonths: number;
  readonly maxMaturityMonths: number;
  /** Whether the investment policy lets the bank hold it. */
  readonly allowed: boolean;
  readonly availableForSale: number;
  readonly heldToMaturity: number;
  readonly marketValue: number;
  readonly unrealized: number;
  /** The average coupon of what is held; 0 where nothing is. */
  readonly bookYield: number;
  /** Its share of the portfolio, at market value. */
  readonly share: number;
  /** What a new issue yields today at the maturities it comes in, with the duration it would add. */
  readonly quotes: readonly { readonly maturityMonths: number; readonly yield: number; readonly durationYears: number }[];
}

export interface InvestmentLimitView {
  /** "duration", or "sector." and a sector's id. */
  readonly id: string;
  /** Years for the duration; otherwise a share of the portfolio. */
  readonly value: number;
  readonly limit: number;
  readonly lowest: number;
  readonly highest: number;
  readonly breached: boolean;
}

export interface SecuritiesView {
  readonly totals: {
    readonly par: number;
    readonly marketValue: number;
    readonly availableForSale: { readonly cost: number; readonly marketValue: number; readonly unrealized: number };
    /** Held to maturity: what it is carried at, what it would fetch, and the difference, which is in no account. */
    readonly heldToMaturity: { readonly carried: number; readonly marketValue: number; readonly unrealized: number };
    readonly bookYield: number;
    readonly durationYears: number;
    readonly convexity: number;
    readonly shareOfAssets: number | null;
    /** At market value: what pledges hold, and what of the securities for sale could be sold today. */
    readonly pledged: number;
    readonly freeToSell: number;
    readonly interestReceivable: number;
  };
  readonly classes: readonly SecurityClassView[];
  readonly lots: readonly SecurityLotView[];
  /** Principal the holdings are expected to repay in each of the coming months, the first being the coming month: what comes due, and what pools pay on schedule and ahead of it at today's rates. */
  readonly principalDue: readonly number[];
  /** What credit markets multiply a spread at rest by today: 1 in ordinary markets. */
  readonly spreadMultiple: number;
  readonly heldToMaturity: {
    /** False while the bank may put nothing into it, and the month it opens again. */
    readonly open: boolean;
    readonly opensMonth: number | null;
    /** A holding this close to its maturity may be sold out of it without tainting the rest; and how long a taint closes it. */
    readonly nearMaturityMonths: number;
    readonly taintMonths: number;
    /** What is frozen in equity of securities moved into it, not yet amortized. */
    readonly frozen: number;
  };
  /** Last month: principal of pools repaid on schedule and ahead of it, interest exempt from federal tax, gains less losses realized, and what was moved into and out of held to maturity. */
  readonly lastMonth: { readonly scheduled: number; readonly prepaid: number; readonly exemptInterest: number; readonly realized: number; readonly transferred: number; readonly reclassified: number };
  /** The investment policy: the duration and each sector against its limit. Which classes it allows is on each class. */
  readonly policy: { readonly limits: readonly InvestmentLimitView[]; readonly breaches: readonly string[] };
  /**
   * Capital all in (09 §3), as last measured: regulatory common equity tier 1 beside what it is
   * with the marks it leaves out, on securities and on cash-flow hedges, after tax; null before the
   * first month end.
   */
  readonly allIn: {
    readonly cet1: number;
    readonly cet1Ratio: number;
    readonly cet1AllIn: number;
    readonly cet1AllInRatio: number;
    readonly tangibleEquityRatio: number;
    readonly tangibleEquityAllInRatio: number;
    /** The marks themselves, before tax: on securities for sale, frozen on those moved to held to maturity, and unrecorded on those held to maturity. */
    readonly availableForSaleGain: number;
    readonly frozenGain: number;
    readonly heldToMaturityGain: number;
    /** What cash-flow hedges hold in accumulated other comprehensive income, before tax (09 §3, §6). */
    readonly hedgeGain: number;
    /** What the marks take off regulatory capital, as a share of it: above zero for a loss. */
    readonly lossShareOfCapital: number;
  } | null;
  /** The trades queued for the coming month, as they were entered. */
  readonly orders: readonly SecurityOrder[];
}

export function securitiesView(catalog: Catalog, state: Pick<GameState, 'bank' | 'settings' | 'rates' | 'meta'>): SecuritiesView {
  const { bank, settings, rates } = state;
  const book = bank.securities;
  const period = state.meta.monthIndex;
  const { investment } = catalog.config;
  const shock = investment.durationShock;
  const down = shiftRates(rates, -shock);
  const up = shiftRates(rates, shock);
  const { offsets, balance, rate } = book.ladder;
  const lots: SecurityLotView[] = [];
  const due: number[] = [];
  const add = (month: number, amount: number) => {
    while (due.length <= month) due.push(0);
    due[month] = (due[month] as number) + amount;
  };
  let weighted = 0;
  const classes = catalog.securities.map((c, classIndex) => {
    let value = 0;
    let coupons = 0;
    const par = { afs: 0, htm: 0 };
    for (const designation of ['afs', 'htm'] as const) {
      const start = offsets[securityLadder(classIndex, designation)] as number;
      for (let k = 0; k < c.maxMaturityMonths; k++) {
        const held = balance[start + k] as number;
        if (held === 0) continue;
        const coupon = rate[start + k] as number;
        const made = book.made[start + k] as number;
        const price = (at: typeof rates) => holdingPrice(catalog, at, classIndex, coupon, k, held, made);
        const base = price(rates);
        const frozen = book.frozen[start + k] as number;
        const worth = Math.round(held * base);
        // A pool: its pace today, and the principal it is expected to repay month by month at that pace.
        const pool = catalog.securityPool[classIndex];
        let cpr: number | null = null;
        if (pool) {
          const payments = k + 1;
          const schedule = made > 0 ? made * balanceLeft(coupon, payments, c.maxMaturityMonths) : 0;
          const smm = poolSmm(catalog, classIndex, coupon, securityYield(catalog, rates, classIndex, payments), payments, schedule > 0 ? held / schedule : 1, 1, true);
          cpr = cprOf(smm);
          let owed = held;
          for (let m = 0; m <= k && owed > 0; m++) {
            const scheduled = owed * scheduledPrincipalShare(coupon, payments - m);
            const out = scheduled + (owed - scheduled) * smm;
            add(m, out);
            owed -= out;
          }
        } else add(k, held);
        lots.push({
          classId: c.id,
          designation,
          dueMonth: period + k,
          monthsLeft: k,
          par: held / CENTS,
          coupon,
          marketYield: securityYield(catalog, rates, classIndex, pool ? k + 1 : k),
          marketValue: worth / CENTS,
          unrealized: (worth - held - (designation === 'htm' ? frozen : 0)) / CENTS,
          durationYears: base > 0 ? (price(down) - price(up)) / (2 * base * shock) : 0,
          convexity: base > 0 ? (price(down) + price(up) - 2 * base) / (base * shock * shock) : 0,
          frozen: frozen / CENTS,
          prepaymentCpr: cpr,
        });
        par[designation] += held;
        value += worth;
        coupons += held * coupon;
      }
    }
    weighted += coupons;
    return { c, classIndex, par, value, coupons };
  });
  const notes=bank.finance.holdings;
  let face=0,marked=0,basis=0,accrued=0;
  for(const h of notes){
    const left=h.due-period;
    add(left,h.par);
    face+=h.par;
    marked+=h.cost+h.mark;
    basis+=h.cost;
    weighted+=h.par*h.coupon;
    accrued+=h.accrued;
    lots.push({issuer:h.issuer,classId:'sub_debt_banks',designation:'afs',dueMonth:h.due,monthsLeft:left,
      par:h.par/CENTS,coupon:h.coupon,marketYield:h.yield,marketValue:(h.cost+h.mark)/CENTS,
      unrealized:h.mark/CENTS,durationYears:h.duration,convexity:h.convexity,frozen:0,prepaymentCpr:null});
  }
  const measures = portfolioMeasures(catalog, book, rates,notes);
  const cost = securitiesCost(catalog, book);
  const position = collateralPosition(catalog, bank, rates);
  const assets = totalAssets(catalog, bank.ledger.balances);
  const unrecorded = heldToMaturityGain(catalog, book, rates);
  const breached = investmentBreaches(catalog, measures, settings.investmentLimits);
  const ids = investmentLimitIds(catalog);
  const { limits } = investment;
  const capital = bank.capital;
  return {
    totals: {
      par: (cost.afs + cost.htm+face) / CENTS,
      marketValue: measures.value / CENTS,
      availableForSale: { cost: (cost.afs+basis) / CENTS, marketValue: (position.availableForSale+marked) / CENTS, unrealized: (position.availableForSale - cost.afs+marked-basis) / CENTS },
      heldToMaturity: { carried: (cost.htm + book.frozenTotal) / CENTS, marketValue: position.heldToMaturity / CENTS, unrealized: unrecorded / CENTS },
      bookYield: cost.afs + cost.htm+basis > 0 ? weighted / (cost.afs + cost.htm+basis) : 0,
      durationYears: measures.durationYears,
      convexity: measures.convexity,
      shareOfAssets: assets > 0 ? (cost.afs + cost.htm + book.unrealized + book.frozenTotal+marked) / assets : null,
      pledged: Math.min(measures.value-marked, measures.value-marked - Math.max(0, position.spare)) / CENTS,
      freeToSell: position.freeToSell / CENTS,
      interestReceivable: (book.accrued+accrued) / CENTS,
    },
    classes: classes.map(({ c, classIndex, par, value, coupons }) => ({
      id: c.id,
      name: c.name,
      sector: c.sector,
      pool: c.pool !== undefined,
      tax: c.tax,
      riskWeight: c.riskWeight,
      minMaturityMonths: c.minMaturityMonths,
      maxMaturityMonths: c.maxMaturityMonths,
      allowed: settings.investmentLimits.allowed[classIndex] === true,
      availableForSale: par.afs / CENTS,
      heldToMaturity: par.htm / CENTS,
      marketValue: value / CENTS,
      unrealized: (value - par.afs - par.htm) / CENTS,
      bookYield: par.afs + par.htm > 0 ? coupons / (par.afs + par.htm) : 0,
      share: measures.value > 0 ? value / measures.value : 0,
      quotes: [...new Set([c.minMaturityMonths, ...QUOTED_MONTHS.filter((m) => m > c.minMaturityMonths && m < c.maxMaturityMonths), c.maxMaturityMonths])].map((maturityMonths) => ({ maturityMonths, ...quotedYield(catalog, rates, classIndex, maturityMonths) })),
    })),
    lots,
    principalDue: due.map((amount) => Math.round(amount) / CENTS),
    spreadMultiple: spreadMultiple(catalog, rates),
    heldToMaturity: { open: heldToMaturityOpen(book, period), opensMonth: heldToMaturityOpen(book, period) ? null : book.heldToMaturityFrom, nearMaturityMonths: investment.heldToMaturity.nearMaturityMonths, taintMonths: investment.heldToMaturity.taintMonths, frozen: book.frozenTotal / CENTS },
    lastMonth: { scheduled: book.month.scheduled / CENTS, prepaid: book.month.prepaid / CENTS, exemptInterest: (book.month.exemptQualified + book.month.exemptOther) / CENTS, realized: book.month.realized / CENTS, transferred: book.month.transferred / CENTS, reclassified: book.month.reclassified / CENTS },
    policy: {
      limits: [
        { id: 'duration', value: investmentMeasure(catalog, measures, 0), limit: settings.investmentLimits.durationYears, lowest: limits.durationYears.lowest, highest: limits.durationYears.highest, breached: breached[0] ?? false },
        ...SECURITY_SECTORS.map((sector, s) => ({ id: `sector.${sector}`, value: investmentMeasure(catalog, measures, 1 + s), limit: settings.investmentLimits.sectors[sector], lowest: limits.sectors[sector].lowest, highest: limits.sectors[sector].highest, breached: breached[1 + s] ?? false })),
      ],
      breaches: ids.filter((_, at) => breached[at]),
    },
    allIn: capital
      ? {
          cet1: capital.cet1 / CENTS,
          cet1Ratio: capital.cet1Ratio,
          cet1AllIn: capital.cet1AllIn / CENTS,
          cet1AllInRatio: capital.cet1AllInRatio,
          tangibleEquityRatio: capital.tangibleEquityRatio,
          tangibleEquityAllInRatio: capital.tangibleEquityAllInRatio,
          availableForSaleGain: (book.unrealized+marked-basis) / CENTS,
          frozenGain: book.frozenTotal / CENTS,
          heldToMaturityGain: capital.heldToMaturityGain / CENTS,
          hedgeGain: hedgeOci(state.bank.hedges) / CENTS,
          lossShareOfCapital: capital.cet1 > 0 ? (capital.cet1 - capital.cet1AllIn) / capital.cet1 : 0,
        }
      : null,
    orders: settings.orders.map((order) => ({ ...order })),
  };
}
