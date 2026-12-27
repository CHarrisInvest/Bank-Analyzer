import { z } from 'zod';
import raw from '../data/ui/lines-beyond.json' with { type: 'json' };
import { bankConfig, type BankConfig } from './bank';
import { fillWords } from './guidance';
import { INDUSTRY_FAMILIES } from './industry-businesses';
import { parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);
const family = words('name', 'says');

/**
 * The words of Plan > Forecast for the bank's lines of business, and of Industry > Businesses for the other banks'. `{month}`,
 * `{share}` and the like are the screen's to fill; a figure a config file holds is named by its place. No save digests this file.
 */
export const linesBeyondUiSchema = versioned(1, {
  source: sentence,
  forecast: words('title', 'note', 'none', 'rest', 'whole', 'over', 'nothing', 'turns', 'ahead', 'stops', 'stopped', 'closes', 'closing', 'ends', 'left'),
  industry: words('title', 'note', 'ways', 'waysNote', 'never', 'clients', 'moves', 'movesLoans', 'yours', 'yoursLoans', 'share', 'among', 'alone', 'estimated', 'known', 'costs', 'restSays', 'restLines', 'covers', 'early')
    .extend({
      /** By number of the spec's list of lines (`industry/businesses.json`, `catalog`): the lines the player knows it by, so that one line has one name everywhere. One that is no line of the player's keeps the spec's words. */
      named: z.record(z.string().regex(/^\d+$/), z.array(z.string().min(1)).min(1)),
      families: z.strictObject(Object.fromEntries(INDUSTRY_FAMILIES.map((id) => [id, family])) as Record<(typeof INDUSTRY_FAMILIES)[number], typeof family>),
    }),
});
export type LinesBeyondUi = z.infer<typeof linesBeyondUiSchema>;
export const linesBeyondUiFrom = (config: BankConfig, source: unknown = raw): LinesBeyondUi => fillWords('ui/lines-beyond.json', parseConfig('ui/lines-beyond.json', linesBeyondUiSchema, source), config);
export const linesBeyondUi = linesBeyondUiFrom(bankConfig);
