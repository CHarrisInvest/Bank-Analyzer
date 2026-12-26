import { z } from 'zod';
import raw from '../data/ui/add-ons.json' with { type: 'json' };
import { bankConfig, type BankConfig } from './bank';
import { fillText } from './guidance';
import { ConfigError, parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const id = z.string().regex(/^[a-z][A-Za-z]*$/);
const bond = z.strictObject({ says: sentence, short: sentence });
const step = z.strictObject({
  /** Left out where the step is a line of business, which has both from `ui/businesses.json`. */
  name: sentence.optional(),
  what: sentence.optional(),
  /** What it changes for the bank once it is at work. */
  effect: sentence,
  /** The page it is taken up on, where that is no business's. */
  to: z.string().regex(/^\/play\/[a-z-]+\/[a-z-]+$/).optional(),
}).refine((x) => !x.name === !x.what, 'a name and what it is go together');

/**
 * What Businesses > Add-ons says of the trees of 12 §5. Which steps there are and what each stands on are the engine's; the
 * words for each are here, by its key. A figure a config file holds is not typed: `{cents:dealer.minimum}` stands for it
 * (`fillText`). No save digests this file.
 */
export const addOnsUiSchema = versioned(1, {
  source: sentence,
  /** The share of clients proposed to take up a brokerage service. */
  adoption: z.number().positive().max(0.5),
  trees: z.array(z.strictObject({ id, name: sentence, says: sentence })).min(1),
  /** How a step of each kind is taken up; `{line}` stands for the line it is part of. */
  kinds: z.strictObject({ held: sentence, page: sentence, line: sentence, raised: sentence, signed: sentence, order: sentence, either: sentence, earned: sentence }),
  states: z.strictObject({ atWork: sentence, coming: sentence, earning: sentence, stopped: sentence, passed: sentence, open: sentence, after: sentence, atSigning: sentence, closed: sentence, gone: sentence, leftOut: sentence }),
  /** What a step says of one it stands on that is not there yet, by `StepBond` of the engine: in full, and in the list beside its name. */
  bonds: z.strictObject({ gone: bond, start: bond, work: bond, same: bond, usual: bond }),
  steps: z.record(id, step),
});
export type AddOnsUi = z.infer<typeof addOnsUiSchema>;

/** The words with the figures of a config written in. */
export function addOnsUiFrom(config: BankConfig, source: unknown = raw): AddOnsUi {
  const parsed = parseConfig('ui/add-ons.json', addOnsUiSchema, source);
  const steps = Object.fromEntries(Object.entries(parsed.steps).map(([key, words]) => {
    try {
      return [key, { ...words, ...(words.what ? { what: fillText(words.what, config) } : {}), effect: fillText(words.effect, config) }];
    } catch (error) {
      throw new ConfigError('ui/add-ons.json', [`steps.${key}: ${(error as Error).message}`]);
    }
  }));
  return { ...parsed, steps };
}
export const addOnsUi = addOnsUiFrom(bankConfig);
