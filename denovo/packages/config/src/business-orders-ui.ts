import { z } from 'zod';
import raw from '../data/ui/business-orders.json' with { type: 'json' };
import { bankConfig, type BankConfig } from './bank';
import { businessesUi } from './businesses-ui';
import { fillText, guidanceConfig } from './guidance';
import { ConfigError, parseConfig, versioned } from './parse';
import { CONTROL_MODES } from './player';
import { deskPools } from './service';
import { STAFF_POSTURES } from './staffing';

const sentence = z.string().min(1);

/**
 * The words of what the player may do with a business the bank has (Businesses > Active businesses and a business's page):
 * its orders, what follows a closing for each family of lines, a sale, and the terms its desk works on.
 * A figure a config file holds is not typed: `{months:staffing.hiring.severanceMonths}` stands for it (`fillText`).
 * No save digests this file.
 */
export const businessOrdersUiSchema = versioned(1, {
  /** By order: what it is called, what its button says, and the topic of `ui/guidance.json` that explains it. */
  acts: z.record(z.enum(['renew', 'restart', 'cancel', 'convert', 'offer', 'runoff']), z.strictObject({ name: sentence, sign: sentence, topic: z.string() })),
  closing: z.strictObject({
    starts: sentence,
    /** Whether the line may be started again after it; the second where other lines are part of it. */
    again: sentence,
    againWith: sentence,
    /** What becomes of the services of a desk that is handed over. */
    handsOver: sentence,
    /** `{after}` is how many months its people are paid for once their work is over, which each line's own closing decides. */
    people: z.strictObject({ stay: sentence.includes('{after}'), leave: sentence.includes('{after}'), outside: sentence }),
    /** `{owner}` is who owns the company. */
    money: z.strictObject({ bank: sentence, company: sentence.includes('{owner}') }),
    /** Of a service that is part of another line's desk, by the family of that line. */
    part: z.strictObject({ treasury: sentence, trust: sentence }),
    /** By family of `ui/businesses.json`: whether its people stay to the end, and what must be served until then. */
    families: z.record(z.string(), z.strictObject({ people: z.enum(['stay', 'leave']), serves: sentence })),
  }),
  /** Of a company short of money: what it lacks, when money works, and what follows. `cushion`: what is proposed over the least that does it, as a share of a month's cost, and the step it is rounded up to, cents. */
  payIn: z.strictObject({
    source: sentence, cushion: z.strictObject({ over: z.number().min(0).max(1), unit: z.int().positive() }), closing: z.strictObject({ followed: z.int().positive(), ahead: z.int().positive() }), name: sentence, sign: sentence,
    owes: sentence.includes('{owes}').includes('{holds}'), under: sentence.includes('{holds}'), burns: sentence.includes('{burns}'), works: sentence.includes('{works}'), enough: sentence,
    one: sentence.includes('{amount}'), over: sentence, after: sentence.includes('{burns}'), board: sentence.includes('{amount}').includes('{payments}'), cash: sentence.includes('{amount}').includes('{payments}'),
    never: sentence.includes('{amount}'), none: sentence, /** Bills its own income pays, or a payment that is not taken now, after which stands why. */ earns: sentence, shut: sentence, signedNever: sentence.includes('{signed}'), busyNever: sentence,
    /** Where no payment does it: what does. By what keeps its owner from paying enough, and by whose money it is. */
    ways: z.strictObject({ soon: sentence, close: sentence, parent: sentence, bank: sentence, board: sentence, closing: sentence, shut: sentence }), signed: sentence.includes('{signed}'), /** The month's orders are signed: what of it is for this company, and what for others. `signedShort` and `busyNext` name the next month, and stand only where a payment then is found to do it. */ signedPart: sentence.includes('{signed}'), signedShort: sentence.includes('{signed}'), busy: sentence, busyNext: sentence,
    again: sentence.includes('{clears}'), stopsFirst: sentence.includes('{clears}'), clear: sentence.includes('{clears}'), others: sentence.includes('{clears}'),
    /** Of one that winds down: what to do this month (settle, hand on, pay), what comes after, and when nothing is left of it, or why that cannot be told. */
    /** The same where nobody can take over those it serves: `waitTied`, `waitDownTied` and `runTied`. */
    waitTied: sentence, waitDownTied: sentence, runTied: sentence,
    way: sentence, winding: sentence, settle: sentence, settleSigned: sentence, settleLater: sentence, closes: sentence.includes('{amount}'), goesOn: sentence.includes('{amount}'), ahead: sentence.includes('{short}'), aheadAll: sentence, mostBoard: sentence.includes('{amount}'), mostCash: sentence.includes('{amount}'), covered: sentence, coversNow: sentence, wait: sentence, waitDown: sentence, nothing: sentence, tied: sentence, incident: sentence, run: sentence, owner: sentence, far: sentence, more: sentence.includes('{later}'), handsNow: sentence, handsSigned: sentence, queued: sentence, tooFew: sentence, tooDear: sentence, hands: sentence.includes('{hands}'), leave: sentence,
    ends: sentence.includes('{ends}'), tooMuch: sentence.includes('{owes}'),
  }),
  /** `{likely}` and `{weak}` are what it is indicated to be worth. */
  sale: z.strictObject({ buyer: sentence, worth: sentence.includes('{likely}').includes('{weak}'), unknown: sentence }),
  terms: z.strictObject({ mode: sentence, pricing: sentence, growth: sentence, posture: sentence }),
  /** What each mode does with a service desk, and with a business whose terms are of its own kind. */
  modes: z.record(z.enum(CONTROL_MODES), sentence),
  decided: z.record(z.enum(CONTROL_MODES), sentence),
  pricing: z.record(z.enum(['discount', 'standard', 'premium']), sentence),
  posture: z.record(z.enum(STAFF_POSTURES), sentence),
  /** Who has it take nobody new though its pace allows some. */
  nobody: z.strictObject({ delegated: sentence, policy: sentence }),
  /** What the customers of each kind of desk are counted in. */
  counted: z.record(z.enum(deskPools), sentence),
}).superRefine((words, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message });
  const families = businessesUi.families.map((family) => family.id);
  for (const id of families) if (!words.closing.families[id]) fail(`${id} does not say what a closing leaves to serve`);
  for (const id of Object.keys(words.closing.families)) if (!families.includes(id)) fail(`${id} is no family of lines`);
  for (const { topic } of Object.values(words.acts)) if (!guidanceConfig.controls[topic]) fail(`${topic} is no guidance topic`);
});
export type BusinessOrdersUi = z.infer<typeof businessOrdersUiSchema>;

/** The words with the figures of a config written in; what a business fills in itself (`{owner}`, `{likely}`) is left to the screen. */
export function businessOrdersUiFrom(config: BankConfig, source: unknown = raw): BusinessOrdersUi {
  const parsed = parseConfig('ui/business-orders.json', businessOrdersUiSchema, source);
  const filled = (text: string): string => text.replace(/\{[a-z]+:[^{}]*\}/g, (figure) => fillText(figure, config));
  const walk = (value: unknown, at: string): unknown => {
    if (typeof value === 'string') {
      try {
        return filled(value);
      } catch (error) {
        throw new ConfigError('ui/business-orders.json', [`${at}: ${(error as Error).message}`]);
      }
    }
    return value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, part]) => [key, walk(part, `${at}.${key}`)])) : value;
  };
  return walk(parsed, 'words') as BusinessOrdersUi;
}
export const businessOrdersUi = businessOrdersUiFrom(bankConfig);
