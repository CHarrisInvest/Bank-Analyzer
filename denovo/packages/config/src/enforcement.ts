import { z } from 'zod';
import enforcementRaw from '../data/regulation/enforcement.json' with { type: 'json' };
import { PCA_CATEGORIES } from './finance';
import { COMPLIANCE_PROGRAMS } from './compliance';
import { parseConfig, versioned } from './parse';

/**
 * The enforcement ladder (10 §6.3), from the least to the most: no action; a board resolution or
 * memorandum of understanding (informal); a formal or written agreement; a consent order or order
 * to cease and desist. Findings themselves (matters requiring attention) are below the ladder.
 */
export const ENFORCEMENT_ACTIONS = ['none', 'informal', 'formal', 'consent'] as const;
export type EnforcementAction = (typeof ENFORCEMENT_ACTIONS)[number];

const share = z.number().min(0).max(1);
const action = z.enum(ENFORCEMENT_ACTIONS);
const actionTerms = z.strictObject({
  /** How fast the bank's assets may grow under the action, a year, on the last quarter's average; null where the action holds no growth. */
  growthPerYear: z.number().min(-1).max(1).nullable(),
  /** No new product, line of business, approval or office without the regulator's approval: barred until the applications of stage 6. */
  activitiesBarred: z.boolean(),
  /** Made public, as formal actions are. */
  public: z.boolean(),
  /** Requires the bank to keep a set level of capital: it is then at best adequately capitalized. */
  capitalDirective: z.boolean(),
});

/** Enforcement, prompt corrective action's statutory limits and the de novo business plan (10 §4.1, §5, §6.3; 14 §4.5). */
export const enforcementConfigSchema = versioned(1, {
  source: z.string().min(1),
  ladder: z.strictObject({
    /** The action a report calls for, by its composite from 1 to 5. */
    byComposite: z.tuple([action, action, action, action, action]),
    /** A finding that passes its deadline raises the action a step, to no less than this. */
    pastDueAtLeast: action,
    /** A finding on these programs left past its deadline brings a consent order at once. */
    pastDueConsent: z.array(z.enum(COMPLIANCE_PROGRAMS)),
    /** How many steps one report may lift an action by, where it calls for less than the one in force. */
    liftSteps: z.number().int().min(1).max(3),
  }),
  actions: z.strictObject({ informal: actionTerms, formal: actionTerms, consent: actionTerms }),
  /** A consent order's terms: the capital the bank must keep (it is not lifted while the bank stands under it), and the civil money penalty that comes with it, dollars. */
  consentOrder: z.strictObject({
    capital: z.strictObject({ leverage: share, total: share }),
    penalty: z.strictObject({ fixed: z.number().min(0), perAssets: z.number().min(0).max(0.01) }),
  }),
  /** Prompt corrective action's statutory limits: from `restrictedFrom` down, growth held and new activities, approvals and offices barred; from `prevailingRatesFrom` down, deposits paid no more than the market's rate. */
  pca: z.strictObject({
    restrictedFrom: z.enum(PCA_CATEGORIES),
    growthPerYear: z.number().min(-1).max(1),
    prevailingRatesFrom: z.enum(PCA_CATEGORIES),
  }),
  /** The de novo business plan: a departure of more than `assetBand` from the plan's assets, or wholesale funding for a term (certificates through brokers and rate boards, term advances) more than `fundingBand` of assets over the plan's, needs the regulator's non-objection. */
  deNovoPlan: z.strictObject({ assetBand: share, fundingBand: share }),
  /** The other banks under an action of `turnaroundFrom` or more turn around (14 §4.5): their standards this many levels tighter, their growth no more than this a year, no dividends, and their costs cut toward their peers'. */
  otherBanks: z.strictObject({
    turnaroundFrom: action,
    standardsTighter: z.number().min(0).max(4),
    growthAtMost: z.number().min(-1).max(1),
    /** And it cuts its costs: its noninterest expense over assets, where over the middle of its peer group's, closes a share of the gap a month of one over this many months (0: none). */
    costsTowardPeersMonths: z.number().int().min(0).max(120),
  }),
  /** Actions and penalties kept for the record. */
  historyKept: z.number().int().min(1).max(200),
})
  .refine((c) => ENFORCEMENT_ACTIONS.indexOf(c.otherBanks.turnaroundFrom) > 0, { path: ['otherBanks', 'turnaroundFrom'], message: 'turnaround follows an action' })
  .refine((c) => c.ladder.byComposite.every((entry, i) => i === 0 || ENFORCEMENT_ACTIONS.indexOf(entry) >= ENFORCEMENT_ACTIONS.indexOf(c.ladder.byComposite[i - 1] as EnforcementAction)), { path: ['ladder', 'byComposite'], message: 'a worse composite calls for no less' })
  .refine((c) => PCA_CATEGORIES.indexOf(c.pca.prevailingRatesFrom) >= PCA_CATEGORIES.indexOf(c.pca.restrictedFrom), { path: ['pca'], message: 'the rates are held from a category no better than the one restrictions begin at' });
export type EnforcementConfig = z.infer<typeof enforcementConfigSchema>;
export const enforcementConfig: EnforcementConfig = parseConfig('regulation/enforcement.json', enforcementConfigSchema, enforcementRaw);
