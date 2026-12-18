import { tradingProblem } from './trading-validation';
import { accessProblem, administrative, publicAction } from './access';
import { createCalendar } from '../core/time';
import { monthIndex } from '../core/ids';
import { roll } from '../bank/limitations';
import { offeringSchema } from '@denovo/config';
import { leafOf } from '../accounting/coa';
import { openPeriod, periodRecord } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { fromDollars, roundHalfAway } from '../core/money';
import type { GameState } from '../game/state';
import { parentCatalog } from './books';
import { proposal } from './common';
import { standalone } from './organization';
import { portion } from './payout';
import { registeredSale, retirement, program, excise, affiliate, tenderPrice } from './programs';
import { parAt, founding, ownershipTest, sharesAt } from './register';
import { transfer } from './subscriptions';
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export function commonProblem(c: Catalog, s: GameState, packet = false, tick = false) {
  const invalid = 'Inconsistent private financing or ownership history';
  const b = s.common,
    m = openPeriod(s.bank.ledger);
  if (
    !b ||
    !Array.isArray(s.access) ||
    !Array.isArray(b.orders) ||
    !Array.isArray(b.registers) ||
    !b.registers.length ||
    !Number.isSafeInteger(b.next) ||
    b.next < 1 ||
    (!packet && b.next !== b.orders.length + 1)
  )
    return invalid;

  if (!packet && !tick) {
    const stock = -Number(periodRecord(s.bank.ledger, -1).closing[leafOf(c.chart, c.roles.commonStock)]);
    const bank = standalone(c, stock).entities[0];
    if (!bank || !same(b.registers[0], founding(c, bank.owners))) return invalid;
  }
  if (!packet && b.registers.length !== 1 + b.orders.filter((o) => o.result).length) return invalid;
  const formed = s.organization.entities[1]?.since ?? Infinity;
  for (const [i, row] of b.registers.entries()) {
    if (tick && i < b.registers.length - 1) continue;
    if (
      !row ||
      row.month >= m ||
      !Number.isSafeInteger(row.shares) ||
      row.shares <= 0 ||
      (i && row.month <= Number(b.registers[i - 1]?.month)) ||
      new Set(row.positions.map((p) => p.id)).size !== row.positions.length ||
      row.positions.some(
        (p) =>
          (p.holder === 'retail'
            ? !Number.isSafeInteger(p.records) || !p.records || p.records < 1 || p.records > p.shares
            : p.records !== undefined) ||
          !p.id ||
          !Number.isSafeInteger(p.shares) ||
          p.shares <= 0,
      ) ||
      row.positions.reduce((n, p) => n + p.shares, 0) !== row.shares
    )
      return invalid;
  }
  for (const [i, o] of b.orders.entries()) {
    if (tick && o.closed !== null && o.closed < m - 1) continue;
    const t = o.terms;
    if (
      (t.until !== undefined && !o.previous && t.until >= o.filed + c.config.governance.expires) ||
      o.illustrative !== undefined ||
      (o.previous !== undefined &&
        (!['market', 'atm'].includes(t.action) ||
          t.settle !== o.filed + 1 ||
          !t.until ||
          (!packet &&
            (b.orders[i - 1]?.id !== o.previous ||
              b.orders[i - 1]?.status !== 'settled' ||
              b.orders[i - 1]?.closed !== o.filed ||
              !same(t, {
                ...b.orders[i - 1]?.terms,
                settle: o.filed + 1,
                shares: b.orders[i - 1]?.final?.unfilled,
              }))))) ||
      !offeringSchema.safeParse(t).success ||
      (!packet && o.id !== i + 1) ||
      o.id >= b.next ||
      !Number.isSafeInteger(o.filed) ||
      o.filed < 1 ||
      o.filed > m ||
      t.settle <
        o.filed +
          (o.previous
            ? 1
            : publicAction(t.action)
              ? c.config.access.review
              : t.action === 'repurchase'
                ? c.config.governance.distributions.extended
                : c.config.governance.distributions.review) ||
      t.settle > o.filed + c.config.governance.expires ||
      t.issuer !== (o.filed > formed ? 2 : 1) ||
      o.quote.q.month !== o.filed - 1 ||
      !['pending', 'settled', 'expired', 'cancelled', 'failed'].includes(o.status) ||
      (o.status === 'pending'
        ? o !== b.orders.at(-1) || t.settle < m || o.closed !== null
        : o.closed === null ||
          o.closed > m ||
          o.closed < o.filed ||
          (o.status !== 'cancelled' && o.closed !== t.settle)) ||
      !!o.result !== (o.status === 'settled' && !administrative(t.action)) ||
      (o.status === 'settled' && publicAction(t.action) && o.clearance !== 'approved')
    )
      return invalid;
    if (!packet || o.status === 'pending') {
      const p = proposal(c, o);
      const vote = s.governance.minutes.find((v) => v.accepted && v.authorized && same(v.proposal, p));
      if (
        !vote ||
        vote.month !== o.filed ||
        vote.withdrawn !== (o.status === 'cancelled') ||
        vote.effective !== (o.status === 'settled' ? t.settle : null) ||
        o.opening !== sharesAt(s, o.previous ? o.filed : o.filed - 1)
      )
        return invalid;
    }
    if (publicAction(t.action)) {
      const reviewed = (o.closed ?? m) > t.settle - 1;
      if (
        !!o.review !== reviewed ||
        (o.review &&
          (o.review.month !== t.settle - 1 ||
            o.review.through !== t.settle - 2 ||
            (o.review.denial !== null && o.status === 'settled')))
      )
        return invalid;
      if (o.status === 'pending' && o.clearance !== (reviewed ? (o.review?.denial ? 'denied' : 'approved') : 'pending'))
        return invalid;
      if (!packet && t.tier) {
        for (const date of [o.filed, ...(o.status === 'settled' ? [t.settle - 1, t.settle] : [])]) {
          const v = s.valuation.history[date - 1];
          if (!v || v.claim.book < fromDollars(c.config.access[t.tier].equity)) return invalid;
          if (t.action === 'ipo') {
            const value = v.result.value;
            if (
              !value ||
              t.price < roundHalfAway((value * (1 - c.config.access.maximumDiscount)) / v.claim.shares) ||
              t.price > roundHalfAway((value * (1 - c.config.access.minimumDiscount)) / v.claim.shares)
            )
              return invalid;
          }
        }
      }
    }
    const buy = retirement(t.action);
    const split = t.action === 'split';
    const takeover = t.action === 'takePrivate';
    for (const book of [o.quote, o.final]) {
      if (!book) continue;
      if (
        (!program(t.action) && book.price !== t.price) ||
        book.gross !== book.filled * book.price ||
        book.filled > t.shares ||
        book.unfilled !== t.shares - book.filled ||
        book.fees !== portion(book.gross, book.q.fee) ||
        !!book.sponsor !== takeover ||
        (takeover &&
          (!book.sponsor ||
            book.sponsor.committed !== fromDollars(c.config.access.fund) ||
            book.sponsor.sellerProceeds !== book.gross ||
            book.sponsor.remaining !== book.sponsor.committed - book.gross ||
            book.sponsor.remaining < 0)) ||
        (t.action === 'ipo' &&
          (book.q.fee !== c.config.access.fee ||
            book.records !==
              Math.min(
                c.config.access.retailRecords,
                Math.max(1, Math.floor(Number(book.allocations[0]?.allocated ?? 0) / c.config.access.lot)),
              ))) ||
        book.net !== (takeover ? 0 : buy ? -book.gross - book.tax : book.gross - book.fees - book.tax) ||
        book.allocations.some(
          (a) =>
            ![a.entitled, a.requested, a.allocated, a.declined].every((n) => Number.isSafeInteger(n) && n >= 0) ||
            a.allocated > a.requested ||
            a.requested + a.declined !== a.entitled,
        ) ||
        book.allocations.reduce((n, a) => n + a.allocated, 0) !== book.filled ||
        book.allocations.reduce((n, a) => n + a.requested, 0) !== book.requested
      )
        return invalid;
    }
    if (!o.result) continue;
    const idx = b.registers.findIndex((r) => r.month === t.settle),
      prev = b.registers[idx - 1],
      next = b.registers[idx];
    const a = o.final,
      e = o.result;
    if (
      !prev ||
      !next ||
      !a ||
      !a.filled ||
      a.q.month !== t.settle - 1 ||
      (takeover
        ? a.gross < t.minimum ||
          a.filled !== prev.shares ||
          a.allocations.length !== prev.positions.length ||
          a.allocations.some((p, i) => p.id !== prev.positions[i]?.id || p.allocated !== prev.positions[i]?.shares)
        : (buy ? a.gross : a.net) < t.minimum) ||
      e.net !== a.net ||
      e.before !== prev.shares ||
      e.after !== next.shares ||
      e.par !== (split ? 0 : (next.shares - prev.shares) * parAt(c, prev)) ||
      e.surplus !== a.net - e.par ||
      e.postMoney !== a.price * next.shares ||
      e.preMoney !== a.price * prev.shares ||
      !same(next, { ...transfer(prev, t.settle, buy, a), change: e.shift.change }) ||
      (buy && o.clearance !== 'approved')
    )
      return invalid;
    if (program(t.action) && !split) {
      const market = a.q.market,
        r = c.config.common.market;
      if (
        !Number.isSafeInteger(a.price) ||
        a.price < parAt(c, prev) ||
        !market?.quote ||
        (t.action === 'tender'
          ? a.price !== t.price || !tenderPrice(market.quote, a.price)
          : a.price !== market.price) ||
        (t.action === 'followOn' &&
          (a.price < roundHalfAway(market.quote * (1 - r.maximum)) ||
            a.price > roundHalfAway(market.quote * (1 - r.discount)))) ||
        (t.action === 'atm' && a.price !== roundHalfAway(market.quote)) ||
        e.impact !== (buy ? 1 : -1) * r.impact * Math.min(1, a.filled / Math.max(1, market.volume))
      )
        return invalid;
      if (
        !market ||
        !market.quote ||
        market.month !== t.settle - 1 ||
        !market.volume ||
        a.filled > market.capacity ||
        (buy &&
          (a.price > t.price ||
            a.allocations.some((x) => {
              const holder = prev.positions.find((p) => p.id === x.id);
              return (
                !holder ||
                holder.holder !== x.holder ||
                affiliate(holder, prev, c.config.access.affiliate) ||
                x.allocated > holder.shares
              );
            }))) ||
        (t.action === 'market' && a.filled > Math.floor(market.volume / r.days) * r.adv) ||
        (t.action === 'followOn' && a.filled > market.volume * r.bookMonths) ||
        (t.action === 'atm' && a.filled > market.volume * r.atm) ||
        (t.action === 'accelerated' && a.filled > market.volume * r.block) ||
        a.fees !== portion(a.gross, t.action === 'followOn' ? r.followFee : t.action === 'atm' ? r.fee : 0)
      )
        return invalid;
      if (!packet) {
        const prior = s.trading.rows.findLast((x) => x.month === market.month);
        if (
          a.taxable !== (buy && (prior?.tier === 'national' || prior?.tier === 'premier')) ||
          prior?.price !== market.quote ||
          prior.volume !== market.volume ||
          !prior.tier ||
          (t.action === 'atm' && prior.tier === 'otc') ||
          (t.action === 'accelerated' && (prior.cap ?? 0) < fromDollars(r.large))
        )
          return invalid;
      }
    }
    if (packet) continue;
    const previous = s.valuation.history[t.settle - 1];
    if (
      !previous ||
      e.book !== previous.claim.book ||
      a.q.value !== (previous.result.value ?? previous.result.residual) ||
      e.dilution !== (split ? 0 : 1 - e.before / e.after) ||
      (split &&
        (!same(
          next.positions,
          prev.positions.map((p) => ({ ...p, shares: p.shares * 2 })),
        ) ||
          next.change ||
          a.price ||
          a.tax)) ||
      (!split && !takeover && t.action !== 'repurchase' && a.tax !== excise(c, s, t, t.settle, a.gross)) ||
      (registeredSale(t.action) && a.price < t.price) ||
      e.proFormaBook !== e.book + e.net ||
      e.proFormaTbvps !== e.proFormaBook / e.after ||
      e.proFormaEps !== previous.claim.earnings / e.after ||
      !!e.bankLimit !== next.change ||
      !!e.parentLimit !== (next.change && t.issuer === 2)
    )
      return invalid;
    if (!same(e.shift, ownershipTest(b.registers.slice(0, idx), next, c.config.common))) return invalid;
    const ledger = t.issuer === 1 ? s.bank.ledger : s.organization.parent?.ledger;
    const chart = t.issuer === 1 ? c.chart : parentCatalog(c).chart;
    if (!ledger) return invalid;
    const moves = periodRecord(ledger, t.settle).equityMoves.filter((x) => x.source.startsWith('common.'));
    const total = (code: string) => moves.reduce((n, x) => n + (x.account === leafOf(chart, code) ? x.amount : 0), 0);
    if (total(c.roles.commonStock) !== e.par || total(c.roles.surplus) !== e.surplus) return invalid;
  }
  for (const entity of ['bank', 'parent'] as const) {
    const tax = entity === 'bank' ? s.bank.tax : s.organization.parent?.tax;
    const changes = b.registers.filter((r) => r.change && (entity === 'bank' || r.month >= formed));
    const limits = tax?.limits ?? [];
    if (!packet && changes.length !== limits.length) return invalid;
    if (!packet && limits.length) {
      const last = s.closes[m - 1]?.[entity]?.tax;
      if (!last?.limits) return invalid;
      const expected = structuredClone(last.limits);
      if (createCalendar(c.config.game.startDate).isYearEnd(monthIndex(m - 1))) {
        roll({ limits: expected, ytdTaxableIncome: last.federal.ytd, stateYtdTaxableIncome: last.state.ytd });
      }
      if (!same(limits, expected)) return invalid;
    }
    for (const [i, l] of limits.entries()) {
      if (
        (!packet && changes[i]?.month !== l.month) ||
        l.annual !== roundHalfAway(l.value * c.config.common.taxExemptRate) ||
        [l.available, l.value, l.reserve, l.blocked, ...Object.values(l.federal), ...Object.values(l.state)].some(
          (x) => !Number.isSafeInteger(x) || x < 0,
        )
      )
        return invalid;
    }
  }
  return tradingProblem(c, s, m, packet, tick) ?? accessProblem(c, s, m, packet, tick);
}
