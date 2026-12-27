import { z } from 'zod';
import raw from '../data/ui/line-products.json' with { type: 'json' };
import { businessesUi } from './businesses-ui';
import { HOLDINGS } from './customers';
import { ConfigError, parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);

/**
 * What the screens outside Businesses say of a line of business: what it adds to a product of Lending or Deposits and whether
 * the bank has it, and whose customers stand among the bank's. And what the section says of itself the first time it is
 * opened (21_new_game_and_onboarding.md §9). No save digests this file.
 */
export const lineProductsUiSchema = versioned(1, {
  source: sentence,
  adds: z.record(z.string(), z.strictObject({ says: sentence, also: z.array(z.string()).min(1).optional(), apart: z.literal(true).optional() })),
  comes: sentence,
  states: words('none', 'gone', 'refused', 'proposed', 'expired', 'unopened', 'purchase', 'atWork', 'idle', 'stopped', 'closing', 'closed', 'once'),
  /** Whose customers stand in a column of what the bank's customers hold. */
  holdings: z.array(z.strictObject({ holding: z.enum(HOLDINGS), lines: z.array(z.string()).min(1), says: sentence })),
  /** The lines whose holdings count for the Community Reinvestment Act, and the one whose do not: they are the holding company's. */
  development: z.strictObject({ lines: z.array(z.string()).min(1), outside: z.string() }),
  introduction: z.strictObject({
    /** The button that shows it again, and what a screen reader adds to its name. */
    ask: sentence,
    about: sentence,
    title: sentence,
    says: z.array(sentence).min(1),
    questions: z.array(z.strictObject({ asks: sentence, means: sentence })).length(5),
    ends: sentence,
    close: sentence,
  }),
});
export type LineProductsUi = z.infer<typeof lineProductsUiSchema>;

/** Every product a line of business brings has its words, and no other; every line named is one of the catalog's. */
export function lineProductsUiFrom(source: unknown = raw): LineProductsUi {
  const parsed = parseConfig('ui/line-products.json', lineProductsUiSchema, source), problems: string[] = [];
  const { products, lines } = businessesUi;
  for (const id of Object.keys(products)) if (!Object.hasOwn(parsed.adds, id)) problems.push(`adds: ${id} has no words`);
  for (const [id, { also }] of Object.entries(parsed.adds)) {
    if (!Object.hasOwn(products, id)) problems.push(`adds.${id}: no line of business brings it`);
    for (const line of also ?? []) if (!Object.hasOwn(lines, line)) problems.push(`adds.${id}: ${line} is no line of business`);
  }
  const { holdings, development } = parsed;
  for (const line of [...holdings.flatMap((one) => one.lines), ...development.lines, development.outside]) if (!Object.hasOwn(lines, line)) problems.push(`${line} is no line of business`);
  if (problems.length > 0) throw new ConfigError('ui/line-products.json', problems);
  return parsed;
}
export const lineProductsUi: LineProductsUi = lineProductsUiFrom();
