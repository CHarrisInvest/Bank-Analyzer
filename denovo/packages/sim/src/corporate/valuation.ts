import type { LoanObserver } from '../bank/rate-positions';
import {privateOwners} from './access';
import {leafOf} from '../accounting/coa';
import {fromDollars} from '../core/money';
import { factor,sharesAt } from './register';
import { ratings, type ValuationRules } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { investedBy } from './books';
import { treasuryYield } from '../bank/market-rates';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR as Y } from '../core/time';
import { cushion } from '../governance/performance';
import type { GameState } from '../game/state';
import type { Books } from './capital';
import { type Comparison } from './comparables';
import { claims, earningPower, observation, type Observation } from './earning-power';
import { fundamental, growthRoom, appraisal } from './fundamental';
import { bankInputs, projection } from './ratings';
import { DEFAULT, IG, unit, ratio } from './scorecard';
import { debtDefault } from './terms';

type Evidence = {
  credit: number;
  concentration: number;
  funding: number;
  volatility: number;
  condition: number;
  marks: number;
  franchise: number;
  grade: number;
};
export function requiredReturn(r: ValuationRules, treasury: number, assets: number, signals: Evidence) {
  const size = r.sizePremium * unit(1 - assets / r.sizeDollars);
  const market = r.beta * r.erp;
  const baseCost = treasury + market + size;
  const p = r.premium;
  const premiums = {
    credit: p.credit * signals.credit,
    concentration: p.concentration * signals.concentration,
    funding: p.funding * signals.funding,
    volatility: p.volatility * signals.volatility,
    marks: p.marks * signals.marks,
    condition: p.condition * signals.condition,
  };
  const direct = Object.values(premiums).reduce((a, b) => a + b, 0);
  // A published sub-investment-grade opinion is a floor, never another
  // penalty for the same order, liquidity shortfall or credit deterioration.
  const floor = p.condition * unit((signals.grade - IG) / (DEFAULT - IG));
  const franchise = r.franchise * signals.franchise;
  const risk = Math.max(direct, floor) - franchise;
  return { treasury, market, size, baseCost, premiums, direct, floor, franchise, risk, coe: baseCost + risk };
}

export function estimate(
  c: Catalog,
  s: GameState,
  m: number,
  group: Books | null,
  history: Observation[],
  peers: Comparison | null,
  streak: number,
  observeLoan?: LoanObserver,
) {
  const cap = s.bank.capital,
    last = history.at(-1);
  const { issuer, entities, parent } = s.organization;
  const shares = entities[issuer - 1]?.shares;
  if (!cap || !last || !shares) throw Error('Missing common claim');
  const review = parent?.review;
  const r = c.config.valuation;
  const debt = claims(c, s, m);
  const power = earningPower(c, s, m, history, debt, observeLoan);
  const equity = group?.consolidated.equity ?? cap.tangibleEquity;
  const assets = group?.consolidated.assets ?? cap.totalAssets;
  const book = equity - debt.preferred;
  const htm = cap.tangibleEquityAllIn - cap.tangibleEquity;
  const economic = book + htm;
  const cet1 = review?.capital.cet1 ?? cap.cet1;
  // The marks on an insurer's bonds that the group's regulatory capital leaves out.
  const insured = review?.capital.subsidiaryOci ?? 0;
  const allIn = cet1 + cap.accumulatedOci - cap.accumulatedOciIncluded + insured + htm;
  const capital = {
    equity,
    bankEquity: cap.tangibleEquity,
    parentEquity: group?.parent.equity ?? null,
    parentCash: group?.parent.cash ?? null,
    investment: group ? investedBy(c, group.investment, s.entityBooks, m) : null,
    unpaid: review?.input.unpaid ?? 0,
    cet1,
    allIn,
    htm,
    aoci: cap.accumulatedOci + (group?.bonds?.oci ?? 0),
    gap: cet1 - allIn,
  };
  const info = bankInputs(c, s, true);
  const grades = projection(s);
  const grade = ratings.scale.findIndex((row) => row[0] === (grades.parent ?? grades.bank).grade);
  const weakness = (key: 'npa' | 'concentration' | 'wholesale' | 'uninsured' | 'coverage' | 'ltd') => {
    const [bad, good] = ratings.bounds[key],
      value = info[key];
    return value === null ? ratings.missing : unit((value - good) / (bad - good));
  };
  const nib = c.deposits.reduce((sum, p, i) => sum + (p.type === 'nib' ? Number(s.bank.deposits.balance[i]) : 0), 0);
  const cost = ratio(power.depositCost, last.deposits);
  const mix = ratio(nib, last.deposits);
  const fees = ratio(power.fees, power.fees + power.interest);
  const relationships = s.customers.count.reduce((a, b) => a + b, 0);
  const primary = ratio(
    s.customers.primary.reduce((a, b, i) => a + b * Number(s.customers.count[i]), 0),
    relationships,
  );
  const depositQuality =
    cost === null
      ? 0
      : (primary ?? 0) * unit((s.rates.fedFunds - cost) / r.depositAdvantage) * unit((mix ?? 0) / r.nibShare);
  const franchise = (depositQuality + unit((fees ?? 0) / r.feeShare)) / 2;
  const defaulted = !!review?.input.overdue || debtDefault(s.bank.finance, 1) || debtDefault(s.bank.finance, 2);
  const parentNeed = power.overhead + debt.parent.principal + debt.parent.interest + debt.parent.accrued;
  const parentShort = review ? unit(1 - review.capacity / Math.max(1, parentNeed)) : 0;
  const bankShort = unit(
    (debt.bank.principal + debt.bank.accrued - lastCash(s)) / Math.max(1, debt.bank.principal + debt.bank.accrued),
  );
  const formal = info.formal || !!review?.order;
  const condition = Math.max(Number(defaulted || formal || !!review?.insolvent), parentShort, bankShort);
  const signals = {
    credit: weakness('npa'),
    concentration: weakness('concentration'),
    funding: (weakness('wholesale') + weakness('uninsured') + weakness('coverage') + weakness('ltd')) / 4,
    volatility: unit(power.volatility / r.volatilityRoa),
    condition,
    marks: unit(-(capital.aoci + htm) / Math.max(1, book - capital.aoci)),
    franchise,
    grade,
  };
  const costOfEquity = requiredReturn(r, treasuryYield(s.rates, r.treasuryMonths), last.assets / 100, signals);
  const retained = Math.max(0, power.earnings - power.ordinary);
  const room = cushion(c, s);
  const blocked =
    formal ||
    defaulted ||
    !!review?.liquidityShort ||
    !!review?.plan.bufferShort ||
    !!review?.plan.deficient ||
    !!review?.capital.missed.length ||
    !!review?.request ||
    !cap.wellCapitalized ||
    cap.maxPayoutShare < 1 ||
    room.internal < 0 ||
    room.regulatory < 0 ||
    !!condition ||
    !!info.liquidityBlocked;
  const first = history[0] ?? last;
  const funding = (last.deposits - first.deposits + retained - debt.bank.principal) / Math.max(1, last.assets);
  // Proportional RWA and asset growth. Hold present mix and targets. Never
  // substitute parent cash for the bank's earnings or borrow to fund growth.
  const target = s.settings.capitalTargets;
  const spare = (actual: number | null, floor: number) => (actual === null || !floor ? 1 : unit(actual / floor - 1));
  const capacity = Math.min(
    spare(cap.leverageRatio, target.leverage),
    spare(cap.riskWeightedAssets ? cap.cet1Ratio : null, target.cet1),
    spare(cap.riskWeightedAssets ? cap.totalRatio : null, target.total),
    review ? spare(review.capital.leverageRatio, target.leverage) : 1,
    review ? spare(review.capital.cet1Ratio, target.cet1) : 1,
    review ? spare(review.capital.totalRatio, target.total) : 1,
    unit(room.regulatory / Math.max(r.thin, cap.leverageRatio, cap.totalRatio, cap.cet1Ratio)),
  );
  const growth = growthRoom(retained, book, capacity, funding, blocked);
  const claim = {
    month: m,
    shares,
    assets,
    book,
    economic,
    earnings: power.earnings,
    coe: costOfEquity.coe,
    baseCost: costOfEquity.baseCost,
    growth,
    streak,
    months: history.length,
    failed: s.status === 'failed',
  };
  const result = fundamental(claim, peers, r);
  return {
    issuer,
    bankAssets: last.assets,
    claim,
    capital,
    power,
    debt,
    signals,
    grades,
    costOfEquity,
    funding: {
      cost,
      mix,
      fees,
      primary,
      depositQuality,
      wholesale: info.wholesale,
      uninsured: info.uninsured,
      coverage: info.coverage,
      npa: info.npa,
      concentration: info.concentration,
      parentNeed,
      parentShort,
      bankShort,
      formal,
      defaulted,
    },
    growth: { retained, capacity, funding, blocked, reinvestment: roundHalfAway(book * result.growth) },
    through: peers?.through ?? null,
    result,
  };
}
function lastCash(s: GameState) {
  return Math.max(0, s.summaries.at(-1)?.cash ?? 0);
}

export type Estimate = ReturnType<typeof estimate>;
type Appraisal = ReturnType<typeof appraisal>;
export function openingValuation() {
  return {
    history: [] as Estimate[],
    reports: [] as Comparison[],
    appraisals: [] as Appraisal[],
    window: [] as Observation[],
    streak: 0,
    prior: 0,
  };
}
export function closeValue(c: Catalog, s: GameState, m: number, group: Books | null, yearEnd: boolean, observeLoan?: LoanObserver) {
  const v = s.valuation;
  v.window.push(observation(c, s, m, group));
  if (v.window.length > Y) v.window.shift();
  if (yearEnd && v.window.length === Y) {
    // Consistency is per continuing share. Normalize to the founding
    // share count without changing the earnings bridge's actual cash.
    const founding=Number(s.bank.ledger.periods[0]?.closing[leafOf(c.chart,c.roles.commonStock)])/-fromDollars(c.config.newGame.share.par);
    const annual = v.window.reduce((a,b)=>a+(b.external?roundHalfAway(b.external*(founding*factor(s,b.month)/sharesAt(s,b.month))):0),0);
    v.streak = v.prior > 0 && annual > v.prior ? v.streak + 1 : 0;
    v.prior = annual;
  }
  const before = v.history.at(-1);
  const row = estimate(c, s, m, group, v.window, v.reports.at(-1) ?? null, v.streak, observeLoan);
  v.history.push(row);
  if (privateOwners(s.organization.listing) && (m + 1) % Y === 0) {
    v.appraisals.push(appraisal(m, row.issuer, row.result.value, row.claim.shares, c.config.valuation));
    if (row.result.reason === 'thin capital')
      s.alerts.push({
        kind: 'organization',
        month: m,
        severity: 'amber',
        policy: 'Private appraisal unavailable. ' + row.result.reason + '.',
      });
  }
  if (before && before.result.value !== null && row.result.reason === 'thin capital' && (m + 1) % Y !== 0)
    s.alerts.push({
      kind: 'organization',
      month: m,
      severity: 'amber',
      policy: 'Fundamental estimate unavailable. ' + row.result.reason + '.',
    });
}
export function compactValuation(s: GameState) {
  const v = s.valuation;
  return { ...v, history: v.history.slice(-1), reports: v.reports.slice(-1), appraisals: v.appraisals.slice(-1) };
}
export function snapshot(s: GameState) {
  const v = s.valuation;
  const current = v.history.at(-1) ?? null;
  const last = v.appraisals.at(-1) ?? null;
  const age = last && current ? current.claim.month - last.month : null;
  return { current, last, age, stale: age !== null && (age > 0 || !!current?.claim.failed) };
}
export function valuationView(c: Catalog, s: GameState) {
  return structuredClone({
    ...snapshot(s),
    ...s.valuation,
    assumptions: c.config.valuation,
    basis: 'Issuer common. Cents. Static rates and current mix. No transaction price or assumed raise.',
    comparison:
      'Lagged bank filing proxies in dollars. No public quotes or AI parent/common registers. Top-five fee removal is a sensitivity only.',
  });
}
