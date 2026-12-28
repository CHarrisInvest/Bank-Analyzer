import { z } from 'zod';
import raw from '../data/ui/corporate-records.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const sentence = z.string().min(1);

/** The words of the records on Corporate's pages: a name for every code the engine keeps in them. No save digests this file. */
export const corporateRecordsUiSchema = versioned(1, {
  source: sentence,
  codes: z.record(sentence, sentence),
  /** What is done with common stock: some of these codes name an owner or a filer too. */
  acts: z.record(sentence, sentence),
  inputs: z.record(sentence, sentence),
  /** What the engine writes of the company, its board, its stock and its debt, and what the player reads for it (`corporate-words.ts`). */
  reasons: z.array(z.strictObject({ code: sentence, says: sentence.regex(/[.]$/) })).min(1).refine((all) => new Set(all.map(({ code }) => code)).size === all.length, 'each code once'),
  /** The months of the path in force and of the one proposed, on the ticket of a decision. */
  path: z.strictObject({ label: sentence, applied: sentence, proposed: sentence, column: sentence.includes('{figure}').includes('{path}'), figures: z.strictObject({ cash: sentence, capital: sentence, leverage: sentence, spare: sentence }) }),
  /** The words of its sentences with figures in them, by the engine's key. */
  words: z.strictObject({ demands: z.record(sentence, sentence), guidance: z.record(sentence, sentence), dividend: z.record(sentence, sentence), refused: z.record(sentence, sentence), limits: z.record(sentence, sentence), support: z.record(sentence, sentence), orders: z.record(sentence, sentence), listings: z.record(sentence, sentence), filers: z.record(sentence, sentence) }),
  notes: z.strictObject({ signed: sentence, limits: sentence, appetite: sentence, value: sentence, tax: sentence, rating: sentence, points: sentence, ticket: sentence, journal: sentence }),
});
export type CorporateRecordsUi = z.infer<typeof corporateRecordsUiSchema>;
export const corporateRecordsUi: CorporateRecordsUi = parseConfig('ui/corporate-records.json', corporateRecordsUiSchema, raw);
