import { boxTerms, treasuryTerms, treasuryOrder } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { Desk, ServiceClose } from './service';
import { roundHalfAway as round } from '../core/money';
import { leafOf } from '../accounting/coa';
import { periodRecord } from '../accounting/ledger';
import { blockedModule, deliveredValue, survivingLegacy, sweepAmounts } from './treasury';

const money = (n: number) => Number.isSafeInteger(n) && n >= 0;
export function invalidInvoice(c: Catalog, s: GameState, d: Desk, h: ServiceClose, previous?: ServiceClose) {
  const t = h.treasury;
  if (!t) return h.terms !== undefined || !!d.modules?.some((m) => m.paid < h.month);
  if (
    d.pool !== 'treasury' ||
    typeof h.scanner !== 'boolean' ||
    !Number.isFinite(t.sofr) ||
    !treasuryTerms.safeParse(t.terms).success ||
    t.yieldRate !== Math.max(0, t.sofr + t.terms.spread) ||
    JSON.stringify(t.terms) !== JSON.stringify(h.terms) ||
    !Array.isArray(h.modules) ||
    !Array.isArray(t.uses) ||
    h.modules.length !== t.uses.length ||
    new Set(h.modules).size !== h.modules.length
  )
    return true;
  if (
    ![
      t.notice,
      t.eligible,
      t.basis,
      t.retained,
      t.credit,
      t.basic,
      t.basicNet,
      t.offset,
      t.analysis,
      t.increment,
      t.hard,
      t.concession,
      t.collected,
      t.partner,
      t.processing,
      t.interfaces,
      t.openingRepo,
      t.openingFund,
      t.returned,
      t.withdrawn,
      t.repo,
      t.fund,
      t.pledge,
      t.externalYield,
      t.interest,
      t.requested,
    ].every(money) ||
    ![t.rate, t.quality, t.value, t.clients, t.middle, t.yieldRate].every((x) => Number.isFinite(x) && x >= 0) ||
    t.middle !== t.clients * t.terms.middle ||
    t.clients > h.served ||
    t.quality > 1
  )
    return true;
  const cfg = c.config.treasury;
  const payables = t.uses.some((u) => u.name === 'integratedPayables');
  if (payables) {
    const base = t.payablesBase, cards = h.commercialCards;
    if (!base || !Number.isFinite(base.accounts) || base.accounts < 0 || !money(base.balance) ||
      cards === undefined || !Number.isFinite(cards) || cards < 0) return true;
    const prior = s.entityBooks?.services?.desks.findLast((desk) => desk.issuing && desk.history.some((entry) => entry.month === h.month - 1))?.history
      .find((entry) => entry.month === h.month - 1)?.issuing;
    if (cards && prior && cards !== prior.books[1]?.active) return true;
    const other = t.uses.some((u) => u.name !== 'integratedPayables' && u.units > 0);
    if (t.clients > base.accounts || (!other && t.clients > cards) ||
      t.basis !== (base.accounts ? round(base.balance * t.clients / base.accounts) : 0)) return true;
    if ((h.authority && h.operational) || previous || h.month === d.paid + 1) {
      const eligible = h.authority && h.operational
        ? h.served * t.terms.adoption
        : Math.min(h.served, (previous?.treasury?.clients ?? 0) * (h.opening ? Math.max(0, 1 - h.lost / h.opening) : 0));
      if (t.clients !== Math.min(eligible, base.accounts, other ? Infinity : cards)) return true;
    }
  } else if (t.payablesBase !== undefined) return true;
  if (t.notice !== (h.notice ?? 0) || t.quality !== (h.workload ? h.done / h.workload : 1)) return true;
  const route = s.businesses.cases.find((b) => b.id === d.id)?.terms.route;
  const share = route?.mode === 'partner' ? route.bankShare : 1;
  let vendor = 0;
  const amounts = sweepAmounts(t.basis, t.terms.fraction, t.terms.sweep, t.repo, t.yieldRate);
  if (
    (t.repo && t.pledge < t.repo) ||
    (t.repo && t.fund) ||
    (t.fund !== amounts.fund && t.requested) ||
    (t.requested && amounts.requested !== t.requested) ||
    t.interest !== amounts.interest ||
    t.externalYield !== amounts.externalYield ||
    t.repo + t.fund > t.requested ||
    t.openingRepo + t.openingFund !== t.returned + t.withdrawn ||
    (previous &&
      (t.openingRepo !== (previous.treasury?.repo ?? 0) || t.openingFund !== (previous.treasury?.fund ?? 0)))
  )
    return true;
  if (
    !money(t.legacy) ||
    !Number.isFinite(t.legacyClients) ||
    t.legacyClients < 0 ||
    t.legacyClients > h.served - t.clients ||
    ((previous || h.month === d.paid + 1) &&
      t.legacyClients !==
        survivingLegacy(h.opening, h.lost, h.served, t.clients, previous?.treasury?.legacyClients ?? 0))
  )
    return true;
  const domestic = t.uses.some((u) => u.name === 'domesticWire');
  let hard = round(t.legacyClients * c.config.service.pools.treasury.fee * c.config.service.pricing[h.price]),
    analysis = 0,
    cost = 0,
    discount = 0;
  if (hard !== t.legacy) return true;
  for (const [i, u] of t.uses.entries()) {
    const def = u.name==='integratedPayables'?cfg.payables:cfg.modules[u.name];
    if (!def || !d.modules?.some((m) => m.name === u.name && m.id === h.modules?.[i] && m.paid < h.month))
      return true;
    if (u.blocked !== blockedModule(u.name, h.scanner, domestic,h.commercialCards) || (u.blocked && h.operational)) return true;
    const units =
      (u.blocked || (u.name === 'sweep' && !t.repo && !t.fund)
        ? 0
        : u.name==='integratedPayables'?Math.min(t.clients,h.commercialCards??0):t.clients + t.middle * (cfg.middleUnits - 1)) * def.units;
    const list = round(units * def.price * c.config.service.pricing[h.price]);
    if (
      u.units !== units ||
      u.charge !== round(list * (1 - t.terms.concession)) ||
      u.cost !== round(units * def.cost * h.prices)
    )
      return true;
    const sub = s.businesses.cases.find((b) => b.id === h.modules?.[i])?.terms.route;
    if (u.share !== (sub?.mode === 'partner' ? sub.bankShare : 1)) return true;
    vendor += (1 - u.share) * u.charge * (def.hard ? 1 : t.analysis ? t.increment / t.analysis : 0);
    if (def.hard) hard += u.charge;
    else analysis += u.charge;
    cost += u.cost;
    discount += list - u.charge;
  }
  return (
    t.value !== deliveredValue(c, h, t) ||
    t.clients > 0 !== t.uses.some((u) => u.units > 0) ||
    (t.clients ? t.retained + t.repo + t.fund !== t.basis : t.retained + t.repo + t.fund !== 0) ||
    t.partner !== t.collected - round((t.collected - vendor) * share) ||
    t.hard !== hard ||
    t.analysis !== analysis ||
    t.processing !== cost ||
    t.concession !== discount ||
    t.eligible !== round(t.retained * cfg.collected) ||
    t.credit !== round((t.eligible * t.rate) / 12) ||
    t.offset > t.credit ||
    t.basicNet > t.basic ||
    t.increment > t.analysis ||
    t.offset + t.increment + t.basicNet !== t.basic + t.analysis ||
    t.collected !== t.hard + t.increment ||
    h.gross !== t.collected ||
    h.revenue !== t.collected - t.partner ||
    h.payout !== round(h.revenue * c.config.service.pools.treasury.payout) ||
    t.interfaces !== cfg.interface * t.uses.length
  );
}

export function invalidTreasury(c: Catalog, s: GameState, next: number, packet: boolean, tick: boolean) {
  const boxes = s.entityBooks?.boxes ?? [],
    desks = s.entityBooks?.services?.desks ?? [];
  if (!Array.isArray(boxes) || new Set(boxes.map((b) => b.terms.office)).size !== boxes.length) return true;
  for (const b of boxes) {
    if (
      !boxTerms.safeParse(b.terms).success ||
      !money(b.changed) ||
      b.changed > next ||
      (b.own !== undefined && (!money(b.own) || (b.changed !== next && (b.terms.mode === 'manual') && b.own <= b.terms.rent))) ||
      !money(b.occupied) ||
      !Array.isArray(b.history) ||
      b.occupied !== (b.history.at(-1)?.occupied ?? 0)
    )
      return true;
    for (let k = tick ? Math.max(0, b.history.length - 1) : 0; k < b.history.length; k++) {
      const h = b.history[k],
        q = c.config.treasury.boxes;
      if (
        !h ||
        !Object.values(h).every(money) ||
        h.month !== next - b.history.length + k ||
        h.office !== b.terms.office ||
        h.capacity > q.capacity ||
        h.occupied > h.capacity ||
        h.released !== Math.max(0, h.opening - h.occupied) ||
        (k > 0 && b.history[k - 1]?.occupied !== h.opening) ||
        h.income !== h.occupied * h.rent ||
        h.cost !== h.capacity * q.space + h.occupied * q.perBox + Math.max(0, h.opening - h.capacity) * q.release
      )
        return true;
    }
  }
  for (const d of desks) {
    if (
      (d.changed !== undefined && (!money(d.changed) || d.changed > next)) ||
      (d.terms && !treasuryTerms.safeParse(d.terms).success) ||
      (d.transfer &&
        (!treasuryOrder.safeParse(d.transfer).success ||
          d.transfer.id !== d.id ||
          d.transfer.month !== next ||
          d.exit === undefined)) ||
      (d.modules && new Set(d.modules.map((m) => m.id)).size !== d.modules.length)
    )
      return true;
  }
  const howMuch = (month: number, key: 'repo' | 'interest') =>
    desks.reduce((n, d) => n + (d.history.findLast((h) => h.month === month)?.treasury?.[key] ?? 0), 0);
  if ((s.bank.borrowings.customerRepo ?? 0) !== howMuch(next - 1, 'repo')) return true;
  const account = s.bank.borrowings.customerRate;
  if (account !== undefined && (!Number.isFinite(account) || account < 0)) return true;
  if (
    next &&
    periodRecord(s.bank.ledger, next - 1).activity[leafOf(c.chart, c.roles.serviceCharges)] !==
      -s.bank.fees.serviceCharges.reduce((x, y) => x + y, 0)
  )
    return true;
  for (let m = tick || packet ? Math.max(0, next - 1) : 0; m < next; m++) {
    const r = periodRecord(s.bank.ledger, m);
    if (
      r.closing[leafOf(c.chart, '2215')] !== -howMuch(m, 'repo') ||
      r.activity[leafOf(c.chart, '5215')] !== howMuch(m, 'interest')
    )
      return true;
  }
  return false;
}
