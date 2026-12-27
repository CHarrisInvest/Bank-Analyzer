import { z } from 'zod';
import raw from '../../data/ui/families/processing.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { versioned } from '../parse';
import { CONTROL_MODES } from '../player';
import { act, each, figure, keyed, points, readWords, sentence, topics } from './family-words';

export const PROCESSING_TOPICS = ['sign', 'room', 'stop', 'mode', 'people', 'most', 'steps'] as const;
export const PROCESSING_FIGURES = ['clients', 'each', 'pay', 'platform', 'service', 'convert', 'once', 'lost', 'charge', 'result'] as const;
export const PROCESSING_VOLUME = ['opening', 'arrived', 'grown', 'departed', 'ending', 'waited'] as const;
export const PROCESSING_ORDERS = ['sign', 'room', 'stop', 'terms'] as const;
/** What the screens say of processing for other banks (12 §3, ID 40; Stage 35, E12). A figure a config file holds is named by its place; what has no colon the screen fills. No save digests this file. */
export const processingUiSchema = versioned(1, {
  source: sentence,
  how: points,
  requests: keyed('title', 'client', 'size', 'follows', 'price', 'least', 'term', 'deposit', 'convert', 'fits', 'full', 'none'),
  clients: keyed('title', 'none', 'over', 'nobody', 'converting', 'slips', 'live', 'leaving', 'gone'),
  causes: keyed('outage', 'service', 'term', 'recession', 'failure', 'stopped', 'exit', 'cancelled'),
  platform: z.strictObject({ room: figure, building: sentence, step: sentence, spoken: figure, carry: figure, people: figure, joining: sentence, largest: figure, outage: figure, calm: sentence, held: figure, owes: figure }),
  /** The bank's charge, by the prices it is held to. */
  charge: z.strictObject({ title: sentence, says: sentence, market: figure, raised: figure, cost: figure, most: figure, billed: figure, platform: figure, total: figure, owed: sentence, taken: sentence, lends: sentence }),
  figures: each(figure, ...PROCESSING_FIGURES),
  volume: each(figure, ...PROCESSING_VOLUME),
  modes: keyed(...CONTROL_MODES),
  orders: each(act, ...PROCESSING_ORDERS),
  together: sentence,
  holds: keyed('signs', 'sign', 'step', 'stops', 'stop', 'terms'),
  terms: keyed('people', 'most', 'steps'),
  notes: keyed('dropped', 'stopped', 'fewer', 'signing', 'idle', 'stuck', 'waits', 'enough'),
  ahead: keyed('signs', 'step', 'terms'),
  topics: topics(...PROCESSING_TOPICS),
  launch: keyed('people', 'platform', 'capacity', 'charge', 'wait'),
});
export type ProcessingUi = z.infer<typeof processingUiSchema>;
export const processingUiFrom = (config: BankConfig, source: unknown = raw): ProcessingUi => readWords('processing', processingUiSchema, source, config);
export const processingUi = processingUiFrom(bankConfig);
