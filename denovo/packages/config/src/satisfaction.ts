import { z } from 'zod';
import raw from '../data/customers/satisfaction.json' with { type: 'json' };
import { CUSTOMER_KINDS } from './customers';
import { parseConfig, versioned } from './parse';
import { LOAN_FAMILIES } from './products';

/** The two scores (11 §2): retail (households and small businesses) and commercial (larger businesses, local governments, wealthy households). */
export const SATISFACTION_SCORES = ['retail', 'commercial'] as const;
export type SatisfactionScore = (typeof SATISFACTION_SCORES)[number];
/** What a score's target is made of (11 §2.1), in the order the state keeps them. */
export const SATISFACTION_DRIVERS = ['rate', 'fees', 'features', 'service', 'convenience', 'relationship', 'incidents', 'community', 'combination'] as const;
export type SatisfactionDriver = (typeof SATISFACTION_DRIVERS)[number];
/** What shocks a score at once (11 §2.2): a public enforcement action, a civil money penalty, a run on the bank. Stage 6's incidents join them. */
export const SATISFACTION_SHOCKS = ['formalAgreement', 'consentOrder', 'civilMoneyPenalty', 'run'] as const;
export type SatisfactionShock = (typeof SATISFACTION_SHOCKS)[number];

const points = z.number().min(-30).max(30);
const positive = z.number().positive();
/** A table read by linear interpolation over the score, 0 to 100: points of (score, value), the scores rising from 0 to 100. */
const curve = z
  .array(z.tuple([z.number().min(0).max(100), z.number().positive().max(5)]))
  .min(2)
  .refine((list) => list[0]?.[0] === 0 && list[list.length - 1]?.[0] === 100 && list.every((point, i) => i === 0 || point[0] > (list[i - 1]?.[0] ?? 0)), 'the points rise from 0 to 100');
/** A driver: its least and most points, which hold nothing, and its own figures. */
const driver = <S extends z.ZodRawShape>(shape: S) => z.strictObject({ least: points, most: points, ...shape }).refine((b) => {
    const { least, most } = b as { readonly least: number; readonly most: number };
    return least <= 0 && most >= 0 && least < most;
  }, 'the bounds hold nothing');

/**
 * Customer satisfaction (11_customers_satisfaction_marketing.md §2): two scores from 0 to 100,
 * each moving toward a target that adds what the bank does to a neutral 65, faster falling than
 * rising, and struck at once by shocks; and what a score does to the bank's customers. The other
 * banks' scores are a change from where each stood at the start, moved by what can be seen of them.
 */
export const satisfactionConfigSchema = versioned(1, {
  /** The neutral score, where a score starts, and the most the drivers add in full: past it only `keepPastMost` of the rest counts. */
  neutral: z.number().min(0).max(100),
  start: z.number().min(0).max(100),
  mostInFull: z.number().min(0).max(100),
  keepPastMost: z.number().min(0).max(1),
  /** The share of the gap to its target a score closes in a month: rising, and falling (11 §2.2). */
  pace: z.strictObject({ rising: z.number().positive().max(1), falling: z.number().positive().max(1) }),
  /** The kinds of customer each score is of, every kind in one. */
  scores: z.strictObject({ retail: z.array(z.enum(CUSTOMER_KINDS)).min(1), commercial: z.array(z.enum(CUSTOMER_KINDS)).min(1) }),
  /** The score whose customers borrow each kind of loan. */
  loans: z.strictObject(Object.fromEntries(LOAN_FAMILIES.map((f) => [f, z.enum(['retail', 'commercial'])])) as Record<(typeof LOAN_FAMILIES)[number], z.ZodEnum<{ retail: 'retail'; commercial: 'commercial' }>>),
  drivers: z.strictObject({
    /** Rates against the market: what the bank offers a kind of depositor against its counties' banks, in dispersions, the least points at `fullBelow` of them under, the most at `fullAbove` over. */
    rate: driver({ fullBelow: positive, fullAbove: positive }),
    /** Fees against the market's: `best` points at none, falling `perLoadOver` for each multiple of the market's charge over one and `perOverdraftDollar` for each dollar an overdraft costs over the market's (11 §2.1: overdraft above market is the largest negative). */
    fees: driver({ best: z.number().min(0).max(10), perLoadOver: z.number().min(0).max(20), perOverdraftDollar: z.number().min(0).max(2) }),
    /** Features and the digital experience: the platform's tier, and each feature's points (`customers/fees.json`). */
    features: driver({ tiers: z.strictObject({ basic: points, standard: points, premium: points }) }),
    /** Service: the customer-facing staff on hand against what the work calls for, `perShare` points for each share of it over or under. */
    service: driver({ perShare: z.number().min(0).max(200) }),
    /** Convenience: the bank's offices in a county against the average bank's there, `perDoubling` points for each doubling; ATM fees reimbursed add along `atm` (dollars a month, points); larger businesses count it at `commercialShare`. */
    convenience: driver({ perDoubling: z.number().min(0).max(10), atm: z.array(z.tuple([z.number().min(0), z.number().min(0).max(10)])).min(2), commercialShare: z.number().min(0).max(1) }),
    /** Relationship: products per customer over one, and how well its bankers cover them (the capacity to sell over one). */
    relationship: driver({ perProduct: z.number().min(0).max(10), perCapacity: z.number().min(0).max(10) }),
    /** Incidents: what each shock takes off a score at once and from its target, fading by `fade` of what is left each month. */
    incidents: driver({ fade: z.number().positive().max(1), shocks: z.strictObject(Object.fromEntries(SATISFACTION_SHOCKS.map((s) => [s, z.number().min(0).max(30)])) as Record<SatisfactionShock, z.ZodNumber>) }),
    /** Brand and community: the bank's years in its counties (`tenure` points at `tenureMonths`), outreach and community development over the standard (`perLevel` for each level over), an outstanding rating under the Community Reinvestment Act. Stage 5's brand joins them. */
    community: driver({ tenureMonths: positive, tenure: z.number().min(0).max(5), perLevel: z.number().min(0).max(5), outstanding: z.number().min(0).max(5) }),
    /** Rates under the market and fees over it at once: the penalty in full where rates stand `rateBelow` dispersions under and fees `loadOver` multiples over the market's, in proportion short of that. */
    combination: driver({ penalty: z.number().max(0).min(-20), rateBelow: positive, loadOver: positive }),
  }),
  effects: z.strictObject({
    /** What multiplies how fast a score's customers' money leaves, by score (11 §2.3); 1 at the neutral score. */
    retention: curve,
    /** The share of that change that reaches loans paid off to refinance elsewhere. */
    loanShare: z.number().min(0).max(1),
    /** Attraction: e to `beta` times each ten points over the neutral score multiplies the bank's pull on new money and loans (05 §5). */
    beta: z.number().min(0).max(2),
    /** Cross-sell: the most a score multiplies the pace of selling to the bank's customers by, over or under one, reached `span` points from the neutral score. */
    crossSell: z.number().min(0).max(1),
    /** Rate sensitivity: the most a score softens (or sharpens) what a rate gap does to its customers' leaving, reached `span` points from the neutral score. */
    sensitivity: z.number().min(0).max(1),
    span: positive,
    /** What multiplies a run's severity on the bank, by its retail score. */
    run: curve,
    /** Complaints to the CFPB a year for each 1,000 checking accounts at the neutral score, and how much faster they come for each point under it (as a power of e). */
    complaints: z.strictObject({ atNeutral: z.number().min(0).max(100), perPoint: z.number().min(0).max(0.5) }),
  }),
  /** The scores at which the player is told (11 §2.3): under `low` its customers start to leave, under `flight` they flee, and over `recovered` again it has won them back. */
  thresholds: z.strictObject({ low: z.number().min(0).max(100), flight: z.number().min(0).max(100), recovered: z.number().min(0).max(100) }).refine((t) => t.flight < t.low && t.low < t.recovered, 'flight under low under recovered'),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  const seen = [...config.scores.retail, ...config.scores.commercial];
  for (const kind of CUSTOMER_KINDS) if (seen.filter((entry) => entry === kind).length !== 1) ctx.addIssue({ code: 'custom', path: ['scores'], message: `${kind} is in one score` });
  if (config.start < 0 || config.start > 100) ctx.addIssue({ code: 'custom', path: ['start'], message: 'a score is 0 to 100' });
  const neutral = (list: readonly (readonly [number, number])[]) => {
    for (let i = 1; i < list.length; i++) {
      const [x0, y0] = list[i - 1] as [number, number];
      const [x1, y1] = list[i] as [number, number];
      if (config.neutral >= x0 && config.neutral <= x1) return Math.abs(y0 + ((y1 - y0) * (config.neutral - x0)) / (x1 - x0) - 1) < 1e-9;
    }
    return false;
  };
  if (!neutral(config.effects.retention)) ctx.addIssue({ code: 'custom', path: ['effects', 'retention'], message: 'retention is 1 at the neutral score' });
  if (!neutral(config.effects.run)) ctx.addIssue({ code: 'custom', path: ['effects', 'run'], message: 'a run is as severe as ever at the neutral score' });
});
export type SatisfactionConfig = z.infer<typeof satisfactionConfigSchema>;

export const satisfactionConfig: SatisfactionConfig = parseConfig('customers/satisfaction.json', satisfactionConfigSchema, raw);
