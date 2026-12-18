import type { Catalog } from '../bank/catalog';
import type { CapitalPosition } from '../bank/capital';
import type { GameState } from '../game/state';
import type { Review } from './supervision';
import { capacity } from './payout';
import { quote } from './terms';
import { fromDollars } from '../core/money';
import { indication } from './subscriptions';

function ratios(c: Catalog, s: GameState, x: CapitalPosition | Review['capital'], group: Review | null) {
  const r = c.config.capital;
  const minimum = r.pca.find((v) => v.category === 'adequatelyCapitalized');
  const well = r.pca.find((v) => v.category === 'wellCapitalized');
  const targets = s.settings.capitalTargets;
  const simplified = 'cblr' in x && (x.cblr === 'qualifying' || x.cblr === 'grace');
  const buffer = group ? group.plan.required : r.buffer.conservation;
  const deNovo = !group && x.period < r.deNovo.months ? r.deNovo.minLeverage : 0;
  const constraints = (['leverage', 'cet1', 'tier1', 'total'] as const).map((id) => {
    const leverage = id === 'leverage',
      exposure = leverage ? x.leverageAssets : x.riskWeightedAssets;
    const capital = leverage || id === 'tier1' ? x.tier1 : id === 'cet1' ? x.cet1 : x.totalCapital;
    const target = id === 'tier1' ? 0 : targets[id];
    const required = group?.size.small
      ? null
      : simplified
        ? leverage
          ? r.cblr.minLeverage
          : null
        : Math.max(deNovo * Number(leverage), minimum?.[id] ?? 0);
    const unrestricted =
      required === null
        ? null
        : Math.max(required + (leverage ? 0 : (buffer ?? 0)), !group && !simplified ? (well?.[id] ?? 0) : 0);
    const desired = Math.max(target, unrestricted ?? 0);
    const room = capital - Math.ceil(desired * exposure);
    return {
      id,
      exposure,
      capital,
      ratio: exposure ? capital / exposure : null,
      required,
      target,
      unrestricted,
      desired,
      room,
      shortfall: Math.max(0, -room),
      growthRoom: desired ? Math.floor(room / desired) : null,
    };
  });
  const binding = constraints.reduce((a, b) => (a.room <= b.room ? a : b));
  return { constraints, binding, buffer: x.buffer, requiredBuffer: buffer, shortfall: binding.shortfall };
}

/** Dated stock and cash-flow bridges. Debt service is shown as a cash
 * schedule only: the interest expense is already in retained earnings. */
export function capitalPoint(c: Catalog, s: GameState) {
  const bank = s.bank.capital;
  if (!bank) return null;
  const month = bank.period,
    parent = s.organization.parent,
    review = parent?.review;
  const order = s.common.orders.findLast((o) => o.closed === month && o.result);
  const flows = s.bank.finance.postings.filter((x) => x.month === month);
  const scopes = s.organization.entities.map((e) => {
    const entity = e.id === 1 ? 1 : 2;
    const limit = capacity(
      c,
      s,
      month + 1,
      { entity, internal: entity !== s.organization.issuer, amount: 0 },
      false,
      false,
      true,
    );
    const available = Math.max(
      0,
      Math.min(limit.retained, limit.available, limit.board, limit.statutory ?? Infinity, limit.allowance ?? Infinity),
    );
    const cashFlows = flows
      .filter((x) => x.entity === entity && (x.debit === c.roles.cash || x.credit === c.roles.cash))
      .map((x) => ({ source: x.source, cash: x.debit === c.roles.cash ? x.amount : -x.amount }));
    const ledger = entity === 1 ? s.bank.ledger : parent?.ledger;
    const income = ledger?.periods.at(-1)?.netIncome ?? 0;
    const dividends = s.distributions.orders.filter((o) => o.entity === entity);
    const declared = dividends.reduce((a, o) => a + (o.declared === month ? o.amount : 0), 0);
    const paid = dividends.reduce((a, o) => a + (o.paid === month ? o.amount : 0), 0);
    const preferred = flows.reduce(
      (n, p) =>
        n + (p.entity === entity && ['preferred.dividend', 'preferred.premium'].includes(p.source) ? p.amount : 0),
      0,
    );
    const common = order?.terms.issuer === entity ? order.final : null;
    return {
      entity,
      cash: limit.cash,
      reserved: limit.payable + limit.bills,
      available: limit.available,
      liquidityRoom: limit.liquidityRoom,
      ordinaryCeiling: limit.reasons.length ? 0 : available,
      restrictions: limit.reasons,
      nonObjection: limit.nonObjection,
      earningsRoom: limit.statutory,
      conservationRoom: limit.allowance,
      board: limit.board,
      income,
      declared,
      paid,
      preferred,
      retained: income - declared - preferred,
      cashFlows,
      interestPaid: -cashFlows.filter((x) => x.source === 'note.interestPaid').reduce((a, x) => a + x.cash, 0),
      debtRepaid: -cashFlows.filter((x) => x.source === 'note.repaid').reduce((a, x) => a + x.cash, 0),
      proceeds: cashFlows
        .filter((x) => x.source === 'note.borrowed' || x.source === 'preferred.issue' || x.source === 'preferred.cost')
        .reduce((a, x) => a + x.cash, 0),
      common: common ? { gross: common.gross, fees: common.fees, tax: common.tax, net: common.net } : null,
    };
  });
  return {
    month,
    scopes,
    bank: ratios(c, s, bank, null),
    group: review ? ratios(c, s, review.capital, review) : null,
    assets: bank.totalAssets,
    capital: bank.cet1,
    oci: bank.accumulatedOciIncluded,
    deducted: bank.deductedLossCarryforwardDta + bank.deductedTimingDta + (bank.deductedInvestments ?? 0),
    groupCapital: review?.capital.cet1 ?? null,
    support: review?.settled ?? 0,
    request: review?.request ?? null,
    downstream: review?.capacity ?? null,
    debt: review?.debt ?? null,
    failed: s.status === 'failed',
  };
}
type Point = NonNullable<ReturnType<typeof capitalPoint>>;
export function pathSummary(start: Point | null, rows: Point[]) {
  const months = rows.map((row, i) => {
    const last = rows[i - 1] ?? start;
    const growth = row.assets - (last?.assets ?? row.assets);
    const change = row.capital - (last?.capital ?? row.capital);
    const bank = row.scopes[0];
    const investment =
      row.scopes[1]?.cashFlows.filter((f) => f.source === 'parent.invest').reduce((n, f) => n - f.cash, 0) ?? 0;
    const marks = row.oci - (last?.oci ?? row.oci);
    const deductions = row.deducted - (last?.deducted ?? row.deducted);
    const other =
      change - marks + deductions - (bank?.retained ?? 0) - (bank?.common?.net ?? 0) - investment - row.support;
    const gaps = [row.bank.binding, row.group?.binding];
    const gap = Math.max(...gaps.map((v) => v?.shortfall ?? 0));
    const actions = [];
    if (row.bank.shortfall)
      actions.push(
        row.downstream && row.downstream >= row.bank.shortfall
          ? 'Seek downstream contribution'
          : 'Conserve bank income, reduce exposure or seek funded capital',
      );
    if (row.group?.shortfall) actions.push('Retain group capital or seek external equity');
    if (row.request) actions.push('Respond to dated support request');
    if (row.debt?.excessive || row.debt?.late) actions.push('Reduce parent debt');
    if (row.failed) actions.push('Closed. No post-close financing');
    return { ...row, growth, change, marks, deductions, investment, other, gap, actions };
  });
  return {
    months,
    firstShortfall: months.find((x) => x.gap)?.month ?? null,
    peak: months.reduce((n, x) => Math.max(n, x.gap), 0),
    failure: months.find((x) => x.failed)?.month ?? null,
  };
}
export function alternatives(c: Catalog, s: GameState) {
  const r = c.config.instruments;
  const amount = fromDollars(r.privateSize);
  const issues = s.organization.entities.flatMap((e) =>
    (['preferred', 'sub', 'senior', 'term', 'line'] as const)
      .filter((kind) => e.id === 2 || kind === 'preferred' || kind === 'sub')
      .map((kind) => {
        const terms = {
          action: 'issue' as const,
          authorized: true as const,
          kind,
          entity: e.id === 1 ? (1 as const) : (2 as const),
          months: kind === 'preferred' ? 0 : r.reset,
          rate: kind === 'line' ? ('floating' as const) : ('fixed' as const),
          amount,
          minimum: fromDollars(r.institutional),
        };
        return { terms, quote: quote(c, s, terms) };
      }),
  );
  const common = (['rights', 'placement', 'ipo', 'followOn', 'atm', 'market', 'tender', 'accelerated'] as const).map(
    (action) => ({ action, quote: indication(c, s, action) }),
  );
  return {
    issues,
    common,
    authorized: s.common.orders
      .filter((o) => o.status === 'pending')
      .map((o) => ({ terms: o.terms, clearance: o.clearance, reason: o.reason })),
    instruments: s.bank.finance.orders.filter((o) => o.status === 'pending'),
    acquisition: null,
  };
}
