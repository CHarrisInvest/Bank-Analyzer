import { trustRelease, trustModules, type BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { Desk, ServiceClose } from './service';
import { statement } from './trust';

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
  d: Desk,
  b: BusinessCase,
  h: ServiceClose,
  prev: ServiceClose | undefined,
  packet: boolean,
) {
  const t = h.trust,
    terms = b.terms.trust;
  if (!t || !terms) return !!t !== !!terms;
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
      prev?.trust?.total ?? (packet ? t.rows.reduce((n, r) => n + r.opening, 0) : 0),
    ) ||
    t.rows.some(
      (r) =>
        !Number.isSafeInteger(r.ending) ||
        r.ending < 0 ||
        r.collective > r.ending ||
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
  if (!prev && packet && h.month > d.paid + 1) return false;
  const expected = statement(
    c,
    h,
    terms,
    b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1,
    prev?.trust,
    x,
  );
  return JSON.stringify(expected) !== JSON.stringify(t);
}
