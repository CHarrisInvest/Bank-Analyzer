import { asOf } from './agreement';
import {brokerProgram} from '@denovo/config';
import { realize } from './brokerage-books';
import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { Desk, ServiceClose } from './service';
import { invalidBasis, invalidRelease } from './trust-validation';
import { providerWithdraws, wealthStatement, type WealthClose } from './wealth';

// Retain operating facts independently of the invoice and derived position rows.
// Market, technology and actual seats are observed separately at regulatory close.
export function wealthEvidence(h: ServiceClose, w: WealthClose) {
  const {
    authority,
    operational,
    compliance,
    funding,
    prices,
    price,
    won,
    lost,
    cross,
    moved,
    referrals,
    payroll,
    severance,
    room,
  } = h;
  const { incident, departure, media, mediaWins, release } = w.inputs;
  return {
    authority,operational,compliance,funding,prices,price,won,lost,cross,moved,referrals,payroll,severance,room,
    ...(h.movement?{movement:structuredClone(h.movement)}:{}),
    ...(w.inputs.broker ? { broker: { ...w.inputs.broker, policy: { ...w.inputs.broker.policy },...(w.inputs.broker.owned?{owned:structuredClone(w.inputs.broker.owned)}:{}) } } : {}),
    incident,
    departure,
    media,
    mediaWins,
    ...(release ? { release: { ...release } } : {}),
  };
}
export type WealthEvidence = ReturnType<typeof wealthEvidence>;
export function invalidWealth(
  c: Catalog,
  s: GameState,
  d: Desk,
  b: BusinessCase,
  h: ServiceClose,
  prev: ServiceClose | undefined,
  packet: boolean,
  k: number,
) {
  const w = h.wealth,
    t = b.terms.wealth && asOf(b.terms.wealth, b, h.month);
  if (!w || !t) return !!w !== !!t || !!d.wealthOpening || !!d.wealthBasis;
  const prior = prev?.wealth ?? (packet ? d.wealthOpening : undefined);
  const route = b.terms.route,
    partner = route.mode === 'partner';
  const q = c.config.service.pools.wealth;
  const minimum =
    partner && !d.brokerage ? 0 : Math.max(q.minimum, 'producers' in route ? route.producers : 0);
  const staffed =
    h.team.producers >= minimum &&
    h.team.support >= minimum * q.supportRatio &&
    h.team.managers >= minimum * q.managerRatio;
  const running = d.exit === undefined || d.exit > h.month || h.opening > 0 || h.backlog > 0;
  const fixed = running ? Math.round(q.fixed * (partner ? c.config.service.partnerCost : 1) * h.prices) : 0;
  const x = w.inputs;
  if (
    !x ||
    !!x.broker !== !!brokerProgram(t) ||
    !Array.isArray(w.rows) ||
    !Array.isArray(d.wealthBasis) ||
    d.wealthBasis.length !== d.history.length ||
    JSON.stringify(d.wealthBasis[k]) !== JSON.stringify(wealthEvidence(h, w)) ||
    !!d.wealthOpening !== (packet && (d.history[0]?.month ?? 0) > d.paid + 1) ||
    invalidBasis(c, s, d, h, k, partner) ||
    (prior &&
      providerWithdraws(
        t,
        d.paid,
        h.month,
        prior.total - prior.rows.reduce((n, r) => n + (r.lot?.sweep ?? 0), 0),
      ) &&
      (d.exit === undefined || d.exit > h.month)) ||
    invalidRelease(h.handoff, x.release) ||
    h.staffing !== staffed ||
    h.fixed !== fixed ||
    h.operational !== (running && h.technology && h.compliance && !x.incident) ||
    h.ramp !== ('rampMonths' in route ? Math.min(1, h.months / route.rampMonths) : 1) ||
    (prev && h.months !== (h.team.producers ? prev.months + 1 : 0)) ||
    (prev?.wealth && prev.wealth.inputs.yieldEnd !== x.yieldStart) ||
    (partner &&
      ((!d.brokerage && (h.team.producers || h.payroll)) ||
        h.payout ||
        (h.handoff && !brokerProgram(t)) ||
        !t.network?.accepted)) ||
    (h.authority && h.month >= t.expires) ||
    (h.won && (!h.authority || !h.operational || !h.staffing || !h.funding)) ||
    h.won > h.room + 1e-8 ||
    !Number.isFinite(h.portable) ||
    h.portable < 0 ||
    w.portable > h.portable + 1e-8 ||
    (prev?.transferred && !h.transferred) ||
    (h.portable &&
      (route.mode !== 'liftout' ||
        prev?.transferred ||
        !h.transferred ||
        h.portable !== route.portableClients * (1 - route.attrition) * (1 - route.disputeRisk))) ||
    h.cross + h.referrals + h.moved > h.won + 1e-8 ||
    !Number.isSafeInteger(x.media) ||
    x.media < 0 ||
    !(x.mediaWins >= 0 && x.mediaWins <= h.referrals + 1e-8) ||
    (h.handoff &&
      (h.handoff.id !== d.id ||
        h.handoff.month !== h.month ||
        h.stock ||
        h.backlog ||
        d.exit === undefined ||
        h.month <= d.exit)) ||
    (d.completed !== undefined && h.month >= d.completed && w.claim) ||
    w.rows.some(
      (r) =>
        !Number.isSafeInteger(r.ending) ||
        r.ending < 0 ||
        r.opening + r.additions + r.contribution + r.stock + r.bond !==
          r.ending +
            r.departed +
            r.transfer +
            r.distribution +
            r.withdrawal +
            (r.lot ? r.lot.premium + r.lot.dealerSale + r.lot.bankSale : 0),
    ) ||
    Math.abs(w.rows.reduce((a, r) => a + r.units, 0) - h.stock) > 1e-7 ||
    w.rows.reduce((a, r) => a + r.opening, 0) !== (prior?.total ?? 0) ||
    w.cash + w.claim - w.due !== w.income ||
    w.billed + w.provider !== w.gross ||
    h.gross !== w.gross ||
    h.revenue !== w.income ||
    h.payout !== w.payout
  )
    return true;
  const rebuilt = wealthStatement(c.config, h, t, partner ? route.bankShare : 1, d.paid, prior, x);
  if (h.custody) realize(rebuilt, h.custody.liquidated);
  return JSON.stringify(w) !== JSON.stringify(rebuilt);
}
