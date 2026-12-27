import { z } from 'zod';
import raw from '../../data/ui/families/insurer.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { INSURANCE_PRICES, INSURED_LINES } from '../insurer';
import { CLOSING_PRICES } from '../title-company';
import { CONTROL_MODES } from '../player';
import { versioned } from '../parse';
import { act, each, figure, keyed, points, readWords, sentence, topics } from './family-words';

export const INSURER_TOPICS = ['mode', 'price', 'premium', 'utilization', 'margin', 'review', 'share', 'own', 'other', 'months', 'cover', 'appointment'] as const;
export const TITLE_TOPICS = ['mode', 'price', 'closers', 'share', 'review', 'license'] as const;
export const COMPANY_TOPICS = ['license', 'capital', 'home'] as const;
export const POLICY_FLOWS = ['opening', 'renewed', 'won', 'placed', 'ended', 'force'] as const;
export const INSURER_FIGURES = ['earned', 'ceded', 'fresh', 'learned', 'borne', 'selling', 'interest', 'realized', 'office', 'result'] as const;
export const INSURER_RATIOS = ['claims', 'net', 'policies', 'combined'] as const;
export const CAPITAL_PARTS = ['assets', 'credit', 'reserves', 'premiums', 'catastrophe'] as const;
export const FILE_FIGURES = ['opened', 'outside', 'closed', 'homes', 'cancelled', 'open', 'room'] as const;
export const TITLE_FIGURES = ['fees', 'commission', 'people', 'office', 'files', 'partner', 'mistakes', 'result'] as const;
export const INSURER_MONEY = ['opening', 'taken', 'sent', 'ending'] as const;

/** What the screens say of the group's insurer and its title companies (12 §3, §4.5; Stage 35, E11). A figure a config file holds is named by its place; what has no colon the screen fills. No save digests this file. */
export const insurerUiSchema = versioned(1, {
  source: sentence,
  insurer: z.strictObject({
    /** How it works, and what is left of that once it is closing or its state holds it. */
    how: points, closing: points, seized: points,
    stages: keyed('forming', 'funded', 'hiring', 'unbound', 'open', 'stopped', 'closing', 'seized', 'over'),
    lines: keyed(...INSURED_LINES), prices: keyed(...INSURANCE_PRICES),
    held: keyed('bound', 'surplus', 'teams', 'capital', 'none'),
    levels: keyed('none', 'company', 'regulatory', 'authorized', 'closing', 'closingShort', 'seized'),
    capital: keyed('surplus', 'required', 'twice', 'floor', 'group', 'groupSmall', 'storm', 'covered', 'caption', 'adds'),
    parts: each(figure, ...CAPITAL_PARTS),
    first: keyed('title', 'says', 'board', 'fits', 'over', 'cash', 'doubt', 'rule'),
    months: each(figure, ...POLICY_FLOWS), figures: each(figure, ...INSURER_FIGURES), ratios: each(figure, ...INSURER_RATIOS),
    claims: keyed('title', 'none', 'says'), storms: keyed('title', 'none', 'says', 'own'), gross: keyed('title', 'gross', 'ceded', 'net'), counties: keyed('title', 'none', 'rest'),
    bonds: keyed('title', 'none', 'off', 'says', 'own', 'more', 'warned', 'warnedOther', 'warnedAll', 'government', 'other'),
    cover: keyed('title', 'none', 'nobody', 'inForce', 'owed', 'ahead', 'failed'),
    outlook: keyed('title', 'covers', 'never', 'capital', 'months', 'noMonths', 'mine', 'aside'),
    market: keyed('none', 'soon'), estate: keyed('short', 'over', 'even'), taken: sentence, taxLate: sentence,
    room: keyed('open', 'shut', 'asked', 'short', 'watched', 'over', 'under'), people: keyed('there', 'gone', 'joins', 'stopped', 'freeze', 'leaving', 'given', 'go'),
    ahead: keyed('open', 'shut', 'nothing', 'cover', 'agency', 'ends', 'average'),
    orders: each(act, 'terms', 'cover', 'appointment'), bar: keyed('noAgency'), modes: keyed(...CONTROL_MODES),
    ask: keyed('price', 'premium', 'utilization', 'margin', 'share', 'own', 'other', 'months', 'retention', 'limit', 'agency'),
    offers: keyed('title', 'who', 'premium', 'quarter', 'fails', 'none', 'cash', 'over'),
    notes: keyed('unreviewed', 'nothing', 'past', 'ends'), topics: topics(...INSURER_TOPICS),
    launch: keyed('people', 'outside', 'running', 'capacity', 'agencies', 'bound'),
  }),
  title: z.strictObject({
    how: points, closing: points,
    prices: keyed(...CLOSING_PRICES), stages: keyed('open', 'stopped', 'closing', 'over'),
    files: each(figure, ...FILE_FIGURES), figures: each(figure, ...TITLE_FIGURES),
    insurerMoney: keyed('title', 'says').extend({ rows: each(figure, ...INSURER_MONEY) }),
    claims: keyed('title', 'none', 'says', 'due', 'own', 'insurer', 'late'),
    places: keyed('title', 'home', 'works', 'ran', 'none', 'filed', 'refused', 'renewing'),
    people: keyed('there', 'partner', 'comes', 'waits', 'stopped', 'freeze', 'gone'), study: keyed('title', 'covers', 'never', 'mine', 'aside'),
    stands: keyed('says', 'capitalize', 'commit', 'advance', 'distribute'), ahead: keyed('room', 'none', 'hires', 'leave', 'files'),
    orders: each(act, 'terms', 'license'), noState: sentence, modes: keyed(...CONTROL_MODES), ask: keyed('closers', 'share', 'price'), notes: keyed('unreviewed', 'nobody', 'nothing'),
    topics: topics(...TITLE_TOPICS), launch: keyed('people', 'outside', 'running', 'capacity', 'each', 'partnerEach', 'source'),
  }),
  /** What the two have alike: the home state's license, and the money between the company and its owner. */
  company: z.strictObject({
    ordersTitle: sentence, refused: sentence,
    /** What is left in a company of any line that is over. */
    left: keyed('title', 'says', 'busy'),
    license: keyed('runs', 'ran', 'filed', 'granted', 'refused', 'asks', 'after').extend({ bars: keyed('valid', 'working', 'waiting', 'refused', 'busy', 'barred') }),
    orders: each(act, 'license', 'capital', 'home'), money: keyed('amount', 'most', 'limits', 'wrong', 'marginOf', 'ceiling', 'busy', 'short', 'early', 'lacks', 'sound', 'none'), topics: topics(...COMPANY_TOPICS),
  }),
});
export type InsurerUi = z.infer<typeof insurerUiSchema>;
export const insurerUiFrom = (config: BankConfig, source: unknown = raw): InsurerUi => readWords('insurer', insurerUiSchema, source, config);
export const insurerUi = insurerUiFrom(bankConfig);

const read = new WeakMap<BankConfig, InsurerUi>([[bankConfig, insurerUi]]);
/** How such a company works, as one text on the figures of a config: what the engine's view of one calls its guidance. */
export function companyGuidance(config: BankConfig, kind: 'insurer' | 'title'): string {
  const own = read.get(config) ?? insurerUiFrom(config);
  read.set(config, own);
  return own[kind].how.map((point) => point.says).join(' ');
}
