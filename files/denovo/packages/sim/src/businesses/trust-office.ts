import { trustModules, type BusinessCase } from '@denovo/config';
import { asOf } from './agreement';
import { credit, debit, post } from '../accounting/ledger';
import { cashBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { totalAssets } from '../bank/measures';
import { cents, roundHalfAway } from '../core/money';
import type { Rng } from '../core/rng';
import { priceLevel } from '../game/compliance';
import { rolePay, wageIndexes } from '../game/staffing';
import type { EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';

export function trustHost(s: GameState, b: BusinessCase) {
  const name = trustModules.find((m) => m === b.terms.line);
  if (!name) return;
  const host = s.entityBooks?.services?.desks.find(
    (d) =>
      d.fiduciary &&
      d.exit === undefined &&
      s.businesses.cases.some((x) => x.id === d.id && x.status === 'effective' && !x.pending),
  );
  if (!host || host.fiduciary?.some((m) => m.name === name)) return;
  if (
    name === 'institutional' &&
    !host.fiduciary?.some(
      (m) =>
        m.name === 'custody' &&
        s.businesses.cases.some((x) => x.id === m.id && x.status === 'effective' && !x.pending),
    )
  )
    return;
  return { host, name };
}

export function trustBars(c: Catalog, s: GameState, b: BusinessCase) {
  const terms = b.terms.trust && asOf(b.terms.trust, b);
  if (!terms) return [];
  const bars: string[] = [];
  const d = s.entityBooks?.services?.desks.find((x) => x.id === b.id);
  if (terms.engagement !== 'qualified' || b.officer === undefined || (d && !d.team.producers))
    bars.push('Qualified trust officer required');
  if (
    !s.bank.capital ||
    !(s.bank.capital.wellCapitalized || s.bank.capital.category === 'adequatelyCapitalized')
  )
    bars.push('Capital below minimum');
  if (!s.compliance.strength.length || !s.compliance.strength.every((x) => x >= c.config.service.compliance))
    bars.push('Fiduciary controls insufficient');
  if (terms.expires <= s.meta.monthIndex) bars.push('Engagement expired');
  return bars;
}

// The signed engagement hires one qualified head during review. Once funded
// this same seat passes into ordinary desk payroll and hiring controls.
export function officerReview(c: Catalog, s: GameState, b: BusinessCase) {
  if (
    b.terms.trust?.engagement !== 'qualified' ||
    b.officer !== undefined ||
    b.filed === null ||
    b.status !== 'review' ||
    b.pending === 'cancel'
  )
    return;
  if (
    s.meta.monthIndex >= b.filed + c.config.staffing.hiring.producerMonths &&
    !s.decisions?.staffing.hiringFreeze &&
    cashBalance(c, s.bank) > c.config.trust.team.fixed
  )
    b.officer = s.meta.monthIndex;
}
export function officerExpense(parts: EngineParts, s: GameState) {
  const c = parts.catalog;
  for (const b of s.businesses.cases) {
    if ((b.terms.trust||b.terms.wealth?.dealer) && b.filed === s.meta.monthIndex) {
      const account = c.config.opex.lines.find((l) => l.id === c.config.applications.line)?.account;
      if (!account) throw Error('Missing filing expense account');
      const fee = cents(
        roundHalfAway(b.reviews.reduce((n, r) => n + r.cost, 0) * 100 * priceLevel(c, b.filed)),
      );
      const dims = { line: 'business.' + b.id };
      post(c.chart, s.bank.ledger, {
        period: b.filed,
        phase: 'opex',
        source: 'business.powers',
        lines: [debit(account, fee, dims), credit(c.roles.cash, fee, dims)],
      });
    }
    if (
      !b.terms.trust ||
      b.officer === undefined ||
      s.entityBooks?.services?.desks.some((x) => x.id === b.id) ||
      (b.officer !== s.meta.monthIndex &&
        ['cancelled', 'refused', 'marketplace', 'runoff'].includes(b.status))
    )
      continue;
    const salary = c.config.opex.lines.find((l) => l.id === c.config.staffing.line)?.account;
    if (!salary) throw Error('Missing payroll');
    const amount = cents(
      roundHalfAway(
        (rolePay(
          c.config.staffing,
          c.config.trust.team.producer,
          totalAssets(c, s.bank.ledger.balances) / 100,
        ) *
          wageIndexes(c.config.staffing, parts.markets, s).head *
          s.staff.payIndex *
          100) /
          12,
      ),
    );
    const dims = { line: 'business.' + b.id };
    post(c.chart, s.bank.ledger, {
      period: s.meta.monthIndex,
      phase: 'opex',
      source: 'business.officer',
      lines: [debit(salary, amount, dims), credit(c.roles.cash, amount, dims)],
    });
  }
}

export function turnover(c: Catalog, s: GameState, rng: Rng) {
  for (const d of s.entityBooks?.services?.desks ?? []) {
    if (
      d.pool!=='wealth' ||
      !d.team.producers ||
      d.completed !== undefined ||
      rng.uniform() >= c.config.staffing.hiring.turnover
    )
      continue;
    d.team.producers--;
    d.departed = s.meta.monthIndex;
    s.businesses.events.push({
      id: d.id,
      month: d.departed,
      message: d.fiduciary?'Qualified officer left. Mandates at risk.':'Wealth advisor left. Mandates at risk.',
    });
  }
}
