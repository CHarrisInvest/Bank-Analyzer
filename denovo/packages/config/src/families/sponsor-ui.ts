import { z } from 'zod';
import raw from '../../data/ui/families/sponsor.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { familyTopicSchema, fillWords, guidanceFrom, type FamilyTopic } from '../guidance';
import { parseConfig, versioned } from '../parse';

const sentence = z.string().min(1);
const keyed = <K extends string, T extends z.ZodType>(one: T, ...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, one])) as Record<K, T>);
export const SPONSOR_FIGURES = [
  'accounts', 'active', 'balances', 'concentration', 'leaning', 'uninsured', 'brokered', 'monthly', 'interchange', 'distribution', 'processor', 'people', 'oversight', 'search', 'running', 'interest', 'result',
  'banks', 'theirs', 'ours', 'lent', 'service', 'lending', 'placing', 'paid', 'clearing', 'losses',
] as const;

/** What the screens say of the sponsor lines and of correspondent banking (12 §4.3, §4.4; Stage 35, E3). `{month}` and `{amount}` are the business's own. No save digests this file. */
export const sponsorUiSchema = versioned(1, {
  source: sentence,
  how: keyed(z.array(z.strictObject({ title: sentence, says: sentence })).min(1), 'programs', 'health', 'correspondent'),
  /** Where a client bank stands, and where a program does. */
  stages: keyed(sentence, 'served', 'recalled', 'left', 'late', 'watch', 'held', 'failed'),
  programStages: keyed(sentence, 'coming', 'running', 'held', 'failed', 'leaving'),
  orders: keyed(z.strictObject({ name: sentence, sign: sentence, says: sentence }), 'bid', 'decline', 'renew', 'check', 'search', 'end', 'handover', 'recall', 'discharge', 'handoverBanks'),
  /** Why an order has nothing to be given for. */
  none: keyed(sentence, 'offer', 'ends', 'endsNever', 'programs'),
  /** The kinds of company that customers are handed to. */
  companies: keyed(sentence, 'program', 'correspondent'),
  searchHint: sentence,
  /** The most the form takes for it, cents: the most the game does. */
  searchMost: z.int().positive(),
  linked: sentence,
  topics: keyed(familyTopicSchema, 'check', 'search', 'end', 'handover', 'recall', 'discharge', 'handoverBanks'),
  figures: keyed(z.strictObject({ name: sentence, how: sentence }), ...SPONSOR_FIGURES),
});
export type SponsorUi = z.infer<typeof sponsorUiSchema> & { /** The answers to a program, in the words Partnerships has for them. */ readonly answers: Readonly<Record<'bid' | 'decline' | 'renew', FamilyTopic>> };
export function sponsorUiFrom(config: BankConfig, source: unknown = raw): SponsorUi {
  const words = fillWords('ui/families/sponsor.json', parseConfig('ui/families/sponsor.json', sponsorUiSchema, source), config), { controls } = guidanceFrom(config);
  const answer = (topic: string, order: 'bid' | 'decline' | 'renew') => parseConfig(`ui/guidance.json ${topic}`, familyTopicSchema, { ...controls[topic], label: words.orders[order].name });
  return { ...words, answers: { bid: answer('programBid', 'bid'), decline: answer('programDecline', 'decline'), renew: answer('programRenew', 'renew') } };
}
export const sponsorUi = sponsorUiFrom(bankConfig);
