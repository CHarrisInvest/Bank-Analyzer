import { bankConfig, reportsUi, type PARENT_LINES } from '@denovo/config';
import type { Engine, GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import * as say from '../src/screens/corporate/report-words';
import { nameOf } from '../src/names';
import { booked, gamesOf, go } from './figure-table';

/**
 * Reports: the tables of the returns, the forms, the capital, the credit and the schedules of the businesses, every cell beside the
 * books it is of and in its own column (Stage 35, G1; the full review's finding on figures no test held).
 */
let play: Awaited<ReturnType<typeof gamesOf>>;
beforeAll(async () => { play = await gamesOf(); });
type Tables = readonly say.ReportTable[];
const row = (tables: Tables, title: string, key: string, line: string) => need(need(tables.find((one) => one.title === title)).rows.find((one) => one[key] === line));
const lastOf = (engine: Engine, s: GameState, scope: 'company' | 'bank' | 'parent' | 'consolidated', span: 'month' | 'trailing' = 'month') => { const to = s.meta.monthIndex - 1; return engine.statements(s, { scope, span, to, shareDate: to }); };
const formOf = (r: say.Report) => need(r.filed ?? r.schedules), sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);

describe('the returns', () => {
  it('have the federal tax under Federal and the state’s under State, each at its own rate, and paid the month after', () => {
    const { engine, game: s } = play('bankers'), { returns: words, assets: held } = reportsUi, { federalRate, stateRate } = bankConfig.tax;
    const child = () => need(s.entityBooks?.children[0]), tables = () => say.returnTables(say.ofCompany(engine.entityStatements(s, 3, 'month', s.meta.monthIndex - 1)), () => 'The dealer');
    const line = (key: keyof typeof words) => { const { Federal, State } = row(tables(), 'The dealer, return as it stands', 'Line', words[key] ?? ''); return [Number(Federal), Number(State)] as const; };
    while (!(child().tax.federalUnpaid > 0)) { if (s.meta.monthIndex > 70) throw new Error('it never earned'); go(engine, s); }
    const [federal, state] = line('current'), taxed = line('ytd')[0] - line('used')[0], { tax } = child(), unpaid = line('unpaid');
    // The first month of its year it owes any: the year's income, less the old losses that may be set against it, at each rate.
    expect([federal, state]).toEqual([Math.round(taxed * federalRate), Math.round(taxed * stateRate)]);
    expect(unpaid).toEqual([tax.federalUnpaid, tax.stateUnpaid]);
    expect(line('loss')).toEqual([tax.nol, tax.stateNol]);
    expect(row(tables(), 'Tax returns', 'Company', 'The dealer')).toMatchObject({ 'Current tax': federal + state, 'Deferred tax': 0, 'Income tax': booked(engine, need(child().ledger.periods.at(-1)).activity, '90') });
    expect(row(tables(), 'The dealer, tax on the balance sheet', 'Line', held.payable).Amount).toBe(0 - booked(engine, child().ledger.balances, '2330'));
    expect(row(tables(), 'The dealer, tax on the balance sheet', 'Line', held.lossAsset).Amount).toBe(child().tax.dtaLossCarryforward);
    expect(row(tables(), 'The dealer, tax on the balance sheet', 'Line', held.allowance).Amount).toBe(0 - booked(engine, child().ledger.balances, '1625'));
    const paid: number[][] = [];
    for (let k = 0; k < 4; k++) { go(engine, s); paid.push([...line('paid')]); }
    expect([sum(paid.map((one) => Number(one[0]))), sum(paid.map((one) => Number(one[1])))]).toEqual([...unpaid]);
  }, 30_000);
});

describe('the forms', () => {
  it('have the bank’s capital under Bank and the group’s under Group, with each ratio of its own two figures', () => {
    const { engine, game: s } = play('insured'), { capital: words } = reportsUi;
    // A quarter's end, when what is filed is of the month last played.
    while ((s.meta.monthIndex + 6) % 3 !== 0) go(engine, s);
    const tables = say.formTables(lastOf(engine, s, 'consolidated')), group = need(s.organization.parent?.review).capital, bank = need(s.bank.capital), amount = (key: keyof typeof words) => row(tables, 'Capital', 'Line', words[key] ?? '');
    const weighted = (items: readonly { readonly exposure: number; readonly weight: number }[]) => sum(items.map((one) => one.exposure * one.weight));
    expect(group.totalCapital).not.toBe(bank.totalCapital);
    for (const key of ['cet1', 'tier1', 'tier2', 'totalCapital'] as const) expect(amount(key)).toMatchObject({ Bank: bank[key], Group: group[key], 'Bank ratio': null, 'Group ratio': null });
    expect(Number(amount('totalCapital').Bank)).toBe(Number(amount('tier1').Bank) + Number(amount('tier2').Bank));
    expect(Number(amount('totalCapital').Group)).toBe(Number(amount('tier1').Group) + Number(amount('tier2').Group));
    expect(Number(amount('riskWeightedAssets').Bank)).toBeCloseTo(weighted(bank.items), 0);
    expect(Number(amount('riskWeightedAssets').Group)).toBeCloseTo(weighted(group.items), 0);
    for (const [ratio, over, under] of [['cet1Ratio', 'cet1', 'riskWeightedAssets'], ['tier1Ratio', 'tier1', 'riskWeightedAssets'], ['totalRatio', 'totalCapital', 'riskWeightedAssets'], ['leverageRatio', 'tier1', 'leverageAssets']] as const)
      for (const of of ['Bank', 'Group'] as const) expect([ratio, of, Number(amount(ratio)[`${of} ratio`])]).toEqual([ratio, of, expect.closeTo(Number(amount(over)[of]) / Number(amount(under)[of]), 10)]);
  }, 30_000);
  it('have what is behind by how far it is behind, loan by loan type, as the loan book has it', () => {
    const { engine, game: s } = play('lenders'), { grid, chargedOff, recovered, provision, allowance } = s.bank.loans, late = need(grid.late), width = grid.tiers * grid.buckets, SLOTS = late.length / grid.cells;
    const tables = say.formTables(lastOf(engine, s, 'bank')), told = ['auto_direct', 'ci_term', 'res_1st_fixed30'];
    for (const id of told) {
      const p = engine.catalog.loans.findIndex((one) => one.id === id), slot = (k: number) => sum(Array.from({ length: width }, (_, cell) => (Number(grid.balance[p * width + cell]) ? Number(late[(p * width + cell) * SLOTS + k]) : 0))), stops = need(engine.catalog.credit.nonaccrualAt90)[p] === 1;
      // In the loan book: missed one payment, on easier terms, two behind, three behind, and with those who collect.
      const [missed = 0, eased = 0, two = 0, three = 0, collected = 0] = [0, 1, 2, 3, 4].map(slot);
      expect(new Set([missed + eased, two, collected]).size).toBe(3);
      expect(row(tables, 'Credit by product', 'Product', nameOf(id))).toMatchObject({
        'One payment behind': missed + eased, 'Two behind': two, 'Three or more': stops ? 0 : three, Nonaccrual: collected + (stops ? three : 0), 'Charged off': Number(chargedOff[p]), Recovered: Number(recovered[p]), Provision: Number(provision[p]), Allowance: Number(allowance[p]),
      });
    }
  }, 30_000);
  it('have the holding company’s own schedule by its own books', () => {
    const { engine, game: s } = play('insured'), { balances, periods } = need(s.organization.parent).ledger, { parentLines: words } = reportsUi, tables = say.formTables(lastOf(engine, s, 'parent')), activity = need(periods.at(-1)).activity, { roles } = bankConfig.coa;
    const amount = (key: (typeof PARENT_LINES)[number]) => row(tables, 'Schedule of the holding company', 'Line', words[key] ?? ''), equity = 0 - booked(engine, balances, '3'), all = booked(engine, balances, '1', '2');
    expect(amount('cash').Amount).toBe(booked(engine, balances, '11'));
    expect(Number(amount('expensesPayable').Amount) + 0).toBe(0 - booked(engine, balances, roles.accruedExpenses));
    // What it has in its bank stands in its equity and not among its other accounts: the two sides of its books meet by it.
    expect(amount('equity').Amount).toBe(equity);
    expect(amount('investment').Amount).toBe(equity - all);
    expect(amount('investment').Amount).toBe(booked(engine, s.bank.ledger.balances, '1', '2'));
    expect(amount('doubleLeverage')).toMatchObject({ Amount: null, Ratio: expect.closeTo((equity - all) / equity, 10) as number });
    expect(amount('netIncome').Amount).toBe(need(periods.at(-1)).netIncome);
    expect(amount('tax').Amount).toBe(booked(engine, activity, '90'));
    expect(amount('pickup').Amount).toBe(need(s.bank.ledger.periods.at(-1)).netIncome);
  }, 30_000);
});

describe('what the businesses report beside the accounts', () => {
  const { schedules: words, when } = reportsUi;
  const of = (engine: Engine, s: GameState, span: 'month' | 'trailing', scope: 'company' | 'consolidated' = 'company') => {
    const tables = say.scheduleTables(formOf({ ...lastOf(engine, s, scope, span), filed: null } as never)), rows = tables.flatMap((one) => one.rows);
    return (group: keyof typeof words, key: string) => { const { title, items } = words[group], found = rows.find((one) => one.Business === title && one.Line === (items as Readonly<Record<string, string>>)[key]); return found ? [found.Amount ?? found.Number, found.When] : null; };
  };
  /** The closes of the desks over the months told, and the last alone. */
  const closes = <T>(s: GameState, months: number, pick: (h: never) => T | undefined) => { const to = s.meta.monthIndex - 1, all = (s.entityBooks?.services?.desks ?? []).flatMap((d) => (d.history as readonly { readonly month: number }[]).filter((h) => h.month > to - months && h.month <= to)); return { span: all.flatMap((h) => pick(h as never) ?? []), end: all.filter((h) => h.month === to).flatMap((h) => pick(h as never) ?? []) }; };

  it.each([['month', 1], ['trailing', 12]] as const)('of a trust department and an investment program over a %s: what they look after at its end, and what they earned over it', (span, months) => {
    const { engine, game: s } = play('fiduciary'), at = of(engine, s, span);
    const trust = closes(s, months, (h: { trust?: Readonly<Record<string, number>> }) => h.trust), wealth = closes(s, months, (h: { wealth?: Readonly<Record<string, number>> }) => h.wealth);
    const total = (rows: readonly Readonly<Record<string, number>>[], key: string) => sum(rows.map((one) => Number(one[key])));
    expect(total(trust.end, 'managed')).toBeGreaterThan(0);
    for (const key of ['managed', 'custodial', 'collective', 'claim']) expect([key, at('fiduciary', key)]).toEqual([key, [total(trust.end, key), when.end]]);
    for (const key of ['accounts', 'participants']) expect([key, at('fiduciary', key)]).toEqual([key, [Math.round(total(trust.end, key) * 10) / 10, when.end]]);
    expect(at('fiduciary', 'income')).toEqual([total(trust.span, 'income'), when.span]);
    for (const key of ['managed', 'providerAssets', 'claim']) expect([key, at('wealth', key)]).toEqual([key, [total(wealth.end, key), when.end]]);
    // Through an outside broker it is what the network earns, and nothing is earned for advice.
    expect([at('wealth', 'networking'), at('wealth', 'advisory')]).toEqual([[total(wealth.span, 'income'), when.span], [0, when.span]]);
  }, 30_000);
  it('of insurance: commissions under commissions, and what annuities bring under annuities', async () => {
    const { openBroker } = await import('../../../packages/sim/bin/brokerage'), { engine, play: on } = await import('../../../packages/sim/bin/treasury'), s = openBroker();
    on(s, 13);
    const sold = closes(s, 12, (h: { wealth?: { insuranceIncome?: number } }) => h.wealth?.insuranceIncome), at = of(engine, s, 'trailing');
    expect(sum(sold.span)).toBeGreaterThan(0);
    expect([at('insurance', 'annuities'), at('insurance', 'income')]).toEqual([[sum(sold.span), when.span], [0, when.span]]);
    // And an agency that sells none.
    const { engine: other, game: g } = play('insured'), agency = closes(g, 12, (h: { agency?: { annuityIncome?: number }; revenue: number }) => (h.agency ? h.revenue - (h.agency.annuityIncome ?? 0) : undefined)), told = of(other, g, 'trailing', 'consolidated');
    expect(sum(agency.span)).toBeGreaterThan(0);
    expect([told('insurance', 'income'), told('insurance', 'annuities')]).toEqual([[sum(agency.span), when.span], [0, when.span]]);
  }, 30_000);
  it('of community development and of servicing, as the bank’s books hold them', () => {
    const { engine, game: s } = play('development'), at = of(engine, s, 'trailing'), { holdings, allowance } = need(s.bank.community), left = (kinds: readonly string[]) => sum(holdings.filter((one) => kinds.includes(one.kind)).map((one) => one.balance));
    expect([at('community', 'loans'), at('community', 'deposits'), at('community', 'funds')]).toEqual([[left(['loan']), when.end], [left(['deposit']), when.end], [left(['lihtc', 'nmtc']), when.end]]);
    expect(at('community', 'unfunded')).toEqual([sum(holdings.filter((one) => !one.fund).map((one) => one.amount - one.funded)), when.end]);
    expect(at('community', 'allowance')).toEqual([allowance, when.end]);
    const months = need(s.entityBooks?.communities?.[0]).history.filter((h) => h.month >= s.meta.monthIndex - 12);
    expect(at('community', 'provision')).toEqual([sum(months.map((h) => h.provision)), when.span]);
    expect(at('community', 'chargedOff')).toEqual([sum(months.map((h) => h.work.chargedOff)), when.span]);
    const { engine: other, game: g } = play('lenders'), rights = need(need(g.bank.capital).items.find((one) => one.id === 'mortgageServicingRights'));
    expect(of(other, g, 'month')('servicing', 'rights')).toEqual([(rights as { grossInvestment?: number }).grossInvestment, when.end]);
    expect(of(other, g, 'month')('servicing', 'weighted')).toEqual([rights.exposure * rights.weight, when.end]);
  }, 30_000);
});
