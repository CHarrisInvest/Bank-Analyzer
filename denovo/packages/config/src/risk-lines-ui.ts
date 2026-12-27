import { z } from 'zod';
import raw from '../data/ui/risk-lines.json' with { type: 'json' };
import { bankConfig, type BankConfig } from './bank';
import { fillWords } from './guidance';
import { parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);
const LIMITS = ['promisedOne', 'promisedAll', 'clientOne', 'clientAll', 'issues', 'welfare', 'swapsYear', 'ledOne', 'boughtParts'] as const;
const limit = words('name', 'basis');

/**
 * What the Risk screens, Bank > Capital and Economy > Disasters say of the lines of business, of storms and of outside companies that
 * fail. `{month}`, `{amount}` and the like are the game's own; a figure a config file holds is named by its place (`fillText`). No
 * save digests this file.
 */
export const riskLinesUiSchema = versioned(1, {
  source: sentence,
  /** The risk-weighted items that stand alone, by the engine's id, and those of which there is one a product, a pool, a client or a swap. */
  items: z.record(z.string().regex(/^[a-zA-Z]+$/), sentence),
  kinds: words('loan', 'pastDue', 'sale', 'security', 'commitment', 'deferredFees', 'deferredCommitmentFee', 'trust', 'trustOff', 'underwriting', 'swapCustomer', 'swapDealer', 'swapCustomerAddOn', 'swapDealerAddOn', 'swapSecured',
    'communityLoans', 'communityLate', 'communityDeposits', 'communityClaims', 'communityFunds', 'communityUndrawn', 'otherBanksDebt', 'unknown'),
  limits: z.strictObject(Object.fromEntries(LIMITS.map((key) => [key, limit])) as Record<(typeof LIMITS)[number], typeof limit>),
  /** `promisedOne` where a line lends to funds and finance companies: what counts together is all of one house. */
  house: limit,
  signers: words('bank', 'company'),
  standing: words('inside', 'closing', 'unmeasured'),
  /** What each limit bars once it is reached or has no room left, and once it is passed. */
  bars: z.strictObject(Object.fromEntries(LIMITS.map((key) => [key, words('full', 'outside')])) as Record<(typeof LIMITS)[number], ReturnType<typeof words<'full' | 'outside'>>>),
  /** Where one line by the terms is over the limit on one borrower by itself, so that it bars all; and the desk whose renewals the limit on all does not hold. */
  terms: words('promisedOne', 'clientOne', 'outside', 'renews'),
  limitsNote: sentence,
  noLimits: sentence,
  concentrationsNote: sentence,
  reviews: words('none', 'note', 'pending', 'granted', 'refused', 'ended', 'purchase', 'unfiled', 'renewal'),
  /** `soonMonths`: how long before its end a license is told as due, a first judgment for the words alone. */
  licenses: words('title', 'none', 'runs', 'soon', 'over', 'closing', 'note').extend({ soonMonths: z.int().positive() }),
  storms: words('title', 'none', 'undrawn', 'nation', 'nationNone', 'unknownValue', 'aidToCome', 'aidLeaving', 'aidGone', 'loansToCome', 'loansDone', 'note'),
  shut: words('title', 'none', 'opens', 'main', 'note', 'cost'),
  asks: words('title', 'none', 'now', 'later', 'office', 'will', 'noteDown'),
});
export type RiskLinesUi = z.infer<typeof riskLinesUiSchema>;
/** The words with the figures of a config written in; what a game itself fills is left as it stands. */
export const riskLinesUiFrom = (config: BankConfig, source: unknown = raw): RiskLinesUi => fillWords('ui/risk-lines.json', parseConfig('ui/risk-lines.json', riskLinesUiSchema, source), config);
export const riskLinesUi = riskLinesUiFrom(bankConfig);
