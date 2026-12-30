import {debtDefault} from './terms';
import { propertyCarried } from '../bank/workouts';
import { ENFORCEMENT_ACTIONS, ratingCommand, ratings as r, type RatingCommand } from '@denovo/config';
import { credit, debit, periodRecord, post } from '../accounting/ledger';
import { incomeTotals } from '../accounting/selectors';
import type { Catalog } from '../bank/catalog';
import { limitsBreached, liquidityMeasures } from '../bank/liquidity';
import { playerRunTraits } from '../bank/runs';
import { fromDollars, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR as YEAR } from '../core/time';
import type { ValidationResult } from '../game/decisions';
import { decisionsOf } from '../game/month/parts';
import { releaseBenefit } from '../game/reporting';
import { fundingStandingOf } from '../game/sales';
import type { GameState } from '../game/state';
import { listingBill } from './access';
import { monthInterest } from './instrument-books';
import { parentCosts } from './operations';
import {
  band,
  confidence,
  DEFAULT,
  indications,
  investmentGrade,
  ratio,
  review,
  scorecard,
  setback,
  type Card,
  type Inputs,
} from './scorecard';

type Entity = 1 | 2;
type Publication = ReturnType<typeof review> & { month: number; through: number; card: Card; previous: number };
type Event = { month: number; action: 'request' | 'withdraw' | 'fee'; cents: number };
export interface Coverage {
  since: number | null;
  withdrawal: number | null;
  events: Event[];
  pending: { through: number; card: Card } | null;
  history: Publication[];
  shock: number;
  shockAt: number;
  lostAt: number;
}
const fresh = (): Coverage => ({
  since: null,
  withdrawal: null,
  events: [],
  pending: null,
  history: [],
  shock: 0,
  shockAt: -1,
  lostAt: -1,
});
export const openingRatings = () => ({ bank: fresh(), parent: fresh(), core: [] as number[] });
const file = (s: GameState, id: Entity) => (id === 1 ? s.ratings.bank : s.ratings.parent);
export const annualFee = fromDollars(r.fee);
function current(c: Coverage) {
  const last = c.history.at(-1);
  return c.since !== null && last && last.month >= c.since ? last : null;
}
export function requestRating(s: GameState, cmd: RatingCommand): ValidationResult | null {
  const no: ValidationResult = { ok: false, issues: [{ control: 'rating', code: 'notAllowed' }] };
  if (!ratingCommand.safeParse(cmd).success || s.status !== 'active' || (cmd.entity === 2 && !s.organization.parent)) return no;
  const c = file(s, cmd.entity);
  const month = s.meta.monthIndex;
  if (c.withdrawal !== null || (c.since === null) !== (cmd.action === 'request') || c.events.at(-1)?.month === month) return no;
  // Explicit service authorization, never delegated. No fee or grade at submission.
  const next = { ...c, events: [...c.events, { month, action: cmd.action, cents: 0 }] };
  if (cmd.action === 'request') next.since = month;
  else next.withdrawal = month;
  s.ratings = { ...s.ratings, [cmd.entity === 1 ? 'bank' : 'parent']: next };
  return null;
}

// The parent passes this bill to the ordinary expense queue. The bank uses
// its open ledger and the existing same-month funding waterfall.
export function feeDue(s: GameState, id: Entity, month: number) {
  const c = file(s, id);
  const last = c.events.at(-1);
  return c.since !== null &&
    c.withdrawal === null &&
    (month - c.since) % YEAR === 0 &&
    !(last?.month === month && last.action === 'fee')
    ? annualFee
    : 0;
}
/** The holding company's own bills of the coming month, or of a later one as they are known now: its running costs, those of a listing it has or has signed for, and its rating's yearly fee. */
export const ownerBills = (c: Catalog, s: GameState, month: number = s.meta.monthIndex) =>
  parentCosts(c, month, false, feeDue(s, 2, month)).reduce((n, x) => n + x.amount, 0) + listingBill(c, s, month);
/** The same with what its debts cost it in the month, and what of them comes due. */
export const ownerDue = (c: Catalog, s: GameState, month: number) =>
  s.bank.finance.issues.reduce((n, i) => n + (i.terms.entity !== 2 || i.terms.kind === 'preferred' || i.retired !== null || i.start >= month ? 0 : monthInterest(c, i) + (i.maturity === month ? i.par : 0)), ownerBills(c, s, month));
export function bill(catalog: Catalog, s: GameState, id: Entity, month: number) {
  const c = file(s, id);
  const last = c.events.at(-1);
  if (last?.month === month && last.action !== 'fee')
    s.changes.push({
      month,
      area: 'corporate',
      mode: 'manual',
      kind: 'action',
      control: 'rating.' + id,
      to: last.action,
      unit: 'text',
    });
  if (!feeDue(s, id, month)) return 0;
  c.events.push({ month, action: 'fee', cents: annualFee });
  if (id === 1) {
    const account = catalog.config.opex.lines.find((l) => l.id === 'professional')?.account;
    if (!account) throw Error('Missing rating fee account');
    post(catalog.chart, s.bank.ledger, {
      period: month,
      phase: 'corporate',
      source: 'rating.fee',
      lines: [debit(account, annualFee), credit(catalog.roles.cash, annualFee)],
    });
  }
  return annualFee;
}
export function environment(catalog: Catalog, s: GameState) {
  const { index } = catalog.macro.layout;
  const value = (at: number | undefined) => (s.macro && at !== undefined ? (s.macro.values[at] as number) : null);
  return { stress: value(index.bankStress) ?? 0, cycle: value(index.outputGap) };
}
export function bankInputs(catalog: Catalog, s: GameState, valuation = false): Inputs & {liquidityBlocked?:boolean} {
  const rows = s.summaries.slice(-YEAR);
  const last = rows.at(-1);
  const { bank, ratings } = s;
  const cap = bank.capital;
  if (!last || !cap) throw Error('No completed rating period');
  const closing = new Float64Array(catalog.loans.length);
  const liquidity = liquidityMeasures(catalog, bank, s.rates, fundingStandingOf(catalog, s), decisionsOf(s).waterfall, false, undefined, closing);
  const mix = new Map<string, number>();
  catalog.loans.forEach((p, i) => {
    const value = Number(closing[i]);
    if (value > 0) mix.set(p.family, (mix.get(p.family) ?? 0) + value);
  });
  const risk = cap.riskWeightedAssets > 0;
  const property = propertyCarried(bank.loans.workouts);
  return {
    ...(valuation ? {liquidityBlocked:limitsBreached(liquidity,decisionsOf(s).liquidityLimits).some(Boolean)} : {}),
    assets: last.totalAssets / 100,
    leverage: last.leverageRatio,
    allIn: cap.tangibleEquityAllInRatio,
    cet1: risk ? last.cet1Ratio : null,
    total: risk ? last.totalRatio : null,
    npa: ratio(s.governance.late * last.loans + property, last.loans + property),
    nco: ratio(
      YEAR * rows.reduce((n, row) => n + row.netChargeOffs, 0),
      rows.reduce((n, row) => n + row.loans, 0),
    ),
    concentration: ratio(Math.max(0, ...mix.values()), last.loans),
    roa: ratio(
      YEAR * ratings.core.reduce((n, v) => n + v, 0),
      rows.reduce((n, row) => n + row.totalAssets, 0),
    ),
    months: rows.length,
    profitable: ratio(ratings.core.filter((v) => v > 0).length, ratings.core.length),
    ltd: ratio(last.loans, last.deposits),
    wholesale: liquidity.wholesaleShare,
    uninsured: last.deposits ? playerRunTraits(catalog, bank, 0).uninsuredShare : null,
    coverage: liquidity.liquidityCoverage,
    counties: s.franchise?.branches.filter((n) => n > 0).length ?? 1,
    businesses: mix.size,
    formal: s.enforcement.action >= ENFORCEMENT_ACTIONS.indexOf('formal'),
    failed: s.status === 'failed'||debtDefault(s.bank.finance,1),
    ...environment(catalog, s),
  };
}
function groupInputs(catalog: Catalog, s: GameState, input: Inputs, month: number): Inputs {
  const parent = s.organization.parent?.review;
  if (!parent) throw Error('Missing parent close');
  const c = parent.capital;
  const burn = s.bank.finance.issues.reduce((v,i)=>v+(i.terms.entity===2&&i.terms.kind!=='preferred'?i.coupon*i.par:0),0)+YEAR * parentCosts(catalog, month, false).reduce((n, l) => n + l.amount, 0) + YEAR*(s.access.at(-1)?.recurring??0) + annualFee;
  return {
    ...input,
    assets: c.totalAssets / 100,
    cet1: c.cet1Ratio,
    total: c.totalRatio,
    leverage: c.leverageRatio,
    allIn: Math.min(input.allIn ?? 1, c.tangibleEquityRatio ?? 0),
    coverage: parent.input.lcr ?? input.coverage,
    months: Math.min(input.months, month - (s.organization.entities[1]?.since ?? month) + 1),
    parent: {
      cashYears: parent.capacity / burn,
      unpaid: parent.input.unpaid,
      overdue: parent.input.overdue,
      supportGap: !!parent.request && parent.capacity < parent.request.amount,
      order: parent.order,
    },
  };
}
function publish(s: GameState, id: Entity, month: number, through: number, card: Card) {
  const c = file(s, id);
  const old = current(c);
  const previous = old?.grade ?? 0;
  const result = review(previous, old?.outlook === 'positive', card.target, card.input.stress);
  const { grade, watch, outlook } = result;
  c.history.push({ ...result, month, through, card, previous });
  const hit = setback(previous, grade);
  if (hit) {
    c.shock = Math.max(hit, c.shock * Math.max(0, 1 - (month - c.shockAt) / r.shockMonths));
    c.shockAt = month;
  }
  if (investmentGrade(previous) && !investmentGrade(grade)) c.lostAt = month;
  if (previous !== grade || old?.watch !== watch || old.outlook !== outlook)
    s.alerts.push({
      month,
      kind: 'organization',
      severity: watch ? 'red' : 'amber',
      policy:
        r.agency +
        ' ' +
        (id === 1 ? 'bank' : 'parent') +
        ' ' +
        band(previous)[0] +
        ' to ' +
        band(grade)[0] +
        ', ' +
        outlook +
        (watch ? ', on watch' : ''),
    });
}
export function information(catalog: Catalog, s: GameState, month: number, quarter: boolean) {
  const last = s.summaries.at(-1);
  if (!last) throw Error('Missing completed close');
  const gains = incomeTotals(catalog.chart, periodRecord(s.bank.ledger, month).activity).securitiesGains;
  const core = s.ratings.core;
  core.push(
    last.netIncome - releaseBenefit(s.governance.reserved, s.bank.tax) - roundHalfAway(Math.max(0, gains) * (1 - last.taxRate)),
  );
  if (core.length > YEAR) core.shift();
  let facts: Inputs | undefined;
  for (const id of [1, 2] as const) {
    const c = file(s, id);
    if (c.since === null) continue;
    const old = current(c);
    const defaulted = debtDefault(s.bank.finance,id) || s.status === 'failed' || (id === 2 && s.organization.parent?.review?.input.overdue);
    const publicOrder =
      s.enforcement.action >= ENFORCEMENT_ACTIONS.indexOf('formal') || (id === 2 && s.organization.parent?.review?.order);
    if (c.withdrawal === month) {
      if (investmentGrade(old?.grade ?? 0)) c.lostAt = month;
      c.withdrawal = c.since = c.pending = null;
      s.alerts.push({
        month,
        kind: 'organization',
        severity: 'amber',
        policy: r.agency + ' withdrew ' + (id === 1 ? 'bank' : 'parent') + ' coverage.',
      });
    } else {
      // Default is public immediately. Ordinary quarterly numbers wait one
      // reporting month. An intervening public action overrides a stale file.
      if (defaulted) {
        const input = (facts ??= bankInputs(catalog, s));
        if (old?.grade !== DEFAULT)
          publish(s, id, month, month, scorecard(id === 1 ? input : groupInputs(catalog, s, input, month)));
        c.pending = null;
      } else if (c.pending) {
        const { through, card } = c.pending;
        publish(s, id, month, through, publicOrder ? scorecard({ ...card.input, formal: true }) : card);
        c.pending = null;
      }
      if (quarter && !defaulted) {
        const input = (facts ??= bankInputs(catalog, s));
        c.pending = { through: month, card: scorecard(id === 1 ? input : groupInputs(catalog, s, input, month)) };
      }
    }
    if (id === 1) s.bank.borrowings.grade = current(c)?.grade ?? 0;
  }
}
export function bankConfidence(s: GameState, month: number) {
  const c = s.ratings.bank;
  return confidence(current(c)?.grade ?? 0, c.shock, month - c.shockAt, s.runs.player.reported[1] as number);
}
export function projection(s: GameState) {
  function row(c: Coverage) {
    const p = current(c);
    return {
      since: c.since,
      grade: band(p?.grade)[0],
      outlook: p?.outlook ?? null,
      watch: p?.watch ?? false,
      through: p?.through ?? null,
      published: p?.month ?? null,
      fee: c.events.at(-1)?.action === 'fee' ? c.events.at(-1)?.month : null,
    };
  }
  return { bank: row(s.ratings.bank), parent: s.organization.parent ? row(s.ratings.parent) : null };
}
export function ratingView(catalog: Catalog, s: GameState) {
  // A private comparison uses the last completed accounts available to
  // this issuer. It gives no access to public mandates or pricing.
  const month = s.summaries.at(-1)?.month;
  const input = month === undefined ? null : bankInputs(catalog, s);
  function row(c: Coverage, parent: boolean) {
    const p = current(c);
    const comparison =
      !p && input && month !== undefined ? scorecard(parent ? groupInputs(catalog, s, input, month) : input) : null;
    const history = c.history;
    return structuredClone({
      ...c,
      pending: c.pending?.through ?? null,
      current: p,
      privateComparison: comparison ? { through: month, grade: band(comparison.target)[0] } : null,
      pricing: indications(p?.grade ?? 0, parent, comparison?.target),
      movement:
        p && p.previous
          ? Object.entries(p.card.factors).map(([key, value]) => ({
              factor: key,
              delta: value - (history.at(-2)?.card.factors[key as keyof Card['factors']] ?? value),
            }))
          : [],
    });
  }
  return {
    agency: r.agency,
    annualFee,
    bank: { ...row(s.ratings.bank, false), subsidiary: !!s.organization.parent },
    parent: s.organization.parent ? row(s.ratings.parent, true) : null,
  };
}
export function compactRatings(s: GameState) {
  const trim = (c: Coverage) => ({ ...c, events: c.events.slice(-2), history: c.history.slice(-1) });
  return { ...s.ratings, bank: trim(s.ratings.bank), parent: trim(s.ratings.parent) };
}
