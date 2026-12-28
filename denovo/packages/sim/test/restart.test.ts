import { bankConfig, ENFORCEMENT_ACTIONS, renewAgreement } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { DecisionPatch, Engine, GameState, Stand } from '../src/index';
import { asksRestart } from '../src/businesses/lifecycle';
import { exposure } from '../src/businesses/powers';
import { standing } from '../src/businesses/standing';
import { companiesOf } from '../src/shocks/companies';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { DESKS } from '../bin/every-line';

/** What a stopped business is told of its restart: open where the game would take the order, and otherwise everything that stands against it, by name (Stage 35, corrections of parts A to D). */
interface Open { readonly s: GameState; readonly engine: Engine }
const bench = companyBench();
/** Companies of the group at work, each set up and played a month. */
function company(line: string): Open {
  const s = bench.opening(), id = need(bench.authorize(s, lineOf(line))[0]);
  bench.form(s, id);
  bench.open(s, id);
  bench.play(s, 2);
  return { s, engine: bench.engine };
}
const GROUP = ['swapOffice', 'settlement', 'insurer', 'cdc', 'cdcCompany', 'processing', 'merchantCompany', 'muniDealerCompany', 'investmentBank', 'ria', 'agency'];
const kinds: (readonly [string, () => Promise<Open>])[] = [
  ...Object.entries(DESKS).map(([line, make]) => [line, async () => { const { s, engine } = await make(); engine.advanceMonth(s); return { s, engine }; }] as const),
  ...GROUP.map((line) => [line, () => Promise.resolve(company(line))] as const),
];
const restartOf = (engine: Engine, s: GameState, id: number) => need(need(engine.businesses(s).cases.find((one) => one.id === id)).standing.restart);
const orderedOf = (engine: Engine, s: GameState, id: number) => need(need(engine.ordersOpen(s, id)).acts.find((act) => act.action === 'restart')).why;
type Desk = { id: number; expires?: number; policy?: { review?: boolean; mode?: string }; history: { unpaid?: number }[] };
const deskOf = (s: GameState, id: number) => Object.values(s.entityBooks ?? {}).flatMap((rows) => (Array.isArray(rows) ? (rows as Desk[]) : [])).concat((s.entityBooks?.services?.desks ?? []) as unknown as Desk[]).find((desk) => desk.id === id && 'history' in desk && 'paid' in desk);

/** One cause at a time, and the name it is told by; null where a line does not stop for it. */
const CAUSES: readonly (readonly [string, (s: GameState, id: number) => Stand['what'] | null])[] = [
  ['nothing any more', () => null],
  ['weak compliance programs', (s) => { s.compliance.strength.fill(0.1); return null; }],
  ['an incident at the bank', (s, id) => { s.incidents.tail = 1; const b = need(s.businesses.cases.find((one) => one.id === id)); return asksRestart(b) || b.terms.insurer || b.terms.titleCompany ? 'incident' : null; }],
  ['a company it relies on down', (s, id) => {
    const [name] = companiesOf(s, need(s.businesses.cases.find((one) => one.id === id)), s.meta.monthIndex);
    if (!name) return null;
    s.shocks = { struck: [], suppliers: [{ name, month: s.meta.monthIndex - 1, until: s.meta.monthIndex + 3, cost: 0 }] };
    return 'supplier';
  }],
  ['the head office shut', (s) => { s.shocks = { struck: [], headOffice: [{ month: s.meta.monthIndex - 1, until: s.meta.monthIndex + 2 }] }; return 'office'; }],
  ['its agreement run out', (s, id) => { const desk = deskOf(s, id); if (desk?.expires === undefined) return null; desk.expires = s.meta.monthIndex; return 'expired'; }],
  ['its review left out', (s, id) => { const desk = deskOf(s, id); if (desk?.policy?.review === undefined || need(s.businesses.cases.find((one) => one.id === id)).terms.lease) return null; desk.policy = { ...desk.policy, review: false, mode: 'manual' }; return 'review'; }],
  ['a bill unpaid', (s, id) => { const b = need(s.businesses.cases.find((one) => one.id === id)), last = deskOf(s, id)?.history.at(-1); if (!last || !(b.terms.underwriter || b.terms.insurer || b.terms.arranger || b.terms.swap || b.terms.community || b.terms.titleCompany || b.terms.dataServices)) return null; last.unpaid = 500_000; return 'unpaid'; }],
  ['a board that says no', (s) => { s.governance = { ...s.governance, sentiment: 1 }; return null; }],
  ['a formal agreement', (s) => { s.enforcement = { ...s.enforcement, action: ENFORCEMENT_ACTIONS.indexOf('formal') }; return null; }],
];

let pairs = 0;
describe('a business that is stopped', () => {
  it.each(kinds)('may be started again exactly where nothing stands against it, and each thing that does is named: %s', async (line, make) => {
    const { s, engine } = await make(), { id } = need(s.businesses.cases.findLast((one) => one.terms.line === line || one.effective !== null));
    for (const [cause, strike] of CAUSES) {
      const copy = structuredClone(s);
      copy.businesses.cases = copy.businesses.cases.map((one) => (one.id === id ? { ...one, status: 'suspended' } : one));
      const named = strike(copy, id), before = engine.hash(copy), { open, stands } = restartOf(engine, copy, id), label = `${line}: ${cause}`;
      expect(engine.hash(copy), label).toBe(before);
      expect(open, label).toBe(orderedOf(engine, copy, id) === null);
      expect(stands.length > 0, label).toBe(!open);
      if (named) expect(stands.map((stand) => stand.what), label).toContain(named);
      // What ends by itself says when, and what the player renews says where.
      for (const stand of stands) {
        expect(stand.why, label).not.toMatch(/Its page says what|What stopped it/);
        if (['supplier', 'office', 'incident'].includes(stand.what)) expect(need(stand.until), label).toBeGreaterThan(copy.meta.monthIndex);
        if (stand.agreement !== null) expect(engine.partnerships(copy).agreements.find((row) => row.key === stand.agreement), label).toMatchObject({ business: id, renewal: { how: 'order' } });
      }
    }
  }, 60_000);

  it.each(kinds)('waits for the last of the companies it relies on that are down, and not for the first (finding L6): %s', async (line, make) => {
    const { s, engine } = await make(), item = need(s.businesses.cases.findLast((one) => one.terms.line === line || one.effective !== null)), month = s.meta.monthIndex;
    const names = [...new Set(companiesOf(s, item, month))].slice(0, 2);
    if (names.length < 2) return;
    pairs++;
    for (const ends of [[2, 5], [5, 2]]) {
      const copy = structuredClone(s);
      copy.businesses.cases = copy.businesses.cases.map((one) => (one.id === item.id ? { ...one, status: 'suspended' } : one));
      copy.shocks = { struck: [], suppliers: names.map((name, i) => ({ name, month: month - 1, until: month + (ends[i] ?? 0), cost: 0 })) };
      const down = restartOf(engine, copy, item.id).stands.find((stand) => stand.what === 'supplier');
      expect(down, line).toMatchObject({ until: month + 5 });
      expect([...need(down).companies].sort(), line).toEqual([...names].sort());
      // Once the first is back the second still holds it, and by the month told neither does.
      const what = (at: number) => { copy.meta.monthIndex = at as typeof copy.meta.monthIndex; return standing(engine.catalog, null, copy, need(copy.businesses.cases.find((one) => one.id === item.id))).down.length; };
      expect([what(month + 2), what(month + 5)], line).toEqual([1, 0]);
    }
  }, 60_000);
  it('has met businesses that rely on two', () => expect(pairs).toBeGreaterThan(2));
  it.each(kinds)('gives no month in which people start where that is past, or where it is stopped and hires nobody (finding R4): %s', async (line, make) => {
    const { s, engine } = await make();
    const joins = (x: GameState) => x.businesses.cases.map((one) => standing(engine.catalog, null, x, one).joins);
    for (const month of joins(s)) if (month !== null) expect(month, line).toBeGreaterThanOrEqual(s.meta.monthIndex);
    const late = structuredClone(s);
    late.meta.monthIndex = (s.meta.monthIndex + 24) as typeof s.meta.monthIndex;
    expect(new Set(joins(late)), line).toEqual(new Set([null]));
    for (const row of engine.deskTerms(late)) expect(row.service?.joining ?? [], line).toEqual([]);
    const stopped = structuredClone(s);
    stopped.businesses.cases = stopped.businesses.cases.map((one) => (one.status === 'effective' ? { ...one, status: 'suspended' } : one));
    expect(new Set(joins(stopped)), line).toEqual(new Set([null]));
  }, 60_000);
  it('is null of one that is not stopped', async () => {
    const { s, engine } = await need(DESKS['syndications'])();
    expect(need(engine.businesses(s).cases[0]).standing.restart).toBeNull();
  });
});

it('an approved business waits for its first payment past any date an approval had before it (finding B4)', () => {
  const { engine } = bench, s = bench.opening(), [id = 0] = bench.authorize(s, lineOf('swapOffice'));
  bench.form(s, id);
  bench.play(s, bankConfig.governance.expires + 2);
  expect(bench.caseOf(s, id).status).toBe('effective');
  expect(need(engine.openingMoney(s, id)).next).toMatchObject({ action: 'commit', signed: false, why: null });
  bench.open(s, id);
  expect(engine.businesses(s).cases.find((one) => one.id === id)?.standing.opened).toBe(true);
});

describe('a line stopped as its agreement ran out', () => {
  it('names the renewal, waits for the month it is signed in, and is open the month after', () => {
    const { engine } = bench, s = bench.opening(), play = () => bench.play(s);
    // Signed for a year alone, and set up as soon as it may be.
    const { terms } = need(engine.launchProposal(s, 'syndications', 'partner')), [id = 0] = bench.authorize(s, { id: 'syndications', capital: 0, terms: { ...terms, syndication: { ...need(terms.syndication), expires: s.meta.monthIndex + 12 } } });
    bench.sign(s, bench.batch(s, [id, 'commit', exposure(terms.route)]));
    const row = () => need(engine.partnerships(s).agreements.find((one) => one.business === id && one.kind === 'panel')), at = () => bench.caseOf(s, id);
    for (let k = 0; at().status !== 'suspended'; k++) {
      expect(k).toBeLessThan(14);
      play();
    }
    expect(restartOf(engine, s, id)).toMatchObject({ open: false, stands: [{ what: 'expired', agreement: row().key, signed: false }] });
    expect(orderedOf(engine, s, id)).toBe('Its agreement has run out.');
    const { order, proposed } = need(row().renewal.agreement);
    const renewal = renewAgreement(order, proposed) as object;
    expect(engine.submitDecisions(s, Object.fromEntries(Object.entries(renewal).map(([key, one]) => [key, { ...(one as object), month: s.meta.monthIndex }])) as DecisionPatch).ok).toBe(true);
    expect(restartOf(engine, s, id)).toMatchObject({ open: false, stands: [{ what: 'expired', signed: true }] });
    expect(orderedOf(engine, s, id)).toBe('Its agreement is renewed as the month is played. Start it the month after.');
    play();
    expect(restartOf(engine, s, id)).toEqual({ open: true, stands: [] });
    expect(engine.submitDecisions(s, { business: { action: 'restart', id, month: s.meta.monthIndex } }).ok).toBe(true);
    play();
    expect(at().status).toBe('effective');
  });

  /** A business whose agreement ends in the month to be played, or ended some months before it, and which is stopped. */
  async function ended(line: string, ago = 0) {
    const { s, engine } = await need(DESKS[line])(), copy = structuredClone(s), { id, terms } = need(copy.businesses.cases[0]);
    const agreement = need((terms.abl ?? terms.warehouse ?? terms.ndfi ?? terms.correspondent ?? terms.cards ?? terms.issuing ?? terms.trust ?? terms.wealth) as { expires: number } | undefined);
    agreement.expires = copy.meta.monthIndex - ago;
    need(copy.businesses.cases[0]).status = 'suspended';
    return restartOf(engine, copy, id).stands;
  }
  it('has none to name where the agreement cannot be renewed', async () => {
    for (const line of ['abl', 'warehouse_lending', 'fund_finance', 'correspondent_banking'])
      expect(await ended(line), line).toEqual(expect.arrayContaining([expect.objectContaining({ what: 'expired', agreement: null })]));
  }, 60_000);
  it('names the company it is renewed with, or its own page where there is none', async () => {
    for (const [line, key] of [['agentCards', 'cardIssuer'], ['ownCards', 'cardProcessor'], ['trust', 'own'], ['privateBanking', 'own']] as const)
      expect(await ended(line), line).toEqual(expect.arrayContaining([expect.objectContaining({ what: 'expired', agreement: `b1.${key}`, signed: false })]));
  }, 60_000);
  it('is told as due in the month it ends in, and not once that is played', async () => {
    const due = async (line: string, ago: number) => need((await ended(line, ago)).find((stand) => stand.what === 'expired')).due ?? false;
    for (const line of ['abl', 'agentCards', 'trust']) expect([await due(line, 0), await due(line, 1)], line).toEqual([true, false]);
  }, 60_000);
});

it('a license is told as due in the month it runs out in, and not once that is played', () => {
  const { s, engine } = company('agency'), one = need(s.businesses.cases[0]), ends = s.meta.monthIndex;
  one.status = 'suspended';
  const due = (expires: number) => { need(one.terms.agency).expires = expires; const stand = restartOf(engine, s, one.id).stands.find(({ what }) => what === 'license'); return stand && (stand.due ?? false); };
  expect([due(ends + 1), due(ends), due(ends - 1)]).toEqual([undefined, true, false]);
});

it('a processor whose last statement is held is told that, and not that its agreement ends', async () => {
  const { s, engine } = await need(DESKS['merchant'])(), HELD = 'Processor suspended. Reconcile or renew and request restart.';
  engine.advanceMonth(s);
  const { id } = need(s.businesses.cases.find((one) => one.terms.merchant)), carry = need(s.entityBooks?.services?.desks.find((one) => one.id === id)?.history.at(-1)?.merchant).carry, bars = () => need(engine.businesses(s).cases.find((one) => one.id === id)).standing.bars;
  expect(need(s.businesses.cases.find((one) => one.id === id)).status).toBe('effective');
  carry.held = true;
  expect(bars()).toEqual([HELD]);
  carry.held = false;
  carry.expires = s.meta.monthIndex;
  expect(bars()).toEqual(['processor expired']);
});
