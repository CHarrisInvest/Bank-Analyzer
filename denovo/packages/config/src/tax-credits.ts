import { z } from 'zod';
import raw from '../data/tax/credits.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const count = z.int().positive();
const MONTHS = 12;
const program = z
  .strictObject({
    /** What each credit year brings, in proportion. */
    years: z.array(count).min(1),
    /** Spread over the months of each credit year, or whole on its first. */
    monthly: z.boolean(),
    /** Calendar years after the allocation's by whose end the fund must be in service, or paid. */
    within: count,
    /** Months from service in which a failure takes credits back. */
    compliance: count,
    /** Whether tax losses pass through, in equal months of `compliance`. */
    losses: z.boolean(),
    /** What a failure takes back: what was claimed ahead of an even pace over `compliance`, or all of it. */
    takenBack: z.enum(['ahead', 'all']),
  })
  .refine((p) => p.years.length * MONTHS <= p.compliance, 'credits must end within the months watched');

/** Federal tax credits of community development funds (17 §2): when they are earned, how much of a year's tax they pay, how long they are carried and what a failure takes back. */
export const taxCreditsConfigSchema = versioned(1, {
  source: z.string().min(1),
  limit: z.number().positive().max(1),
  forward: count,
  /** Months after which a paper is stale. */
  fresh: count,
  /** Most a county's median income may be of its area's for a new markets credit. */
  lowIncome: z.number().positive().max(1),
  lihtc: program,
  nmtc: program,
})
  // A failure can take back only what is still used or carried: no credit may lapse while its fund is watched.
  .refine((q) => [q.lihtc, q.nmtc].every((p) => p.compliance < q.forward * MONTHS), 'funds are watched for less than credits are carried');
export type TaxCreditsConfig = z.infer<typeof taxCreditsConfigSchema>;
export type CreditProgram = z.infer<typeof program>;
export const taxCreditsConfig: TaxCreditsConfig = parseConfig('tax/credits.json', taxCreditsConfigSchema, raw);
