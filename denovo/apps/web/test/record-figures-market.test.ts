import { bankConfig, groupConfig, instruments, ratings, trading, type DisclosureCommand } from '@denovo/config';
import { createEngine, marketRatesFromMacro, money, type DecisionPatch, type Engine, type GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import * as tables from '../src/screens/corporate/record-tables';
import type { ReportTable } from '../src/screens/corporate/report-words';
import { marketAssets } from './business-games';
import { booked, go } from './figure-table';

/**
 * The tables of Corporate > Capital actions, Shareholders and stock, Guidance and Board, every figure beside the ledger, the register of
 * owners, the orders signed, the config or a sum written here, in two games: a listed bank that gives guidance and meets a campaign, and a
 * holding company that sold shares, changed owners and holds another bank's note (Stage 35, the recheck of round 2). The tables of
 * dividends and debt are in `record-figures.test.ts`.
 */
type Row = ReportTable['rows'][number];
const D = money.fromDollars, sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);
const rowsOf = (all: readonly ReportTable[], title: string) => need(all.find((one) => one.title === title)).rows;
const at = (rows: readonly Row[], name: string, column = 'Amount') => Number(need(rows.find((one) => one.Line === name))[column]);
const differ = (row: Row, ...names: string[]) => expect(new Set(names.map((name) => row[name])).size, JSON.stringify(row)).toBe(names.length);
const NAMES = { organizers: 'Organizers', local: 'Local investors', community: 'Community investors', accredited: 'A few large investors', retail: 'Small investors', institution: 'Institutions', director: 'Directors', employee: 'Employees', sponsor: 'The employee plan' } as const;
/** Equity of one entity as its own books have it, a month's end. */
const equityAt = (engine: Engine, s: GameState, month: number) => 0 - booked(engine, need((s.organization.parent?.ledger ?? s.bank.ledger).periods.find((one) => one.period === month)).closing, '3');

const YEAR = 2029, FIRST = { eps: [25, 32], nii: [0, 0.2], expense: [0.01, 0.06], loans: [0.05, 0.7], deposits: [0, 0.1] } as const, THEN = { ...FIRST, eps: [40, 41] } as const;
let engine: Engine, s: GameState, group: { readonly engine: Engine; readonly s: GameState }, bought = 0;
beforeAll(async () => {
  const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0421, treasury5y: 0.0411, treasury10y: 0.0447, treasury30y: 0.0495 });
  engine = createEngine(bankConfig, { checkInvariants: true });
  s = engine.newGame({ seed: 'GOLDEN-1', bankName: 'Golden State Bank', homeState: 'CA', countyDeposits: 2e9, commonStock: D(10e6), surplus: D(230e6), preOpeningCosts: D(1.5e6), rates });
  const sign = (patch: DecisionPatch) => expect(engine.submitDecisions(s, patch).issues, JSON.stringify(patch)).toEqual([]);
  const guidance = (action: 'issue' | 'revise', ranges: object) => ({ disclosure: { issuer: 1, action, year: YEAR, authorized: true, ranges } as unknown as DisclosureCommand });
  go(engine, s, 17);
  sign({ budget: { growth: 0.05, roa: 0.002, expenseRatio: 0.07 } });
  go(engine, s, 7);
  sign({ common: { issuer: 1, action: 'ipo', tier: 'premier', price: need(engine.common(s).prices.find((one) => one.action === 'ipo')?.quote).price, authorized: true, shares: 10_000_000, minimum: 1, settle: 26 } });
  go(engine, s, 6);
  sign({ ...guidance('issue', FIRST), rating: { action: 'request', entity: 1, authorized: true }, dividend: { action: 'policy', entity: 1, authorized: true, lag: 0, seekExcess: true, mode: 'policy', policy: { kind: 'fixed', cents: 2 }, limit: D(500_000) } });
  go(engine, s, 3);
  sign(guidance('revise', THEN));
  // Its shares have returned far less than other banks' by month 38, and some of those who own them begin a campaign.
  go(engine, s, 10);
  const b = companyBench(bankConfig, true, await marketAssets()), g = b.opening();
  b.play(g, 6);
  bought = D(1e6);
  b.sign(g, { instrument: { action: 'buyBond', entity: 1, amount: bought, issuer: 1, authorized: true } } as never);
  b.play(g, 3);
  group = { engine: b.engine, s: g };
}, 120_000);

describe('capital actions', () => {
  it('what being listed costs is told charge by charge, and the charges and what is paid once come to all of it', () => {
    const rows = rowsOf(tables.accessTables(engine.common(s).access), 'Registration and its cost by month'), { annual, premier, legal, audit } = bankConfig.access, row = (month: number) => need(rows.find((one) => one.Month === month)), year = (dollars: number) => D(dollars / 12);
    const charges = { Exchange: premier.annual, Filings: annual.filing, Audit: annual.audit, Counsel: annual.counsel, 'Investor relations': annual.relations, Insurance: annual.insurance, Committees: annual.committees, Officers: annual.executive, Staff: annual.staff } as const, monthly = sum(Object.values(charges).map(year));
    for (const [name, dollars] of Object.entries(charges)) expect([row(26)[name], row(42)[name], row(25)[name]], name).toEqual([year(dollars), year(dollars), 0]);
    expect(new Set(Object.values(charges)).size).toBe(8);
    // Lawyers and auditors prepare the offering the month it is filed, and the exchange asks an entry fee the month it opens.
    expect([row(24)['One-time'], row(26)['One-time'], row(27)['One-time']]).toEqual([D(legal + audit), D(premier.entry), 0]);
    expect([row(24)['In all'], row(26)['In all'], row(42)['In all']]).toEqual([D(legal + audit), D(premier.entry) + monthly, monthly]);
    for (const one of rows) expect(one['In all']).toBe(sum(['Exchange', 'Filings', 'Audit', 'Counsel', 'Investor relations', 'Insurance', 'Committees', 'Officers', 'Staff', 'Attestation', 'Large filer', 'One-time'].map((name) => Number(one[name]))));
    // Its shares in public hands are all but its organizers’, at the price of the month before; every owner is a record holder of its own but the small investors.
    const register = need(s.common.registers.at(-1)), price = need(s.trading.rows.find((one) => one.month === 41)).price;
    expect([row(42).Records, row(42)['Shares in public hands']]).toEqual([sum(register.positions.map((one) => one.records ?? 1)), Math.round((register.shares - sum(register.positions.filter((one) => one.holder === 'organizers').map((one) => one.shares))) * need(price))]);
    expect([row(42).Listing, row(42).Registered, row(25).Registered]).toEqual(['Premier exchange', 'Yes', 'No']);
    // The two charges of a larger filer stand under their own names.
    const of = tables.accessTables([{ ...need(engine.common(s).access.at(-1)), charges: { ...need(engine.common(s).access.at(-1)).charges, attestation: 11, largeSupplement: 22 } }]);
    expect(need(of[0]).rows[0]).toMatchObject({ Attestation: 11, 'Large filer': 22 });
  });
  it('an offering brought its price for each share sold, less its fees, and did to a share and to each owner what the register shows', () => {
    const c = engine.common(s), order = need(s.common.orders[0]), [before, after] = s.common.registers, { fee } = bankConfig.access, sold = need(after).shares - need(before).shares, gross = sold * order.terms.price;
    const [terms, who, share, owners] = tables.orderTables(c).map((one) => one.rows);
    expect(need(terms)[0]).toEqual({ Order: 1, Action: 'First public offering', Issuer: 'Bank', Shares: 10_000_000, Price: order.terms.price, Least: 1, Settles: 26, 'Asked for': sold, Filled: sold, Gross: gross, Fees: Math.round(gross * fee), Tax: 0, Net: gross - Math.round(gross * fee) });
    const newly = (holder: string) => sum(need(after).positions.filter((one) => one.holder === holder).map((one) => one.shares));
    expect(need(who)).toEqual([{ Order: 1, Holders: 'Small investors', 'Asked for': expect.any(Number), Received: newly('retail') }, { Order: 1, Holders: 'Institutions', 'Asked for': expect.any(Number), Received: newly('institution') }]);
    // What a share stood for: the equity at the end of the month before over the shares there were, and the same with the money that came over those there are.
    const book = equityAt(engine, s, 25), power = need(s.valuation.history.find((one) => one.claim.month === 25)).power.earnings, net = gross - Math.round(gross * fee), old = need(before).shares, all = need(after).shares, row = need(need(share)[0]);
    expect(row).toEqual({ Order: 1, 'Shares before': old, 'Shares after': all, Dilution: 1 - old / all, 'Tangible book before': book / old, 'Tangible book after': (book + net) / all, 'Earnings before': power / old, 'Earnings after': power / all });
    differ(row, 'Tangible book before', 'Tangible book after', 'Earnings before', 'Earnings after');
    const first = need(need(owners).find((one) => one.Owner === 'Organizers 1')), fund = need(need(owners).find((one) => String(one.Owner).startsWith('Institutions'))), held = need(need(after).positions.find((one) => one.id === 'organizers-0')).shares;
    expect(first).toEqual({ Month: 26, Owner: 'Organizers 1', Shares: held, 'Held before': held / old, 'Held after': held / all, Change: held / all - held / old, 'Paid in': 0 });
    expect([fund['Held before'], fund['Held after'], fund['Paid in']]).toEqual([0, Number(fund.Shares) / all, Number(fund.Shares) * order.terms.price]);
    expect(sum(need(owners).map((one) => Number(one['Paid in'])))).toBe(gross);
  });
  it('an order that asked for more than it was given, and one with a tax, keep the two apart', () => {
    const c = group.engine.common(group.s), big = need(c.orders.find((one) => need(one.final).requested > need(one.final).filled)), [terms, who] = tables.orderTables(c).map((one) => one.rows), row = need(need(terms).find((one) => one.Order === big.id)), registers = group.s.common.registers;
    const sold = need(registers.find((one) => one.month === big.terms.settle)).shares - need(registers.findLast((one) => one.month < big.terms.settle)).shares;
    expect([row.Filled, row.Issuer, need(need(who).find((one) => one.Order === big.id)).Received]).toEqual([sold, 'Holding company', sold]);
    expect([Number(row['Asked for']) > sold, need(need(who).find((one) => one.Order === big.id))['Asked for'] === row['Asked for']]).toEqual([true, true]);
    const taxed = { ...big, final: { ...need(big.final), fees: 11, tax: 22 } };
    expect(need(tables.orderTables({ orders: [taxed], effects: [] } as never)[0]).rows[0]).toMatchObject({ Fees: 11, Tax: 22 });
  });
  it('the owners at each change, and who may vote, hold what the register has of theirs, of all the shares', () => {
    for (const [e, game] of [[engine, s], [group.engine, group.s]] as const) {
      const rows = rowsOf(tables.registerTables(e.common(game).registers), 'Owners at each change');
      for (const register of game.common.registers) for (const holder of new Set(register.positions.map((one) => one.holder))) {
        const own = register.positions.filter((one) => one.holder === holder), shares = sum(own.map((one) => one.shares));
        expect(rows).toContainEqual({ Month: register.month, Owners: NAMES[holder as keyof typeof NAMES], Records: sum(own.map((one) => one.records ?? 1)), Shares: shares, Held: shares / register.shares, 'A change of owners for tax': register.change ? 'Yes' : 'No' });
      }
    }
    expect(group.s.common.registers.some((one) => one.change)).toBe(true);
    const register = need(s.common.registers.at(-1)), of = (...holders: string[]) => sum(register.positions.filter((one) => holders.includes(one.holder)).map((one) => one.shares)), index = Math.floor(of('institution') * trading.market.passive);
    expect(rowsOf(tables.votingTables(engine.trading(s)), 'Who may vote')).toEqual([['Directors, officers and organizers', of('organizers')], ['Local investors', of('local', 'community')], ['Small investors', of('retail')], ['Institutions', of('institution') - index], ['Index funds', index]].map(([Owners, shares]) => ({ Owners, Shares: shares, 'Of the votes': Number(shares) / register.shares })));
  });
  it('the limit on older tax losses is the tax-exempt rate on what the owners’ shares were worth, and the losses are the returns’ own', () => {
    const { common } = bankConfig, c = group.engine.common(group.s), rows = rowsOf(tables.lossTables(c.bankLimits, c.parentLimits), 'Limits on older tax losses'), change = need(group.s.common.registers.find((one) => one.change)).month;
    expect(rows.map((row) => [row.Issuer, row.Since])).toEqual([['Bank', change], ['Holding company', change]]);
    for (const [row, tax] of [[need(rows[0]), group.s.bank.tax], [need(rows[1]), need(group.s.organization.parent).tax]] as const) {
      expect(row['Limit a year']).toBe(Math.round(Number(row['Owners’ value']) * common.taxExemptRate));
      // It has made nothing but losses since, so what it had then is still all there: the year before the change and after it add to today's.
      expect([Number(row['Older federal losses']) > 0, Number(row['Older federal losses']) < tax.nol]).toEqual([true, true]);
      expect(row['Older federal losses']).not.toBe(row['Limit a year']);
    }
    // The holding company's are its own bills up to the change: it has earned nothing itself.
    const spent = need(group.s.organization.parent).ledger.periods.filter((one) => one.period < change).map((one) => booked(group.engine, one.activity, '5', '6', '8'));
    expect(need(rows[1])['Older federal losses']).toBe(sum(spent));
    // Every column of a limit of several years, each figure its own: 100 a year, 90 left of this one's, 30 carried from the last.
    const pool = (n: number) => ({ carry: 30 + n, opening: 500 + n, deficit: 40, priorUse: 5, used: 65 + n }), limit = { month: 9, value: 2857, annual: 100, available: 90, reserve: 0, blocked: 0, federal: pool(0), state: pool(3) };
    expect(need(tables.lossTables([limit], [])[0]).rows).toEqual([{ Issuer: 'Bank', Since: 9, 'Owners’ value': 2857, 'Limit a year': 100, 'Older federal losses': 540, 'Federal used this year': 65, 'Federal room left': 90 + 30 - 60, 'Older state losses': 543, 'State used this year': 68, 'State room left': 90 + 33 - 63 }]);
  });
});

describe('the value of its shares', () => {
  const rates = bankConfig.tax, income = (from: number, to: number, ...codes: string[]) => s.bank.ledger.periods.filter((one) => one.period >= from && one.period < to).map((one) => booked(engine, one.activity, ...codes));
  it('begins at a normal year: a year’s fees and provisions from the ledger, its taxes at the law’s rates, and what was reported', () => {
    const [earns] = tables.valueTables(engine.valuation(s).current).map((one) => one.rows), rows = need(earns), of = (name: string) => at(rows, name), { valuation } = bankConfig;
    // Fees are the year's, or twelve of its middle months where that is less.
    const fees = income(31, 43, '7').map((one) => 0 - one), gains = income(31, 43, '75'), sorted = fees.toSorted((a, b) => a - b), typical = (need(sorted[5]) + need(sorted[6])) / 2;
    expect(sum(gains)).toBe(0);
    expect(of('Fees')).toBe(Math.min(sum(fees), Math.round(12 * typical)));
    const provisions = sum(income(31, 43, '61')), losses = sum(s.summaries.slice(-12).map((one) => one.netChargeOffs));
    expect(of('Credit losses')).toBe(0 - Math.round(Math.max(0, provisions) * valuation.provisionWeight + Math.max(0, losses) * (1 - valuation.provisionWeight)));
    const before = of('Interest, after what its funding costs') + of('Fees') + of('Expenses') + of('Credit losses');
    expect(of('The bank before tax')).toBe(before);
    expect(of('Its tax') / before).toBeCloseTo(0 - rates.federalRate - rates.stateRate, 2);
    expect([of('The holding company, before tax'), of('Its tax there'), of('Preferred dividends')]).toEqual([-0, -0, -0].map((n) => expect.closeTo(n, 9)));
    expect(of('Earnings used')).toBe(before + of('Its tax'));
    expect(of('Earnings as reported')).toBe(sum(s.bank.ledger.periods.filter((one) => one.period >= 31).map((one) => one.netIncome)));
    // Expenses: the year's own, but for what being listed costs, which is taken at what a year of it comes to.
    const once = sum(s.access.filter((one) => one.month >= 31).map((one) => one.total)), fee = sum(s.ratings.bank.events.filter((one) => one.month >= 31).map((one) => one.cents)), yearly = 12 * need(s.access.at(-1)).recurring + engine.ratings(s).annualFee;
    expect(of('Expenses')).toBe(0 - (sum(income(31, 43, '8')) - once - fee + yearly));
  });
  it('and of a holding company: its own bills and debts apart from the bank’s', () => {
    const one = group.s.valuation.history.at(-1), rows = need(tables.valueTables({ ...need(one), power: { ...need(one).power, parentPretax: -900, parentTax: -90 }, debt: { ...need(one).debt, bank: { ...need(one).debt.bank, preferred: 7 }, parent: { ...need(one).debt.parent, preferred: 20 } } })[0]).rows;
    expect([at(rows, 'The holding company, before tax'), at(rows, 'Its tax there'), at(rows, 'Preferred dividends')]).toEqual([-900, 90, -27]);
    // What it reports is its bills at today's prices, for a year.
    const own = need(tables.valueTables(group.engine.valuation(group.s).current)[0]).rows, level = (month: number) => (1 + bankConfig.opex.annualGrowth) ** (month / 12), operations = [groupConfig.operations.professional, groupConfig.operations.administration, groupConfig.operations.compliance, groupConfig.operations.support];
    expect(at(own, 'The holding company, before tax')).toBeCloseTo(0 - 12 * sum(operations.map((dollars) => D((dollars * level(group.s.meta.monthIndex)) / 12))), 6);
    expect(group.s.access).toEqual([]);
  });
  it('asks for the Treasury’s yield, the market’s risk and the bank’s size and faults, less its franchise', () => {
    const asks = need(tables.valueTables(engine.valuation(s).current)[1]).rows, { valuation } = bankConfig, k = need(s.valuation.history.at(-1)), of = (name: string) => at(asks, name, 'Rate'), assets = need(s.summaries.at(-1)).totalAssets / 100;
    expect(of('Treasury yield')).toBe(0.0447);
    expect(of('For the market’s risk')).toBe(valuation.beta * valuation.erp);
    expect(of('For its size')).toBeCloseTo(valuation.sizePremium * (1 - assets / valuation.sizeDollars), 6);
    const faults = { 'Credit risk': 'credit', Concentration: 'concentration', Funding: 'funding', 'Uneven earnings': 'volatility', 'Securities under water': 'marks', Condition: 'condition' } as const;
    // Each fault is worth its most by how bad it is, and those that are not zero differ from each other.
    for (const [name, key] of Object.entries(faults)) expect(of(name), name).toBeCloseTo(valuation.premium[key] * k.signals[key], 12);
    expect(new Set(Object.values(faults).map((key) => valuation.premium[key])).size).toBeGreaterThan(3);
    expect(of('Less its franchise')).toBeCloseTo(0 - valuation.franchise * k.signals.franchise, 12);
    // Of every fault its own row, whatever the figures.
    const set = { credit: 0.01, concentration: 0.02, funding: 0.03, volatility: 0.04, marks: 0.05, condition: 0.06 }, one = need(tables.valueTables({ ...k, costOfEquity: { ...k.costOfEquity, premiums: set, direct: 0.21, floor: 0.25, franchise: 0.005, coe: 0.4 } })[1]).rows;
    expect(Object.entries(faults).map(([name, key]) => at(one, name, 'Rate') === set[key])).toEqual(Array(6).fill(true));
    expect([at(one, 'Raised to the least for its rating', 'Rate'), at(one, 'Less its franchise', 'Rate'), at(one, 'In all', 'Rate')]).toEqual([expect.closeTo(0.04, 12), -0.005, 0.4]);
  });
  it('comes to the value of all shares and of one, from the book value in the ledger, and grows by what it keeps', () => {
    const v = engine.valuation(s), [, , value, growth] = tables.valueTables(v.current).map((one) => one.rows), rows = need(value), shares = need(s.common.registers.at(-1)).shares, book = equityAt(engine, s, 42);
    expect(at(rows, 'Book value of common stock')).toBe(book);
    expect(at(rows, 'Value of a share')).toBeCloseTo(at(rows, 'Value of all shares') / shares, 9);
    const ends = need(growth), used = at(need(tables.valueTables(v.current)[0]).rows, 'Earnings used'), paid = sum(s.distributions.orders.filter((one) => need(one.declared) >= 31).map((one) => one.amount));
    expect(paid).toBeGreaterThan(0);
    expect(at(ends, 'Earnings kept, of book value', 'Rate')).toBeCloseTo((used - paid) / book, 9);
    expect(at(ends, 'Growth used', 'Rate')).toBe(Math.min(...['Earnings kept, of book value', 'Growth its capital carries', 'Growth its funding carries'].map((name) => at(ends, name, 'Rate'))));
    // The deposits of a year more, and what it keeps, over its assets.
    const [first, last] = [s.summaries.at(-12), s.summaries.at(-1)].map(need);
    expect(at(ends, 'Growth its funding carries', 'Rate')).toBeCloseTo((need(last).deposits - need(first).deposits + used - paid) / need(last).totalAssets, 9);
    expect(new Set(ends.slice(0, 3).map((row) => row.Rate)).size).toBe(3);
    // Of a claim whose figures all differ, each stands under its own name.
    const k = need(v.current), one = need(tables.valueTables({ ...k, claim: { ...k.claim, book: 1000, economic: 900 }, result: { ...k.result, value: 800, price: 8, checkPrice: 7 } })[2]).rows;
    expect(one.map((row) => row.Amount)).toEqual([1000, 900, 800, 8, 7]);
  });
  it('month by month, and as appraised at each year’s end for less, as shares nobody trades are', () => {
    const v = engine.valuation(s), [months, appraised] = tables.pastValueTables(v).map((one) => one.rows), discount = bankConfig.valuation.discount;
    expect(need(months)).toHaveLength(43);
    for (const row of need(months)) {
      const month = Number(row.Month), shares = need(s.common.registers.findLast((one) => one.month <= month)).shares;
      expect(row['Book value'], String(month)).toBe(equityAt(engine, s, month));
      if (row['Value of all shares'] !== null) { expect(row['Value of a share']).toBeCloseTo(Number(row['Value of all shares']) / shares, 9); differ(row, 'Earnings used', 'Book value', 'Asked for', 'Value of all shares', 'Value of a share'); }
    }
    // The last of them is the one the tables above tell part by part.
    const [earns, asks, value] = tables.valueTables(v.current).map((one) => one.rows);
    expect(need(months)[0]).toEqual({ Month: 42, 'Earnings used': at(need(earns), 'Earnings used'), 'Book value': at(need(value), 'Book value of common stock'), 'Asked for': at(need(asks), 'In all', 'Rate'), 'Value of all shares': at(need(value), 'Value of all shares'), 'Value of a share': at(need(value), 'Value of a share') });
    for (const row of need(appraised)) {
      const whole = Number(need(need(months).find((one) => one.Month === row.Month))['Value of all shares']), amount = Math.round(whole * (1 - discount));
      expect(row).toEqual({ Month: row.Month, Issuer: 'Bank', Shares: 10_000_000, Discount: discount, 'Price of a share': amount / 10_000_000, 'Value of all shares': amount });
    }
    expect(need(appraised).map((row) => row.Month)).toEqual([23, 11]);
  });
  it('is set beside other banks’ filings, each figure of theirs under its own name', () => {
    const [report] = rowsOf(tables.peerTables(group.engine.valuation(group.s).reports), 'Banks it is compared with');
    expect(need(report)).toMatchObject({ Published: Number(need(report)['Quarter to']) + 1, Banks: 1, 'With usable figures': 1, 'Of them, from the five with most': 1 });
    // Without its fees the one bank there is earned less.
    expect(Number(need(report)['Return on all their assets without those fees'])).toBeLessThan(Number(need(report)['Median return on assets']));
    const one = { through: 5, published: 6, count: 40, usable: 9, rotce: 0.12, withoutTop: 0.11, medianRoa: 0.013, stressedRoa: 0.01, fees: 123.45, topShare: 0.6 };
    expect(need(tables.peerTables([one] as never)[0]).rows).toEqual([{ 'Quarter to': 5, Published: 6, Banks: 40, 'With usable figures': 9, 'Return on tangible equity': 0.12, 'Without the fees of the five with most': 0.11, 'Median return on assets': 0.013, 'Return on all their assets without those fees': 0.01, 'Their fees a year': 12345, 'Of them, from the five with most': 0.6 }]);
  });
});

describe('the market in its shares, and its investors', () => {
  it('has each month’s price, what all are worth at it, what was traded and what the shares returned', () => {
    const rows = rowsOf(tables.marketTables(engine.trading(s).rows), 'The market in its shares by month').toReversed(), shares = need(s.common.registers.at(-1)).shares, { premier, market } = trading;
    const paid = (month: number) => sum(s.distributions.orders.filter((one) => one.paid === month).map((one) => one.amount / sum(one.mandate.holders.map((h) => h.shares))));
    expect(rows.map((row) => row.Month)).toEqual(Array.from({ length: 17 }, (_, k) => 26 + k));
    rows.forEach((row, k) => {
      const before = rows[k - 1], price = Number(row.Price);
      expect([row.Shares, row['Market value'], row.Spread]).toEqual([shares, Math.round(price * shares), premier.spread]);
      expect(row.Dividend, String(row.Month)).toBeCloseTo(paid(Number(row.Month)), 12);
      if (before) expect(row['Months’ return']).toBeCloseTo((price + Number(row.Dividend)) / Number(before.Price) - 1, 9);
      // An index fund holds it from the June it is taken in: its shares are worth between the least and the most of the first index.
      expect(row.Indexes).toBe(Number(row.Month) < 35 ? 'None' : market.names[0]);
      expect(row['From indexes']).toBe(Number(row.Month) < 35 ? 0 : market.premium);
      expect(row.Turnover).toBeCloseTo(premier.turnover * (Number(row.Month) < 35 ? 1 : 1 + market.lift), 9);
      expect([Number(row.Volume) > 0, Number(row.Volume) < shares * Number(row.Turnover) * (1 + market.flow)]).toEqual([true, true]);
    });
    // Its fair value is the last one published: that of the quarter's end, told the month after.
    const fair = rowsOf(tables.pastValueTables(engine.valuation(s)), 'Values by month'), of = (month: number) => need(fair.find((one) => one.Month === month))['Value of a share'];
    for (const month of [33, 34, 36, 41]) expect(need(rows.find((one) => one.Month === month))['Fair value'], String(month)).toBe(of(month - 1 - (month % 3)));
    expect(rows.some((row) => Number(row.Dividend) > 0)).toBe(true);
    expect(tables.indexNames([0, 2])).toBe(`${String(market.names[0])}, ${String(market.names[2])}`);
  });
  it('tells what its results, its guidance and a rating did to the price, each in the month it came', () => {
    const market = rowsOf(tables.marketTables(engine.trading(s).rows), 'The market in its shares by month'), news = rowsOf(tables.releaseTables(engine.trading(s)), 'What the news did to the price'), months = (column: string) => market.filter((row) => row[column] !== 0).map((row) => Number(row.Month)).toSorted((a, b) => a - b);
    // Results come the month after a quarter; guidance was given in 30 and changed in 33, and a rating is published in 33.
    expect(months('From results').every((month) => month % 3 === 0 && month >= 30)).toBe(true);
    expect(months('From guidance')).toEqual([30, 33]);
    expect(news.map((row) => [row.Month, row.Results, row.Guidance])).toEqual(market.map((row) => [row.Month, row['From results'], row['From guidance']]));
    const [one] = engine.trading(s).rows;
    expect(need(tables.marketTables([{ ...need(one), earningsEffect: 0.01, guidanceEffect: 0.02, ratingEffect: 0.03 }])[0]).rows[0]).toMatchObject({ 'From results': 0.01, 'From guidance': 0.02, 'From ratings': 0.03 });
    // It is trusted less for changing its guidance, and by how close that came once the year is over.
    const { research } = trading, trust = new Map(news.map((row) => [row.Month, Number(row['Trust in guidance'])]));
    expect([trust.get(32), trust.get(33), trust.get(41)]).toEqual([research.trust, expect.closeTo(research.trust - research.revision, 12), expect.closeTo(research.trust - research.revision, 12)]);
    const revised = tables.expectationTables({ guidance: null, latest: need(s.trading.rows.find((one) => one.month === 33)) })[3], now = tables.expectationTables(engine.trading(s))[3];
    expect(need(revised).rows.map((row) => row.Share)).toEqual([expect.closeTo(research.trust - research.revision, 12), research.revision]);
    expect(need(now).rows.map((row) => row.Share)).toEqual([trust.get(42), 0]);
  });
  it('gives guidance as it was signed, a range by measure, and holds each to what the year came to', () => {
    const NAME = { eps: 'Earnings per share', nii: 'Growth of net interest income', expense: 'Growth of expenses', loans: 'Growth of loans', deposits: 'Growth of deposits' } as const, given = rowsOf(tables.disclosureTables(engine.trading(s)), 'Guidance given'), range = (key: string, [lo, hi]: readonly [number, number]) => ({ 'From, a share': key === 'eps' ? lo : null, 'To, a share': key === 'eps' ? hi : null, 'From, a year': key === 'eps' ? null : lo, 'To, a year': key === 'eps' ? null : hi });
    const signed = ([month, word, ranges]: readonly [number, string, Readonly<Record<string, readonly [number, number]>>]) => Object.entries(ranges).map(([key, one]) => ({ Month: month, Instruction: word, Year: String(YEAR), Measure: NAME[key as keyof typeof NAME], ...range(key, one) }));
    expect(given).toEqual([...signed([33, 'Revise', THEN]), ...signed([30, 'Issue', FIRST])]);
    // The year from January to December 2029 is months 30 to 41, and the one before it 18 to 29.
    const code = (month: number, ...codes: string[]) => { const one = need(s.bank.ledger.periods.find((x) => x.period === month)); return booked(engine, one.activity, ...codes); }, months = (from: number, f: (month: number) => number) => sum(Array.from({ length: 12 }, (_, k) => f(from + k)));
    const grew = (f: (month: number) => number) => months(30, f) / months(18, f) - 1, end = (key: 'loans' | 'deposits') => need(s.summaries.find((one) => one.month === 41))[key] / need(s.summaries.find((one) => one.month === 29))[key] - 1;
    const shares = need(s.common.registers.at(-1)).shares, came = { eps: months(30, (month) => need(s.bank.ledger.periods.find((one) => one.period === month)).netIncome) / shares, nii: grew((month) => 0 - code(month, '4', '5')), expense: grew((month) => code(month, '8')), loans: end('loans'), deposits: end('deposits') };
    const held = rowsOf(tables.expectationTables(engine.trading(s)), 'How guidance has held');
    for (const [month, ranges] of [[30, FIRST], [33, THEN]] as const) for (const [key, one] of Object.entries(ranges)) {
      const actual = came[key as keyof typeof came], [lo, hi] = one, within = actual >= lo && actual <= hi, row = need(held.find((x) => x.Given === month && x.Measure === NAME[key as keyof typeof NAME])), { width } = trading.research;
      expect(row).toEqual({ Given: month, Measure: row.Measure, ...range(key, one), 'Came to, a share': key === 'eps' ? expect.closeTo(actual, 9) : null, 'Came to, a year': key === 'eps' ? null : expect.closeTo(actual, 9), 'Within it': within ? 'Yes' : 'No', Marks: within ? expect.closeTo(Math.min(1, (width * Math.max(1, Math.abs(actual))) / (hi - lo)), 9) : 0 });
    }
    expect(new Set(held.map((row) => row['Within it'])).size).toBe(2);
    expect(rowsOf(tables.expectationTables({ ...engine.trading(s), guidance: need(s.trading.instructions.at(-1)) } as never), 'Guidance in force')).toEqual(Object.entries(THEN).map(([key, one]) => ({ Measure: NAME[key as keyof typeof NAME], ...range(key, one) })));
    // The results of the year as released are the same, and those of a quarter its own.
    const released = rowsOf(tables.releaseTables(engine.trading(s)), 'Results as released'), year = need(released.find((row) => row.Period === 'Year' && row.Released === 42)), quarter = need(released.find((row) => row.Period === 'Quarter' && row.Released === 42)), net = (from: number, to: number) => sum(s.bank.ledger.periods.filter((one) => one.period >= from && one.period <= to).map((one) => one.netIncome));
    expect(year).toEqual({ Released: 42, Through: 41, Period: 'Year', 'Net income': net(30, 41), 'For common stock': net(30, 41), 'Earnings per share': expect.closeTo(came.eps, 9), Expected: expect.any(Number), Surprise: expect.closeTo(came.eps - Number(year.Expected), 9), 'Net interest income': expect.closeTo(came.nii, 9), Expenses: expect.closeTo(came.expense, 9), Loans: expect.closeTo(came.loans, 9), Deposits: expect.closeTo(came.deposits, 9) });
    expect([quarter['Net income'], quarter['Earnings per share']]).toEqual([net(39, 41), expect.closeTo(net(39, 41) / shares, 9)]);
    // What was expected of it is what analysts said the month before last, for the same quarter.
    const said = need(s.trading.rows.find((one) => one.month === 40)?.consensus);
    expect([quarter.Expected, year.Expected]).toEqual([said.quarter.eps, said.annual.eps]);
    const preferred = need(tables.releaseTables({ releases: [{ ...need(s.trading.releases.at(-1)), annual: null, quarter: { ...need(s.trading.releases.at(-1)).quarter, reported: 900, common: 800 } }], rows: [] } as never)[0]).rows;
    expect(preferred).toHaveLength(1);
    expect(need(preferred[0])).toMatchObject({ 'Net income': 900, 'For common stock': 800 });
  });
  it('is expected to earn and grow by analysts, for the quarter and for the year', () => {
    const rows = rowsOf(tables.expectationTables(engine.trading(s)), 'What analysts expect'), consensus = need(need(s.trading.rows.at(-1)).consensus);
    // In January 2030 the quarter runs to March and the year to December.
    expect(rows.map((row) => [row.Period, row.Through, row['Earnings per share']])).toEqual([['Next quarter', 44, consensus.quarter.eps], ['The year', 53, consensus.annual.eps]]);
    expect(Number(need(rows[1])['Earnings per share']) / Number(need(rows[0])['Earnings per share'])).toBeGreaterThan(3);
    const grown = { nii: 0.01, expense: 0.02, loans: 0.03, deposits: 0.04 }, one = tables.expectationTables({ guidance: null, latest: { ...need(s.trading.rows.at(-1)), consensus: { ...consensus, quarter: { ...consensus.quarter, growth: grown } } } } as never)[1];
    expect(need(one).rows[0]).toMatchObject({ 'Net interest income': 0.01, Expenses: 0.02, Loans: 0.03, Deposits: 0.04 });
  });
  it('meets once a year and is pressed by those who own it: the shares behind a campaign are a count of shares, and no share of them', () => {
    const t = engine.trading(s), [campaign] = tables.campaignTable(t.campaigns).rows, [meeting] = rowsOf(tables.votingTables(t), 'Yearly meetings').toReversed(), register = need(s.common.registers.at(-1)), of = (...holders: string[]) => sum(register.positions.filter((one) => holders.includes(one.holder)).map((one) => one.shares)), { votes, market } = trading;
    const index = Math.floor(of('institution') * market.passive), begun = need(s.trading.campaigns.at(-1)), prices = rowsOf(tables.marketTables(t.rows), 'The market in its shares by month').filter((row) => Number(row.Month) >= begun.month - 12 && Number(row.Month) < begun.month), returned = prices.reduce((x, row) => x * (1 + Number(row['Months’ return'])), 1) - 1, sector = Math.exp(sum(s.trading.rows.filter((one) => one.month >= begun.month - 12 && one.month < begun.month).map((one) => one.sector))) - 1;
    expect(need(campaign)).toEqual({ Begun: begun.month, Until: begun.month + votes.duration - 1, Demand: expect.stringMatching(/^A (repurchase of shares|sale of the bank|review of costs)$/), 'Return against banks': expect.closeTo(returned - sector, 9), 'Shares behind it': of('retail', 'local', 'community') + of('institution') - index });
    expect(tables.campaignTable(t.campaigns).units['Shares behind it']).toBeUndefined();
    // Each kind of owner votes its share of its shares.
    const cast = Math.floor(of('organizers') * votes.insider) + Math.floor(of('local', 'community') * votes.local) + Math.floor(of('retail') * votes.retail) + Math.floor(of('institution') * votes.institution), seats = s.governance.seats;
    expect(need(meeting)).toEqual({ Month: 34, 'Votes as of': 33, 'Took part': cast / register.shares, Valid: 'Yes', 'Directors elected': `${String(seats)} of ${String(seats)}`, 'Officers’ pay': 'Approved', Demand: 'None' });
    const one = need(s.trading.meetings[0]), lost = tables.votingTables({ votes: null, campaigns: [], meetings: [{ ...one, result: { ...one.result, quorum: false, directors: one.result.directors.map((d, k) => ({ ...d, passed: k < 2 })), sayOnPay: { ...one.result.sayOnPay, passed: false }, proposal: { ...one.result.sayOnPay, passed: true, demand: 'sale' } } }] } as never)[2];
    expect(need(lost).rows[0]).toMatchObject({ Valid: 'No', 'Directors elected': `2 of ${String(seats)}`, 'Officers’ pay': 'Turned down', Demand: 'A sale of the bank: carried' });
  });
});

it('another bank’s note is held at its cost as the ledger has it, and is worth that and its mark: the price of its coupons and its face at its yield', () => {
  const { engine: e, s: g } = group, [row] = rowsOf(tables.holdingTables(e.instruments(g).holdings), 'Notes of other banks it holds'), { balances } = g.bank.ledger, note = need(row), now = g.meta.monthIndex - 1, { bondTerm, bondCoupon } = instruments;
  const start = need(g.bank.finance.postings.find((one) => one.source === 'securities.purchased')).month, left = start + bondTerm - now, y = Number(note.Yield) / 4, terms = Array.from({ length: Math.ceil(left / 3) }, (_, k) => left - 3 * k), pv = terms.map((n) => ((n === left ? 1 : 0) + bondCoupon / 4) * (1 + y) ** (-n / 3)), waited = ((3 - (left % 3)) % 3) * (bondCoupon / 12), clean = sum(pv) - waited;
  expect(note).toMatchObject({ Bought: start, Due: start + bondTerm, Face: bought, Coupon: bondCoupon, Cost: booked(e, balances, '1330'), 'Worth now': booked(e, balances, '1330', '1335'), 'Interest owed': Math.round((bought * bondCoupon) / 12) * ((now - start) % 3), Rating: need(ratings.scale[need(g.bank.finance.holdings[0]).grade])[0], 'Issuer failed': 'No' });
  expect(note['Worth now']).toBe(Math.round(clean * bought));
  expect(note['Duration, years']).toBeCloseTo(sum(terms.map((n, k) => n * need(pv[k]))) / clean / 12 / (1 + y), 1);
  expect(note.Convexity).toBeCloseTo(sum(terms.map((n, k) => (n / 3) * (n / 3 + 1) * need(pv[k]))) / clean / (4 + 4 * y) ** 2, 1);
  expect([Number(note['Interest owed']) > 0, Number(note.Cost) < bought]).toEqual([true, true]);
  differ(note, 'Face', 'Cost', 'Worth now', 'Interest owed', 'Coupon', 'Yield', 'Duration, years', 'Convexity');
  expect(String(note.Bank)).toMatch(/[A-Z]/);
  const order = need(tables.decisionTables(e.instruments(g).orders)[0]).rows.find((one) => one.Instruction === 'Buy a bank’s note');
  expect(need(order)).toMatchObject({ 'Asked for in': start - 1, 'Asked for': bought, 'Other bank': note.Bank });
});

describe('the board', () => {
  const g = () => engine.governance(s);
  it('approved plans of a rate of growth, of return and of expenses, and targets that follow from them', () => {
    const plans = rowsOf(tables.planTables(g()), 'Plans the board approved'), targets = rowsOf(tables.planTables(g()), 'Targets by quarter'), yours = need(plans.find((row) => row.Plan === 'Yours')), { growth, roa } = bankConfig.governance;
    expect(yours).toEqual({ Plan: 'Yours', Approved: 17, From: 18, Growth: 0.05, 'Return on assets': 0.002, 'Expenses, of assets': 0.07 });
    const assets = booked(engine, need(s.bank.ledger.periods.find((one) => one.period === 17)).closing, '1');
    [20, 23, 26, 29].forEach((quarter, k) => {
      const size = Math.round(assets * (1 + (0.05 * 3 * (k + 1)) / 12));
      expect(targets).toContainEqual({ Quarter: quarter, Assets: size, Income: Math.round((size * 0.002) / 4), Expenses: Math.round((size * 0.07) / 4) });
    });
    // Its own: what it always asks, and the expenses of the year before.
    const own = need(plans.find((row) => row.Approved === 41)), year = s.summaries.filter((one) => one.month >= 30 && one.month <= 41);
    expect(own).toEqual({ Plan: 'The board’s own', Approved: 41, From: 42, Growth: growth, 'Return on assets': Math.max(roa, s.governance.peer?.roa ?? 0), 'Expenses, of assets': expect.closeTo((12 * sum(year.map((one) => one.noninterestExpense))) / sum(year.map((one) => one.totalAssets)), 12) });
    expect(need(rowsOf(tables.planTables({ plans: [], proposal: { growth: 0.1, roa: 0.02, expenseRatio: 0.03 } }), 'Plans the board approved')[0])).toEqual({ Plan: 'Proposed now', Approved: null, From: null, Growth: 0.1, 'Return on assets': 0.02, 'Expenses, of assets': 0.03 });
  });
  it('weighed each order beside the equity and cash there were, and its owners voted by their shares', () => {
    const offering = need(g().minutes.find((one) => one.proposal.common)), [weighed, voted] = tables.ballotTables(offering).map((one) => one.rows), { legal, audit, premier } = bankConfig.access, closing = need(s.bank.ledger.periods.find((one) => one.period === 23)).closing, order = need(s.common.orders[0]);
    expect(need(weighed).map((row) => [row.Line, row.Amount])).toEqual([['What it costs', D(legal + audit + premier.entry)], ['Amount asked for', 10_000_000 * order.terms.price], ['Equity then', equityAt(engine, s, 23)], ['Cash then', booked(engine, closing, '1120')]]);
    expect(need(voted)).toEqual(['Organizers', 'Local investors', 'Community investors'].map((Owners, k) => ({ Owners, Shares: [2_500_000, 7_000_000, 500_000][k], Vote: 'For' })));
    const against = tables.ballotTables({ ...offering, vote: { ...need(offering.vote), ballots: [{ holder: 'local', shares: 5, yes: false }] } } as never)[1];
    expect(need(against).rows).toEqual([{ Owners: 'Local investors', Shares: 5, Vote: 'Against' }]);
  });
  it('held each quarter to its plan, and its confidence is the sum of its parts', () => {
    const [parts, plan] = tables.quarterTables(g().quarters).map((one) => one.rows), targets = rowsOf(tables.planTables(g()), 'Targets by quarter'), memory = bankConfig.governance.memory;
    need(plan).forEach((row, k) => {
      const quarter = Number(row.Quarter), target = need(targets.find((one) => one.Quarter === quarter)), closing = need(s.bank.ledger.periods.find((one) => one.period === quarter)).closing, months = s.bank.ledger.periods.filter((one) => one.period > quarter - 3 && one.period <= quarter);
      expect(row).toMatchObject({ Assets: booked(engine, closing, '1'), 'Planned assets': target.Assets, Expenses: sum(months.map((one) => booked(engine, one.activity, '8'))), 'Planned expenses': target.Expenses, 'Book value': equityAt(engine, s, quarter), 'Paid out': sum(s.distributions.orders.filter((one) => one.paid !== null && one.paid > quarter - 3 && one.paid <= quarter).map((one) => one.amount)) });
      const part = need(need(parts)[k]), before = need(parts)[k + 1], pieces = Object.entries(part).filter(([name]) => name !== 'Quarter' && name !== 'Confidence').map(([, value]) => Number(value));
      expect(Math.abs(sum(pieces) - Number(part.Confidence)), JSON.stringify(part)).toBeLessThan(0.5);
      expect(Math.abs(Number(part['Carried from the quarter before']) - memory * (before ? Number(before.Confidence) : bankConfig.governance.open))).toBeLessThan(0.1);
    });
    expect(need(plan).some((row) => Number(row['Paid out']) > 0)).toBe(true);
    const [one] = g().quarters, set = tables.quarterTables([{ ...need(one), peers: { count: 9, roa: 0.012, equity: 0.09 }, findings: 3, contributions: { prior: 1, capital: 2, profitability: 3, shareholder: 4, risk: 5, growth: 6, execution: 7, surprises: 8, group: 9 }, sentiment: 45 }]).map((x) => x.rows[0]);
    expect(need(set[1])).toMatchObject({ 'Banks like it': 9, 'Return on assets of banks like it': 0.012, 'Equity of banks like it': 0.09, 'Findings open': 3 });
    expect(need(set[0])).toMatchObject({ 'Carried from the quarter before': 1, Capital: 2, Profitability: 3, 'Shareholders’ return': 4, Risk: 5, 'Growth to plan': 6, 'Carrying the plan out': 7, 'No surprises': 8, 'The holding company': 9, Confidence: 45 });
  });
  it('judged each year against what there was to beat, and paid a share of the rest', () => {
    const rows = rowsOf(tables.awardTables(g().evaluations), 'Your awards by year'), { incentiveShare, roa } = bankConfig.governance, targets = rowsOf(tables.planTables(g()), 'Targets by quarter');
    expect(rows.map((row) => [row.Judged, row.Months, row['Paid in']])).toEqual([[41, 12, 42], [29, 12, 30], [17, 12, 18], [5, 6, 6]]);
    for (const row of rows.slice(0, 2)) {
      const quarters = [9, 6, 3, 0].map((back) => Number(row.Judged) - back), assets = (month: number) => booked(engine, need(s.bank.ledger.periods.find((one) => one.period === month)).closing, '1');
      expect(row['To beat'], String(row.Judged)).toBe(sum(quarters.map((month) => Math.max(Number(need(targets.find((one) => one.Quarter === month)).Income), Math.round((assets(month) * roa) / 4)))));
    }
    const [last] = rows, paid = rows.find((row) => Number(row.Award) > 0);
    for (const row of rows) expect(row.Award).toBe(row.Reason === 'Earnings were over what the award asks.' ? Math.round((Number(row.Earnings) - Number(row['To beat'])) * incentiveShare) : 0);
    expect([Number(need(paid).Award) > 0, Number(need(last).Earnings) > 0]).toEqual([true, true]);
    expect(need(tables.awardTables([{ month: 5, months: 6, earnings: 700, hurdle: 600, award: 50, paid: 40, settled: 6, reason: 'Eligible' }] as never)[0]).rows).toEqual([{ Judged: 5, Months: 6, Earnings: 700, 'To beat': 600, Award: 50, Paid: 40, 'Paid in': 6, Reason: 'Earnings were over what the award asks.' }]);
    expect(rowsOf(tables.noticeTables(g().events), 'What the board raised')).toEqual(s.governance.events.map((one) => ({ Month: one.month, What: { 'Annual meeting completed. Director slate and compensation supported.': 'The annual meeting backed the directors and their pay.' }[one.message] ?? one.message })).toReversed());
    // A rating was asked for in month 30 and its fee is paid that month and a year later.
    expect(rowsOf(tables.coverageTables(engine.ratings(s).bank.events), 'Ratings asked for and paid')).toEqual([{ Month: 42, What: 'Yearly fee', Amount: engine.ratings(s).annualFee }, { Month: 30, What: 'Yearly fee', Amount: engine.ratings(s).annualFee }, { Month: 30, What: 'Rating asked for', Amount: 0 }]);
  });
});
