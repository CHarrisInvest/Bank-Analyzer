import { z } from 'zod';
import raw from '../data/customers/fees.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { DEPOSIT_TYPES } from './products';

const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const dollars = z.number().min(0);

/** What one fee level charges an account of a family, and what it does to the family's customers. */
const feeLevel = z.strictObject({
  /** Charged an account each month, after waivers, dollars. */
  monthlyFee: dollars.max(1000),
  /** What an overdraft is charged, dollars, and how many are charged an account in a year. */
  overdraftFee: dollars.max(100),
  overdraftsPerYear: z.number().min(0).max(24),
  /** Multiplies the pace at which the family's relationship customers leave, and the bank's pull on their money in motion: 1 for no effect. */
  attrition: z.number().positive().max(3),
  appeal: z.number().positive().max(3),
});

/**
 * Fees on deposit accounts and debit card interchange (08_deposits_funding_liquidity.md §5;
 * appendix B §6). A fee level is set for each family of accounts; accounts are counted from the
 * balances of the kinds of depositor a family is for, at their average balance. Fee schedules,
 * features and satisfaction are Phase 7's.
 */
export const feesConfigSchema = versioned(1, {
  /** The fee levels, from none to the highest, in order. */
  levels: z.array(z.strictObject({ id, name: z.string().min(1) })).min(2),
  /** The level a bank opens with, and the one a department head keeps. */
  houseLevel: id,
  /** The kinds of account that are checking accounts: what a debit card and a service charge go with. */
  checkingKinds: z.array(z.enum(DEPOSIT_TYPES)).min(1),
  families: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1),
        description: z.string().min(1),
        /** The kinds of depositor (`customers/segments.json`) whose checking accounts are the family's. */
        segments: z.array(id).min(1),
        /** One entry for each level, in the order of `levels`. */
        levels: z.array(feeLevel).min(2),
      }),
    )
    .min(1),
  interchange: z.strictObject({
    /** By kind of depositor: active debit cards for each checking account; none for a kind not named. */
    activeCardsPerAccount: z.record(id, z.number().min(0).max(5)),
    /** Purchases on an active card in a month when the economy is at its potential; and the range they keep to as it moves, by `purchasesPerOutputGap` for each unit of the output gap. */
    purchasesPerCardPerMonth: z.number().positive().max(200),
    purchasesRange: z.strictObject({ lowest: z.number().positive(), highest: z.number().positive() }).refine((range) => range.lowest <= range.highest, 'the range needs its low end no higher than its high end'),
    purchasesPerOutputGap: z.number().min(0).max(20),
    /** The average purchase, dollars at the start of the game: it and what is charged and paid on each purchase rise with consumer prices. */
    averageTicket: z.number().positive().max(1000),
    /** What an issuer the cap does not cover earns on a purchase, dollars. */
    exemptFee: dollars.max(5),
    /**
     * The cap on a covered issuer (Regulation II): a base amount, a share of the purchase and an
     * allowance for fraud prevention, none of which rises with prices. An issuer is covered from
     * the month `fromMonthOfYear` of the year after a December 31 on which its assets were
     * `fromAssets` dollars or more, and until the same month after one on which they were not.
     */
    covered: z.strictObject({ base: dollars.max(5), shareOfTicket: z.number().min(0).max(0.05), fraudAdjustment: dollars.max(1), fromAssets: z.number().positive(), fromMonthOfYear: z.number().int().min(1).max(12) }),
    /** What the networks and the processor charge the issuer on a purchase, dollars; and the share of what is bought that the issuer loses to fraud. */
    costPerPurchase: dollars.max(5),
    fraudLossShare: z.number().min(0).max(0.05),
  }),
  source: z.string().min(1),
}).superRefine((fees, ctx) => {
  if (!fees.levels.some((level) => level.id === fees.houseLevel)) ctx.addIssue({ code: 'custom', path: ['houseLevel'], message: `${fees.houseLevel} is not one of the levels` });
  if (new Set(fees.levels.map((level) => level.id)).size !== fees.levels.length) ctx.addIssue({ code: 'custom', path: ['levels'], message: 'level ids must be unique' });
  if (new Set(fees.families.map((family) => family.id)).size !== fees.families.length) ctx.addIssue({ code: 'custom', path: ['families'], message: 'family ids must be unique' });
  const claimed = new Set<string>();
  fees.families.forEach((family, f) => {
    if (family.levels.length !== fees.levels.length) ctx.addIssue({ code: 'custom', path: ['families', f, 'levels'], message: `a family has one entry for each of the ${fees.levels.length} levels` });
    for (const segment of family.segments) {
      if (claimed.has(segment)) ctx.addIssue({ code: 'custom', path: ['families', f, 'segments'], message: `${segment} belongs to two families` });
      claimed.add(segment);
    }
  });
  const { lowest, highest } = fees.interchange.purchasesRange;
  if (fees.interchange.purchasesPerCardPerMonth < lowest || fees.interchange.purchasesPerCardPerMonth > highest) ctx.addIssue({ code: 'custom', path: ['interchange', 'purchasesPerCardPerMonth'], message: 'purchases at potential must be within their range' });
});
export type FeesConfig = z.infer<typeof feesConfigSchema>;
export const feesConfig: FeesConfig = parseConfig('customers/fees.json', feesConfigSchema, raw);
