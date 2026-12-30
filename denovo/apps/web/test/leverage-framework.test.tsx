import { bankConfig } from '@denovo/config';
import { createEngine, type DecisionPatch, type GameState } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { setup } from '../../../packages/sim/bin/servicing';
import { alertText } from '../src/labels';
import { LeverageFramework } from '../src/screens/Capital';

/** The community bank leverage ratio on Bank > Capital: its four tests, and an election the page offers only where the engine takes it (the review of Phase 9, 3.8). */
const capital = { ...bankConfig.capital, cblr: { ...bankConfig.capital.cblr } }, engine = createEngine({ ...bankConfig, capital }, { checkInvariants: true });
const panel = (s: GameState) => <LeverageFramework framework={engine.capital(s).cblr} measured={s.bank.capital !== null} elected={s.settings.cblrElected} checked={s.settings.cblrElected} onElect={() => undefined} onFocus={() => undefined} />;
const read = (s: GameState) => { const markup = renderToStaticMarkup(panel(s)); return { shut: /<button[^>]*\bdisabled=/.test(markup), text: markup.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ') }; };
/** The rows of its table, cell by cell; its heading left out. */
const rowsOf = (s: GameState) => [...renderToStaticMarkup(panel(s)).replace(/<thead.*?<\/thead>/s, '').matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map((row) => [...(row[1] ?? '').matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map((cell) => (cell[1] ?? '').replace(/<[^>]*>/g, ' ').trim()));
const elect = (s: GameState, cblrElected = true) => engine.submitDecisions(s, { cblrElected } as DecisionPatch).ok;
const met = (s: GameState) => rowsOf(s).map((row) => row.at(-1));

it('tells the four tests and offers the election where it would be taken', () => {
  const s = engine.newGame(setup);
  // Nothing is measured yet, and the first month end decides.
  expect(met(s)).toEqual(Array(4).fill('Not measured yet'));
  expect(read(s).shut).toBe(false);
  engine.advance(s, { target: { months: 2 }, stopOn: [] });
  const rows = rowsOf(s);
  expect(rows.map((row) => row[0])).toEqual(['Total assets', expect.stringMatching(/^Off the balance sheet, of assets/), expect.stringMatching(/^Trading assets and liabilities, of assets/), 'Tier 1 leverage ratio']);
  expect(rows[2]?.slice(1)).toEqual(['0.0%', 'At most 5%', 'Yes']);
  expect(met(s)).toEqual(['Yes', 'Yes', 'Yes', 'Yes']);
  expect(read(s).shut).toBe(false);
  expect(read(s).text).not.toContain('cannot elect');

  capital.cblr.minLeverage = 0.999;
  expect(met(s)).toEqual(['Yes', 'Yes', 'Yes', 'No']);
  expect(read(s)).toMatchObject({ shut: true, text: expect.stringContaining('The bank cannot elect it now: it may be elected only while all four tests below are met. Not met at the last month end: tier 1 leverage ratio.') as string });
  expect(elect(s)).toBe(false);

  // One it holds may be given up and taken back within the month, whatever is missed.
  capital.cblr.minLeverage = bankConfig.capital.cblr.minLeverage;
  expect(elect(s)).toBe(true);
  engine.advance(s, { target: { months: 1 }, stopOn: [] });
  capital.cblr.minLeverage = 0.999;
  engine.advance(s, { target: { months: 1 }, stopOn: [] });
  expect(read(s).text).toContain('Elected, in its grace period');
  for (const elected of [false, true]) { expect(elect(s, elected)).toBe(true); expect(read(s).shut).toBe(false); }
});

it('tells of an election that came to nothing, and why', () => {
  capital.cblr.minLeverage = 0.999;
  const s = engine.newGame(setup);
  expect(elect(s)).toBe(true);
  engine.advance(s, { target: { months: 1 }, stopOn: [] });
  capital.cblr.minLeverage = bankConfig.capital.cblr.minLeverage;
  const told = s.alerts.filter((x) => x.kind === 'cblrLeft').map((x) => alertText(x));
  expect(told).toEqual(['The bank’s election of the community bank leverage ratio did not take hold. At the month’s end it missed a test: tier 1 leverage ratio. It is judged on its risk-based ratios, and the framework holds it from the first month end at which it meets all four tests.']);
  expect(alertText({ kind: 'cblrLeft', severity: 'amber', month: 0, policy: 'assets,leverage' })).toContain('it missed these tests: total assets; tier 1 leverage ratio.');
});
