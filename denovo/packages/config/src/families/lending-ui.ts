import { z } from 'zod';
import raw from '../../data/ui/families/lending.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { CONTROL_MODES } from '../player';
import { versioned } from '../parse';
import { act, each, figure, keyed, points, readWords, sentence, topics } from './family-words';

export const MORTGAGE_TOPICS = ['channel', 'route', 'hedge', 'limit', 'processors', 'purchase'] as const;
export const SERVICING_TOPICS = ['retain', 'limit', 'utilization', 'contract', 'transfer'] as const;
export const GUARANTEED_TOPICS = ['share', 'fee', 'utilization', 'transfer'] as const;
export const MORTGAGE_LOANS = ['applications', 'promised', 'lost', 'away', 'due', 'fell', 'made', 'kept', 'forSale', 'sold'] as const;
export const MORTGAGE_FIGURES = ['gain', 'marked', 'hedge', 'interest', 'loss', 'partner', 'commission', 'files', 'office', 'result'] as const;
export const SERVICED_LOANS = ['opening', 'added', 'external', 'scheduled', 'prepaid', 'defaults', 'handed', 'ending'] as const;
export const RIGHTS_FIGURES = ['opening', 'initial', 'amortization', 'impairment', 'mark', 'ending'] as const;
export const ADVANCE_FIGURES = ['opening', 'advanced', 'recovered', 'lost', 'ending'] as const;
export const SERVICING_FIGURES = ['fees', 'contract', 'float', 'small', 'rights', 'losses', 'care', 'partner', 'extra', 'office', 'result'] as const;
export const GUARANTEED_LOANS = ['made', 'gross', 'covered', 'sold', 'kept', 'others'] as const;
export const SOLD_FIGURES = ['opening', 'sold', 'repaid', 'defaulted', 'handed', 'ending'] as const;
export const GUARANTEED_FIGURES = ['gain', 'fees', 'written', 'yearly', 'partner', 'closing', 'work', 'result'] as const;
const modes = keyed(...CONTROL_MODES), orders = <K extends string>(...keys: readonly K[]) => each(act, ...keys);

/** What the screens say of mortgage banking, mortgage servicing and guaranteed lending (12 §4.3, 07 §§13 and 17; Stage 35, E4). A figure a config file holds is named by its place; what has no colon the screen fills. No save digests this file. */
export const lendingUiSchema = versioned(1, {
  source: sentence,
  /** Whose mode decides on a line that has none of its own, and what each mode makes of its terms. */
  /** Of its people as it winds down: while they are there, and after. */
  leaving: keyed('there', 'gone'),
  decides: keyed('mortgageSales', 'loanPricing'),
  modes: each(modes, 'mortgage', 'servicing', 'guaranteed'),
  mortgage: z.strictObject({
    how: points,
    products: keyed('res_1st_fixed30', 'res_1st_fixed15', 'res_fha_va'),
    channels: each(figure, 'retail', 'direct', 'broker', 'correspondent'),
    routes: each(figure, 'aggregator', 'cash', 'swap', 'ginnie'),
    loans: each(figure, ...MORTGAGE_LOANS),
    figures: each(figure, ...MORTGAGE_FIGURES),
    ahead: keyed('room', 'buys', 'less', 'none', 'unordered', 'hires'),
    /** `sales`: where buyers take every grade of the loan; `weakest`: where they leave the weakest. */
    sales: sentence, weakest: sentence, unsold: sentence, partSold: sentence,
    rates: keyed('fallen', 'risen', 'flat'),
    answers: sentence,
    issuer: keyed('good', 'poor'),
    orders: orders('terms', 'purchase'),
    purchase: keyed('amount', 'cost', 'sets'),
    topics: topics(...MORTGAGE_TOPICS),
    launch: keyed('people', 'outside', 'running', 'capacity', 'each', 'terms'),
  }),
  servicing: z.strictObject({
    how: each(points, 'own', 'office'),
    groups: keyed('conventional', 'government', 'contract'),
    none: sentence, noneOffice: sentence, gone: sentence,
    loans: each(figure, ...SERVICED_LOANS),
    rights: each(figure, ...RIGHTS_FIGURES),
    advances: each(figure, ...ADVANCE_FIGURES),
    figures: each(figure, ...SERVICING_FIGURES),
    rates: keyed('title', 'says', 'now', 'down', 'up'),
    carried: keyed('fair', 'cost'),
    carries: sentence, escrow: sentence, advance: sentence, noAdvance: sentence, claim: sentence,
    orders: orders('terms', 'contract', 'transfer'),
    contract: keyed('amount', 'earns', 'opens', 'admits', 'less', 'none', 'lead'),
    keeps: keyed('kept', 'ready', 'none', 'let'),
    transfer: keyed('cost', 'free', 'goes'),
    topics: topics(...SERVICING_TOPICS),
    launch: keyed('people', 'outside', 'running', 'capacity', 'each', 'own', 'office'),
  }),
  guaranteed: z.strictObject({
    how: points,
    programs: keyed('sba_7a', 'sba_504_first', 'usda_bi'),
    approved: keyed('held', 'applied', 'none', 'free'),
    offered: keyed('yes', 'no'),
    trusted: keyed('sells', 'holds', 'not'),
    loans: each(figure, ...GUARANTEED_LOANS),
    stock: each(figure, ...SOLD_FIGURES),
    figures: each(figure, ...GUARANTEED_FIGURES),
    prices: keyed('title', 'says', 'fee', 'over', 'right'),
    held: sentence, claim: sentence,
    ahead: keyed('room', 'holds', 'none', 'approval'),
    orders: orders('terms', 'transfer'),
    transfer: keyed('cost', 'chance', 'untold'),
    topics: topics(...GUARANTEED_TOPICS),
    launch: keyed('people', 'outside', 'running', 'capacity', 'each', 'record'),
  }),
});
export type LendingUi = z.infer<typeof lendingUiSchema>;
export const lendingUiFrom = (config: BankConfig, source: unknown = raw): LendingUi => readWords('lending', lendingUiSchema, source, config);
export const lendingUi = lendingUiFrom(bankConfig);
