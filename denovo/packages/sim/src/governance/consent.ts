/** Governance consent never authorizes a journal entry. Filing, commitment and
 * legal effectiveness remain with their respective application and settlement steps. */
import { ENFORCEMENT_ACTIONS, groupConfig, LIQUIDITY_LIMITS, RATE_RISK_MEASURES, SECURITY_SECTORS } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { netAssets } from '../bank/measures';
import { fundingMix } from '../bank/liquidity';
import { collateralPosition } from '../bank/pledging';
import { cashBalance, ledgerBalance } from '../bank/bank';
import { isParent, profile } from '../businesses/powers';
import { parentCatalog } from '../corporate/books';
import { excise, retirement } from '../corporate/programs';
import { ownerDue } from '../corporate/ratings';
import { fromDollars } from '../core/money';
import type { GameState } from '../game/state';
import type { DecisionPatch, PlayerSettings, ValidationResult } from '../game/decisions';
import { priceLevel } from '../game/compliance';
import { officeQuote, statesOpen } from '../game/network';
import type { MarketModel } from '../markets/model';
import { appetite } from './model';

export function constituency(holder:string){
  return holder==='organizers'||holder==='director'||holder==='employee'?'organizers':holder==='community'?'community':'local';
}
export type Action =
  | 'bhc'
  | 'listing'
  | 'fhc'
  | 'charter'
  | 'stateEntry'
  | 'appetite'
  | 'budget'
  | 'disclosure'
  | 'engagement'
  | 'acquisition'
  | 'repurchase'
  | 'raise'
  | 'dividendPolicy'
  | 'fhcActivity'
  | 'business'
  | 'support';
export interface Proposal {
  kind: Action;
  terms: string;
  cost: number;
  amount?: number;
  earnBack?: number;
  common?:boolean;
  shareholderVote?: boolean;
  issuer?: 1 | 2;
}
/** What a filing puts to the board: its terms, which with its kind are how its consent is known from any other of the month. */
export const filingTerms = (filing: { readonly kind: 'bhc' | 'fhc' } | { readonly kind: 'support'; readonly amount: number } | { readonly kind: 'charter'; readonly charter: string }) => JSON.stringify(filing);
const answers = (p: Proposal) => p.kind === 'support' && p.terms === filingTerms({ kind: 'support', amount: p.amount ?? 0 });
/**
 * What the holding company has promised the bank and not yet paid: in answer to a request for support, signed this month or with
 * the Federal Reserve, and as a contribution of its own. One purse pays for both, so each is held to what the other leaves.
 */
export function promised(state: GameState) {
  const review = state.organization.parent?.review, request = review?.request;
  // An approved answer there is no longer the cash for lapses in its month, and holds nothing.
  const owed = request?.status === 'pending' || (request?.status === 'approved' && request.amount <= (review?.capacity ?? 0));
  const signed = state.governance.minutes.findLast(m => m.month === state.meta.monthIndex && answers(m.proposal) && m.accepted && !m.withdrawn && m.effective === null);
  return {
    answer: signed?.proposal.amount ?? (request && owed ? request.amount : 0),
    contribution: state.bank.finance.orders.reduce((sum, o) => sum + (o.status === 'pending' && o.command.action === 'contribute' ? o.command.amount : 0), 0),
  };
}
/** What of the holding company's free cash at the last close the other promise leaves this one. An answer the Federal Reserve has approved is paid first. */
function supportRoom(state: GameState, kind: 'answer' | 'contribution') {
  const review = state.organization.parent?.review, { answer, contribution } = promised(state);
  return (review?.capacity ?? 0) - (kind === 'contribution' ? answer : review?.request?.status === 'approved' ? 0 : contribution);
}
/**
 * What else is signed for out of the holding company's cash and is gone by the last close before month `paid`: capital for a company of
 * its own, which settles in the month it is signed, a loan it pays back, and what goes to its shareholders, which an open request holds back.
 */
function signedFirst(catalog: Catalog, state: GameState, paid: number) {
  const { businesses, entityBooks, bank, common, distributions, organization } = state, order = common.orders.at(-1);
  const companies = (entityBooks?.pending ?? []).filter((o) => o.action === 'capitalize' && isParent(profile(catalog, businesses.cases.find((b) => b.id === o.id)?.terms.line ?? '')));
  const loans = bank.finance.orders.flatMap(({ status, due, command: t }) => (status === 'pending' && due < paid && t.entity === 2 && t.action === 'repay' && bank.finance.issues.some((i) => i.id === t.id && (i.maturity ?? Infinity) > due) ? [t] : []));
  const signed = [...companies, ...loans].reduce((n, o) => n + o.amount, 0);
  if (organization.parent?.review?.request) return signed;
  const dividends = distributions.orders.reduce((n, o) => n + (o.entity === 2 && o.execute < paid - 1 && ['scheduled', 'pending', 'approved'].includes(o.status) ? o.amount : 0), 0);
  if (order?.status !== 'pending' || order.terms.issuer !== 2 || order.terms.settle >= paid - 1 || !retirement(order.terms.action)) return signed + dividends;
  const { terms } = order, price = terms.shares * terms.price;
  return signed + dividends + price + (terms.action === 'repurchase' ? 0 : excise(catalog, state, terms, terms.settle, price));
}
const promiseOf = (p: Proposal) => (answers(p) ? 'answer' : 'contribution');
/**
 * The most the holding company may sign for now: that room, less what else is signed and paid first, and less every bill of its own that
 * falls due before the promise is paid, as they are known now and by the settlement's own reckoning. A contribution is paid once the bills of its month are set aside, an answer ahead
 * of them. Asked as it is signed and never of what is signed: a bill that comes later takes no consent away, and is met at the settlement.
 */
export function supportMost(catalog: Catalog, state: GameState, kind: 'answer' | 'contribution'): number {
  const month = state.meta.monthIndex, paid = month + 1 + (kind === 'answer' ? groupConfig.supervision.reviewMonths : catalog.config.instruments.review);
  let most = supportRoom(state, kind) - signedFirst(catalog, state, paid);
  if (state.organization.parent) for (let m = month; m < paid; m++) most -= ownerDue(catalog, state, m);
  return Math.max(0, most);
}
/** Whether there is too little cash for a promise of support beside the other: the board's consent to it may stand as it was. */
export const supportShort = (state: GameState, p: Proposal) => p.kind === 'support' && (p.amount ?? 0) > supportRoom(state, promiseOf(p));
export function requiresBoard(catalog: Catalog, p: Proposal, equity: number) {
  return p.kind !== 'raise' || p.amount === undefined || p.amount > catalog.config.governance.majorRaise * equity;
}
function voters(state: GameState, kind: Action) {
  const org = state.organization;
  const entity = org.entities.find((e) => e.id === (kind === 'charter' ? 1 : org.issuer));
  if (!entity) throw Error('Missing voting register');
  return entity;
}
/** `relief` is money for an insurer's policyholders up to its legal minimum (9.29.41): the bank's own want of capital, which is what cost the holding company its standing, does not stop it. */
/** `'home'`: what is left in a company that has wound down going back to its owner. No restriction on the owner, nor want of capital at the bank, stops money that comes in: only the board's own confidence is asked. */
export type Relief = boolean | 'home';
/** `standing`: asked again of what was signed before. `paid`: what the proposal costs has been paid already, so nobody has to have it in cash again, and no equity is put at risk by it. */
export function deliberate(catalog: Catalog, state: GameState, p: Proposal, authorized: boolean, relief: Relief = false, paid = false, standing = false) {
  const r = catalog.config.governance;
  const month = state.meta.monthIndex;
  const { kind, cost } = p;
  const { sentiment } = state.governance;
  const parent = p.issuer === 2 ? state.organization.parent : null;
  const equity = parent ? netAssets(parentCatalog(catalog),parent.ledger.balances)
    : state.summaries.at(-1)?.equity ?? netAssets(catalog, state.bank.ledger.balances);
  const cash = parent ? ledgerBalance(parentCatalog(catalog),parent.ledger,catalog.roles.cash)
    : state.summaries.at(-1)?.cash ?? cashBalance(catalog, state.bank);
  // Offices are capital projects funded through the existing waterfall.
  // Count only unencumbered liquidity above the board floor. A corporate
  // payment at 11a, in contrast, must be covered in cash before funding.
  let capacity = cash;
  if (kind === 'stateEntry') {
    const { bank, rates } = state;
    const mix = fundingMix(catalog, bank, rates, collateralPosition(catalog, bank, rates));
    capacity = Math.max(0, Math.floor(mix.liquidAssets - mix.totalAssets * state.settings.liquidityLimits.liquidity));
  }
  const review = state.organization.parent?.review, home = relief === 'home';
  const register = p.issuer ? state.organization.entities.find(e => e.id === p.issuer) : voters(state, kind);
  if (!register) throw Error("Missing issuer");
  const major = requiresBoard(catalog, p, equity);
  const corrective = kind === 'engagement' || (kind === 'disclosure' && p.amount === 0) || (kind === "dividendPolicy" && p.amount === 0) || kind === 'appetite' || kind === 'budget' || kind === 'support';
  const stressed = !!state.bank.capital && (!state.bank.capital.wellCapitalized || state.bank.capital.deNovoLeverageShortfall);
  const exposure = paid ? 0 : cost / Math.max(1, equity);
  const quality = sentiment - (r.remove * exposure) / r.costLimit;
  const hurdle = corrective ? 0 : r.review;
  let decision: 'approved' | 'counter' | 'refused' = 'approved',
    reason = 'Within mandate';
  let counter: string | null = null;
  if (!authorized || state.status !== 'active' || !Number.isSafeInteger(cost) || cost < 0 || !p.terms || (equity <= 0 && !home)) {
    decision = 'refused';
    reason = 'No valid player mandate or positive capital';
  } else if (standing ? supportShort(state, p) : kind === 'support' && (p.amount ?? 0) > supportMost(catalog, state, promiseOf(p))) {
    decision = 'refused';
    reason = 'Lacks unencumbered parent cash';
  } else if (!corrective && ((!p.common || kind!=='raise') && ((stressed && kind !== 'bhc' && !relief) || (review?.restricted && !home)) || sentiment < hurdle || (!paid && cost > capacity))) {
    decision = 'refused';
    reason = 'Restore capital, cash or board confidence before expanding';
  } else if (major && !corrective && (quality < r.concern || exposure > r.costLimit || (p.earnBack ?? 0) > r.earnBack)) {
    decision = 'counter';
    reason = 'Risk exceeds mandate';
    counter = 'Reduce outlay or earn-back and resubmit after remediation';
  }
  const required = kind === 'bhc' || kind === 'charter' || !!p.shareholderVote;
  const ballots =
    required && decision === 'approved'
      ? register.owners.map(({ holder, shares }) => ({
          holder,
          shares,
          yes:
            typeof holder === 'number' ? holder === state.organization.issuer && !review?.restricted : quality >= r.votes[constituency(holder)],
        }))
      : [];
  const yes = ballots.reduce((n, b) => n + (b.yes ? b.shares : 0), 0);
  const vote = required ? { eligible: register.shares, yes, passed: yes > register.shares / 2, ballots } : null;
  if (decision === 'approved' && vote && !vote.passed) reason = 'No majority of outstanding common';
  const accepted = decision === 'approved' && (!vote || vote.passed);
  return {
    month,
    expires: month + r.expires,
    entity: register.id,
    proposal: { ...p },
    authorized,
    major,
    equity,
    cash,
    ...(kind === 'stateEntry' ? { capacity } : {}),
    sentiment,
    quality,
    stressed,
    decision,
    reason,
    counter,
    vote,
    accepted,
    boards: state.organization.entities.map((e) => e.id),
    condition: 'Same terms and holders, capacity and standing rechecked at commitment',
  };
}
export type Minute = ReturnType<typeof deliberate> & { effective: number | null; withdrawn: boolean };

export function currentConsent(catalog: Catalog, state: GameState, m: Minute, p: Proposal, relief: Relief = false, paid = false) {
  if (
    !m.accepted ||
    m.decision !== 'approved' ||
    !m.authorized ||
    m.withdrawn ||
    m.effective !== null ||
    m.month > state.meta.monthIndex ||
    state.meta.monthIndex >= m.expires ||
    JSON.stringify(m.proposal) !== JSON.stringify(p)
  )
    return false;
  const now = deliberate(catalog, state, p, true, relief, paid, true);
  return (
    now.accepted &&
    !!m.vote === !!now.vote &&
    (!m.vote || (m.vote.passed && m.vote.yes > m.vote.eligible / 2 && m.vote.ballots.length === now.vote?.ballots.length)) &&
    m.entity === now.entity &&
    m.boards.join() === now.boards.join() &&
    (!m.vote ||
      m.vote.ballots.every((b, i) => b.holder === now.vote?.ballots[i]?.holder && b.shares === now.vote.ballots[i]?.shares))
  );
}

/** Compare the direction of each limit. A mixed request is a relaxation
 * if any one of its bounds becomes less protective. */
function relaxes(before: PlayerSettings, after: PlayerSettings) {
  const old = before.lendingPolicy,
    next = after.lendingPolicy;
  const a = before.investmentLimits,
    b = after.investmentLimits;
  return (
    next.concentrationCap > old.concentrationCap ||
    next.returnFloor < old.returnFloor ||
    next.appetite > old.appetite ||
    after.loanTierLimits.some((x, i) => x > Number(before.loanTierLimits[i])) ||
    LIQUIDITY_LIMITS.some((k) =>
      k === 'liquidity' || k === 'survivalDays'
        ? after.liquidityLimits[k] < before.liquidityLimits[k]
        : after.liquidityLimits[k] > before.liquidityLimits[k],
    ) ||
    RATE_RISK_MEASURES.some((k) => after.rateRiskLimits[k].some((x, i) => x > Number(before.rateRiskLimits[k][i]))) ||
    b.durationYears > a.durationYears ||
    b.allowed.some((v, i) => v && !a.allowed[i]) ||
    SECURITY_SECTORS.some((k) => b.sectors[k] > a.sectors[k])
  );
}
function commitments(catalog: Catalog, markets: MarketModel | null, state: GameState, next: PlayerSettings) {
  const out: Proposal[] = [];
  const rules = catalog.config.applications;
  const price = priceLevel(catalog, state.meta.monthIndex);
  for (const f of next.filings) {
    if (f.kind === 'support' && f.amount > 0) out.push({ kind: 'support', terms: filingTerms(f), amount: f.amount, cost: 0 });
    if (f.kind === 'bhc' || f.kind === 'fhc' || f.kind === 'charter')
      out.push({
        kind: f.kind,
        terms: filingTerms(f),
        cost: fromDollars(
          ((f.kind === 'fhc' ? 0 : rules.kinds[f.kind].cost) + (f.kind === 'bhc' ? rules.organization.formationCost : 0)) * price,
        ),
      });
  }
  if (markets && next.offices.length) {
    const existing = statesOpen(markets, state);
    const present = new Set(existing);

    let cost = 0,
      entering = false;
    for (const order of next.offices) {
      const region = markets.assets.geo.counties[order.county]?.state ?? -1;
      if (existing.has(region)) continue;
      const first = !present.has(region);
      entering ||= first;
      const quote = officeQuote(catalog, markets, state, order.county, order.kind);
      const tenure = quote.tenures.find((t) => t.tenure === (order.tenure ?? 'lease'));
      cost +=
        (tenure?.fitOut ?? 0) +
        (tenure?.property ?? 0) +
        (quote.application?.cost ?? 0) +
        (first ? catalog.config.offices.newState.oneTime * price : 0);
      present.add(region);
    }
    if (entering) out.push({ kind: 'stateEntry', terms: JSON.stringify(next.offices), cost: fromDollars(cost) });
  }
  return out;
}

const reject = (control: string): ValidationResult => ({ ok: false, issues: [{ control, code: 'notAllowed' }] });
/** Copy-on-write even for shallow decision probes. An unsuccessful batch
 * records the refusal, but conveys no authority for any other item. */
export function submitBoard(
  catalog: Catalog,
  markets: MarketModel | null,
  state: GameState,
  next: PlayerSettings,
  patch: DecisionPatch,
  december: boolean,
): ValidationResult | null {
  const g = state.governance,
    r = catalog.config.governance,
    month = state.meta.monthIndex;
  const creditLimit = patch.creditLimit ?? g.creditLimit,
    b = patch.budget;
  if (!Number.isFinite(creditLimit) || creditLimit <= 0 || creditLimit > 1) return reject('creditLimit');
  if (
    b &&
    (!december ||
      ![b.growth, b.roa, b.expenseRatio].every(Number.isFinite) ||
      Math.abs(b.growth) > 1 ||
      Math.abs(b.roa) > 1 ||
      b.expenseRatio <= 0 ||
      b.expenseRatio > 1)
  )
    return reject('budget');
  // An existing entry must still fit a simultaneous change in liquidity
  // policy. A veto leaves both the previous policy and its queue intact.
  const proposed = { ...state, settings: next };
  const agenda = commitments(catalog, markets, state, next);
  if (!patch.offices) {
    for (const item of agenda) {
      if (item.kind !== 'stateEntry') continue;
      const m = consentFor(state, item, month);
      if (!m || !currentConsent(catalog, proposed, m, item)) return reject('offices');
    }
  }
  // Both filing editors submit the entire queue. An unchanged authorization
  // belongs to its original vote, even when another filing is withdrawn.
  const retained = new Set<Minute>();
  const requests: Proposal[] = [];
  for (const p of agenda) {
    if (p.kind === 'stateEntry') {
      if (patch.offices) requests.push(p);
    } else if (patch.filings) {
      const prior = consentFor(state, p, month);
      if (prior) {
        if (!currentConsent(catalog, proposed, prior, p)) return reject('filings');
        retained.add(prior);
      } else requests.push(p);
    }
  }
  const terms = JSON.stringify(appetite(next, creditLimit));
  if (terms !== JSON.stringify(appetite(state.settings, g.creditLimit))) requests.push({ kind: 'appetite', terms, cost: 0 });
  if (b) requests.push({ kind: 'budget', terms: JSON.stringify(b), cost: 0 });
  const minutes: Minute[] = requests.map((p) => {
    const m = deliberate(catalog, proposed, p, true);
    const targets = next.capitalTargets;
    const floor = catalog.config.capital.pca.find((row) => row.category === 'adequatelyCapitalized');
    const weaker =
      relaxes(state.settings, next) ||
      targets.leverage < state.settings.capitalTargets.leverage ||
      targets.cet1 < state.settings.capitalTargets.cet1 ||
      targets.total < state.settings.capitalTargets.total ||
      creditLimit > g.creditLimit;
    if (
      p.kind === 'appetite' &&
      month > 0 &&
      weaker &&
      (m.stressed ||
        m.sentiment < r.concern ||
        state.enforcement.action >= ENFORCEMENT_ACTIONS.indexOf('formal') ||
        targets.leverage < (floor?.leverage ?? 0) ||
        targets.cet1 < (floor?.cet1 ?? 0) ||
        targets.total < (floor?.total ?? 0))
    ) {
      Object.assign(m, {
        decision: 'refused',
        accepted: false,
        reason: 'Retain current limits during remediation or meet capital minima',
      });
    } else if (p.kind === 'appetite' && creditLimit > r.late && creditLimit > g.creditLimit) {
      Object.assign(m, {
        decision: 'counter',
        accepted: false,
        reason: 'Excessive delinquency tolerance',
        counter: JSON.stringify({ creditLimit: r.late }),
      });
    } else if (
      p.kind === 'budget' &&
      b &&
      (b.growth > r.maxGrowth || b.roa > r.maxRoa || b.roa < 0 || (m.stressed && b.growth > 0))
    ) {
      Object.assign(m, {
        decision: 'counter',
        accepted: false,
        reason: 'Unrealistic budget or capital shortfall',
        counter: JSON.stringify({ growth: m.stressed ? 0 : r.growth, roa: r.roa, expenseRatio: b.expenseRatio }),
      });
    }
    return { ...m, effective: null, withdrawn: false };
  });
  const veto = minutes.find((m) => !m.accepted);
  if (veto) {
    state.governance = { ...g, minutes: [...g.minutes, veto] };
    return reject('board.' + veto.proposal.kind);
  }
  if (!minutes.length && !patch.offices && !patch.filings) return null;
  // Of the filings signed before, those changed or taken back. No other consent is a filing's, whatever its kind.
  const dropped = new Set(
    !patch.filings ? [] : commitments(catalog, markets, state, state.settings).flatMap((p) => (p.kind === 'stateEntry' ? [] : (consentFor(state, p, month) ?? []))).filter((m) => !retained.has(m)),
  );
  const prior = g.minutes.map((m) =>
    m.month === month &&
    m.effective === null &&
    m.accepted &&
    (dropped.has(m) ||
      (patch.offices && m.proposal.kind === 'stateEntry') ||
      (b && m.proposal.kind === 'budget'))
      ? { ...m, withdrawn: true }
      : m,
  );
  for (const m of minutes) if (m.proposal.kind === 'appetite') m.effective = month;
  state.governance = { ...g, minutes: [...prior, ...minutes], creditLimit, proposal: b ? { ...b } : g.proposal };
  return null;
}
/** The consent the board gave in a month to exactly this: two proposals of one kind may stand side by side, each on its own. */
export function consentFor(state: GameState, { kind, terms }: Pick<Proposal, 'kind' | 'terms'>, month: number) {
  return state.governance.minutes.findLast((m) => m.month === month && m.proposal.kind === kind && m.proposal.terms === terms && m.accepted && !m.withdrawn);
}
/** The month's consent to enter new states: there is one, for all its offices together, and a new set of offices takes its place. */
export const entryConsent = (state: GameState, month: number) => state.governance.minutes.findLast((m) => m.month === month && m.proposal.kind === 'stateEntry' && m.accepted && !m.withdrawn);
export function lockMandates(catalog: Catalog, markets: MarketModel | null, state: GameState, validate = false) {
  for (const p of commitments(catalog, markets, state, state.settings)) {
    const m = consentFor(state, p, state.meta.monthIndex);
    if (!m || !currentConsent(catalog, state, m, p)) throw Error('Missing or stale board consent for ' + p.kind);
    if (!validate && p.kind === 'stateEntry' && !state.settings.offices.some((o) => o.kind !== 'lpo' && o.kind !== 'atm'))
      m.effective = state.meta.monthIndex;
  }
}
export function authorizedFiling(
  catalog: Catalog,
  state: GameState,
  kind: 'bhc' | 'fhc' | 'charter' | 'support',
  filed: number,
  terms: string,
) {
  const m = consentFor(state, { kind, terms }, filed);
  return !!m && currentConsent(catalog, state, m, { ...m.proposal, kind, terms });
}
