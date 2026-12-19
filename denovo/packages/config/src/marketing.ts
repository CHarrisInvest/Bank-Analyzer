import { z } from 'zod';
import raw from '../data/customers/marketing.json' with { type: 'json' };
import { CUSTOMER_KINDS, HOLDINGS } from './customers';
import { parseConfig, versioned } from './parse';

/**
 * The channels a bank markets through (11 §4.1), in the order the state keeps them. Partnerships and
 * co-brands open with Phase 9's businesses; rate promotions are the deposit book's specials and
 * rates for new money (08 §3.1), priced there.
 */
export const MARKETING_CHANNELS = ['tv', 'display', 'social', 'search', 'mail', 'rateTables', 'leads', 'creators', 'content', 'community', 'events', 'referral', 'email', 'partnership', 'coBrand'] as const;
export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];
/** What each channel does in the funnel: builds a brand, brings applications, keeps a presence, works through relationships, or sells to the customers the bank has. */
export const MARKETING_ROLES = ['brand', 'performance', 'presence', 'relationship', 'retention'] as const;
export type MarketingRole = (typeof MARKETING_ROLES)[number];
/** What marketing is aimed at: a kind of customer and the product it is to open (11 §4.1's product × channel fit). */
export const MARKETING_TARGETS = ['checking', 'savings', 'certificates', 'mortgage', 'consumerLoans', 'wealth', 'smallBusiness', 'businessLoans', 'commercial', 'cards'] as const;
export type MarketingTarget = (typeof MARKETING_TARGETS)[number];
/** The simple settings' emphasis presets (11 §4.4). */
export const MARKETING_EMPHASES = ['balanced', 'depositGrowth', 'loanGrowth', 'feeBusinesses', 'brandBuilding', 'defendRetain'] as const;
export type MarketingEmphasis = (typeof MARKETING_EMPHASES)[number];

const share = z.number().min(0).max(1);
const positive = z.number().positive();
const dollars = z.number().min(0);
const perTarget = <T extends z.ZodType>(item: T) => z.strictObject(Object.fromEntries(MARKETING_TARGETS.map((t) => [t, item])) as Record<MarketingTarget, T>);
const someChannels = z.partialRecord(z.enum(MARKETING_CHANNELS), share);
const someTargets = z.partialRecord(z.enum(MARKETING_TARGETS), share);

const channel = z.strictObject({
  role: z.enum(MARKETING_ROLES),
  /** What a unit is and what it costs at the nation's price, dollars at opening prices (appendix B §8): shown beside the channel; the response reads `costPerAccount`. */
  unit: z.string().min(1),
  unitCost: dollars,
  /** Dollars of spend for each new account at the margin of a small budget, for a target it fits fully, at the nation's price, by a bank nobody knows: `costScale` of the target multiplies it. */
  costPerAccount: positive,
  /** The Hill response's shape: 1 bends from the first dollar; more than 1 needs weight before it works (11 §4.2). */
  shape: z.number().min(0.5).max(3),
  /** Of the month before's working spend, what carries into this month (adstock, appendix B §8). */
  carryover: z.number().min(0).max(0.95),
  /** How a unit's price rises with every bank's spend on the channel in a media market against the nation's, as a power (appendix B §8: paid search 0.6). */
  congestion: z.number().min(0).max(2),
  /** True where the spend can be aimed at the bank's counties; false where it buys the whole media market (local television, radio and outdoor), of which only the bank's reach answers. */
  targeted: z.boolean(),
  /** How much weaker than walk-ins the borrowers it brings are, in the economy's own measure of a downturn's shift of applicants (appendix B §3.2): 1 shifts them as a recession's peak does; below zero, stronger. */
  leadQuality: z.number().min(-1).max(2),
  /** What a share of the budget on it adds to unfair or deceptive practice risk (teasers, influencers, bought leads): 0 to 1. */
  udaap: share,
  /** The share of its spend that builds the brand of its media market (or, for a presence channel, of the county it is spent in). */
  brand: share,
  /** The share of the other banks' budgets spent on it. */
  otherBanks: share,
  /** How far it fits each target, 0 to 1 (11 §4.1: commercial and real estate lending fit mass media at about nothing). */
  fit: perTarget(share),
});

const target = z.strictObject({
  kind: z.enum(CUSTOMER_KINDS),
  holding: z.enum(HOLDINGS),
  /** Who it reaches: households, or businesses. */
  reach: z.enum(['households', 'businesses']),
  /** What a new account of it costs to win against a checking account: multiplies each channel's `costPerAccount`. */
  costScale: positive,
  /** The most new accounts a month one channel can bring, for each 1,000 households or businesses within the bank's reach, at full fit. */
  saturation: positive,
});

const emphasis = z.strictObject({ channels: someChannels, targets: someTargets });

/**
 * Marketing and brand (11_customers_satisfaction_marketing.md §4-§6; 05 §4.3; appendix B §8;
 * OWNER_DECISIONS.md 7.P4, 7.P5). Channels priced in each media market from every bank's spend,
 * the response of each to a bank's working spend, brand at county, media market and national level,
 * the simple and advanced settings, what the other banks spend, how results are measured and the
 * compliance overlay.
 */
export const marketingConfigSchema = versioned(1, {
  channels: z.strictObject(Object.fromEntries(MARKETING_CHANNELS.map((c) => [c, channel])) as Record<MarketingChannel, typeof channel>),
  targets: z.strictObject(Object.fromEntries(MARKETING_TARGETS.map((t) => [t, target])) as Record<MarketingTarget, typeof target>),
  emphases: z.strictObject(Object.fromEntries(MARKETING_EMPHASES.map((e) => [e, emphasis])) as Record<MarketingEmphasis, typeof emphasis>),
  /** The simple settings: the budget a year as a share of assets, its bounds, and what a bank opens with by business model. */
  budget: z.strictObject({ lowest: share, highest: share, opening: z.strictObject({ default: share, consumer: share, commercial: share }), emphasis: z.strictObject({ default: z.enum(MARKETING_EMPHASES), consumer: z.enum(MARKETING_EMPHASES), commercial: z.enum(MARKETING_EMPHASES) }) }),
  /** The advanced settings: the most lines, the most a line spends a month (dollars), and the most counties named beside the footprint. */
  advanced: z.strictObject({ lines: z.number().int().min(1).max(200), mostMonthly: positive, focusCounties: z.number().int().min(0).max(50) }),
  /** Who is within reach: households an office reaches at its weight (the offices' weight of `markets/dynamics.json`), businesses for each household, and where the market data carries no households, deposits for each household. */
  reach: z.strictObject({ householdsPerOffice: positive, businessesPerHousehold: share, depositsPerHousehold: positive }),
  /** What a channel can cost in a media market against the nation's price, however little or much is spent there. */
  prices: z.strictObject({ lowest: positive, highest: positive }),
  /** Creative wears out: what a channel's response loses for each month since it was last refreshed, the least it falls to, and what a refresh costs, dollars at opening prices. */
  fatigue: z.strictObject({ perMonth: share, least: share, refreshCost: dollars }),
  /**
   * Brand (11 §4.3, 05 §4.3): stocks of awareness from 0 to 1 that move toward what holds them up by `decay` a month. A county's by the bank's
   * offices (`perOffice` of the offices' weight, up to `presenceMost`), its presence channels' spend for each household (the most `communityMost`,
   * half of it at `communityHalf` dollars a month) and its retail customers' satisfaction (`perSatisfactionPoint` over the neutral score); a media
   * market's by its brand-building spend for each of the market's households (the most `marketMost`, half at `marketHalf`); the nation's by the
   * bank's assets (the most `nationalMost`, half at `nationalHalf`, dollars). A county counts its media market's at `spillover`. Brand multiplies
   * what performance channels bring by up to 1 + `synergy`, and brand built beyond what the offices alone make known multiplies the bank's pull by
   * e to `beta` for each unit; it adds `satisfactionPoints` to the brand and community driver for each unit.
   */
  brand: z.strictObject({
    decay: z.number().positive().max(0.2),
    perOffice: share,
    presenceMost: share,
    communityMost: share,
    communityHalf: positive,
    perSatisfactionPoint: z.number().min(0).max(0.05),
    marketMost: share,
    marketHalf: positive,
    nationalMost: share,
    nationalHalf: positive,
    spillover: share,
    synergy: z.number().min(0).max(3),
    beta: z.number().min(0).max(3),
    satisfactionPoints: z.number().min(0).max(10),
  }),
  /** Retention and cross-sell (11 §1.1): retention channels' spend a month for each customer the bank has; half their effect at `half` dollars; cross-sell raised by up to `crossSell`, attrition cut by up to `attrition`. */
  retention: z.strictObject({ half: positive, crossSell: share, attrition: share }),
  /** Rate tables answer only to a rate ranked near the top: the share they bring is a logistic of the bank's rate against the market's in dispersions, half at `half`, `steepness` its slope. */
  rateRank: z.strictObject({ half: z.number().min(-3).max(3), steepness: positive }),
  /**
   * What the bank sees of its results (11 §4.5): last-touch attribution credits each channel by its role's weight, and claims `organicClaim` of the
   * customers who would have come anyway for each share of the budget on performance channels; each figure is observed with `noise` (a share, as a
   * standard deviation) drawn in the game. The true incremental view needs the data warehouse of stage 6.
   */
  measurement: z.strictObject({ lastTouch: z.strictObject(Object.fromEntries(MARKETING_ROLES.map((r) => [r, z.number().min(0).max(5)])) as Record<MarketingRole, z.ZodNumber>), organicClaim: share, noise: share }),
  /**
   * The compliance overlay (11 §4.6): each channel spending on a product with disclosures costs `disclosurePerChannel` dollars a month at opening
   * prices plus `disclosureShare` of its spend (Reg DD, Reg Z); lending marketing whose share in low- and moderate-income counties falls under
   * `lowModerateShare` of the assessment area's is flagged (fair lending), and multiplies the consumer compliance program's odds of a finding by
   * 1 + `fairLendingOdds`; teaser-heavy promotion by 1 + `udaapOdds` times its share of the budget.
   */
  compliance: z.strictObject({ disclosurePerChannel: dollars, disclosureShare: share, lowModerateShare: share, fairLendingOdds: z.number().min(0).max(5), udaapOdds: z.number().min(0).max(5), line: z.string().min(1) }),
  /**
   * The other banks (11 §5, 14 §4.1): each starts at its filings' marketing over assets and moves toward that times what its funding need
   * (`perFundingGap` for each point of loans over deposits it has outgrown its start by) and its earnings (`perReturn` for each point of return on
   * assets over or under what it filed) call for, each against the banks' as a whole, `turnaround` of it under a public action and as much less as its capital plan holds its payout,
   * all scaled so that the banks together spend what they filed,
   * within `lowest` and `highest` times what it filed, by no more than `adjustment` of its budget a month. Its spend is spread over its counties by
   * its deposits at the start. A budget against what it filed multiplies its pull on what moves: its response (a Hill of its budget over `half`)
   * by `responseBeta` as a power, and its brand (a stock of the log of its budget over what it filed, moving by the brand's decay) by e to `brandBeta`.
   */
  otherBanks: z.strictObject({ adjustment: share, perFundingGap: z.number().min(0).max(10), perReturn: z.number().min(0).max(500), turnaround: share, lowest: share, highest: z.number().min(1).max(10), half: positive, responseBeta: z.number().min(0).max(3), brandBeta: z.number().min(0).max(3) }),
  /**
   * Phase 7's acceptance check (`pnpm sim:calibrate --layer operations`): what the default bank pays to win a customer of each kind named, all in
   * (its year's spend on the kind over the customers marketing truly won) and in dollars of the start, over each year of its game from its
   * second, within appendix B §8's anchors, dollars: the lowest and the highest.
   */
  check: z.strictObject({ anchors: z.partialRecord(z.enum(MARKETING_TARGETS), z.tuple([dollars, dollars])) }),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  if (config.prices.lowest > 1 || config.prices.highest < 1) ctx.addIssue({ code: 'custom', path: ['prices'], message: 'the nation\u2019s own price is within the bounds' });
  if (config.budget.lowest > config.budget.highest) ctx.addIssue({ code: 'custom', path: ['budget'], message: 'the lowest budget is under the highest' });
  for (const [model, value] of Object.entries(config.budget.opening)) if (value < config.budget.lowest || value > config.budget.highest) ctx.addIssue({ code: 'custom', path: ['budget', 'opening', model], message: 'a bank opens within the bounds' });
  const mix = Object.values(config.channels).reduce((sum, entry) => sum + entry.otherBanks, 0);
  if (Math.abs(mix - 1) > 1e-9) ctx.addIssue({ code: 'custom', path: ['channels'], message: `the other banks' budgets are spread over the channels in full (they add to ${mix})` });
  for (const [id, entry] of Object.entries(config.emphases)) {
    const total = Object.values(entry.channels).reduce((sum, value) => sum + (value ?? 0), 0);
    if (Math.abs(total - 1) > 1e-9) ctx.addIssue({ code: 'custom', path: ['emphases', id, 'channels'], message: `an emphasis spreads the budget over channels in full (they add to ${total})` });
    const aimed = Object.values(entry.targets).reduce((sum, value) => sum + (value ?? 0), 0);
    if (!(aimed > 0)) ctx.addIssue({ code: 'custom', path: ['emphases', id, 'targets'], message: 'an emphasis aims at some target' });
    // Every channel it spends on must reach some target it aims at, or bring the bank's customers back: money spent on no one is a mistake.
    for (const [c, value] of Object.entries(entry.channels)) {
      const spec = config.channels[c as MarketingChannel];
      if (!value || spec.role === 'retention') continue;
      if (!Object.entries(entry.targets).some(([t, weight]) => (weight ?? 0) > 0 && spec.fit[t as MarketingTarget] > 0)) ctx.addIssue({ code: 'custom', path: ['emphases', id, 'channels', c], message: `${c} fits none of the targets the emphasis aims at` });
    }
  }
  for (const [id, spec] of Object.entries(config.channels)) {
    const fits = Object.values(spec.fit).some((value) => value > 0);
    if (spec.role === 'retention' && fits) ctx.addIssue({ code: 'custom', path: ['channels', id, 'fit'], message: 'a retention channel sells to the bank’s own customers and wins no new ones' });
    if (spec.role !== 'retention' && !fits) ctx.addIssue({ code: 'custom', path: ['channels', id, 'fit'], message: 'a channel that wins customers fits some target' });
  }
  for (const [id, range] of Object.entries(config.check.anchors)) if (range && range[0] > range[1]) ctx.addIssue({ code: 'custom', path: ['check', 'anchors', id], message: 'an anchor runs from its lowest to its highest' });
  for (const [id, entry] of Object.entries(config.targets)) {
    if ((id==='cards')!==(entry.holding==='agentCard') || (id==='cards'&&entry.kind!=='households'))
      ctx.addIssue({code:'custom',path:['targets',id],message:'Agent cards belong to households only'});
    const business = entry.kind === 'smallBusinesses' || entry.kind === 'commercial' || entry.kind === 'municipal';
    if ((entry.reach === 'businesses') !== business) ctx.addIssue({ code: 'custom', path: ['targets', id, 'reach'], message: 'a target reaches the kind of customer it is aimed at' });
  }
});
export type MarketingConfig = z.infer<typeof marketingConfigSchema>;

export const marketingConfig: MarketingConfig = parseConfig('customers/marketing.json', marketingConfigSchema, raw);
