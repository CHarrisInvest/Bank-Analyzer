import { z } from 'zod';
import raw from '../../data/ui/families/swaps.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { familyTopicSchema, fillWords } from '../guidance';
import { CONTROL_MODES } from '../player';
import { parseConfig, versioned } from '../parse';

const sentence = z.string().min(1);
const keyed = <K extends string, T extends z.ZodType>(one: T, ...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, one])) as Record<K, T>);
export const SWAP_TOPICS = ['loans', 'part', 'alone', 'mode', 'fee', 'utilization', 'review', 'close', 'replace'] as const;
export const SWAP_ORDERS = ['sign', 'terms', 'close', 'replace'] as const;

/** What the screens say of customers' swaps (12 §4.3; Stage 35, E9). No save digests this file. */
export const swapsUiSchema = versioned(1, {
  source: sentence,
  how: z.array(z.strictObject({ title: sentence, says: sentence })).min(1),
  /** Why the month turned a swap down, by the engine's word for it. */
  refused: z.record(sentence, sentence),
  /** Once the dealer of its agreement has failed. */
  dealerFailed: sentence,
  give: z.number().positive().lt(0.05),
  orders: keyed(z.strictObject({ name: sentence, apply: sentence, says: sentence }), ...SWAP_ORDERS),
  modes: z.record(z.enum(CONTROL_MODES), sentence),
  dealer: sentence,
  topics: keyed(familyTopicSchema, ...SWAP_TOPICS),
  figures: keyed(z.strictObject({ name: sentence, how: sentence }), 'stock', 'signed', 'refused', 'fees', 'partner', 'execution', 'moves', 'losses', 'people', 'running', 'posted', 'result'),
});
export type SwapsUi = z.infer<typeof swapsUiSchema>;
export const swapsUiFrom = (config: BankConfig, source: unknown = raw): SwapsUi => fillWords('ui/families/swaps.json', parseConfig('ui/families/swaps.json', swapsUiSchema, source), config);
export const swapsUi = swapsUiFrom(bankConfig);
