import { z } from 'zod';
import raw from '../data/ui/business-catalog.json' with { type: 'json' };
import { authority } from './authority';
import { bankConfig, type BankConfig } from './bank';
import { figureAt, fillText } from './guidance';
import { ConfigError, parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const line = z.string().regex(/^[A-Za-z][A-Za-z_]*$/);
const route = z.enum(['partner', 'build', 'liftout', 'buy']);

/**
 * What Businesses > Catalog says of a line beside its name (`ui/businesses.json`): the size the advice names, why a way into
 * it does not exist, what its volume is counted in, and the books the bank has without a line of their own. A figure a config
 * file holds is not typed: `{cents:warehouse.scale}` stands for it (`fillText`). No save digests this file.
 */
export const businessCatalogUiSchema = versioned(1, {
  /** What the review the engine calls a license is, where it is no plain state license. */
  registrations: z.record(line, sentence),
  /** What each way is like, whatever the line. */
  ways: z.record(route, sentence),
  /** Why a line cannot be entered in a way it does not have. */
  notOffered: z.array(z.strictObject({ lines: z.array(line).min(1), modes: z.array(route).min(1), says: sentence })).min(1),
  /** By line: the size it is advised for, and where that is a size of the bank itself, the figure to set beside its assets. */
  advice: z.record(line, z.strictObject({ says: sentence, assets: z.string().regex(/^(cents|dollars):[A-Za-z.]+$/).optional() })),
  /** By `Measure` of the engine: what a volume is counted in, and what the money behind it is. */
  measures: z.record(line, z.strictObject({ count: sentence.optional(), money: sentence.optional() }).refine((x) => !!x.count || !!x.money)),
  basis: z.strictObject({ own: sentence, common: sentence, adverse: sentence, unknown: sentence, team: sentence, drafted: sentence, most: sentence }),
  /** What a bank does from its first day, with the page it is run on. */
  books: z.array(z.strictObject({ name: sentence, what: sentence, to: z.string().regex(/^\/play\/[a-z-]+\/[a-z-]+$/) })).min(1),
}).superRefine((words, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message });
  const known = authority.profiles.map((profile) => profile.id);
  for (const { id, modes } of authority.profiles) {
    if (!words.advice[id]) fail(`${id} needs its advice on size`);
    for (const mode of route.options) {
      const told = words.notOffered.filter((one) => one.lines.includes(id) && one.modes.includes(mode)).length;
      if (told !== (modes.includes(mode) ? 0 : 1)) fail(`${id}: ${mode} is ${told ? 'explained, and need not be' : 'left out with no reason'}`);
    }
  }
  for (const id of [...Object.keys(words.registrations), ...Object.keys(words.advice), ...words.notOffered.flatMap((one) => one.lines)]) if (!known.includes(id)) fail(`${id} is no line of business`);
});
export type BusinessCatalogUi = z.infer<typeof businessCatalogUiSchema>;
export interface SizeAdvice { readonly says: string; /** The bank's assets the advice starts from, cents. */ readonly assets?: number }

/** The words with the figures of a config written in. */
export function businessCatalogUiFrom(config: BankConfig, source: unknown = raw): Omit<BusinessCatalogUi, 'advice'> & { readonly advice: Readonly<Record<string, SizeAdvice>> } {
  const parsed = parseConfig('ui/business-catalog.json', businessCatalogUiSchema, source);
  const advice = Object.fromEntries(Object.entries(parsed.advice).map(([id, { says, assets }]) => {
    try {
      if (assets === undefined) return [id, { says: fillText(says, config) }];
      const [way, path = ''] = assets.split(':'), figure = figureAt(config, path);
      if (figure === undefined) throw new RangeError(`${assets} is no figure of the config`);
      return [id, { says: fillText(says, config), assets: way === 'cents' ? figure : figure * 100 }];
    } catch (error) {
      throw new ConfigError('ui/business-catalog.json', [`advice.${id}: ${(error as Error).message}`]);
    }
  }));
  return { ...parsed, advice };
}
export const businessCatalogUi = businessCatalogUiFrom(bankConfig);
