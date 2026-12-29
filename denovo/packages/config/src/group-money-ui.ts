import { z } from 'zod';
import raw from '../data/ui/group-money.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);
const ACTS = ['capitalize', 'form', 'commit', 'advance', 'distribute'] as const;

/** The words of Corporate > Structure for the group's companies and its money. `{amount}`, `{month}` and the like are the game's own. No save digests this file. */
export const groupMoneyUiSchema = versioned(1, {
  source: sentence,
  group: words('title', 'says', 'bank', 'parent', 'holders', 'none', 'bankOwes', 'unformed', 'early').extend({ owes: words('bills', 'tax', 'lent', 'missed', 'nothing') }),
  /** What holds the group's money back, and a lost standing as a financial holding company with each reason for it. */
  standing: words('title', 'says', 'waits', 'lost', 'due', 'noLines').extend({ reasons: words('capital', 'management', 'cra', 'restricted', 'parentCapital', 'parentRestricted') }),
  owed: words('title', 'clear', 'reaches', 'bills', 'missed', 'over', 'bars', 'soon', 'how', 'holds', 'clears', 'lapses', 'unclear', 'besides', 'besideLapses', 'besideUnclear', 'dry', 'choose', 'none').extend({
    kinds: words('term', 'line', 'senior', 'sub', 'perpetual', 'preferred'),
    /** What falls due in the year ahead, a part at a time. */
    year: words('bills', 'interest', 'principal', 'dividends'),
    /** An order for its cash that is signed and has not come: what it is, when it comes, and what all of them come to. */
    signed: words('company', 'dividend', 'stock', 'debt', 'comes', 'never', 'settles', 'covers', 'held', 'lapses', 'lasts', 'stays', 'short'),
    ways: z.strictObject({ company: words('name', 'sign'), dividend: words('name', 'shut'), stock: words('name', 'shut', 'says') }),
  }),
  /** How far the page looks: sums in cents and factors for the most of an order; months, tries and shares for a way out of the holding company's debts. No result of a game rests on them. */
  reckoned: z.strictObject({
    room: z.strictObject({ least: z.int().positive(), climb: z.int().min(2), steps: z.int().positive() }),
    ways: z.strictObject({ followed: z.int().min(12), tries: z.int().positive(), larger: z.number().gt(1), lasting: z.int().positive(), lot: z.int().positive(), cushion: z.number().min(0).lt(1) }),
  }),
  /** The bank's place in its group, and what it has asked the Federal Reserve for. */
  filings: words('form', 'elect', 'open', 'shut', 'since', 'barred').extend({
    structures: words('standalone', 'bhc', 'fhc', 'restrictedFhc'), kinds: words('bhc', 'fhc'), queued: words('bhc', 'fhc', 'none'), cases: words('pending', 'approved', 'denied', 'effective', 'lapsed'),
  }),
  money: words('title', 'says', 'aside', 'spare', 'parentSpare', 'signed', 'none', 'more', 'wrong', 'least', 'short', 'over', 'sign', 'label', 'sum').extend({
    acts: words('none', ...ACTS), column: words('business', 'now', 'order', 'amount'), room: words(...ACTS), shut: words(...ACTS),
  }),
});
export type GroupMoneyUi = z.infer<typeof groupMoneyUiSchema>;
export const groupMoneyUi: GroupMoneyUi = parseConfig('ui/group-money.json', groupMoneyUiSchema, raw);
