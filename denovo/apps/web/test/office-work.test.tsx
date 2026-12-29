import { performanceUi } from '@denovo/config';
import type { Engine, GameState, HealthView, MonthRef, PerformanceView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { rowsOf, withinTexts } from '../src/screens/businesses/ActiveBusinesses';
import { LineHealth, Lines } from '../src/screens/businesses/Health';
import { sorted } from '../src/screens/businesses/health-words';
import { PartDetail } from '../src/screens/businesses/Performance';
import { exact, officeOwnText, officeTexts, rowNames } from '../src/screens/businesses/performance-words';
import { lineName, pageLink } from '../src/screens/businesses/words';
import { BUSINESS_GAMES, marketAssets } from './business-games';

/** What the screens say of a holding company's mortgage office, whose work the bank books (STATUS item 157): where its result is, with its figures, and once. */
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ').trim();
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const OFFICE = lineName('mortgageOffice'), BANK = lineName('mortgage');
let engine: Engine, game: GameState, now: MonthRef;
beforeAll(async () => {
  ({ engine, game } = BUSINESS_GAMES.office(await marketAssets()));
  now = { period: game.meta.monthIndex, year: 2026 + Math.floor((game.meta.monthIndex + 6) / 12), monthOfYear: ((game.meta.monthIndex + 6) % 12) + 1 };
}, 60_000);
const performance = (books: 'company' | 'bank' | 'parent' | number = 'company', cut: 'line' | 'product' | 'entity' = 'line'): PerformanceView => {
  const view = engine.performance(game, { cut, span: 'trailing', books });
  if (view.why !== null) throw new Error(view.why);
  return view;
};
const healthOf = (): HealthView => {
  const view = engine.businessHealth(game, 'trailing');
  if (view.why !== null) throw new Error(view.why);
  return view;
};
const detail = (view: PerformanceView, key: string) => {
  const names = rowNames(view, now), i = view.rows.findIndex((row) => row.key === key);
  return renderToStaticMarkup(<PartDetail row={{ ...need(view.rows[i]), name: need(names[i]) }} view={view} now={now} onBack={() => undefined} />);
};

describe('a mortgage office of the holding company', () => {
  it('has on Performance, with its own row, what its work brought and where that is counted, to the cent of the bank’s row', () => {
    const view = performance(), work = need(view.offices[0]), bank = need(view.rows.find((row) => row.key === 'mortgage')).figures, own = text(detail(view, 'mortgageOffice'));
    expect([bank.fees + bank.interestIncome > 0, bank.direct > 0]).toEqual([true, true]);
    expect(own).toContain(officeOwnText(work));
    expect(officeOwnText(work)).toContain(`by line under ${BANK}`);
    for (const cents of [bank.fees + bank.interestIncome, bank.direct, bank.fees + bank.interestIncome - bank.direct, bank.pretax]) expect(own).toContain(exact(cents));
    const row = detail(view, 'mortgage');
    expect(text(row)).toContain(`The work of the ${OFFICE.replace(/^M/, 'm')} is in this row`);
    expect(row).toContain(`href="${pageLink(work.id)}"`);
    expect(text(row)).toContain(`Go to ${OFFICE}`);
    // The office's own books, and the other cuts, say where it is as well; the holding company's have nothing of it.
    expect(text(detail(performance(work.entity), 'mortgageOffice'))).toContain(officeOwnText(work));
    expect(text(detail(performance('company', 'entity'), String(work.entity)))).toContain(officeOwnText(work));
    expect(performance('parent').offices).toEqual([]);
  });
  it('stands on Business health with nothing of its own, its place told, and its work in the bank’s row alone', () => {
    const view = healthOf(), names = rowNames({ cut: 'line', companies: view.companies, rows: view.rows }, now), studies = engine.breakEvens(game);
    const rows = view.rows.map((row, i) => ({ ...row, name: need(names[i]), breakEven: studies.findLast((one) => one.line === row.line) }));
    const list = text(renderToStaticMarkup(<Lines view={view} rows={sorted(rows, 'contribution')} by="contribution" chosen={null} pending={false} onChoose={() => undefined} />));
    expect(list).toContain(`${OFFICE} Its result is in the row ${BANK}.`);
    expect(list.split(performanceUi.offices.far)).toHaveLength(2);
    const of = (key: string) => renderToStaticMarkup(<LineHealth row={need(rows.find((row) => row.key === key))} view={view} now={now} pending={false} onBack={() => undefined} />);
    const own = text(of('mortgageOffice')), bank = text(of('mortgage'));
    expect(own).toContain(exact(need(view.rows.find((row) => row.key === 'mortgage')).figures.pretax));
    expect(own).not.toContain('It does not cover its own costs');
    expect(own).toContain(performanceUi.offices.change.replace('{row}', BANK));
    expect(own).not.toContain('Change before tax');
    expect(bank).toContain(performanceUi.offices.study);
    expect(bank).toContain(`Go to ${OFFICE}`);
    // The bank never had a desk of its own: nothing says that one has closed.
    expect(bank).not.toContain('It has closed');
    // The whole company is the sum of the rows, and the office adds nothing to it.
    expect(rows.reduce((sum, row) => sum + row.figures.pretax, 0)).toBe(view.totals.pretax);
  });
  it('is told under the lists of businesses, on Home and on Active businesses, and only where there is one', async () => {
    const rows = rowsOf(engine.businesses(game), engine.deskTerms(game), engine.lineResults(game), now);
    expect(withinTexts(rows)).toBe(` ${officeOwnText(need(performance().offices[0]))}`);
    const other = BUSINESS_GAMES.atWork(await marketAssets());
    expect(withinTexts(rowsOf(other.engine.businesses(other.game), [], other.engine.lineResults(other.game), now))).toBe('');
  });
  it('says that its loans lost where they did, by how much and with its costs, and never that they brought in less than nothing', () => {
    const view = performance(), whole = need(view.offices[0]), row = need(view.rows.find((one) => one.key === 'mortgageOffice'));
    const says = (fees: number, interest: number) => officeTexts(row, { ...view, offices: [{ ...whole, fees, interest, direct: 40_000, left: fees + interest - 40_000 }] })[1] ?? '';
    expect(says(-70_000, 20_000)).toBe('In these months its work lost $500.00 on loans sold, with their interest and their hedge counted. Its people, files and commissions cost $400.00 besides. In all that is a loss of $900.00.');
    // To the cent on either side of nothing.
    expect(says(-20_001, 20_000)).toContain('its work lost $0.01 on loans sold');
    expect(says(-20_000, 20_000)).toBe('In these months its work brought in $0.00 of gains and interest on loans sold. Its people, files and commissions cost $400.00, which leaves −$400.00.');
  });
  it('tells its own part from its records where the bank’s row has the work of another too, and gives no sum of both as its own', () => {
    const view = performance(), work = { ...need(view.offices[0]), others: [{ id: 9, line: 'mortgage' }] }, shared = { ...view, offices: [work] };
    const own = officeTexts(need(view.rows.find((row) => row.key === 'mortgageOffice')), shared).join(' '), bank = officeTexts(need(view.rows.find((row) => row.key === 'mortgage')), shared).join(' ');
    for (const says of [own, bank]) {
      expect(says).toContain(exact(work.left));
      expect(says).toContain(`That row also has what this did in these months: ${BANK}.`);
      expect(says).not.toContain(exact(need(view.rows.find((row) => row.key === 'mortgage')).figures.pretax));
      expect(says).not.toMatch(/[·→_{}—]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
    }
  });
});
