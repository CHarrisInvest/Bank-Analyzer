import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bankConfig, COMPLIANCE_PROGRAMS, type BusinessCase, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import * as processing from '../bin/data-services';
import { need } from '../bin/insurer-market';
import { failing as failNext, noneFailing, shockBench } from '../bin/shocks';
import { createEngine, type GameState } from '../src/index';
import { setup } from '../bin/servicing';
import { consensusPath } from '../src/macro/outlook';
import { companiesOf, ON_NOBODY, OWN_DRAW, platformProvider, register, reliance } from '../src/shocks/companies';
import { interrupted } from '../src/shocks/interrupted';
import { failing } from '../src/shocks/suppliers';

const { profiles } = bankConfig.authority;
const CORE = platformProvider('core');
const partner = (counterparty: string, setupCents = 8_000_000) => ({ mode: 'partner', counterparty, bankShare: 0.4, setupCents }) as const;
const own = { mode: 'build', producers: 1, platformCents: 1_000_000, rampMonths: 2 } as const;
/** A line of the books by its signed terms alone. */
const line = (id: number, terms: object, status = 'effective') => ({ id, terms, status }) as unknown as BusinessCase;
/** A game of these lines, each opened but those told not to be. */
const withLines = (s: GameState, ...cases: BusinessCase[]): GameState => ({ ...s, businesses: { ...s.businesses, cases }, entityBooks: { ...s.entityBooks, sba: cases.map(({ id }) => ({ id, paid: 0 })) } as unknown as NonNullable<GameState['entityBooks']> });

it('no line asks for the bank’s own incidents by itself: each asks the one question that knows of shocks too', () => {
  const dir = join(import.meta.dirname, '../src/businesses');
  const files = readdirSync(dir).filter((file) => file.endsWith('.ts'));
  expect(files.filter((file) => /incidents\??\.tail/.test(readFileSync(join(dir, file), 'utf8')))).toEqual([]);
  expect(files.filter((file) => /\b(interrupted|stopped)\(/.test(readFileSync(join(dir, file), 'utf8'))).length).toBeGreaterThan(24);
});

describe('who relies on whom (D1)', () => {
  it('says of every line of the catalog how it may come to rely on an outside company, or that it cannot', () => {
    for (const { id, modes } of profiles) {
      const how = reliance(bankConfig, id);
      expect(how, id).toBeDefined();
      if (how === 'nobody') expect(modes, id).not.toContain('partner');
      // A partner's route names its company whatever the line, unless the line draws that failure itself.
      expect(companiesOf(withLines({ businesses: {} } as GameState), { terms: { line: id, route: partner('Outside company 1') } as BusinessTerms }, 1), id).toEqual(how === 'ownDraw' ? [] : ['Outside company 1']);
      expect(companiesOf(withLines({ businesses: {} } as GameState), { terms: { line: id, route: own } as BusinessTerms }, 1), id).toEqual([]);
    }
    for (const id of [...Object.keys(ON_NOBODY), ...Object.keys(OWN_DRAW)]) expect(profiles.some((p) => p.id === id), id).toBe(true);
  });
  it('counts a carrier of an agency while its appointment stands', () => {
    const none = withLines({ businesses: {} } as GameState);
    const terms = { line: 'agency', route: own, agency: { carrier: 'a', appointmentEnd: 5, alternate: { carrier: 'b', share: 0.25, end: 8 } } } as unknown as BusinessTerms;
    expect([4, 5, 7, 8].map((month) => companiesOf(none, { terms }, month))).toEqual([['a', 'b'], ['b'], ['b'], []]);
  });
  it('reads each company a line’s own terms name, once, and leaves out the insurer of the bank’s own group', () => {
    const none = withLines({ businesses: {} } as GameState);
    const named: readonly [string, object, string[]][] = [
      ['agentCards', { cards: { issuer: 'a' } }, ['a']],
      ['ownCards', { issuing: { processor: 'a' } }, ['a']],
      ['equipment', { lease: { vendor: { name: 'a' } } }, ['a']],
      ['leasing', { lease: { vendor: { name: 'a' } } }, ['a']],
      ['leasingCompany', { lease: { vendor: { name: 'a' } } }, ['a']],
      ['brokerDealer', { wealth: { dealer: { clearing: 'a' } } }, ['a']],
      ...['protection', 'limitedAgency', 'agency', 'localAgency'].map((id): [string, object, string[]] => [id, { agency: { carrier: 'a', appointmentEnd: 9, alternate: { carrier: 'b', share: 0.25, end: 9 } } }, ['a', 'b']]),
      ...['securitization', 'securitizationOffice'].map((id): [string, object, string[]] => [id, { arranger: { trustee: 'a', servicer: 'b', rater: 'c' } }, ['a', 'b', 'c']]),
      ...['muniDealer', 'muniDealerCompany', 'investmentBank'].map((id): [string, object, string[]] => [id, { underwriter: { clearing: 'a' } }, ['a']]),
      ...['communityDesk', 'cdc', 'cdcCompany'].map((id): [string, object, string[]] => [id, { community: { source: 'a' } }, ['a']]),
      ['title', { titleCompany: { insurer: 'a' } }, ['a']],
      ['processing', { dataServices: { licensor: 'a' } }, ['a']],
    ];
    for (const [id, terms, names] of named) {
      expect(companiesOf(none, { terms: { line: id, route: own, ...terms } as BusinessTerms }, 1), id).toEqual(names);
      expect(companiesOf(none, { terms: { line: id, route: partner('a'), ...terms } as BusinessTerms }, 1), id).toEqual(names);
    }
    // Every line said to name somebody in its own terms is above.
    expect(profiles.filter((p) => reliance(bankConfig, p.id) === 'named').map((p) => p.id).sort()).toEqual(named.map(([id]) => id).sort());
    // 2026-12-25, Stage 34 (U4): a swap line draws its dealer's failure itself, so only a partner who runs it is left. Until then the dealer was here too, and could fail twice.
    for (const id of ['customerSwaps', 'swapOffice']) for (const [counterparty, names] of [['lead', ['lead']], ['a', []]] as const) expect(companiesOf(none, { terms: { line: id, route: partner(counterparty), swap: { dealer: 'a' } } as unknown as BusinessTerms }, 1), id).toEqual(names);
    const group = withLines(none, line(1, { line: 'insurer', route: own, insurer: { company: 'a' } }));
    expect(companiesOf(group, { terms: { line: 'agency', route: own, agency: { carrier: 'a', appointmentEnd: 9 } } as unknown as BusinessTerms }, 1)).toEqual([]);
  });
});

describe('one failure (D2)', () => {
  const b = shockBench(noneFailing());
  const s = b.play(b.open(), 1);
  const three = withLines(s,
    line(1, { line: 'trust', route: partner('Shared') }), line(2, { line: 'agentCards', route: partner('Shared', 4_000_000), cards: { issuer: 'Issuer' } }), line(3, { line: 'equipment', route: own }),
    line(4, { line: 'sba', route: partner('Shared') }, 'cancelled'), line(5, { line: 'merchant', route: partner('Shared') }));
  const always = { ...b.engine.catalog, config: { ...b.engine.catalog.config, shocks: { ...bankConfig.shocks, suppliers: { ...bankConfig.shocks.suppliers, annual: 0.05 } } } };
  /** The draw of one name comes up; everybody else's does not. */
  const only = (name: string) => {
    const entity = need(new Map(register(three, 1).map((r) => [r.name, r])).get(name));
    let at = 0;
    const order = register(three, 1).map((r) => r.name);
    return failing(always, three, 1, () => ({ uniform: () => (order[Math.floor(at++ / 2)] === entity.name ? 0 : 0.999) }) as never);
  };
  it('is one row and one cost for a company three lines share, and stops those lines and no other', () => {
    expect(register(three, 1).map(({ name, platform, lines }) => [name, platform, lines])).toEqual([[CORE, 'core', []], [platformProvider('digital'), 'digital', []], [platformProvider('origination'), 'origination', []], ['Shared', null, [1, 2]], ['Issuer', null, [2]]]);
    const rows = only('Shared');
    // A quarter of what the two lines paid to open with it.
    expect(rows).toEqual([{ name: 'Shared', month: 1, until: 3, cost: 3_000_000 }]);
    const at = (month: number) => ({ ...three, meta: { ...three.meta, monthIndex: month }, shocks: { struck: [], suppliers: rows } }) as unknown as GameState;
    expect([1, 2, 3, 4, 5].map((id) => interrupted(at(2), id))).toEqual([true, true, false, true, false]);
    // Not in the month it fails, and no longer once a successor is there.
    expect([1, 2, 3].map((id) => [interrupted(at(1), id), interrupted(at(3), id)])).toEqual([[false, false], [false, false], [false, false]]);
  });
  it('of a company one line names stops that line; of the core’s provider, every line; of the others, none', () => {
    const stopsOf = (name: string) => {
      const state = { ...three, meta: { ...three.meta, monthIndex: 2 }, shocks: { struck: [], suppliers: only(name) } } as unknown as GameState;
      return [1, 2, 3, 5].filter((id) => interrupted(state, id));
    };
    expect(stopsOf('Issuer')).toEqual([2]);
    expect(stopsOf(CORE)).toEqual([1, 2, 3, 5]);
    expect(stopsOf(platformProvider('digital'))).toEqual([]);
    expect(stopsOf(platformProvider('origination'))).toEqual([]);
  });
  it('costs a company named for nothing at least its least, and the bank nothing where only an affiliate names it', () => {
    const affiliate = withLines(s, line(1, { line: 'settlement', route: partner('Shared') }));
    const rows = failing(always, affiliate, 1, () => ({ uniform: () => 0 }) as never);
    expect(need(rows.find((row) => row.name === 'Shared')).cost).toBe(0);
    expect(need(only('Issuer')[0]).cost / 1e6).toBeCloseTo(1, 1);
  });
  it('in a game is one loss, one outage to customers and one mark against third-party risk, beside the same game without it', () => {
    const { suppliers, ...bench } = { ...noneFailing(), b: null };
    const g = shockBench(bench);
    const hit = g.play(g.open(), 3);
    const twinOf = (state: GameState) => structuredClone(state);
    let twin = twinOf(hit);
    const month = failNext(hit, suppliers, platformProvider('digital'), (x) => {
      twin = twinOf(x);
      g.play(x);
    });
    g.play(twin);
    const row = need(hit.shocks?.suppliers?.[0]);
    expect(hit.shocks?.suppliers).toHaveLength(1);
    expect(twin.shocks).toBeUndefined();
    expect(row).toMatchObject({ name: platformProvider('digital'), month });
    const losses = (x: GameState) => x.bank.ledger.journal.filter((e) => e.period === month && e.source === 'operations.suppliers');
    expect(losses(hit)).toHaveLength(1);
    expect(losses(twin)).toHaveLength(0);
    const spent = (x: GameState) => x.incidents.year.reduce((n, v) => n + v, 0);
    expect(spent(hit) - spent(twin)).toBe(row.cost);
    // Three months of what the platform costs, by the month before, and $10,000 at the least.
    expect(row.cost).toBeGreaterThanOrEqual(1_000_000);
    expect(row.cost).toBeLessThan(5_000_000);
    const third = COMPLIANCE_PROGRAMS.indexOf('thirdParty');
    hit.incidents.hits.forEach((n, i) => expect(n - need(twin.incidents.hits[i])).toBe(i === third ? 1 : 0));
    expect(hit.incidents.tail).toBe(twin.incidents.tail);
    expect(hit.alerts.filter((a) => a.kind === 'supplierFailed')).toEqual([{ kind: 'supplierFailed', severity: 'red', month, policy: row.name, amount: row.cost, ratio: row.until - month - 1 }]);
    // Customers mind it that once: the gap to the twin only narrows after.
    const gap = () => Math.max(...Array.from(twin.satisfaction.score).map((v, i) => v - need(hit.satisfaction.score[i])));
    const first = gap();
    expect(first).toBeGreaterThan(1);
    expect(first).toBeLessThanOrEqual(bankConfig.incidents.kinds.outage.satisfaction.retail);
    for (let i = 0; i < 4; i++) {
      const before = gap();
      g.play(hit);
      g.play(twin);
      expect(gap()).toBeLessThan(before);
    }
    expect(losses(hit)).toHaveLength(1);
    expect(hit.shocks).toBeUndefined();
  }, 60_000);
});

describe('what stands of a failure (F2, F5, G2)', () => {
  const { config, suppliers } = noneFailing();
  const b = shockBench({ config });
  const { engine } = b;
  it('is in a save, and a row that no draw made is refused, as is one left out, changed, or kept past its end', () => {
    const s = b.play(b.open(), 3);
    const month = failNext(s, suppliers, CORE, b.play, true);
    const row = need(s.shocks?.suppliers?.[0]);
    expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
    engine.loadForecast(engine.forecastPacket(s));
    const refused = (rows: unknown, more: object = {}) => {
      const x = { ...s, shocks: { struck: [], ...(rows === undefined ? {} : { suppliers: rows }), ...more } } as unknown as GameState;
      expect(() => engine.load(engine.save(x)), JSON.stringify([rows, more])).toThrow(/save/);
    };
    for (const change of [{ name: 'Core provider 2' }, { name: platformProvider('digital') }, { name: '' }, { until: row.until + 1 }, { until: month + 1 }, { cost: row.cost + 1 }, { cost: -1 }, { month: month - 1 }, { month: month + 1 }, { more: 1 }]) refused([{ ...row, ...change }]);
    refused([]);
    refused([row, row]);
    refused(undefined);
    refused([row], { headOffice: [{ month, until: month + 2 }] });
    refused([row], { headOffice: [] });
    const gone = { ...s } as GameState;
    delete gone.shocks;
    expect(() => engine.load(engine.save(gone))).toThrow('outside companies');
    suppliers.annual = 0;
  }, 60_000);
  it('goes on in a projection, which draws no other, and in a worker’s copy of it', () => {
    const s = b.play(b.open(), 3);
    failNext(s, suppliers, CORE, b.play, true);
    const row = need(s.shocks?.suppliers?.[0]);
    const before = engine.hash(s);
    const quiet = engine.forecast(s, { months: 8 });
    suppliers.annual = 0.99;
    expect(engine.forecast(s, { months: 8 })).toEqual(quiet);
    expect(engine.hash(s)).toBe(before);
    suppliers.annual = 0;
    // Nor where rates stand still and there is no economy to follow, though such a game has its suppliers too.
    const still = createEngine(config, { checkInvariants: true });
    const x = still.newGame(setup);
    const calm = still.forecast(x, { months: 8 });
    suppliers.annual = 0.99;
    expect(still.forecast(x, { months: 8 })).toEqual(calm);
    still.advance(x, { target: { months: 3 }, stopOn: [] });
    expect(x.shocks?.suppliers?.length).toBeGreaterThan(0);
    suppliers.annual = 0;
    // On a given economy no company fails either; one that is down comes back when it is due.
    const driven = b.play(b.open(), 3);
    driven.shocks = { struck: [], suppliers: [{ ...row, month: 2, until: 5 }] };
    suppliers.annual = 0.99;
    engine.playAlong(driven, consensusPath(need(driven.macro).outlook), 3);
    expect(driven.shocks?.suppliers).toBeUndefined();
    expect(driven.alerts.some((a) => a.kind === 'supplierFailed')).toBe(false);
    suppliers.annual = 0;
  }, 60_000);
  it('is nothing at all where the config draws none, to the last bit, whatever the odds', () => {
    const at = (drawn: boolean, annual: number) => shockBench({ config: { ...bankConfig, shocks: { ...bankConfig.shocks, suppliers: { ...bankConfig.shocks.suppliers, drawn, annual } } } });
    const [off, none] = [at(false, 0.99), at(true, 0)];
    expect(off.engine.hash(off.play(off.open(), 14))).toBe(none.engine.hash(none.play(none.open(), 14)));
  }, 60_000);
  it('moves nobody else’s draw: a new line’s company is drawn beside the others', () => {
    const s = b.play(b.open(), 1);
    const seen = (state: GameState) => {
      const entities: number[] = [];
      failing(engine.catalog, state, 1, (entity) => {
        entities.push(entity);
        return { uniform: () => 0.5 } as never;
      });
      return entities;
    };
    const plain = seen(s);
    const more = seen(withLines(s, line(1, { line: 'trust', route: partner('Shared') })));
    expect(more.slice(0, plain.length)).toEqual(plain);
    expect(more).toHaveLength(plain.length + 1);
    // Above every number the stream gives to anything else, and each its own.
    expect(Math.min(...more)).toBeGreaterThanOrEqual(2 ** 31);
    expect(new Set(more).size).toBe(more.length);
  });
  it('is told by the engine: who relies on whom, and until when a company is down', () => {
    const s = b.play(b.open(), 3);
    expect(engine.shocks(s).suppliers).toEqual((['core', 'digital', 'origination'] as const).map((platform) => ({ name: platformProvider(platform), platform, lines: [], back: null })));
    failNext(s, suppliers, CORE, b.play);
    expect(need(engine.shocks(s).suppliers[0]).back).toBe(need(s.shocks?.suppliers?.[0]).until);
  });
});

describe('the processor on the bank’s platforms (D3)', () => {
  it('is down once when a platform it shares fails, credits its clients by their own contracts, and is not when one it does not share does', () => {
    const { config, suppliers } = noneFailing(processing.QUIET);
    const b = processing.bench(config, false);
    const s = b.working();
    b.send(s, { signs: processing.ask(s, { accounts: 5300 }, { accounts: 2000 }).map(processing.paper) });
    b.play(s, 8);
    const hours = () => processing.last(s).book && processing.last(s);
    expect(hours().accounts).toBeGreaterThan(0);
    expect(hours().credit).toBe(0);
    failNext(s, suppliers, platformProvider('digital'), b.play);
    const down = hours();
    expect(down.credit).toBeGreaterThan(0);
    expect(need(down.input.draws).outage[0]).toBe(0);
    // Its own loss is in its own books: the bank's month has the platform's and no other.
    expect(s.shocks?.suppliers?.map((row) => row.name)).toEqual([platformProvider('digital')]);
    b.play(s);
    expect(hours().credit).toBe(0);
    // The core's failure stops it from the month after: nobody new, and those it has are served.
    failNext(s, suppliers, CORE, b.play);
    expect(hours().credit).toBeGreaterThan(0);
    b.play(s);
    expect(hours().input.reason).toBe('Supplier down or head office shut');
    expect(hours().gross).toBeGreaterThan(0);
    while (s.shocks?.suppliers?.length) b.play(s);
    expect(hours().input.reason).not.toBe('Supplier down or head office shut');
    // One it has no part in costs its clients nothing.
    failNext(s, suppliers, platformProvider('origination'), b.play);
    expect(hours().hours).toBe(0);
    expect(hours().credit).toBe(0);
  }, 90_000);
});
