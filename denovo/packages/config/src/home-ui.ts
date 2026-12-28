import { z } from 'zod';
import raw from '../data/ui/home.json' with { type: 'json' };
import { each, keyed, sentence } from './families/family-words';
import { parseConfig, versioned } from './parse';

const holding = (...figures: readonly string[]) => sentence.refine((text) => figures.every((figure) => text.includes(`{${figure}}`)), `It must hold ${figures.join(' and ')}`);
/** What Home and Delegation say of the businesses, of what waits for the player, and of the board and the company's stock and debt (19 §3.1, 26 §§1, 2 and 5; Stage 35, G2). What stands in braces the screen fills. No save digests this file. */
export const homeUiSchema = versioned(1, {
  waits: z.strictObject({ title: sentence, says: sentence, go: holding('name'), /** Of a company that winds down: with something past its date, and with nothing. */ owes: holding('amount'), clear: sentence, nothing: sentence, dates: sentence, none: sentence, renewal: sentence, /** The same in that month itself. */ renewalNow: sentence, /** Of a company of the group, with no sum: its page has the only one. `Later`: the month's orders for the group's money are signed without it, and a payment next month is found to do it. `Here`: said on that page itself. */ unpaid: sentence, unpaidHere: sentence, unpaidLater: sentence, /** What can be done is not known yet; it takes payments of several months; none can be made now, and later ones do it; only closing it does; its owner has too little for either; and no payment is taken now. `{by}`: `page`, or `here` on that page itself. */ bills: holding('by'), months: holding('by'), soon: holding('by'), close: holding('by'), owner: holding('by'), shut: holding('by'), by: keyed('page', 'here'), left: sentence, leftLater: sentence }),
  businesses: keyed('title', 'all'),
  /** The stop a player may choose for playing several months: its name, what it does, and the heading of what it stopped for. */
  stop: keyed('setting', 'says', 'title'),
  /** What an alert asks of the player: an answer, a look, or nothing. */
  alerts: keyed('serious', 'answer', 'notice', 'news'),
  /** The board's minutes: what was put to it, what came of it, and why, by the engine's own words. */
  board: z.strictObject({
    agreed: holding('what'), refused: holding('what'), counter: holding('what'), lost: holding('what'), withdrawn: holding('what'), /** It agreed, and nothing came of it. */ blocked: holding('what'),
    /** Beside an approval whose time is not up, while the business it is for waits for it. */
    again: sentence,
    /** The same in a few words, for the board's own record. */
    outcomes: keyed('agreed', 'refused', 'counter', 'lost', 'withdrawn', 'blocked'),
    what: keyed('bhc', 'listing', 'fhc', 'charter', 'stateEntry', 'appetite', 'budget', 'disclosure', 'engagement', 'acquisition', 'repurchase', 'raise', 'dividendPolicy', 'fhcActivity', 'business', 'support'),
    /** What was asked of it for a business, by name: for one, and for several at once. */
    orders: each(z.strictObject({ one: holding('names'), more: holding('names') }), 'launch', 'buy', 'renew', 'restart', 'convert', 'raise', 'relicense', 'capitalize', 'commit', 'advance', 'distribute'),
    reasons: z.array(z.strictObject({ code: sentence, says: z.string() })),
  }),
  company: z.strictObject({
    sentiment: holding('score'), stock: holding('issuer', 'listing'), listings: keyed('private', 'otc', 'national', 'premier', 'takenPrivate', 'unlisted'), keeps: sentence,
    dividend: holding('entity', 'mode', 'kind', 'most'), special: holding('entity'), event: holding('month', 'amount', 'entity', 'status'), order: holding('month', 'what', 'status'), net: holding('net'), pending: holding('what', 'month'), financing: holding('what', 'amount'),
    status: z.record(z.string(), sentence).refine((all) => all.other, 'It must have a word for the rest'), rating: keyed('request', 'withdraw', 'fee'), support: holding('amount', 'month'),
  }),
  /** Each business under Staffing, with a mode of its own (the owner's answer 5). */
  delegation: keyed('title', 'says', 'seized', 'following', 'none', 'area', 'all', 'kind', 'left', 'asking'),
});
export type HomeUi = z.infer<typeof homeUiSchema>;
export const homeUi: HomeUi = parseConfig('ui/home.json', homeUiSchema, raw);
