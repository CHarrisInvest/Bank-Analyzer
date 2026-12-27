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
  notes: z.strictObject({ signed: sentence, limits: sentence, appetite: sentence, value: sentence, tax: sentence, rating: sentence, points: sentence, ticket: sentence, journal: sentence }),
});
export type CorporateRecordsUi = z.infer<typeof corporateRecordsUiSchema>;
export const corporateRecordsUi: CorporateRecordsUi = parseConfig('ui/corporate-records.json', corporateRecordsUiSchema, raw);
