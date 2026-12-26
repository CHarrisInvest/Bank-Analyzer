import { z } from 'zod';
import raw from '../data/ui/launch-fields.json' with { type: 'json' };
import { authority, businessCommandSchema, type BusinessCommand, type BusinessTerms } from './authority';
import { bankConfig, type BankConfig } from './bank';
import { figureAt } from './guidance';
import { companyKey, companyName } from './launch-terms';
import { ConfigError, parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
/** Where a figure of the terms stands ("route.bankShare", "ndfi.limit"). */
const path = z.string().regex(/^[a-z][A-Za-z]*(\.[a-z][A-Za-z]*)+$/);
const line = z.string().regex(/^[A-Za-z][A-Za-z_]*$/);
const mode = z.enum(['partner', 'build', 'liftout', 'buy']);
const bound = z.union([z.number(), z.string().regex(/^[a-z][A-Za-z]*(\.[A-Za-z0-9]+)+$/)]);

/** The lines and the ways a part of the form is shown for; every one that has it where these are left out. */
const scope = { lines: z.array(line).min(1).optional(), except: z.array(line).min(1).optional(), ways: z.array(mode).min(1).optional() };
const fieldSchema = z.strictObject({
  paths: z.array(path).min(1),
  /** Money is held in cents, a percent as a share, and `until` as the month of the game it ends in: it is typed as the months it runs. */
  kind: z.enum(['money', 'percent', 'bps', 'count', 'months', 'multiple', 'until', 'choice', 'yesNo', 'company']),
  label: sentence,
  what: sentence,
  affects: z.array(sentence).min(1),
  risks: sentence.optional(),
  /** Both ends allowed, in what the terms hold; for `until`, months from now. A figure a config file holds is named by its place. */
  min: bound.optional(),
  max: bound.optional(),
  decimals: z.int().min(0).max(3).optional(),
  /** By value of the terms, what the player reads. */
  choices: z.record(z.string().min(1), sentence).optional(),
  ...scope,
}).refine((field) => (field.kind === 'choice') === !!field.choices && ['choice', 'yesNo', 'company'].includes(field.kind) === (field.min === undefined || field.max === undefined), 'A choice has its words, and a figure its bounds');

/**
 * The terms of a launch as a form (12_business_lines.md §1; Stage 35, B2): which parts of a proposal the player may change,
 * within what bounds and in what words, and what signing the rest states. One form serves every line; a family that needs
 * more has a component of its own. Words and the screen's bounds alone: no save digests this file.
 */
export const launchFieldsSchema = versioned(1, {
  source: sentence,
  /** How many outside companies of a kind there are to choose from. */
  companies: z.int().min(1).max(9),
  /** The largest team a study of break-even reads: each customer it could serve is reckoned by itself, and past this it says no more. */
  studiedTeam: z.int().min(1).max(500),
  /** What is said of a larger one: `{count}` is that team. */
  studied: sentence.includes('{count}'),
  /** Why no figure of other banks is shown beside a term. */
  peers: sentence,
  fields: z.array(fieldSchema).min(1),
  /** What the player states by signing: `{until}`, `{money}`, `{count}` and `{mix}` stand for the value. */
  facts: z.array(z.strictObject({ paths: z.array(path).min(1), says: sentence, ...scope })).min(1),
  /** Names that are the partner's own wherever the bank enters with one. */
  linked: z.array(path),
  /** Parts another part fixes. */
  hidden: z.array(path),
  /** What an agency sells, by product. */
  mix: z.record(line, sentence),
  /** What is said where each term is within its bounds and the schema still refuses them together. */
  together: sentence,
}).superRefine((form, ctx) => {
  const known = authority.profiles.map((profile) => profile.id);
  for (const id of [...form.fields, ...form.facts].flatMap((field) => [...(field.lines ?? []), ...(field.except ?? [])])) if (!known.includes(id)) ctx.addIssue({ code: 'custom', message: `${id} is no line of business` });
});
type Raw = z.infer<typeof fieldSchema>;
export interface LaunchField extends Omit<Raw, 'paths' | 'min' | 'max'> {
  readonly path: string;
  readonly min?: number;
  readonly max?: number;
}
type Form = Omit<z.infer<typeof launchFieldsSchema>, 'fields'> & { readonly fields: readonly LaunchField[] };

/** The form with the figures of a config read in, a field for each path. */
export function launchFieldsFrom(config: BankConfig, source: unknown = raw): Form {
  const parsed = parseConfig('ui/launch-fields.json', launchFieldsSchema, source);
  const at = (value: number | string): number => {
    const figure = typeof value === 'number' ? value : figureAt(config, value);
    if (figure === undefined) throw new ConfigError('ui/launch-fields.json', [`${value} is no figure of the config`]);
    return figure;
  };
  return { ...parsed, fields: parsed.fields.flatMap(({ paths, min, max, ...field }) => paths.map((one): LaunchField => ({ ...field, path: one, ...(min === undefined ? {} : { min: at(min) }), ...(max === undefined ? {} : { max: at(max) }) }))) };
}
export const launchForm = launchFieldsFrom(bankConfig);

type Tree = Readonly<Record<string, unknown>>;
export type TermValue = string | number | boolean;
/** What the terms say at a path; nothing where the line's agreement has no such part. */
export function termAt(terms: BusinessTerms, at: string): unknown {
  return at.split('.').reduce<unknown>((tree, key) => (tree !== null && typeof tree === 'object' && Object.hasOwn(tree, key) ? (tree as Tree)[key] : undefined), terms);
}
const put = (tree: Tree, [key = '', ...rest]: readonly string[], value: unknown): Tree => ({ ...tree, [key]: rest.length ? put(tree[key] as Tree, rest, value) : value });

/** The terms with one of them changed, and with it whatever must say the same: a partner's name wherever the agreement names it, and what the bank is paid for card spending. */
export function withTerm(terms: BusinessTerms, at: string, value: TermValue): BusinessTerms {
  // Cash back has a rate, and the other rewards have none.
  if (at === 'issuing.policy.reward.kind') return put(terms, ['issuing', 'policy', 'reward'], value === 'cash' ? { kind: value, rate: launchForm.fields.find((field) => field.path === 'issuing.policy.reward.rate')?.min } : { kind: value }) as BusinessTerms;
  let next = put(terms, at.split('.'), value) as BusinessTerms;
  if (at === 'route.counterparty') for (const same of launchForm.linked) {
    const was = termAt(next, same);
    if (typeof was === 'string') next = put(next, same.split('.'), value) as BusinessTerms;
  }
  if (at === 'cards.bps' && next.route.mode === 'partner') next = put(next, ['route', 'bankShare'], Number(value) / 10_000) as BusinessTerms;
  return next;
}

const shownFor = ({ line: id, route }: BusinessTerms, part: Pick<Raw, keyof typeof scope>): boolean => (!part.lines || part.lines.includes(id)) && !part.except?.includes(id) && (!part.ways || part.ways.includes(route.mode));
/** The parts of these terms the player may change, in the form's order. */
export const fieldsOf = (terms: BusinessTerms): readonly LaunchField[] => launchForm.fields.filter((field) => termAt(terms, field.path) !== undefined && shownFor(terms, field));
/** What signing these terms states beside them, each sentence once with the value it stands for. */
export function factsOf(terms: BusinessTerms): readonly { readonly says: string; readonly path: string; readonly value: unknown }[] {
  return launchForm.facts.filter((fact) => shownFor(terms, fact)).flatMap(({ paths, says }) => {
    const at = paths.find((one) => ![undefined, false].includes(termAt(terms, one) as undefined));
    return at ? [{ says, path: at, value: termAt(terms, at) }] : [];
  });
}

/** The outside companies of a kind to choose from, as the terms write them: a key where they hold a key, a name where they hold a name. */
export function companiesLike(value: string): readonly { readonly value: string; readonly label: string }[] {
  const isKey = /^[a-z]/.test(value), kind = (isKey ? companyName(value) : value).replace(/ \d+$/, '');
  return Array.from({ length: launchForm.companies }, (_, i) => `${kind} ${i + 1}`).map((label) => ({ label, value: isKey ? companyKey(label) : label }));
}

/** Whether a launch may be signed on these terms at all, whatever the bank: the game's own schema. */
export const termsHold = (terms: BusinessTerms): boolean => businessCommandSchema.safeParse({ action: 'launch', id: 1, month: 0, terms }).success;

type Handover = Omit<Extract<BusinessCommand, { action: 'convert' }>, 'action' | 'month' | 'id'>;
/** The part of these terms that is agreed anew where the bank hands a business of its own to an outside company: the rest of the agreement goes over as it stands. */
export function handoverOf({ route, merchant, lease, wealth }: BusinessTerms): Handover {
  if (route.mode !== 'partner') throw new RangeError('A business is handed to an outside company alone');
  const { counterparty, bankShare, setupCents } = route;
  return { counterparty, bankShare, setupCents, ...(merchant ? { merchant } : {}), ...(lease?.vendor ? { vendor: lease.vendor } : {}), ...(wealth ? { wealth } : {}) };
}
/** The fields of that part. */
export const handoverFields = (terms: BusinessTerms): readonly LaunchField[] => fieldsOf(terms).filter(({ path: at }) => /^(route|merchant|wealth|lease\.vendor)\./.test(at));
/** Whether a business may be handed over on these terms at all, whatever the bank: the game's own schema. */
export const handoverHolds = (terms: BusinessTerms): boolean => businessCommandSchema.safeParse({ action: 'convert', id: 1, month: 0, ...handoverOf(terms) }).success;
