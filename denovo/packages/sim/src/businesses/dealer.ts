import { endsIn } from './agreement';
import { bankingLine, dealerReceipt } from '@denovo/config';
import type { BankConfig, BrokerageContract, BusinessTerms, Delivery } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { classTotal } from '../bank/measures';
import { leafOf } from '../accounting/coa';
import { roundHalfAway as round } from '../core/money';
import type { GameState } from '../game/state';
import type { lock } from './clearing';
import type { ServiceClose, Services } from './service';
import type { WealthClose } from './wealth';

/** The group's own broker-dealers, catalog 27 and 32: each keeps a statutory net capital that no advance may prop up and no distribution draw on (9.17.4). */
export const isDealer = (t: BusinessTerms | undefined) => !!t?.wealth?.dealer || t?.line === bankingLine;
export function dealerCapital(c: BankConfig, equity: number, margin: number, claim: number, pending: number) {
  const q = c.dealer;
  const required = Math.max(q.minimum, Math.ceil(margin * q.debits));
  const deductions = claim + pending + Math.ceil(margin * q.haircut);
  const net = equity - deductions;
  return { equity, required, deductions, net, excess: net - required };
}
// Quote after market clearing, before disbursement. Reserve all committed
// overhead, settlement and nonallowable claims. No credit for income,
// payments, recoveries or a prospective equity injection during the month.
export function dealerCosts(h: ServiceClose, w: WealthClose) {
  return (
    h.payroll +
    h.fixed +
    h.severance +
    h.shared +
    h.unitCost +
    h.step +
    h.termination +
    (h.handoff?.cost ?? 0) +
    w.payout +
    w.referrals +
    w.oversight
  );
}
export function dealerRoom(c: BankConfig, h: ServiceClose, w: WealthClose) {
  const b = w.inputs.broker?.owned,
    r = w.broker;
  if (b?.liquid === undefined || b.equity === undefined || !r) throw Error('Missing dealer resources');
  const obligations = dealerCosts(h, w);
  const surviving = r.margin - w.rows.reduce((n, t) => n + (t.lot?.marginDraw ?? 0), 0);
  const equity = b.equity - obligations - r.dealerLoss - w.reversal;
  const liquid = b.liquid - obligations;
  const excess = (draw: number) => dealerCapital(c, equity, surviving + draw, w.claim, r.pending).excess;
  const ready = liquid >= 0 && excess(0) >= 0;
  let low = 0,
    high = ready && !r.dealerLoss ? Math.max(0, liquid - c.dealer.minimum) : 0;
  while (low < high) {
    const mid = low + Math.ceil((high - low) / 2);
    if (excess(mid) >= 0) low = mid;
    else high = mid - 1;
  }
  return { cash: low, obligations, ready };
}
export function dealerStanding(c: Catalog, s: GameState, id: number) {
  const child = s.entityBooks?.children.find((x) => x.scope === id);
  if (!child) return null;
  const w = s.entityBooks?.services?.desks.find((d) => d.id === id)?.history.at(-1)?.wealth;
  const balances = child.ledger.balances;
  const capital = dealerCapital(
    c.config,
    classTotal(c, balances, 'equity'),
    Number(balances[leafOf(c.chart, c.config.dealer.principal)]),
    w?.claim ?? 0,
    w?.broker?.pending ?? 0,
  );
  return { ...capital, cash: Number(balances[leafOf(c.chart, c.roles.cash)]) };
}
export function dealerFlows(w: WealthClose) {
  const broker = w.broker;
  if (!broker) throw Error('Missing dealer statement');
  const sum = (k: 'marginDraw' | 'marginRepaid' | 'marginInterest' | 'settled' | 'dealerSale') =>
    w.rows.reduce((n, r) => n + (r.lot?.[k] ?? 0), 0);
  const { cash, pending, robo, equities, margin, dealerLoss, crypto, sweep } = broker;
  const recovered = w.inputs.broker?.owned?.receipt?.paid ?? 0;
  return {
    product: 'margin_loans',
    segregated: cash,
    custody: robo + equities,
    external: crypto,
    sweep,
    pending,
    settled: sum('settled'),
    margin,
    draw: sum('marginDraw'),
    paid: sum('marginRepaid'),
    interest: sum('marginInterest'),
    liquidated: sum('dealerSale'),
    charged: dealerLoss,
    recovered,
  };
}
export function checkDealer(c: Catalog, h: ServiceClose, prev: ServiceClose | undefined) {
  const w = h.wealth,
    r = w?.broker,
    x = w?.inputs.broker;
  if (!w || !r || !x?.owned || !h.dealer || r.bankPledge || r.limit || x.debt || w.provider) return true;
  const f = dealerFlows(w);
  return (
    JSON.stringify(h.dealer) !== JSON.stringify(f) ||
    w.total !== f.segregated + f.custody + f.external + f.sweep + f.pending ||
    (x.owned.receipt &&
      (!dealerReceipt.safeParse(x.owned.receipt).success || x.owned.receipt.chargedMonth !== h.month - 1)) ||
    !Number.isSafeInteger(x.owned.cash) ||
    x.owned.cash < 0 ||
    !Number.isSafeInteger(x.room) ||
    x.room < 0 ||
    (x.existing !== null && (!Number.isSafeInteger(x.existing) || x.existing < 0)) ||
    !Number.isSafeInteger(x.owned.liquid) ||
    !Number.isSafeInteger(x.owned.equity) ||
    f.paid !== f.liquidated ||
    f.draw > x.owned.cash ||
    x.owned.cash !== (x.settlingOnly ? 0 : dealerRoom(c.config, h, w).cash) ||
    (r.pending > 0 && !dealerRoom(c.config, h, w).ready) ||
    r.dealerPledge > r.equities ||
    r.insured + r.uninsured !== f.sweep ||
    !Number.isSafeInteger(f.recovered) ||
    f.recovered < 0 ||
    (prev &&
      (f.recovered > (prev.dealer?.charged ?? 0) ||
        f.margin + f.charged + f.paid !== (prev.dealer?.margin ?? 0) + f.draw ||
        x.operating !==
          (prev.wealth?.inputs.broker?.operating ?? 0) + Number(!!prev.wealth?.broker?.enabled))) ||
    w.rows.some(
      (row) =>
        !row.lot ||
        row.departed < 0 ||
        row.lot.marginRepaid !== row.lot.dealerSale ||
        row.lot.exitSale !==
          Math.min(row.lot.exitDebt ?? 0, (row.lot.exitLien ?? 0) + (row.lot.exitMark ?? 0)) ||
        row.lot.margin > Math.floor(row.lot.dealerPledge * (1 - c.config.brokerage.maintenance)) ||
        (row.lot.marginDraw > 0 &&
          row.lot.margin > Math.floor(row.lot.dealerPledge * c.config.brokerage.initial)),
    )
  );
}
export interface Movement {
  order: Delivery;
  month: number;
  target: number;
  units: number;
  small: number;
  large: number;
  linked: number;
  existing: number | null;
  basis: ReturnType<typeof deliveryBasis>;
}

// A delivery moves opening securities and customer cash in kind. The
// destination carries the signed sweep election, never its other add-ons.
export function deliveryBasis(
  rows: readonly {
    units: number;
    ticket: number;
    age: number;
    ending: number;
    lot?: { cash: number; sweep: number };
  }[],
  fraction: number,
  sweep: boolean,
) {
  const tickets = rows
    .filter((r) => r.units > 0)
    .map((r) => {
      const value = round(r.ending * fraction);
      const placed = Math.min(value, round((r.lot?.sweep ?? 0) * fraction));
      const cash = Math.min(value - placed, round((r.lot?.cash ?? 0) * fraction));
      return { ticket: r.ticket, age: r.age, value, cash, sweep: placed };
    });
  return { tickets, sweep, placed: tickets.reduce((n, r) => n + r.sweep, 0) };
}

export function transferable(source: BrokerageContract | undefined, target: BrokerageContract | undefined) {
  if (
    !source ||
    !target ||
    source.options ||
    source.margin ||
    source.crypto ||
    source.robo ||
    source.credit ||
    source.annuity ||
    source.research
  )
    return false;
  return !source.sweep || source.sweep.adoption === target.sweep?.adoption;
}

// A delivery is a two-sided reassignment of retained units after the county
// contest. It cannot bid for the same switches or create extra households.
export function transferPositions(s: GameState, book: Services, locked: ReturnType<typeof lock>) {
  const to = locked.find((l) => l.d.delivery);
  if (!to?.d.delivery) return;
  const { month, order } = to.d.delivery;
  delete to.d.delivery;
  const from = locked.find((l) => l.d.id === order.source);
  const w = from?.last?.wealth,
    b = w?.broker,
    p = from?.b.terms.route;
  const pending = 'Settle sales first. Resubmit after a trading pause';
  const reason = () => {
    if (
      !from ||
      !w ||
      !b ||
      !to.b.terms.wealth?.dealer ||
      !from.b.terms.wealth?.network ||
      p?.mode !== 'partner' ||
      p.counterparty !== order.provider ||
      month !== to.a.month ||
      !order.accepted ||
      ![to, from].every(
        (l) =>
          l.b.status === 'effective' &&
          !l.b.pending &&
          l.a.authority &&
          l.a.operational &&
          l.a.staffing &&
          l.a.funding &&
          l.b.terms.wealth &&
          (endsIn(l.b) ?? 0) > month,
      )
    )
      return 'No effective two-sided permission';
    if (
      from.last?.queue ||
      from.last?.unpaid ||
      from.last?.custody?.debt ||
      b.margin ||
      b.bankPledge ||
      b.dealerPledge ||
      b.annuity ||
      b.crypto ||
      b.robo ||
      b.dealerLoss ||
      from.last?.custody?.pending
    )
      return 'Open liens, obligations or nonportable products';
    const src = from.b.terms.wealth.network.brokerage;
    if (s.runs.player.months || s.runs.player.rate) return 'Defer custody transfer during a deposit run';
    if (
      !transferable(src, to.b.terms.wealth.dealer.brokerage) ||
      (src?.sweep &&
        (!b.live.some((x) => x.product === 'sweep') ||
          !to.last?.wealth?.broker?.live.some((x) => x.product === 'sweep')))
    )
      return 'No matching portable election';
    if (b.pending) return pending;
    if (
      from.b.terms.wealth.large !== to.b.terms.wealth.large ||
      w.rows.some((r) => r.units && r.price !== to.a.price)
    )
      return 'Ticket mix or signed prices differ';
    return null;
  };
  const blocked = reason();
  let units = 0;
  if (!blocked && from && w && from.a.opening) {
    const rows = book.markets
      .filter((m) => m.pool === 'wealth')
      .map((m) => ({
        source: m.awards.find((r) => r.id === order.source),
        target: m.awards.find((r) => r.id === to.d.id),
      }));
    const room = Math.max(0, to.a.room - rows.reduce((v, r) => v + (r.target?.won ?? 0), 0));
    const held = rows.reduce((v, r) => v + (r.source?.stock ?? 0) - (r.source?.won ?? 0), 0);
    const rate = Math.min(order.consent * order.portable * (1 - order.disputed), held > 0 ? room / held : 0);
    for (const { source, target } of rows) {
      if (!source || !target) continue;
      const move = Math.max(0, source.stock - source.won) * rate;
      source.stock -= move;
      source.lost += move;
      target.stock += move;
      target.won += move;
      target.asked += move;
      target.competitive += move;
      units += move;
    }
  }
  const fraction = from?.a.opening ? Math.min(1, units / from.a.opening) : 0;
  const assets = (small: boolean) =>
    w?.rows.reduce((n, r) => n + ((r.ticket === 1) === small ? round(r.ending * fraction) : 0), 0) ?? 0;
  const message =
    blocked ??
    (!units
      ? 'No portable units or available capacity'
      : 'Delivered ' + units.toFixed(3) + ' units. Retain all other mandates and claims.');
  s.businesses.events.push({ id: to.d.id, month, message });
  s.changes.push({
    area: 'corporate',
    month,
    kind: 'action',
    mode: 'manual',
    control: 'business.brokerDealer.delivery',
    to: message,
    unit: 'text',
  });
  return {
    pause: blocked === pending,
    movement: units
      ? {
          month,
          order,
          target: to.d.id,
          units,
          small: assets(true),
          large: assets(false),
          linked: (w?.linked ?? 0) * fraction,
          existing: from?.d.ownership?.existing ?? null,
          basis: deliveryBasis(w?.rows ?? [], fraction, !!from?.b.terms.wealth?.network?.brokerage?.sweep),
        }
      : null,
    source: order.source,
  };
}
