/** The shapes the words of a family of businesses are made of, for the families that share them (Stage 35, E7, E8, E4 and E12). */
import { z } from 'zod';
import type { BankConfig } from '../bank';
import { familyTopicSchema, fillWords } from '../guidance';
import { ConfigError, parseConfig } from '../parse';

export const sentence = z.string().min(1);
/** A sentence for each of these keys, and no other. */
export const keyed = <K extends string>(...keys: readonly K[]) => each(sentence, ...keys);
/** One of a shape for each of these keys, and no other. */
export const each = <S extends z.ZodType, K extends string>(shape: S, ...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, shape])) as Record<K, S>);
/** A point of how a business works, with its heading. */
export const points = z.array(z.strictObject({ title: sentence, says: sentence })).min(1);
/** A figure of a business: its name, and how it is reckoned. */
export const figure = z.strictObject({ name: sentence, how: sentence });
/** An order: what it is called, what its button says, and what is said over its form. */
export const act = z.strictObject({ name: sentence, sign: sentence, says: sentence });
export const topics = <K extends string>(...keys: readonly K[]) => each(familyTopicSchema, ...keys);

/** A family's words, read and with the figures of a config written in. What the screen fills itself (`{month}`) stands without a colon. */
export function readWords<T>(name: string, schema: z.ZodType<T>, source: unknown, config: BankConfig): T {
  const file = `ui/families/${name}.json`, words = fillWords(file, parseConfig(file, schema, source), config), left = /\{[a-z]+:[^{}]*\}/.exec(JSON.stringify(words));
  if (left) throw new ConfigError(file, [`${left[0]} is no figure of the config`]);
  return words;
}
