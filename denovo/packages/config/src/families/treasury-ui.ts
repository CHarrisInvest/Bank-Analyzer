import { z } from 'zod';
import raw from '../../data/ui/families/treasury.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { familyTopicSchema, fillWords } from '../guidance';
import { CONTROL_MODES } from '../player';
import { parseConfig, versioned } from '../parse';
import { treasuryModules } from '../treasury';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);
const topics = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, familyTopicSchema])) as Record<K, typeof familyTopicSchema>);
const order = z.strictObject({ name: sentence, sign: sentence, says: sentence });
const figure = z.strictObject({ name: sentence, how: sentence });
export const TREASURY_FIGURES = ['customers', 'paying', 'fees', 'offset', 'concession', 'partner', 'people', 'running', 'interest', 'result', 'balances', 'swept'] as const;

/** What the screens say of treasury management, its services and the safe boxes (12 §4.1; Stage 35, E1). No save digests this file. */
export const treasuryUiSchema = versioned(1, {
  source: sentence,
  how: z.array(z.strictObject({ title: sentence, says: sentence })).min(1),
  /** What each service is counted in, one and many. */
  services: z.record(z.enum([...treasuryModules, 'integratedPayables']), z.strictObject({ item: sentence, items: sentence })),
  stands: words('none', 'coming', 'working', 'stopped', 'closing'),
  /** What a service lacks to do anything, and the page where that is mended where it is no service of the desk. */
  waits: z.record(z.enum(['remoteDeposit', 'domesticWire', 'businessCards']), z.strictObject({ says: sentence, to: z.string().startsWith('/play/').optional() })),
  orders: z.strictObject({ terms: order, handover: order }),
  sweeps: words('none', 'repo', 'mmf'),
  /** Of terms a rule keeps closer than they are set. */
  held: sentence,
  /** The kind of company customers are handed to, and what moving one of them usually costs, cents. */
  handover: z.strictObject({ company: sentence, each: z.int().positive() }),
  topics: topics('middle', 'adoption', 'concession', 'sweep', 'fraction', 'spread', 'handover'),
  boxes: z.strictObject({ what: sentence, says: sentence, sign: sentence, modes: z.record(z.enum(CONTROL_MODES), sentence), topics: topics('capacity', 'rent', 'mode') }),
  figures: z.strictObject(Object.fromEntries(TREASURY_FIGURES.map((key) => [key, figure])) as Record<(typeof TREASURY_FIGURES)[number], typeof figure>),
});
export type TreasuryUi = z.infer<typeof treasuryUiSchema>;
export const treasuryUiFrom = (config: BankConfig, source: unknown = raw): TreasuryUi => fillWords('ui/families/treasury.json', parseConfig('ui/families/treasury.json', treasuryUiSchema, source), config);
export const treasuryUi = treasuryUiFrom(bankConfig);
