import { z } from 'zod';
import raw from '../data/ui/group-money.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);
const ACTS = ['capitalize', 'form', 'commit', 'advance', 'distribute'] as const;

/** The words of Corporate > Structure for the group's companies and its money. `{amount}`, `{month}` and the like are the game's own. No save digests this file. */
export const groupMoneyUiSchema = versioned(1, {
  source: sentence,
  group: words('title', 'says', 'bank', 'parent', 'holders', 'none', 'bankOwes', 'unformed', 'early').extend({ owes: words('bills', 'tax', 'lent', 'nothing') }),
  /** What holds the group's money back, and a lost standing as a financial holding company with each reason for it. */
  standing: words('title', 'says', 'waits', 'lost', 'due', 'noLines').extend({ reasons: words('capital', 'management', 'cra', 'restricted', 'parentCapital', 'parentRestricted') }),
  owed: words('title', 'clear', 'bills', 'missed', 'over', 'bars', 'soon', 'how', 'clears', 'unclear', 'choose', 'none').extend({
    kinds: words('term', 'line', 'senior', 'sub', 'perpetual', 'preferred'),
    ways: z.strictObject({ company: words('name', 'sign'), dividend: words('name', 'shut'), stock: words('name', 'shut', 'says') }),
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
