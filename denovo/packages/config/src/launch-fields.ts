import { z } from 'zod';
import raw from '../data/ui/launch-fields.json' with { type: 'json' };
import { authority, businessCommandSchema, type BusinessCommand, type BusinessTerms } from './authority';
import { bankConfig, type BankConfig } from './bank';
import { BOOK, bookOf, SECOND, withAgency } from './families/agency-terms';
import { followed, offersService, serviceAt, withPart, withService } from './families/brokerage-services';
import { figureAt } from './guidance';
import { companyKey, companyName } from './launch-terms';
import { leastTeam, usualRoute } from './launch-usual';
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
  /**
   * The side held at the usual, where the game asks no price for going further: `least` of a cost or a delay, `most` of what others
   * pay the bank, `team` of the people a desk cannot open without. `because` says what the usual is; `{team}` is the team chosen.
   */
  hold: z.enum(['least', 'most', 'team']).optional(),
  because: sentence.optional(),
  decimals: z.int().min(0).max(3).optional(),
  /** What the end of an agreement means for its line: an order renews it; or the line may be started again once it is wound down; or neither. */
  ending: z.enum(['renewed', 'again', 'once']).optional(),
  /** A part an agreement may have or go without: a family's own form adds it, and the plain form shows it once it is there. */
  optional: z.literal(true).optional(),
  /** By value of the terms, what the player reads. */
  choices: z.record(z.string().min(1), sentence).optional(),
  /** A yes or no that puts a whole part into the agreement, as it is usually signed, or leaves it out. */
  elects: z.literal(true).optional(),
  ...scope,
}).refine((field) => !field.elects || (field.kind === 'yesNo' && field.paths.every((one) => one === SECOND || serviceAt(one)?.whole === one)), 'Only a part the agreement knows is put in or left out').refine((field) => !!field.hold === !!field.because, 'A side held at the usual says what that is').refine((field) => (field.kind === 'until') === !!field.ending, 'An agreement says what its end means').refine((field) => (field.kind === 'choice') === !!field.choices && ['choice', 'yesNo', 'company'].includes(field.kind) === (field.min === undefined || field.max === undefined), 'A choice has its words, and a figure its bounds');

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
  /** What the player states by signing: `{until}`, `{money}`, `{percent}`, `{number}`, `{count}` and `{mix}` stand for the value. `given`: it is not the player's to decide, and follows from the terms. */
  facts: z.array(z.strictObject({ paths: z.array(path).min(1), says: sentence, given: z.literal(true).optional(), ...scope })).min(1),
  /** Names that are the partner's own wherever the bank enters with one. */
  linked: z.array(path),
  /** Parts another part fixes; `mortgage.rural`, which stays as proposed: chosen, it would add a review and its cost and change nothing else in the game; and what a broker-dealer’s agreement says of the bank’s credit lines, which it may not offer. */
  hidden: z.array(path),
  /** What an agency sells, by product. */
  mix: z.record(line, sentence),
  /** What is said of the end of an agreement, by its `ending`: at the field, in the guidance and in the review. */
  endings: z.strictObject({ renewed: sentence, again: sentence, once: sentence }),
  /** Of a service of the treasury desk, beside its people and before it is signed: the desk's customers, how many the people named would serve, and what it lacks to do anything. */
  lane: z.strictObject({
    has: sentence.includes('{customers}'), grows: sentence.includes('{customers}').includes('{ready}'), serves: sentence.includes('{people}').includes('{first}').includes('{full}'), short: sentence, most: sentence,
    waits: z.strictObject({ remoteDeposit: sentence, domesticWire: sentence, businessCards: sentence }),
  }),
  /** What is said before signing of a line the bank may have once: by itself, or with services that work through it. */
  once: z.strictObject({ alone: sentence, with: sentence }),
  /** What is said of terms better than the usual, which no field of the form allows. */
  beyond: sentence,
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
  return { ...parsed, fields: parsed.fields.flatMap(({ paths, min, max, ...field }) => paths.map((one): LaunchField => ({ ...field, ...(field.ending ? { risks: `${field.risks ?? ''} ${parsed.endings[field.ending]}`.trim() } : {}), path: one, ...(min === undefined ? {} : { min: at(min) }), ...(max === undefined ? {} : { max: at(max) }) }))) };
}
export const launchForm = launchFieldsFrom(bankConfig);

type Tree = Readonly<Record<string, unknown>>;
export type TermValue = string | number | boolean;
/** What the terms say at a path; nothing where the line's agreement has no such part. */
export function termAt(terms: BusinessTerms, at: string): unknown {
  if (at === BOOK) return bookOf(terms);
  return at.split('.').reduce<unknown>((tree, key) => (tree !== null && typeof tree === 'object' && Object.hasOwn(tree, key) ? (tree as Tree)[key] : undefined), terms);
}
/** Where the terms say until when their agreement with outside companies runs, and what its end means for the line; undefined where they name no end. */
export const endOf = (terms: BusinessTerms): LaunchField | undefined => launchForm.fields.find((field) => field.kind === 'until' && termAt(terms, field.path) !== undefined);
const put = (tree: Tree, [key = '', ...rest]: readonly string[], value: unknown): Tree => ({ ...tree, [key]: rest.length ? put(tree[key] as Tree, rest, value) : value });

/** The terms with a part of the card agreement that may be left out left out. */
function without(terms: BusinessTerms, part: 'coBrand' | 'conversion'): BusinessTerms {
  const { [part]: gone, ...issuing } = terms.issuing ?? ({} as NonNullable<BusinessTerms['issuing']>);
  return gone === undefined ? terms : ({ ...terms, issuing } as BusinessTerms);
}
/** The agent program whose cards are taken over, as a draft holds it: its number and its issuer. Empty where none are. */
export const takeoverKey = (agent: number, issuer: string): string => `${String(agent)} ${issuer}`;
function takeoverOf(key: string) {
  const [agent, issuer = ''] = key.split(' ');
  return { agent: Number(agent), issuer, release: true as const };
}
/** Whether the form has the field for these terms: what they hold, and what may be put into them. */
const holds = (terms: BusinessTerms, { path: at, elects }: Pick<LaunchField, 'path' | 'elects'>): boolean => {
  if (elects && at === SECOND) return !!terms.agency;
  const part = elects && serviceAt(at);
  return part ? offersService(terms, part) : termAt(terms, at) !== undefined;
};
const teamOf = ({ route }: BusinessTerms): number | undefined => ('producers' in route ? route.producers : undefined);
/** What is usual at a place, for the team these terms have: of the way in by the reference terms, and of the team itself and the agreement as the game proposed them. */
export const usualAt = (terms: BusinessTerms, proposed: BusinessTerms, at: string): unknown => {
  // What is usual of a part the player put in is what it was put in with.
  const part = serviceAt(at);
  if (part && termAt(terms, part.whole) === undefined) return undefined;
  return usualOf(terms, withPart(proposed, at), at);
};
const usualOf = (terms: BusinessTerms, proposed: BusinessTerms, at: string): unknown =>
  termAt(at.startsWith('route.') && at !== 'route.producers' && terms.route.mode === proposed.route.mode ? { ...proposed, route: usualRoute(bankConfig, terms.line, terms.route.mode, teamOf(terms)) ?? proposed.route } : proposed, at);

/**
 * The terms with one of them changed, and with it whatever goes with it: a partner's name wherever the agreement names it, what the
 * bank is paid for card spending, and what is usual for a team of another size (its costs and the customers it brings). A cost the
 * player has raised is set again after the team.
 */
export function withTerm(terms: BusinessTerms, at: string, value: TermValue): BusinessTerms {
  // Cash back has a rate, and the other rewards have none.
  if (at === 'issuing.policy.reward.kind') return put(terms, ['issuing', 'policy', 'reward'], value === 'cash' ? { kind: value, rate: launchForm.fields.find((field) => field.path === 'issuing.policy.reward.rate')?.min } : { kind: value }) as BusinessTerms;
  if (at === 'issuing.coBrand' && value === '') return without(terms, 'coBrand');
  if (at === 'issuing.conversion') return value === '' ? without(terms, 'conversion') : (put(terms, ['issuing', 'conversion'], takeoverOf(String(value))) as BusinessTerms);
  if (at === BOOK || at === SECOND) return withAgency(terms, at, value);
  if (serviceAt(at)?.whole === at) return withService(terms, at, value === true);
  let next = put(terms, at.split('.'), value) as BusinessTerms;
  if (at === 'route.counterparty') for (const same of launchForm.linked) {
    const was = termAt(next, same);
    if (typeof was === 'string') next = put(next, same.split('.'), value) as BusinessTerms;
  }
  if (at === 'route.producers') next = { ...next, route: { ...next.route, ...teamCosts(usualRoute(bankConfig, terms.line, terms.route.mode, Number(value))) } as BusinessTerms['route'] };
  if (serviceAt(at)) next = followed(next);
  // Both insurers appoint an agency for as long.
  if (at === 'agency.appointmentEnd' && next.agency?.alternate) next = put(next, [...SECOND.split('.'), 'end'], value) as BusinessTerms;
  if (at === 'cards.bps' && next.route.mode === 'partner') next = put(next, ['route', 'bankShare'], Number(value) / 10_000) as BusinessTerms;
  return next;
}

const shownFor = ({ line: id, route }: BusinessTerms, part: Pick<Raw, keyof typeof scope>): boolean => (!part.lines || part.lines.includes(id)) && !part.except?.includes(id) && (!part.ways || part.ways.includes(route.mode));
/** What of a way in follows the size of the team. */
const teamCosts = (route: BusinessTerms['route'] | null) =>
  route?.mode === 'build' ? { platformCents: route.platformCents } : route?.mode === 'liftout' ? { signingCents: route.signingCents, guaranteesCents: route.guaranteesCents, portableClients: route.portableClients } : {};

/** The bounds of a field for these terms: those of the form, with the side the owner holds at what is usual. Its `because` names the team. */
function bounded(field: LaunchField, terms: BusinessTerms, proposed: BusinessTerms): LaunchField {
  const { hold, because, ...open } = field, team = teamOf(terms) ?? 0;
  if (!hold) return field;
  const least = leastTeam(bankConfig, terms.line), usual = hold === 'team' ? least : Number(usualAt(terms, proposed, field.path));
  if (hold === 'team' && least <= Number(field.min)) return open;
  return { ...field, because: (because ?? '').replace('{team}', String(team)), ...(hold === 'most' ? { max: Math.min(Number(field.max), usual) } : { min: Math.max(Number(field.min), usual) }) };
}
/** The parts of these terms the player may change, in the form's order, each with its bounds for them. `proposed`: the terms the game drew up for this line and way. */
export const fieldsOf = (terms: BusinessTerms, proposed: BusinessTerms): readonly LaunchField[] =>
  launchForm.fields.filter((field) => holds(terms, field) && shownFor(terms, field)).map((field) => bounded(field, terms, proposed));

/**
 * The one check of the owner's rule (26 December 2026), whatever form drew the terms up: the places where they cost less than is
 * usual, or claim more. Nothing where they may be signed. The game's own schema and rules allow more, and do not ask.
 */
export function beyondUsual(terms: BusinessTerms, proposed: BusinessTerms): readonly string[] {
  const held = fieldsOf(terms, proposed).filter(({ hold, path: at, min = -Infinity, max = Infinity }) => hold && (Number(termAt(terms, at)) < min || Number(termAt(terms, at)) > max)).map((field) => field.path);
  const given = launchForm.facts.filter((fact) => fact.given && shownFor(terms, fact)).flatMap((fact) => fact.paths).filter((at) => termAt(terms, at) !== usualAt(terms, proposed, at));
  return [...held, ...given];
}

/** What signing these terms states beside them, each sentence once with the value it stands for. */
export function factsOf(terms: BusinessTerms): readonly { readonly says: string; readonly path: string; readonly value: unknown; /** Whether it is not the player's to decide. */ readonly given: boolean }[] {
  return launchForm.facts.filter((fact) => shownFor(terms, fact)).flatMap(({ paths, says, given = false }) => {
    const at = paths.find((one) => ![undefined, false].includes(termAt(terms, one) as undefined));
    return at ? [{ says, path: at, value: termAt(terms, at), given }] : [];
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
const anew = ({ path: at }: { readonly path: string }): boolean => /^(route|merchant|wealth|lease\.vendor)\./.test(at);
/** The fields of that part, with the bounds of a launch: `proposed` are the terms the game drew up for the handover. */
export const handoverFields = (terms: BusinessTerms, proposed: BusinessTerms): readonly LaunchField[] => fieldsOf(terms, proposed).filter(anew);
/** What is told of that part beside its fields, as at a launch. */
export const handoverFacts = (terms: BusinessTerms): ReturnType<typeof factsOf> => factsOf(terms).filter(anew);
/** Whether a business may be handed over on these terms at all, whatever the bank: the game's own schema. */
export const handoverHolds = (terms: BusinessTerms): boolean => businessCommandSchema.safeParse({ action: 'convert', id: 1, month: 0, ...handoverOf(terms) }).success;
