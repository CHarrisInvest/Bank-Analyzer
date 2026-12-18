import { scale } from './register';
import { ENFORCEMENT_ACTIONS, ratings, type TradingRules } from '@denovo/config';
import type { GameState } from '../game/state';
import { shares } from './dividends';
import { projection } from './ratings';
import { bound } from './exchange';
import { unit } from './scorecard';
import type { Release } from './expectations';
import { MONTHS_PER_QUARTER as Q } from '../core/time';
type Rules = TradingRules['news'];

export function payoutReaction(r: Rules, last: number, current: number, suspended: boolean, expected: boolean) {
  const kind =
    current === 0
      ? last
        ? 'suspension'
        : 'none'
      : !last
        ? suspended
          ? 'resumption'
          : 'initiation'
        : current < last
          ? 'cut'
          : current > last
            ? 'increase'
            : 'unchanged';
  const severity = last ? unit(1 - current / last) : 0;
  const reaction = severity
    ? -Math.min(r.maximum, r.minimum + severity * (expected ? r.cut - r.minimum : r.maximum - r.minimum))
    : kind === 'resumption'
      ? r.restart
      : 0;
  return { kind, severity, reaction, expected };
}
export function dividends(
  s: GameState,
  m: number,
  r: Rules,
  anticipated: boolean,
): ReturnType<typeof payoutReaction> & {
  previous: number;
  current: number;
  suspended: boolean;
  special: number;
  ex: number;
  paid: number;
  penalty: number;
  initial: number;
} {
  const prior: { penalty: number; initial: number; suspended: boolean } | undefined = s.trading.rows.at(-1)?.dividend;
  const orders = s.distributions.orders.filter((x) => !x.internal);
  function dps(from: number, to: number) {
    return orders.reduce(
      (n, x) =>
        n +
        (x.mandate.command.action === 'policy' && x.declared !== null && x.declared >= from && x.declared < to
          ? x.amount / shares(x.mandate)/scale(s,x.mandate.since-1,m)
          : 0),
      0,
    );
  }
  const start = m - (m % Q);
  const previous = dps(start - Q, start),
    current = dps(start, m + 1);
  // React at declaration. Confirm a missing quarter just once, at its close.
  const observe = (current > 0 && dps(start, m) === 0) || (!current && m % Q === Q - 1);
  const news = payoutReaction(r, observe ? previous : 0, observe ? current : 0, prior?.suspended ?? false, anticipated);
  const due = (type: 'paid' | 'declared', special = false) =>
    orders.reduce(
      (n, x) =>
        n + (x[type] === m && (!special || x.mandate.command.action === 'special') ? x.amount / shares(x.mandate)/scale(s,x.mandate.since-1,m) : 0),
      0,
    );
  const decay = Math.max(0, (prior?.penalty ?? 0) - (prior?.initial ?? 0) / r.duration);
  const hit = Math.max(0, -news.reaction);
  const penalty = Math.max(decay, hit);
  return {
    ...news,
    previous,
    current,
    suspended: !current && (!!prior?.suspended || news.kind === 'suspension'),
    special: due('declared', true),
    ex: due('declared'),
    paid: due('paid'),
    penalty,
    initial: hit > decay ? hit : (prior?.initial ?? 0),
  };
}

export function information(s: GameState) {
  const p = projection(s);
  const opinion = (x: typeof p.bank) => ({
    grade: ratings.scale.findIndex((y) => y[0] === x.grade),
    outlook: x.outlook,
    watch: x.watch,
    published: x.published,
  });
  return {
    bank: opinion(p.bank),
    parent: p.parent ? opinion(p.parent) : null,
    formal: s.enforcement.action >= ENFORCEMENT_ACTIONS.indexOf('formal') || !!s.organization.parent?.review?.order,
  };
}
type Opinion = ReturnType<typeof information>['bank'];
export function ratingReaction(r: Rules, prior: Opinion | null, now: Opinion | null, m: number) {
  if (!now || now.published !== m || !now.grade) return 0;
  if (now.grade === ratings.scale.length - 1) return prior?.grade === now.grade ? 0 : -r.default;
  if (!prior?.grade) return now.watch ? -r.watch : 0;
  const outlook = (x: Opinion) =>
    x.watch ? -r.watch : x.outlook === 'negative' ? -r.watch / 2 : x.outlook === 'positive' ? r.watch / 2 : 0;
  return bound((prior.grade - now.grade) * r.step + outlook(now) - outlook(prior), r.default);
}
export function surprise(r: Rules, q: Release['quarter'], price: number, trust: number) {
  if (q.surprise === null || q.coreSurprise === null || price <= 0) return 0;
  // Keep the headline gap intact. Discount only the identified transitory component.
  const durable = q.coreSurprise + (q.surprise - q.coreSurprise) * r.oneOff;
  return bound((durable / price) * (durable < 0 ? r.miss * (2 - trust) : r.beat), r.bound);
}
export function signals(r: Rules, earnings: number, guidance: number, rating: number, order: number, cut: boolean) {
  // A single negative information shock. A distribution cut is already
  // given its own overlay. No second distress haircut to the multiple.
  return bound(
    Math.max(0, earnings, guidance, rating) + (cut ? 0 : Math.min(0, earnings, guidance, rating, order)),
    r.bound,
  );
}
