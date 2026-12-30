/**
 * What must hold of every order the engine takes, alone and beside any other of the month (the regression gate of the review of Phase 9):
 * the game as it then stands is saved and opened, and sent to the forecaster, at once; and the game, its opened copy and a copy played
 * without the monthly checks, as the web build plays, come to the same next month. For `order-gate.test.ts`, and for the long play that
 * takes every pair at every point of every line's life.
 */
import { bankConfig, CRA_RATINGS, type BusinessTerms } from '@denovo/config';
import { companyBench, LINES, need, tied } from '../bin/company-lines';
import { today } from '../bin/data-services';
import { marketAssets } from '../bin/insurer-market';
import { discharged } from '../src/businesses/companies';
import { exposure, profile } from '../src/businesses/powers';
import { createEngine, compressInPieces, encodeCheckpoint, marketRatesFromMacro, money, type DecisionPatch, type Engine, type GameState } from '../src/index';
import { entries, settings, type Entry } from './order-table';

/** A game at one point of a life, with its engine and the same engine without the monthly checks. */
export interface Point { readonly name: string; readonly engine: Engine; readonly web: Engine; readonly s: GameState; readonly id: number }
const month = (s: GameState) => s.meta.monthIndex;
const play = (engine: Engine, s: GameState, months = 1) => { engine.advance(s, { target: { months }, stopOn: [] }); return s; };

/** The fields that hold the month's whole queue: a second order is sent with the first, as the screens send it. */
const QUEUES = ['orders', 'advanceOrders', 'depositOrders', 'hedgeOrders', 'loanActions', 'poolSales', 'partnerActions', 'participationOrders', 'offices', 'officeActions', 'headOfficeOrders', 'propertyActions', 'approvals', 'platformRefresh', 'creativeRefresh'] as const;
/** The second patch as it is sent once the first is signed. */
export function beside(first: DecisionPatch, second: DecisionPatch): DecisionPatch {
  const all: Record<string, unknown> = { ...second };
  for (const field of QUEUES) if (first[field] && second[field]) all[field] = [...first[field], ...second[field]];
  if (first.filings && second.filings) all['filings'] = { ...first.filings, ...second.filings };
  return all;
}

const childCash = (engine: Engine, s: GameState) => (s.entityBooks?.children ?? []).map((x) => [x.scope, Number(x.ledger.balances[engine.catalog.chart.leaves.findIndex((leaf) => leaf.code === engine.catalog.roles.cash)])]);
/** What two copies of a game must agree on, each part by its name, and the fingerprint of the whole. */
const told = (engine: Engine, s: GameState) => ({
  ledger: [...s.bank.ledger.balances], titles: s.industry?.matched ?? null, consents: s.governance.minutes, orders: engine.signedOrders(s),
  cash: [Number(s.bank.ledger.balances[engine.catalog.chart.leaves.findIndex((leaf) => leaf.code === engine.catalog.roles.cash)]), s.organization.parent ? [...s.organization.parent.ledger.balances] : null, childCash(engine, s)],
  hash: engine.hash(s),
});
function differs(engine: Engine, a: GameState, b: GameState): string {
  if (engine.hash(a) === engine.hash(b)) return '';
  const x = told(engine, a), y = told(engine, b);
  return (Object.keys(x) as (keyof typeof x)[]).filter((part) => JSON.stringify(x[part]) !== JSON.stringify(y[part])).join(', ') || 'something else';
}
/** What is wrong with the game as it stands; nothing where it is sound. `s` is left as it was. `after`: whether the month after is opened from a save too. */
export async function wrongs({ engine, web }: Point, s: GameState, after = false): Promise<string[]> {
  const out: string[] = [];
  const step = <T>(what: string, run: () => T): T | undefined => { try { return run(); } catch (error) { out.push(`${what}: ${String(error).slice(0, 200)}`); return undefined; } };
  const here = structuredClone(s), bytes = await encodeCheckpoint(engine.catalog, s, '2026-12-29T00:00:00.000Z', engine.identity(), (body, level) => compressInPieces(body, level, body.length, () => Promise.resolve())).catch((error: unknown) => { out.push(`checkpoint: ${String(error)}`); return undefined; });
  const opened = bytes && step('opening the checkpoint', () => engine.load(bytes)), sent = step('the forecast packet', () => engine.loadForecast(engine.forecastPacket(s)));
  const unchecked = opened && structuredClone(opened), month = (one: GameState) => () => JSON.stringify(engine.forecast(one, { months: 1 }).months);
  if (opened) { const parts = differs(engine, s, opened); if (parts) out.push(`the opened copy differs in ${parts}`); }
  if (sent && step('forecasting the copy sent', month(sent)) !== step('forecasting the game', month(here))) out.push('the copy sent is forecast otherwise');
  step('the next month', () => play(engine, here));
  for (const [what, copy, played] of [['the opened copy', opened, engine], ['the copy without checks', unchecked, web]] as const) {
    if (!copy) continue;
    step(`the next month of ${what}`, () => play(played, copy));
    const parts = differs(engine, here, copy);
    if (parts) out.push(`a month on, ${what} differs in ${parts}`);
  }
  if (after && !out.length) step('opening the month after', () => engine.load(engine.save(here)));
  return out;
}

export { need };
export interface Signed { readonly patch: DecisionPatch; readonly s: GameState }
/** An order made out and signed on a copy of the game, after those of `after`: the copy, and all that is signed; null where there is nothing to order, or the bank does not take it. */
export function signed({ engine, s, id }: Point, { make }: Entry, after?: Signed): Signed | null {
  const from = after?.s ?? s, own = make({ engine, s: from, id });
  if (!own) return null;
  const patch = after ? beside(after.patch, own) : own, copy = { ...from };
  return engine.submitDecisions(copy, patch).ok ? { patch: { ...after?.patch, ...patch }, s: copy } : null;
}
/** Orders that take another back, or take its place, by their nature. */
const TAKES_BACK = /cancel|withdraw/, field = (one: Entry) => one.key.split('.')[0];
/** The consents of the month that were given and that a later order took away. */
function lost(first: GameState, both: GameState): string[] {
  const live = (s: GameState) => s.governance.minutes.filter((m) => m.month === month(s) && m.accepted && !m.withdrawn && m.effective === null).map((m) => m.proposal.terms);
  const left = new Set(live(both));
  return live(first).filter((terms) => !left.has(terms));
}
/** Orders signed one after another, those the bank does not take left out: which it took, and any consent one of them took from another. */
export function sign(at: Point, orders: readonly Entry[]): { readonly taken: readonly Entry[]; readonly last: Signed | null; readonly gone: readonly string[] } {
  let last: Signed | null = null;
  const taken: Entry[] = [], gone: string[] = [];
  for (const one of orders) {
    const next = signed(at, one, last ?? undefined);
    if (!next) continue;
    if (last && !TAKES_BACK.test(one.key) && !taken.some((other) => field(other) === field(one) && field(one) !== 'filings')) for (const terms of lost(last.s, next.s)) gone.push(`${one.key} took away the consent to ${terms.slice(0, 120)}`);
    taken.push(one);
    last = next;
  }
  return { taken, last, gone };
}
/** What is wrong once these are signed one after another, with the names of those that were; `taken` is empty where none was. */
export async function judge(at: Point, orders: readonly Entry[], after = false): Promise<{ readonly taken: readonly Entry[]; readonly wrong: readonly string[] }> {
  const { taken, last, gone } = sign(at, orders);
  return { taken, wrong: last ? [...gone, ...(await wrongs(at, last.s, after))] : [] };
}
/** The fewest of these orders that still go wrong, for a report: halves left out while they may be, then less. */
export async function fewest(at: Point, orders: readonly Entry[]): Promise<{ readonly names: string; readonly wrong: readonly string[] }> {
  let left = [...orders], { wrong } = await judge(at, left);
  for (let size = Math.ceil(left.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2))
    for (let from = 0; from < left.length && left.length > 1; ) {
      const less = left.toSpliced(from, size), tried = less.length ? await judge(at, less) : { wrong: [] };
      if (tried.wrong.length) { left = less; ({ wrong } = tried); } else from += size;
    }
  return { names: `${at.name}: ${left.map((one) => one.key).join(' then ')}`, wrong };
}

/** Signs these, and holds the game to be sound: what fails is told with the fewest of them that go wrong. Which the bank took. */
export async function sound(at: Point, orders: readonly Entry[]): Promise<readonly Entry[]> {
  const { taken, wrong } = await judge(at, orders);
  if (!wrong.length) return taken;
  const { names, wrong: left } = await fewest(at, taken);
  throw Error(`${names}: ${left.join('; ')}`);
}

const ending = <T>(terms: T, expires: number): T => JSON.parse(JSON.stringify(terms), (key, value: unknown) => (key === 'expires' ? expires : value)) as T;
/** A bank of a financial holding company in county markets, with other banks, and room for every kind of order. */
export function group() {
  const assets = marketAssets(), b = companyBench(bankConfig, true, assets);
  return { b, engine: b.engine, web: createEngine(bankConfig, { assets, checkInvariants: false }) };
}
/** Signs what gives later orders something to be given on: securities of each kind, a hedge, an issue, a placement, an office. Whatever the bank does not take is left out. */
function furnish(engine: Engine, s: GameState, more: readonly DecisionPatch[]) { for (const patch of more) { const copy = structuredClone(s); if (engine.submitDecisions(copy, patch).ok) Object.assign(s, copy); } return s; }
const at = (engine: Engine, id: string) => engine.catalog.securities.findIndex((one) => one.id === id);
/** Pools whose whole transfer left a trace of a cent at some of these points before the review's finding 1.1 was mended. */
const POOL = 1_710_000_000;

/** The terms of a line: those its company is formed on in the tests of all companies, or as the game proposes them. */
function termsOf({ b, engine }: ReturnType<typeof group>, s: GameState, line: string): BusinessTerms | null {
  const known = LINES.find((one) => one.id === line);
  if (known) return tied(s, today(s, known.terms));
  for (const mode of ['build', 'partner', 'liftout'] as const) { const drawn = engine.launchProposal(s, line, mode); if (drawn && !drawn.lacks && engine.submitDecisions({ ...s }, b.launch(s, drawn.terms)).ok) return drawn.terms; }
  return null;
}
/** A line launched, approved, given its capital and set up; false where it never was. */
function opened(world: ReturnType<typeof group>, s: GameState, line: string): boolean {
  const { b, engine, web } = world, id = s.businesses.next, terms = termsOf(world, s, line), here = (): Point => ({ name: '', engine, web, s, id }), commit = need(entries.find((one) => one.key === 'entityOrders.commit'));
  if (!terms) return false;
  b.sign(s, b.launch(s, terms));
  for (let k = 0; b.caseOf(s, id).status !== 'effective'; k++) { if (k > 30) return false; if (b.caseOf(s, id).status === 'expired') b.sign(s, b.act(s, 'renew', id)); play(engine, s); }
  play(engine, s);
  if (b.owner(line) !== 'bank') b.form(s, id, LINES.find((one) => one.id === line)?.capital ?? Math.max(200_000_000, 2 * exposure(b.caseOf(s, id).terms.route)));
  const paid = signed(here(), commit);
  if (!paid) return false;
  Object.assign(s, paid.s); play(engine, s, 3);
  return true;
}
/** The points of a business's life in a line, from its proposal to when nothing is left of it. A line that never stops by itself has no such points, and one the bank has no way into has none. */
export function life(world: ReturnType<typeof group>, line = 'ria'): Point[] {
  const { b, engine, web } = world, points: Point[] = [], s = b.opening(), above = profile(engine.catalog, line).addonOf;
  // A service of another line is part of that line's desk, which is opened first and stays.
  if (above) for (const host of [profile(engine.catalog, above).addonOf, above]) if (host && !opened(world, s, host)) return points;
  const id = s.businesses.next, note = (name: string) => points.push({ name, engine, web, s: structuredClone(s), id });
  const status = () => b.caseOf(s, id).status, until = (done: () => boolean, most: number) => { for (let k = 0; !done(); k++) { if (k >= most) return false; play(engine, s); } return true; };
  // A company of the bank's own takes the cash the pools would.
  const spare = ['bank', 'bhc_sub', 'fhc_sub'].includes(b.owner(line));
  furnish(engine, s, [
    ...(spare ? [{ orders: [{ kind: 'buy', classIndex: at(engine, 'agency_mbs_30'), designation: 'afs', maturityMonths: 360, amount: POOL }, { kind: 'buy', classIndex: at(engine, 'agency_mbs_15'), designation: 'afs', maturityMonths: 180, amount: 98_765_400 }, { kind: 'buy', classIndex: at(engine, 'ust_note'), designation: 'afs', maturityMonths: 60, amount: 60_000_000 }, { kind: 'buy', classIndex: at(engine, 'ust_note'), designation: 'htm', maturityMonths: 60, amount: 50_000_000 }] } satisfies DecisionPatch] : []),
    { hedgeOrders: [{ kind: 'open', instrument: 'payFixedSwap', notional: 200_000_000, termMonths: 48 }] },
    { instrument: { authorized: true, entity: 1, action: 'issue', kind: 'preferred', rate: 'fixed', months: 0, amount: 200_000_000 } },
    { offices: [{ county: 0, kind: 'lpo' }] }, { partners: { development: 'active' } },
  ]);
  // Its agreement ends two years on: approved within months, and time left once it is renewed.
  const terms = termsOf(world, s, line);
  if (!terms) return points;
  b.sign(s, b.launch(s, ending(terms, month(s) + 24)));
  play(engine, s);
  note('proposed');
  if (!until(() => ['expired', 'effective', 'refused'].includes(status()), 30) || status() === 'refused') return points;
  if (status() === 'expired') { note('approval run out'); b.sign(s, b.act(s, 'renew', id)); }
  if (!until(() => status() === 'effective', 2)) return points;
  play(engine, s);
  note('approved, not set up');
  if (b.owner(line) !== 'bank') { b.form(s, id, LINES.find((one) => one.id === line)?.capital ?? Math.max(200_000_000, 2 * exposure(b.caseOf(s, id).terms.route))); note('given its capital'); }
  const paid = signed({ name: '', engine, web, s, id }, need(entries.find((one) => one.key === 'entityOrders.commit')));
  if (!paid) return points;
  Object.assign(s, paid.s); play(engine, s);
  note('set up');
  play(engine, s);
  note('first month closed');
  play(engine, s, 4);
  note('at work');
  if (until(() => status() === 'suspended', 14)) {
    note('stopped');
    // Its agreement or license made longer, where the line has such an order: with time left on it, it stays stopped until it is told to start.
    const renewal = entries.filter((one) => /^business\.(extend|relicense)$|\.renew$|^service\.merchant$/.test(one.key) && one.key !== 'business.renew').map((one) => signed({ name: '', engine, web, s, id }, one)).find((one) => one !== null);
    if (renewal) { Object.assign(s, renewal.s); play(engine, s); note('stopped, renewed since'); }
  }
  // Closed by its owner, unless the outside company it rests on has left it.
  if (status() !== 'runoff') { b.sign(s, b.act(s, 'runoff', id)); play(engine, s); }
  note('winding down');
  // Clients and files that a desk serves to their end are handed on, where its line has an order for that.
  const handed = entries.filter((one) => /\.(transfer|successor)$/.test(one.key) && one.key !== 'orders.transfer');
  if (until(() => { for (const one of handed) { const next = signed({ name: '', engine, web, s, id }, one); if (next) Object.assign(s, next.s); } return discharged(s, b.caseOf(s, id), month(s)); }, 40)) note('over');
  return points;
}

const $ = money.fromDollars;
const FROZEN = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
/** A bank of its own on frozen rates, with a way to sign what must be taken. */
function alone(countyDeposits: number, surplus: number) {
  const engine = createEngine(bankConfig, { checkInvariants: true }), web = createEngine(bankConfig, { checkInvariants: false });
  const s = engine.newGame({ seed: 'APPLICATIONS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits, commonStock: $(3_000_000), surplus: $(surplus), preOpeningCosts: $(1_500_000), rates: FROZEN });
  return { engine, web, s, sign: (patch: DecisionPatch) => { const { ok, issues } = engine.submitDecisions(s, patch); if (!ok) throw Error(JSON.stringify([month(s), patch, issues])); } };
}
/** The month before a bank's first, in which its plan is approved. */
export const FIRST = 'its first month';
/** The points of a company's life: a bank with neither a holding company nor a listing, listed and moved up, and taken off the market; and one that forms its holding company, with its debt and its orders. */
export function company(): Point[] {
  const points: Point[] = [];
  const listed = alone(2_000_000_000, 230_000_000), held = alone(2_000_000_000, 27_000_000);
  const noted = ({ engine, web, s }: ReturnType<typeof alone>) => (name: string) => points.push({ name, engine, web, s: structuredClone(s), id: 1 });
  {
    const note = noted(listed), { engine, s } = listed, order = (key: string) => { const next = signed({ name: '', engine, web: engine, s, id: 1 }, need(entries.find((one) => one.key === key))); if (!next) throw Error(`${key} was not taken in month ${String(month(s))}`); Object.assign(s, next.s); };
    note(FIRST);
    play(engine, s, 24);
    note('a bank alone');
    order('common.ipo'); play(engine, s);
    note('an offering under way');
    play(engine, s, 5);
    note('listed');
    order('common.uplist'); order('disclosure.issue'); play(engine, s, 3);
    note('listed higher, with guidance');
    order('common.uplist#1'); play(engine, s, 3);
    note('listed highest');
    order('common.delist'); play(engine, s, 3);
    note('off the market');
    order('common.takePrivate'); play(engine, s, 3);
    note('taken private');
  }
  {
    const note = noted(held), { engine, s, sign: give } = held;
    give({ filings: { bhc: true } }); play(engine, s, 4);
    give({ common: { authorized: true, action: 'placement', shares: 300_000, issuer: 2, price: need(engine.common(s).prices.find((p) => p.action === 'placement')?.quote).price, minimum: 1, settle: month(s) + 2 } });
    play(engine, s, 4);
    // In good standing, so that it may ask to be a financial holding company.
    s.supervision.ratings.fill(1); s.cra.ratings[0] = CRA_RATINGS.indexOf('outstanding') + 1; s.supervision.nextExam = 99; s.supervision.reportDue = -1;
    note('a holding company');
    furnish(engine, s, ['instrument.issue#3', 'rating.request', 'dividend.policy', 'homeLoanBank'].flatMap((key) => [...entries, ...settings].find((one) => one.key === key)?.make({ engine, s, id: 1 }) ?? []));
    play(engine, s);
    note('its orders under way');
    play(engine, s, 5);
    note('with a line of credit');
  }
  return points;
}
/** A bank grown past its capital, whose holding company has been asked to support it and has cash for more than one order. */
export function asked(): Point {
  const { engine, web, s, sign: give } = alone(50_000_000_000, 27_000_000);
  give({ filings: { bhc: true } });
  play(engine, s, 4);
  give({ common: { authorized: true, action: 'placement', shares: 300_000, issuer: 2, price: need(engine.common(s).prices.find((p) => p.action === 'placement')?.quote).price, minimum: 1, settle: month(s) + 2 } });
  play(engine, s, 12);
  if (s.organization.parent?.review?.request?.status !== 'requested') throw Error('Nobody asked for support');
  return { name: 'support asked for', engine, web, s, id: 1 };
}
