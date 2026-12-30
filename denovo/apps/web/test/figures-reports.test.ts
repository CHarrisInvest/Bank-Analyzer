import { bankConfig, reportsUi, type PARENT_LINES } from '@denovo/config';
import { createEngine, credit, debit, money, post, type Engine, type GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import * as say from '../src/screens/corporate/report-words';
import { setup } from '../../../packages/sim/bin/servicing';
import { nameOf } from '../src/names';
import { marketAssets } from './business-games';
import { booked, gamesOf, go, nowOf } from './figure-table';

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

describe('the statements', () => {
  it('have each account under Current as the books closed the period and under Previous as they closed the one before', () => {
    const { engine, game: s } = play('insured'), { leaves } = engine.catalog.chart, [now, was] = [lastOf(engine, s, 'bank'), engine.statements(s, { scope: 'bank', span: 'month', to: s.meta.monthIndex - 2, shareDate: s.meta.monthIndex - 1 })].map(say.ofWhole) as [say.Statements, say.Statements];
    const [last, before] = [need(s.bank.ledger.periods.at(-1)), need(s.bank.ledger.periods.at(-2))], cash = bankConfig.coa.roles.cash;
    let told = 0, moved = 0;
    for (const [tables, of] of [[say.balanceTables(now, was), (p: typeof last) => p.closing], [say.incomeTables(now, was).slice(1), (p: typeof last) => p.activity]] as const) for (const one of tables.flatMap((table) => table.rows)) {
      const leaf = leaves.find((x) => x.code === one.Account);
      if (!leaf) continue;
      // Shown as a reader has it: what is owned and what is spent as the books have them, what is owed, owned by holders and earned the other way about.
      const sides = [of(last), of(before)].map((values) => Math.abs(Number(values[leaf.leaf])));
      expect([one.Account, Math.abs(Number(one.Current)), Math.abs(Number(one.Previous))]).toEqual([one.Account, ...sides]);
      told++;
      if (sides[0] !== sides[1]) moved++;
    }
    expect([told > 40, moved > 20]).toEqual([true, true]);
    const total = (title: string, tables: Tables, key: string) => { const { Current, Previous } = row(tables, title, 'Line', key); return [Current, Previous]; }, both = (f: (p: typeof last) => number) => [f(last), f(before)];
    const income = say.incomeTables(now, was), flows = say.flowTables(now, was), { flows: named } = reportsUi, at = (p: typeof last) => (cls: string) => leaves.reduce((n, x) => n + (x.class === cls ? Number(p.activity[x.leaf]) : 0), 0);
    expect(total('Income and OCI', income, 'Interest income')).toEqual(both((p) => 0 - at(p)('interestIncome')));
    expect(total('Income and OCI', income, 'Interest expense')).toEqual(both((p) => at(p)('interestExpense')));
    expect(total('Income and OCI', income, 'Net interest income')).toEqual(both((p) => 0 - at(p)('interestIncome') - at(p)('interestExpense')));
    expect(total('Income and OCI', income, 'Net income')).toEqual(both((p) => p.netIncome));
    expect(total('Cash flows', flows, need(named.closing))).toEqual(both((p) => booked(engine, p.closing, cash)));
    expect(total('Cash flows', flows, need(named.opening))).toEqual([booked(engine, before.closing, cash), booked(engine, need(s.bank.ledger.periods.at(-3)).closing, cash)]);
    expect(total('Cash flows', flows, need(named.netIncome))).toEqual(both((p) => p.netIncome));
    expect(sum([named.operating, named.investing, named.financing].map((key) => Number(total('Cash flows', flows, need(key))[0])))).toBe(booked(engine, last.closing, cash) - booked(engine, before.closing, cash));
  }, 30_000);
  it('have equity as the books began and ended each period, with what the period earned between them, in all and account by account', () => {
    const { engine, game: s } = play('insured'), now = say.ofWhole(lastOf(engine, s, 'bank')), was = say.ofWhole(engine.statements(s, { scope: 'bank', span: 'month', to: s.meta.monthIndex - 2, shareDate: s.meta.monthIndex - 1 })), { equity: named } = reportsUi;
    const [last, before, third] = [need(s.bank.ledger.periods.at(-1)), need(s.bank.ledger.periods.at(-2)), need(s.bank.ledger.periods.at(-3))], own = (p: typeof last) => 0 - booked(engine, p.closing, '3'), tables = say.equityTables(now, was);
    const at = (key: string) => { const { Current, Previous } = row(tables, 'Changes in equity', 'Line', need(named[key])); return [Current, Previous]; };
    expect(at('end')).toEqual([own(last), own(before)]);
    expect(at('begin')).toEqual([own(before), own(third)]);
    expect(at('netIncome')).toEqual([last.netIncome, before.netIncome]);
    expect(own(last)).not.toBe(own(before));
    const ends = row(tables, 'Equity by account', 'Line', need(named.end));
    for (const leaf of engine.catalog.chart.leaves.filter((one) => one.class === 'equity' && one.name in ends)) expect([leaf.name, ends[leaf.name]]).toEqual([leaf.name, 0 - Number(last.closing[leaf.leaf])]);
    expect(ends.Total).toBe(own(last));
  }, 30_000);
  it('have each line’s costs under their own headings: its own, those shared with it and the overhead', () => {
    const { engine, game: s } = play('insured'), view = engine.performance(s, { cut: 'line', span: 'month', books: 'company' });
    if (view.why !== null) throw new Error('no results');
    const rows = need(say.lineTables(view, nowOf(s))[0]).rows, apart = view.rows.filter((one) => one.figures.allocated !== one.figures.overhead);
    expect(rows).toHaveLength(view.rows.length);
    expect(apart.length).toBeGreaterThan(3);
    view.rows.forEach(({ figures: f }, i) => expect(rows[i]).toMatchObject({ 'Net income': f.net, Revenue: f.revenue, 'Direct costs': f.direct, 'Shared costs': f.allocated, Overhead: f.overhead, Provision: f.provision, 'Before tax': f.pretax, Tax: f.tax }));
  }, 30_000);
  it('have each sum of the holding company’s record with its supervisor under its own name', () => {
    const { engine, game: s } = play('group'), own = need(lastOf(engine, s, 'parent').supervision), { supervision: named } = reportsUi, at = (month: number | null) => `month ${String(month)}`;
    // Every sum of its own size, so that one told for another is seen.
    const apart = { ...own, settled: 1_100, capacity: 2_200, request: { bank: 1, opened: 3, due: 6, need: 3_300, response: null, amount: 4_400, decides: null, status: 'requested' as const }, affiliate: { ...own.affiliate, single: 5_500, aggregate: 6_600, all: 7_700 }, debt: { ...own.debt, debt: 8_800 } };
    const told = say.supervisionTables({ supervision: apart } as never, at), of = (key: keyof typeof named) => row(told, named.title, 'Line', named[key]).Amount;
    expect((['settled', 'capacity', 'asked', 'single', 'aggregate', 'used', 'debt'] as const).map(of)).toEqual([1_100, 2_200, 3_300, 5_500, 6_600, 7_700, 8_800]);
  }, 30_000);
  it('have the measures of this period under Current and those of the one before under Previous, by the books of each', () => {
    const { engine, game: s } = play('insured'), { measures: named } = reportsUi, [last, before] = [need(s.bank.ledger.periods.at(-1)), need(s.bank.ledger.periods.at(-2))];
    const tables = say.measureTables(lastOf(engine, s, 'bank'), engine.statements(s, { scope: 'bank', span: 'month', to: s.meta.monthIndex - 2, shareDate: s.meta.monthIndex - 1 }));
    const assets = (p: typeof last) => booked(engine, p.closing, '1'), equity = (p: typeof last) => 0 - booked(engine, p.closing, '3'), product = (id: string) => need(engine.catalog.deposits.find((one) => one.id === id)).ledger.balance;
    const deposits = (p: typeof last) => 0 - booked(engine, p.closing, ...new Set(engine.catalog.deposits.map((one) => product(one.id))));
    const shows = (title: string, key: string, f: (p: typeof last) => number) => { const { Current, Previous } = row(tables, title, 'Line', need(named[key as keyof typeof named])), [a, b] = [f(last), f(before)]; expect(a).not.toBe(b); expect([key, Current, Previous]).toEqual([key, expect.closeTo(a, 8), expect.closeTo(b, 8)]); };
    shows('Averages and losses', 'averageAssets', assets);
    shows('Averages and losses', 'averageEquity', equity);
    shows('Averages and losses', 'averageDeposits', deposits);
    shows('Performance measures', 'returnOnAssets', (p) => (p.netIncome * 12) / assets(p));
    shows('Performance measures', 'returnOnEquity', (p) => (p.netIncome * 12) / equity(p));
    shows('Performance measures', 'equityToAssets', (p) => equity(p) / assets(p));
  }, 30_000);
  it('have a dividend as declared in the month it is declared and as paid in the month it is paid', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true }), amount = 10_000_123, { chart, roles } = engine.catalog, dollars = money.fromDollars;
    const s = engine.newGame(setup);
    engine.submitDecisions(s, { modes: { securities: 'manual', funding: 'manual' }, minimumCashShareOfDeposits: 0.15 });
    // Earnings to pay it out of, as the engine's own tests of dividends have them.
    post(chart, s.bank.ledger, { period: 0, phase: 'accrual', source: 'fixture.revenue', lines: [debit(roles.cash, dollars(10e6)), credit(roles.serviceCharges, dollars(10e6))] });
    go(engine, s, 3);
    expect(engine.submitDecisions(s, { dividend: { action: 'special', entity: 1, authorized: true, amount, declare: s.meta.monthIndex, lag: 1, seekExcess: false } }).issues).toEqual([]);
    const seen = new Set<string>();
    for (let k = 0; k < 5; k++) {
      go(engine, s);
      const month = s.meta.monthIndex - 1, { declared, paid } = need(s.distributions.orders.at(-1)), told = need(need(say.commonTables(lastOf(engine, s, 'bank'), null)[0]).rows[0]);
      expect(told).toMatchObject({ 'Dividends declared': declared === month ? amount : 0, 'Dividends paid': paid === month ? amount : 0 });
      // A share: what was earned for it in the month, and what of the bank's own books stands behind it at the end.
      const shares = sum(need(s.distributions.orders.at(-1)).mandate.holders.map((one) => one.shares)), { closing, netIncome } = need(s.bank.ledger.periods.at(-1)), code = (id: string) => booked(engine, closing, id);
      expect([told['Average shares'], Number(told['Earnings per share'])]).toEqual([shares, expect.closeTo(netIncome / shares, 8)]);
      expect(Number(told['Tangible book value per share'])).toBeCloseTo((0 - code('3') + code('3130')) / shares, 8);
      // Over a year what was declared is a part of what was earned, and the rest is kept.
      const year = need(need(say.commonTables(lastOf(engine, s, 'bank', 'trailing'), null)[0]).rows[0]), earned = sum(s.bank.ledger.periods.flatMap((one) => (one.period >= 0 && one.period > month - 12 ? [one.netIncome] : []))), out = declared !== null && declared <= month ? amount : 0;
      expect(earned).toBeGreaterThan(amount);
      expect(year).toMatchObject({ 'Paid out of earnings': expect.closeTo(out / earned, 10) as number, 'Kept in the company': earned - out, 'Dividends per share': expect.closeTo(out / shares, 10) as number });
      if (declared === month && paid !== month) seen.add('declared');
      if (paid === month && declared !== month) seen.add('paid');
    }
    expect([...seen]).toEqual(['declared', 'paid']);
  }, 30_000);
});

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
    // 2026-12-29, the review of Phase 9 (3.4): with its bank it has the insurer it owns itself, whose worth stands on the insurer's own books.
    const insurers = need(s.entityBooks).children.filter((x) => x.owner === 2).reduce((n, x) => n - booked(engine, x.ledger.balances, '3'), 0);
    expect(insurers).toBeGreaterThan(0);
    expect(amount('doubleLeverage')).toMatchObject({ Amount: null, Ratio: expect.closeTo((equity - all + insurers) / equity, 10) as number });
    expect(amount('netIncome').Amount).toBe(need(periods.at(-1)).netIncome);
    expect(amount('tax').Amount).toBe(booked(engine, activity, '90'));
    expect(amount('pickup').Amount).toBe(need(s.bank.ledger.periods.at(-1)).netIncome);
    // Its own income is what it earned and spent itself: every account of income and expense the bank's chart has, but tax. Its share of the bank's income is in an account of its own beside them.
    const own = 0 - booked(engine, activity, '4', '5', '6', '7', '8');
    expect(Number(amount('separatePretax').Amount)).toBe(own);
    expect(own).not.toBe(0);
    expect(own + Number(amount('pickup').Amount) - Number(amount('tax').Amount)).toBe(need(periods.at(-1)).netIncome);
  }, 30_000);
  it('have all the holding company borrowed under its debt: its loans and its notes alike', async () => {
    const b = companyBench(bankConfig, true, await marketAssets()), { engine } = b, s = b.opening(), owed = () => sum(s.bank.finance.issues.filter((one) => one.terms.entity === 2 && one.terms.kind !== 'preferred' && one.retired === null).map((one) => one.par));
    const debt = () => { const told = row(say.formTables(lastOf(engine, s, 'parent')), 'Schedule of the holding company', 'Line', reportsUi.parentLines.debt); return Number(told.Amount); };
    const kinds = new Set<string>();
    for (const instrument of [{ kind: 'term', rate: 'floating', months: 60 }, { kind: 'sub', rate: 'hybrid', months: 120 }] as const) {
      b.sign(s, { instrument: { action: 'issue', entity: 2, authorized: true, amount: 200_000_000, callable: false, minimum: 100, ...instrument } } as never);
      for (let k = 0; !s.bank.finance.issues.some((one) => one.terms.kind === instrument.kind); k++) { if (k > 6) throw new Error(`no ${instrument.kind}`); b.play(s); }
      kinds.add(instrument.kind);
      expect(owed()).toBeGreaterThan(0);
      expect(debt()).toBe(owed());
      const { balances } = need(s.organization.parent).ledger;
      expect(row(say.formTables(lastOf(engine, s, 'parent')), 'Schedule of the holding company', 'Line', reportsUi.parentLines.debtToEquity).Ratio).toBeCloseTo(owed() / (0 - booked(engine, balances, '3')), 10);
    }
    expect(owed()).toBe(400_000_000);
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
  it('of an agency that places annuities for the bank’s broker: its commissions without them, and they by themselves', async () => {
    const { openAgency, mandate } = await import('../../../packages/sim/bin/agency'), { team } = await import('../../../packages/sim/bin/wealth'), { example, openBroker } = await import('../../../packages/sim/bin/brokerage'), { engine, play: on } = await import('../../../packages/sim/bin/treasury');
    const s = openAgency({ ...mandate, failure: 41 }, { ...team, producers: 1 });
    openBroker({ ...example, annuity: { ...need(example.annuity), agencyId: 1, carrier: 'first', replacement: 'other', arrangement: 'upfront' } } as never, s);
    let seen = 0;
    for (let k = 0; seen < 2; k++) {
      if (k > 30) throw new Error('it placed none');
      on(s, 1);
      const rows = closes(s, 1, (h: { agency?: { annuityIncome?: number }; revenue: number }) => (h.agency ? [h.revenue, h.agency.annuityIncome ?? 0] : undefined)).span as unknown as number[], [all = 0, annuities = 0] = rows, at = of(engine, s, 'month', 'consolidated');
      if (annuities === 0 || all === annuities) continue;
      seen++;
      // What the broker's own books have of annuities beside it is the network's.
      const wealth = sum(closes(s, 1, (h: { wealth?: { insuranceIncome?: number } }) => h.wealth?.insuranceIncome).span);
      expect([at('insurance', 'income'), at('insurance', 'annuities')]).toEqual([[all - annuities, when.span], [annuities + wealth, when.span]]);
    }
  }, 60_000);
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
