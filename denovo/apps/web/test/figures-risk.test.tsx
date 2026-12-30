import { bankConfig, riskLinesUi } from '@denovo/config';
import type { Engine, GameState } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import { beforeAll, describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import type * as NdfiBin from '../../../packages/sim/bin/ndfi';
import { short } from '../src/screens/businesses/family/rows';
import { FilesLimits } from '../src/screens/businesses/family/files';
import { BankLimits } from '../src/screens/businesses/family/sponsor';
import { SwapLimits } from '../src/screens/businesses/family/swaps';
import { BuyingPanel, SyndicationLimits } from '../src/screens/businesses/family/syndications';
import { LineConcentrationsPanel, LineLimitsPanel, LineReviews } from '../src/screens/risk/LineRules';
import type { BusinessGame } from './business-games';
import { booked, copyOf, gamesOf, go, monthText, nowOf, rowsOf, words } from './figure-table';
import { loanGame } from './loan-games';

/**
 * Risk > Limits, Concentrations and Applications for the lines of business: every figure beside what the books and the config come to
 * by the sums written here, on Risk and on the business's own page (Stage 35, F2; the full review's finding on figures no test held).
 */
let play: Awaited<ReturnType<typeof gamesOf>>;
beforeAll(async () => { play = await gamesOf(); });
const { config } = { config: bankConfig }, LAW = 0.15;
const add = (xs: readonly number[]) => xs.reduce((sum, x) => sum + x, 0);
const capitalOf = (s: GameState) => need(s.bank.capital).totalCapital, legal = (s: GameState) => Math.floor(capitalOf(s) * LAW);
/** A line's share of the capital a month opened with, or the bank's own limit where that is less, cents: `own` is the share of the law's limit the bank holds itself to. */
const lesser = (capital: number, share: number, own: number) => Math.floor(capital * Math.min(share, LAW * own));

/** `lent`: what is lent and promised, where the limit counts a line at more than that. */
type Row = readonly [id: number, name: string, basis: RegExp, limit: number, stands: number, says: string, lent?: number];
/** The table of limits and that of what is at risk say these rows, and no other. */
function shows(engine: Engine, s: GameState, want: readonly Row[]) {
  const rules = engine.lineRules(s), total = capitalOf(s) / 100;
  const got = rowsOf(<LineLimitsPanel rules={rules} />, 'Limits of the businesses');
  expect(got).toHaveLength(want.length);
  want.forEach(([id, name, basis, limit, stands, says], k) => {
    const [first = '', ...rest] = need(got[k]);
    expect(rules.limits[k]).toMatchObject({ id, limit, stands });
    expect(first).toContain(`${name}. `);
    expect(first).toMatch(basis);
    expect(rest).toEqual([formatMoney(limit / 100), formatMoney(stands / 100), expect.stringMatching(new RegExp(`^${says}`))]);
  });
  // What is at risk is what is lent and promised; how much of its limit is used is by the limit's own count.
  const risk = want.filter(([, name, , , stands, , lent = stands]) => lent > 0 && !name.startsWith('Swaps')), pct = (x: number) => `${String(Math.round(x * 100))}%`;
  expect(rowsOf(<LineConcentrationsPanel rules={rules} totalCapital={total} />, 'What the businesses have at risk').map(([first = '', ...rest]) => [first, ...rest]))
    .toEqual(risk.map(([, name, , limit, stands, , lent = stands]) => [expect.stringMatching(new RegExp(`${name}$`)), formatMoney(lent / 100), pct(lent / 100 / total), limit > 0 ? pct(stands / limit) : 'Past it: the limit is nothing now']));
  return rules;
}
const OWN = /The lesser, as the last month opened, of the line’s own share of the bank’s capital and the bank’s own limit on one borrower(\. A line that failed counts until what it owed is settled)?$/, SHARE = /The line’s own share of the bank’s capital as the last month opened/;

describe('the limits of the desks that lend against collateral', () => {
  const pools = [['fund_finance', 'Most promised to one house, its funds and finance companies together', 'ndfi'], ['abl', 'Most promised to one borrower', 'abl'], ['warehouse_lending', 'Most promised to one borrower', 'warehouse']] as const;
  interface Contract { readonly id: number; readonly sponsor?: number; readonly limit?: number; readonly funded?: number; readonly pending?: number; readonly parcels?: readonly { readonly amount: number }[]; readonly expires: number; readonly failedAt?: number }
  /** What a borrower's own contract leaves the bank with: the whole line while it runs; once it has ended or failed, what is drawn and what was asked for and not paid out. */
  const lentOn = (one: Contract, each: number, month: number) => (one.failedAt === undefined && month < one.expires ? (one.limit ?? each) : one.parcels ? add(one.parcels.map((r) => r.amount)) : Number(one.funded) + Number(one.pending));
  /** By each desk's own books: its borrowers' lines, those of one house together; a fund or finance company that failed counts until it is settled, and in all each counts at the largest line of the terms. */
  const rows = (s: GameState, capital: number, own: number, says: (line: string, limit: number, stands: number, each: number) => string): Row[] => pools.flatMap(([line, name, key]): Row[] => {
    const b = s.businesses.cases.find((one) => one.terms.line === line);
    if (!b) return [];
    const each = need(b.terms[key]).limit, q = config[key], of = new Map<string, number>(), lent = new Map<string, number>();
    const close = need(need(s.entityBooks?.services?.desks.find((one) => one.id === b.id)).history.at(-1)), lines: readonly Contract[] = need(close[key]).book.lines as never;
    for (const one of lines) {
      const who = `${key === 'ndfi' ? 'house' : 'borrower'} ${String(key === 'ndfi' ? one.sponsor : one.id)}`;
      if (key === 'ndfi' || one.failedAt === undefined) of.set(who, (of.get(who) ?? 0) + (one.limit ?? each));
      lent.set(who, (lent.get(who) ?? 0) + lentOn(one, each, close.month));
    }
    // The contracts come to what the desk's own record says it has lent and promised.
    expect(add([...lent.values()])).toBe(need(close[key]).commitment);
    const one = lesser(capital, q.house, own), all = Math.floor(capital * q.aggregate), most = Math.max(0, ...of.values()), promised = lines.length * each;
    return [[b.id, name, OWN, one, most, says(line, one, most, each), Math.max(0, ...lent.values())], [b.id, 'Promised to all its borrowers', SHARE, all, promised, says(line, all, promised, 0), add([...lent.values()])]];
  });
  /** Outside or inside; and of one borrower, that nobody has a new line where one line of the terms is over the limit by itself. */
  const plainly = (_: string, limit: number, stands: number, each: number) => (each > limit ? `${stands > limit ? 'Outside\\. ' : ''}One line by its terms is ` : stands > limit ? 'Outside: ' : 'Inside');

  it('are the lesser of each line’s share and the bank’s own limit, by hand and delegated, and never called the law’s', () => {
    const { engine, game: s } = play('collateral');
    let capital = capitalOf(s);
    go(engine, s);
    shows(engine, s, rows(s, capital, 1, plainly));
    expect(words(<LineLimitsPanel rules={{ limits: engine.lineRules(s).limits.filter((one) => one.kind.startsWith('promised')) }} />)).not.toContain('The law’s limit');
    // The bank holds itself to two fifths of the law's limit: under every line's own share, so that it is the bank's own that binds, and what is promised already is outside it.
    expect(engine.submitDecisions(s, { modes: { materialLoans: 'manual' }, material: { houseLimitShare: 0.4 } }).ok).toBe(true);
    capital = capitalOf(s);
    go(engine, s);
    const tight = shows(engine, s, rows(s, capital, 0.4, plainly));
    expect(tight.limits.some((one) => one.stands > one.limit)).toBe(true);
    // Lending > Participations and Material loans tell the bank's own limit and the law's: those in force, whoever sets them.
    for (const [mode, own] of [['manual', 0.4], ['delegated', config.policies.materialLoans.house.houseLimitShare]] as const) {
      expect(engine.submitDecisions(s, { modes: { materialLoans: mode } }).ok).toBe(true);
      const told = [Math.floor(legal(s) * own) / 100, legal(s) / 100];
      for (const view of [engine.participations(s), engine.materialLoans(s)]) expect([view.houseLimit, view.legalLimit]).toEqual(told);
      capital = capitalOf(s);
      go(engine, s);
      shows(engine, s, rows(s, capital, own, plainly));
    }
    // Each desk's own page has the same names and the same figures.
    for (const [line, , key] of pools) {
      const id = need(s.businesses.cases.find((one) => one.terms.line === line)).id, view = need(engine.familyView(s, id)), mine = engine.lineRules(s).limits.filter((one) => one.id === id);
      if (view.family !== 'files') throw new Error(key);
      const page = words(<FilesLimits view={view} now={nowOf(s)} />);
      rowsOf(<LineLimitsPanel rules={{ limits: mine }} />, 'Limits of the businesses').forEach(([first = ''], k) => {
        const [name = '', ...basis] = first.replace(/^.*?(?=Most promised|Promised to all)/, '').split('. '), { limit, stands } = need(mine[k]);
        expect(page).toContain(`${name} ${short(stands)} At most ${short(limit)}. ${basis.join('. ')}.`);
      });
    }
  }, 30_000);
  it('count a line under the largest of the terms as one of that size, and what is at risk as what is lent and promised', () => {
    const { engine, game: s } = play('collateral'), desk = need(s.businesses.cases.find((one) => one.terms.line === 'abl')), largest = need(desk.terms.abl).limit;
    const lines = () => need(need(s.entityBooks?.services?.desks.find((one) => one.id === desk.id)).history.at(-1)?.abl).book.lines;
    let capital = 0;
    for (let k = 0; k === 0 || !lines().some((one) => one.limit < largest); k++) { if (k > 24) throw new Error('no line was ever smaller'); capital = capitalOf(s); go(engine, s); }
    const all = need(shows(engine, s, rows(s, capital, 1, plainly)).limits.find((one) => one.id === desk.id && one.kind === 'promisedAll'));
    expect([all.stands, all.atRisk]).toEqual([lines().length * largest, add(lines().map((one) => one.limit))]);
    expect(Number(all.atRisk)).toBeLessThan(all.stands);
  }, 30_000);
  it('of a fund desk that closes, the limit counts a failed borrower at the whole line until it is settled, and what is at risk is what is left of it', async () => {
    const { engine, opening, play: on, sign } = await import('../../../packages/sim/bin/ndfi'), s = opening(), book = () => need(need(s.entityBooks?.services?.desks[0]?.history.at(-1)).ndfi).book.lines;
    on(s, 8);
    const { id, limit } = need(book().find((one) => one.pending > 0) ?? book()[0]), view = need(engine.familyView(s, 1));
    if (view.family !== 'files') throw new Error('not its desk');
    sign(s, { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy: view.policy, ndfi: { notices: [{ id, status: 'failed' }] } }] } } as never);
    on(s, 1);
    sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
    let capital = 0;
    for (let k = 0; k === 0 || book().length > 1; k++) { if (k > 40) throw new Error('its lines never ended'); capital = capitalOf(s); on(s, 1); }
    const { limits } = shows(engine, s, rows(s, capital, 1, () => 'Closing: ')), left = need(book()[0]);
    expect([left.id, left.funded, left.pending > 0, left.pending < limit]).toEqual([id, 0, true, true]);
    expect(limits.map((one) => [one.stands, one.atRisk])).toEqual([[limit, left.pending], [limit, left.pending]]);
  }, 30_000);
  it.each(['fund', 'specialty', 'mixed'] as const)('count all that one house has as one borrower, whatever the desk lends to: %s', async (segment) => {
    // On lines small enough that a house may have more than one within the limit.
    const { contract, engine, opening, play: on, terms } = await import('../../../packages/sim/bin/ndfi'), s = opening({ ...terms, ndfi: { ...contract, segment, limit: 50_000_000 } as never }), lines = () => need(need(s.entityBooks?.services?.desks[0]?.history.at(-1)).ndfi).book.lines, houses = () => new Set(lines().map((one) => one.sponsor)).size;
    on(s, 1);
    for (let k = 0; houses() === lines().length; k++) { if (k > 24) throw new Error('no house ever had two funds'); on(s, 1); }
    const capital = capitalOf(s);
    on(s, 1);
    const [one, all] = shows(engine, s, rows(s, capital, 1, plainly)).limits;
    expect([Number(one?.stands) > 0, Number(one?.stands) < Number(all?.stands), Number(one?.stands) / need(s.businesses.cases[0]?.terms.ndfi).limit > 1]).toEqual([true, true, true]);
  }, 30_000);
  it.each(['ndfi', 'abl', 'warehouse', 'correspondent'] as const)('are not told before a month has measured them, on the page of a desk just set up, and are a month later: %s', async (key) => {
    const { engine, opening, play: on } = (await import(`../../../packages/sim/bin/${key}.ts`)) as typeof NdfiBin, s = opening();
    const page = () => {
      const view = need(engine.familyView(s, 1));
      return view.family === 'files' ? words(<FilesLimits view={view} now={nowOf(s)} />) : view.family === 'correspondent' ? words(<BankLimits view={view} now={nowOf(s)} />) : '';
    };
    const names = key === 'correspondent' ? ['Most at risk with one client bank', 'At risk with all its client banks'] : [need(pools.find((one) => one[2] === key))[1], 'Promised to all its borrowers'];
    expect(need(s.entityBooks?.services?.desks[0]).history).toHaveLength(0);
    for (const name of names) expect(page()).toContain(`${name} Not measured yet`);
    expect(page()).not.toMatch(/\$0|0\.00%|At most/);
    expect(engine.lineRules(s).limits).toEqual([]);
    on(s, 1);
    for (const name of names) expect(page()).toMatch(new RegExp(`${name} \\$[\\d.]+K?M? At most \\$`));
    expect(page()).not.toContain('Not measured yet');
    expect(engine.lineRules(s).limits).toHaveLength(2);
  }, 30_000);
  it('go on as it closes, told as closing', () => {
    const { engine, game: s } = play('collateral'), id = need(s.businesses.cases.find((one) => one.terms.line === 'abl')).id;
    expect(engine.submitDecisions(s, { business: { id, month: s.meta.monthIndex, action: 'runoff' } }).ok).toBe(true);
    const capital = capitalOf(s);
    go(engine, s);
    shows(engine, s, rows(s, capital, 1, (line, limit, stands, each) => (line === 'abl' ? 'Closing: ' : plainly(line, limit, stands, each))));
  }, 30_000);
});

it('the limits on client banks are of one bank and of all, by all the bank has with each: at work, at the bank’s own limit, and closing', () => {
  const { engine, game: s } = play('clientBanks'), { correspondent: q } = config;
  let capital = capitalOf(s);
  const check = (own: number, says: string) => {
    go(engine, s);
    const { banks } = need(need(s.entityBooks?.services?.desks[0]?.history.at(-1)).interbank), with_ = banks.map((one) => one.limit + one.dueFrom + one.loanDue + one.placementDue);
    const one = lesser(capital, q.house, own), all = Math.floor(capital * q.aggregate);
    shows(engine, s, [[1, 'Most at risk with one client bank', OWN, one, Math.max(...with_), says], [1, 'At risk with all its client banks', SHARE, all, add(with_), says]]);
    const view = need(engine.familyView(s, 1));
    if (view.family !== 'correspondent') throw new Error('no client banks');
    const page = words(<BankLimits view={view} now={nowOf(s)} />);
    expect(page).toContain(`Most at risk with one client bank ${short(Math.max(...with_))} At most ${short(one)}. The lesser,`);
    expect(page).toContain(`At risk with all its client banks ${short(add(with_))} At most ${short(all)}. The line’s own share`);
    capital = capitalOf(s);
  };
  check(1, 'Inside$');
  // The payments of one of them held back, so that the interest of its line and of what is placed with it waits: that is at risk too.
  const banks = () => need(need(s.entityBooks?.services?.desks[0]?.history.at(-1)).interbank).banks, [first] = banks(), { policy } = need(s.entityBooks?.services?.desks[0]);
  expect(engine.submitDecisions(s, { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy, interbank: { recall: false, notices: [{ id: need(first).id, status: 'blocked' }] } }] } } as never).issues).toEqual([]);
  check(1, 'Inside$');
  const waits = need(banks().find((one) => one.id === need(first).id));
  expect([waits.loanDue > 0, waits.placementDue > 0]).toEqual([true, true]);
  expect(engine.lineRules(s).limits[0]?.stands).toBe(waits.limit + waits.dueFrom + waits.loanDue + waits.placementDue);
  engine.submitDecisions(s, { modes: { materialLoans: 'manual' }, material: { houseLimitShare: 0.4 } });
  check(0.4, 'Inside$');
  expect(engine.submitDecisions(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }).ok).toBe(true);
  check(0.4, 'Closing: ');
}, 30_000);

describe('the limits on bonds and shares not sold yet', () => {
  /** Of a dealer by itself, its own equity: what its ledger has as assets less what it owes. */
  const equityOf = (engine: Engine, s: GameState, id: number) => booked(engine, need(s.entityBooks?.children.find((one) => one.scope === id)).ledger.balances, '1', '2');
  it.each<[BusinessGame, 'capitalMarkets' | 'investmentBank', RegExp]>([['mandates', 'capitalMarkets', /The line’s own share of the bank’s capital$/], ['atWork', 'capitalMarkets', /The line’s own share of the bank’s capital$/], ['dealerCompany', 'capitalMarkets', /The line’s own share of the company’s own equity$/], ['bankers', 'investmentBank', /The line’s own share of the company’s own equity$/], ['owing', 'capitalMarkets', /The line’s own share of the company’s own equity$/]])('are a share of whose capital it is: %s', (name, key, basis) => {
    const { engine, game: s } = play(name), closing = need(s.businesses.cases[0]).status === 'runoff';
    for (let k = 0; k < 3; k++) {
      const own = s.entityBooks?.children.some((one) => one.scope === 1) ? equityOf(engine, s, 1) : capitalOf(s), held = add((need(need(s.entityBooks?.underwriters?.[0]).history.at(-1)).book as readonly { readonly value: number }[]).map((one) => one.value));
      const limit = Math.max(0, Math.floor(own * config[key].limits.total));
      shows(engine, s, [[1, 'Bonds and shares not sold yet', basis, limit, held, closing ? 'Closing: ' : 'Inside$']]);
      if (name === 'mandates' && k === 0) expect(held).toBeGreaterThan(0);
      go(engine, s);
    }
  }, 30_000);
});

it.each<[BusinessGame]>([['development'], ['lendingToFunds']])('the limit on what is held for the public welfare is the law’s share of capital, and counts each promise: %s', (name) => {
  const { engine, game: s } = play(name);
  for (let k = 0; k < 2; k++) {
    const book = need(s.bank.community).holdings, stands = add(book.map((one) => one.balance + one.amount - one.funded));
    expect(stands).toBeGreaterThan(0);
    shows(engine, s, [[1, 'Held and promised for the public welfare', /The law’s limit on what the bank and its own companies have together, a share of the bank’s capital$/, Math.floor(capitalOf(s) * LAW), stands, 'Inside$']]);
    go(engine, s);
  }
}, 30_000);

it('the limit on swaps is the sum past which a dealer registers, and what is signed is counted on both sides, a year long', async () => {
  const { oneSwap } = await import('../../../packages/sim/bin/swap-corrections'), { engine } = await import('../../../packages/sim/bin/customer-derivatives'), s = oneSwap();
  const signed = () => 2 * add((need(s.entityBooks?.swaps?.[0]).history as readonly { readonly month: number; readonly signed: number }[]).filter((one) => one.month >= s.meta.monthIndex - 12).map((one) => one.signed));
  expect(signed()).toBeGreaterThan(0);
  for (const months of [1, 6, 8]) {
    go(engine, s, months);
    const { limits } = engine.lineRules(s);
    expect(limits.map(({ kind, limit, stands }) => [kind, limit, stands])).toEqual([['swapsYear', config.swaps.general, signed()]]);
    const [row] = rowsOf(<LineLimitsPanel rules={{ limits }} />, 'Limits of the businesses');
    expect(row?.slice(1, 3)).toEqual([formatMoney(config.swaps.general / 100), formatMoney(signed() / 100)]);
    // The desk's own page has both: what is signed, and how much more there may be.
    const view = need(engine.familyView(s, 1));
    if (view.family !== 'swaps') throw new Error('no swap desk');
    expect(words(<SwapLimits view={view} now={nowOf(s)} business={1} />)).toContain(`Swaps signed in the last 12 months, both sides ${short(signed())} Over ${short(config.swaps.general - signed())} more would make the bank register`);
    // No money at risk by itself: it is among the limits alone.
    expect(rowsOf(<LineConcentrationsPanel rules={{ limits }} totalCapital={1} />, 'What the businesses have at risk')).toEqual([]);
  }
  expect(signed()).toBe(0);
}, 30_000);

it('the limits on a loan it leads and on parts it bought are told as what each is, at work and with a rule and a limit of one’s own', async () => {
  const { engine, game: s } = await loanGame();
  const { purchase } = config.syndications;
  const check = (own: number, part: number) => {
    const view = need(engine.familyView(s, 1)), kept = add([0, ...need(s.entityBooks?.syndications?.[0]?.history.at(-1)).book.credits.map((one) => need(s.bank.loans.material.loans.find((file) => file.id === one.loan)).balance)]);
    const { grid } = s.bank.loans, per = grid.tiers * grid.buckets, parts = new Set(engine.catalog.participationProduct);
    const bought = add([...parts].flatMap((p) => Array.from({ length: per }, (_, cell) => Number(grid.balance[p * per + cell])))) + add((s.bank.loans.matched?.products ?? []).map((one) => one.face));
    if (view.family !== 'syndications') throw new Error('no desk');
    expect(view.credits).toHaveLength(1);
    expect([kept > 0, bought > 0]).toEqual([true, true]);
    const house = Math.floor(legal(s) * own), most = Math.floor(capitalOf(s) * part);
    shows(engine, s, [[1, 'Most kept of one loan it leads', /The bank’s own limit on one borrower\. The terms on its page may keep less$/, house, kept, kept > house ? 'Outside' : 'Inside$'], [1, 'Parts of other banks’ loans', /The most the buying rule goes to, a share of the bank’s capital$/, most, bought, bought > most ? 'Outside' : 'Inside$']]);
    expect(words(<BuyingPanel view={view} />)).toContain(`Parts of other banks’ loans ${short(bought)} The rule stops proposing at ${short(most)}.`);
    // Of one part the rule goes to its share of the law's limit, or to the bank's own limit where that is less.
    const each = Math.min(Math.floor(legal(s) * purchase.amount.standard), house);
    expect([view.rule.each, view.rule.inForce.amount]).toEqual([each, purchase.amount.standard]);
    expect(words(<BuyingPanel view={view} />)).toContain(`Most of one part ${short(each)} Under the rule and the bank’s own limit on one borrower.`);
    expect(words(<SyndicationLimits view={view} now={nowOf(s)} business={1} />)).toContain(`Most the law lets it lend one borrower ${short(legal(s))} The bank’s own limit is ${short(house)}.`);
    expect(engine.participations(s).houseLimit).toBe(house / 100);
  };
  check(config.policies.materialLoans.house.houseLimitShare, purchase.concentration.standard);
  expect(engine.submitDecisions(s, { modes: { materialLoans: 'manual' }, material: { houseLimitShare: 0.3 } }).ok).toBe(true);
  check(0.3, purchase.concentration.standard);
  // Under what the rule would go to of one part, the bank's own limit is the least of them.
  expect(engine.submitDecisions(s, { material: { houseLimitShare: 0.2 } }).ok).toBe(true);
  expect(purchase.amount.standard).toBeGreaterThan(0.2);
  check(0.2, purchase.concentration.standard);
}, 60_000);

describe('the reviews and the licenses', () => {
  /** What filings of these fees made in one month cost, cents: at the month's prices, rounded once and divided so that they add up (review 3.6). */
  const atPrices = (fees: readonly number[], month: number) => { const through = (n: number) => Math.round(fees.slice(0, n).reduce((sum, fee) => sum + fee, 0) * 100 * (1 + bankConfig.opex.annualGrowth) ** (month / 12)); return fees.map((_, i) => through(i + 1) - through(i)); };
  /** The table of reviews, by each business's own filings: the month asked, the month answered or due, and what the bank paid, in dollars. */
  const reviews = (engine: Engine, s: GameState) => {
    const now = s.meta.monthIndex, out: { readonly due: number; readonly pending: boolean; readonly row: readonly string[] }[] = [];
    for (const b of s.businesses.cases) {
      const over = ['refused', 'cancelled', 'expired'].includes(b.status), costs = atPrices(b.reviews.map((one) => one.cost), b.filed ?? 0);
      const all = [...b.reviews.map((one, i) => ({ ...one, filed: b.filed, cost: need(costs[i]) / 100 })), ...(b.relicensing ?? []).map((one) => ({ ...one, cost: need(atPrices([one.cost], one.filed)[0]) / 100 }))];
      for (const one of all) {
        const pending = one.granted === null && !over, says = pending ? `Pending: due ${monthText(one.due)}` : one.granted === null ? 'Ended with the proposal, unanswered' : `${one.granted ? 'Granted' : 'Refused'}, ${monthText(one.due)}`;
        if (pending || one.due >= now - 12) out.push({ due: one.due, pending, row: [monthText(need(one.filed)), says, one.cost > 0 ? formatMoney(one.cost) : 'Nothing'] });
      }
    }
    const got = rowsOf(<LineReviews cases={engine.businesses(s).cases} rules={engine.lineRules(s)} now={nowOf(s)} />, 'Reviews of the businesses').filter((row) => row.length === 4).map((row) => row.slice(1));
    expect(got.toSorted()).toEqual(out.map((one) => one.row).toSorted());
    return got;
  };
  /** Every license with the state it is of and the first month without it, by what each business was granted. */
  const licenses = (engine: Engine, s: GameState, want: readonly (readonly [string, string])[]) =>
    expect(rowsOf(<LineReviews cases={engine.businesses(s).cases} rules={engine.lineRules(s)} now={nowOf(s)} />, 'Licenses of the businesses').map((row) => row.slice(1))).toEqual(want);

  it('of proposals are told with the month asked, the month due or answered and what each cost, until each is decided, and a year long', () => {
    const { engine, game: s } = play('answering'), seen = new Set<string>();
    const plan = config.applications.kinds.planAmendment.cost, costs = new Set(s.businesses.cases.map((one) => formatMoney(need(atPrices([plan], one.filed ?? 0)[0]) / 100)));
    expect(reviews(engine, s).filter((row) => row[1]?.startsWith('Pending') && costs.has(row[2] ?? '')).length).toBeGreaterThan(2);
    for (let k = 0; k < 16; k++) { go(engine, s); for (const row of reviews(engine, s)) seen.add(need(row[1]).split(/[ ,:]/)[0] ?? ''); }
    expect([...seen].toSorted()).toEqual(expect.arrayContaining(['Granted', 'Pending', 'Refused']));
  }, 30_000);
  it('are told by the month each runs out, in every state, and no license is told that is only asked for or was refused', () => {
    const { engine, game: s } = play('insured'), sign = (patch: Parameters<Engine['submitDecisions']>[1]) => expect(engine.submitDecisions(s, patch)).toMatchObject({ ok: true });
    const home = s.businesses.cases.map((b) => ['CA', `Runs out in ${monthText(need(b.terms.insurer ?? b.terms.titleCompany ?? b.terms.agency).expires)}`] as const);
    licenses(engine, s, home);
    sign({ offices: [{ county: 2, kind: 'lpo' }] });
    go(engine, s);
    sign({ titleCompany: { id: 2, month: s.meta.monthIndex, license: 'NV' } });
    go(engine, s);
    const refused = copyOf(engine, s), filed = () => need(need(s.entityBooks?.titleCompanies?.[0]).licenses[0]);
    expect(filed().granted).toBeNull();
    licenses(engine, s, home);
    while (filed().granted === null) go(engine, s);
    const [insurer, title, agency] = home as readonly (readonly [string, string])[];
    const until = filed().due + config.titleCompany.state.life;
    licenses(engine, s, [need(insurer), need(title), ['NV', `Runs out in ${monthText(until)}`], need(agency)]);
    // Near its end it says so, and once it has run out it is told no more: the home license, which is the business's own, stays with the month it ended.
    const { soonMonths } = riskLinesUi.licenses, says = () => rowsOf(<LineReviews cases={engine.businesses(s).cases} rules={engine.lineRules(s)} now={nowOf(s)} />, 'Licenses of the businesses').filter((row) => row[1] === 'NV').map((row) => row.at(-1));
    go(engine, s, until - s.meta.monthIndex - soonMonths - 1);
    expect(says()).toEqual([`Runs out in ${monthText(until)}`]);
    go(engine, s);
    expect(says()).toEqual([`Runs out in ${monthText(until)}: file for a new one on its page`]);
    go(engine, s, until - s.meta.monthIndex - 3);
    expect(rowsOf(<LineReviews cases={engine.businesses(s).cases} rules={engine.lineRules(s)} now={nowOf(s)} />, 'Licenses of the businesses').map((row) => row.at(-1))).toContain(`Runs out in ${monthText(until)}: file for a new one on its page`);
    // The state refuses one whose bank its examiners have just found wanting.
    const answer = () => need(need(refused.entityBooks?.titleCompanies?.[0]).licenses[0]);
    while (answer().granted === null) { refused.supervision.ratings.fill(5); go(engine, refused); }
    expect(answer()).toMatchObject({ granted: false, expires: null });
    licenses(engine, refused, home);
    // A refused one has no end in the engine's own record. Were one ever kept with it, it would still be no license.
    const { entityBooks: books } = refused, mine = need(books?.titleCompanies?.[0]);
    refused.entityBooks = { ...need(books), titleCompanies: [{ ...mine, licenses: [{ ...answer(), expires: refused.meta.monthIndex + 12 }] }] };
    licenses(engine, refused, home);
  }, 30_000);
  it('of a new one filed for as the old ran out are told with what it costs, and the new end once it is granted', () => {
    const { engine, game: s } = play('licensed'), view = need(engine.familyView(s, 1)), old = need(need(s.businesses.cases[0]).terms.agency).expires;
    if (view.family !== 'agency') throw new Error('no agency');
    licenses(engine, s, [['CA', `Ran out in ${monthText(old)}: it takes nothing new`]]);
    const evidence = { ...need(view.license.evidence) } as { expires: number };
    expect(engine.submitDecisions(s, { business: { action: 'relicense', id: 1, month: s.meta.monthIndex, evidence: evidence as never } })).toMatchObject({ ok: true });
    go(engine, s);
    const again = () => need(need(s.businesses.cases[0]).relicensing?.[0]);
    expect(reviews(engine, s)).toContainEqual([monthText(s.meta.monthIndex - 1), `Pending: due ${monthText(again().due)}`, formatMoney(need(atPrices([again().cost], again().filed)[0]) / 100)]);
    while (again().granted === null) go(engine, s);
    expect(again().granted).toBe(true);
    reviews(engine, s);
    licenses(engine, s, [['CA', `Runs out in ${monthText(evidence.expires)}`]]);
  }, 30_000);
});
