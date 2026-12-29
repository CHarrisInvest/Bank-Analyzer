import {brokerProgram} from '@denovo/config';
import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { activeInsurance, annuityRoute, licenseExpiry, appointments, insuranceClose } from './agency';
import type { Desk, ServiceClose } from './service';
import { lastMonth } from '../shocks/disasters';
import { struckOf } from '../shocks/effects';
import { invalidRelease } from './trust-validation';

export function invalidAgency(
  c: Catalog,
  s: GameState,
  d: Desk,
  b: BusinessCase,
  h: ServiceClose,
  previous: ServiceClose | undefined,
  packet: boolean,
) {
  const t = b.terms.agency,
    v = h.agency;
  if (!t || !v)
    return (
      !!v !== !!t || !!d.agencyOpening || (!t && d.pool === 'insurance' && !!(h.stock || h.won || h.revenue))
    );
  const x = v.inputs,
    prior = previous?.agency ?? d.agencyOpening;
  const route = b.terms.route,
    partner = route.mode === 'partner';
  const q = c.config.service.pools.insurance;
  const running = d.exit === undefined || h.month < d.exit || h.opening > 0 || h.backlog > 0;
  const min = partner ? 0 : Math.max(q.minimum, 'producers' in route ? route.producers : 0);
  const equal = (a: number, z: number) => Math.abs(a - z) < 1e-7;
  const renewal = b.relicensing?.findLast((r) => r.granted && r.due <= h.month);
  if (h.authority && renewal && (renewal.restarted === null || renewal.restarted > h.month)) return true;
  const expired =
    h.month >= licenseExpiry(b, h.month) ||
    !appointments(t, h.month).length ||
    !!(t.interruption && t.interruption.start <= h.month && t.interruption.end > h.month);
  if (
    !x ||
    !t.accepted ||
    t.state !== b.jurisdiction ||
    !!d.agencyOpening !== (packet && (d.history[0]?.month ?? 0) > d.paid + 1) ||
    !Array.isArray(x.counties) ||
    new Set(x.counties.map((k) => k.county)).size !== x.counties.length ||
    !Array.isArray(x.files) ||
    new Set(x.files.map((l) => l.id)).size !== x.files.length ||
    x.files.some(
      (l) =>
        typeof l.eligible !== 'boolean' ||
        !Number.isSafeInteger(l.county) ||
        !t.loans?.includes(l.id) ||
        !Number.isSafeInteger(l.balance) ||
        l.balance <= 0,
    ) ||
    !equal(
      (prior?.rows ?? []).reduce((a, r) => a + r.units, 0),
      h.opening,
    ) ||
    (h.authority && (!t.accepted || h.month >= licenseExpiry(b, h.month))) ||
    (h.won > 0 && (!h.staffing || !h.operational || !h.funding || !h.authority)) ||
    !equal(
      x.counties.reduce((n, k) => n + k.stock, 0),
      h.stock,
    ) ||
    !equal(
      x.counties.reduce((n, k) => n + k.won, 0),
      h.won,
    ) ||
    x.counties.some(
      (k) =>
        k.stock < 0 ||
        k.won < 0 ||
        k.won > k.stock ||
        !s.entityBooks?.services?.markets.some((p) => p.pool === 'insurance' && p.county === k.county),
    ) ||
    !Number.isSafeInteger(x.media) ||
    x.media < 0 ||
    !(x.leads >= 0 && x.leads <= h.referrals + 1e-8) ||
    h.staffing !==
      (h.team.producers >= min &&
        h.team.support >= min * q.supportRatio &&
        h.team.managers >= min * q.managerRatio) ||
    h.fixed !==
      (running ? Math.round(q.fixed * (partner ? c.config.service.partnerCost : 1) * h.prices) : 0) ||
    h.operational !== (running && h.compliance && h.technology && !x.interrupted && !expired) ||
    (expired && h.authority) ||
    (x.interrupted && h.limit !== 0) ||
    invalidRelease(h.handoff, x.release) ||
    (h.handoff &&
      (d.exit === undefined || h.month <= d.exit || h.stock || h.backlog || prior?.claim || t.loans)) ||
    (d.completed !== undefined && h.month >= d.completed && v.claim) ||
    !Array.isArray(v.rows) ||
    !equal(
      v.rows.reduce((n, r) => n + r.units, 0),
      h.stock,
    ) ||
    !equal((prior?.accounts ?? 0) + v.admitted, v.accounts + v.transferred + v.cancelled + v.lapsed) ||
    (prior?.premium ?? 0) + v.placed !==
      v.premium + v.expiredPremium + v.transferredPremium + v.cancelledPremium ||
    v.linked !== h.attached ||
    v.linked > v.accounts + 1e-7 ||
    v.gross !== v.billed + v.provider ||
    v.cash + v.claim - v.due !== v.income ||
    v.due !== v.collected + v.reversal ||
    v.immediate + v.claim !== v.billed ||
    h.gross !== v.gross ||
    h.revenue !== v.income ||
    h.payout !== v.payout
  )
    return true;
  // The counties said to have been struck are those of the record, for as long as it goes back.
  if (x.struck && (!Array.isArray(x.struck) || !x.struck.length || new Set(x.struck).size !== x.struck.length || x.struck.some((k) => !x.counties.some((y) => y.county === k)))) return true;
  if (!packet && h.month >= s.meta.monthIndex - 1 - lastMonth(c.config.shocks) && struckOf(s, h.month, x.counties).join() !== (x.struck ?? []).join()) return true;
  // Of several that sell its annuities one after another, the last that closed this month.
  const closed = (id: number) => s.entityBooks?.services?.desks.find((a) => a.id === id)?.history.findLast((a) => a.month === h.month);
  const source = s.businesses.cases.findLast(
    (o) => brokerProgram(o.terms.wealth)?.annuity?.agencyId === d.id && o.effective !== null && closed(o.id),
  );
  const network = source && closed(source.id)?.wealth;
  const broker = network?.broker;
  const election = brokerProgram(source?.terms.wealth)?.annuity;
  const placing = election && activeInsurance(h) ? annuityRoute(t, election, h.month) : null;
  if (network && network.inputs.broker?.placing !== placing) return true;
  if (
    !!broker !== !!x.annuity ||
    (broker &&
      (x.annuity?.source !== source?.id ||
        x.annuity?.gross !== broker.direct ||
        x.annuity.carrier !== t.carrier ||
        x.annuity.replacement !== (election?.replacement ?? null) ||
        x.annuity.placing !==
          (placing === 'primary' ? t.carrier : placing === 'alternate' ? election?.replacement : null) ||
        x.annuity.primaryPrincipal !== broker.primaryPrincipal ||
        x.annuity.primaryPrincipal < 0 ||
        x.annuity.primaryPrincipal > broker.annuity ||
        x.annuity.primaryGross !== (placing === 'primary' ? broker.direct : 0) ||
        (!placing && (broker.premium || broker.direct)) ||
        x.annuity?.principal !== broker.annuity ||
        x.annuity?.premium !== broker.premium ||
        broker.insurance ||
        (broker.direct && (!h.authority || !h.operational || !h.staffing || !h.funding))))
  )
    return true;
  return (
    JSON.stringify(v) !==
    JSON.stringify(insuranceClose(c.config, t, h, prior, x, partner ? route.bankShare : 1))
  );
}
