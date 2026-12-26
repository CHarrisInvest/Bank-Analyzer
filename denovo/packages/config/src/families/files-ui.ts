import { z } from 'zod';
import raw from '../../data/ui/families/files.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { familyTopicSchema, fillWords } from '../guidance';
import { parseConfig, versioned } from '../parse';

const sentence = z.string().min(1);
const keyed = <K extends string, T extends z.ZodType>(one: T, ...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, one])) as Record<K, T>);
export const FILE_ACTS = ['renew', 'repay', 'audit', 'call', 'sell', 'release'] as const;
export const FILES_FIGURES = ['customers', 'drawn', 'unused', 'headroom', 'short', 'late', 'draws', 'repaid', 'calls', 'interest', 'fees', 'people', 'audits', 'running', 'losses', 'result'] as const;

/** What the screens say of the three desks that lend against collateral (12 §4.3; Stage 35, E5). `{sum}`, `{count}` and `{month}` are the borrower's own. No save digests this file. */
export const filesUiSchema = versioned(1, {
  source: sentence,
  how: keyed(z.array(z.strictObject({ title: sentence, says: sentence })).min(1), 'ndfi', 'abl', 'warehouse'),
  kinds: keyed(sentence, 'fund', 'finance', 'borrower', 'mortgage'),
  stands: keyed(sentence, 'running', 'ends', 'past', 'short', 'late', 'failed'),
  /** An order for one borrower, the button that gives it to all, and what is said of those drafted. */
  acts: keyed(z.strictObject({ name: sentence, all: sentence, plan: sentence }), ...FILE_ACTS),
  orders: keyed(z.strictObject({ name: sentence, sign: sentence, says: sentence }), 'files', 'handover'),
  none: keyed(sentence, 'acts', 'files', 'ahead'),
  /** The kind of company that takes the service over. */
  company: sentence,
  topics: keyed(familyTopicSchema, 'files', ...FILE_ACTS, 'handover'),
  figures: keyed(z.strictObject({ name: sentence, how: sentence }), ...FILES_FIGURES),
});
export type FilesUi = z.infer<typeof filesUiSchema>;
export const filesUiFrom = (config: BankConfig, source: unknown = raw): FilesUi => fillWords('ui/families/files.json', parseConfig('ui/families/files.json', filesUiSchema, source), config);
export const filesUi = filesUiFrom(bankConfig);
