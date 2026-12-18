import { scale } from './register';
import { allocate, cents } from '../core/money';
import {preferredCost} from './terms';
import type { Catalog } from '../bank/catalog';
import { createCalendar, MONTHS_PER_YEAR as Y, MONTHS_PER_QUARTER as Q } from '../core/time';
import { monthIndex } from '../core/ids';
import type { GameState } from '../game/state';
import { allocations, shares, type Distributions } from './dividends';
import { capacity } from './payout';

export function compactDistributions(s: GameState): Distributions {
  const d = s.distributions;
  const first = s.meta.monthIndex - Y - s.meta.monthIndex % Q;
  return { ...d, events:[], orders:d.orders.filter(o =>
    o.requested === s.meta.monthIndex || (o.declared !== null && (o.declared >= first || o.paid === null || o.paid >= first)) ||
    ['scheduled','pending','approved'].includes(o.status)) };
}
export function projectedDistributions(s: GameState) {
  const month = s.meta.monthIndex - 1;
  return s.distributions.events.filter(e => e.month === month).map(e => {
    const o = s.distributions.orders.find(o => o.id === e.id);
    return { ...e, entity:o?.entity, internal:o?.internal, amount:o?.amount };
  });
}

/** Declaration history follows the common across the one-for-one exchange.
 * Keep subsidiary declarations separate. Cash return follows the payment date. */
export function dividendHistory(c: Catalog,s: GameState,scope: 'bank'|'parent'|'company') {
  const calendar = createCalendar(c.config.game.startDate);
  const since = s.organization.entities[1]?.since ?? Infinity;
  const start = scope === 'parent' ? since : 0;
  const stop = s.meta.monthIndex;
  const orders = s.distributions.orders.filter(o => scope === 'company' ? !o.internal : o.entity === (scope === 'bank' ? 1 : 2));

  const unit=(sinceMonth:number)=>scale(s,sinceMonth-1,scope==='bank'?Math.min(since-1,stop-1):stop-1);
  const years = [];
  const events = [];
  let last = 0, suspended = false, streak = 0, base = 0;
  for (let from = start; from < stop;) {
    const year = calendar.year(monthIndex(from));
    const january = from - calendar.monthOfYear(monthIndex(from)) + 1;
    const end = Math.min(stop,january+Y);
    const partial = from !== january || end !== january+Y;
    let regularDps=0,specialDps=0;
    let ordinary = 0, special = 0, paid = 0, earnings = 0;
    for (let m = from; m < end; m++) {
      const ledger = scope !== 'bank' && m >= since ? s.organization.parent?.ledger : s.bank.ledger;
      earnings += ledger?.periods[m-(ledger.firstPeriod ?? -1)]?.netIncome ?? 0;
    }
    earnings-=preferredCost(s.bank.finance,from,end,scope==='bank');
    for (const o of orders) {
      if (o.paid !== null && o.paid >= from && o.paid < end) paid += o.amount;
      if (o.declared === null || o.declared < from || o.declared >= end) continue;
      if (o.mandate.command.action === 'special') {special += o.amount;specialDps+=o.amount/shares(o.mandate)/unit(o.mandate.since);}
      else {ordinary+=o.amount;regularDps+=o.amount/shares(o.mandate)/unit(o.mandate.since);}
    }
    for (let m = from; m < end; m++) {
      if (m % Q !== Q-1) continue;
      const declared = orders.filter(o => o.declared !== null && o.declared > m-Q && o.declared <= m &&
        o.mandate.command.action === 'policy');
      const dps = declared.reduce((v,o) => v+o.amount/shares(o.mandate)/unit(o.mandate.since),0);
      if (dps || last) {
        const kind = !dps ? 'suspension' : suspended ? 'resumption' : !last ? 'initiation' :
          dps < last ? 'cut' : dps > last ? 'increase' : 'unchanged';
        events.push({ month:declared.at(-1)?.declared ?? m,kind,dps,previous:last });
        suspended = !dps;
      }
      last = dps;
    }
    if (!partial) {
      streak = base > 0 && regularDps > base ? streak + 1 : 0;
      base = regularDps;
    }
    years.push({ year,partial,earnings,ordinary,special,paid,regularDps,specialDps,streak,
      payout:earnings > 0 ? (ordinary+special)/earnings : null,retained:earnings-ordinary-special });
    from = end;
  }
  return { years, events };
}
export function distributionView(c: Catalog,s: GameState,amount = 0) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw Error('Invalid dividend amount');
  const month = s.meta.monthIndex;
  const prior = s.organization.parent?.review;
  const limits = s.organization.entities.map(e => {
    const mandate = s.distributions.mandates.find(m => m.command.entity === e.id)?.command;
    const ordinaryLimit = mandate?.action === 'policy' && mandate.policy.kind !== 'none' ? mandate.limit : 0;
    const measured = { bank:s.bank.capital, targets:s.settings.capitalTargets, group:prior ?
      { capital:prior.capital, plan:prior.plan, debt:prior.debt, size:prior.size } : null };
    return { ordinaryLimit, measured, ...capacity(c,s,month,
      {entity:e.id === 1 ? 1 : 2,internal:e.id !== s.organization.issuer,amount},false,false,true) };
  });
  // First honor the exact cohort settlement, then divide its cents
  // among the beneficial owners of that dated claim.
  function entitlements(o: Distributions['orders'][number]) {
    if (o.internal || o.declared === null) return [];
    const row = s.common.registers.findLast(r => r.month <= o.mandate.since-1);
    if (!row) throw Error('No dividend register');
    return allocations(o).flatMap(a => {
      const positions = row.positions.filter(p => p.holder === a.holder);
      if (!positions.length) return [];
      const amounts = allocate(cents(a.amount), positions.map(p => p.shares));
      return positions.map((p,i) => ({...p, amount: amounts[i]}));
    });
  }
  return structuredClone({ ...s.distributions, limits,
    orders:s.distributions.orders.map(o => ({ ...o, entitlements:entitlements(o), allocations:allocations(o), dps:o.amount/shares(o.mandate),
      payout:o.earnings > 0 ? o.amount/o.earnings : null })),
    bank:dividendHistory(c,s,'bank'),parent:dividendHistory(c,s,'parent'),company:dividendHistory(c,s,'company') });
}
