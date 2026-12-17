import type { Offering } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { allocate, cents, fromDollars, roundHalfAway } from '../core/money';
import type { GameState } from '../game/state';
import { portion } from './payout';
import { table, type Position, type Register } from './register';
import { unit } from './scorecard';
import { administrative, privateOwners } from './access';
import { snapshot } from './valuation';

export function indication(c: Catalog, s: GameState, action: Offering['action']) {
  const { current: v, last, age } = snapshot(s);
  const r = c.config.common;
  if (!v) return null;
  const x = v.claim;
  const unsupported = v.result.value === null;
  // Stage 9's one-year runoff sensitivity is an underwriting anchor only.
  const value = v.result.value ?? v.result.residual;
  const stressed = x.earnings <= 0 || x.assets < fromDollars(r.smallDollars);
  const access = c.config.access;
  const discount =
    action === 'ipo'
      ? access.discount
      : action === 'takePrivate'
        ? -access.premium
        : action === 'repurchase'
          ? -r.premium
          : action === 'rights'
            ? r.rightsDiscount
            : action === 'placement' && stressed
              ? r.stressDiscount
              : r.discount;
  const fee =
    action === 'ipo'
      ? access.fee
      : action === 'takePrivate' || administrative(action)
        ? 0
        : action === 'repurchase'
          ? 0
          : action === 'placement'
            ? r.placementFee
            : action === 'rights'
              ? r.rightsFee
              : r.staffFee;
  const price = roundHalfAway((value * (1 - discount)) / x.shares);
  return {
    month: x.month,
    value,
    unsupported,
    reason: v.result.reason,
    fundamental: v.result.value,
    check: v.result.check,
    proxy: v.result.proxy,
    last,
    age,
    discount,
    fee,
    price,
    ...(action === 'takePrivate'
      ? {
          buyer: {
            capital: fromDollars(access.fund),
            maximum: Math.min(
              Math.floor(fromDollars(access.fund) / x.shares),
              roundHalfAway((value * (1 + access.maxPremium)) / x.shares),
            ),
          },
        }
      : {}),
    available:
      !x.failed &&
      price >= fromDollars(c.config.newGame.share.par) &&
      (action !== 'repurchase' || privateOwners(s.organization.listing)) &&
      (action !== 'ipo' ||
        (!unsupported && privateOwners(s.organization.listing) && x.book >= fromDollars(access.otc.equity))) &&
      (action !== 'takePrivate' ||
        (!unsupported && !privateOwners(s.organization.listing) && price * x.shares <= fromDollars(access.fund))),
  };
}
export function subscriptions(c: Catalog, s: GameState, t: Offering, id: number, m: number, before: Register) {
  const q = indication(c, s, t.action),
    v = s.valuation.history.at(-1);
  if (!v || !q) throw Error('No completed underwriting evidence');
  const r = c.config.common;
  const { at } = c.macro.layout;
  const slack = s.macro
    ? unit(
        (Number(s.macro.values[at.unemploymentRate]) - Number(s.macro.values[at.nairu])) /
          Math.max(Number.EPSILON, Number(s.macro.values[at.nairu])),
      )
    : 0;
  const recent = s.common.orders.filter(
    (o) => o.status === 'settled' && o.terms.settle >= m - 12 && o.terms.action !== 'repurchase',
  ).length;
  const need = Number((s.bank.capital?.leverageRatio ?? 0) < s.settings.capitalTargets.leverage);
  const stress = Math.max(v.signals.condition, Number(!s.bank.capital?.wellCapitalized));
  const loss = unit(-v.claim.earnings / Math.max(1, v.claim.book * v.claim.coe));
  const ipo = t.action === 'ipo',
    takeover = t.action === 'takePrivate',
    admin = administrative(t.action);
  const ar = c.config.access;
  const uncertainty = q.check === null ? 1 : unit(Math.abs(q.check - q.value) / Math.max(1, q.value));
  const profit = unit(v.claim.earnings / Math.max(1, v.claim.book * v.claim.coe));
  const factors = {
    ...(ipo ? { profit, dispersion: uncertainty } : {}),
    cycle: slack * r.cycle,
    loss: loss * r.lossPenalty,
    uncertainty: Number(q.unsupported) * r.uncertain,
    condition: stress * r.distress,
    concentration: table(before).largest * r.concentration,
    repeat: recent * r.fatigue,
    need: need * (1 - stress) * r.need,
    price: (1 - t.price / Math.max(1, q.price)) * r.priceElasticity,
  };
  const buy = t.action === 'repurchase';
  const participation = admin
    ? 0
    : takeover
      ? 1
      : buy
        ? unit(r.sellers + factors.condition + factors.cycle - factors.price)
        : unit(
            (ipo ? ar.appetite + profit * ar.profitWeight - uncertainty * ar.uncertainty : r.base) +
              factors.need +
              factors.price -
              factors.cycle -
              factors.loss -
              factors.uncertainty -
              factors.condition -
              factors.concentration -
              factors.repeat,
          );
  const count = t.action === 'director' ? s.governance.seats : t.action === 'employee' ? r.employees : r.investors;
  const holder = t.action === 'placement' ? 'accredited' : t.action;
  const candidates: Position[] = admin
    ? []
    : ipo
      ? [
          { holder: 'retail', id: 'retail-' + id, shares: 0 },
          ...Array.from({ length: ar.institutions }, (_, i) => ({
            holder: 'institution' as const,
            id: 'institution-' + id + '-' + i,
            shares: 0,
          })),
        ]
      : holder === 'rights' || holder === 'repurchase' || holder === 'takePrivate'
        ? before.positions
        : Array.from({ length: count }, (_, i) => ({
            holder: holder === 'director' || holder === 'employee' ? holder : 'accredited',
            id: holder + '-' + (holder === 'accredited' ? id + '-' : '') + i,
            shares: 0,
          }));
  const capacity = admin
    ? 0
    : takeover
      ? Math.floor(fromDollars(ar.fund) / t.price)
      : Math.floor((q.value * (ipo ? ar.capacity : r.capacity)) / t.price);
  // Public investors bid against their own finite pre-money budgets.
  // A small deal can be oversubscribed. Only private rights are pro rata.
  const canvassed = ipo ? capacity : t.shares;
  const rights = admin
    ? []
    : ipo
      ? [
          canvassed - portion(canvassed, ar.institutionShare),
          ...allocate(cents(portion(canvassed, ar.institutionShare)), Array<number>(ar.institutions).fill(1)),
        ]
      : allocate(
          cents(t.shares),
          candidates.map((p) => p.shares || 1),
        );
  const orders = candidates.map((p, i) => {
    const entitled = Number(rights[i]);
    const affinity =
      p.holder === 'community' || p.holder === 'retail' ? -r.retail : p.holder === 'local' ? 0 : r.alignment;
    const rate = takeover ? 1 : participation === 0 ? 0 : unit(participation + (buy ? -affinity : affinity));
    const quantity = buy || takeover ? p.shares : entitled;
    return { id: p.id, holder: p.holder, entitled: buy ? quantity : entitled, requested: Math.floor(quantity * rate) };
  });
  const requested = orders.reduce((n, o) => n + o.requested, 0);
  const filled =
    q.available && (!(buy || takeover) || t.price >= q.price)
      ? Math.min(requested, t.shares, buy ? t.shares : capacity)
      : 0;
  const lots = filled
    ? allocate(
        cents(filled),
        orders.map((o) => o.requested),
      )
    : [];
  const allocations = orders.map((o, i) => ({
    ...o,
    declined: o.entitled - o.requested,
    allocated: Number(lots[i] ?? 0),
  }));
  const gross = filled * t.price,
    fees = portion(gross, q.fee);
  return {
    ...(ipo ? { records: Math.min(ar.retailRecords, Math.max(1, Math.floor(Number(lots[0] ?? 0) / ar.lot))) } : {}),
    ...(takeover
      ? { sponsor: { committed: fromDollars(ar.fund), sellerProceeds: gross, remaining: fromDollars(ar.fund) - gross } }
      : {}),
    q,
    factors,
    participation,
    capacity,
    allocations,
    requested,
    filled,
    unfilled: t.shares - filled,
    gross,
    fees,
    net: takeover ? 0 : buy ? -gross : gross - fees,
  };
}
export type Subscription = ReturnType<typeof subscriptions>;
export function transfer(before: Register, m: number, buy: boolean, book: Subscription) {
  if (book.sponsor)
    return {
      positions: [{ holder: 'sponsor' as const, id: 'sponsor-' + m, shares: before.shares }],
      shares: before.shares,
      month: m,
      change: false,
    };
  const positions = before.positions.map((p) => ({ ...p }));
  for (const { id, holder, allocated } of book.allocations) {
    if (!allocated) continue;
    const p = positions.find((x) => x.id === id);
    if (p) p.shares += buy ? -allocated : allocated;
    else
      positions.push({
        id,
        holder,
        shares: allocated,
        ...(holder === 'retail' && book.records ? { records: book.records } : {}),
      });
  }
  if (positions.some((p) => p.shares < 0)) throw Error('Short private sale');
  return {
    positions: positions.filter((p) => p.shares),
    shares: before.shares + (buy ? -book.filled : book.filled),
    month: m,
    change: false,
  };
}
