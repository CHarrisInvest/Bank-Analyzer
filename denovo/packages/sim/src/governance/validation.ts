import { APPLICATION_KINDS } from '@denovo/config';
import { openPeriod } from '../accounting/ledger';
import { roundHalfAway } from '../core/money';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { ownersAt, sharesAt } from '../corporate/register';
import { constituency, consentFor, entryConsent, filingTerms, lockMandates } from './consent';
import { appetite } from './model';
import { escalation } from './performance';
import type { MarketModel } from '../markets/model';

function keepConsent(c: GameState['businesses']['cases'][number] | undefined, m: GameState['governance']['minutes'][number]) {
  return c && c.status !== 'cancelled' && (c.signed === m.month || c.consent === m.month ||
    c.relicensing?.some(r=>r.filed===m.month||r.restarted===m.month) ||
    (m.effective !== null && (m.effective === c.effective || c.pending === 'restart')));
}

export function compactBoard(state: GameState) {
  const g = state.governance;
  const d = state.distributions;
  const live = new Set(d.mandates.map(m => JSON.stringify(m)));
  for (const o of d.orders) if (['scheduled','pending','approved'].includes(o.status)) live.add(JSON.stringify(o.mandate));
  const businesses = new Map(state.businesses.cases.map(c => [c.id, c]));
  return {
    ...g,
    events: [],
    plans: g.plans.slice(-1),
    quarters: g.quarters.slice(-4),
    evaluations: g.evaluations.slice(-1),
    minutes: g.minutes.filter(m => m.accepted && !m.withdrawn && (
      (businesses.size > 0 && ['business','fhcActivity','acquisition'].includes(m.proposal.kind) &&
        (!JSON.parse(m.proposal.terms).entityOrder && keepConsent(businesses.get(JSON.parse(m.proposal.terms).id), m))) ||
      (m.proposal.common && m.effective === null && m.expires === state.meta.monthIndex) ||
      (m.proposal.kind === 'dividendPolicy' && live.has(m.proposal.terms)) ||
      (m.expires > state.meta.monthIndex && (m.effective === null || m.proposal.kind === 'stateEntry'))
    )),
  };
}

export function governanceProblem(
  catalog: Catalog,
  state: GameState,
  projection = false,
  tick = false,
  markets: MarketModel | null = null,
) {
  const g = state.governance,
    r = catalog.config.governance,
    ops = catalog.config.operations.board;
  const next = openPeriod(state.bank.ledger);
  const invalid = 'Invalid board minutes, mandate, annual plan or CEO status';
  if (
    !g ||
    ![g.quarters, g.minutes, g.evaluations, g.plans, g.events, g.period?.breaches].every(Array.isArray) ||
    !(g.sentiment >= 0 && g.sentiment <= 100 && g.late >= 0 && g.late <= 1 && g.creditLimit > 0 && g.creditLimit <= 1) ||
    typeof g.near !== 'boolean' ||
    typeof g.reserved !== 'boolean' ||
    ![g.openingBook, g.period.income, g.period.recurring, g.period.expenses].every(Number.isSafeInteger) ||
    typeof g.period.surprises !== 'boolean' ||
    !Number.isInteger(g.seats) ||
    g.seats < ops.directors ||
    g.seats > ops.most ||
    !Number.isSafeInteger(g.fees) ||
    g.fees < 0 ||
    (state.status === 'removed' ? g.removed !== next - 1 : g.removed !== null)
  )
    return invalid;
  const last = g.quarters.at(-1);
  if (g.sentiment !== (last?.sentiment ?? r.open) || (!projection && g.quarters.length !== Math.floor(next / 3))) return invalid;
  if (last) {
    const fired = escalation(catalog, g.quarters, last.action === 'consent', last.largeLoss).remove;
    if ((state.status === 'removed') !== (fired && state.status !== 'failed')) return invalid;
  }
  if (tick) return null;
  if (!projection) {
    const lastChange = g.minutes.findLast((m) => m.proposal.kind === 'appetite' && m.accepted && !m.withdrawn);
    const terms = lastChange?.proposal.terms ?? (g.plans[0] ? JSON.stringify(g.plans[0].appetite) : null);
    if (terms !== null && terms !== JSON.stringify(appetite(state.settings, g.creditLimit))) return invalid;
  }
  if (state.settings.filings.length || state.settings.offices.length) {
    try {
      lockMandates(catalog, markets, state, true);
    } catch {
      return invalid;
    }
  }
  if (g.proposal && !consentFor(state, { kind: 'budget', terms: JSON.stringify(g.proposal) }, next)) return invalid;
  for (const m of g.minutes) {
    if (
      !m ||
      !m.proposal ||
      !m.authorized ||
      !Number.isInteger(m.month) ||
      m.month < 0 ||
      m.month > next ||
      m.expires !== m.month + r.expires ||
      m.accepted !== (m.decision === 'approved' && (!m.vote || m.vote.passed)) ||
      (m.effective !== null &&
        (!m.accepted || m.withdrawn || m.effective < m.month || m.effective >= m.expires || m.effective > next))
    )
      return invalid;
    const v = m.vote;
    if (
      !['approved', 'counter', 'refused'].includes(m.decision) ||
      !m.proposal.terms ||
      !Number.isSafeInteger(m.proposal.cost) ||
      m.proposal.cost < 0 ||
      !Array.isArray(m.boards) ||
      !m.boards.includes(m.entity) ||
      !!v !== (m.proposal.kind === 'bhc' || m.proposal.kind === 'charter' || !!m.proposal.shareholderVote)
    )
      return invalid;
    if (v && m.decision === 'approved') {
      // Under the one-for-one exchange, the historical private register
      // continues at the issuer. A subsidiary charter vote belongs to its parent.

      const owners = m.entity === 1 && m.boards.length > 1 ? state.organization.entities[0]?.owners : ownersAt(state,m.month-1);
      if (
        !owners ||
        !Array.isArray(v.ballots) ||
        owners.length !== v.ballots.length ||
        v.ballots.some(
          (b, i) =>
            b.holder !== owners[i]?.holder ||
            b.shares !== owners[i]?.shares ||
            b.yes !== (typeof b.holder === 'number' || m.quality >= r.votes[constituency(b.holder)]),
        )
      )
        return invalid;
    }
    if (
      v &&
      (!Array.isArray(v.ballots) ||
        v.yes !== v.ballots.reduce((n, b) => n + (b.yes ? b.shares : 0), 0) ||
        v.passed !== v.yes > v.eligible / 2 ||
        (m.decision === 'approved' && v.eligible !== v.ballots.reduce((n, b) => n + b.shares, 0)))
    )
      return invalid;
  }
  if (projection) return null;
  for (const f of state.applications.pending) {
    if (f.stateEntry && !entryConsent(state, f.filed)) return invalid;
    if (
      APPLICATION_KINDS[f.kind] === 'charter' &&
      !consentFor(state, { kind: 'charter', terms: filingTerms({ kind: 'charter', charter: f.target }) }, f.filed)
    )
      return invalid;
  }
  for (const f of state.organization.cases) {
    const m = consentFor(state, { kind: f.kind, terms: filingTerms({ kind: f.kind }) }, f.filed);
    if (!m || m.effective !== (f.status === 'effective' ? f.effective : null)) return invalid;
  }
  for (const [i, q] of g.quarters.entries()) {
    if (
      !q ||
      q.month !== i * 3 + 2 ||
      q.prior !== (g.quarters[i - 1]?.sentiment ?? r.open) ||
      !(q.sentiment >= 0 && q.sentiment <= 100) ||
      ![q.assets, q.income, q.expenses, q.recurring, q.shares, q.book].every(Number.isSafeInteger) ||
      q.shares <= 0 || q.shares!==sharesAt(state,q.month) ||
      !Array.isArray(q.breaches) ||
      !q.capital ||
      !q.contributions ||
      Object.values(q.contributions).some((x) => !Number.isFinite(x) || x < 0) ||
      q.contributions.prior !== q.prior * r.memory ||
      Math.abs(Object.values(q.contributions).reduce((a, b) => a + b, 0) - q.sentiment) > 1e-8 ||
      !q.target ||
      JSON.stringify(q.target) !==
        JSON.stringify(g.plans.find((p) => p.from === q.plan)?.targets.find((t) => t.month === q.month))
    )
      return invalid;
  }
  for (const [i, p] of g.plans.entries()) {
    if (
      !p ||
      p.approved !== p.from - 1 ||
      p.from !== (i ? i * 12 - 6 : 0) ||
      p.from > next ||
      !Array.isArray(p.targets) ||
      p.targets.length !== (i ? 4 : 2) ||
      p.targets.some((t, j) => t.month !== p.from + 3 * j + 2 || ![t.assets, t.income, t.expenses].every(Number.isSafeInteger))
    )
      return invalid;
  }
  if (g.plans.length !== (next ? 1 + Math.floor((next + 6) / 12) : 0) || g.evaluations.length !== Math.floor((next + 6) / 12))
    return invalid;
  for (const [i, e] of g.evaluations.entries())
    if (
      e.month !== 5 + 12 * i ||
      e.settled !== (next > e.month + 1 ? e.month + 1 : null) ||
      ![e.award, e.paid].every(Number.isSafeInteger) ||
      e.award !==
        (e.reason === 'Eligible' || e.reason === 'Withheld at payroll'
          ? roundHalfAway((e.earnings - e.hurdle) * r.incentiveShare)
          : 0) ||
      e.paid < 0 ||
      e.paid > e.award ||
      (e.settled === null && e.paid)
    )
      return invalid;
  return null;
}
