import { z } from 'zod';
import raw from '../../data/ui/families/syndications.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { familyTopicSchema, fillWords } from '../guidance';
import { CONTROL_MODES } from '../player';
import { parseConfig, versioned } from '../parse';

const sentence = z.string().min(1);
const keyed = <K extends string, T extends z.ZodType>(one: T, ...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, one])) as Record<K, T>);
export const SYNDICATION_TOPICS = ['mode', 'lead', 'hold', 'fee', 'amount', 'grade', 'diligence', 'concentration'] as const;
export const SYNDICATION_ORDERS = ['terms', 'rule'] as const;
const named = z.strictObject({ name: sentence, how: sentence });

/** What the screens say of loans led and of parts of loans bought and sold (12 §3; 07 §15; Stage 35, E9). No save digests this file. */
export const syndicationsUiSchema = versioned(1, {
  source: sentence,
  how: z.array(z.strictObject({ title: sentence, says: sentence })).min(1),
  /** Said beside the reason where the bank is not well capitalized. */
  capital: sentence,
  /** How far a projection was off for a led loan behind, by how late it was: shares of net interest income and of the bank's piece. */
  held: z.strictObject({ source: sentence, ...keyed(z.strictObject({ income: z.number().positive().lt(1), losses: z.number().positive().lt(1) }), 'missed', 'days60', 'days90').shape }),
  orders: keyed(z.strictObject({ name: sentence, apply: sentence, says: sentence }), ...SYNDICATION_ORDERS),
  modes: z.record(z.enum(CONTROL_MODES), sentence),
  topics: keyed(familyTopicSchema, ...SYNDICATION_TOPICS),
  /** The limit of the rule an order lies outside, or an offer does, by the engine's word. */
  outside: keyed(sentence, 'Grade', 'Diligence', 'Amount', 'Concentration', 'Offer'),
  /** Why an order in the loan market came to what it did. */
  results: z.strictObject({ buy: keyed(sentence, 'filled', 'declined', 'overLimit', 'unfunded', 'outbid', 'none', 'withdrawn'), sell: keyed(sentence, 'filled', 'noBuyer', 'partlySold', 'withdrawn', 'notListed') }),
  figures: keyed(named, 'kept', 'held', 'placed', 'fees', 'passed', 'putOff', 'partner', 'servicing', 'remitted', 'lost', 'people', 'running', 'result'),
});
export type SyndicationsUi = z.infer<typeof syndicationsUiSchema>;
export const syndicationsUiFrom = (config: BankConfig, source: unknown = raw): SyndicationsUi => fillWords('ui/families/syndications.json', parseConfig('ui/families/syndications.json', syndicationsUiSchema, source), config);
export const syndicationsUi = syndicationsUiFrom(bankConfig);
