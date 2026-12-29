import { z } from 'zod';
import raw from '../data/ui/performance.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);
/** A sentence with these figures in it, each once. */
const holding = (...figures: readonly string[]) => sentence.refine((text) => figures.every((figure) => text.split(`{${figure}}`).length === 2), `It must hold ${figures.join(' and ')}`);
const cut = z.strictObject({ name: sentence, says: sentence });
const named = z.record(z.string().regex(/^[a-zA-Z]+$/), sentence);

/**
 * What Businesses > Performance says of the parts of the company and of each figure (12_business_lines.md §6, 20 §5): what the rows
 * may be, the names of the books that are no line of the catalog, how each figure is reckoned, and why one is missing. The figures
 * are the management accounts'. No save digests this file.
 */
export const performanceUiSchema = versioned(1, {
  cuts: z.strictObject({ line: cut, entity: cut, segment: cut, product: cut, channel: cut, partner: cut }),
  spans: words('month', 'quarter', 'ytd', 'trailing', 'year'),
  books: words('company', 'bank', 'parent'),
  /** What to know of the books of one company. */
  alone: words('bank', 'parent', 'company'),
  kinds: words('business', 'book', 'company', 'segment', 'product', 'channel', 'partner', 'shared', 'unassigned', 'eliminated'),
  /** What a line is where the rows are kinds of customer and it serves no one kind. */
  unsplit: sentence,
  /** By the management accounts' own names: the books every bank has, and what is no line's. */
  lines: named,
  /** The pools of common costs where the rows are products, by what each is shared by. */
  pools: words('accounts', 'transactions', 'fte', 'originations', 'space', 'platform', 'overhead'),
  /** Services that are no product of the catalog. */
  products: named,
  /** Kinds of borrower, and what is raised in the market: depositors have their names on every screen (`SEGMENT_NAMES`). */
  segments: named,
  parts: z.strictObject({ affiliate: holding('line'), referrals: holding('line'), filing: holding('line') }),
  /** Where the accounts name something this file does not. */
  unknown: sentence,
  rest: words('channel', 'partner'),
  eliminated: sentence,
  notes: words('eliminated', 'shared', 'unassigned', 'taxed'),
  methods: words('revenue', 'rwa', 'both'),
  how: z.strictObject({
    ...words('interestIncome', 'interestExpense', 'fees', 'gains', 'revenue', 'ftp', 'direct', 'allocated', 'overhead', 'provision', 'pretax', 'net', 'roe', 'raroc', 'averageBalance', 'realizedRate', 'transactions', 'price', 'originations', 'expected').shape,
    capital: holding('target'),
    spread: holding('coe'),
  }),
  missing: words('noCapital', 'mishaps', 'noCoe', 'noBalance', 'noCount', 'partial'),
  /** Why there is nothing to show, or nothing to measure against. */
  gaps: z.strictObject({ ...words('unvalued', 'none', 'noParent', 'untied').shape, before: holding('month') }),
  services: words('says', 'both', 'price', 'clients', 'margin', 'charge'),
  /** Of a holding company's office whose work the bank books: where its result stands, and what of the bank's row is its. */
  offices: z.strictObject({ own: holding('office', 'row'), holds: holding('office'), brought: holding('income', 'direct', 'left'), /** The same where its loans brought a loss. */ lost: holding('loss', 'direct', 'left'), alone: holding('pretax'), shared: holding('others'), short: holding('row'), change: holding('row'), far: sentence, study: sentence }),
  peers: words('whole', 'none', 'books'),
  /** What the management accounts do not tell apart, by the engine's own sentence. */
  unavailable: z.array(z.strictObject({ code: sentence, says: sentence })).min(1),
  /** A projection's lines beside the company's income. */
  effect: z.strictObject({ rest: holding('rest', 'total'), taken: holding('amount'), left: holding('amount') }),
});
export type PerformanceUi = z.infer<typeof performanceUiSchema>;
export const performanceUi: PerformanceUi = parseConfig('ui/performance.json', performanceUiSchema, raw);
