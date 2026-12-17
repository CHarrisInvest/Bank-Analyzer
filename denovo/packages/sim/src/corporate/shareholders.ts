import type { TradingRules } from '@denovo/config';
import type { GameState } from '../game/state';
import { unit } from './scorecard';
import { table, type Register } from './register';
import { tracking } from './exchange';

type Rules = TradingRules['votes'];
export interface Campaign {
  month: number;
  until: number;
  issuer: number;
  demand: 'sale' | 'repurchase' | 'cost review';
  relative: number;
  supporters: number;
}

export function electorate(register: Register, passive: number) {
  const { count, largest } = table(register);
  const groups = { insider: 0, local: 0, retail: 0, institution: 0, passive: 0 };
  for (const p of register.positions) {
    const key = ['director', 'employee', 'organizers', 'sponsor'].includes(p.holder)
      ? 'insider'
      : p.holder === 'institution' || p.holder === 'retail'
        ? p.holder
        : 'local';
    groups[key] += p.shares;
  }
  groups.passive = Math.floor(groups.institution * passive);
  groups.institution -= groups.passive;
  return { register: register.month, eligible: register.shares, count, largest, groups };
}
type RecordDate = ReturnType<typeof electorate>;

export function ballot(
  r: Rules,
  record: RecordDate,
  seats: number,
  relative: number,
  pay: boolean,
  demand: Campaign['demand'] | null,
  engaged: boolean,
) {
  // Pool only votes, with exactly one vote for each dated share.
  const groups = Object.entries(record.groups).map(([id, shares]) => {
    const cast = Math.floor(shares * r[id as keyof RecordDate['groups']]);
    const management =
      r.support +
      r.performance * relative +
      (id === 'insider' ? r.alignment : 0) -
      (demand ? r.dissent : 0) +
      (engaged ? r.engagement : 0);
    return { id, shares, cast, management: unit(management) };
  });
  const participation = groups.reduce((n, g) => n + g.cast, 0);
  const quorum = participation >= record.eligible * r.quorum;
  function poll(penalty: number, proposal = false) {
    const favor = groups.reduce(
      (n, g) => n + Math.floor(g.cast * unit(proposal ? 1 - g.management : g.management - penalty)),
      0,
    );
    return { favor, against: participation - favor, passed: quorum && favor > participation / 2 };
  }
  const directors = Array.from({ length: seats }, (_, i) => ({ seat: i + 1, ...poll(i === 0 && pay ? r.pay : 0) }));
  const sayOnPay = poll(pay ? r.pay : 0),
    proposal = demand ? { demand, ...poll(0, true) } : null;
  return {
    groups,
    participation,
    quorum,
    directors,
    sayOnPay,
    proposal,
    review: !sayOnPay.passed || directors.some((x) => !x.passed) || !!proposal?.passed,
  };
}

// Outside seats with a failed majority go back to nominations. A failed
// CEO vote goes to review, never around the existing dismissal gates.
export function renewed(previous: Meeting | undefined, result: ReturnType<typeof ballot>) {
  return result.directors.map(({ seat, passed }, i) => {
    const term = previous?.terms[i] ?? 1;
    return result.quorum && seat > 1 && !passed ? term + 1 : term;
  });
}
export function relations(s: GameState, m: number, mo: number, r: TradingRules) {
  const b = s.trading,
    v = r.votes,
    now = b.rows.at(-1),
    prev = b.rows.at(-2);
  if (!now || now.terminal) return;
  const eligible = s.common.registers.findLast((x) => x.month <= m - 1);
  if (!eligible || !prev || prev.month !== m - 1 || prev.terminal) return;
  const record = electorate(eligible, prev.index.members.length ? r.market.passive : 0);
  const history = b.rows.slice(-v.duration - 1, -1);
  const span = tracking(history);
  const relative = (span.total ?? span.sector) - span.sector;
  const latest = b.campaigns.at(-1);
  const supporters = record.groups.institution + record.groups.local + record.groups.retail;
  const active = latest && latest.until >= m ? latest : null;
  if (
    !active &&
    prev.price &&
    history.length === v.duration &&
    history[0]?.month === m - v.duration &&
    history.every((x) => !x.terminal) &&
    relative <= -v.trigger &&
    supporters >= record.eligible * v.share
  ) {
    const demand = prev.formal
      ? 'cost review'
      : (prev.deviation ?? 0) <= -v.discount
        ? 'repurchase'
        : relative <= -2 * v.trigger
          ? 'sale'
          : 'cost review';
    b.campaigns.push({ month: m, until: m + v.duration - 1, relative, supporters, issuer: now.issuer, demand });
    s.alerts.push({
      kind: 'organization',
      month: m,
      severity: 'amber',
      policy: 'Shareholder campaign seeks ' + demand + '. Board response requested.',
    });
  }
  if (mo !== v.meeting || prev.issuer !== now.issuer) return;
  // The record date fixes outstanding votes and proposals before the meeting month.
  const response = active
    ? b.instructions.find((x) => x.command.action === 'respond' && x.command.campaign === active.month)?.command
    : null;
  const engaged = response?.action === 'respond' && response.response === 'engage';
  const pay = (s.governance.evaluations.at(-1)?.award ?? 0) > 0;
  const result = ballot(v, record, s.governance.seats, relative, pay, active?.demand ?? null, engaged);
  const terms = renewed(b.meetings.at(-1), result);
  b.meetings.push({ terms, month: m, issuer: now.issuer, recordDate: m - 1, record, relative, pay, engaged, result });
  const message = result.review
    ? 'Annual vote requires director and compensation review.'
    : 'Annual meeting completed. Director slate and compensation supported.';
  s.governance.events.push({ month: m, message });
  s.alerts.push({ kind: 'organization', month: m, severity: result.review ? 'red' : 'amber', policy: message });
}
export type Meeting = {
  terms: number[];
  month: number;
  issuer: number;
  recordDate: number;
  record: RecordDate;
  relative: number;
  pay: boolean;
  engaged: boolean;
  result: ReturnType<typeof ballot>;
};
