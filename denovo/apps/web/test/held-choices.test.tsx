import { bankConfig, groupMoneyUi } from '@denovo/config';
import type { Engine, GameState, GroupCompany, MonthRef } from '@denovo/sim';
import type * as Ui from '@denovo/ui';
import type { DataTableProps } from '@denovo/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { groupMoney } from '../../../packages/sim/src/businesses/group-money';
import type { PlayOn } from '../../../packages/sim/src/businesses/pay-in';
import { monthNameAt } from '../src/figures';
import { roomTexts, signedTexts } from '../src/group-words';
import { FilesLimits } from '../src/screens/businesses/family/files';
import { Grid } from '../src/screens/corporate/display';
import { LineConcentrationsPanel } from '../src/screens/risk/LineRules';
import table from '../src/screens/decision-table.module.css';
import { BUSINESS_GAMES, marketAssets } from './business-games';

/** Choices of the screens that were right and that no test held (STATUS items 145 and 149): each figure here is reckoned from the contracts, the ledger or by hand. */
const nowOf = (s: GameState): MonthRef => ({ period: s.meta.monthIndex, year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1 });
const go = (engine: Engine, s: GameState) => engine.advance(s, { target: { months: 1 }, stopOn: [] });
type Row = Readonly<Record<string, unknown>>;
/** What the table was given last: its rows are drawn by the browser alone. */
const given = vi.hoisted(() => ({ last: null as unknown }));
vi.mock('@denovo/ui', async (real) => ({ ...(await real<typeof Ui>()), DataTable: (props: unknown) => { given.last = props; return null; } }));
// The month the game stands in, which names the others.
vi.mock('../src/state/game', () => ({ useGame: (pick: (state: unknown) => unknown) => pick({ shell: { month: { period: 30, year: 2029, monthOfYear: 1 } } }) }));

describe('a record table of Corporate', () => {
  it('writes cents as dollars, a share in percent, a month by name and a count plainly, each with its unit over it', () => {
    const row = { Owner: 'Institutions', Month: 25, Amount: 123_456_78, Share: 0.0625, Shares: 1500 };
    renderToStaticMarkup(<Grid title="Records" rows={[row]} units={{ Month: 'date', Amount: 'money', Share: 'percent' }} totals={['Amount']} />);
    const { columns } = given.last as DataTableProps<Row>, written = columns.map((column) => [column.header, column.unit ?? '', column.format?.(column.value(row)) ?? String(column.value(row))]);
    // Month 25 is 25 after July 2026: August 2028.
    expect(written).toEqual([['Owner', '', 'Institutions'], ['Month', '', 'August 2028'], ['Amount', '$', '$123,456.78'], ['Share', '%', '6.25%'], ['Shares', '', '1500']]);
    // A file has the same in the unit over it, and the sum is of what is a sum.
    expect(columns.map((column) => column.exportValue?.(row) ?? column.value(row))).toEqual(['Institutions', 'August 2028', 123_456.78, 6.25, 1500]);
    expect(columns.flatMap((column) => (column.total === undefined ? [] : [column.id]))).toEqual(['Amount']);
  });
});

describe('"Of its limit" among the concentrations', () => {
  const line = (more: object) => ({ id: 1, line: 'abl', kind: 'promisedAll' as const, limit: 500_000_00, stands: 400_000_00, each: 0, company: false, closing: false, ...more });
  const cell = (more: object) => { const html = renderToStaticMarkup(<LineConcentrationsPanel rules={{ limits: [line(more)] }} totalCapital={10_000_000} />); const [, classes = '', says = ''] = need([...html.matchAll(/<td class="([^"]*)">([^<]*)<\/td>/g)].at(-1)); return { says, marked: classes.split(' ').includes(need(table.outside)) }; };
  it('is marked only where more stands than the limit, and not of a desk that is closing', () => {
    expect(cell({})).toEqual({ says: '80%', marked: false });
    // The whole of it is not past it.
    expect(cell({ stands: 500_000_00 })).toEqual({ says: '100%', marked: false });
    expect(cell({ stands: 600_000_00 })).toEqual({ says: '120%', marked: true });
    expect(cell({ stands: 600_000_00, closing: true })).toEqual({ says: '120%', marked: false });
    expect(cell({ limit: 0 })).toMatchObject({ marked: true });
  });
  it('goes by what counts against the limit, and not by what is at risk', () => {
    expect(cell({ stands: 600_000_00, atRisk: 100_000_00 })).toEqual({ says: '120%', marked: true });
    expect(cell({ stands: 400_000_00, atRisk: 600_000_00 })).toEqual({ says: '80%', marked: false });
  });
});

it('a desk’s own page counts a line under the largest of its terms as one of that size, beside the limit as the month opened', async () => {
  const { engine, game: s } = BUSINESS_GAMES.collateral(await marketAssets()), desk = need(s.businesses.cases.find((one) => one.terms.line === 'abl')), { limit: largest } = need(desk.terms.abl), { abl } = bankConfig;
  const lines = () => need(need(s.entityBooks?.services?.desks.find((one) => one.id === desk.id)).history.at(-1)?.abl).book.lines.filter((one) => one.failedAt === undefined);
  let capital = 0;
  for (let k = 0; k === 0 || !lines().some((one) => one.limit < largest); k++) { if (k > 24) throw new Error('no line was ever smaller'); capital = Math.round(engine.capital(s).components.totalCapital * 100); go(engine, s); }
  const view = need(engine.familyView(s, desk.id));
  if (view.family !== 'files') throw new Error('not a desk of files');
  const text = renderToStaticMarkup(<FilesLimits view={view} now={nowOf(s)} />).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '), promised = lines().reduce((sum, one) => sum + one.limit, 0), counted = lines().length * largest;
  const short = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumSignificantDigits: 3, minimumSignificantDigits: 3 }).format(cents / 100);
  expect(promised).toBeLessThan(counted);
  // Every line at the largest of the terms, beside the desk's part of the capital the month opened with.
  expect(text).toContain(`Promised to all its borrowers ${short(counted)} At most ${short(Math.floor(capital * abl.aggregate))}.`);
  expect(text).not.toContain(`Promised to all its borrowers ${short(promised)} `);
  // And of one borrower, the largest line there is.
  expect(text).toContain(`Most promised to one borrower ${short(Math.max(...lines().map((one) => one.limit)))} At most `);
}, 60_000);

describe('the holding company’s cash (group-money and group-words)', () => {
  const now: MonthRef = { period: 30, year: 2029, monthOfYear: 1 }, at = (month: number) => monthNameAt(now, month);
  it('of two shortfalls, tells the one that comes first and then the one after the last of the cash', () => {
    const settled = { clears: 36, again: 41, dips: { clears: 31, again: 33 } }, [first, second, ...more] = signedTexts({ signed: [], settled, followed: 24 }, [], now);
    // Months 31, 33, 36 and 41 counted from July 2026.
    expect([at(31), at(33), at(36), at(41)]).toEqual(['February 2029', 'April 2029', 'July 2029', 'December 2029']);
    expect(first).toBe('As things stand, it is free again from February 2029, but something is unpaid again from April 2029 unless more cash comes by then.');
    expect(second).toBe('As things stand, it is free again from July 2029, but something is unpaid again from December 2029 unless more cash comes by then.');
    expect(more).toEqual([]);
    // Free today, the first is told by how long its cash lasts.
    expect(signedTexts({ signed: [], settled: { ...settled, dips: { clears: 30, again: 33 } }, followed: 24 }, [], now)[0]).toBe('As things stand, its cash lasts until April 2029, unless more comes by then.');
  });
  it('that its supervisor restricts it is no unpaid bill: a month in which all is paid counts as one, and the next with a bill unpaid is told, though it was never free before', async () => {
    const { engine, game } = BUSINESS_GAMES.ownerOwes(await marketAssets()), start = game.meta.monthIndex, parent = need(game.organization.parent ?? undefined), review = need(parent.review ?? undefined);
    /** The months after this one: whether a bill is unpaid, and whether its supervisor restricts it. */
    const told = (months: readonly (readonly [unpaid: boolean, restricted: boolean])[]) => {
      const play: PlayOn = (state, _, each) => { months.some(([unpaid, restricted], k) => each({ ...state, meta: { ...state.meta, monthIndex: start + k + 1 }, organization: { ...state.organization, parent: { ...parent, unpaidSince: unpaid ? start : null, review: { ...review, restricted, input: { ...review.input, overdue: unpaid } } } } } as GameState)); };
      const { settled } = need(groupMoney(engine.catalog, game, engine.businesses(game).cases.map((one) => ({ id: one.id, finished: one.standing.finished, entity: one.entity })) as never, (state, patch) => engine.submitDecisions(state, patch), play).owner);
      return settled;
    };
    expect([game.organization.parent?.unpaidSince === null, review.restricted]).toEqual([false, true]);
    // Paid in the first month and restricted, unpaid in the second, and free from the third on.
    expect(told([[false, true], [true, true], [false, false], [false, false]])).toEqual({ clears: start + 3, again: null, dips: { clears: null, again: start + 2 } });
    // Paid all along and restricted for two months more: nothing is unpaid again.
    expect(told([[false, true], [false, true], [false, false], [false, false]])).toEqual({ clears: start + 3, again: null, dips: null });
  }, 60_000);
  it('what keeps more money from going home is told beside what may go, and of no other order', () => {
    const why = 'Outstanding operating arrears', room = { most: 500_00, least: 0, exact: false, proposed: null, why }, company = { id: 1, line: 'agency', owner: 'parent', formed: true, desk: false, orders: { distribute: room, capitalize: room, advance: room } } as unknown as GroupCompany;
    const says = Object.fromEntries(roomTexts(company).map((one) => [one.act, one.says])), bar = need(roomTexts({ ...company, orders: { distribute: { ...room, most: 0 } } })[0]).says.replace(`${groupMoneyUi.money.shut.distribute} `, '');
    expect(bar.length).toBeGreaterThan(20);
    expect(says.distribute).toBe(`Up to $500 may go home. ${bar}`);
    expect(says.capitalize).toBe('The holding company may pay in up to $500 at once.');
    expect(says.advance).toBe('The bank may lend it up to $500, which it pays back the month after with a month’s interest.');
    // With nothing in the way it says no more.
    expect(roomTexts({ ...company, orders: { distribute: { ...room, why: null } } })[0]?.says).toBe('Up to $500 may go home.');
  });
});
