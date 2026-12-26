import raw from '../../data/ui/families/clients.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { versioned } from '../parse';
import { act, each, figure, keyed, readWords, sentence, topics } from './family-words';

export const FLOW_FIGURES = ['opening', 'joined', 'added', 'paid', 'withdrawn', 'left', 'spent', 'market', 'ending'] as const;
export const CLIENT_FIGURES = ['clients', 'won', 'lost', 'billed', 'kept', 'people', 'office', 'work', 'lending', 'result'] as const;
/**
 * What the screens say of a desk that serves clients for a fee, alike for a trust department, an adviser, a broker-dealer and an
 * insurance agency (12 §§4.4–4.5; Stage 35, E7 and E8): what moved its clients' assets, its months, and the handing on of its clients.
 */
export const clientsUiSchema = versioned(1, {
  source: sentence,
  flows: each(figure, ...FLOW_FIGURES),
  figures: each(figure, ...CLIENT_FIGURES),
  /** `{cost}`, `{each}` and `{clients}`; what the coming month would make of it, `{month}`; and why it would come to nothing. */
  handing: act.extend({ pays: sentence.includes('{cost}').includes('{each}').includes('{clients}'), policies: sentence.includes('{cost}').includes('{each}').includes('{clients}'), free: sentence, goes: sentence.includes('{month}'), stays: sentence.includes('{month}'), because: keyed('people', 'systems', 'agency', 'cash'), states: sentence, successor: sentence }),
  topics: topics('handing'),
});
export const clientsUiFrom = (config: BankConfig, source: unknown = raw) => readWords('clients', clientsUiSchema, source, config);
export const clientsUi = clientsUiFrom(bankConfig);
