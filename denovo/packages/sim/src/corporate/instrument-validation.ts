import { ratings, groupConfig, instrumentCommand, issueSchema } from '@denovo/config';
import { openPeriod, periodRecord } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { IndustryModel } from '../industry/model';
import { parentCatalog } from './books';
import { proposal } from './instruments';
import { couponMargin, junior, tierTwo, validIssue, netDebit } from './terms';

export function financeProblem(
  c: Catalog,
  s: GameState,
  industry: IndustryModel | null,
  projection = false,
  tick = false,
) {
  const r = c.config.instruments;
  const bad = 'Unreconciled financing mandate, issue, payment or issuer exposure';
  const f = s.bank.finance;
  if (
    !f ||
    ![f.holdings, f.orders, f.issues, f.events, f.postings].every(Array.isArray) ||
    !Number.isSafeInteger(f.next) ||
    f.next < 1 ||
    (!projection && f.orders.length !== f.next - 1)
  )
    return bad;
  const next = openPeriod(s.bank.ledger);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const integer = (n: number) => Number.isSafeInteger(n) && n >= 0;
  const ids = new Set<number>();
  for (const [index, o] of f.orders.entries()) {
    if (
      !integer(o.id) ||
      o.id >= f.next ||
      (!projection && o.id !== index + 1) ||
      !integer(o.filed) ||
      o.filed > next ||
      o.due !== o.filed + r.review ||
      !['pending', 'settled', 'denied'].includes(o.status) ||
      (o.status === 'pending') !== o.due >= next ||
      !instrumentCommand.safeParse(o.command).success
    )
      return bad;
    if (
      o.command.action === 'buyBond' &&
      (!o.bond ||
        o.bond.issuer !== o.command.issuer ||
        o.bond.month !== o.filed ||
        o.bond.name !== industry?.banks[o.command.issuer]?.name ||
        !integer(o.bond.supply) ||
        !integer(o.bond.room))
    )
      return bad;
    const p = proposal(o);
    const minute = s.governance.minutes.find((v) => v.month === o.filed && same(v.proposal, p) && v.accepted);
    if (
      !minute ||
      minute.effective !== (o.status === 'settled' ? o.due : null) ||
      minute.entity !== o.command.entity
    )
      return bad;
    if (o.command.action === 'issue') {
      const q = o.quote;
      if (
        !q ||
        !validIssue(o.command, r) ||
        !q.available ||
        q.month !== o.filed ||
        !integer(q.subscribed) ||
        q.subscribed > o.command.amount ||
        q.net !== q.proceeds - q.legal - q.underwriting ||
        q.coupon !== Math.max(0, q.benchmark + q.spread) + q.margin ||
        q.margin !== couponMargin(o.command, Math.max(0, q.benchmark + q.spread)) ||
        (o.status === 'settled') !== f.issues.some((i) => i.id === o.id)
      )
        return bad;
    } else if (o.quote) return bad;
  }
  for (const i of f.issues) {
    const t = i.terms;
    if (
      !issueSchema.safeParse(t).success ||
      !validIssue(t, r) ||
      !integer(i.start) ||
      i.start >= next ||
      !integer(i.par) ||
      i.par > i.quote.subscribed ||
      !integer(i.accrued) ||
      !Number.isSafeInteger(i.adjustment) ||
      !Number.isFinite(i.coupon) ||
      i.coupon < 0 ||
      ids.has(i.id) ||
      !integer(i.id) ||
      i.id >= f.next ||
      i.maturity !== (t.months ? i.start + t.months : null) ||
      i.purchased > r.marketLimit * i.quote.subscribed ||
      i.tendered > r.tenderMax * i.quote.subscribed ||
      !integer(i.tendered) ||
      !integer(i.purchased) ||
      (i.retired !== null && (!integer(i.retired) || i.retired >= next || i.par || i.adjustment || i.accrued)) ||
      (i.nextReset === null) !== (t.rate === 'fixed') ||
      (i.nextReset !== null && (!integer(i.nextReset) || (i.retired === null && i.nextReset < next))) ||
      ((t.rate === 'fixed' || next <= i.start + (t.rate === 'floating' ? 3 : r.reset)) &&
        i.coupon !== i.quote.coupon) ||
      i.eligible !==
        (junior(t) && i.missed === null
          ? tierTwo(i.par, t.months, i.maturity === null ? null : i.maturity - next + 1, r)
          : 0)
    )
      return bad;
    ids.add(i.id);
    if (!projection) {
      const o = f.orders[i.id - 1];
      if (!tick) {
        let rate = i.quote.coupon;
        let reset = t.rate === 'fixed' ? null : i.start + (t.rate === 'floating' ? 3 : r.reset);
        for (const e of f.events)
          if (e.id === i.id && e.rate !== undefined) {
            if (
              reset === null ||
              e.month !== reset ||
              e.month >= (i.retired ?? next) ||
              !Number.isFinite(e.rate) ||
              e.rate < 0
            )
              return bad;
            rate = e.rate;
            reset += t.rate === 'reset' ? r.reset : 3;
          }
        if (rate !== i.coupon || reset !== i.nextReset) return bad;
        let missed: number | null = null;
        for (const e of f.events)
          if (e.id === i.id && e.service) {
            if (e.month <= i.start || e.month >= next || (missed === null) !== (e.service === 'missed'))
              return bad;
            missed = e.service === 'missed' ? e.month : null;
          }
        if (missed !== i.missed) return bad;
        if (t.kind === 'preferred') {
          const paid = f.orders.filter(
            (o) => o.status === 'settled' && o.command.action === 'dividend' && o.command.id === i.id,
          );
          const last = paid.at(-1)?.due ?? null;
          const through = (i.retired ?? next) - 1;
          const date = through - ((through - i.start) % 3);
          if (last !== i.declared || i.skipped !== (date > i.start && date !== last ? date : null)) return bad;
        } else if (i.declared !== null || i.skipped !== null) return bad;
        let tendered = 0,
          purchased = 0;
        for (const order of f.orders) {
          const cmd = order.command;
          if (order.status !== 'settled' || !('id' in cmd) || cmd.id !== i.id) continue;
          if (cmd.action === 'purchase') purchased += cmd.amount;
          if (cmd.action === 'tender') tendered += cmd.amount;
        }
        if (tendered !== i.tendered || purchased !== i.purchased) return bad;
      }
      if (o?.status !== 'settled' || o.due !== i.start || !same(o.command, t) || !same(o.quote, i.quote))
        return bad;
    }
  }
  for (const h of f.holdings) {
    const o = f.orders[h.id - 1];
    if (
      !integer(h.grade) ||
      !ratings.scale[h.grade] ||
      !integer(h.issuer) ||
      !industry?.filed[h.issuer] ||
      !integer(h.bought) ||
      h.bought >= next ||
      h.due !== h.bought + r.bondTerm ||
      h.due < next ||
      !integer(h.par) ||
      !h.par ||
      ids.has(h.id) ||
      !integer(h.cost) ||
      !integer(h.accrued) ||
      !Number.isSafeInteger(h.mark) ||
      h.cost + h.mark < 0 ||
      !Number.isFinite(h.convexity) ||
      h.name !== industry.banks[h.issuer]?.name ||
      (!projection && h.failed !== (s.industry?.closed[h.issuer] ?? -1) >= 0) ||
      !Number.isFinite(h.yield) ||
      !Number.isFinite(h.duration) ||
      h.coupon !== r.bondCoupon ||
      (!projection &&
        (o?.command.action !== 'buyBond' ||
          o.command.issuer !== h.issuer ||
          o.command.amount !== h.par ||
          o.due !== h.bought ||
          o.status !== 'settled'))
    )
      return bad;
    ids.add(h.id);
  }
  for (const id of [1, 2] as const) {
    const ledger = id === 1 ? s.bank.ledger : s.organization.parent?.ledger;
    const issues = f.issues.filter((i) => i.terms.entity === id);
    if (!ledger) {
      if (issues.length) return bad;
      continue;
    }
    const chart = id === 1 ? c.chart : parentCatalog(c).chart;
    const balances: Record<string, number> = { '2240': 0, '2245': 0, '2246': 0, '3130': 0 };
    if (id === 2) {
      balances[groupConfig.parentDebt.code] = 0;
      balances[c.roles.accruedInterestPayable] = 0;
    } else {
      balances['1330'] = f.holdings.reduce((v, h) => v + h.cost, 0);
      balances['1335'] = f.holdings.reduce((v, h) => v + h.mark, 0);
    }
    for (const i of issues) {
      if (i.terms.kind === 'preferred') balances['3130'] = Number(balances['3130']) + i.adjustment - i.par;
      else {
        balances['2240'] = Number(balances['2240']) - i.eligible;
        balances['2246'] = Number(balances['2246']) + i.adjustment;
        const code = junior(i.terms) ? '2245' : groupConfig.parentDebt.code;
        balances[code] = Number(balances[code]) - i.par + i.eligible;
        if (id === 2)
          balances[c.roles.accruedInterestPayable] = Number(balances[c.roles.accruedInterestPayable]) - i.accrued;
      }
    }
    for (const [code, value] of Object.entries(balances))
      if (ledger.balances[leafOf(chart, code)] !== value) return bad;
    if (!projection && !tick)
      for (let m = id === 1 ? 0 : (s.organization.entities[1]?.since ?? next); m < next; m++) {
        const rows = f.postings.filter((p) => p.month === m && p.entity === id);
        const before = periodRecord(ledger, m - 1),
          after = periodRecord(ledger, m);
        for (const code of Object.keys(balances)) {
          const k = leafOf(chart, code);
          if (Number(after.closing[k]) - Number(before.closing[k]) !== netDebit(rows, code)) return bad;
        }
        const trust=id===1?s.entityBooks?.trusts?.reduce((sum,d)=>sum+(d.history.findLast(h=>h.month===m)?.receipts.reduce((n,r)=>n+(r.opening.pool.sale?0:r.flow.expense),0)??0),0)??0:0;
        if (after.activity[leafOf(chart, '5240')] !== netDebit(rows, '5240')+trust) return bad;
      }
  }
  if (
    !tick &&
    f.postings.some(
      (p) =>
        !integer(p.amount) ||
        !p.amount ||
        !integer(p.month) ||
        p.month >= next ||
        !integer(p.id) ||
        !p.id ||
        p.id >= f.next ||
        ![1, 2].includes(p.entity),
    )
  )
    return bad;
  return null;
}
