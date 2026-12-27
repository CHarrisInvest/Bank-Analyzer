import { z } from 'zod';
import raw from '../../data/ui/families/cards.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { familyTopicSchema, fillWords } from '../guidance';
import { parseConfig, versioned } from '../parse';

const sentence = z.string().min(1);
const keyed = <K extends string, T extends z.ZodType>(one: T, ...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, one])) as Record<K, T>);
const points = z.array(z.strictObject({ title: sentence, says: sentence })).min(1);
const cost = z.int().positive();
export const CARD_FIGURES = [
  'customers', 'active', 'applications', 'cost', 'spend', 'share', 'bounty', 'interchange', 'yearly', 'interest', 'rewards', 'partner', 'winning', 'people', 'running', 'provision', 'result', 'balances', 'late',
  'merchants', 'sales', 'passed', 'kept', 'residual', 'bounties', 'losses', 'checks', 'held',
] as const;

/** What the screens say of the card programs and of merchant services (12 §4.2; Stage 35, E2). `{company}` and `{amount}` are the business's own. No save digests this file. */
export const cardsUiSchema = versioned(1, {
  source: sentence,
  how: keyed(points, 'agent', 'own', 'merchant'),
  models: keyed(z.strictObject({ name: sentence, says: sentence }), 'referral', 'iso', 'own'),
  /** What a launch of the bank's own cards may have beside the plain terms. */
  launch: keyed(sentence, 'brand', 'brandReward', 'takeover', 'replaces', 'noTakeover'),
  /** Said of the agent program once the bank has cards of its own. */
  replaced: sentence,
  orders: keyed(z.strictObject({ name: sentence, sign: sentence, says: sentence }), 'handoverCards', 'policy', 'settle', 'raise', 'handoverMerchants'),
  /** What moving one customer usually costs, cents, and the kind of company merchants go to. */
  handover: z.strictObject({ card: cost, merchant: cost, processor: sentence }),
  topics: keyed(familyTopicSchema, 'cardHandover', 'settle', 'raise', 'merchantHandover'),
  figures: keyed(z.strictObject({ name: sentence, how: sentence }), ...CARD_FIGURES),
});
export type CardsUi = z.infer<typeof cardsUiSchema>;
export const cardsUiFrom = (config: BankConfig, source: unknown = raw): CardsUi => fillWords('ui/families/cards.json', parseConfig('ui/families/cards.json', cardsUiSchema, source), config);
export const cardsUi = cardsUiFrom(bankConfig);
