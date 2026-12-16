import { z } from 'zod';
import raw from '../data/regulation/applications.json' with { type: 'json' };
import chartersRaw from '../data/regulation/charters.json' with { type: 'json' };
import { CRA_RATINGS } from './cra';
import { ENFORCEMENT_ACTIONS } from './enforcement';
import { PCA_CATEGORIES } from './finance';
import { CHARTERS } from './new-game';
import { parseConfig, versioned } from './parse';
import { BENCHMARKS } from './products';

/**
 * What a bank applies to its regulators and lenders for (10 §5, §7, §11): a branch; an approval to
 * lend under a government guarantee; membership of its Federal Home Loan Bank; the FDIC's waiver to
 * take brokered deposits while adequately capitalized; the regulator's non-objection to an amended
 * de novo business plan; a conversion to another charter.
 */
export const APPLICATION_KINDS = ['branch', 'guaranteedLending', 'homeLoanBank', 'brokeredWaiver', 'planAmendment', 'charter', 'bhc', 'fhc'] as const;
export type ApplicationKind = (typeof APPLICATION_KINDS)[number];

const logit = z.number().min(-20).max(20);
const months = z.number().int().min(1).max(24);
const dollars = z.number().min(0);
/** What the regulator reads beside the bank's standing: its own odds, as a logit; whether it reads the bank's rating under the Community Reinvestment Act; and the composite from which it refuses whatever the rest (null: none). */
const judged = { logit, readsCra: z.boolean(), refusedFromComposite: z.number().int().min(1).max(5).nullable() };
/** A kind whose months and cost are its own: months from filing to the decision, and what preparing it costs, dollars, once as it is filed. */
const kind = z.strictObject({ months, cost: dollars, ...judged });
const byCategory = z.strictObject(Object.fromEntries(PCA_CATEGORIES.map((category) => [category, logit])) as Record<(typeof PCA_CATEGORIES)[number], typeof logit>);
const byCra = z.strictObject(Object.fromEntries(CRA_RATINGS.map((rating) => [rating, logit])) as Record<(typeof CRA_RATINGS)[number], typeof logit>);

/** Applications: their months, costs and odds, and what weighs on them (10 §5, §7, §11, §13). */
export const applicationsConfigSchema = versioned(1, {
  source: z.string().min(1),
  /** Guaranteed lending takes each agency's months and cost from `credit/programs.json`. */
  kinds: z.strictObject({ branch: kind, guaranteedLending: z.strictObject(judged), homeLoanBank: kind, brokeredWaiver: kind, planAmendment: kind, charter: kind,
    bhc: kind.extend({ months: z.literal(2) }) }),
  organization: z.strictObject({ source: z.string().min(1), formationCost: dollars, noticeDays: z.literal(31), cureMonths: months }),
  /** What is added to a kind's logit: by the last report's composite (1 to 5; nothing before the first report), the capital category, the rating under the act where the kind reads it (nothing before the first evaluation), and a memorandum of understanding, which also adds months. */
  odds: z.strictObject({
    composite: z.tuple([logit, logit, logit, logit, logit]),
    category: byCategory,
    cra: byCra,
    informal: z.strictObject({ logit, months: z.number().int().min(0).max(12) }),
    /** An amended de novo plan: where the bank's net income since it opened falls short of the plan's, for each unit of growth asked over the plan (a plan's assets times 1.5 asks 0.5), and where its leverage stands under the de novo condition. */
    plan: z.strictObject({ earningsShort: logit, growthAsked: logit, leverageShort: logit }),
    /** A forecast draws nothing: it takes an application as granted where its odds are at least this. */
    likely: z.number().min(0).max(1),
  }),
  /** A state bank's first branch in a state waits this many months more for the host state's notice. */
  hostState: z.strictObject({ months: z.number().int().min(0).max(6) }),
  /** An approval to lend under a guarantee is withdrawn from a bank in this category or worse, and under these actions. */
  lost: z.strictObject({ fromCategory: z.enum(PCA_CATEGORIES), actions: z.array(z.enum(ENFORCEMENT_ACTIONS)) }),
  /** The most months a waiver to take brokered deposits lasts. */
  waiverMonths: z.number().int().min(1).max(120),
  /** The most an amended plan may ask: its assets times this, and this many points of assets more of wholesale funding for a term. */
  planAmendment: z.strictObject({ mostAssets: z.number().min(1).max(10), mostWholesale: z.number().min(0).max(1) }),
  /** The expense line of `costs/opex.json` what preparing an application costs is paid on. */
  line: z.string().min(1),
  /** Months a bank refused waits before it may file the same application again. */
  reapplyMonths: z.number().int().min(0).max(60),
  /** Decided applications kept for the record. */
  historyKept: z.number().int().min(1).max(200),
});
export type ApplicationsConfig = z.infer<typeof applicationsConfigSchema>;
export const applicationsConfig: ApplicationsConfig = parseConfig('regulation/applications.json', applicationsConfigSchema, raw);

/** A schedule of fees on assets: a fixed amount, dollars a year, and a rate on the assets in each tier, the last tier open-ended. */
const schedule = z
  .strictObject({ fixed: dollars, tiers: z.array(z.strictObject({ upTo: z.number().positive().nullable(), rate: z.number().min(0).max(0.01) })).min(1) })
  .refine((s) => s.tiers.every((tier, i) => (i === s.tiers.length - 1 ? tier.upTo === null : tier.upTo !== null && (i === 0 || tier.upTo > (s.tiers[i - 1]?.upTo ?? 0)))), { message: 'the tiers rise, and only the last is open-ended' });

/** What a charter costs and holds (10 §1, §11): its supervisor's assessments, and the Reserve Bank stock of a member of the Federal Reserve. */
export const chartersConfigSchema = versioned(1, {
  source: z.string().min(1),
  /** The charter whose assessments the operating cost lines hold: another pays the difference over them. */
  standard: z.enum(CHARTERS),
  fees: z.strictObject({ national: schedule, stateMember: schedule, stateNonmember: schedule }),
  /** The expense line of `costs/opex.json` assessments are paid on. */
  line: z.string().min(1),
  reserveBankStock: z.strictObject({
    /** The charters whose banks are members of the Federal Reserve. */
    charters: z.array(z.enum(CHARTERS)),
    /** The subscription, as a share of capital stock and surplus, and the part of it paid in. */
    subscription: z.number().min(0).max(0.2),
    paidIn: z.number().min(0).max(1),
    /** The dividend a year; above `largeBankAssets` of assets (dollars), the lesser of it and the benchmark's yield. */
    dividend: z.number().min(0).max(0.2),
    largeBankAssets: z.number().positive(),
    largeBankBenchmark: z.enum(BENCHMARKS),
    riskWeight: z.number().min(0).max(1.5),
  }),
});
export type ChartersConfig = z.infer<typeof chartersConfigSchema>;
export const chartersConfig: ChartersConfig = parseConfig('regulation/charters.json', chartersConfigSchema, chartersRaw);
