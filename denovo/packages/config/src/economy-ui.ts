import { z } from 'zod';
import raw from '../data/ui/economy.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/);
const sentence = z.string().min(1);

/**
 * What the Economy screens show and how they explain it (04_macro_economy.md §10,
 * 19_ui_ux_spec.md §6): the indicators of the national dashboard with their plain-language
 * guidance, and the words for what moves a figure. Text lives here so it can be edited without code.
 */
export const economyUiSchema = versioned(1, {
  groups: z.array(z.strictObject({ id, label: sentence })).min(1),
  indicators: z
    .array(
      z.strictObject({
        /** A series of the national economy. */
        id,
        label: sentence,
        group: id,
        /** Shown as it stands, or as its change over twelve months. */
        show: z.enum(['level', 'yearlyChange']),
        /** `percent`: a rate or share. `change`: a change over the year. `number`: an index level. `count`: units a year. `price`: dollars. */
        format: z.enum(['percent', 'change', 'number', 'count', 'price']),
        /** What it is, in one plain sentence. */
        what: sentence,
        /** What it moves at a bank. */
        affects: z.array(sentence).min(1),
      }),
    )
    .min(1)
    .refine((list) => new Set(list.map((item) => item.id)).size === list.length, 'each indicator must appear once'),
  /** What moved a figure, as it reads in a sentence: "the 10-year Treasury yield". */
  drivers: z.record(id, sentence),
  /** Shocks, as a line of news. */
  shocks: z.record(id, sentence),
  /** Controls and readings of the Economy and Plan screens, keyed by id. */
  notes: z.record(id, sentence),
});
export type EconomyUiConfig = z.infer<typeof economyUiSchema>;
export const economyUiConfig: EconomyUiConfig = parseConfig('ui/economy.json', economyUiSchema, raw);
