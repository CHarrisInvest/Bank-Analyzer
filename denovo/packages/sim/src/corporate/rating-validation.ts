import { ratings as r } from '@denovo/config';
import { openPeriod } from '../accounting/ledger';
import { MONTHS_PER_QUARTER as Q, MONTHS_PER_YEAR as YEAR } from '../core/time';
import type { GameState } from '../game/state';
import { annualFee, type Coverage } from './ratings';
import { DEFAULT, investmentGrade, review, scorecard, setback, type Card } from './scorecard';

function validCard(card: Card) {
  return (
    card &&
    Object.values(card.input).every((v) => v === null || typeof v === 'boolean' || typeof v === 'object' || Number.isFinite(v)) &&
    JSON.stringify(card) === JSON.stringify(scorecard(card.input))
  );
}

// Reconstruct the mandate, anniversary invoices and public transitions on
// full load. A worker carries only the most recent review and fee events.
function valid(c: Coverage, next: number, formed: number, short: boolean) {
  if (!c || !Array.isArray(c.events) || !Array.isArray(c.history)) return false;
  const date = (m: number) => Number.isInteger(m) && m >= formed && m <= next;
  if ((c.since !== null && !date(c.since)) || (c.withdrawal !== null && (c.withdrawal !== next || c.since === null)))
    return false;
  if (!(c.shock >= 0 && c.shock <= 1) || ![c.lostAt, c.shockAt].every((m) => Number.isInteger(m) && m >= -1 && m < next))
    return false;
  if (c.pending && (c.pending.through !== next - 1 || next % Q !== 0 || !validCard(c.pending.card) || c.since === null))
    return false;
  const last = c.history.at(-1);
  if (last && (last.month >= next || !r.scale[last.grade] || last.grade === 0 || !validCard(last.card))) return false;
  if (short) return true;
  let since: number | null = null;
  let cursor = 0,
    prior: typeof last;
  let previousMonth = -1;
  let shockAt = -1,
    shock = 0,
    lostAt = -1;
  for (let m = formed; m <= next; m++) {
    let e = c.events[cursor];
    if (e && e.month === m && e.action !== 'fee') {
      if (e.cents !== 0 || (e.action !== 'request' && e.action !== 'withdraw') || (e.action === 'request') !== (since === null))
        return false;
      if (e.action === 'request') since = m;
      else if (m < next) since = null;
      else if (c.withdrawal !== m) return false;
      e = c.events[++cursor];
    }
    if (m < next && since !== null && (m - since) % YEAR === 0) {
      if (e?.month !== m || e.action !== 'fee' || e.cents !== annualFee) return false;
      cursor++;
    }
  }
  if (cursor !== c.events.length || since !== c.since || (c.withdrawal !== null && c.events.at(-1)?.action !== 'withdraw'))
    return false;
  for (const p of c.history) {
    if (!date(p.month) || p.month <= previousMonth || !validCard(p.card)) return false;
    const start = c.events.findLast((e) => e.month <= p.month && e.action !== 'fee');
    if (start?.action !== 'request' || start.month > p.through) return false;
    if (p.card.target === DEFAULT ? p.through !== p.month : p.through !== p.month - 1 || p.month % Q !== 0) return false;
    const old = prior && prior.month >= start.month ? prior : undefined;
    const step = review(old?.grade ?? 0, old?.outlook === 'positive', p.card.target, p.card.input.stress);
    if (p.previous !== (old?.grade ?? 0) || p.grade !== step.grade || p.watch !== step.watch || p.outlook !== step.outlook)
      return false;
    const hit = setback(p.previous, p.grade);
    if (hit) {
      shock = Math.max(hit, shock * Math.max(0, 1 - (p.month - shockAt) / r.shockMonths));
      shockAt = p.month;
    }
    if (investmentGrade(p.previous) && !investmentGrade(p.grade)) lostAt = p.month;
    previousMonth = p.month;
    prior = p;
  }
  for (const e of c.events)
    if (e.action === 'withdraw' && e.month < next) {
      const request = c.events.findLast((x) => x.action === 'request' && x.month < e.month);
      const active = c.history.findLast((x) => x.month < e.month);
      if (active && request && active.month >= request.month && investmentGrade(active.grade)) lostAt = Math.max(lostAt, e.month);
    }
  return lostAt === c.lostAt && shockAt === c.shockAt && shock === c.shock;
}

export function ratingProblem(s: GameState, short = false) {
  const problem = 'Invalid credit rating record';
  const next = openPeriod(s.bank.ledger);
  const files = s.ratings;
  if (
    !files ||
    !Array.isArray(files.core) ||
    files.core.length !== Math.min(YEAR, next) ||
    !files.core.every(Number.isSafeInteger) ||
    !valid(files.bank, next, 0, short) ||
    !valid(files.parent, next, (s.organization.entities[1]?.since ?? next) + 1, short)
  )
    return problem;
  const last = files.bank.history.at(-1);
  if ((s.bank.borrowings.grade ?? 0) !== (last && files.bank.since !== null && last.month >= files.bank.since ? last.grade : 0))
    return problem;
  if (s.industry) {
    const n = s.industry.closed.length;
    const f = s.industry.agency;
    if (
      !f ||
      ![f.grade, f.signal, f.target, f.age, f.lost].every((a) => a instanceof Uint8Array && a.length === n) ||
      !(f.shock instanceof Float32Array) ||
      f.shock.length !== n ||
      !Number.isFinite(f.stress) ||
      !Array.isArray(f.history) ||
      f.history.length !== 1 + Math.max(0, Math.floor((next - 1) / Q))
    )
      return problem;
    const current = f.history.at(-1);
    if (!current) return problem;
    for (let i = 0; i < n; i++) {
      if (
        f.grade[i] !== current.grade[i] ||
        f.signal[i] !== current.signal[i] ||
        (f.grade[i] as number) > DEFAULT ||
        (f.target[i] as number) > DEFAULT ||
        (f.signal[i] as number) > 3 ||
        (f.lost[i] as number) > 1 ||
        !(Number(f.shock[i]) >= 0 && Number(f.shock[i]) <= 1)
      )
        return problem;
    }
    if (
      !short &&
      f.history.some(
        (h, i) =>
          h.month !== (i === 0 ? -1 : i * Q) ||
          !(h.grade instanceof Uint8Array) ||
          h.grade.length !== n ||
          !(h.signal instanceof Uint8Array) ||
          h.signal.length !== n ||
          h.grade.some((v) => v > DEFAULT) ||
          h.signal.some((v) => v > 3),
      )
    )
      return problem;
  }
  return null;
}
