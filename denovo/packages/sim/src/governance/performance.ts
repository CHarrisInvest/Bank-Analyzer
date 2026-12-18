import { scale } from '../corporate/register';
import { CAMELS_COMPONENTS, ENFORCEMENT_ACTIONS } from '@denovo/config';
import { maxPayoutShare, targetsMissed } from '../bank/capital';
import type { Catalog } from '../bank/catalog';
import { cashBalance } from '../bank/bank';
import { totalAssets } from '../bank/measures';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR as YEAR, MONTHS_PER_QUARTER as Q } from '../core/time';
import type { GameState } from '../game/state';
import { plannedAt } from '../game/plan';
import { FINDING } from '../game/findings';
import { bankConcentration } from '../game/credit';
import type { IndustryModel } from '../industry/model';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS } from '../industry/state';
import { appetite, type Plan, type Quarter } from './model';
import { consentFor } from './consent';

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const standing = (gap: number, span: number) => clamp((1 + gap / span) / 2);
const mean = (a: number, b: number, weight: number) => a * (1 - weight) + b * weight;

/** Only open established filers in today's asset band. Income uses the rolling
 * twelve published slots. No implied ownership or market price. */
export function peers(model: IndustryModel | null, state: GameState, assets: number) {
  const s = state.industry;
  if (!s || !model) return state.governance.peer;
  const group = (dollars: number) => model.peerGroups.findLastIndex((p) => p.minAssets <= dollars);
  const g = group(assets / 100);
  let count = 0,
    roa = 0,
    equity = 0;
  const last = (s.resultsAt + RESULT_MONTHS - 1) % RESULT_MONTHS;
  const width = RESULT_LINES.length;
  for (let i = 0; i < model.count; i++) {
    if (!model.filed[i] || !model.established[i] || Number(s.closed[i]) >= 0) continue;
    const now = Number(s.results[(last * model.count + i) * width + RESULT_AT.assets]);
    if (now <= 0 || group(now) !== g) continue;
    let earnings = 0,
      base = 0;
    for (let j = 0; j < RESULT_MONTHS; j++) {
      const k = (j * model.count + i) * width;
      base += Number(s.results[k + RESULT_AT.assets]);
      earnings += Number(s.results[k + RESULT_AT.netIncome]);
    }
    if (base <= 0) continue;
    roa += (YEAR * earnings) / base;
    equity += Number(s.runEquityAllIn[i]);
    count++;
  }
  // 20 §6 calls for at least eight peers. A handful of named outliers
  // cannot supply a representative benchmark or an incentive hurdle.
  return count >= 8 ? { count, roa: roa / count, equity: equity / count } : null;
}

export function approve(catalog: Catalog, state: GameState, month: number, months: number) {
  const g = state.governance,
    r = catalog.config.governance;
  const assets = totalAssets(catalog, state.bank.ledger.balances);
  const history = state.summaries.slice(-YEAR);
  const base = history.reduce((sum, s) => sum + s.totalAssets, 0);
  const spending = history.reduce((sum, s) => sum + s.noninterestExpense, 0);
  const budget = g.proposal ?? {
    growth: g.near ? 0 : r.growth,
    roa: Math.max(r.roa, g.peer?.roa ?? 0),
    expenseRatio: base > 0 ? (YEAR * spending) / base : catalog.config.governance.startingExpense,
  };
  const plan: Plan = {
    approved: month,
    from: month + 1,
    budget,
    proposed: g.proposal !== null,
    appetite: structuredClone(appetite(state.settings, g.creditLimit)),
    targets: [],
  };
  for (let n = Q; n <= months; n += Q) {
    const end = month + n;
    const index = state.plan?.endsAt.indexOf(end) ?? -1;
    const charter = !g.proposal && index >= 0 && state.plan ? state.plan : null;
    const size = roundHalfAway(charter ? plannedAt(charter, index, 'assets') : assets * (1 + (budget.growth * n) / YEAR));
    plan.targets.push({
      month: end,
      assets: size,
      income: roundHalfAway(charter ? plannedAt(charter, index, 'netIncome') : (size * budget.roa * Q) / YEAR),
      expenses: roundHalfAway((size * budget.expenseRatio * Q) / YEAR),
    });
  }
  if (g.proposal) {
    const m = consentFor(state, 'budget', month);
    if (!m || m.proposal.terms !== JSON.stringify(g.proposal)) throw Error('Missing budget mandate');
    m.effective = month + 1;
  }
  g.plans.push(plan);
  g.proposal = null;
}

export function cushion(catalog: Catalog, state: GameState) {
  const c = state.bank.capital;
  if (!c) throw Error('Capital not measured');
  const rules = catalog.config.capital;
  const t = state.settings.capitalTargets;
  const minimum = rules.pca.find((row) => row.category === 'adequatelyCapitalized');
  if (!minimum?.leverage) throw Error('No PCA minimum');
  const framework = c.cblr === 'qualifying' || c.cblr === 'grace';
  const required = Math.max(
    framework ? rules.cblr.minLeverage : minimum.leverage,
    c.monthsOpen < rules.deNovo.months ? rules.deNovo.minLeverage : 0,
    c.directive ? catalog.config.enforcement.consentOrder.capital.leverage : 0,
  );
  return {
    regulatory: Math.min(
      c.leverageRatio - required,
      c.buffer ?? Infinity,
      c.tangibleEquityRatio - rules.criticallyUndercapitalizedTangibleEquityRatio,
    ),
    internal: Math.min(
      c.leverageRatio - t.leverage,
      ...(c.riskWeightedAssets > 0 ? [c.cet1Ratio - t.cet1, c.totalRatio - t.total] : []),
    ),
    allIn: c.tangibleEquityAllInRatio,
  };
}

export function breaches(catalog: Catalog, state: GameState) {
  const b = state.bank;
  const limits = catalog.config.credit.concentration;
  const cre = bankConcentration(catalog, state);
  const cap = state.settings.lendingPolicy.concentrationCap;
  const outside = {
    liquidity: b.borrowings.breached.some(Boolean),
    irr: b.rateRisk.breached.some(Boolean),
    investment: b.securities.breached.some(Boolean),
    credit: state.governance.late > state.governance.creditLimit,
    concentration:
      cre.construction > cap * limits.construction.ofCapital ||
      cre.commercialRealEstate > cap * limits.commercialRealEstate.ofCapital,
  };
  return Object.entries(outside)
    .filter(([, bad]) => bad)
    .map(([key]) => key);
}

export function privateReturn(opening: number, openingShares: number, book: number, shares: number, distributions: number) {
  return opening > 0 ? (book / shares + distributions / shares) / (opening / openingShares) - 1 : 0;
}
export function escalation(
  catalog: Catalog,
  history: readonly Pick<Quarter, 'month' | 'sentiment'>[],
  consent: boolean,
  largeLoss: boolean,
) {
  const r = catalog.config.governance;
  const last = history.at(-1);
  const consecutive = (level: number) =>
    !!last &&
    history.length >= r.quarters &&
    history.slice(-r.quarters).every((q, i) => q.sentiment < level && q.month === last.month - (r.quarters - 1 - i) * Q);
  return {
    concern: !!last && last.sentiment < r.concern,
    review: consecutive(r.review),
    remove: consecutive(r.remove) || (consent && largeLoss),
  };
}
export function assess(catalog: Catalog, state: GameState, month: number, book: number, capital: Quarter['capital']): Quarter {
  const g = state.governance,
    r = catalog.config.governance,
    p = g.period;
  const plan = g.plans.at(-1),
    target = plan?.targets.find((t) => t.month === month);
  const last = state.summaries.at(-1);
  if (!target || !plan || !last) throw Error('No previously approved target');
  const prior = g.quarters.at(-1);
  const issuer = state.organization.issuer;
  const shares = Number(state.organization.entities.find((e) => e.id === issuer)?.shares);
  const opening = prior?.book ?? g.openingBook;
  const distributions = state.distributions.orders.reduce((total, d) =>
    total + (!d.internal && d.paid !== null && d.paid > month - Q && d.paid <= month ? d.amount : 0), 0);
  const openingShares=prior?.shares??state.common.registers[0]?.shares??shares;
  const paidPerShare=state.distributions.orders.reduce((n,d)=>n+(!d.internal&&d.paid!==null&&d.paid>month-Q&&d.paid<=month?
    d.amount/scale(state,d.mandate.since-1,month)/d.mandate.holders.reduce((a,h)=>a+h.shares,0):0),0);
  const market=state.trading.rows.at(-1);
  const start=state.trading.rows.at(-1-Q);
  const quoted=market?.month===month && market.tier && market.price && start?.month===month-Q && start.price &&
    state.trading.rows.slice(-Q).every(x=>x.tier);
  const shareholderReturn = quoted ? (Number(market.price)+paidPerShare)/(Number(start.price)/scale(state,month-Q,month))-1 : privateReturn(opening, openingShares*scale(state,month-Q,month), book, shares,
    state.common.registers.length===1?distributions:paidPerShare*shares);
  const management = Number(state.supervision.ratings[CAMELS_COMPONENTS.indexOf('management')]);
  const findings = state.supervision.findings.filter((f) => f.status !== FINDING.found);
  const pastDue = findings.some((f) => f.status === FINDING.pastDue);
  const action = ENFORCEMENT_ACTIONS[state.enforcement.action] ?? 'none';
  const parent = state.organization.parent?.review;
  const group = parent
    ? parent.insolvent || parent.plan.deficient
      ? 'capital'
      : parent.order
        ? 'order'
        : parent.since !== null
          ? 'remediation'
          : parent.input.unpaid
            ? 'arrears'
            : 'sound'
    : null;
  const startup = month < catalog.config.capital.deNovo.months;
  const weights = startup ? r.startup : r.established;
  const base = Math.max(1, last.totalAssets);
  const annual = YEAR / Q;
  const peers = g.peer;
  const profitability = standing(((p.recurring - target.income) * annual) / base, r.profitSpan);
  const gap = Math.min(capital.regulatory, capital.internal, capital.allIn - catalog.config.compliance.capitalAllInBelow);
  const local = standing(gap, r.capitalSpan);
  const peerWeight = peers && !startup ? r.peerWeight : 0;
  const execution = state.organization.cases.filter((f) => f.decides > month - Q && f.decides <= month);
  const bad = execution.some((f) => f.status === 'lapsed' || f.status === 'denied');
  const quality = Math.min(
    1 - state.enforcement.action / (ENFORCEMENT_ACTIONS.length - 1),
    management ? (5 - management) / 4 : 1,
    pastDue ? 0 : findings.length || p.breaches.length ? 0.5 : 1,
  );
  const ballot=state.trading.meetings.at(-1);
  const campaign=state.trading.campaigns.at(-1);
  const challenged=campaign && campaign.until>=month &&
    !state.trading.instructions.some(x=>x.command.action==='respond'&&x.command.campaign===campaign.month&&x.command.response==='engage');
  const adverse=ballot && ballot.month>month-Q && ballot.result.review;
  const components = {
    capital: mean(local, standing(capital.allIn - (peers?.equity ?? 0), r.capitalSpan), peerWeight),
    profitability: mean(profitability, standing((p.recurring * annual) / base - (peers?.roa ?? 0), r.profitSpan), peerWeight),
    shareholder: standing((shareholderReturn - (!quoted && startup ? target.income / Math.max(1, opening) : 0)) * annual, r.returnSpan),
    risk: quality,
    growth: clamp(1 - Math.abs(base / Math.max(1, target.assets) - 1) / r.growthSpan),
    execution: bad
      ? 0
      : execution.some((f) => f.status === 'effective')
        ? 1
        : standing((target.expenses - p.expenses) / Math.max(1, target.expenses), 1),
    surprises: p.surprises ? 0 : 1,
  };
  if (challenged || adverse) components.execution *= 1-catalog.config.trading.votes.penalty;
  if (adverse) components.surprises=0;
  const contributions: Record<string, number> = { prior: r.memory * g.sentiment };
  const groupWeight = group ? r.groupWeight : 0;
  Object.entries(components).forEach(
    ([key, x], i) => (contributions[key] = (1 - r.memory) * (1 - groupWeight) * Number(weights[i]) * x),
  );
  contributions.group =
    (1 - r.memory) * groupWeight * 100 * (group === 'sound' ? 1 : group === 'arrears' ? 0.5 : group === 'remediation' ? 0.25 : 0);
  const sentiment = Math.min(
    100,
    Object.values(contributions).reduce((a, b) => a + b, 0),
  );
  return {
    month,
    issuer,
    prior: g.sentiment,
    sentiment,
    plan: plan.from,
    target,
    assets: last.totalAssets,
    income: p.income,
    recurring: p.recurring,
    expenses: p.expenses,
    book,
    shares,
    shareholderReturn,
    ...(market?.month===month?{returnBasis:quoted?'market' as const:'book' as const}:{}),
    distributions,
    peers,
    capital,
    breaches: p.breaches,
    action,
    findings: findings.length,
    management,
    parent: group,
    contributions,
    review: false,
    largeLoss: opening > 0 && p.income <= -opening * r.largeLoss,
  };
}

/** The compensation committee uses only completed quarters. Discretionary
 * awards require an unrestricted buffer, both on review and at payroll. */
export function withheld(catalog: Catalog, state: GameState) {
  const c = state.bank.capital;
  return (
    !c ||
    !c.wellCapitalized ||
    c.deNovoLeverageShortfall ||
    targetsMissed(c, state.settings.capitalTargets).length > 0 ||
    c.maxPayoutShare < 1 ||
    state.enforcement.action > 0 ||
    !!state.organization.parent?.review?.payoutRestricted ||
    state.governance.near ||
    state.governance.sentiment < catalog.config.governance.concern
  );
}
export function evaluate(catalog: Catalog, state: GameState, month: number) {
  const g = state.governance,
    r = catalog.config.governance;
  const quarters = g.quarters.slice(-YEAR / Q);
  const earnings = quarters.reduce((a, q) => a + q.recurring, 0);
  const hurdle = quarters.reduce(
    (a, q) => a + Math.max(q.target.income, roundHalfAway((q.assets * Math.max(r.roa, q.peers?.roa ?? 0) * Q) / YEAR)),
    0,
  );
  const review = [...new Set(quarters.flatMap((q) => q.breaches))];
  const reason =
    quarters.length * Q < YEAR
      ? 'Partial year'
      : withheld(catalog, state)
        ? 'Restricted'
        : review.length || quarters.some((q) => q.findings || q.action !== 'none' || q.review)
          ? 'Remediation'
          : earnings <= hurdle
            ? 'Below hurdle'
            : 'Eligible';
  const award = reason === 'Eligible' ? roundHalfAway((earnings - hurdle) * r.incentiveShare) : 0;
  g.evaluations.push({ month, months: quarters.length * Q, earnings, hurdle, review, reason, award, paid: 0, settled: null });
}
export function payAward(catalog: Catalog, state: GameState, period: number, executivePay: number) {
  const e = state.governance.evaluations.at(-1);
  if (!e || period !== e.month + 1 || e.settled !== null) return 0;
  e.settled = period;
  const amount = Math.min(e.award, roundHalfAway(executivePay * catalog.config.governance.payCap));
  if (amount > 0) {
    // Charge the full pre-tax cost to previously measured capital. Neither
    // a future tax benefit nor a month's projected profit can fund a bonus.
    const c = state.bank.capital;
    const t = state.settings.capitalTargets;
    const room =
      c &&
      c.tier1 - amount >= t.leverage * c.leverageAssets &&
      (c.riskWeightedAssets <= 0 ||
        (c.cet1 - amount >= t.cet1 * c.riskWeightedAssets &&
          c.totalCapital - amount >= t.total * c.riskWeightedAssets &&
          (c.buffer === null || maxPayoutShare(catalog.config.capital, c.buffer - amount / c.riskWeightedAssets) === 1)));
    const group = state.organization.parent?.review;
    const hc = group?.capital;
    const required = group?.plan.required;
    const groupRoom = !hc || required === null || required === undefined || (
      hc.tier1 - amount >= t.leverage * hc.leverageAssets &&
      (hc.riskWeightedAssets <= 0 || (hc.cet1 - amount >= t.cet1 * hc.riskWeightedAssets &&
        hc.totalCapital - amount >= t.total * hc.riskWeightedAssets &&
        (hc.buffer === null || hc.buffer - amount / hc.riskWeightedAssets > required))));
    if (!room || !groupRoom || withheld(catalog, state) || amount > cashBalance(catalog, state.bank)) e.reason = 'Withheld at payroll';
    else e.paid = amount;
  }
  return e.paid;
}
