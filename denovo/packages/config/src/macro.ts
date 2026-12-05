import { z } from 'zod';
import raw from '../data/macro/model.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/**
 * Parameters of the national economy (04_macro_economy.md §2-§3, appendix B §12). Rates, growth
 * rates, gaps and spreads are decimals per year (0.02 is 2%); a `Sd` is the standard deviation of
 * one month's random part unless it says otherwise; a `persistence` is how much of last month's
 * value carries into this month.
 */

const rate = z.number().min(-1).max(1);
const share = z.number().min(0).max(1);
const positive = z.number().positive();
const months = z.number().int().positive();
const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);

/** New-game setting that scales how eventful the economy is (21_new_game_and_onboarding.md §1). */
export const ECONOMIC_VOLATILITIES = ['calm', 'historical', 'turbulent'] as const;
export type EconomicVolatility = (typeof ECONOMIC_VOLATILITIES)[number];

/** A slow-moving level that wanders around its mean inside bounds. */
const slowLevel = z.strictObject({ mean: rate, persistence: share, sd: z.number().nonnegative(), min: rate, max: rate });

const severity = z.strictObject({
  id,
  /** Share of recessions of this severity under the Historical setting. */
  weight: share,
  /** Shortest and longest length, months. */
  months: z.tuple([months, months]).refine(([a, b]) => a <= b, 'shortest length must not exceed the longest'),
  /** Rise in the unemployment rate from the start of the recession to its peak. */
  unemploymentRise: z.number().positive().max(0.2),
  /** Change in each price index from the start to its low, before the recession type's multiple. */
  equity: z.number().min(-0.9).max(0),
  housePrices: z.number().min(-0.9).max(0),
  crePrices: z.number().min(-0.9).max(0),
  /** Added to the BBB spread at its widest, on top of what volatility adds. */
  spreadAdd: z.number().nonnegative().max(0.2),
  volatilityPeak: positive,
  /** Lets the Federal Reserve cut between meetings while it lasts. */
  crisis: z.boolean().optional(),
});

const recessionType = z.strictObject({
  id,
  weight: share,
  /** Below 1 the fall comes early in the recession; above 1 it comes late. */
  frontLoading: positive,
  durationScale: positive,
  /** How fast the economy closes its gap afterwards, against an ordinary recovery. */
  recoverySpeed: positive,
  /** Multiples of the severity's price changes and spread. */
  equity: z.number().nonnegative(),
  housePrices: z.number().nonnegative(),
  crePrices: z.number().nonnegative(),
  spread: z.number().nonnegative(),
  /** Added to the supply component of inflation, and to the term premium, at the start. */
  supplyAdd: rate,
  termPremiumAdd: rate,
  /** Change in the oil price over the recession. */
  oilChange: z.number().min(-0.9).max(3),
  crisis: z.boolean().optional(),
});

const shock = z.strictObject({
  id,
  /** Arrivals per year under the Historical setting. */
  perYear: z.number().nonnegative(),
  /** What it does on arrival, each scaled by the shock's random size. */
  oilChange: z.number().optional(),
  supply: rate.optional(),
  termPremium: rate.optional(),
  /** Points added to the volatility index. */
  volatility: z.number().optional(),
  /** Change in the equity index. */
  equity: z.number().min(-0.9).max(0.9).optional(),
  spread: rate.optional(),
  officePrices: z.number().min(-0.9).max(0.9).optional(),
  farmPrices: z.number().min(-0.9).max(0.9).optional(),
  /** Stress on bank funding markets, 0 to 1, read by deposits and bank debt in later phases. */
  bankStress: share.optional(),
  /** The recession hazard is multiplied by this at first, fading to 1 over `hazardMonths`. */
  hazardMultiple: positive,
  hazardMonths: months,
  /** Starts a recession of the named type outright, with this probability. */
  recession: z.strictObject({ type: id, probability: share }).optional(),
  /** Lets the Federal Reserve cut between meetings. */
  crisis: z.boolean().optional(),
});

const volatilitySetting = z.strictObject({
  /** Multiples of shock arrivals, the recession hazard, and every monthly random part. */
  shockRate: z.number().nonnegative(),
  hazard: positive,
  noise: positive,
  /** Moves recession weight toward mild (negative) or severe (positive). */
  severityTilt: z.number().min(-2).max(2),
});

/** What an auxiliary series responds to. Gaps and growth rates are decimals per year. */
export const MACRO_INPUTS = [
  'constant',
  'outputGap',
  'gapChange',
  'unemploymentGap',
  'inflationGap',
  'mortgageRateGap',
  'policyRate',
  'policyRateGap',
  'spreadGap',
  'housePriceGrowth',
  'equityReturn12m',
  'recession',
  'supply',
  'tightening',
  'nominalIncomeGrowth',
  'farmPriceGrowth',
  'balanceSheet',
] as const;
export type MacroInput = (typeof MACRO_INPUTS)[number];

const driver = z.strictObject({ input: z.enum(MACRO_INPUTS), weight: z.number() });

/**
 * A series that follows the core economy by a simple rule (04_macro_economy.md §1.2).
 * `level`: grows at `trend` plus its drivers, a year, with a monthly random part in logs.
 * `target`: moves a share `speed` of the way each month toward `base` times e^(drivers), or
 * toward `base` plus the drivers when `additive`.
 */
const auxiliary = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('level'),
    id,
    /** The series of the starting data to begin from, when it is not named like this one. */
    dataSeries: id.optional(),
    trend: rate,
    noiseSd: z.number().nonnegative(),
    drivers: z.array(driver),
    /** Pulls the level toward an anchor that itself grows. */
    reversion: z.strictObject({ anchor: positive, speed: share, anchorGrowth: rate }).optional(),
    /** Where it starts when the starting data has no such series. */
    start: positive,
  }),
  z.strictObject({
    kind: z.literal('target'),
    id,
    dataSeries: id.optional(),
    additive: z.boolean().optional(),
    base: z.number(),
    speed: share,
    noiseSd: z.number().nonnegative(),
    drivers: z.array(driver),
    start: z.number(),
    lowest: z.number().optional(),
    highest: z.number().optional(),
  }),
]);
export type AuxiliarySeries = z.infer<typeof auxiliary>;

export const macroModelSchema = versioned(1, {
  /** Months of every series kept in the game state. */
  historyMonths: z.number().int().min(60),
  /** Entries of economic news kept in the game state. */
  newsKept: z.number().int().min(1),
  regime: z.strictObject({
    /** Months after a recession counted as recovery, and the ages at which an expansion is called mid and late. */
    recoveryMonths: months,
    earlyMonths: months,
    midMonths: months,
    /** Chance each month that a young, balanced expansion ends. */
    baseHazardMonthly: share,
    /** No recession is shorter or longer than this, whatever its severity and type, months. */
    lengthMonths: z.tuple([months, months]),
    /** The hazard grows by `perMonth` of itself for each month of age past `startMonths`. */
    ageHazard: z.strictObject({ startMonths: months, perMonth: z.number().nonnegative() }),
    recoveryHazardMultiple: share,
    /** Exponents of the imbalances that raise the hazard, and the most they can multiply it by. */
    imbalance: z.strictObject({
      creditGap: z.number(),
      curveInversionYears: z.number(),
      equityOvervaluation: z.number(),
      policyTightness: z.number(),
      oilShock: z.number(),
      /** The oil price's rise over a year above which it counts. */
      oilShockThreshold: z.number().nonnegative(),
      maxMultiple: z.number().min(1),
    }),
    /** Share of a recession's rise in unemployment that comes on top of what the output gap explains. */
    wedgeShare: share,
    severities: z.array(severity).min(1),
    types: z.array(recessionType).min(1),
    /** How long after a turning point the dating committee announces it, months. */
    dating: z.strictObject({ peakLagMonths: z.tuple([months, months]), troughLagMonths: z.tuple([months, months]) }),
  }),
  real: z.strictObject({
    gapPersistence: share,
    recoveryGapPersistence: share,
    gapNoisePersistence: share,
    gapNoiseSd: z.number().nonnegative(),
    /** Where the output gap heads in each stage of an expansion. */
    expansionGapTargets: z.strictObject({ recovery: rate, early: rate, mid: rate, late: rate }),
    potentialGrowth: slowLevel,
    nairu: z.strictObject({ mean: share, driftSdAnnual: z.number().nonnegative(), min: share, max: share }),
    okun: positive,
    unemploymentNoiseSd: z.number().nonnegative(),
    wedgePersistence: share,
    /** Real disposable income: share of GDP growth passed through, transfers a year in a recession, monthly noise at a yearly rate. */
    income: z.strictObject({ gdpBeta: share, recessionTransfers: rate, noiseSd: z.number().nonnegative() }),
  }),
  prices: z.strictObject({
    target: rate,
    persistence: share,
    /** Added to yearly inflation each month per unit of output gap. */
    phillipsSlope: z.number().nonnegative(),
    noiseSd: z.number().nonnegative(),
    /** Monthly consumer price inflation around its trend, at a yearly rate. */
    measurementNoiseSd: z.number().nonnegative(),
    /** Share of a month's oil price change that shows in that month's consumer prices. */
    oilPassThrough: z.number().nonnegative(),
    expectationsLookbackMonths: months,
    supply: z.strictObject({ persistence: share, noiseSd: z.number().nonnegative() }),
    /** How well expectations stay at the target: lost while inflation runs high, regained when it falls. */
    credibility: z.strictObject({ erodeAbove: rate, erodeAfterMonths: months, erodePerMonth: share, recoverBelow: rate, recoverPerMonth: share, min: share }),
    minTrend: rate,
    maxTrend: rate,
  }),
  fed: z.strictObject({
    /** Months of the year with a scheduled meeting. */
    meetingMonths: z.array(z.number().int().min(1).max(12)).min(1),
    neutralReal: slowLevel,
    inflationWeight: z.number().nonnegative(),
    gapWeight: z.number().nonnegative(),
    /** Share of the distance to the rule's rate covered at each meeting. */
    smoothing: share,
    step: positive,
    rangeWidth: positive,
    lowestLower: rate,
    highestLower: rate,
    /** The effective rate over the bottom of the range; reserves and the discount rate against the top; prime over the top. */
    effectiveOverLower: rate,
    reservesUnderUpper: rate,
    discountOverUpper: rate,
    primeOverUpper: rate,
    sofrOverEffective: z.strictObject({ mean: rate, sd: z.number().nonnegative() }),
    /** The committee's lean, hawkish when positive: how it persists, and how often and how far it is reset. */
    stance: z.strictObject({ persistence: share, sd: z.number().nonnegative(), changesPerYear: z.number().nonnegative(), changeSd: z.number().nonnegative(), limit: positive }),
    /** Cuts between meetings in a crisis: when equities fall or spreads jump this much in a month. */
    emergency: z.strictObject({ equityReturn: z.number().max(0), spreadJump: positive, cut: positive, largestCut: positive }),
    /** The balance sheet, from −1 (buying) to `runoffLevel` (shrinking), and what a unit of it adds to the term premium. */
    balanceSheet: z.strictObject({ easeSpeed: share, tightenSpeed: share, runoffLevel: share, termPremiumEffect: rate }),
  }),
  curve: z.strictObject({
    /** Maturities published, months, ascending. */
    tenorsMonths: z.array(months).min(3),
    /** Nelson-Siegel decay per month of maturity. */
    decayPerMonth: positive,
    /** How the market weighs today's rate, the rule's rate and the long-run rate in its 10-year average. */
    expectedPolicyWeights: z
      .strictObject({ policy: share, target: share, longRun: share })
      .refine((w) => Math.abs(w.policy + w.target + w.longRun - 1) < 1e-9, 'weights must add to 1'),
    termPremium: z.strictObject({ mean: rate, sd: z.number().nonnegative(), persistence: share, inflationLoading: z.number().nonnegative(), inflationThreshold: rate }),
    curvature: z.strictObject({ mean: rate, persistence: share, sd: z.number().nonnegative() }),
    /** How slowly a maturity's gap to the fitted curve closes. */
    residualPersistence: share,
    longEndPremium: z.array(z.strictObject({ months, premium: rate })),
    lowestYield: rate,
  }),
  volatility: z.strictObject({
    mean: positive,
    persistence: share,
    noiseSd: z.number().nonnegative(),
    /** Points added per unit of a month's equity loss beyond `lossThreshold`. */
    perPointOfLoss: z.number().nonnegative(),
    lossThreshold: z.number().nonnegative(),
    lowest: positive,
    /** In a recession: the share of its length over which volatility climbs to its peak, and the share of the peak left at the end. */
    recessionRampShare: share,
    recessionEndShare: share,
  }),
  equity: z.strictObject({
    drift: z.strictObject({ expansion: rate, recovery: rate }),
    volatility: z.strictObject({ expansion: positive, recession: positive, recovery: positive }),
    /** Growth of the level prices are judged against. */
    trendGrowth: rate,
    /** In a recession: how far through it the low comes, and how much of the fall is regained by its end. */
    troughAtShare: share,
    reboundShare: share,
  }),
  spreads: z.strictObject({
    bbb: z.strictObject({ base: rate, perVolatilityPoint: z.number().nonnegative(), residualPersistence: share, noiseSd: z.number().nonnegative(), lowest: rate }),
    mortgage: z.strictObject({ mean: rate, perVolatilityPoint: z.number().nonnegative(), residualPersistence: share, noiseSd: z.number().nonnegative(), lowest: rate, highest: rate }),
  }),
  housing: z.strictObject({
    momentum: share,
    noiseSd: z.number().nonnegative(),
    /** Monthly price growth per unit that affordability stands below (stress above) its norm. */
    affordabilitySensitivity: z.number().nonnegative(),
    normalMortgageRate: rate,
    mortgageTermMonths: months,
    /** A recession's fall in prices is spread over this multiple of its length. */
    recessionAftermathMultiple: z.number().min(1),
    /** Share of nominal income growth that prices follow in the long run. */
    realIncomeTrendShare: share,
  }),
  commercialRealEstate: z.strictObject({
    /** Price change per unit change in the rate anchor (a duration). */
    rateSensitivity: z.number().nonnegative(),
    rateAnchorSpeed: share,
    /** Weight of the BBB spread beside the 10-year yield in the rate anchor. */
    spreadWeight: z.number().nonnegative(),
    gapSensitivity: z.number().nonnegative(),
    vacancySensitivity: z.number().nonnegative(),
    vacancySpeed: share,
    /** Share of the gap between a property type's price and its fair value closed each month, outside a recession's aftermath. */
    fairValueSpeed: share,
    noiseSd: z.number().nonnegative(),
    recessionAftermathMultiple: z.number().min(1),
    types: z
      .array(
        z.strictObject({
          id,
          /** Share of the all-property index. */
          weight: share,
          vacancy: share,
          vacancyNorm: share,
          vacancyPerGap: z.number().nonnegative(),
          /** Yearly price drift apart from everything else: the structural change in the property type. */
          headwind: rate,
          recessionMultiple: z.number().nonnegative(),
        }),
      )
      .min(1)
      .refine((types) => Math.abs(types.reduce((sum, t) => sum + t.weight, 0) - 1) < 1e-9, 'property type weights must add to 1'),
  }),
  creditCycle: z.strictObject({
    /** Credit against income, against its trend. */
    creditGap: z.strictObject({ persistence: share, expansionDrift: rate, recessionDrift: rate, noiseSd: z.number().nonnegative(), limit: positive }),
    /** Net share of banks tightening lending standards. */
    tightening: z.strictObject({
      persistence: share,
      base: rate,
      perRecessionProbability: z.number(),
      inRecession: z.number(),
      /** Per unit of the industry's yearly loss rate above normal, fed back from the banks. */
      perIndustryLossRate: z.number().nonnegative(),
      noiseSd: z.number().nonnegative(),
      lowest: z.number().min(-1),
      highest: z.number().max(1),
    }),
    /** Share of applicants moving from the best credit tiers to the weakest, per unit of unemployment over its natural rate. */
    applicantShift: z.strictObject({ perUnemploymentGap: z.number().nonnegative(), highest: share }),
  }),
  shocks: z.array(shock),
  /** A shock's random size multiplies its effects, drawn evenly between these. */
  shockSize: z.strictObject({ lowest: positive, highest: positive }),
  bankStress: z.strictObject({ persistence: share }),
  volatilitySettings: z.strictObject({ calm: volatilitySetting, historical: volatilitySetting, turbulent: volatilitySetting }),
  /** Where things that the starting data cannot show are taken to stand. */
  initial: z.strictObject({
    outputGap: rate,
    /** Equity prices over their trend, in logs. */
    equityOvervaluation: rate,
    /** Cost of buying a house against income, against its norm: above 1 is stretched. */
    affordabilityStress: positive,
    supply: rate,
  }),
  auxiliary: z.array(auxiliary),
});
export type MacroModelConfig = z.infer<typeof macroModelSchema>;
export type RecessionSeverity = MacroModelConfig['regime']['severities'][number];
export type RecessionType = MacroModelConfig['regime']['types'][number];
export type ShockDefinition = MacroModelConfig['shocks'][number];

function checked(config: MacroModelConfig): MacroModelConfig {
  const issues: string[] = [];
  const unique = (what: string, ids: readonly string[]) => {
    if (new Set(ids).size !== ids.length) issues.push(`${what}: ids must be unique`);
  };
  unique('regime.severities', config.regime.severities.map((s) => s.id));
  unique('regime.types', config.regime.types.map((t) => t.id));
  unique('shocks', config.shocks.map((s) => s.id));
  unique('auxiliary', config.auxiliary.map((a) => a.id));
  for (const s of config.shocks) {
    if (s.recession && !config.regime.types.some((t) => t.id === s.recession?.type)) issues.push(`shocks.${s.id}: no recession type "${s.recession.type}"`);
  }
  const { tenorsMonths } = config.curve;
  if (tenorsMonths.some((m, i) => i > 0 && m <= (tenorsMonths[i - 1] as number))) issues.push('curve.tenorsMonths must ascend');
  for (const required of [3, 24, 120]) if (!tenorsMonths.includes(required)) issues.push(`curve.tenorsMonths must include ${required}`);
  if (config.regime.earlyMonths >= config.regime.midMonths || config.regime.recoveryMonths >= config.regime.earlyMonths) issues.push('regime: recoveryMonths < earlyMonths < midMonths');
  if (config.shockSize.lowest > config.shockSize.highest) issues.push('shockSize.lowest must not exceed highest');
  if (issues.length > 0) throw new Error(`Invalid config macro/model.json:\n${issues.map((i) => `  - ${i}`).join('\n')}`);
  return config;
}

export const macroModelConfig: MacroModelConfig = checked(parseConfig('macro/model.json', macroModelSchema, raw));
