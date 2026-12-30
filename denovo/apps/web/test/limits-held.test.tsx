import { bankConfig, riskLinesUi, type BankConfig } from '@denovo/config';
import { createEngine, type DecisionPatch, type Engine, type GameState, type LineLimit } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import * as community from '../../../packages/sim/bin/community';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import type * as NdfiBin from '../../../packages/sim/bin/ndfi';
import { lockTermPipeline } from '../../../packages/sim/test/syndication-funding';
import { limitStanding } from '../src/risk-lines';
import { BUSINESS_GAMES, enter, marketAssets } from './business-games';
import { copyOf, go } from './figure-table';
import { loanGame } from './loan-games';

/**
 * What Risk > Limits says each of the nine limits bars, beside what the engine then does with an order signed under it, at it and over
 * it (Stage 35, F2; the recheck's finding that two of the nine bar nothing, and two bar one borrower alone).
 */
const { bars, standing, terms: whole } = riskLinesUi;
const told = (engine: Engine, s: GameState, kind: LineLimit['kind'], id = 1): LineLimit => need(engine.lineRules(s).limits.find((one) => one.kind === kind && one.id === id));
const says = (one: LineLimit) => limitStanding(one).says;
/** The same game played on by an engine of other rules: the one way to put a limit that is a share of capital on a sum to the cent. */
const under = (engine: Engine, more: (config: BankConfig) => Partial<BankConfig>, assets?: Parameters<typeof createEngine>[1]['assets']) => createEngine({ ...engine.catalog.config, ...more(engine.catalog.config) }, { checkInvariants: true, ...(assets ? { assets } : {}) });
const own = (s: GameState, cents: number): DecisionPatch => ({ modes: { materialLoans: 'manual' }, material: { houseLimitShare: (cents + 0.9) / (need(s.bank.capital).totalCapital * bankConfig.material.lendingLimit.shareOfCapital) } });

interface Line { readonly id: number; readonly sponsor?: number; readonly limit?: number; readonly expires: number; readonly failedAt?: number }
interface Close { readonly won: number; readonly renewed: number; readonly input: { readonly single: number; readonly aggregate: number; readonly eligible: boolean }; readonly book: { readonly lines: readonly Line[] } }
type Desk = 'ndfi' | 'abl' | 'warehouse';
/** A desk by itself on a market that asks for its lines, its largest line of this size. */
async function deskOf(key: Desk, limit: number, more: object = {}) {
  const { contract, engine, notices, opening, play, terms } = (await import(`../../../packages/sim/bin/${key}.ts`)) as typeof NdfiBin;
  const s = opening({ ...terms, [key]: { ...contract, limit, ...more } }), close = (g = s) => need(need(g.entityBooks?.services?.desks[0]?.history.at(-1))[key]) as unknown as Close;
  /** A month with every line that ends in it signed to be renewed: what stood before, by the engine's own limits of that month, and what the desk did. */
  const month = (g = s) => {
    const { lines } = close(g).book, due = lines.filter((one) => one.expires === g.meta.monthIndex && one.failedAt === undefined), stood = (['promisedOne', 'promisedAll'] as const).map((kind) => told(engine, g, kind));
    notices(g, { notices: due.map(({ id }) => ({ id, status: 'renew' as const })) });
    const x = close(g), [one, all] = stood.map((row, k) => ({ ...row, limit: k === 0 ? x.input.single : x.input.aggregate })) as [LineLimit, LineLimit];
    return { due, one, all, won: x.won, renewed: x.renewed, able: x.input.eligible, fresh: x.book.lines.filter((line) => !lines.some((was) => was.id === line.id)) };
  };
  return { engine, s, play, close, month, copy: () => copyOf(engine, s) };
}

describe('the limits of a desk that lends against collateral', () => {
  // The asset-based bank's months: since the review of Phase 9 (2.5) it is held inside its board's floor, opens each line at another month, and passes the limit on all in month 64.
  it.each<[Desk, number, number, object]>([['warehouse', 90_000_000, 53, {}], ['ndfi', 50_300_000, 60, { segment: 'specialty' }], ['abl', 108_900_000, 66, {}]])('on all: no room opens no line, and past it none is renewed either, but by the asset-based desk: %s', async (key, limit, until, more) => {
    const { month, play, s } = await deskOf(key, limit, more), seen = { inside: 0, renewedFull: 0, outside: 0, renewedOutside: 0 };
    play(s, 1);
    while (s.meta.monthIndex < until) {
      const { all, due, renewed, won } = month(), text = says(all);
      // It counts each borrower at the largest line of the terms, as the desk does.
      expect(all.stands % limit).toBe(0);
      if (text === standing.inside) seen.inside += won;
      else expect(won, `${String(s.meta.monthIndex)}: ${text}`).toBe(0);
      if (text === bars.promisedAll.full) seen.renewedFull += renewed;
      if (all.stands > all.limit) {
        expect(text).toBe(key === 'abl' ? whole.renews : bars.promisedAll.outside);
        seen.outside += due.length;
        seen.renewedOutside += renewed;
      }
    }
    expect([seen.inside > 0, seen.renewedFull > 0, seen.outside > 0, seen.renewedOutside > 0]).toEqual([true, true, true, key === 'abl']);
  }, 60_000);

  it.each<[Desk, number, number]>([['warehouse', 90_000_000, 27], ['abl', 100_000_000, 53]])('on one borrower: a line of the terms that is over it by a cent is opened and renewed for nobody, and one at it is: %s', async (key, limit, at) => {
    const { copy, engine, month, play, s } = await deskOf(key, limit);
    play(s, at - s.meta.monthIndex);
    for (const [most, able, text] of [[limit + 1, true, standing.inside], [limit, true, bars.promisedOne.full], [limit - 1, false, 'over this limit: none is opened or renewed for anyone']] as const) {
      const g = copy();
      expect(engine.submitDecisions(g, own(g, most)).ok).toBe(true);
      const did = month(g);
      expect([did.one.limit, did.one.stands, did.able, did.renewed]).toEqual([most, limit, able, able ? did.due.length : 0]);
      expect(did.due.length).toBeGreaterThan(0);
      expect(says(did.one)).toContain(text);
    }
  }, 60_000);

  it('on one house: past it that house has nothing new, and the others have', async () => {
    const limit = 50_000_000, { close, copy, engine, month, play, s } = await deskOf('ndfi', limit, { segment: 'specialty' });
    play(s, 1);
    while (s.meta.monthIndex < 54) month();
    const seen = { others: 0, barred: 0, at: 0 };
    for (; s.meta.monthIndex < 60; month()) {
      // By the lines on the books: what each house has, those that failed with them.
      const has = new Map<number, number>();
      for (const line of close().book.lines) has.set(need(line.sponsor), (has.get(need(line.sponsor)) ?? 0) + need(line.limit));
      const most = Math.max(...has.values()), due = close().book.lines.filter((line) => line.expires === s.meta.monthIndex && line.failedAt === undefined).map((line) => need(has.get(need(line.sponsor))));
      for (const [allowed, text] of [[most + 1, standing.inside], [most, bars.promisedOne.full], [most - 1, bars.promisedOne.outside], [Math.min(...has.values()), null]] as const) {
        const g = copy();
        expect(engine.submitDecisions(g, own(g, allowed)).ok).toBe(true);
        const did = month(g), may = due.filter((one) => one <= allowed).length;
        expect([did.one.stands, did.one.limit, did.able]).toEqual([most, allowed, true]);
        if (text !== null) expect(says(did.one)).toBe(text);
        if (did.all.stands > did.all.limit) continue;
        expect(did.renewed, `${String(s.meta.monthIndex)} ${String(allowed)}`).toBe(may);
        if (allowed === most) seen.at += did.renewed;
        if (says(did.one) === bars.promisedOne.outside) { seen.others += did.renewed; seen.barred += due.length - may; }
      }
      const none = copy();
      engine.submitDecisions(none, own(none, limit - 1));
      const did = month(none);
      expect([did.able, did.renewed, says(did.one)]).toEqual([false, 0, whole.outside.replace('{says}', whole.promisedOne.replace('{each}', '$500K'))]);
    }
    expect([seen.others > 0, seen.barred > 0, seen.at > 0]).toEqual([true, true, true]);
  }, 60_000);

  it('on one house counts its funds and its finance companies together, and a line that failed until it is settled', async () => {
    const limit = 100_000_000, { close, engine, month, play, s } = await deskOf('ndfi', limit, { segment: 'mixed' });
    play(s, 43 - s.meta.monthIndex);
    engine.submitDecisions(s, own(s, 1.5 * limit));
    const opened: number[] = [], mixed = new Set<boolean>();
    for (let k = 0; k < 9; k++) {
      const before = new Map<number, number>();
      for (const line of close().book.lines) before.set(need(line.sponsor), (before.get(need(line.sponsor)) ?? 0) + need(line.limit));
      const did = month();
      expect(did.one.stands).toBe(Math.max(...before.values()));
      expect([did.one.stands, says(did.one)]).toEqual([2 * limit, bars.promisedOne.outside]);
      // No house that has a line had a second, and one that has none may have its first.
      for (const line of did.fresh) { opened.push(need(line.sponsor)); expect(before.get(need(line.sponsor)) ?? 0).toBe(0); }
      for (const line of close().book.lines as readonly (Line & { readonly specialty: boolean })[]) mixed.add(line.specialty);
      engine.submitDecisions(s, own(s, 1.5 * limit));
    }
    expect([opened.length > 0, mixed.size]).toEqual([true, 2]);
  }, 60_000);
});

describe('the limits on client banks', () => {
  it('on all: no room and past it no credit is given, and inside it is; on one: a line and a placement a cent over it are given to nobody', async () => {
    const assets = await marketAssets(), b = companyBench({ ...bankConfig, correspondent: { ...bankConfig.correspondent, aggregate: 0.035 } }, true, assets), { engine } = b, s = b.opening();
    enter(b, s, ['correspondent_banking', 'build']);
    const banks = (g = s) => need(need(g.entityBooks?.services?.desks[0]?.history.at(-1)).interbank), seen = new Map<string, number>(), { limit, placement } = need(need(s.businesses.cases[0]).terms.correspondent);
    const month = (g = s, engine = b.engine) => {
      const was = new Map((g.entityBooks?.services?.desks[0]?.history.at(-1)?.interbank?.banks ?? []).map((one) => [one.id, one])), rows = engine.lineRules(g).limits;
      go(engine, g);
      const x = banks(g), given = x.banks.reduce((sum, one) => sum + Math.max(0, one.limit - (was.get(one.id)?.limit ?? 0)) + Math.max(0, one.dueFrom - (was.get(one.id)?.dueFrom ?? 0)), 0);
      return { given, renew: x.input.renew, one: { ...told(engine, g, 'clientOne'), stands: rows.find((row) => row.kind === 'clientOne')?.stands ?? 0, limit: x.input.single }, all: { ...told(engine, g, 'clientAll'), stands: rows.find((row) => row.kind === 'clientAll')?.stands ?? 0, limit: x.input.aggregate } };
    };
    go(engine, s, 5);
    for (const [most, renew, text] of [[limit + placement, true, bars.clientOne.full], [limit + placement - 1, false, 'over this limit: none is given or renewed for anyone']] as const) {
      const g = structuredClone(s), other = under(engine, (config) => ({ correspondent: { ...config.correspondent, house: (most + 0.5) / need(g.bank.capital).totalCapital } }), assets), did = month(g, other);
      expect([did.one.stands, did.one.limit, did.renew, did.given > 0]).toEqual([limit + placement, most, renew, renew]);
      expect(says(did.one)).toContain(text);
    }
    for (let k = 0; k < 6; k++) { const { all, given } = month(), text = says(all); seen.set(text, (seen.get(text) ?? 0) + given); }
    expect([...seen].map(([text, given]) => [text, given > 0])).toEqual([[standing.inside, true], [bars.clientAll.full, false], [bars.clientAll.outside, false]]);
    // With room for a placement and not for a line there is still room: a new client bank has the one without the other.
    const narrow = under(engine, (config) => ({ correspondent: { ...config.correspondent, aggregate: (need(told(engine, s, 'clientAll')).stands + placement + 0.5) / need(s.bank.capital).totalCapital } }), assets), g = structuredClone(s), { all, given } = month(g, narrow);
    expect([all.limit - all.stands, says(all), given]).toEqual([placement, standing.inside, placement]);
  }, 60_000);
});

it('the limit on bonds and shares not sold yet: with no room and past it no issue is bought, and one that lands on it is; a company is sold for its owner all the same', async () => {
  const assets = await marketAssets(), desk = (g: GameState) => need(g.entityBooks?.underwriters?.[0]);
  const month = (name: 'mandates' | 'bankers', kind: 'underwriting' | 'advice') => {
    const { engine, game } = BUSINESS_GAMES[name](assets), { id } = desk(game), key = name === 'bankers' ? 'investmentBank' : 'capitalMarkets';
    const view = () => { const one = need(engine.familyView(game, id)); if (one.family !== 'underwriting') throw new Error('no dealer'); return one.limits; };
    const offered = () => need(desk(game).history.at(-1)).offers.filter((one) => (one.kind ?? 'underwriting') === kind).sort((a, b) => a.par - b.par)[0];
    /** The order of the month under a limit of this many cents, and what became of it. */
    const signed = (total: number | null) => {
      const share = total === null ? 100 : (total + 0.5) / view().capital, s = structuredClone(game), { issuer, security, par, spread } = need(offered());
      const other = under(engine, (config) => ({ [key]: { ...config[key], limits: { ...config[key].limits, total: share, issue: 1 } } }), assets), at = told(other, s, 'issues', id);
      desk(s).policy = { ...desk(s).policy, mode: 'manual' };
      expect(other.submitDecisions(s, { underwriting: { id, month: s.meta.monthIndex, takes: [{ issuer, kind, security, par, spread, approved: true }] } }).issues).toEqual([]);
      other.advance(s, { target: { months: 1 }, stopOn: [] });
      const { deals, refusals } = need(desk(s).history.at(-1));
      return { says: says(at), stands: at.stands, bought: deals.reduce((sum, one) => sum + one.allotment, 0), signed: deals.length, why: refusals.map((one) => one.reason) };
    };
    return { engine, game, offered, signed, view };
  };
  const dealer = month('mandates', 'underwriting');
  for (let k = 0; !(dealer.view().held > 0 && dealer.offered() && dealer.signed(null).bought > 0); k++) { if (k > 24) throw new Error('no month with an issue it may buy'); go(dealer.engine, dealer.game); }
  const { held, least } = dealer.view(), n = dealer.signed(null).bought, over = ['Capital limit for all issues'];
  expect(n).toBeGreaterThanOrEqual(least);
  expect(dealer.signed(held + n)).toEqual({ says: standing.inside, stands: held, bought: n, signed: 1, why: [] });
  expect(dealer.signed(held + n - 1)).toMatchObject({ signed: 0, why: over });
  for (const [total, text] of [[held + least - 1, bars.issues.full], [held, bars.issues.full], [held - 1, bars.issues.outside]] as const) expect(dealer.signed(total)).toMatchObject({ says: text, signed: 0, why: over });
  const bank = month('bankers', 'advice');
  for (let k = 0; !bank.offered(); k++) { if (k > 24) throw new Error('nobody sold a company'); go(bank.engine, bank.game); }
  expect(bank.signed(0)).toMatchObject({ says: bars.issues.full, signed: 1, why: [] });
}, 60_000);

it('the limit on what is held for the public welfare: nothing is taken on past it, to the cent, and a corporation may lend on what it already has while the bank is at it', () => {
  const b = community.bench(), { engine } = b, bank = b.working(), { sub, takes } = community, first = 25_000_000;
  b.send(bank, takes(...community.ask(bank, [{ amount: first }])));
  const at = (s: GameState, cap: number) => { need(s.bank.capital as { totalCapital: number } | null).totalCapital = Math.ceil(cap / bankConfig.community.limit); return told(engine, s, 'welfare', community.desk(s).id); };
  const held = told(engine, bank, 'welfare').stands;
  expect(held).toBe(first);
  for (const [cap, amount, text, ok] of [[held + first, first, standing.inside, true], [held + first - 1, first, standing.inside, false], [held, 100, bars.welfare.full, false], [held - 1, 100, bars.welfare.outside, false]] as const) {
    const s = structuredClone(bank), one = at(s, cap);
    expect([one.limit, one.stands, says(one)]).toEqual([cap, held, text]);
    expect(!b.refused(s, b.order(s, takes(...community.ask(s, [{ kind: 'loan', amount }]))))).toBe(ok);
  }
  const cdc = b.working(sub, 150_000_000), money = told(engine, cdc, 'welfare').stands, one = at(cdc, money);
  expect([one.stands, says(one)]).toEqual([one.limit, bars.welfare.full]);
  expect(b.refused(structuredClone(cdc), b.fund(cdc, 'capitalize', 10_000_000))).toBe(true);
  expect(b.refused(cdc, b.order(cdc, takes(...community.ask(cdc, [{ amount: 50_000_000 }]))))).toBe(false);
}, 60_000);

it('the limit on swaps: one that lands on it is signed, one a cent over it is not, and the older ones drop out in their month', async () => {
  const { engine, tickets } = await import('../../../packages/sim/bin/customer-derivatives'), { oneSwap } = await import('../../../packages/sim/bin/swap-corrections'), s = oneSwap(), { stands } = told(engine, s, 'swapsYear');
  const ticket = need(tickets(s).find((one) => !need(s.entityBooks?.swaps?.[0]).book.pairs.some((pair) => pair.ticket.loan === one.loan))), adds = 2 * ticket.notional;
  expect(stands).toBeGreaterThan(0);
  for (const [general, text, signed] of [[stands + adds, standing.inside, ticket.notional], [stands + adds - 1, standing.inside, 0], [stands, bars.swapsYear.full, 0]] as const) {
    const g = structuredClone(s), other = under(engine, (config) => ({ swaps: { ...config.swaps, general, special: Math.min(config.swaps.special, general) } as unknown as BankConfig['swaps'] })), at = told(other, g, 'swapsYear');
    expect([at.limit, at.stands, says(at)]).toEqual([general, stands, text]);
    expect(other.submitDecisions(g, { swaps: { id: 1, month: g.meta.monthIndex, tickets: [ticket] } }).issues).toEqual([]);
    other.advance(g, { target: { months: 1 }, stopOn: [] });
    const close = need(need(g.entityBooks?.swaps?.[0]).history.at(-1));
    expect([close.signed, close.refusals.map((one) => one.reason)]).toEqual([signed, signed > 0 ? [] : ['Registration review']]);
  }
  // Signed in the month before this one, it counts for twelve more, and in the thirteenth no longer.
  const signedIn = s.meta.monthIndex - 1;
  go(engine, s, 12 - 1);
  expect([s.meta.monthIndex - signedIn, told(engine, s, 'swapsYear').stands]).toEqual([12, stands]);
  go(engine, s);
  expect(told(engine, s, 'swapsYear').stands).toBe(0);
}, 60_000);

describe('the two limits that bar nothing', () => {
  it('on a loan it leads: over it or at it the desk leads the next all the same, and keeps of that one no more than the limit', async () => {
    const { engine, game } = await loanGame(), c = engine.catalog, product = c.loans.findIndex((loan) => loan.id === 'ci_term'), credits = (s: GameState) => need(need(s.entityBooks?.syndications?.[0]).history.at(-1)).book.credits;
    const seen = new Set<string>();
    for (const more of [0, -1]) {
      const s = copyOf(engine, game);
      let led = 0;
      for (let k = 0; k < 14 && led === 0; k++) {
        const kept = need(credits(s)[0]).balance;
        expect(engine.submitDecisions(s, own(s, kept + more)).ok).toBe(true);
        const at = told(engine, s, 'ledOne'), text = says(at), had = credits(s).length, asked = 3 * Math.floor(need(s.bank.capital).totalCapital * bankConfig.material.lendingLimit.shareOfCapital);
        expect([at.stands, at.limit, text]).toEqual([kept, kept + more, more === 0 ? bars.ledOne.full : bars.ledOne.outside]);
        lockTermPipeline(c, s, product);
        s.bank.loans.material.forming[product] = asked;
        s.bank.loans.material.pending[product] = asked;
        go(engine, s);
        const fresh = credits(s).slice(had);
        led = fresh.length;
        for (const one of fresh) { expect(one.balance).toBeLessThanOrEqual(at.limit); seen.add(text); }
        // With two on its books the limit is told beside the larger of them, and not beside both together.
        if (led > 0) expect(told(engine, s, 'ledOne').stands).toBe(Math.max(...credits(s).map((one) => one.balance)));
      }
    }
    expect([...seen]).toEqual([bars.ledOne.full, bars.ledOne.outside]);
  }, 120_000);

  it('on parts of other banks’ loans: the rule proposes nothing at it and past it, and the player’s own order is carried out', async () => {
    const { engine, openDesk } = await import('../../../packages/sim/bin/syndications'), s = openDesk(), amount = 30_000_000;
    const rule = (g: GameState) => { const view = need(engine.familyView(g, 1)); if (view.family !== 'syndications') throw new Error('no desk'); return view.rule; };
    const offer = (g: GameState) => { g.programs.participations.offers = [{ ...need(offered), id: 700, tier: 0, amount, expires: g.meta.monthIndex + 1 }]; };
    let offered = s.programs.participations.offers[0];
    for (let k = 0; !offered; k++) { if (k > 24) throw new Error('nobody offered a part'); go(engine, s); [offered] = s.programs.participations.offers; }
    const buy = (g: GameState) => {
      engine.submitDecisions(g, { participationOrders: [{ offer: 700, amount, diligence: 'none' }] });
      go(engine, g);
      return need(need(need(g.entityBooks?.syndications?.[0]).history.at(-1)).purchase).bought;
    };
    offer(s);
    expect(buy(s)).toBe(amount);
    for (const [more, text, proposed] of [[amount, standing.inside, amount], [0, bars.boughtParts.full, 0], [-1, bars.boughtParts.outside, 0]] as const) {
      const g = copyOf(engine, s), { outstanding, own: mine } = rule(g);
      offer(g);
      expect(engine.submitDecisions(g, { syndications: { id: 1, month: g.meta.monthIndex, rule: { ...mine, amount: 1, grade: 4, concentration: (outstanding + more + 0.5) / need(g.bank.capital).totalCapital } } }).issues).toEqual([]);
      const at = told(engine, g, 'boughtParts');
      expect([at.stands, at.limit, says(at), rule(g).parts.map((one) => one.amount)]).toEqual([outstanding, outstanding + more, text, [proposed]]);
      expect(outstanding).toBeGreaterThan(0);
      expect(buy(g)).toBe(amount);
    }
  }, 120_000);
});
