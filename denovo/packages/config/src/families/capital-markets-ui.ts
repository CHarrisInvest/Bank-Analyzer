import { z } from 'zod';
import raw from '../../data/ui/families/capital-markets.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { bankingLine } from '../capital-markets';
import { familyTopicSchema, fillWords } from '../guidance';
import { CONTROL_MODES } from '../player';
import { parseConfig, versioned } from '../parse';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);
const section = z.strictObject({ title: sentence, says: sentence });
const order = z.strictObject({ name: sentence, apply: sentence, says: sentence });
const figure = z.strictObject({ name: sentence, how: sentence });

/** The orders a capital markets desk takes, one a month; `none` holds its rule for the month. */
export const UNDERWRITING_ORDERS = ['take', 'clear', 'terms', 'none'] as const;
/** What the guidance panel explains of them: each control's own topic, kept with its family and not in `ui/guidance.json`. */
export const UNDERWRITING_TOPICS = ['take', 'clear', 'alone', 'mode', 'commitment', 'inventory', 'spread', 'revenue', 'equity', 'services', 'utilization', 'review'] as const;
export const UNDERWRITING_FIGURES = ['signed', 'taken', 'rate', 'use', 'fees', 'trading', 'office', 'work', 'result', 'held'] as const;

/**
 * What the screens say of the municipal dealers and the investment bank (12 §4.6; Stage 35, E10), in one file of their own. A
 * figure a config file holds is named by its place (`fillWords`); `{number}`, `{amount}` and the rest without a colon are the
 * desk's own, filled by the screen. No save digests this file.
 */
export const capitalMarketsUiSchema = versioned(1, {
  source: sentence,
  /** How the business works, a point at a time: the engine's `guidance` of a desk is these in a row. */
  how: z.strictObject({ municipal: z.array(section).min(1), banking: z.array(section).min(1) }),
  /** What a client asks for: by its security, and debt placed as agent by its kind. */
  kinds: words('go', 'revenue', 'conduit', 'corporate', 'equity', 'placement', 'company'),
  clients: z.strictObject({ municipal: sentence.includes('{number}'), banking: sentence.includes('{number}') }),
  /** What a team costs and can do, told beside the agreement of a launch. */
  launch: z.strictObject({ people: sentence, partnerPeople: sentence, running: sentence, places: words('municipal', 'banking'), limits: sentence, bank: sentence, bounds: sentence }),
  /** Of the issues clients bring, what the capital it opens on carries. */
  issues: words('clients', 'part', 'company', 'bank', 'none', 'some', 'all', 'needs', 'other', 'board', 'cash'),
  /** What a study of when it pays counts in, and where the capital there is cannot take that. */
  counted: words('each', 'share', 'mix', 'company', 'bank', 'other', 'part'),
  orders: z.strictObject(Object.fromEntries(UNDERWRITING_ORDERS.map((key) => [key, order])) as Record<(typeof UNDERWRITING_ORDERS)[number], typeof order>),
  topics: z.strictObject(Object.fromEntries(UNDERWRITING_TOPICS.map((key) => [key, familyTopicSchema])) as Record<(typeof UNDERWRITING_TOPICS)[number], typeof familyTopicSchema>),
  /** The month's exception beside an order: only what is ordered. */
  alone: sentence,
  modes: z.record(z.enum(CONTROL_MODES), sentence),
  /** Of terms before they are signed: bounds that let nothing through, bounds at odds, and terms that would stop the desk. */
  notes: words('idle', 'smaller', 'unreviewed', 'full'),
  /** What the coming month would make of each piece of work, and of each holding told to be sold. */
  verdicts: words('order', 'policy', 'delegated', 'company', 'bank', 'nobody', 'sold', 'part'),
  figures: z.strictObject(Object.fromEntries(UNDERWRITING_FIGURES.map((key) => [key, figure])) as Record<(typeof UNDERWRITING_FIGURES)[number], typeof figure>),
  /** How busy clients were against an ordinary month; `bands` are where a dry month ends and a booming one begins, a first judgment for the words alone. */
  market: words('dry', 'usual', 'booming').extend({ bands: z.tuple([z.number().positive(), z.number().positive()]) }),
});
export type CapitalMarketsUi = z.infer<typeof capitalMarketsUiSchema>;
export const capitalMarketsUiFrom = (config: BankConfig, source: unknown = raw): CapitalMarketsUi =>
  fillWords('ui/families/capital-markets.json', parseConfig('ui/families/capital-markets.json', capitalMarketsUiSchema, source), config);
export const capitalMarketsUi = capitalMarketsUiFrom(bankConfig);

export const deskKind = (line: string): 'municipal' | 'banking' => (line === bankingLine ? 'banking' : 'municipal');
const read = new WeakMap<BankConfig, CapitalMarketsUi>([[bankConfig, capitalMarketsUi]]);
/** How a line of these works, as one text on the figures of a config: what the engine's view of a desk calls its guidance. */
export function underwritingGuidance(config: BankConfig, line: string): string {
  const own = read.get(config) ?? capitalMarketsUiFrom(config);
  read.set(config, own);
  return own.how[deskKind(line)].map((point) => point.says).join(' ');
}
