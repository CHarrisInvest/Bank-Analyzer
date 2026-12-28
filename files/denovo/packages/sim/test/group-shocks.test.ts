import { bankConfig, ENFORCEMENT_ACTIONS, INCIDENT_KINDS, PLATFORM_TIERS, PLATFORMS, type BankConfig, type EntityOrder } from '@denovo/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lineOf } from '../bin/company-lines';
import { route as swapRoute, swap } from '../bin/customer-derivatives';
import { today } from '../bin/data-services';
import { lease, route as leaseRoute } from '../bin/equipment';
import { agency, stormAssets, writing } from '../bin/insurer-market';
import { need, titleBench } from '../bin/title-company';
import { entriesBetween, periodRecord, type Ledger } from '../src/accounting/ledger';
import { classTotal } from '../src/bank/measures';
import { BALANCE_SHEET_CLASSES } from '../src/accounting/coa';
import { discharged } from '../src/businesses/companies';
import type * as Storms from '../src/businesses/insurer-storms';
import { exposure } from '../src/businesses/powers';
import { derivedRng, parseSeed, type Rng } from '../src/core/rng';
import { DISASTERS } from '../src/game/month/parts';
import { COST_PARTS } from '../src/game/operations';
import { parentCatalog } from '../src/corporate/books';
import type { GameState } from '../src/index';
import { wipe } from './wipe-equity';

/**
 * One group under every shock (Stage 34, D1): an insurer, a title company, a processor, an agency and a community corporation of the
 * holding company, and two desks of the bank. Each shock is played for one month beside a twin that differs in nothing else, then all of
 * them in one month. Every difference in every ledger is put down to one cause and one owner, once, by the reckoning below. Cents.
 *
 * What strikes and who fails is drawn from the seed as in any game, so that a save proves it. The storms alone are named here, for the
 * month whose own draw asks for them: the twin's draw finds none. The seed and the month are those in which the core's provider, and no
 * other company within eight months, fails at the odds below, a fraud is drawn at the highest odds there are, and nothing else happens.
 */
const named = vi.hoisted(() => ({ storms: new Map<number, readonly unknown[]>() }));
vi.mock('../src/businesses/insurer-storms', async (load) => ({
  ...(await load<typeof Storms>()),
  drawEvents: (_ends: ArrayLike<number>, draw: Rng) => (named.storms.get(draw.uniform()) ?? []) as Storms.Event[],
}));
beforeEach(() => named.storms.clear());

const SEED = 'GROUP-1171';
const AT = 52;
const CORE = 'Core provider 1';
/** Between the draw of the core's provider in that month and the next lowest of anybody's, eight months each way. */
const ODDS = 1 - (1 - 0.0175) ** 12;
const [HOME, FAR] = [0, 1];
const config = structuredClone(bankConfig) as BankConfig & { shocks: { suppliers: { annual: number } }; incidents: { kinds: { fraud: { annual: number } } }; macro: { regime: { baseHazardMonthly: number } } };
config.shocks.suppliers.annual = 0;
const b = titleBench(config, true, stormAssets(0.5, 0.01));
const { engine, c } = b;
/** The holding company's accounts: the bank's, and its own after them. */
const { leaves } = parentCatalog(c).chart;
const onSheet = (leaf: number) => BALANCE_SHEET_CLASSES.includes(need(leaves[leaf]).class);
const [INSURER, TITLE, PROCESSOR, AGENCY, COMMUNITY] = [1, 2, 3, 4, 5];
const COMPANIES = [INSURER, TITLE, PROCESSOR, AGENCY, COMMUNITY] as const;
const LINES = [
  lineOf('insurer'), lineOf('title'), lineOf('processing'), { ...lineOf('agency'), terms: agency }, lineOf('cdcCompany'),
  { id: 'customerSwaps', terms: { line: 'customerSwaps', swap, route: swapRoute }, capital: 0 }, { id: 'equipment', terms: { line: 'equipment', lease, route: leaseRoute }, capital: 0 },
] as const;
/** What each company is kept in cash until the shock. */
const RUNWAY = [12e8, 9e7, 12e8, 6e7, 6e7];
const caseOf = (s: GameState, id: number) => need(s.businesses.cases.find((x) => x.id === id));
const child = (s: GameState, id: number) => need(s.entityBooks?.children.find((x) => x.scope === id));
const cashOf = (s: GameState, id: number) => (s.entityBooks?.children.some((x) => x.scope === id) ? b.balance(child(s, id).ledger, c.roles.cash) : 0);

/** The group at work as the month of the shock opens: seven lines in force, two branches in the home county, the agency placing half of what it sells with the group's insurer. */
function build(): GameState {
  const s = b.opening(true, SEED);
  s.technology.tiers[PLATFORMS.indexOf('digital')] = PLATFORM_TIERS.indexOf('standard');
  for (const x of LINES) b.sign(s, b.launch(s, today(s, x.terms)));
  const left: number[] = LINES.map((x) => x.capital);
  const open = LINES.map(() => false);
  for (let k = 0; k < 40 && (open.includes(false) || COMPANIES.some((id, i) => cashOf(s, id) < 0.8 * need(RUNWAY[i]))); k++) {
    const orders: EntityOrder[] = [];
    const add = (id: number, action: EntityOrder['action'], amount: number) => {
      const order = { id, month: s.meta.monthIndex, action, amount };
      if (!b.allowed(structuredClone(s), { entityOrders: [...orders, order] })) return false;
      orders.push(order);
      return true;
    };
    LINES.forEach((_, i) => {
      const id = i + 1;
      const { status, terms } = caseOf(s, id);
      if (status === 'expired') b.sign(s, b.act(s, 'renew', id));
      if (status !== 'effective' || (id > 1 && i < COMPANIES.length && need(left[0]) > 0)) return;
      if (need(left[i]) > 0) { const n = [need(left[i]), 3e8, 1e8].find((x) => x <= need(left[i]) && add(id, 'capitalize', x)); left[i] = need(left[i]) - (n ?? 0); }
      else if (!open[i]) open[i] = add(id, 'commit', exposure(terms.route));
      else if (i < COMPANIES.length && cashOf(s, id) < need(RUNWAY[i])) [2e8, 5e7, 1e7].find((x) => add(id, 'capitalize', x));
    });
    if (orders.length) b.sign(s, { entityOrders: orders });
    b.play(s);
  }
  b.sign(s, { offices: [{ county: HOME, kind: 'branch' }], modes: { branchNetwork: 'manual' }, insurer: { id: INSURER, month: s.meta.monthIndex, policy: { ...need(s.entityBooks?.insurers?.[0]).policy, writing } } });
  b.play(s, 2);
  b.sign(s, { insurer: { id: INSURER, month: s.meta.monthIndex, appointment: { agency: AGENCY, share: 0.5 } } });
  b.play(s, AT - s.meta.monthIndex);
  b.calm(s);
  expect(s.meta.monthIndex).toBe(AT);
  expect(s.businesses.cases.map((x) => x.status)).toEqual(LINES.map(() => 'effective'));
  expect(s.premises.offices.map((x) => [x.county, x.opened < AT])).toEqual([[HOME, true], [HOME, true]]);
  return s;
}
const before = build();
const bytes = engine.save(before);

/** A shock: it is set in the state or drawn at odds raised for its month alone; what it returns puts the odds back. */
type Shock = (s: GameState) => (() => void) | undefined;
const storm = (...damage: [number, number][]): Shock => () => {
  // As the month's own draw begins: `drawEvents` above looks its events up by it.
  named.storms.set(derivedRng(parseSeed(SEED), 'disasters', DISASTERS, AT).uniform(), [{ hazard: 'hurricane', damage }]);
  return undefined;
};
const raised = <T extends object>(of: T, key: keyof T, to: number): Shock => () => {
  const was = of[key];
  Object.assign(of, { [key]: to });
  return () => { of[key] = was; };
};
const SHOCKS = {
  /** A tenth of the home county's buildings: both branches, and the insurer's policies there. */
  storm: storm([HOME, 0.1]),
  /** Most of the next county, where the bank has nothing and the insurer has policies: more than it has. */
  seized: storm([FAR, 0.8]),
  supplier: raised(config.shocks.suppliers, 'annual', ODDS),
  recession: raised(config.macro.regime, 'baseHazardMonthly', 1),
  run: (s) => { s.runs.player.score = 3; return undefined; },
  fraud: raised(config.incidents.kinds.fraud, 'annual', 1e9),
  order: (s) => { s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent'); return undefined; },
} satisfies Record<string, Shock>;
type Name = keyof typeof SHOCKS;
const NAMES = Object.keys(SHOCKS) as Name[];
/** Two storms of one month in one draw: one hurricane over both counties. */
const everything: Shock[] = [...NAMES.filter((x) => x !== 'storm' && x !== 'seized').map((x) => SHOCKS[x]), storm([HOME, 0.1], [FAR, 0.8])];
/** The month with these in it, saved, loaded and opened by a projection under the odds it was drawn at. */
function month(...shocks: Shock[]): GameState {
  named.storms.clear();
  const s = engine.load(bytes);
  const undo = shocks.map((shock) => shock(s));
  try { engine.advanceMonth(s); proved(s); } finally { for (const f of undo) f?.(); }
  return s;
}
function proved(s: GameState) {
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  engine.loadForecast(engine.forecastPacket(s));
}

const booksOf = (s: GameState): Map<string, Ledger> => new Map([['bank', s.bank.ledger], ['parent', need(s.organization.parent).ledger], ...COMPANIES.map((id): [string, Ledger] => [caseOf(s, id).terms.line, child(s, id).ledger])]);
const lines = (s: GameState, at: number) => {
  const out = new Map<string, number>();
  for (const [book, ledger] of booksOf(s)) for (const x of entriesBetween(ledger, at, at)) for (const line of x.lines) {
    const key = [book, x.source, line.account].join('|');
    out.set(key, (out.get(key) ?? 0) + line.amount);
  }
  return out;
};
/** Every entry of the month that the twin has not, or has of another size: by book, by what made it, by account. */
function traced(s: GameState, twin: GameState, at = AT) {
  const [mine, theirs] = [lines(s, at), lines(twin, at)];
  const out = new Map<string, number>();
  for (const key of new Set([...mine.keys(), ...theirs.keys()])) {
    const d = (mine.get(key) ?? 0) - (theirs.get(key) ?? 0);
    if (d) out.set(key, d);
  }
  return out;
}
/** What of the difference one kind of entry did to an account; to its expenses or income where none is named. */
const by = (d: Map<string, number>, book: string, source: string, account?: string) => {
  const leaf = account === undefined ? null : leaves.findIndex((x) => x.code === account);
  let n = 0;
  for (const [key, v] of d) {
    const [x, y, z] = key.split('|');
    if (x === book && y === source && (leaf === null ? !onSheet(Number(z)) : Number(z) === leaf)) n += v;
  }
  return n;
};
const causes = (d: Map<string, number>, book: string) => [...new Set([...d.keys()].flatMap((key) => { const [x, y] = key.split('|'); return x === book && !need(y).startsWith('close.') ? [need(y)] : []; }))].sort();
/** A book's own result of the months from `AT`: for the parent, without what it takes up from those it owns. */
function own(s: GameState, book: string, at: number) {
  const ledger = need(booksOf(s).get(book));
  const { netIncome, otherComprehensiveIncome } = periodRecord(ledger, at);
  if (book !== 'parent') return netIncome + otherComprehensiveIncome;
  let taken = 0;
  for (const x of entriesBetween(ledger, at, at)) if (['entity.pickup', 'parent.equityMethod'].includes(x.source)) for (const line of x.lines) if (!onSheet(line.account)) taken -= line.amount;
  return netIncome + otherComprehensiveIncome - taken;
}
const worth = (s: GameState) => Number(engine.statements(s, { scope: 'consolidated' }).balance.totalEquity);
/**
 * One owner, once. The group is poorer by what each of its books lost of its own, added up; the parent has taken up just that of those
 * it owns; and what each account stands at differs by the entries told of, and by nothing else.
 */
function owned(s: GameState, twin: GameState, from = AT) {
  const books = [...booksOf(s).keys()];
  let all = 0;
  for (const book of books) for (let at = from; at < s.meta.monthIndex; at++) all += own(s, book, at) - own(twin, book, at);
  expect(worth(s) - worth(twin)).toBe(all);
  const [mine, theirs] = [booksOf(s), booksOf(twin)];
  for (const book of books) {
    const d = new Map<number, number>();
    for (let at = from; at < s.meta.monthIndex; at++) for (const [key, v] of traced(s, twin, at)) { const [x, , z] = key.split('|'); if (x === book) d.set(Number(z), (d.get(Number(z)) ?? 0) + v); }
    need(mine.get(book)).balances.forEach((x, leaf) => expect(x - need(need(theirs.get(book)).balances[leaf]), `${book} ${need(leaves[leaf]).code}`).toBe(d.get(leaf) ?? 0));
  }
}

const twin = month();
const alone = Object.fromEntries(NAMES.map((x) => [x, month(SHOCKS[x])])) as Record<Name, GameState>;
const together = month(...everything);
const price = (at: number) => (1 + config.opex.annualGrowth) ** (at / 12);
/** What money at the bank moves with it: fees and interest on deposits, the insurance on them, the costs of serving them, the cash it holds and the tax on all of it. */
const DEPOSITS = ['cash.interestEarned', 'depositInsurance.accrued', 'deposits.feesCollected', 'deposits.feesPaid', 'deposits.flows', 'deposits.interestAccrued', 'operations.losses', 'operations.paid', 'opex.paid', 'tax.deferred'];
const LOANS = ['loans.chargedOff', 'loans.feesEarned', 'loans.foreclosed', 'loans.interestAccrued', 'loans.originated', 'loans.principalRepaid', 'loans.provision', 'property.costs', 'property.sold'];
/** Every kind of entry each shock may change, by whose book it is in. A company that is not named is as in its twin, to the cent. */
const CAUSES: Record<Name, Partial<Record<string, readonly string[]>>> = {
  storm: {
    bank: [...DEPOSITS, ...LOANS, 'operations.storms'],
    insurer: ['insurer.claims', 'insurer.earned', 'insurer.premium', 'insurer.settlement', 'tax.deferred'],
    // With its offices shut the bank makes fewer loans: fewer home loans to close, and fewer customers for the agency.
    title: ['tax.deferred', 'title.office'],
    agency: ['business.insurance', 'tax.deferred'],
  },
  // People who leave the next county take a little of the nation's money with them: the bank has its breath of that.
  seized: { bank: DEPOSITS, insurer: ['insurer.claims', 'insurer.settlement', 'tax.deferred'] },
  supplier: { bank: ['cash.interestEarned', 'operations.suppliers', 'tax.deferred'], processing: ['processing.costs', 'processing.paid', 'tax.deferred'] },
  recession: { bank: [...DEPOSITS, ...LOANS, 'deposits.certificatesPaidOut', 'deposits.movedBetweenAccounts', 'hedges.marked', 'hedges.settled', 'loans.servicingFees', 'staff.paid', 'tax.onOci'] },
  run: { bank: [...DEPOSITS, ...LOANS.filter((x) => !x.startsWith('property') && x !== 'loans.foreclosed'), 'deposits.certificatesPaidOut', 'deposits.movedBetweenAccounts', 'loans.servicingFees'] },
  fraud: { bank: ['cash.interestEarned', 'operations.losses', 'tax.deferred'] },
  // Its growth is held: no new money, and so no new customers for what the group sells them.
  order: { bank: DEPOSITS, title: ['tax.deferred', 'title.office'], agency: ['business.insurance', 'tax.deferred'] },
};
const OWNERS = ['bank', 'insurer', 'title', 'processing', 'agency', 'cdcCompany'];
/** What the insurer makes of claims at the end of their month: its first estimate, corrected by the part that is known by then. */
const workOf = (s: GameState) => need(need(s.entityBooks?.insurers?.[0]).history.findLast((x) => x.month === AT)?.work);
const estimate = (line: 'property' | 'casualty', cost: number, booked: number) => booked + Math.round((cost - booked) * need(config.insurer.claims[line].known[0])[1]);
const stormCost = (s: GameState) => (workOf(s).storms ?? []).reduce((n, [cost]) => n + cost, 0);
const stormClaims = (s: GameState) => (workOf(s).storms ?? []).reduce((n, [cost, booked]) => n + estimate('property', cost, booked), 0);
/** Its other claims of the month, a part of the premium earned, by the month's luck: a little fewer where a storm left it fewer policies. */
const usualClaims = (s: GameState) => (['property', 'casualty'] as const).reduce((n, line, i) => {
  const { covered, luck = [], error = [] } = workOf(s);
  const cost = Math.round(covered * config.insurer.policies.mix[line] * config.insurer.claims[line].ratio * need(luck[i]));
  return n + estimate(line, cost, Math.round(cost * need(error[i])));
}, 0);
/** Repairs to what the bank has built of its own in these offices, a tenth of it, and clearing each up: no insurer pays the first two fifths. */
const repairs = (ids: readonly number[] = [0, 1]) => {
  // The head office's space is with the main office.
  const offices = before.premises.assets.filter((x) => (x.kind === 'fitOut' || x.kind === 'building') && x.from <= AT && ids.includes(Math.max(0, x.owner)));
  return offices.reduce((n, x) => n + Math.round(x.cost * (price(AT) / price(x.bought)) * 0.1 * 0.4), 0) + ids.length * Math.round(config.shocks.offices.cleanUp * price(AT) * 100);
};
/** Three months of the core's fees, as last paid. */
const successor = () => Math.round(Number(before.operations.month[COST_PARTS.indexOf('core')]) * config.shocks.suppliers.platformMonths);
/** The processor's own outage at the month's prices: a sum, and so much for each account it serves. */
const outage = (s: GameState) => {
  const { accounts, hours } = need(need(s.entityBooks?.dataServices?.[0]).history.findLast((x) => x.month === AT));
  expect(hours).toBeGreaterThan(0);
  return Math.round(before.staff.prices * (config.dataServices.outage.fixed + config.dataServices.outage.each * accounts));
};
const stolen = (s: GameState) => s.incidents.history.filter((x) => x.month === AT && x.kind === INCIDENT_KINDS.indexOf('fraud')).reduce((n, x) => n + x.loss, 0);

describe('one group, a month of each shock beside a month without', () => {
  it('has each of them, and the month without has none', () => {
    const shows = (s: GameState) => [s.shocks?.struck.map((x) => x.county) ?? [], need(s.entityBooks?.insurers?.[0]).seized ?? null, s.shocks?.suppliers?.map((x) => x.name) ?? [], need(s.macro).inRecession, s.runs.player.months, stolen(s) > 0, s.enforcement.action];
    const none = [[], null, [], false, 0, false, 0];
    const has = (at: number, value: unknown) => none.map((x, i) => (i === at ? value : x));
    expect(shows(twin)).toEqual(none);
    expect(shows(alone.storm)).toEqual(has(0, [HOME]));
    expect(shows(alone.seized)).toEqual([[FAR], AT, ...none.slice(2)]);
    expect(shows(alone.supplier)).toEqual(has(2, [CORE]));
    expect(shows(alone.recession)).toEqual(has(3, true));
    expect(shows(alone.run)).toEqual(has(4, 1));
    expect(shows(alone.fraud)).toEqual(has(5, true));
    const consent = ENFORCEMENT_ACTIONS.indexOf('consent');
    expect(shows(alone.order)).toEqual(has(6, consent));
    expect(shows(together)).toEqual([[HOME, FAR], AT, [CORE], true, 1, true, consent]);
    expect(twin.incidents.tail).toBe(0);
  });
  it.each(NAMES)('%s: every difference has its cause and one owner', (name) => {
    const s = alone[name];
    const d = traced(s, twin);
    for (const book of OWNERS) {
      const allowed = CAUSES[name][book] ?? [];
      expect(causes(d, book).filter((x) => !allowed.includes(x)), book).toEqual([]);
      if (allowed.length) expect(causes(d, book).length, book).toBeGreaterThan(0);
    }
    // The parent has nothing of its own in any of them: it takes up what it owns.
    expect(causes(d, 'parent').filter((x) => x !== 'entity.pickup' && x !== 'parent.equityMethod')).toEqual([]);
    owned(s, twin);
  });
  it('and the loss each brings is the one worked out by hand', () => {
    const d = Object.fromEntries(NAMES.map((x) => [x, traced(alone[x], twin)])) as Record<Name, Map<string, number>>;
    expect(by(d.storm, 'bank', 'operations.storms')).toBe(repairs());
    for (const name of ['storm', 'seized'] as const) expect(by(d[name], 'insurer', 'insurer.claims')).toBe(stormClaims(alone[name]) + usualClaims(alone[name]) - usualClaims(twin));
    // What the two storms cost is a tenth and four fifths of the buildings behind the policies of each county: together, of all of them.
    const { values, insured } = config.insurer.catastrophe;
    const behind = need(need(twin.entityBooks?.insurers?.[0]).history.at(-1)?.work).base * config.insurer.policies.mix.property;
    expect((stormCost(alone.storm) / 0.1 + stormCost(alone.seized) / 0.8) / (values * insured) / behind).toBeCloseTo(1, 2);
    expect(by(d.supplier, 'bank', 'operations.suppliers')).toBe(successor());
    expect(by(d.supplier, 'processing', 'processing.costs')).toBe(outage(alone.supplier));
    expect(by(d.fraud, 'bank', 'operations.losses')).toBe(stolen(alone.fraud));
    // Money that ran costs the bank nothing as it goes: it has that much less in cash and owes that much less.
    const gone = by(d.run, 'bank', 'deposits.flows', c.roles.cash) + by(d.run, 'bank', 'deposits.certificatesPaidOut', c.roles.cash);
    expect(-gone / alone.run.runs.player.fled).toBeGreaterThan(1);
    expect(-gone / alone.run.runs.player.fled).toBeLessThan(1.2);
    expect([by(d.run, 'bank', 'deposits.flows'), by(d.run, 'bank', 'deposits.certificatesPaidOut')]).toEqual([0, 0]);
  });
});

describe('all of them in one month', () => {
  const d = traced(together, twin);
  it('is each once: no cause that none of them has alone, none lost, and what one owner bears is in no other’s books', () => {
    for (const book of OWNERS) {
      const allowed = new Set(NAMES.flatMap((x) => CAUSES[x][book] ?? []));
      expect(causes(d, book).filter((x) => !allowed.has(x)), book).toEqual([]);
    }
    expect(causes(d, 'cdcCompany')).toEqual([]);
    owned(together, twin);
    expect(by(d, 'bank', 'operations.storms')).toBe(repairs());
    expect(by(d, 'bank', 'operations.suppliers')).toBe(successor());
    expect(by(d, 'processing', 'processing.costs')).toBe(outage(together));
    expect(by(d, 'insurer', 'insurer.claims')).toBe(stormClaims(together) + usualClaims(together) - usualClaims(twin));
    // The fraud, and the bank's everyday losses, which follow its deposits and loans.
    expect(by(d, 'bank', 'operations.losses')).toBe(stolen(together) + together.incidents.base - twin.incidents.base);
    expect(stormCost(together) / (stormCost(alone.storm) + stormCost(alone.seized))).toBeCloseTo(1, 3);
  });
  it('comes to what they are one by one but for how they work on each other: never to a thing twice', () => {
    const parts = NAMES.map((x) => traced(alone[x], twin));
    once(d, parts);
    // A shut office and a consent order each keep all new money out: both do it once.
    const kept = (x: Map<string, number>) => by(x, 'bank', 'deposits.flows', c.roles.cash);
    expect(kept(need(parts[NAMES.indexOf('order')]))).toBe(kept(need(parts[NAMES.indexOf('storm')])));
    expect(by(d, 'title', 'title.office')).toBe(by(need(parts[NAMES.indexOf('order')]), 'title', 'title.office'));
  });
});

/** The bounds of what works on what: no entry of several shocks beyond all of theirs one by one by more than a tenth, and a hundred dollars. */
function once(d: Map<string, number>, parts: Map<string, number>[]) {
  for (const key of new Set([...d.keys(), ...parts.flatMap((x) => [...x.keys()])])) {
    const each = parts.map((x) => x.get(key) ?? 0);
    expect(d.get(key) ?? 0, key).toBeLessThanOrEqual(1.1 * each.reduce((n, x) => n + Math.max(0, x), 0) + 10_000);
    expect(d.get(key) ?? 0, key).toBeGreaterThanOrEqual(1.1 * each.reduce((n, x) => n + Math.min(0, x), 0) - 10_000);
  }
}

describe('a storm’s month that holds what no one has singled out', () => {
  /** The two banks with offices in the home county: one fails, and the other takes it over. */
  const [FAILS, BUYS] = [0, 1];
  const fails: Shock = (s) => { wipe(s, FAILS, engine); return undefined; };
  const sells: Shock = (s) => { b.sign(s, { officeActions: [{ office: 1, action: 'sell' }] }); return undefined; };
  const segments = need(engine.markets).segments.length;
  /** What the holders of the home county that are a bank's by now hold there, dollars. */
  const holds = (s: GameState, bank: number) => {
    const { holderPair, countyStart, pairBank } = need(engine.markets);
    const { owner, deposits } = need(s.markets);
    let n = 0;
    for (let h = need(countyStart[HOME]); h < need(countyStart[HOME + 1]); h++) {
      const pair = need(holderPair[h]);
      if (pair >= 0 && need(owner[need(pairBank[pair])]) === bank) for (let k = 0; k < segments; k++) n += need(deposits[h * segments + k]);
    }
    return n;
  };
  const games = { fails: month(fails), sells: month(sells), storm: alone.storm, all: month(sells, fails, SHOCKS.storm) };
  const d = { fails: traced(games.fails, twin), sells: traced(games.sells, twin), storm: traced(games.storm, twin), all: traced(games.all, twin) };
  it('another bank fails, and its buyer in the player’s county takes its place there: the group’s books feel its rates and nothing else', () => {
    for (const s of [games.fails, games.all]) {
      const { closed, failures } = need(s.industry);
      expect([closed[FAILS], failures.map((x) => [x.bank, x.buyer])]).toEqual([AT, [[FAILS, BUYS]]]);
      expect(holds(s, FAILS)).toBe(0);
    }
    expect(holds(games.fails, BUYS) / (holds(twin, FAILS) + holds(twin, BUYS))).toBeCloseTo(1, 2);
    for (const book of OWNERS.slice(1)) expect(causes(d.fails, book), book).toEqual([]);
    owned(games.fails, twin);
  });
  it('a branch is sold: its deposits go to the buyer once, for a premium that is the bank’s, whoever else fails and whatever strikes', () => {
    const county = (s: GameState) => holds(s, FAILS) + holds(s, BUYS);
    for (const [name, twinOf] of [['sells', twin], ['all', month(fails, SHOCKS.storm)]] as const) {
      const { sold, premiums } = games[name].premises.month;
      const gone = traced(games[name], twinOf);
      expect(sold).toBeGreaterThan(0);
      expect(premiums / (100 * sold)).toBeGreaterThan(0.02);
      // To a cent for each line of its deposits: what it owed its depositors, less the premium and what it was let have for the office, is what it pays the buyer.
      const office = by(gone, 'bank', 'premises.sold', '1510') + by(gone, 'bank', 'premises.sold', '1520');
      const cash = by(gone, 'bank', 'premises.sold', c.roles.cash);
      expect(by(gone, 'bank', 'premises.sold')).toBe(-premiums);
      expect(Math.abs(100 * sold + cash - premiums + office)).toBeLessThanOrEqual(twin.bank.deposits.balance.length);
      // The buyer has them in the county, but for what the month moves.
      expect((county(games[name]) - county(twinOf)) / sold).toBeCloseTo(1, 1);
      expect(games[name].premises.offices.map((x) => x.id)).toEqual([0]);
      owned(games[name], twinOf);
    }
    expect(games.all.premises.month.premiums).toBe(games.sells.premises.month.premiums);
  });
  it('all three in one month are each once: the storm costs the bank the office it has kept, and the buyer the other', () => {
    owned(games.all, twin);
    expect(by(d.all, 'bank', 'operations.storms')).toBe(repairs([0]));
    expect(repairs([0]) + repairs([1])).toBe(repairs());
    expect(by(d.all, 'insurer', 'insurer.claims')).toBe(stormClaims(games.all) + usualClaims(games.all) - usualClaims(twin));
    for (const [key, v] of [...d.storm]) if (key.includes('operations.storms')) d.storm.set(key, Math.sign(v) * repairs([0]));
    once(d.all, [d.fails, d.sells, d.storm]);
  });
});

describe('the way out while they last', () => {
  /** Told to close as the month after opens, saved and loaded each month; what is left goes home as soon as it may. */
  function closing(s: GameState, months: number, supplier: boolean) {
    const home = new Map<number, number>();
    const waits = new Map<number, string>();
    let down = 0;
    const seized = need(s.entityBooks?.insurers?.[0]).seized !== undefined;
    expect(b.allowed(s, b.act(s, 'runoff', INSURER))).toBe(!seized);
    for (const x of s.businesses.cases) if (x.id !== INSURER || !seized) b.sign(s, b.act(s, 'runoff', x.id));
    try {
      config.shocks.suppliers.annual = supplier ? ODDS : 0;
      for (let k = 0; k < months; k++) {
        const at = s.meta.monthIndex;
        const orders: EntityOrder[] = [];
        const entity = (id: number) => need(need(engine.businesses(s).cases.find((x) => x.id === id)).entity);
        if (seized) expect(entity(INSURER)).toMatchObject({ distributionCeiling: 0, waiting: 0, distributionBar: expect.stringContaining('nothing comes home') as string });
        for (const id of COMPANIES) {
          const left = cashOf(s, id) - child(s, id).tax.payable;
          if (!discharged(s, caseOf(s, id), at) || !left) continue;
          const { distributionCeiling, waiting, distributionBar } = entity(id);
          expect(distributionCeiling + waiting, `company ${id} in month ${at}`).toBe(id === INSURER ? 0 : left);
          // Never a cent more, and where it waits, not one.
          expect(b.allowed(s, { entityOrders: [{ id, month: at, action: 'distribute', amount: distributionCeiling + 1 }] })).toBe(false);
          if (distributionCeiling) orders.push({ id, month: at, action: 'distribute', amount: left });
          else waits.set(id, distributionBar);
        }
        const kept = structuredClone(s);
        if (orders.length) b.sign(s, { entityOrders: orders });
        for (const x of [s, kept]) { b.calm(x); engine.advanceMonth(x); }
        proved(s);
        for (const { id, amount } of orders) { expect(child(s, id).history.at(-1)?.order).toMatchObject({ action: 'distribute', amount }); expect(cashOf(s, id)).toBe(child(s, id).tax.payable); home.set(id, amount); waits.delete(id); }
        // The parent has it to the cent, and the group is neither richer nor poorer for it.
        const parent = (x: GameState) => b.balance(need(x.organization.parent).ledger, c.roles.cash);
        expect([parent(s) - parent(kept), worth(s)]).toEqual([orders.reduce((n, x) => n + x.amount, 0), worth(kept)]);
        if (orders.length && s.shocks?.suppliers) down++;
      }
    } finally { config.shocks.suppliers.annual = 0; }
    return { home, waits, down };
  }
  it('money comes home to the last cent with the core down, the office shut and the insurer in its state’s hands, from which nothing comes', () => {
    const s = month(storm([HOME, 0.1], [FAR, 0.8]), SHOCKS.supplier, SHOCKS.recession, SHOCKS.run, SHOCKS.fraud);
    const { home, waits, down } = closing(s, 6, true);
    expect([...home.keys()].sort()).toEqual([TITLE, PROCESSOR, COMMUNITY]);
    expect(down).toBeGreaterThan(0);
    // The agency still owes its customers a year of refunds: it has not wound down, and nothing of anybody's waits.
    expect(waits.size).toBe(0);
    // Once the state has handed it over its books are empty, and the parent has lost what it put in and no more.
    expect(need(s.entityBooks?.insurers?.[0]).completed).toBeDefined();
    expect(cashOf(s, INSURER)).toBe(0);
    expect(classTotal(c, child(s, INSURER).ledger.balances, 'equity')).toBe(0);
  }, 60_000);
  // 27 December 2026 (row 31, on the owner's word): it waited for the bank's capital too until then (9.34.80).
  it('under a consent order it waits for the board alone, and once the board lets it go all of three companies goes home at once, the bank still short of capital', () => {
    const s = month(SHOCKS.order), { home, waits } = closing(s, 5, false), three = [TITLE, PROCESSOR, COMMUNITY];
    expect(home.size).toBe(0);
    expect([...waits.keys()].sort()).toEqual(three);
    for (const why of waits.values()) expect(why).toBe('The board does not consent: Board confidence allows no payment.');
    expect(need(s.bank.capital).wellCapitalized).toBe(false);
    // The board of a better year, in its own record.
    const year = need(s.governance.quarters.at(-1)), more = c.config.governance.open - year.sentiment, [first = ''] = Object.keys(year.contributions);
    (year.contributions as Record<string, number>)[first] = Number((year.contributions as Record<string, number>)[first]) + more;
    s.governance.sentiment = year.sentiment = c.config.governance.open;
    const kept = structuredClone(s), parent = (x: GameState) => b.balance(need(x.organization.parent).ledger, c.roles.cash);
    const orders = three.map((id): EntityOrder => ({ id, month: s.meta.monthIndex, action: 'distribute', amount: cashOf(s, id) - child(s, id).tax.payable }));
    b.sign(s, { entityOrders: orders });
    for (const x of [s, kept]) { b.calm(x); engine.advanceMonth(x); }
    for (const { id, amount } of orders) { expect(amount).toBeGreaterThan(0); expect(child(s, id).history.at(-1)?.order).toMatchObject({ action: 'distribute', amount }); expect(cashOf(s, id)).toBe(child(s, id).tax.payable); }
    expect([parent(s) - parent(kept), worth(s)]).toEqual([orders.reduce((n, x) => n + x.amount, 0), worth(kept)]);
    // The holding company sends nothing on for it, up, down or out.
    expect(s.bank.ledger.balances).toEqual(kept.bank.ledger.balances);
  }, 60_000);
});
