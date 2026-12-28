import { z } from 'zod';
import raw from '../data/ui/businesses.json' with { type: 'json' };
import { authority, businessBookSchema } from './authority';
import { parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const named = z.strictObject({ name: sentence, says: sentence });
const left = named.extend({ gone: sentence, waits: sentence });
/** Each word the engine gives as a reason, once, with what the player reads in its place. */
const translation = z.strictObject({ code: sentence, says: sentence });
/** The same of what stops a launch: the way to mend it, and the page of the game where that is done, if there is one. */
const mendable = translation.extend({ mend: sentence.optional(), to: z.string().regex(/^\/play\/[a-z-]+\/[a-z-]+$/).optional() });
const once = (rows: readonly { readonly code: string }[]) => new Set(rows.map((row) => row.code)).size === rows.length;
const TWICE = 'A word is explained twice';

const line = z.string().regex(/^[A-Za-z][A-Za-z_]*$/);
const entity = z.enum(['bank', 'bank_sub', 'financial_sub', 'bhc_sub', 'fhc_sub']);
const route = z.enum(['partner', 'build', 'liftout', 'buy']);
const { status, pending, reviews } = businessBookSchema.shape.cases.element.shape;

/**
 * The words of the Businesses screens (17_lines_of_business.md, 19_ui_ux_spec.md §3): the lines' names and families, and plain
 * words for who owns one, how it is entered, where it stands and what holds it back. The engine speaks in keys; no key is shown.
 * Words for the screens alone: no save digests this file.
 */
export const businessesUiSchema = versioned(1, {
  /** In the order the catalog lists them. */
  families: z.array(z.strictObject({ id: line, name: sentence, lines: z.array(line).min(1) })).min(1),
  /** By line of `businesses/authority.json`: its name, and what it does in a sentence. */
  lines: z.record(line, z.strictObject({ name: sentence, what: sentence })),
  owners: z.record(entity, named),
  routes: z.record(route, sentence),
  stages: z.record(status, named),
  /** A purchase, which is never completed: what its proposal is called and stands at, where no business of another way would say it so. */
  purchase: z.strictObject({ has: sentence, building: named, expired: named, next: sentence, funded: sentence, staffed: sentence, working: sentence, room: sentence, waits: sentence, leads: sentence }),
  /** A business that has wound down to nothing. */
  finished: named,
  /** A stopped service of a business the bank has closed or handed over, and a proposal of one: where it stands, what its questions are answered with, and the one thing to do. */
  left,
  never: left,
  /** One that was stopped before its owner paid for setting it up. */
  unstarted: named,
  /** A closed service whose clients stay with the business it is part of. */
  outlasts: sentence,
  /** An insurer its state has taken over, whatever stage it was in. */
  seized: named,
  /** One that may work and whose owner has not paid for setting it up. */
  unopened: named,
  reviews: z.record(reviews.element.shape.kind, sentence),
  next: z.record(z.enum(['filing', 'opening', 'license', 'agreement']), sentence),
  /** The same of a date that has gone by. */
  past: z.record(z.enum(['license', 'agreement']), sentence),
  /** The same of one that falls in the month to be played. */
  ending: z.record(z.enum(['license', 'agreement']), sentence),
  /** What a proposed service waits for while the business it would be part of is not at work yet. */
  awaits: z.strictObject({ opening: sentence.includes('{line}'), renewal: sentence.includes('{line}') }),
  pending: z.record(pending.unwrap(), sentence),
  /**
   * An order signed for the month about to be played: what it says, by its key and what it does; for a line's own order, each
   * thing it may ask; and what goes with it where it is withdrawn. `{amount}`, `{share}` and `{counterparty}` are the order's.
   */
  orders: z.strictObject({
    says: z.record(z.string().regex(/^[A-Za-z]+(\.[a-z]+)?$/), sentence),
    parts: z.record(line, sentence),
    /** Who decides on it from then on, where the order changes that. */
    decides: z.strictObject({ manual: sentence, policy: sentence, delegated: sentence }),
    goes: z.record(z.string().regex(/^[A-Za-z]+(\.[a-z]+)?$/), sentence),
    rest: sentence,
  }),
  /** `ends`: a bar of an agreement or a license that has run out; an open business meets it in the very month that one ends. */
  bars: z.array(mendable.extend({ ends: z.enum(['license', 'agreement']).optional() })).min(1).refine(once, TWICE),
  /** For a line that waits for another, whose name takes the place of `{line}`. */
  needsLine: sentence.includes('{line}'),
  /** A line's name in the middle of that sentence, where the name alone does not read. */
  inSentence: z.record(line, sentence),
  /** The way to mend that. */
  mendsLine: sentence,
  /** Of a service whose line was closed or handed over: that it never starts again, or never opens, and what to do. */
  closedLine: sentence.includes('{line}'),
  neverLine: sentence.includes('{line}'),
  mendsClosed: sentence,
  mendsNever: sentence,
  unknownBar: sentence,
  /**
   * Why a business took nothing new in the month last closed, and which of its answers that is about: the people it lacks,
   * its work itself, or the room it has for more while it serves the customers it has.
   */
  reasons: z.array(translation.extend({ about: z.enum(['people', 'work', 'room']) })).min(1).refine(once, TWICE),
  unknownReason: sentence,
  /** What had stopped its work in the month last closed, where that is over: a storm that shut the head office, a company it relies on, or an incident of the bank's own. */
  halted: z.strictObject({ headOffice: sentence, company: sentence, incident: sentence }),
  /** The storm that shut the head office: of a business that stands still for it, of one it will stop as the month is played, and of those that start again by themselves where none asks for a restart. */
  headOffice: z.strictObject({ still: sentence, stops: sentence, alone: sentence }),
  /** What keeps an open business from taking on anything new, though nothing is wrong with it, and how it is mended. */
  holds: z.record(
    z.enum(['dealer', 'ownCards', 'limit', 'behind', 'draw', 'issue', 'run', 'capital', 'newBank', 'regulator', 'ownerBills', 'ownerRestricted', 'ownerCapital', 'head', 'closed', 'program', 'full']),
    z.strictObject({ says: sentence, mend: sentence, to: z.string().regex(/^\/play\/[a-z-]+\/[a-z-]+$/).optional() }),
  ),
  /**
   * What stands against starting a stopped business again, by what it is, and how it is mended: `agreement` is the row of
   * Partnerships where it is renewed. `{month}`, `{companies}` and `{amount}` are the business's own.
   */
  stands: z.record(
    z.enum(['renewable', 'renewed', 'endedAgain', 'license', 'licenseFiled', 'supplier', 'office', 'incident', 'gone', 'statement', 'unpaidCompany', 'unpaidDesk', 'review', 'compliance', 'failed', 'missed', 'gap', 'arrears']),
    z.strictObject({ says: sentence, mend: sentence, to: z.string().regex(/^(agreement|\/play\/[a-z-]+\/[a-z-]+)$/).optional() }),
  ),
  /** What became of a business that is over, and whether its line may be proposed again. */
  outcomes: z.strictObject({ reviewed: sentence, declined: sentence, cost: sentence, later: sentence, now: sentence, since: sentence, withdrawn: sentence, over: sentence, left: sentence.includes('{cash}'), kept: sentence.includes('{why}'), seized: sentence, again: sentence, not: sentence.includes('{why}') }),
  /** The lines of business a projection names one by one, and the least change in a line's result it names, in dollars: a small one is the bank's common costs shared a little otherwise. */
  effect: z.strictObject({ shown: z.number().int().positive(), least: z.number().positive() }),
  /** What a projection of a business leaves out. */
  projection: sentence,
  /** The same of a launch, which is projected with the orders that would open it. */
  launched: sentence,
  /** Why the engine refuses an order of a business, where it says so in a word of its own (beside `bars`). */
  refusals: z.array(mendable).min(1).refine(once, TWICE),
  /** What the engine writes of a business as it happens, where the sentence is always the same: a saved sentence is never reworded, and is put in these words on the screen. */
  events: z.array(translation.extend({ /** The line, or the subject, a sentence is about that does not say so itself. */ about: line.optional() })).min(1).refine(once, TWICE),
  /** What a line of the month's change list is about, by the part of its control after "business.", where that is no line of the catalog. */
  subjects: z.record(line, sentence),
  /** What about it changed, by the last part of the control. */
  aspects: z.record(line, sentence),
  /** The line of the catalog that opens each product no other way opens. */
  products: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), line),
}).superRefine((words, ctx) => {
  const known = authority.profiles.map((profile) => profile.id);
  const placed = words.families.flatMap((family) => family.lines);
  const names = known.map((id) => words.lines[id]?.name);
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message });
  for (const id of known) if (!words.lines[id] || placed.filter((other) => other === id).length !== 1) fail(`${id} needs a name and one family`);
  for (const id of [...placed, ...Object.keys(words.lines), ...Object.values(words.products), ...Object.keys(words.inSentence)]) if (!known.includes(id)) fail(`${id} is no line of business`);
  for (const { code, about } of words.events) if (about !== undefined && !known.includes(about) && !(about in words.subjects)) fail(`${code} is about nothing known`);
  if (new Set(names).size !== names.length) fail('Two lines share a name');
});
export type BusinessesUiConfig = z.infer<typeof businessesUiSchema>;
export const businessesUi: BusinessesUiConfig = parseConfig('ui/businesses.json', businessesUiSchema, raw);
