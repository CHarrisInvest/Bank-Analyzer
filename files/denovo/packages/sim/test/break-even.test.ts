import { bankConfig, businessCatalogUi, insurerLine } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { BreakEvenRow, createEngine, GameState } from '../src/index';
import { studyCommunity } from '../src/businesses/community-economics';
import { lineStudies, MEASURES } from '../src/businesses/line-studies';
import { profile } from '../src/businesses/powers';
import { companyBench, lineOf, LINES, need } from '../bin/company-lines';
import { ADDONS, DESKS, SAME, withAddons } from '../bin/every-line';
import { stormAssets } from '../bin/insurer-market';

/** How far each business at work is from covering its costs: one row for every line there is, from its family's own study (Stage 35, D2). */
type Engine = ReturnType<typeof createEngine>;
interface Open { readonly s: GameState; readonly engine: Engine }
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const strong = b.opening();
const copy = (s: GameState) => structuredClone(s);
const play = ({ s, engine }: Open, months: number) => engine.advance(s, { target: { months }, stopOn: [] });
/** Every line as its worked example has it, or on the bench of the group's companies. */
const AT_WORK: Readonly<Record<string, () => Promise<Open>>> = {
  ...(DESKS as unknown as Record<string, () => Promise<Open>>),
  ...Object.fromEntries(LINES.map(({ id: line }) => [line, () => {
    const s = copy(strong), [id = 0] = b.authorize(s, lineOf(line));
    b.form(s, id);
    b.open(s, id);
    return Promise.resolve({ s, engine: b.engine });
  }])),
};
const seen = new Map<string, BreakEvenRow[]>();
const keep = (rows: readonly BreakEvenRow[]) => {
  for (const row of rows) seen.set(row.line, [...(seen.get(row.line) ?? []), row]);
};
/** What holds of every row, whatever its family. */
function holds(row: BreakEvenRow) {
  const told = `${row.line} ${JSON.stringify(row)}`, { now, at, distance, most, measure } = row;
  if (row.why === 'early' || row.why === 'closing' || row.why === 'unknown') {
    expect([row.measure, now, at, distance, most, row.reached], told).toEqual([null, null, null, null, null, false]);
    return;
  }
  expect(MEASURES, told).toContain(measure);
  const { count, money } = need(businessCatalogUi.measures[need(measure)]) as { count?: string; money?: string }, volume = need(now);
  // It is counted in what the catalog counts its line in, and each part of the figure that has a word is there.
  if (count) expect(volume.count, told).toEqual(expect.any(Number));
  if (money) expect(volume.cents, told).toEqual(expect.any(Number));
  const unit = count ? ('count' as const) : ('cents' as const), of = (x: typeof now) => (x === null ? null : need(x[unit]));
  // Reached, with nothing left to go; ahead, by what is between the two, and within what its people can carry; or neither, and why.
  expect([row.reached, distance !== null && of(distance) === 0], told).toEqual([row.reached, row.reached]);
  expect(row.why === null, told).toBe(row.reached || at !== null);
  if (row.reached) {
    if (at) expect(need(of(at)), told).toBeLessThanOrEqual(need(of(now)));
  } else if (at) {
    expect(need(of(at)), told).toBeGreaterThan(need(of(now)));
    expect(Math.abs(need(of(distance)) - (need(of(at)) - need(of(now)))), told).toBeLessThan(2);
    if (most) expect(need(of(at)), told).toBeLessThanOrEqual(need(of(most)));
  } else expect(distance, told).toBeNull();
}
/** The figures of the families whose view studies a business at work: the row says what that view does. */
function agrees(s: GameState, engine: Engine, row: BreakEvenRow) {
  const { mortgagePrice, servicingPrice, sbaPrice } = { mortgagePrice: bankConfig.mortgage.prices[1], servicingPrice: bankConfig.servicing.prices[1], sbaPrice: bankConfig.sba.prices[1] };
  const one = need(engine.businesses(s).cases.find((x) => x.id === row.id));
  if (row.host !== null || row.measure === null) return false;
  const last = one.desk?.history.at(-1);
  const curve = one.economics ? need(one.economics.curves.find((x) => x.price === last?.price && x.cost === 1))
    : one.mortgageQuote ? need(one.mortgageQuote.curves.find((x) => x.margin === mortgagePrice && !x.stress))
      : one.servicingQuote ? need(one.servicingQuote.curves.find((x) => x.price === servicingPrice && !x.stress))
        : one.sbaQuote ? need(one.sbaQuote.curves.find((x) => x.price === sbaPrice && !x.stress && x.share === one.sba?.history.at(-1)?.share && x.fee === one.sba.history.at(-1)?.fee) ?? one.sbaQuote.curves.find((x) => x.price === sbaPrice && !x.stress))
          : one.equipment ? need(need(one.equipment.methods.find((x) => x.method === s.management.method)).curves.find((x) => x.price === 'standard' && !x.stress)) : null;
  if (!curve) return false;
  const { distance } = curve;
  expect(row.reached, row.line).toBe(distance !== null && distance <= 0);
  if (!row.reached && row.at) expect(need(row.distance).count, row.line).toBeCloseTo(need(distance), 6);
  if (row.why === 'never') expect(distance, row.line).toBeNull();
  return true;
}

describe('every line of business, in one shape', () => {
  it('is every line of the catalog that is played: as itself, on terms another signs alike, or as part of another', () => {
    expect([...Object.keys(AT_WORK), ...Object.keys(SAME), ...Object.keys(ADDONS)].sort()).toEqual(bankConfig.authority.profiles.map((p) => p.id).sort());
  });

  it.each(Object.entries(AT_WORK))('tells where it stands before its first month, at work and once it is closing: %s', async (line, open) => {
    const { s, engine } = await open(), first = s.businesses.cases.findLast((x) => x.terms.line === line) ?? need(s.businesses.cases.at(-1));
    const before = engine.breakEvens(s);
    keep(before);
    before.forEach(holds);
    play({ s, engine }, 3);
    const hash = engine.hash(s), rows = engine.breakEvens(s);
    expect(engine.hash(s)).toBe(hash);
    keep(rows);
    // One row to a business that is not over, and none twice.
    expect(rows.map((row) => row.id)).toEqual(engine.businesses(s).cases.filter((x) => !x.standing.finished).map((x) => x.id));
    for (const row of rows) {
      holds(row);
      agrees(s, engine, row);
    }
    const row = need(rows.find((x) => x.id === first.id));
    expect(['early', 'closing', 'unknown'], JSON.stringify(row)).not.toContain(row.why);
    // The accounts of a month have it as they were closed: a business told to close has nothing more to reach.
    if (engine.submitDecisions(s, { business: { action: 'runoff', id: first.id, month: s.meta.monthIndex } }).ok) {
      play({ s, engine }, 1);
      const left = engine.breakEvens(s).find((x) => x.id === first.id);
      if (left) expect([left.why, left.now]).toEqual(['closing', null]);
    }
  }, 90_000);

  it.each(Object.entries(withAddons))('tells each service that is part of a desk beside it: %s', async (host, open) => {
    const { s, engine } = (await open()) as unknown as Open;
    play({ s, engine }, 2);
    const rows = engine.breakEvens(s), desk = need(rows.find((row) => row.line === host));
    keep(rows);
    const parts = rows.filter((row) => row.host !== null);
    expect(parts.map((row) => row.line).sort()).toEqual(Object.keys(ADDONS).filter((line) => (line === 'integratedPayables' ? false : host === 'trust' ? ADDONS[line] === 'trust' || ADDONS[line] === 'custody' : ADDONS[line] === host)).sort());
    for (const row of parts) {
      holds(row);
      expect(row.host).toBe(desk.id);
      // A trust service has the department's people and clients, and so its figure. One of the treasury desk is told by its own fees and costs.
      if (host === 'trust') expect({ ...row, id: 0, line: '', host: null }).toEqual({ ...desk, id: 0, line: '' });
      else expect([row.measure, row.common, need(row.most).count]).toEqual(['moduleCustomers', false, need(desk.most).count]);
    }
  }, 90_000);

  it('found some that pay, some that would and some that cannot', () => {
    const rows = [...seen.values()].flat();
    expect(rows.some((row) => row.reached)).toBe(true);
    expect(rows.some((row) => row.at !== null && !row.reached)).toBe(true);
    for (const why of ['early', 'empty', 'idle', 'never']) expect(rows.some((row) => row.why === why), why).toBe(true);
    // Every measure a family counts in was met, but those of what these examples do not hold.
    const kinds = new Set(rows.map((row) => row.measure));
    expect(MEASURES.filter((measure) => !kinds.has(measure))).toEqual(['communityLoans', 'communityDeposits']);
  });
});

describe('a community development desk', () => {
  it('is told by the kind of holding it has most of: loans, deposits or shares of funds, each by its own margin', async () => {
    const { s, engine } = await need(AT_WORK['communityDesk'])();
    play({ s, engine }, 1);
    const held = (book: readonly { readonly kind: string; readonly balance: number; readonly fund?: object }[]) => {
      const x = copy(s);
      need(need(x.entityBooks?.communities?.[0]).history.at(-1)).book = book as never;
      return need(engine.breakEvens(x).find((row) => row.line === 'communityDesk'));
    };
    const [none, loans, deposits] = [held([]), held([{ kind: 'loan', balance: 9_000_000 }, { kind: 'deposit', balance: 4_000_000 }]), held([{ kind: 'deposit', balance: 4_000_000 }])];
    for (const row of [none, loans, deposits]) holds(row);
    expect([none, loans, deposits].map((row) => [row.measure, need(row.now).cents])).toEqual([['communityFunds', 0], ['communityLoans', 9_000_000], ['communityDeposits', 4_000_000]]);
    expect(held([{ kind: 'lihtc', balance: 8_000_000, fund: {} }, { kind: 'loan', balance: 7_000_000 }])).toMatchObject({ measure: 'communityFunds', now: { cents: 8_000_000 } });
    // At the middle of what is offered neither loans nor deposits earn more than the money they take: no amount pays for the desk.
    const { community: q } = engine.catalog.config, middle = <T,>(xs: readonly T[]) => need(xs[Math.floor(xs.length / 2)]);
    const study = studyCommunity(engine.catalog, { assets: 1e11, shared: 0, setup: 0, rates: s.rates }, { price: middle(q.study.prices), volume: middle(q.study.volumes), partner: false, stress: false });
    expect([study.loans, study.deposits].map((one) => one.breakEven === null)).toEqual([loans, deposits].map((row) => row.why === 'never'));
  }, 60_000);
});

describe('a business at work against what was told before its launch', () => {
  // The families whose view does not study a business at work: the launch's own study is asked again.
  const AGAIN = ['customerSwaps', 'syndications', 'muniDealer', 'investmentBank', 'securitization', 'communityDesk', 'settlement', 'title', insurerLine];
  it.each(AGAIN)('is the same study: with no common costs and nothing done yet it says the same, and with its part of them no less: %s', async (line) => {
    const { s, engine } = await need(AT_WORK[line])();
    play({ s, engine }, 1);
    const at = (x: GameState) => need(engine.breakEvens(x).find((row) => row.line === line));
    const desks = [...(s.entityBooks?.swaps ?? []), ...(s.entityBooks?.syndications ?? []), ...(s.entityBooks?.underwriters ?? []), ...(s.entityBooks?.trusts ?? []), ...(s.entityBooks?.communities ?? []), ...(s.entityBooks?.titleCompanies ?? []), ...(s.entityBooks?.insurers ?? [])];
    const { terms } = need(s.businesses.cases.find((x) => x.terms.line === line)), route = { ...terms.route, ...('producers' in terms.route ? { producers: Math.max(1, need(desks[0]).seats) } : {}) };
    // Without the accounts of its last month the bank's common costs are out of it. How many change insurer is what its book has.
    const rate = s.entityBooks?.insurers?.[0]?.book?.rate, told = rate === undefined ? {} : { services: { ...s.entityBooks?.services, markets: [{ pool: 'insurance', rate }] } };
    const bare = { ...s, management: { ...s.management, history: [] }, entityBooks: { ...s.entityBooks, ...told } } as unknown as GameState;
    const [launch] = lineStudies(engine.catalog, bare, null, profile(engine.catalog, line), { ...terms, route } as typeof terms);
    const row = at(bare), expected = need(launch).usual;
    expect([row.measure, row.at], line).toEqual([need(launch).measure, expected.breakEven]);
    const whole = at(s), unit = expected.breakEven?.count === null ? ('cents' as const) : ('count' as const);
    if (whole.at && row.at) expect(need(whole.at[unit])).toBeGreaterThanOrEqual(need(row.at[unit]));
    else expect(whole.at).toBeNull();
  }, 90_000);
});
