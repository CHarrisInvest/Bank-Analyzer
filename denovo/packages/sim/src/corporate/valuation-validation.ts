import {privateOwners} from './access';
import { sharesAt } from './register';
import type { Catalog } from '../bank/catalog';
import { openPeriod } from '../accounting/ledger';
import type { GameState } from '../game/state';
import { MONTHS_PER_YEAR as Y, MONTHS_PER_QUARTER as Q } from '../core/time';
import { fundamental, appraisal } from './fundamental';
import { requiredReturn } from './valuation';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Reconcile the current estimate every close and the archive on recovery.
 * The worker keeps one comparison, one valuation, one appraisal and a year of inputs. */
export function valuationProblem(c: Catalog, s: GameState, packet = false, tick = false) {
  const r = c.config.valuation;
  const v = s.valuation,
    next = openPeriod(s.bank.ledger);
  const count = (n: number) => (packet ? Math.min(1, n) : n);
  const bad = 'Invalid private valuation record';
  if (
    !v ||
    !Array.isArray(v.history) ||
    !Array.isArray(v.reports) ||
    !Array.isArray(v.window) ||
    !Array.isArray(v.appraisals) ||
    v.history.length !== count(next) ||
    v.window.length !== Math.min(next, Y) ||
    (!packet ? v.appraisals.length !== Math.floor(next / Y)-s.access.filter(x=>(x.month+1)%Y===0&&!privateOwners(x.listing)).length : v.appraisals.length>1) ||
    !Number.isSafeInteger(v.streak) ||
    v.streak < 0 ||
    !Number.isSafeInteger(v.prior) ||
    v.prior < 0
  )
    return bad;
  // A full forecastState copy drops the industry but keeps observations
  // already published. Only a projection packet trims them to the last one.
  const quarters = Math.max(0, Math.floor((next - 1) / Q));
  if ((s.industry || v.reports.length) && v.reports.length !== count(quarters)) return bad;
  for (const [i, w] of v.window.entries()) {
    if (!w || w.month !== next - v.window.length + i || !Object.values(w).every(Number.isSafeInteger)) return bad;
  }
  for (let i = tick ? Math.max(0, v.reports.length - 1) : 0; i < v.reports.length; i++) {
    const p = v.reports[i];
    if (
      !p ||
      p.published !== p.through + 1 ||
      p.published !== (packet ? quarters : i + 1) * Q ||
      p.published >= next ||
      p.selected.length !== Math.min(r.peerCount, p.count) ||
      p.usable > p.selected.length ||
      new Set(p.selected.map((x) => x.bank)).size !== p.selected.length
    )
      return bad;
  }
  for (let i = tick ? Math.max(0, v.history.length - 1) : 0; i < v.history.length; i++) {
    const row = v.history[i];
    if (!row) return bad;
    const { claim: x, power, capital, debt, costOfEquity: cost, signals } = row;
    const m = packet ? next - 1 : i;
    const entity = s.organization.entities[1];
    const issuer = entity && entity.since <= m ? 2 : 1;
    const file = packet ? v.reports.at(-1) : v.reports[Math.floor(m / Q) - 1];
    if (
      !x ||
      x.month !== m ||
      row.issuer !== issuer ||
      x.shares !== sharesAt(s,m) ||
      x.months !== Math.min(m + 1, Y) ||
      x.failed !== (s.failure?.month === m) ||
      row.through !== (file?.through ?? null) ||
      !Number.isSafeInteger(x.book) ||
      x.book !== capital.equity - debt.preferred ||
      x.economic !== x.book + capital.htm ||
      x.earnings !== power.earnings ||
      x.earnings !==
        power.bankPretax -
          power.bankTax +
          power.parentPretax -
          power.parentTax -
          debt.bank.preferred -
          debt.parent.preferred ||
      x.coe !== cost.coe ||
      x.baseCost !== cost.baseCost ||
      !same(
        cost,
        requiredReturn(
          r,
          cost.treasury,
          m === next - 1 ? (v.window.at(-1)?.assets ?? 0) / 100 : row.bankAssets / 100,
          signals,
        ),
      ) ||
      !same(row.result, fundamental(x, file ?? null, r))
    )
      return bad;
  }
  let previous=-1;
  for (const a of v.appraisals) {
    const m=a.month;
    if(m<=previous||m>=next||(m+1)%Y||!privateOwners(s.access.find(x=>x.month===m)?.listing??'private'))return bad;
    previous=m;
    const row = packet ? v.history.at(-1) : v.history[m];
    if (
      !a ||
      a.month !== m ||
      a.discount !== r.discount ||
      !row ||
      (!packet && !same(a, appraisal(m, row.issuer, row.result.value, row.claim.shares, r)))
    )
      return bad;
  }
  return null;
}
