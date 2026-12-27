import { z } from 'zod';
import raw from '../data/ui/guidance.json' with { type: 'json' };
import { bankConfig, type BankConfig } from './bank';
import { ConfigError, parseConfig, versioned } from './parse';

const sentence = z.string().min(1);

const topicSchema = z.strictObject({
  /** What the control is, in one plain sentence. */
  what: sentence,
  /** The measures it moves. */
  affects: z.array(sentence).min(1),
  /** Risks and lags. */
  risks: sentence.optional(),
  /** What other banks do with it, or why the game cannot show it. */
  peers: sentence.optional(),
});
export type GuidanceTopic = z.infer<typeof topicSchema>;
/** A topic a family of businesses keeps in its own file of words, with the heading it is explained under: every part of it is there. */
export const familyTopicSchema = topicSchema.required().extend({ label: sentence });
export type FamilyTopic = z.infer<typeof familyTopicSchema>;

/**
 * Help text for the player's controls, keyed by control id (19_ui_ux_spec.md §6), so it can be edited without code.
 * A figure that a config file holds is not typed: `{months:authority.newMonths}` stands for it, a way of writing it and
 * where it is in `bankConfig` (`fillText`).
 */
export const guidanceConfigSchema = versioned(1, {
  controls: z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/), topicSchema),
});
export type GuidanceConfig = z.infer<typeof guidanceConfigSchema>;

const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const plain = (value: number, decimals: number) => value.toLocaleString('en-US', { maximumFractionDigits: decimals });
const inWords = (value: number) => SMALL[value] ?? plain(value, 2);
function money(dollars: number): string {
  for (const [size, name] of [[1e9, 'billion'], [1e6, 'million']] as const) if (Math.abs(dollars) >= size) return `$${plain(dollars / size, 2)} ${name}`;
  return `$${Number.isInteger(dollars) ? plain(dollars, 0) : dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
/** How a figure is written. Money is `dollars` or `cents` by what the file holds it in; a `percent` is held as a share. */
const WAYS = {
  percent: (value: number) => `${plain(value * 100, 2)}%`,
  dollars: money,
  cents: (value: number) => money(value / 100),
  months: (value: number) => `${inWords(value)} ${value === 1 ? 'month' : 'months'}`,
  count: inWords,
  multiple: (value: number) => `${plain(value, 2)} times`,
} as const;

/** The figure of a config at a path ("authority.newMonths"), or nothing where there is none. */
export function figureAt(config: BankConfig, path: string): number | undefined {
  const value = path.split('.').reduce<unknown>((at, key) => (at !== null && typeof at === 'object' && Object.hasOwn(at, key) ? (at as Record<string, unknown>)[key] : undefined), config);
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

const PLACEHOLDER = /\{([^{}]*)\}/g;

/** A text with each figure it stands for written in. Throws where a placeholder names no way of writing or no figure of the config. */
export function fillText(text: string, config: BankConfig): string {
  const filled = text.replace(PLACEHOLDER, (all, inside: string) => {
    const [way = '', path = ''] = inside.split(':');
    const value = figureAt(config, path);
    if (!Object.hasOwn(WAYS, way) || value === undefined) throw new RangeError(`${all} is no figure of the config`);
    return WAYS[way as keyof typeof WAYS](value);
  });
  if (/[{}]/.test(filled)) throw new RangeError(`a placeholder is not closed: ${text}`);
  return filled;
}

/** The words of a file with the figures of a config written in, at any depth. What the screen fills itself (`{month}`) is left as it stands. */
export function fillWords<T>(file: string, words: T, config: BankConfig): T {
  const problems: string[] = [];
  const walk = (value: unknown, at: string): unknown => {
    if (typeof value === 'string')
      return value.replace(/\{[a-z]+:[^{}]*\}/g, (figure) => {
        try {
          return fillText(figure, config);
        } catch (error) {
          problems.push(`${at}: ${(error as Error).message}`);
          return figure;
        }
      });
    if (Array.isArray(value)) return value.map((one, i) => walk(one, `${at}.${String(i)}`));
    return value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, walk(one, at ? `${at}.${key}` : key)])) : value;
  };
  const filled = walk(words, '') as T;
  if (problems.length > 0) throw new ConfigError(file, problems);
  return filled;
}

/** The guidance with the figures of a config written in. */
export function guidanceFrom(config: BankConfig, source: unknown = raw): GuidanceConfig {
  const parsed = parseConfig('ui/guidance.json', guidanceConfigSchema, source);
  const problems: string[] = [];
  const controls: GuidanceConfig['controls'] = {};
  for (const [id, topic] of Object.entries(parsed.controls)) {
    const fill = (text: string): string => {
      try {
        return fillText(text, config);
      } catch (error) {
        problems.push(`controls.${id}: ${(error as Error).message}`);
        return text;
      }
    };
    controls[id] = { what: fill(topic.what), affects: topic.affects.map(fill), ...(topic.risks ? { risks: fill(topic.risks) } : {}), ...(topic.peers ? { peers: fill(topic.peers) } : {}) };
  }
  if (problems.length > 0) throw new ConfigError('ui/guidance.json', problems);
  return { ...parsed, controls };
}
export const guidanceConfig: GuidanceConfig = guidanceFrom(bankConfig);
