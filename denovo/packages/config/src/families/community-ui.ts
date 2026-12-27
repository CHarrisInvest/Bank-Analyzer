import { z } from 'zod';
import raw from '../../data/ui/families/community.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { COMMUNITY_KINDS } from '../community';
import { versioned } from '../parse';
import { CONTROL_MODES } from '../player';
import { act, each, figure, keyed, points, readWords, sentence, topics } from './family-words';

export const COMMUNITY_TOPICS = ['take', 'mode', 'total', 'each', 'spread', 'bounds', 'review'] as const;
export const COMMUNITY_FIGURES = ['interest', 'losses', 'costs', 'result', 'saved', 'shares'] as const;
export const COMMUNITY_MOVES = ['opening', 'lent', 'repaid', 'lost', 'run', 'ending'] as const;
/** What the screens say of community development (12 §4.7, ID 37; Stage 35, E12). A figure a config file holds is named by its place; what has no colon the screen fills. No save digests this file. */
export const communityUiSchema = versioned(1, {
  source: sentence,
  /** By whose the desk is: the bank's own, a corporation of the bank, or one of the holding company. */
  how: each(points, 'bank', 'bankSub', 'parentSub'),
  kinds: keyed(...COMMUNITY_KINDS),
  short: keyed(...COMMUNITY_KINDS),
  offer: keyed('loan', 'deposit', 'fund', 'once', 'parts'),
  /** `faults` by the engine's word for what is wrong with a paper. */
  paper: z.strictObject({ title: sentence, none: sentence, says: sentence, good: sentence, faults: keyed('No evidence of an allocation', 'Evidence out of date', 'Allocation lapsed', 'Not in a low-income community') }),
  verdicts: keyed('signed', 'policy', 'delegated', 'left', 'nobody', 'none', 'yours', 'unsetRule', 'unsetHead', 'failed'),
  /** Of an offer in an order that would not be taken. */
  refused: sentence,
  /** Why an offer was left, by the engine's word, where the screens have no word of their own for it. */
  reasons: z.record(z.string(), sentence),
  holding: keyed('paying', 'deposit', 'late', 'failed', 'waiting', 'bringing', 'next', 'none'),
  limit: z.strictObject({ title: sentence, cap: figure, direct: figure, within: figure, chosen: figure, room: figure, over: sentence, free: sentence }),
  notes: keyed('missed', 'failed', 'lacks', 'dropped', 'none', 'shut', 'stopped', 'idle', 'unreviewed', 'smaller'),
  modes: keyed(...CONTROL_MODES),
  orders: each(act, 'take', 'terms'),
  terms: keyed('total', 'each', 'spread', 'loans', 'deposits', 'review'),
  months: each(figure, ...COMMUNITY_FIGURES),
  moves: each(figure, ...COMMUNITY_MOVES),
  ahead: keyed('title', 'says', 'year', 'credits', 'losses'),
  /** Credits earned that have paid no tax yet: `{carried}`, and what of it the books count on already, `{counted}`. */
  carried: keyed('waits', 'none', 'counted'),
  people: keyed('team', 'early', 'hiring', 'leaving', 'gone'),
  development: sentence,
  even: keyed('never', 'at'),
  topics: topics(...COMMUNITY_TOPICS),
  launch: keyed('people', 'partner', 'running', 'capacity', 'bank', 'bankSub', 'parentSub', 'never'),
});
export type CommunityUi = z.infer<typeof communityUiSchema>;
export const communityUiFrom = (config: BankConfig, source: unknown = raw): CommunityUi => readWords('community', communityUiSchema, source, config);
export const communityUi = communityUiFrom(bankConfig);
