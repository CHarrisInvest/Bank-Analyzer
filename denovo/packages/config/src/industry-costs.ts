import { z } from 'zod';
import raw from '../data/industry/costs.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/** A column of `institutions/seeds.bin`. */
const column = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);
const power = z.number().min(0).max(1.5);
const ratio = z.number().min(0).max(2);

/**
 * The other banks' costs (13_costs_staffing_operations.md §1; 14_ai_banks_and_competition.md §2.2,
 * §4.4, §4.5; OWNER_DECISIONS.md 6.13.8, 7.P1, 7.6.13): built in a game from what each filed, its
 * salaries, premises and the rest each moving with its size in dollars of the start, with pay and
 * with prices, and a spending posture that moves toward what its own efficiency, carried to its
 * size, calls for on its revenue. A replay of the banks' past keeps their costs as filed.
 */
export const industryCostsConfigSchema = versioned(1, {
  /** The seeds' columns each line is split from: salaries and benefits, premises and equipment, the rest (whose sum the marketing filed is taken from), and the employees. */
  columns: z.strictObject({ salaries: column, premises: column, other: z.array(column).min(1), employees: column }),
  /** How each part rises with the bank's size in dollars of the start, as powers of its assets: its people (with its offices held), their pay each, its premises and the rest. */
  scale: z.strictObject({ staff: power, pay: power, premises: power, other: power }),
  /** A bank's own efficiency ratio: how far it may stand from its peers' median at its size (decimal), and the bounds of what it aims at. */
  efficiency: z.strictObject({ band: z.number().min(0).max(1), lowest: ratio, highest: ratio }),
  /** The spending posture: its bounds, as a share of what the bank's business calls for, and the months it takes to close the gap to what its efficiency calls for. */
  posture: z.strictObject({ lowest: z.number().min(0.1).max(1), highest: z.number().min(1).max(5), monthsToClose: z.number().min(1).max(120) }),
  /** The failure check's measure of their efficiency over a long game: each size's median within `points` of its median as filed, held in the chain for the sizes from `fromAssets` to under `belowAssets` where `held`, shown for the rest. */
  check: z.strictObject({ points: z.number().min(0).max(1), fromAssets: z.number().min(0), belowAssets: z.number().min(0), held: z.boolean() }),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  if (config.efficiency.lowest >= config.efficiency.highest) ctx.addIssue({ code: 'custom', path: ['efficiency'], message: 'the lowest efficiency aimed at is under the highest' });
  if (config.check.fromAssets >= config.check.belowAssets) ctx.addIssue({ code: 'custom', path: ['check'], message: 'the sizes held run from one size to a larger' });
});

export type IndustryCostsConfig = z.infer<typeof industryCostsConfigSchema>;

export const industryCostsConfig: IndustryCostsConfig = parseConfig('industry/costs.json', industryCostsConfigSchema, raw);
