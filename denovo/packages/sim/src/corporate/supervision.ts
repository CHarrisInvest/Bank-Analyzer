/** 8.4. Pure monthly transition. Neither a notice nor an approval is a posting. */
import { groupConfig } from '@denovo/config';
import { measuredAssets, type CapitalBasis, type CapitalPosition } from '../bank/capital';
import type { Catalog } from '../bank/catalog';
import { cents } from '../core/money';
import { MONTHS_PER_QUARTER } from '../core/time';
import { affiliateRoom } from './affiliates';
import { capitalPlan, consolidatedCapital, debtGuidance, nextWindow, requirements, type Books, type Targets, type Window } from './capital';
import type { Instruction } from './settlement';

const rules = groupConfig.supervision;
interface Request {
  bank: number;
  opened: number;
  due: number;
  need: number;
  response: number | null;
  amount: number;
  decides: number | null;
  status: 'requested' | 'unable' | 'pending' | 'approved' | 'denied' | 'settled' | 'lapsed';
}

/** Restore the binding minimum or directive, without promising the next
 * close. New cash increases the leverage denominator as well as capital. */
export function supportNeed(catalog: Catalog, bank: CapitalPosition) {
  const minimum = catalog.config.capital.pca.find(row => row.category === 'adequatelyCapitalized');
  if (!minimum?.cet1 || !minimum.tier1 || !minimum.total || !minimum.leverage) throw new Error('Missing minima');
  const order = catalog.config.enforcement.consentOrder.capital;
  const leverage = Math.max(bank.directive ? order.leverage : minimum.leverage,
    bank.deNovoLeverageShortfall ? catalog.config.capital.deNovo.minLeverage : 0);
  const total = bank.directive ? order.total : minimum.total;
  const rwa = bank.riskWeightedAssets;
  const risk = bank.cblr === 'qualifying' || bank.cblr === 'grace' ? 0 :
    Math.max(minimum.cet1 * rwa - bank.cet1, minimum.tier1 * rwa - bank.tier1, total * rwa - bank.totalCapital);
  const tangible = catalog.config.capital.criticallyUndercapitalizedTangibleEquityRatio;
  const critical = bank.category === 'criticallyUndercapitalized' ?
    Math.floor((measuredAssets(bank) * tangible - bank.tangibleEquity) / (1 - tangible)) + 1 : 0;
  return cents(Math.max(0, critical, Math.ceil(risk), Math.ceil((leverage * bank.leverageAssets - bank.tier1) / (1 - leverage))));
}

export const canRespond = (request: Request | null) => request !== null &&
  !['pending','approved'].includes(request.status);

export function supportOrder(prior: Request | null, month: number, capacity: number): Instruction[] {
  if (prior?.status !== 'approved' || prior.response === null || prior.decides === null || month !== prior.decides + 1 ||
      capacity < prior.amount) return [];
  return [{ kind: 'downstream', authorized: prior.response, approved: prior.decides, execute: month, amount: cents(prior.amount) }];
}

function support(prior: Request | null, month: number, need: number, response: number | null, capacity: number): Request | null {
  if (response !== null && (!prior || !canRespond(prior) || !Number.isSafeInteger(response) ||
      response < 0 || response > prior.need || response > capacity)) throw new Error('Invalid support response');
  if (!need) return null;
  if (!prior) return { bank: 1, opened: month, due: month + rules.responseMonths, need,
    response: null, amount: 0, decides: null, status: 'requested' };
  const next = { ...prior, need };
  if (response !== null) return { ...next, response: month, amount: response,
    decides: response ? month + rules.reviewMonths : null, status: response ? 'pending' : 'unable' };
  if (prior.status === 'pending' && month === prior.decides) next.status = capacity >= prior.amount ? 'approved' : 'denied';
  if (prior.status === 'approved') next.status = supportOrder(prior, month, capacity).length ? 'settled' : 'lapsed';
  return next;
}

export interface Observation {
  /** Opening classification measurements for a newly formed company. */
  opening: Window | null;
  targets: Targets;
  wholesale: number;
  bankLcr: number | null;
  bankNsfr: number | null;
  lcr: number | null;
  nsfr: number | null;
  response: number | null;
  failed: boolean;
  unpaid: number;
  overdue: boolean;
}

interface Continuation {
  window: Window;
  size: ReturnType<typeof requirements>;
  quarter: number[];
  debt: ReturnType<typeof debtGuidance>;
  plan: ReturnType<typeof capitalPlan>;
  request: Request | null;
  capacity: number;
  since: number | null;
}

export function reviewClose(catalog: Catalog, books: Books, bank: CapitalPosition, basis: CapitalBasis,
  previous: Continuation | null, input: Observation, yearEnd: boolean) {
  const month = bank.period;
  const opening = previous?.window ?? input.opening;
  if (!opening) throw new Error('Missing group measurement history');
  const size = requirements(catalog, opening);
  const assets = books.consolidated.assets;
  const quarter = [...(bank.monthsIntoQuarter === 1 ? [] : previous?.quarter ?? []), assets];
  const window = nextWindow(opening, assets, input.wholesale, bank.monthsIntoQuarter === MONTHS_PER_QUARTER, yearEnd);
  const average = quarter.reduce((v,n) => v+n,0) / quarter.length;
  // The parent's loss asset is fully reserved. Tax validation enforces that independently.
  const capital = consolidatedCapital(catalog, books, bank, basis, { lossCarryforward: 0, timing: 0 }, average, input.targets);
  const plan = capitalPlan(catalog, size, capital, previous?.plan.stress ?? null);
  const debt = debtGuidance(books, size.small, month, previous?.debt.since ?? null);
  // Reserve bills and declared common claims before offering independent
  // support. Affiliate proceeds are encumbered in their own right.
  const operatingAndDeclared = books.parent.liabilities - books.debt - books.advance - (books.adjustment??0);
  const capacity = Math.max(0, books.parent.cash - books.advance - Math.max(input.unpaid,operatingAndDeclared));
  const request = support(previous?.request ?? null, month, input.failed ? 0 : supportNeed(catalog, bank), input.response, previous?.capacity ?? 0);
  const settled = supportOrder(previous?.request ?? null, month, previous?.capacity ?? 0)[0]?.amount ?? 0;
  const overdue = !!request && month >= request.due;
  const floor = size.liquidityFloor;
  const bankLiquidityShort = floor !== null && ((input.bankLcr ?? Infinity) < floor || (input.bankNsfr ?? Infinity) < floor);
  const liquidityShort = bankLiquidityShort || (floor !== null && ((input.lcr ?? Infinity) < floor || (input.nsfr ?? Infinity) < floor));
  const insolvent = books.parent.equity <= 0;
  const breach = insolvent || input.overdue || debt.excessive || debt.late || plan.deficient || liquidityShort || overdue;
  const since = breach ? previous?.since ?? month : null;
  const due = since === null ? null : since + rules.remediationMonths;
  const order = due !== null && month >= due;
  const escalation = order && month >= due + rules.remediationMonths;
  const affiliate = affiliateRoom(bank.totalCapital, books.advance ? [{ affiliate: 2, amount: books.advance, kind: 'credit',
    marketTerms: true, lowQuality: false }] : [], 2);
  return { input, window, size, quarter, capital, plan, debt, capacity, request, settled, affiliate, overdue,
    bankLiquidityShort, liquidityShort, insolvent, since, due, order, escalation,
    restricted: insolvent || plan.deficient || escalation || (order && (liquidityShort || overdue)),
    payoutRestricted: breach || plan.bufferShort || !!request };
}
export type Review = ReturnType<typeof reviewClose>;
