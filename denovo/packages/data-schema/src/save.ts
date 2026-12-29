import { z } from 'zod';

const digest = z.string().regex(/^[0-9a-f]{16}$/);
const identitySchema = z.strictObject({
  rules: z.number().int().positive(),
  config: digest,
  dataVersion: z.string().nullable(),
  economy: digest,
  markets: digest,
});
export type SaveIdentity = z.infer<typeof identitySchema>;

/** Layout 115 adds data processing for other banks: contracts, conversions, people, platform steps, bills, deposits held and the bank’s charge by close. No account is new. */
/** Layout 117 (2026-12-26, Stage 34) adds the interest that loans behind have missed, what of a home construction loan is still to be drawn, and what companies the bank owns owe. No account is new. */
/** Layout 118 (2026-12-26, the rest of Stage 34) adds the other banks’ businesses, the interest late borrowers of the desks with books of their own have missed, the allowance on the loans of the bank’s own companies, and the bank’s lines behind what it promised. No account is new. */
/** Layout 119 (2026-12-27, the pieces before Stage 36’s acceptance) adds the renewals of a business’s own agreement, there only once one is signed. */
/** Layout 120 (2026-12-29, after Stage 36, item 155) adds what a syndications desk paid on out of its fee, there only in a month that paid some, and lets a part taken as a loan was led stand under its face. */
/** Layout 121 (2026-12-29, 9.36.46 overturned) adds what a syndications desk put off of its fee for the pieces it kept, there only in a month that put some off. */
export const SAVE_VERSION = 121;
export const SAVE_FORMAT = 'denovo-save';

/**
 * The uncompressed header at the front of a save file: enough to list saves and to decide
 * whether one can be opened, without inflating the game state behind it.
 */
export const saveHeaderSchema = z.strictObject({
  format: z.literal(SAVE_FORMAT),
  /** Version of the save. Pre-beta builds refuse earlier files. */
  saveVersion: z.number().int().nonnegative(),
  // Optional for reading older headers only. Never open a file without an identity.
  identity: identitySchema.optional(),
  projection: z.literal(true).optional(),
  bankName: z.string().min(1),
  seed: z.string(),
  /** The month about to be played (MonthIndex 0 is the first month of play). */
  monthIndex: z.number().int().nonnegative(),
  status: z.enum(['active', 'failed', 'removed']),
  /** When the save was written, as the host supplied it; the engine itself has no clock. */
  savedAt: z.string().nullable(),
  /** Fingerprint of the uncompressed state, checked on load. */
  stateHash: z.string().regex(/^[0-9a-f]{16}$/),
  /** The product catalog the state was built on: a save opens only on the same one. */
  catalog: z.strictObject({
    loans: z.array(z.string()),
    deposits: z.array(z.string()),
    securities: z.array(z.string()),
    accounts: z.array(z.string()),
    /** The economy's series, in order. Absent in saves from before the economy was simulated. */
    macro: z.array(z.string()).optional(),
  }),
});
export type SaveHeader = z.infer<typeof saveHeaderSchema>;
