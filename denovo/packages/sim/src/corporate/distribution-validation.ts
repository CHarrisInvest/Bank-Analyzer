import { ownersAt } from './register';
import { commonFlow } from './common';
import {preferredCost} from './terms';
import {flowsAt} from './terms';
import { dividendSchema, groupConfig } from '@denovo/config';
import { openPeriod, periodRecord } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import type { Catalog } from '../bank/catalog';
import { MONTHS_PER_QUARTER as Q, MONTHS_PER_YEAR as Y } from '../core/time';
import type { GameState } from '../game/state';
import { authority, policyAmount, shares } from './dividends';
import { parentCatalog } from './books';

/** A checksum cannot prove that a payable belongs to this issuer, has
 * authority or was paid just once. Reconcile to the closed legal records. */
export function distributionProblem(c: Catalog,s: GameState,projection = false,tick = false) {
  const invalid = 'Invalid distribution authority, schedule or payment';
  const d = s.distributions;
  const next = openPeriod(s.bank.ledger);
  const rules = c.config.governance.distributions;
  const formed = s.organization.entities[1]?.since ?? Infinity;
  if (!d || ![d.mandates,d.orders,d.events].every(Array.isArray) || !Number.isSafeInteger(d.next) ||
      d.next < 1 || (!projection && d.next !== d.orders.length+1) || new Set(d.mandates.map(m => m.command.entity)).size !== d.mandates.length) return invalid;
  for (const m of d.mandates) {
    if (!dividendSchema.safeParse(m.command).success || m.command.action !== 'policy' || !authority(s,m) ||
        JSON.stringify(m.holders) !== JSON.stringify(s.organization.entities[m.command.entity-1]?.owners)) return invalid;
  }
  let id = 0;
  for (const o of d.orders) {
    const m = o.mandate;
    const p = m.command;
    const r = o.review;
    const live = ['pending','approved','scheduled'].includes(o.status);
    // Player submissions in the exchange month precede legal effectiveness.
    // The first instruction under the new register can arrive next month.
    const holders = o.internal ? s.organization.entities[0]?.owners : ownersAt(s,m.since-1);
    if (o.id <= id || o.id >= d.next || (!projection && o.id !== id+1) ||
        ![o.amount,o.id,o.requested,o.execute,o.earnings,m.since].every(Number.isSafeInteger) ||
        o.requested < m.since || o.requested > next || o.execute < o.requested || o.amount < 0 ||
        o.entity !== p.entity || o.internal !== (o.entity === 1 && o.requested > formed) ||
        (o.entity === 2 && o.requested < formed) || (!projection && JSON.stringify(m.holders) !== JSON.stringify(holders)) ||
        (!tick && !dividendSchema.safeParse(p).success) || p.lag > rules.maxLag ||
        ((!projection || live) && !authority(s,m))) return invalid;
    id = o.id;
    if (p.action === 'special' ? p.amount !== o.amount || m.since !== o.requested :
        o.requested % Q || o.amount !== (policyAmount(p.policy,o.earnings,shares(m),Math.floor((o.requested-m.since)/Y)) ?? 0) ||
        (o.declared !== null && o.amount > p.limit)) return invalid;
    if (r && (!Number.isSafeInteger(r.filed) || !Number.isSafeInteger(r.decides) ||
        typeof r.nonObjection !== 'boolean' || typeof r.excess !== 'boolean' ||
        !['pending','approved','denied','cancelled'].includes(r.result) || r.filed < o.requested || r.filed >= next || ![rules.review,rules.extended].includes(r.decides-r.filed) ||
        r.expires !== r.decides + rules.validity || (!r.excess && !r.nonObjection) || (r.excess && !p.seekExcess) ||
        (r.result === 'pending' && (o.status !== 'pending' || r.decides < next)) ||
        (r.result === 'approved' && r.decides >= next))) return invalid;
    if (!projection && !tick) {
      const end = o.requested - o.requested % Q;
      const earnings = o.entity === 1 ? s.bank.ledger.periods.slice(Math.max(1,end-Q+1),end+1)
        .reduce((v,row) => v+row.netIncome,0) : s.governance.quarters.find(q => q.month === end-1)?.income ?? 0;
      if (o.earnings !== earnings-preferredCost(s.bank.finance,end-Q,end,o.entity===1)) return invalid;
    }
    if (o.execute !== Math.max(p.action === 'special' ? p.declare : o.requested,r?.decides ?? 0) ||
        (live && o.execute < next) || (o.status === 'approved' && r?.result !== 'approved') ||
        (o.status === 'pending' && r?.result !== 'pending')) return invalid;
    if (o.declared !== null) {
      if (!o.amount || o.declared !== o.execute || o.declared >= next || o.due !== o.declared+p.lag ||
          (r && (r.result !== 'approved' || o.declared >= r.expires)) ||
          (o.entity === 1 && o.declared < c.config.capital.deNovo.months && !r?.nonObjection) ||
          (o.paid === null ? o.status !== (o.due < next ? 'arrears' : 'declared') :
            o.status !== 'paid' || o.paid < o.due || o.paid >= next)) return invalid;
    } else if (o.paid !== null || o.due !== null || (!live && !['denied','cancelled','omitted'].includes(o.status))) return invalid;
    if (!projection && !tick) {
      const events = d.events.filter(e => e.id === o.id);
      if (events.at(-1)?.status !== o.status || events.at(-1)?.reason !== o.reason ||
        events.filter(e => e.status === 'declared').length !== Number(o.declared !== null) ||
        events.filter(e => e.status === 'paid').length !== Number(o.paid !== null) ||
        events.some(e => (e.status === 'paid' && e.month !== o.paid) || (e.status === 'declared' && e.month !== o.declared))) return invalid;
    }
  }
  for (let month = tick || projection ? next-1 : 0; month < next; month++) {
    if (month < 0) continue;
    const sum = (f: (o: typeof d.orders[number]) => boolean) => d.orders.reduce((v,o) => v + (f(o) ? o.amount : 0),0);
    const owed = (o: typeof d.orders[number]) => o.declared !== null && o.declared <= month && (o.paid === null || o.paid > month);
    const b = periodRecord(s.bank.ledger,month);
    if (-Number(b.closing[leafOf(c.chart,groupConfig.dividendPayable)]) !== sum(o => o.entity === 1 && owed(o)) ||
        b.equityMoves.filter(a => a.source === 'bank.dividendDeclared').reduce((v,a) => v-a.amount,0) !==
          sum(o => o.entity === 1 && o.declared === month)) return invalid;
    if (month >= formed && s.organization.parent) {
      const chart = parentCatalog(c).chart;
      const owner = periodRecord(s.organization.parent.ledger,month);
      if (owner.closing[leafOf(chart,groupConfig.dividendDue.code)] !== sum(o => o.internal && owed(o)) ||
          -Number(owner.closing[leafOf(chart,groupConfig.dividendPayable)]) !== sum(o => o.entity === 2 && owed(o))) return invalid;
    }
    if (!projection) {
      const row = s.closes[month];
      const equityFlow=(id:number)=>flowsAt(s.bank.finance,month,id).reduce((v,p)=>v+
        (p.source==='bank.contribution'||p.source.startsWith('preferred.')?
          p.debit===c.roles.cash?p.amount:p.credit===c.roles.cash?-p.amount:0:0),0);
      if (row?.bank.flows.financing.capitalAndDistributions !== equityFlow(1)+(commonFlow(s,month,1)?.net??0)+(row?.parent?.review?.settled ?? 0) -
          sum(o => o.entity === 1 && o.paid === month) ||
          (row.parent?.flows.financing.capitalAndDistributions ?? 0) !== equityFlow(2)+(commonFlow(s,month,2)?.net??0)-sum(o => o.entity === 2 && o.paid === month)) return invalid;
    }
  }
  if (!projection && !tick) for (const q of s.governance.quarters) {
    if (q.distributions !== d.orders.reduce((v,o) => v + (!o.internal && o.paid !== null &&
      o.paid > q.month-Q && o.paid <= q.month ? o.amount : 0),0)) return invalid;
  }
  return null;
}
