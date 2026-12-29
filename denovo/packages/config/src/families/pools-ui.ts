import { z } from 'zod';
import raw from '../../data/ui/families/pools.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { familyTopicSchema, fillWords } from '../guidance';
import { parseConfig, versioned } from '../parse';

const sentence = z.string().min(1), part = z.number().positive().lt(1);
const keyed = <K extends string, T extends z.ZodType>(one: T, ...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, one])) as Record<K, T>);
export const POOL_TOPICS = ['loans', 'senior', 'mezzanine', 'retain', 'limit', 'rating', 'way', 'servicing', 'mode', 'utilization', 'review', 'handPool', 'leasePace', 'leaseReview', 'leaseModify', 'handLeases'] as const;
export const POOL_FIGURES = [
  'invested', 'leases', 'yield', 'residual', 'used', 'signed', 'left', 'interest', 'resale', 'ended', 'behind', 'losses', 'commission', 'people', 'running', 'leaseResult',
  'sold', 'raised', 'outstanding', 'gain', 'kept', 'marks', 'fees', 'borrowed', 'issue', 'desk', 'poolResult',
] as const;

/** What the screens say of equipment leasing and of securitization (12 §4.3; Stage 35, E6). No save digests this file. */
export const poolsUiSchema = versioned(1, {
  source: sentence,
  how: keyed(z.array(z.strictObject({ title: sentence, says: sentence })).min(1), 'leases', 'pools'),
  /** What becomes of the equipment as a lease ends. */
  options: keyed(sentence, 'purchase', 'return', 'renew'),
  ranks: keyed(sentence, 'senior', 'mezzanine', 'residual'),
  /** Why a lot of loans cannot go into an issue, and why an issue would fail: by the engine's words. */
  excluded: keyed(sentence, 'Seasoning', 'Tier', 'Arrears', 'No current unencumbered receivables', 'Matured'),
  refused: keyed(sentence, 'Structure', 'Rating', 'Transfer failed', 'Rated cash shortfall', 'Investor declined'),
  /** The shape an issue is proposed in, and the part of each lot chosen that goes in. */
  proposed: z.strictObject({ senior: part, mezzanine: part, part }).refine((x) => x.senior + x.mezzanine < 1),
  margin: part,
  orders: keyed(z.strictObject({ name: sentence, apply: sentence, says: sentence }), 'issue', 'poolTerms', 'poolHandover', 'leaseTerms', 'leaseHandover'),
  ways: keyed(z.strictObject({ name: sentence, says: sentence }), 'sale', 'funding'),
  companies: keyed(sentence, 'lease', 'pool'),
  topics: keyed(familyTopicSchema, ...POOL_TOPICS),
  figures: keyed(z.strictObject({ name: sentence, how: sentence }), ...POOL_FIGURES),
});
export type PoolsUi = z.infer<typeof poolsUiSchema>;
export const poolsUiFrom = (config: BankConfig, source: unknown = raw): PoolsUi => fillWords('ui/families/pools.json', parseConfig('ui/families/pools.json', poolsUiSchema, source), config);
export const poolsUi = poolsUiFrom(bankConfig);
