import { z } from 'zod';
import raw from '../../data/ui/families/agency.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { versioned } from '../parse';
import { act, each, figure, keyed, points, readWords, sentence, topics } from './family-words';

export const PREMIUM_FIGURES = ['opening', 'placed', 'expired', 'cancelled', 'handed', 'ending'] as const;
/** What the screens say of the insurance agencies (12 §4.5, IDs 29 and 30; Stage 35, E8). A figure a config file holds is named by its place; what has no colon the screen fills. No save digests this file. */
export const agencyUiSchema = versioned(1, {
  source: sentence,
  /** Of an agency for every customer, and of one tied to the bank's own loans. */
  how: each(points, 'open', 'tied'),
  products: keyed('personal', 'commercial', 'life', 'health', 'benefits', 'credit', 'debt'),
  /** Before the first policy, and after the last. */
  none: sentence, gone: sentence,
  apart: sentence.includes('{owed}'),
  prices: sentence.includes('{price}'),
  insurers: keyed('first', 'second', 'own', 'until', 'ended', 'standing', 'down'),
  premium: each(figure, ...PREMIUM_FIGURES),
  /** The lines of its months, in its own words: as those of the other client desks, but that it lends nothing. */
  figures: each(figure, 'clients', 'won', 'lost', 'billed', 'kept', 'people', 'office', 'work', 'result'),
  classes: keyed('casualty', 'life', 'health', 'credit', 'contract'),
  license: z.strictObject({ runs: sentence, ran: sentence, filed: sentence, granted: sentence, refused: sentence, bars: keyed('valid', 'working', 'waiting', 'refused', 'insurer', 'busy', 'barred'), asks: sentence, after: sentence }),
  orders: z.strictObject({ license: act }),
  volume: keyed('paid', 'short'),
  service: keyed('good', 'poor', 'complaints', 'returned'),
  loans: sentence.includes('{tied}'),
  place: sentence.includes('{people}'),
  partner: sentence,
  topics: topics('license'),
  launch: keyed('people', 'outside', 'running', 'capacity', 'rate', 'license', 'tied'),
});
export type AgencyUi = z.infer<typeof agencyUiSchema>;
export const agencyUiFrom = (config: BankConfig, source: unknown = raw): AgencyUi => readWords('agency', agencyUiSchema, source, config);
export const agencyUi = agencyUiFrom(bankConfig);
