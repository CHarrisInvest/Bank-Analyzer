import { asOf } from './agreement';
import { past } from '../macro/state';
import { tierOf } from '../game/technology';
import type { GameState } from '../game/state';
import { capacity } from './service';
import { PLATFORM_TIERS, trustRelease, trustModules, type BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { Desk, ServiceClose } from './service';
import { statement, tenYear } from './trust';

// Archive the bank's own market and operating observations after settlement.
// The macro window rolls off. Keep only these inputs beyond it, one per close.
function observation(c: Catalog, s: GameState, d: Desk, month: number) {
  const layout = c.macro.layout,
    macro = s.macro;
  const tenor = layout.yieldAt[layout.tenor10y] as number;
  return {
    month,
    digital: tierOf(s.technology, 'digital'),
    upgrades: Array.from(s.technology.live),
    team: { ...d.team },
    equity: macro ? past(layout, macro, layout.at.equityReturn, 0) : 0,
    start: macro ? past(layout, macro, tenor, 1) : tenYear(c, s),
    end: macro ? past(layout, macro, tenor, 0) : tenYear(c, s),
  };
}
export type TrustBasis = ReturnType<typeof observation>;
export function archiveTrustBasis(c: Catalog, s: GameState, month: number) {
  const desks = s.entityBooks?.services?.desks;
  if (!desks) return;
  for (const d of desks) {
    if (d.pool!=='wealth' || month <= d.paid) continue;
    (d.trustBasis ??= []).push(observation(c, s, d, month));
  }
}

export function invalidBasis(c: Catalog, s: GameState, d: Desk, h: ServiceClose, k: number, partner: boolean) {
  const a = d.trustBasis?.[k],
    x = h.trust?.inputs??h.wealth?.inputs,
    tech = c.config.technology;
  if (
    !a ||
    !x ||
    d.trustBasis?.length !== d.history.length ||
    a.month !== h.month ||
    !PLATFORM_TIERS.includes(a.digital) ||
    !Array.isArray(a.upgrades) ||
    a.upgrades.length !== tech.upgrades.length ||
    a.upgrades.some((v) => v !== 0 && v !== 1) ||
    a.team.producers !== h.team.producers ||
    a.team.managers !== h.team.managers ||
    a.team.support !== h.team.support ||
    a.equity !== x.equityReturn ||
    a.start !== x.yieldStart ||
    a.end !== x.yieldEnd
  )
    return true;
  const { layout } = c.macro;
  const latest = k === d.history.length - 1;
  if (
    latest &&
    (a.end !== tenYear(c, s) ||
      a.equity !== (s.macro?.values[layout.at.equityReturn] ?? 0) ||
      a.digital !== tierOf(s.technology, 'digital') ||
      a.upgrades.some((v, i) => v !== s.technology.live[i]))
  )
    return true;
  const macro = s.macro;
  if (macro) {
    const lag = macro.historyFirstMonth + macro.historyRows - 1 - h.month;
    const tenor = layout.yieldAt[layout.tenor10y] as number;
    if (
      lag < 0 ||
      (latest && lag !== 0) ||
      (lag < macro.historyRows &&
        (past(layout, macro, layout.at.equityReturn, lag) !== a.equity ||
          past(layout, macro, tenor, lag) !== a.end)) ||
      (lag + 1 < macro.historyRows && past(layout, macro, tenor, lag + 1) !== a.start)
    )
      return true;
  } else if (a.equity !== 0 || a.start !== a.end || a.end !== tenYear(c, s)) return true;
  const team = d.fiduciary?c.config.trust.team:c.config.service.pools.wealth;
  let productivity = tech.crossSell[a.digital];
  tech.upgrades.forEach((u, i) => {
    if (a.upgrades[i]) productivity *= u.effects.crossSell ?? 1;
  });
  const technology = (partner&&!d.brokerage) || PLATFORM_TIERS.indexOf(a.digital) >= PLATFORM_TIERS.indexOf(team.digital);
  return (
    h.technology !== technology ||
    h.limit !== (h.operational ? partner&&!d.fiduciary&&!d.brokerage?c.config.service.partnerCapacity:Math.min(d.bank&&d.brokerage?c.config.service.partnerCapacity:Infinity,capacity(team, a.team, h.ramp, productivity)) : 0) ||
    h.room > Math.max(0, h.limit * h.policy.utilization - h.opening - h.backlog) + 1e-8
  );
}

const equal = (a: number, b: number) => Math.abs(a - b) <= 1e-8 * Math.max(1, b);
export function invalidRelease(transfer: Desk['transfer'], release: Desk['release']) {
  if (!transfer || !release) return !!transfer !== !!release;
  return (
    !trustRelease.safeParse(release).success ||
    release.cost !== transfer.cost ||
    release.counterparty !== transfer.counterparty ||
    release.month !== transfer.month ||
    release.id !== transfer.id
  );
}
export function invalidTrust(
  c: Catalog,
  s: GameState,
  d: Desk,
  b: BusinessCase,
  h: ServiceClose,
  prev: ServiceClose | undefined,
  packet: boolean,
  k: number,
) {
  const t = h.trust,
    terms = b.terms.trust && asOf(b.terms.trust, b, h.month);
  if (!t || !terms) return !!t !== !!terms;
  const prior = prev?.trust ?? (packet ? d.trustOpening : undefined);
  if (!!d.trustOpening !== (packet && (d.history[0]?.month ?? 0) > d.paid + 1)) return true;
  const x = t.inputs;
  const route = b.terms.route;
  const q = c.config.trust.team;
  const required = Math.max(q.minimum, 'producers' in route ? route.producers : 0);
  const staffed =
    h.team.producers >= required &&
    h.team.managers >= required * q.managerRatio &&
    h.team.support >= required * q.supportRatio;
  const running = d.exit === undefined || d.exit > h.month || h.opening > 0 || h.backlog > 0;
  const fixed = running
    ? Math.round(q.fixed * (route.mode === 'partner' ? c.config.service.partnerCost : 1) * h.prices)
    : 0;
  const paid = d.fiduciary?.filter((m) => m.paid < h.month);
  if (
    !x ||
    invalidBasis(c, s, d, h, k, route.mode === 'partner') ||
    invalidRelease(h.handoff, x.release) ||
    h.staffing !== staffed ||
    h.fixed !== fixed ||
    h.operational !== (running && h.technology && h.compliance && !x.incident) ||
    (!h.operational && h.limit !== 0) ||
    h.cross + h.referrals + h.moved > h.won + 1e-8 ||
    h.ramp !== ('rampMonths' in route ? Math.min(1, h.months / route.rampMonths) : 1) ||
    (prev && h.months !== (h.team.producers ? prev.months + 1 : 0)) ||
    (h.handoff && (h.handoff.id !== d.id || h.handoff.month !== h.month)) ||
    (x.departure && (!d.departed || h.month > d.departed)) ||
    (prev?.trust && prev.trust.inputs.yieldEnd !== x.yieldStart) ||
    !paid ||
    !Array.isArray(x.enabled) ||
    !Array.isArray(t.rows) ||
    ![x.equityReturn, x.yieldStart, x.yieldEnd].every(Number.isFinite) ||
    ![x.departure, x.incident, x.exam].every((a) => typeof a === 'boolean') ||
    !Number.isSafeInteger(x.media) ||
    x.media < 0 ||
    !(x.mediaWins >= 0 && x.mediaWins <= h.referrals + 1e-8) ||
    x.contracts !== paid.length ||
    new Set(x.enabled).size !== x.enabled.length ||
    x.enabled.some((k) => !trustModules.includes(k) || !paid.some((m) => m.name === k)) ||
    (x.enabled.includes('institutional') && !x.enabled.includes('custody')) ||
    x.exam !==
      (!!h.fixed && ((h.month - d.paid) % c.config.trust.examMonths === 0 || x.incident || !h.compliance)) ||
    (h.authority && h.month >= terms.expires) ||
    (x.incident && h.operational) ||
    (h.won > 0 && (!h.authority || !h.operational || !h.staffing || !h.funding)) ||
    (h.handoff && (h.stock || h.backlog || d.exit === undefined || h.month <= d.exit)) ||
    (d.completed !== undefined && d.completed <= h.month && t.claim) ||
    !equal(
      t.rows.reduce((n, r) => n + r.units, 0),
      h.stock,
    ) ||
    !equal(
      t.rows.reduce((n, r) => n + r.opening, 0),
      prior?.total ?? 0,
    ) ||
    t.rows.some(
      (r) =>
        !Number.isSafeInteger(r.ending) ||
        r.ending < 0 ||
        !Number.isSafeInteger(r.collective) ||
        r.collective < 0 ||
        r.collective > r.ending ||
        !r.fund ||
        r.fund.opening + r.fund.subscribed + r.fund.return !==
          r.collective + r.fund.released + r.fund.departed + r.fund.transfer ||
        r.fund.departed > r.departed ||
        r.fund.transfer > r.transfer ||
        r.opening + r.additions + r.contribution + r.stock + r.bond !==
          r.ending + r.departed + r.transfer + r.settlement + r.distribution + r.withdrawal,
    ) ||
    t.cash + t.claim - t.due !== t.income ||
    t.total !== t.managed + t.custodial ||
    h.revenue !== t.income ||
    h.gross !== t.gross ||
    h.payout !== t.payout
  )
    return true;
  const expected = statement(
    c,
    h,
    terms,
    b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1,
    prior,
    x,
  );
  return JSON.stringify(expected) !== JSON.stringify(t);
}
