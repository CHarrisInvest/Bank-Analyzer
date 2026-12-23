import { z } from 'zod';
import raw from '../data/credit/programs.json' with { type: 'json' };
import { PCA_CATEGORIES } from './finance';
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const productId = z.string().regex(/^[a-z][a-z0-9_]*$/);
const sentence = z.string().min(1);
const dollars = z.number().min(0);
const positive = z.number().gt(0);
const TIERS = 5;
const unique = (list: readonly { readonly id: string }[]) => new Set(list.map((entry) => entry.id)).size === list.length;
/** A low and a high end. */
const range = (low: number, high: number) => z.strictObject({ low: z.number().min(low).max(high), high: z.number().min(low).max(high) }).refine((r) => r.low <= r.high, 'the low end must not be above the high end');
/** Bands by size of loan run upward, each to `upTo` dollars, the last (null) without limit. */
const upward = (bands: readonly { readonly upTo: number | null }[]) => bands.every((band, i) => (i === bands.length - 1 ? band.upTo === null : band.upTo !== null && (i === 0 || band.upTo > (bands[i - 1]?.upTo ?? Infinity))));
const upTo = z.number().positive().nullable();
const feeBySize = z.array(z.strictObject({ upTo, share: z.number().min(0).max(0.2) })).min(1).refine(upward, 'bands must run upward in size, the last without limit');
const spreadBySize = z.array(z.strictObject({ upTo, spread: z.number().min(0).max(0.2) })).min(1).refine(upward, 'bands must run upward in size, the last without limit');

/**
 * Lending under government guarantees, through partners, and by buying parts of other banks'
 * loans (07_lending_and_credit.md §13-§15).
 */
export const programsConfigSchema = versioned(1, {
  /**
   * The approvals a bank needs before it may lend under a guarantee program. Applying costs
   * `applicationCost` dollars and takes `leadMonths`; holding one costs `annualCost` a year.
   */
  approvals: z.array(z.strictObject({ id, label: sentence, agency: sentence, what: sentence, leadMonths: z.number().int().min(1).max(36), applicationCost: dollars, annualCost: dollars })).min(1).refine(unique, 'two approvals share an id'),
  /** The weakest capital category a bank may be in to apply and to be approved, and the expense line an approval's costs go to. */
  approval: z.strictObject({ lowestCategory: z.enum(PCA_CATEGORIES), line: id }),
  /**
   * By loan product id, for products that carry a guarantee: what the agency charges up front
   * (a share of the guaranteed part, paid by the borrower), what it charges the lender each
   * year (a share of the guaranteed part outstanding), and the most a loan may charge over its
   * benchmark, where the program sets one.
   */
  guarantees: z.record(productId, z.strictObject({ upfrontFee: feeBySize, annualFee: z.number().min(0).max(0.05), spreadCap: spreadBySize.optional() })),
  guaranteeSource: sentence,
  partners: z
    .strictObject({
      /** How much the bank spends finding partners, and how many offers a quarter that brings on average. */
      development: z.array(z.strictObject({ id, label: sentence, costPerQuarter: dollars, offersPerQuarter: z.number().min(0).max(20) })).min(1).refine(unique, 'two levels of development share an id'),
      defaultDevelopment: id,
      /** The expense line development, setting a program up and overseeing it go to. */
      line: id,
      /** Months an offer stands, months from accepting one until its loans begin, and the most programs a bank may run. */
      offerMonths: z.number().int().min(1).max(12),
      onboardingMonths: z.number().int().min(0).max(12),
      mostPrograms: z.number().int().min(1).max(100),
      /** How far a partner's own account of its loans can be trusted: the spread of its error in the logit of the default probability, and how common each grade is. */
      dataQuality: z.array(z.strictObject({ id, label: sentence, noise: z.number().min(0).max(3), weight: z.number().positive() })).min(1).refine(unique, 'two grades of data share an id'),
      /** A partner's account leans to its own favour by this share of its error. */
      flattery: z.number().min(0).max(2),
      /** What the bank sees of a program's early defaults is off by this, in the logit, over the square root of the number of loans it has made. */
      observationSd: z.number().min(0).max(20),
      /** The player is told when a program's early defaults are seen to stand at this multiple of the record its partner gave, or more. */
      recordAlert: z.number().min(1).max(10),
      /** What an offer's figures are rounded to: its monthly volume in dollars, its rate and fee, the shares of its borrowers by tier, and its record. */
      stated: z.strictObject({ volume: positive, rate: positive, mix: positive, history: positive }),
      /**
       * The kinds of partner. `volume`: dollars a month; `volumeSd`: how much a month's volume
       * varies (in the logarithm). `premium`: the loans' rate against the product's own for the
       * same borrower. `fee`: the share of each loan paid to the partner. `skew`: how the mix of
       * borrowers leans, toward stronger tiers below zero and weaker above. `risk`: what loans
       * from a partner of the kind add to the logit of the default probability, by its mean and
       * spread across partners. `exclusive`: the chance a partner wants the bank to take all it
       * sends. `averageLoan`: dollars, for counting loans.
       */
      types: z
        .array(
          z.strictObject({
            id,
            label: sentence,
            what: sentence,
            product: productId,
            weight: z.number().positive(),
            names: z.array(sentence).min(1),
            volume: range(1, 1e9),
            volumeSd: z.number().min(0).max(2),
            premium: range(-0.1, 0.2),
            fee: range(0, 0.1),
            skew: range(-3, 3),
            risk: z.strictObject({ mean: z.number().min(-2).max(3), sd: z.number().min(0).max(3) }),
            exclusive: share,
            onboardingCost: dollars,
            annualCost: dollars,
            averageLoan: z.number().positive(),
          }),
        )
        .min(1)
        .refine(unique, 'two kinds of partner share an id'),
      source: sentence,
    })
    .refine((p) => p.development.some((level) => level.id === p.defaultDevelopment), 'the default development must be one of the levels'),
  participations: z
    .strictObject({
      /** Parts of other banks' loans offered to the bank in a month, on average; months an offer stands; and the most that stand at once. */
      offersPerMonth: z.number().min(0).max(50),
      offerMonths: z.number().int().min(1).max(12),
      mostOffers: z.number().int().min(1).max(200),
      /**
       * The kinds offered: the product a purchase is carried as, the size of what is offered
       * (lognormal, dollars), which banks sell it (the largest in the country, or those near the
       * bank), and the shares of its borrowers in each credit tier.
       */
      kinds: z
        .array(
          z.strictObject({
            id,
            label: sentence,
            what: sentence,
            product: productId,
            weight: z.number().positive(),
            amount: z.strictObject({ median: z.number().positive(), sigma: z.number().min(0).max(3) }),
            lead: z.enum(['largest', 'nearby']),
            tiers: z.array(share).length(TIERS).refine((tiers) => Math.abs(tiers.reduce((a, b) => a + b, 0) - 1) < 1e-9, 'the tier shares must add to 1'),
          }),
        )
        .min(1)
        .refine(unique, 'two kinds of participation share an id'),
      /** How far a loan's rate may stand from its product's for the borrower's tier. */
      /** The least a loan offered is, in dollars, and what its size is rounded to; and the share of the whole loan that is offered, between `low` and `high` in steps. */
      least: dollars,
      amountStep: dollars.refine((value) => value > 0, 'the step is above zero'),
      share: z.strictObject({ low: share, high: share, step: z.number().gt(0).max(1) }).refine((value) => value.low > 0 && value.high >= value.low && value.high < 1, 'the share offered runs from above 0 to below 1'),
      spreadNoise: z.number().min(0).max(0.05),
      /** What an offer's spread is rounded to. */
      spreadStep: positive,
      /** Of what is offered by a bank the buyer does not know, the share that is worse than it looks, and what that adds to the logit of its default probability. */
      lemons: z.strictObject({ share, health: z.number().min(0).max(5) }),
      /** Each purchase from a selling bank cuts the share of bad loans it offers the buyer by this, up to `most`. */
      relationship: z.strictObject({ perPurchase: share, most: share }),
      /** How many banks sell each kind: the largest by assets, and the largest of the bank's home state. */
      leads: z.strictObject({ largest: z.number().int().min(1).max(500), nearby: z.number().int().min(1).max(500) }),
      /** What a selling bank is called, before its number, in a game with no other banks. */
      leadLabels: z.strictObject({ largest: sentence, nearby: sentence }),
      /** How an offer is described where it is a slice of what another bank in the game has for sale, which has no one borrower. */
      pool: z.strictObject({ borrower: sentence, business: sentence, what: sentence }),
      /** What looking into a loan before buying costs, in dollars, and the share of bad loans it finds. */
      diligence: z.array(z.strictObject({ id, label: sentence, what: sentence, cost: dollars, catches: share })).min(1).refine(unique, 'two levels of diligence share an id'),
      defaultDiligence: id,
      source: sentence,
    })
    .refine((p) => p.diligence.some((level) => level.id === p.defaultDiligence), 'the default diligence must be one of the levels'),
});
export type ProgramsConfig = z.infer<typeof programsConfigSchema>;
export const programsConfig: ProgramsConfig = parseConfig('credit/programs.json', programsConfigSchema, raw);
