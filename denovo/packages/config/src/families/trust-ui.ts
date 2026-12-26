import { z } from 'zod';
import raw from '../../data/ui/families/trust.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { versioned } from '../parse';
import { trustModules } from '../trust';
import { each, keyed, points, readWords, sentence } from './family-words';

/** What the screens say of the trust department and its services (12 §4.4; Stage 35, E7). A figure a config file holds is named by its place; what has no colon the screen fills. No save digests this file. */
export const trustUiSchema = versioned(1, {
  source: sentence,
  how: each(points, 'trust', ...trustModules),
  kinds: each(z.strictObject({ name: sentence, says: sentence }), 'personal', 'estate', 'custody', 'institutional', 'retirement'),
  /** Of the assets: whose they are, and that the bank's own books do not hold them. */
  apart: sentence,
  /** Of a department without clients: before the first, and after the last. `idle`: of what clients pay while it is stopped or closing. */
  none: sentence, gone: sentence, idle: sentence,
  schedules: keyed('tiered', 'blended'),
  /** `{price}`: what new clients pay beside the usual, where that is not the usual price. */
  prices: sentence.includes('{price}'),
  officer: keyed('there', 'left', 'joins', 'none', 'gone'),
  examiners: keyed('occ', 'state'),
  services: keyed('working', 'stopped', 'none'),
  risk: keyed('usual', 'more'),
  slump: sentence.includes('{fall}'),
  funds: sentence.includes('{fees}'),
  launch: keyed('people', 'partner', 'running', 'capacity', 'officer', 'service', 'part', 'funds'),
});
export type TrustUi = z.infer<typeof trustUiSchema>;
export const trustUiFrom = (config: BankConfig, source: unknown = raw): TrustUi => readWords('trust', trustUiSchema, source, config);
export const trustUi = trustUiFrom(bankConfig);
