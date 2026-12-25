/** 17 §4. Each test constrains a nested prefix of oldest losses on ONE
 * return. Later losses remain usable. YTD estimates can unwind until December. */
import type { TaxState } from './tax';
import type { Catalog } from './catalog';
import { createCalendar } from '../core/time';
import { monthIndex } from '../core/ids';
import { roundHalfAway } from '../core/money';
import { restrictCredits, type CreditLimit } from './tax-credits';

type Pool = { carry: number; opening: number; deficit: number; priorUse: number; used: number };
export type Limit = {
  month: number;
  value: number;
  annual: number;
  available: number;
  reserve: number;
  blocked: number;
  federal: Pool;
  state: Pool;
  /** Federal credits held at the change, where the return has any (§383). They use what is left of the federal room after losses. */
  credits?: CreditLimit;
};
export function restrict(c: Catalog, t: TaxState, m: number, value: number) {
  const annual = roundHalfAway(value * c.config.common.taxExemptRate);
  const calendar = createCalendar(c.config.game.startDate);
  const months = 13 - calendar.monthOfYear(monthIndex(m));
  const pool = (opening: number, loss: number, ytd: number) => {
    const deficit = Math.max(0, -ytd);
    return { carry: 0, opening, deficit, priorUse: opening + deficit - loss, used: 0 };
  };
  const limit = {
    month: m,
    value,
    annual,
    available: roundHalfAway((annual * months) / 12),
    reserve: t.allowanceForLoansAtLastStep,
    blocked: t.limits?.at(-1)?.blocked ?? 0,
    federal: pool(t.nolAtYearStart, t.nol, t.ytdTaxableIncome),
    state: pool(t.stateNolAtYearStart, t.stateNol, t.stateYtdTaxableIncome),
    ...(t.credits ? { credits: restrictCredits(t.credits.rows, calendar.year(monthIndex(m))) } : {}),
  };
  (t.limits ??= []).push(limit);
  return structuredClone(limit);
}
/** Net reductions in the pre-change reserve proxy recognized built-in
 * losses. Defer excess deductions, releasing them ahead of NOLs in later
 * years. A dollar subject to two limits consumes both, never two deductions. */
export function builtIn(t: TaxState, m: number, recognition: number, drop: number) {
  if (!t.limits) return 0;
  const prior = t.limits.at(-1)?.blocked ?? 0;
  let previous = 0,
    pending = 0;
  for (const [i, l] of t.limits.entries()) {
    if (m - l.month >= recognition) l.reserve = 0;
    const amount = Math.min(l.reserve, Math.max(0, drop));
    l.reserve -= amount;
    const total = l.blocked + amount;
    const affected = t.limits.slice(i);
    const release = Math.min(total - previous, ...affected.map((x) => x.available));
    for (const x of affected) x.available -= release;
    pending += total - previous - release;
    previous = total;
    l.blocked = pending;
  }
  return pending - prior;
}
export function usage(limits: Limit[], key: 'federal' | 'state', opening: number, wanted: number) {
  let restricted = 0,
    used = 0;
  for (const [i, l] of limits.entries()) {
    const p = l[key];
    const available = Math.max(
      0,
      Math.min(...limits.slice(i).map((x) => x.available + x[key].carry + x[key].priorUse)) - used,
    );
    used += Math.min(available, Math.max(0, wanted - used), p.opening - restricted);
    p.used = used;
    restricted = p.opening;
  }
  return Math.min(wanted, used + opening - restricted);
}
export function roll(t: Pick<TaxState, 'limits' | 'ytdTaxableIncome' | 'stateYtdTaxableIncome'>) {
  const minimum = { federal: 0, state: 0 };
  for (const l of t.limits ?? []) {
    // Both jurisdictions follow the same ownership test, with independent
    // tax bases and unused room.
    for (const key of ['federal', 'state'] as const) {
      const p = l[key],
        ytd = key === 'federal' ? t.ytdTaxableIncome : t.stateYtdTaxableIncome;
      p.opening += Math.min(p.deficit, Math.max(0, -ytd)) - p.used;
      // Earlier restricted loss is also pre-change at every later test,
      // even if the YTD deficit at the second test was smaller.
      minimum[key] = p.opening = Math.max(p.opening, minimum[key]);
      p.carry = Math.max(0, p.carry + l.available - Math.max(0, p.used - p.priorUse));
      p.used = p.priorUse = p.deficit = 0;
    }
    // What credits used of the year's room is not carried on.
    if (l.credits) {
      l.federal.carry = Math.max(0, l.federal.carry - (l.credits.spent ?? 0));
      l.credits = { ...l.credits, held: l.credits.rest, prior: 0, used: 0, spent: 0 };
    }
    l.available = l.annual;
  }
}
