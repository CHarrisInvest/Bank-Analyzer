import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need } from '../bin/insurer-market';
import { failing } from '../bin/shocks';
import { type createEngine, type GameState } from '../src/index';
import { companiesOf } from '../src/shocks/companies';
import { interrupted } from '../src/shocks/interrupted';

/**
 * A company each kind of line named fails while the line is at work (D4): the line takes on nothing new until a
 * successor is there, and what it owes goes on. Each opens as its own worked example opens it, on that example's
 * engine, whose figures are the shipped ones: only the odds of a failure are moved, here and in no other file.
 */
const { suppliers } = bankConfig.shocks as { suppliers: { annual: number } };
suppliers.annual = 0;
type Engine = ReturnType<typeof createEngine>;
interface Case {
  readonly open: () => Promise<{ readonly s: GameState; readonly engine: Engine }>;
  readonly company: string;
  /** What the desk's last month took on, and what it still does for those it has. */
  readonly fresh: (s: GameState) => number;
  readonly served: (s: GameState) => number;
}
const service = (s: GameState) => s.entityBooks?.services?.desks[0]?.history.at(-1);
const CASES: Readonly<Record<string, Case>> = {
  equipment: {
    open: async () => {
      const m = await import('../bin/equipment');
      const s = m.openLease();
      // Until it has leases of its own.
      for (let i = 0; i < 12; i++) m.play(s);
      return { s, engine: m.engine };
    },
    company: 'dealer',
    fresh: (s) => s.entityBooks?.leases?.[0]?.history.at(-1)?.capacity ?? NaN,
    // The leases it has go on paying their rent.
    served: (s) => s.entityBooks?.leases?.[0]?.history.at(-1)?.rents ?? NaN,
  },
  agency: {
    open: async () => ({ s: (await import('../bin/agency')).openAgency(), engine: (await import('../bin/treasury')).engine }),
    company: 'first',
    fresh: (s) => service(s)?.won ?? NaN,
    served: (s) => service(s)?.agency?.premium ?? NaN,
  },
  'agency, by the carrier that takes a part of what it places': {
    open: async () => {
      const m = await import('../bin/agency');
      return { s: m.openAgency({ ...m.mandate, alternate: { carrier: 'second', share: 0.25, end: 170 } }), engine: (await import('../bin/treasury')).engine };
    },
    company: 'second',
    fresh: (s) => service(s)?.won ?? NaN,
    served: (s) => service(s)?.agency?.premium ?? NaN,
  },
  cards: {
    open: async () => ({ s: (await import('../bin/cards')).launchCards(), engine: (await import('../bin/treasury')).engine }),
    company: 'issuer',
    fresh: (s) => service(s)?.won ?? NaN,
    served: (s) => service(s)?.stock ?? NaN,
  },
  servicing: {
    open: async () => {
      const m = await import('../bin/servicing');
      return { s: m.funded(false, true), engine: m.engine };
    },
    company: 'operator',
    fresh: (s) => s.entityBooks?.servicing?.[0]?.history.at(-1)?.room ?? NaN,
    served: (s) => s.entityBooks?.servicing?.[0]?.history.at(-1)?.fees ?? NaN,
  },
};
it.each(Object.keys(CASES))('%s', async (name) => {
  const { open, company, fresh, served } = CASES[name] as Case;
  const { s, engine } = await open();
  const play = (x: GameState) => engine.advance(x, { target: { months: 1 }, stopOn: [] });
  const line = () => need(s.businesses.cases.find((item) => companiesOf(s, item, s.meta.monthIndex).includes(company)));
  const { id } = line();
  const month = failing(s, suppliers, company, play, true);
  const until = s.shocks?.suppliers?.find((row) => row.name === company)?.until ?? 0;
  expect(until).toBeGreaterThan(month + 1);
  // The save proves the failure by the draw that made it.
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  suppliers.annual = 0;
  while (s.meta.monthIndex < until) {
    expect(interrupted(s, id)).toBe(true);
    play(s);
    expect(fresh(s), 'takes on nothing').toBe(0);
    expect(served(s), 'goes on with what it has').toBeGreaterThan(0);
  }
  expect(interrupted(s, id)).toBe(false);
  for (let i = 0; i < 3; i++) play(s);
  expect(line().status).toBe('effective');
  expect(fresh(s), 'takes up its work again').toBeGreaterThan(0);
}, 90_000);

it('a line whose own rules ask for a restart is suspended at the close of the month of the failure, refused one while the company is down, and may have it when it is not', async () => {
  const m = await import('../bin/ndfi');
  const s = m.opening();
  const { engine, play } = m;
  const status = () => s.businesses.cases[0]?.status;
  expect(status()).toBe('effective');
  failing(s, suppliers, 'Core provider 1', (x) => play(x));
  const until = need(s.shocks?.suppliers?.[0]).until;
  const restart = () => engine.submitDecisions(s, { business: { id: 1, month: s.meta.monthIndex, action: 'restart' } }).ok;
  while (s.meta.monthIndex < until) {
    expect(status()).toBe('suspended');
    expect(restart()).toBe(false);
    play(s);
  }
  expect(restart()).toBe(true);
  play(s);
  expect(status()).toBe('effective');
}, 60_000);

/** Every other desk with a rule of its own for a stop: what it may take on, or took on, in a month with the core's provider down, beside the same month without. */
interface Desk {
  readonly open: () => Promise<{ readonly s: GameState; readonly engine: Engine }>;
  readonly takes: (s: GameState) => number | undefined;
  /** What it takes on while stopped, of what it would have: nothing, but where its own rule says otherwise. */
  readonly left?: number;
  /** Whether it handles what it has: a merchant line's processing itself stands still. */
  readonly works?: (s: GameState) => boolean | undefined;
  /** Whether its own rules then ask for a restart. */
  readonly restart: boolean;
}
const books = (s: GameState) => need(s.entityBooks);
const treasury = async () => (await import('../bin/treasury')).engine;
const DESKS: Readonly<Record<string, Desk>> = {
  mortgage: { open: async () => { const m = await import('../bin/servicing'); const s = m.funded(); m.play(s, 3); return { s, engine: m.engine }; }, takes: (s) => s.mortgages?.[0]?.history.at(-1)?.capacity, restart: false },
  sba: { open: async () => { const m = await import('../bin/sba'); const s = m.launch(); m.play(s, 3); return { s, engine: m.engine }; }, takes: (s) => books(s).sba?.[0]?.history.at(-1)?.files, restart: false },
  swaps: { open: async () => { const m = await import('../bin/customer-derivatives'); const s = m.openDesk(); m.play(s, 3); return { s, engine: m.engine }; }, takes: (s) => books(s).swaps?.[0]?.history.at(-1)?.capacity, restart: true },
  securitization: { open: async () => { const m = await import('../bin/customer-derivatives'); const s = (await import('../bin/securitization')).openDesk(); m.play(s, 3); return { s, engine: m.engine }; }, takes: (s) => books(s).trusts?.[0]?.history.at(-1)?.capacity, restart: true },
  underwriters: { open: async () => { const b = (await import('../bin/capital-markets')).bench(); return { s: b.working(), engine: b.engine }; }, takes: (s) => books(s).underwriters?.[0]?.history.at(-1)?.evidence.slots, restart: true },
  insurer: { open: async () => { const b = (await import('../bin/insurer-market')).marketBench(); const s = b.writer(); b.play(s, 8); return { s, engine: b.engine }; }, takes: (s) => books(s).insurers?.[0]?.history.at(-1)?.work?.won, restart: true },
  'title company': { open: async () => { const m = await import('../bin/title-company'); const b = m.busyBench(); return { s: b.start(m.sells, undefined, 8), engine: b.engine }; }, takes: (s) => books(s).titleCompanies?.[0]?.history.at(-1)?.stock, restart: true },
  community: { open: async () => { const b = (await import('../bin/community')).bench(); return { s: b.working(), engine: b.engine }; }, takes: (s) => books(s).communities?.[0]?.history.at(-1)?.evidence.slots, restart: true },
  syndications: { open: async () => { const m = await import('../bin/syndications'); const s = m.openDesk(); m.play(s, 8); return { s, engine: m.engine }; }, takes: (s) => books(s).syndications?.[0]?.history.at(-1)?.fee, restart: true },
  trust: { open: async () => { const s = (await import('../bin/trust')).openTrust(); const engine = await treasury(); engine.advance(s, { target: { months: 3 }, stopOn: [] }); return { s, engine }; }, takes: (s) => service(s)?.won, restart: false },
  wealth: { open: async () => { const s = (await import('../bin/wealth')).openWealth(); const engine = await treasury(); engine.advance(s, { target: { months: 3 }, stopOn: [] }); return { s, engine }; }, takes: (s) => service(s)?.won, restart: false },
  // Its rule for an outage: half of what it can handle.
  treasury: { open: async () => { const m = await import('../bin/treasury'); return { s: m.launch(), engine: m.engine }; }, takes: (s) => service(s)?.limit, left: 0.5, restart: false },
  merchant: { open: async () => { const m = await import('../bin/ndfi'); const s = (await import('../bin/merchant')).install('own'); m.play(s, 3); return { s, engine: m.engine }; }, takes: (s) => service(s)?.won, works: (s) => service(s)?.operational, restart: true },
};
const CORE = 'Core provider 1';
/** A failure as it stands in the record, of any month: read by the lines as one drawn, and in no save. */
const failed = (s: GameState, month: number, until: number) => {
  s.shocks = { struck: [], suppliers: [{ name: CORE, month, until, cost: 0 }] };
};
describe('a desk takes on nothing in a month its supplier is down', () => {
  it.each(Object.keys(DESKS))('%s', async (name) => {
    const { open, takes, left = 0, works, restart } = DESKS[name] as Desk;
    const { s, engine } = await open();
    const twin = structuredClone(s);
    const now = s.meta.monthIndex;
    failed(s, now - 1, now + 1);
    // As the month opens the player is told so already.
    const told = [s, twin].map((x) => engine.businesses(x).cases.map((item) => item.constraints.operational));
    for (const x of [s, twin]) engine.advance(x, { target: { months: 1 }, stopOn: [] });
    if (restart && !works) {
      const at = s.businesses.cases.findIndex((item) => item.status === 'suspended');
      expect(told.map((list) => list[at])).toEqual([false, true]);
    }
    expect(need(takes(twin))).toBeGreaterThan(0);
    expect(takes(s)).toBe(left * need(takes(twin)));
    if (works) expect([works(s), works(twin)]).toEqual([false, true]);
    expect(s.businesses.cases.some((item) => item.status === 'suspended')).toBe(restart);
    expect(twin.businesses.cases.some((item) => item.status === 'suspended')).toBe(false);
  }, 60_000);
});

/** Lines that the month's checks themselves suspend. */
const SUSPENDED: Readonly<Record<string, () => Promise<{ readonly s: GameState; readonly engine: Engine }>>> = {
  merchant: need(DESKS['merchant']).open,
  'sponsor bank': async () => ({ s: (await import('../bin/baas')).opening(), engine: (await import('../bin/ndfi')).engine }),
  'fund finance': async () => { const m = await import('../bin/ndfi'); return { s: m.opening(), engine: m.engine }; },
  'asset-based': async () => { const m = await import('../bin/abl'); return { s: m.opening(), engine: m.engine }; },
  warehouse: async () => { const m = await import('../bin/warehouse'); return { s: m.opening(), engine: m.engine }; },
};
describe('a line that asks for a restart works in the month of the failure, is suspended at its close, and once more only', () => {
  it.each(Object.keys(SUSPENDED).flatMap((name) => (['a supplier', 'the head office'] as const).map((what) => [name, what] as const)))('%s, by %s', async (name, what) => {
    const { s, engine } = await need(SUSPENDED[name])();
    const play = (x: GameState) => engine.advance(x, { target: { months: 1 }, stopOn: [] });
    for (let i = 0; i < 2; i++) play(s);
    const twin = structuredClone(s);
    const now = s.meta.monthIndex;
    const status = () => s.businesses.cases[0]?.status;
    expect(status()).toBe('effective');
    if (what === 'a supplier') failed(s, now, now + 2);
    else s.shocks = { struck: [], headOffice: [{ month: now, until: now + 2 }] };
    play(s);
    play(twin);
    const [mine, theirs] = [need(service(s)), need(service(twin))];
    expect([mine.authority, mine.operational, mine.revenue, mine.won]).toEqual([theirs.authority, theirs.operational, theirs.revenue, theirs.won]);
    expect(mine.authority).toBe(true);
    expect(status()).toBe('suspended');
    expect(twin.businesses.cases[0]?.status).toBe('effective');
    const restart = () => engine.submitDecisions(s, { business: { id: 1, month: s.meta.monthIndex, action: 'restart' } }).ok;
    expect(restart()).toBe(false);
    play(s);
    // One month down, and at its close there is nothing left to suspend it for.
    expect(interrupted(s, 1)).toBe(false);
    if (name !== 'merchant') {
      expect(restart()).toBe(true);
      play(s);
      expect(status()).toBe('effective');
    }
  }, 60_000);
});

describe('a desk that is suspended for it does nothing itself either while the company is down', () => {
  const four: Readonly<Record<string, () => Promise<{ readonly s: GameState; readonly engine: Engine }>>> = {
    'sponsor bank': need(SUSPENDED['sponsor bank']),
    'fund finance': need(SUSPENDED['fund finance']),
    'asset-based': need(SUSPENDED['asset-based']),
    warehouse: need(SUSPENDED['warehouse']),
    correspondent: async () => { const m = await import('../bin/correspondent'); return { s: m.opening(), engine: m.engine }; },
  };
  it.each(Object.keys(four))('%s', async (name) => {
    const { s, engine } = await need(four[name])();
    for (let i = 0; i < 6; i++) engine.advance(s, { target: { months: 1 }, stopOn: [] });
    const twin = structuredClone(s);
    const now = s.meta.monthIndex;
    failed(s, now - 1, now + 1);
    for (const x of [s, twin]) engine.advance(x, { target: { months: 1 }, stopOn: [] });
    const [mine, theirs] = [need(service(s)), need(service(twin))];
    expect(theirs.limit).toBeGreaterThan(0);
    expect(theirs.operational).toBe(true);
    // A sponsor bank's people go on; its programs' payments wait.
    if (name === 'sponsor bank') expect([need(mine.program).input.interrupted, need(theirs.program).input.interrupted]).toEqual([true, false]);
    else expect([mine.limit, mine.operational]).toEqual([0, false]);
  }, 60_000);
});

/** Its own incidents stop a line as a company it relies on does (STATUS item 104): each does what it has, takes nothing new, and takes up its work again by itself. */
describe('an incident of the bank’s own stops, for the month after it,', () => {
  type Row = { readonly reason: string; readonly capacity?: number; readonly room?: number } | undefined;
  const office = async () => { const m = await import('../bin/servicing'); return { s: m.funded(), engine: m.engine }; };
  const LINES: Readonly<Record<string, readonly [open: () => Promise<{ readonly s: GameState; readonly engine: Engine }>, row: (s: GameState) => Row, line: string]>> = {
    'mortgage banking': [office, (s) => s.mortgages?.[0]?.history.at(-1), 'mortgage'],
    servicing: [office, (s) => s.entityBooks?.servicing?.[0]?.history.at(-1), 'servicing'],
    'loans the SBA guarantees': [async () => { const m = await import('../bin/sba'); return { s: m.launch(), engine: m.engine }; }, (s) => s.entityBooks?.sba?.[0]?.history.at(-1), 'sba'],
    'a processor of the group': [async () => { const { companyBench, lineOf } = await import('../bin/company-lines'), b = companyBench(), s = b.opening(), [id = 0] = b.authorize(s, lineOf('processing')); b.form(s, id); b.open(s, id); return { s, engine: b.engine }; },
      (s) => s.entityBooks?.dataServices?.[0]?.history.at(-1)?.input, 'processing'],
  };
  it.each(Object.keys(LINES))('%s', async (name) => {
    const [open, row, line] = need(LINES[name]), { s, engine } = await open(), play = (x: GameState) => engine.advance(x, { target: { months: 1 }, stopOn: [] });
    for (let i = 0; i < 8; i++) play(s);
    s.incidents.tail = 0;
    const item = (x: GameState) => need(engine.businesses(x).cases.find((one) => one.terms.line === line)), twin = structuredClone(s);
    s.incidents.tail = 1;
    // What the page tells of the month to come is what the month then does.
    expect(item(s).standing.interrupted).toBe(true);
    const packet = engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 });
    expect(packet).toEqual(engine.forecast(s, { months: 2 }));
    for (const x of [s, twin]) play(x);
    expect(need(row(s)).reason).toBe('Service interruption');
    expect(need(row(twin)).reason).not.toBe('Service interruption');
    if (line === 'mortgage') expect(need(row(s)).capacity).toBe(0);
    if (line === 'servicing') expect(need(row(s)).room).toBe(0);
    const [note] = s.changes.filter((change) => change.control.startsWith(`business.${line}`) && String(change.to).includes('Service interruption'));
    expect(note, 'told in the change list').toBeDefined();
    expect(item(s).standing.interrupted).toBe(false);
    // Beside the same game without it, a month later nothing holds it any more.
    engine.load(engine.save(s));
    play(s);
    expect(item(s).status).toBe('effective');
    expect(need(row(s)).reason).not.toBe('Service interruption');
  }, 60_000);
});
