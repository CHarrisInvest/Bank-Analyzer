import { disclosureCommand } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { monthIndex } from '../core/ids';
import { createCalendar, MONTHS_PER_QUARTER as Q } from '../core/time';
import type { GameState } from '../game/state';
import { privateOwners, venue } from './access';
import { discover, overlay, sectorReturn } from './exchange';
import { credibility } from './expectations';
import { ballot, electorate, renewed } from './shareholders';
import { reference } from './programs';
import { rebased, adjustedInstructions } from './expectations';
import { adjustedShares, scale, sharesAt } from './register';

const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
const invalid = 'Inconsistent trading, publication or voting evidence';
export function tradingProblem(c: Catalog, s: GameState, next: number, packet: boolean, tick: boolean) {
  const b = s.trading;
  if (!b || ![b.rows, b.releases, b.meetings, b.instructions, b.campaigns].every(Array.isArray)) return invalid;
  if (!b.rows.length)
    return b.releases.length ||
      b.meetings.length ||
      b.instructions.length ||
      b.campaigns.length ||
      s.access.some((a) => !privateOwners(a.listing))
      ? invalid
      : null;
  const r = c.config.trading,
    cal = createCalendar(c.config.game.startDate);
  if (packet && (b.rows.length > 13 || b.releases.length > 2 || b.meetings.length > 1 || b.campaigns.length > 1))
    return invalid;
  if (!packet && !tick) {
    const expected = s.access.filter(
      (x, i) => !privateOwners(x.listing) || !privateOwners(s.access[i - 1]?.listing ?? 'private'),
    );
    if (
      !same(
        expected.map((x) => x.month),
        b.rows.map((x) => x.month),
      ) ||
      !same(
        b.rows.filter((x) => !x.terminal && x.month % Q === 0).map((x) => x.month),
        b.releases.map((x) => x.month),
      )
    )
      return invalid;
  }
  if (!privateOwners(s.organization.listing) && b.rows.at(-1)?.month !== next - 1) return invalid;
  for (let i = tick ? b.rows.length - 1 : 0; i < b.rows.length; i++) {
    const x = b.rows[i],
      last = b.rows[i - 1];
    if (
      !x ||
      x.scenario ||
      x.indication !== null ||
      !Number.isInteger(x.month) ||
      x.month >= next ||
      x.month < 0 ||
      (last && last.month >= x.month) ||
      !Number.isSafeInteger(x.volume) ||
      x.volume < 0 ||
      x.volume > x.available ||
      (x.price !== null && (!Number.isFinite(x.price) || x.price < 0 || (!x.price && !x.terminal))) ||
      (x.price === null ? x.cap !== null : x.cap !== Math.round(x.price * x.shares)) ||
      !!x.price !== !!x.volume ||
      (x.volume && (!x.tier || x.volume !== x.liquidity?.volume || x.price !== x.calculation?.price)) ||
      x.index.members.some((id) => !Number.isInteger(id) || !r.market.names[id]) ||
      x.overlay !== overlay(x.index, x.dividend.penalty, x.beats) ||
      !Number.isInteger(x.analysts) ||
      x.analysts < 0 ||
      (x.through !== null && x.through >= x.month) ||
      x.credibility.trust < 0 ||
      x.credibility.trust > 1 ||
      ![x.overlay, x.credibility.trust, x.dividend.paid, x.sector, x.tsr ?? 0, x.shock, x.carry, x.news].every(
        Number.isFinite,
      )
    )
      return invalid;
    const a = s.access.findLast((row) => row.month === x.month);
    if (
      (!packet && !a) ||
      (a &&
        (a.issuer !== x.issuer ||
          x.available !== a.evidence.shares ||
          x.tier !== (venue(a.listing) && !x.terminal ? a.listing : null)))
    )
      return invalid;
    if (!packet || last) {
      if (
        x.shares !== sharesAt(s, x.month) ||
        x.sector !== sectorReturn(r.sector, x.factors, last?.terminal ? undefined : last?.factors)
      )
        return invalid;
    }
    if (!packet) {
      const prior = b.rows.slice(Math.max(0, i - 13), i).findLast((t) => t.terminal || !t.tier || t.price !== null);
      const old = prior?.tier ? prior : undefined;
      const base = x.tier ? (x.offer ?? reference(s, x.month, old) ?? x.fair) : null;
      const previous = last && !last.terminal ? last : undefined;
      const ex = (previous?.unpaidEx ?? 0) / scale(s, x.month - 1, x.month) + x.dividend.ex;
      const systematic =
        (previous?.carry ?? 0) + (x.liquidity?.beta ?? 0) * x.sector + (!x.fair && old ? -r.market.distress : 0);
      const calculation =
        base && x.liquidity
          ? discover(
              r.market,
              base,
              x.fair,
              x.liquidity.speed,
              systematic,
              x.news,
              x.shock,
              old?.overlay ?? 0,
              x.overlay,
              ex,
              x.shares,
            )
          : null;
      const terminalValue = x.consideration ?? x.price;
      const tsr =
        old?.price && terminalValue !== null ? (terminalValue + x.cash) / Number(reference(s, x.month, old)) - 1 : null;
      if (
        x.base !== base ||
        !same(calculation, x.calculation) ||
        tsr !== x.tsr ||
        x.terminal !== (s.failure?.month === x.month || a?.listing === 'takenPrivate') ||
        (x.price === 0) !== (s.failure?.month === x.month)
      )
        return invalid;
    }
    if (x.consensus) {
      for (const estimate of [x.consensus.quarter, x.consensus.annual]) {
        if (
          estimate.formed < 0 ||
          estimate.formed > x.month ||
          estimate.filing >= estimate.formed ||
          estimate.through < x.month ||
          !Number.isFinite(estimate.eps) ||
          !(estimate.error >= 0)
        )
          return invalid;
      }
    }
    if (!packet) {
      const date = cal.year(monthIndex(x.month));
      const scores = credibility(
        r.research,
        adjustedInstructions(s, x.month),
        last && !last.terminal ? last.credibility.trust : r.research.trust,
        x.month,
        date,
        b.releases.findLast((y) => y.month === x.month) ?? null,
      );
      if (!same(scores, x.credibility)) return invalid;
    }
  }
  if (tick && next % Q !== 1) return null;
  for (const release of tick ? b.releases.slice(-1) : b.releases) {
    const m = release.month;
    if (m >= next || m % Q || release.through !== m - 1 || !!release.annual !== (cal.monthOfYear(monthIndex(m)) === 1))
      return invalid;
    const snap = b.rows.findLast((x) => x.month === m - 2)?.consensus;
    for (const k of ['quarter', 'annual'] as const) {
      const p = release[k];
      if (!p) continue;
      if (!packet && !same(rebased(snap ?? null, scale(s, m - 2, m))?.[k] ?? null, p.prior)) return invalid;
      if (p.prior && (p.prior.through !== m - 1 || p.prior.formed >= m - 1 || p.prior.filing >= p.prior.formed))
        return invalid;
      if (
        p.common !== p.reported - p.preferred ||
        !p.weighted ||
        p.eps !== p.common / p.weighted ||
        p.recurring !== (p.common - p.exceptional) / p.weighted ||
        p.surprise !== (p.prior ? p.eps - p.prior.eps : null) ||
        p.coreSurprise !== (p.prior ? p.recurring - p.prior.eps : null)
      )
        return invalid;
      if (!packet) {
        const v = s.valuation.history[m - 1];
        if (
          !v ||
          release.shares !== v.claim.shares * scale(s, m - 1, m) ||
          release.sustainable !== v.claim.earnings ||
          release.fundamental !== (v.result.price === null ? null : v.result.price / scale(s, m - 1, m)) ||
          (k === 'quarter'
            ? p.reported !== s.governance.quarters.findLast((x) => x.month === m - 1)?.income
            : p.common !== v.power.reportedCommon) ||
          p.weighted !==
            Array.from({ length: p.months }, (_, i) => adjustedShares(s, m - 1 - i, m)).reduce((n, x) => n + x, 0) /
              p.months
        )
          return invalid;
      }
    }
  }
  if (tick) return null;
  if (!packet) {
    const accepted = s.governance.minutes.filter(
      (x) => x.accepted && ['disclosure', 'engagement'].includes(x.proposal.kind),
    );
    if (
      accepted.length !== b.instructions.length ||
      accepted.some((x, i) => x.proposal.terms !== JSON.stringify(b.instructions[i]?.command))
    )
      return invalid;
    const meetings = b.rows.filter((x, i) => {
      const previous = b.rows[i - 1];
      return (
        previous &&
        !x.terminal &&
        !previous.terminal &&
        previous.issuer === x.issuer &&
        cal.monthOfYear(monthIndex(x.month)) === r.votes.meeting
      );
    });
    if (
      !same(
        meetings.map((x) => x.month),
        b.meetings.map((x) => x.month),
      )
    )
      return invalid;
  }
  for (const entry of b.instructions) {
    const cmd = entry.command;
    if (
      !disclosureCommand.safeParse(cmd).success ||
      entry.month > next ||
      entry.month < 0 ||
      ('year' in cmd && cmd.year !== cal.year(monthIndex(entry.month))) ||
      (!packet &&
        !s.governance.minutes.some(
          (x) =>
            x.accepted &&
            x.month === entry.month &&
            x.entity === cmd.issuer &&
            x.effective === entry.month &&
            x.proposal.terms === JSON.stringify(cmd),
        ))
    )
      return invalid;
  }
  for (const [i, x] of b.meetings.entries()) {
    const register = s.common.registers.findLast((y) => y.month <= x.recordDate);
    const record = b.rows.findLast((y) => y.month === x.recordDate);
    if (
      !Array.isArray(x.terms) ||
      (!packet && !same(x.terms, renewed(b.meetings[i - 1], x.result))) ||
      x.month >= next ||
      x.month - 1 !== x.recordDate ||
      cal.monthOfYear(monthIndex(x.month)) !== r.votes.meeting ||
      (!packet &&
        (!register ||
          !record ||
          x.issuer !== record.issuer ||
          !same(x.record, electorate(register, record.index.members.length ? r.market.passive : 0)))) ||
      !same(
        x.result,
        ballot(
          r.votes,
          x.record,
          x.result.directors.length,
          x.relative,
          x.pay,
          x.result.proposal?.demand ?? null,
          x.engaged,
        ),
      )
    )
      return invalid;
  }
  if (
    b.campaigns.some(
      (x, i) =>
        x.month >= next ||
        x.until !== x.month + r.votes.duration - 1 ||
        x.relative > -r.votes.trigger ||
        (b.campaigns[i - 1]?.until ?? -1) >= x.month,
    )
  )
    return invalid;
  return null;
}
