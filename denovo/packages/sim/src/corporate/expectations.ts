/** The only entry from the earnings books is publish(), in the month
 * AFTER close. Research sees this frozen statement and public factors. */
import { disclosureCommand, measures, type DisclosureCommand, type Ranges, type TradingRules } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { MONTHS_PER_QUARTER as Q, MONTHS_PER_YEAR as Y, type Calendar } from '../core/time';
import type { ValidationResult } from '../game/decisions';
import type { GameState } from '../game/state';
import { deliberate, type Minute } from '../governance/consent';
import { privateOwners } from './access';
import { roundHalfAway } from '../core/money';
import { incomeTotals } from '../accounting/selectors';
import { periodRecord } from '../accounting/ledger';
import { scale, adjustedShares } from './register';
import { unit } from './scorecard';
import { bound } from './exchange';

export interface Instruction {
  month: number;
  command: DisclosureCommand;
}
type Metric = (typeof measures)[number];
type Numbers = Record<Metric, number | null>;
type Rules = TradingRules['research'];
export function disclose(
  c: Catalog,
  s: GameState,
  calendar: Calendar,
  raw: DisclosureCommand,
): ValidationResult | null {
  const no: ValidationResult = { ok: false, issues: [{ control: 'disclosure', code: 'notAllowed' }] };
  const parsed = disclosureCommand.safeParse(raw);
  const m = s.meta.monthIndex,
    b = s.trading,
    r = c.config.trading.research;
  if (
    !parsed.success ||
    parsed.data.issuer !== s.organization.issuer ||
    privateOwners(s.organization.listing) ||
    s.status !== 'active'
  )
    return no;
  const t = parsed.data;
  if (t.action === 'respond') {
    const campaign = b.campaigns.at(-1);
    if (
      !campaign ||
      t.campaign !== campaign.month ||
      campaign.until < m ||
      b.instructions.some((x) => x.command.action === 'respond' && x.command.campaign === t.campaign)
    )
      return no;
  } else {
    const last = b.instructions.findLast((x) => 'year' in x.command && x.command.year === t.year);
    if (t.year !== calendar.year(m) || last?.month === m || last?.command.action === 'withdraw') return no;
    if (t.action === 'issue' ? last || calendar.monthOfYear(m) > r.lastIssue : !last) return no;
    if (
      t.action === 'revise' &&
      (!last ||
        m - last.month < r.cooldown ||
        calendar.monthOfYear(m) > r.lastRevision ||
        !('ranges' in last.command) ||
        measures.some((k) => !!('ranges' in last.command && last.command.ranges[k]) !== !!t.ranges[k]))
    )
      return no;
    if ('ranges' in t && measures.some((k) => k !== 'eps' && t.ranges[k] && m - calendar.monthOfYear(m) + 1 < Y))
      return no;
  }
  const proposal = {
    kind: t.action === 'respond' ? 'engagement' : 'disclosure',
    issuer: t.issuer,
    cost: 0,
    terms: JSON.stringify(t),
    ...(t.action === 'withdraw' ? { amount: 0 } : {}),
  } as const;
  const minute: Minute = { ...deliberate(c, s, proposal, true), effective: null, withdrawn: false };
  s.governance = { ...s.governance, minutes: [...s.governance.minutes, minute] };
  if (!minute.accepted) return no;
  minute.effective = m;
  s.trading = { ...b, instructions: [...b.instructions, { month: m, command: t }] };
  return null;
}
function growth(c: Catalog, s: GameState, through: number, length: number) {
  const level = (end: number) => {
    const point = s.summaries.find((x) => x.month === end);
    let nii = 0,
      expense = 0;
    for (let i = Math.max(0, end + 1 - length); i <= end; i++) {
      const x = incomeTotals(c.chart, periodRecord(s.bank.ledger, i).activity);
      nii += x.netInterestIncome;
      expense += x.noninterestExpense;
    }
    return { nii, expense, loans: point?.loans ?? 0, deposits: point?.deposits ?? 0 };
  };
  const now = level(through),
    base = through >= Y + length - 1 ? level(through - Y) : null;
  const change = (k: keyof typeof now) => (base && base[k] > 0 ? now[k] / base[k] - 1 : null);
  return { nii: change('nii'), expense: change('expense'), loans: change('loans'), deposits: change('deposits') };
}
export interface Estimate {
  through: number;
  formed: number;
  filing: number;
  eps: number;
  growth: ReturnType<typeof growth>;
  error: number;
  weight: number;
  count: number;
  peer: number | null;
  macro: number;
}
function actual(c: Catalog, s: GameState, m: number, length: number, prior: Estimate | null) {
  const rows = s.valuation.window.slice(-length);
  const sum = (k: 'reported' | 'preferred' | 'release' | 'gains') => rows.reduce((a, x) => a + x[k], 0);
  const weighted = rows.reduce((n, x) => n + adjustedShares(s, x.month, m), 0) / rows.length;
  const common = sum('reported') - sum('preferred'),
    eps = common / weighted;
  const exceptional =
    sum('release') +
    rows.reduce(
      (a, x) =>
        a + roundHalfAway(Math.max(0, x.gains) * (1 - (s.summaries.find((y) => y.month === x.month)?.taxRate ?? 0))),
      0,
    );
  const recurring = (common - exceptional) / weighted;
  const surprise = prior ? eps - prior.eps : null;
  return {
    months: rows.length,
    reported: sum('reported'),
    preferred: sum('preferred'),
    common,
    weighted,
    release: sum('release'),
    exceptional,
    eps,
    recurring,
    ...growth(c, s, m - 1, length),
    prior,
    surprise,
    coreSurprise: prior ? recurring - prior.eps : null,
  };
}
export function publish(c: Catalog, s: GameState, m: number, mo: number) {
  const v = s.valuation.history.at(-1);
  if (!v || !m || m % Q || v.claim.month !== m - 1) return null;
  // Lock at the last formation strictly before the quarter's final close.
  const snap = s.trading.rows.at(-2);
  const prior: { quarter: Estimate; annual: Estimate } | null =
    snap?.month === m - 2 && !snap.terminal ? rebased(snap.consensus, scale(s, snap.month, m)) : null;
  const quarter = actual(c, s, m, Q, prior?.quarter ?? null);
  const annual = mo === 1 ? actual(c, s, m, Y, prior?.annual ?? null) : null;
  const ytd = mo === 1 ? 0 : mo - 1;
  const elapsed = ytd ? s.valuation.window.slice(-ytd) : [];
  return {
    month: m,
    through: m - 1,
    issuer: v.issuer,
    quarter,
    annual,
    earned: elapsed.reduce((a, x) => a + x.reported - x.preferred, 0),
    shareMonths: elapsed.reduce((a, x) => a + adjustedShares(s, x.month, m), 0),
    ytd,
    sustainable: v.claim.earnings,
    book: v.claim.book,
    fundamental: v.result.price === null ? null : v.result.price / scale(s, m - 1, m),
    shares: v.claim.shares * scale(s, m - 1, m),
    trailing: v.power.recurring,
    months: v.power.months,
    streak: v.claim.streak,
  };
}
export type Release = NonNullable<ReturnType<typeof publish>>;
function accuracy(r: Rules, ranges: Ranges, results: Numbers) {
  return measures.flatMap((k) => {
    const limits = ranges[k],
      actual = results[k];
    if (!limits) return [];
    const [lo, hi] = limits;
    const inRange = actual !== null && actual >= lo && actual <= hi;
    const precision =
      actual === null
        ? 0
        : unit((r.width * Math.max(k === 'eps' ? r.epsilon : 1, Math.abs(actual))) / Math.max(Number.EPSILON, hi - lo));
    return [{ measure: k, lo, hi, actual, inRange, score: inRange ? precision : 0 }];
  });
}
export function credibility(
  r: Rules,
  instructions: Instruction[],
  prior: number,
  m: number,
  year: number,
  release: Release | null,
) {
  const scores = release?.annual
    ? instructions.flatMap((x) => {
        const cmd = x.command;
        if (!('ranges' in cmd) || cmd.year !== year - 1 || !release.annual) return [];
        return [{ issued: x.month, results: accuracy(r, cmd.ranges, release.annual) }];
      })
    : [];
  const results = scores.flatMap((x) => x.results);
  const mean = results.reduce((a, x) => a + x.score, 0) / Math.max(1, results.length);
  const current = instructions.find((x) => x.month === m && 'year' in x.command)?.command;
  const adjustment = current?.action === 'withdraw' ? r.withdraw : current?.action === 'revise' ? r.revision : 0;
  const trust = unit(prior + (results.length ? r.score * (mean - prior) : 0) - adjustment);
  return { scores, trust, adjustment };
}
export function estimates(
  r: Rules,
  released: Release,
  previous: Release | undefined,
  m: number,
  mo: number,
  count: number,
  shares: number,
  trust: number,
  ranges: Ranges | undefined,
  macro: number,
  peer: number | null,
) {
  const { quarter: q, sustainable, months, trailing, earned, shareMonths, ytd } = released;
  const driver = bound(r.macro * macro + r.peer * (peer ?? 0), r.limit);
  const base = (sustainable * (1 - r.trend) + ((trailing * Y) / months) * r.trend) / shares;
  const run = base + Math.abs(base) * driver;
  const remaining = Y - ytd;
  const unguided = ((earned + (run * shares * remaining) / Y) * Y) / (shareMonths + shares * remaining);
  const mid = (k: Metric) => {
    const x = ranges?.[k];
    return x ? (x[0] + x[1]) / 2 : null;
  };
  const anchor = r.weight * trust;
  function blend(k: Metric, x: number | null) {
    const guide = mid(k),
      band = ranges?.[k];
    if (!band || guide === null || x === null) return x;
    const scale = k === 'eps' ? Math.max(r.epsilon, Math.abs(x)) : 1;
    const precision = unit((r.width * scale) / Math.max(Number.EPSILON, band[1] - band[0]));
    return x + anchor * precision * bound(guide - x, r.limit * scale);
  }
  const trend = (k: Exclude<Metric, 'eps'>) => {
    const current = q[k],
      prior = previous?.quarter[k] ?? current;
    return current === null ? null : bound(current + r.trend * (current - (prior ?? current)) + driver, r.limit);
  };
  const growth = { nii: trend('nii'), expense: trend('expense'), loans: trend('loans'), deposits: trend('deposits') };
  const outlook = {
    nii: blend('nii', growth.nii),
    expense: blend('expense', growth.expense),
    loans: blend('loans', growth.loans),
    deposits: blend('deposits', growth.deposits),
  };
  const difference = (k: keyof typeof growth) => (outlook[k] ?? 0) - (growth[k] ?? 0);
  const mix = difference('nii') - difference('expense') + r.trend * (difference('loans') + difference('deposits'));
  const annual = blend('eps', unguided + Math.abs(unguided) * bound(mix, r.limit)) ?? unguided;
  const quarterly = (run * Q) / Y + ((annual - unguided) * Q) / remaining;
  const error = (x: number) => (Math.max(r.epsilon, Math.abs(x)) * r.uncertainty * (2 - trust)) / Math.sqrt(count);
  const common = { formed: m, filing: released.through, count, peer, macro, weight: ranges ? anchor : 0 };
  return {
    quarter: {
      ...common,
      through: m + ((Q - (mo % Q)) % Q),
      eps: quarterly,
      growth: {
        ...outlook,
        nii: outlook.nii === null ? null : bound(outlook.nii + (driver * Q) / Y, r.limit),
        expense: outlook.expense === null ? null : bound(outlook.expense - (driver * Q) / Y, r.limit),
      },
      error: error(quarterly),
    },
    annual: { ...common, through: m + Y - mo, eps: annual, growth: outlook, error: error(annual) },
    unguided,
  };
}
export interface Consensus {
  quarter: Estimate;
  annual: Estimate;
  unguided: number;
}

export function rebased(x: Consensus | null, f: number): Consensus | null {
  if (!x || f === 1) return x;
  const adjust = (e: Estimate) => ({ ...e, eps: e.eps / f, error: e.error / f });
  return { quarter: adjust(x.quarter), annual: adjust(x.annual), unguided: x.unguided / f };
}
export function adjustedInstructions(s: GameState, m: number): Instruction[] {
  return s.trading.instructions.map((x) => {
    const cmd = x.command;
    if (!('ranges' in cmd) || !cmd.ranges.eps) return x;
    const f = scale(s, x.month - 1, m);
    return {
      ...x,
      command: { ...cmd, ranges: { ...cmd.ranges, eps: [cmd.ranges.eps[0] / f, cmd.ranges.eps[1] / f] } },
    };
  });
}
