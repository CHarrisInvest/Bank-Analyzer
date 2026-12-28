import { bankConfig, groupMoneyUi } from '@denovo/config';
import type { Engine, EngineAssets, GameState, MonthRef, OwnerDebts } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, lineOf, need } from '../../../packages/sim/bin/company-lines';
import { capitalShort } from '../../../packages/sim/src/businesses/issue-room';
import { owedTexts, owesText, ownerOwes, roomTexts, shortText, signedTexts, waitTexts, wayTexts } from '../src/group-words';
import { outcomeTexts } from '../src/screens/businesses/restart-words';
import { monthNameAt } from '../src/figures';
import { BUSINESS_GAMES, marketAssets } from './business-games';

/** Every way out of the holding company's debts, followed as Structure tells it, with the panel read in every month between (Stage 35, corrections of parts F to H). */
let assets: EngineAssets;
beforeAll(async () => { assets = await marketAssets(); }, 60_000);
const nowOf = (s: GameState): MonthRef => ({ period: s.meta.monthIndex, year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1 });
const { owed } = groupMoneyUi, { followed } = groupMoneyUi.reckoned.ways;
const month = (engine: Engine, s: GameState) => engine.advance(s, { target: { months: 1 }, stopOn: [] });
const free = (owner: OwnerDebts) => owner.unpaid === 0 && owner.missed.length === 0 && !owner.overdue && !owner.restricted;
/** All the panel says. */
function panel(engine: Engine, s: GameState) {
  const { owner: found, companies } = engine.groupMoney(s), owner = need(found), now = nowOf(s), signed = signedTexts(owner, companies, now), ways = owner.ways.map((way) => wayTexts(way, owner.followed, now, owner.signed.length > 0).join(' '));
  const text = [...owedTexts(owner, now), ...signed, ...ways].join(' ');
  expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|close a company/);
  return { owner, signed, ways, text };
}
/** Signs a way and plays on to the month told, holding the page to what it said in every month until then. Returns the game at the start of that month. */
function follow(engine: Engine, s: GameState, kind: OwnerDebts['ways'][number]['way']) {
  const way = need(panel(engine, s).owner.ways.find((one) => one.way === kind)), clears = need(way.clears);
  expect(way.again).toBeNull();
  expect(engine.submitDecisions(s, need(way.patch)).ok).toBe(true);
  const told: string[] = [];
  let comes: number | null = null;
  while (s.meta.monthIndex < clears) {
    const { owner, signed, text } = panel(engine, s);
    // The month first told is the month told each time, and nothing more is asked for.
    expect(owner.settled).toMatchObject({ clears });
    expect(owner.ways).toEqual([]);
    expect(text).not.toContain(owed.none);
    if (owner.signed.length > 0) {
      expect(owner.signed).toEqual([expect.objectContaining({ way: kind, amount: way.amount })]);
      comes ??= need(owner.signed[0]).comes;
      expect(need(owner.signed[0]).comes).toBe(comes);
      expect(signed[0]).toMatch(/^Signed: /);
      expect(signed[1]).toMatch(/^With what is signed it pays its own debts: as things stand, /);
    } else expect(s.meta.monthIndex).toBeGreaterThan(need(comes));
    told.push(text);
    const cash = owner.cash;
    month(engine, s);
    if (s.meta.monthIndex - 1 === comes) expect(need(engine.groupMoney(s).owner).cash).toBeGreaterThan(cash);
  }
  expect(free(panel(engine, s).owner)).toBe(true);
  return told;
}
/** Every dollar of the holding company's is in its settlement company, and it has just run out of cash. */
function dry(more?: (b: ReturnType<typeof companyBench>, s: GameState) => void, seed?: string) {
  const b = companyBench(bankConfig, true, assets), s = b.opening(seed);
  more?.(b, s);
  const id = need(b.authorize(s, lineOf('settlement'))[0]), owes = () => { const owner = need(b.engine.groupMoney(s).owner); return owner.unpaid > 0 || owner.missed.length > 0; };
  b.form(s, id);
  b.open(s, id);
  for (let k = 0; !owes(); k++) {
    if (k > 40) throw new Error('it never ran out of cash');
    const most = b.engine.groupMoney(s).companies.find((one) => one.id === id)?.orders.capitalize?.most ?? 0;
    if (most > 0) b.sign(s, b.batch(s, [id, 'capitalize', most]));
    b.play(s);
  }
  return { b, engine: b.engine, s, id };
}

describe('followed as told, a way has the holding company free in the month told, and the page says so all along', () => {
  it('new shares, by a holding company that is restricted', () => {
    const { engine, game } = BUSINESS_GAMES.ownerOwes(assets), before = panel(engine, game);
    expect(before.owner).toMatchObject({ signed: [], settled: { clears: null }, restricted: true });
    const told = follow(engine, game, 'stock');
    expect(told.length).toBeGreaterThan(2);
    expect(told[0]).toMatch(/Signed: it offers [\d,]+ new shares at \$[\d.]+ each/);
  }, 60_000);
  it('money sent home by a company that has closed, and no dividend is offered that would not be paid', () => {
    const { b, engine, s, id } = dry();
    b.sign(s, b.act(s, 'runoff', id));
    for (let k = 0; !panel(engine, s).owner.ways.some((one) => one.way === 'company'); k++) { if (k > 6) throw new Error('nothing to send home'); month(engine, s); }
    const { owner, ways } = panel(engine, s), dividend = owner.ways.findIndex((one) => one.way === 'dividend');
    expect([need(owner.ways[dividend]).patch, ways[dividend]]).toEqual([null, owed.ways.dividend.shut]);
    // Signed by the player all the same, it is told that nothing comes of it, and the ways that work are still told, beside it.
    const other = engine.load(engine.save(s)), amount = need(owner.ways[dividend]).amount;
    expect(engine.submitDecisions(other, { dividend: { authorized: true, entity: 1, action: 'special', amount, declare: other.meta.monthIndex, lag: 0, seekExcess: false } }).ok).toBe(true);
    const beside = panel(engine, other);
    expect(beside.owner).toMatchObject({ signed: [{ way: 'dividend', comes: null }], settled: { clears: null } });
    expect(beside.text).toContain('no cash comes of it');
    expect(beside.text).toContain('with this order beside what is signed it owes nothing past its date');
    follow(engine, s, 'company');
  }, 90_000);
  it('money sent home by a company that has closed, to a holding company in default and restricted: the page says it goes, promises no wait, and it pays what is owed first (row 31, 27 December 2026)', () => {
    const { b, engine, s, id } = dry(), group = () => engine.groupMoney(s), mine = () => need(group().companies.find((one) => one.id === id)), row = () => need(engine.businesses(s).cases.find((one) => one.id === id));
    while (!need(group().owner).restricted) { if (s.meta.monthIndex > 60) throw new Error('never restricted'); month(engine, s); }
    b.sign(s, b.act(s, 'runoff', id));
    for (let k = 0; !row().standing.finished; k++) { expect(mine().orders.distribute?.most ?? 0).toBe(0); if (k > 12) throw new Error('never over'); month(engine, s); }
    const left = b.cash(s, id) - b.child(s, id).tax.payable, owner = need(group().owner), parent = (x: GameState) => b.balance(need(x.organization.parent).ledger, b.c.roles.cash);
    expect(left).toBeGreaterThan(0);
    expect([owner.restricted, owner.overdue, group().bars.length]).toEqual([true, true, 1]);
    expect(mine()).toMatchObject({ waiting: 0, waits: null, orders: { distribute: { most: left, proposed: left, why: null } } });
    expect(waitTexts(group())).toEqual([]);
    expect(row().entity).toMatchObject({ distributionCeiling: left, distributionBar: '', asked: { what: 'send', busy: false } });
    expect(outcomeTexts(row(), s.meta.monthIndex, false).join(' ')).not.toMatch(/can go home now|waits/);
    b.sign(s, b.batch(s, [id, 'distribute', left]));
    const other = engine.load(engine.save(s)), never = engine.load(engine.save(s));
    expect(engine.withdraw(never, { key: 'entityOrders', action: 'distribute', id }).ok).toBe(true);
    for (const x of [s, other, never]) month(engine, x);
    expect(engine.hash(other)).toBe(engine.hash(s));
    expect(b.settled(s, id)).toMatchObject({ action: 'distribute', amount: left });
    expect([b.cash(s, id), parent(s) - parent(never)]).toEqual([b.child(s, id).tax.payable, left]);
    // As any other cash of the holding company's: its bills have it first, and the bank's own books are as they were.
    expect(s.bank.ledger.balances).toEqual(never.bank.ledger.balances);
    month(engine, s);
    month(engine, never);
    expect(need(group().owner).unpaid).toBeLessThan(need(engine.groupMoney(never).owner).unpaid);
  }, 90_000);
  it('new shares, with a loan whose payment was missed: what is told covers its interest, and nothing is missed for the year promised', () => {
    const loan = 200_000_000;
    const { engine, s } = dry((b, game) => { b.sign(game, { instrument: { action: 'issue', entity: 2, authorized: true, kind: 'term', rate: 'floating', months: 60, amount: loan, callable: false, minimum: 100 } }); });
    while (need(engine.groupMoney(s).owner).missed.length === 0) month(engine, s);
    const { owner, text } = panel(engine, s), missed = need(owner.missed[0]), coupon = need(s.bank.finance.issues.find((one) => one.id === missed.id)).coupon;
    expect(owner.year.interest).toBeCloseTo(loan * coupon, -3);
    expect(owner.year).toMatchObject({ principal: 0, dividends: 0 });
    expect(owner.needs).toBe(owner.unpaid + missed.owed + owner.year.bills + owner.year.interest);
    expect(text).toContain('of interest');
    // The table of the companies says it too.
    expect(ownerOwes(owner)).toContain('missed on its bank loan');
    expect(ownerOwes({ unpaid: 0, missed: [] })).toBe('Nothing');
    const start = s.meta.monthIndex;
    follow(engine, s, 'stock');
    while (s.meta.monthIndex < start + followed) { month(engine, s); expect(free(need(engine.groupMoney(s).owner)), String(s.meta.monthIndex)).toBe(true); }
  }, 100_000);
  it('a loan that comes due within the year is counted with its interest up to then, and cash that does not reach is told', () => {
    const { engine, game } = BUSINESS_GAMES.ownerOwes(assets), at = game.meta.monthIndex, issue = { id: 1, terms: { entity: 2, kind: 'term' }, quote: { subscribed: 12_000_00 }, par: 12_000_00, coupon: 0.1, accrued: 50_00, retired: null, missed: null, maturity: at + 4 };
    const owner = (more: object) => { const s = { ...game, bank: { ...game.bank, finance: { ...game.bank.finance, issues: [{ ...issue, ...more }] } } } as unknown as GameState; return need(engine.groupMoney({ ...s, organization: { ...s.organization, parent: { ...need(s.organization.parent ?? undefined), unpaidSince: null } } }).owner); };
    // Read on made figures, so what would be played from them is not asked: only what falls due.
    try { expect(owner({}).year).toMatchObject({ interest: 50_00 + 500_00, principal: 12_000_00 }); } finally { expect(at).toBe(game.meta.monthIndex); }
    const clear = { ...need(engine.groupMoney(game).owner), unpaid: 0, overdue: false, restricted: false, needs: 100_00, year: { bills: 60_00, interest: 40_00, principal: 0, dividends: 0 } };
    expect(owedTexts({ ...clear, cash: 100_00 }, nowOf(game))).toEqual(['The holding company owes nothing past its date. In the year ahead it has to pay about $60 of bills and $40 of interest, out of its own cash of $100.']);
    expect(owedTexts({ ...clear, cash: 99_00 }, nowOf(game))[0]).toContain(owed.reaches);
  }, 60_000);
});

describe('orders for its cash one after another, with a month in between in which it runs short again', () => {
  const borrow = (engine: Engine, s: GameState, amount: number) => expect(engine.submitDecisions(s, { instrument: { action: 'issue', entity: 2, authorized: true, kind: 'term', rate: 'floating', months: 60, amount, callable: false, minimum: 100 } }).ok).toBe(true);
  /** Offers so many new shares at the price of the day, to settle two months on or as told. */
  const offer = (engine: Engine, s: GameState, shares: number, months = 2) => { const price = need(engine.common(s).prices.find((one) => one.action === 'placement')?.quote).price; expect(engine.submitDecisions(s, { common: { authorized: true, action: 'placement', issuer: 2, shares, price, minimum: 1, settle: s.meta.monthIndex + months } }).ok).toBe(true); return shares * price; };
  const ENOUGH = 'With what is signed it pays its own debts: as things stand, it owes nothing past its date';
  const at = (s: GameState, m: number) => monthNameAt(nowOf(s), m);
  /** The words for a month in which something is unpaid before the signed cash comes, and for the one from which it is free for good. */
  const dips = (s: GameState, gap: number, clears: number) => `${at(s, gap)}, unless more comes by then. More has to come before that: with what is signed alone, it is free, and stays so, only from ${at(s, clears)}.`;
  it('a loan that lasts a month and then new shares: the sale is judged from the month its own cash comes, is no larger than it takes, and is told until it settles with the month in between that is unpaid', () => {
    const { engine, s } = dry(undefined, 'A3');
    borrow(engine, s, 15_000_00);
    month(engine, s);
    const signedAt = s.meta.monthIndex, { owner, text } = panel(engine, s), way = need(owner.ways.find((one) => one.way === 'stock')), clears = need(way.clears), gap = need(owner.settled.again);
    // The loan alone frees it for one month; the cash of the sale comes after it has run short again.
    expect([gap - need(owner.settled.clears), clears > gap, way.again]).toEqual([1, true, null]);
    expect(text).toContain('but something is unpaid again from');
    // The size tried before it does not carry the company through.
    const smaller = engine.load(engine.save(s)), { larger, lot } = groupMoneyUi.reckoned.ways, terms = need(need(way.patch).common) as { shares: number };
    expect(engine.submitDecisions(smaller, { common: { ...terms, shares: Math.floor(terms.shares / larger / lot) * lot } } as NonNullable<typeof way.patch>).ok).toBe(true);
    expect(need(engine.groupMoney(smaller).owner).settled.again).not.toBeNull();
    expect(engine.submitDecisions(s, need(way.patch)).ok).toBe(true);
    const short: boolean[] = [];
    while (s.meta.monthIndex < clears) {
      const now = panel(engine, s);
      expect(now.owner.signed).toContainEqual({ way: 'stock', amount: way.amount, shares: way.shares, id: null, comes: clears - 1 });
      expect(now.owner).toMatchObject({ settled: { clears, again: null }, ways: [] });
      expect(now.text).toContain('Signed: it offers');
      expect(now.text).not.toContain(owed.reaches);
      expect(now.text).not.toContain('no cash comes of it');
      // Only where the month in between is behind it is it told that it pays its own debts.
      expect(now.text.includes(ENOUGH)).toBe(s.meta.monthIndex >= gap);
      if (s.meta.monthIndex < gap) expect(now.text).toContain(free(now.owner) ? `its cash lasts until ${dips(s, gap, clears)}` : `it is free again from ${at(s, gap - 1)}, but something is unpaid again from ${dips(s, gap, clears).replace(', unless more', ' unless more cash')}`);
      short.push(!free(now.owner));
      month(engine, s);
    }
    // It owed, owed nothing for a month, and owed again.
    expect(short).toEqual([true, false, true]);
    for (; s.meta.monthIndex < signedAt + followed; month(engine, s)) expect(free(need(engine.groupMoney(s).owner)), String(s.meta.monthIndex)).toBe(true);
  }, 100_000);
  it('a sale that settles after the cash has run out: the page names the month it runs out until it has, and never says before that it pays its own debts', () => {
    const { engine, s } = dry(undefined, 'A3');
    borrow(engine, s, 15_000_00);
    while (!free(panel(engine, s).owner)) month(engine, s);
    offer(engine, s, 60_000, 3);
    const { settled } = panel(engine, s).owner, clears = need(settled.clears), gap = need(settled.dips).again, seen: boolean[] = [];
    expect([settled.again, gap > s.meta.monthIndex, clears > gap]).toEqual([null, true, true]);
    for (; s.meta.monthIndex < clears + 3; month(engine, s)) {
      const { owner, text } = panel(engine, s), here = s.meta.monthIndex;
      if (here < gap) expect(text).toContain(`As things stand, its cash lasts until ${dips(s, gap, clears)}`);
      expect(text.includes(ENOUGH)).toBe(here >= gap && owner.signed.length > 0);
      seen.push(free(owner) === (here < gap || here >= clears));
    }
    expect(new Set(seen)).toEqual(new Set([true]));
  }, 100_000);
  it('while nothing is owed yet, what is signed is told in every month until its cash comes, and no more is asked for where it is enough', () => {
    const { engine, s } = dry(undefined, 'A3');
    borrow(engine, s, 30_000_00);
    while (!free(panel(engine, s).owner)) month(engine, s);
    const alone = panel(engine, s);
    expect(alone.owner.signed).toEqual([]);
    expect(alone.text).toContain(owed.reaches);
    // A sale far too small is told with the month its cash runs out, and that is the month.
    const small = engine.load(engine.save(s));
    offer(engine, small, 1000);
    const told = panel(engine, small), out = need(told.owner.settled.again);
    expect(told.text).toMatch(/Signed: it offers 1,000 new shares .*As things stand, its cash lasts until \w+ \d{4}, unless more comes by then\.$/);
    expect(told.text).not.toContain(owed.reaches);
    for (; small.meta.monthIndex < out; month(engine, small)) expect(free(need(engine.groupMoney(small).owner))).toBe(true);
    expect(free(need(engine.groupMoney(small).owner))).toBe(false);
    const amount = offer(engine, s, 40_000), settles = s.meta.monthIndex + 2;
    for (; s.meta.monthIndex <= settles; month(engine, s)) {
      const { owner, text } = panel(engine, s);
      expect(free(owner)).toBe(true);
      expect(owner).toMatchObject({ signed: [{ way: 'stock', amount, comes: settles }], settled: { clears: s.meta.monthIndex, again: null }, ways: [] });
      expect(text).toContain('Signed: it offers 40,000 new shares');
      expect(text).toContain(ENOUGH);
      expect(text).toContain(`in the ${String(followed)} months followed here`);
      expect(text).not.toContain(owed.reaches);
    }
    expect(panel(engine, s).owner.signed).toEqual([]);
    for (const end = settles - 2 + followed; s.meta.monthIndex <= end; month(engine, s)) expect(free(need(engine.groupMoney(s).owner)), String(s.meta.monthIndex)).toBe(true);
  }, 100_000);
  it('a sale that would find no price in the month it settles is shut, and signed all the same it brings nothing', () => {
    const { engine, s } = dry();
    month(engine, s);
    month(engine, s);
    month(engine, s);
    const { owner, ways } = panel(engine, s), k = owner.ways.findIndex((one) => one.way === 'stock');
    expect(owner.ways[k]).toMatchObject({ patch: null, dry: true, clears: null });
    expect(ways[k]).toBe(owed.dry);
    offer(engine, s, 60_000);
    expect(panel(engine, s).text).toContain('no cash comes of it');
    month(engine, s);
    month(engine, s);
    month(engine, s);
    expect([s.common.orders.at(-1)?.status, need(engine.groupMoney(s).owner).cash]).toEqual(['failed', 0]);
  }, 60_000);
});

describe('what a company may be lent, and what it is told of itself', () => {
  it('is found at a rate that makes the cost of the smallest loan nothing: the most is taken, and the least told is the least', () => {
    const { engine, game } = BUSINESS_GAMES.group(assets), lend = (id: number, amount: number) => engine.submitDecisions({ ...game }, { entityOrders: [{ id, month: game.meta.monthIndex, action: 'advance', amount }] }).ok;
    const at = (prime: number) => { game.rates = { ...game.rates, prime }; return engine.groupMoney(game).companies.filter((one) => (one.orders.advance?.most ?? 0) > 0); };
    const dear = at(0.0725), cheap = at(0.0575);
    expect(dear.length).toBeGreaterThan(1);
    expect(cheap.map((one) => one.id)).toEqual(dear.map((one) => one.id));
    for (const one of cheap) {
      const room = need(one.orders.advance);
      expect([room.least > 100, lend(one.id, room.least), lend(one.id, room.least - 1), lend(one.id, room.most), lend(one.id, 10_000_000)]).toEqual([true, true, false, true, room.most >= 10_000_000]);
      expect(lend(one.id, Math.ceil(room.most * 1.01) + 100_000)).toBe(false);
    }
  }, 30_000);
  it('a merchant company that owes nobody a bill is told what keeps the bank from lending to it, and not that it has unpaid bills', async () => {
    const b = companyBench(bankConfig, true, await marketAssets(true)), s = b.opening(), id = need(b.authorize(s, lineOf('merchantSub'))[0]), here = () => need(b.engine.groupMoney(s).companies.find((one) => one.id === id));
    b.form(s, id);
    b.open(s, id);
    for (let k = 0; here().orders.advance?.why !== 'Outstanding operating arrears'; k++) { if (k > 12) throw new Error('it never held anything back'); b.play(s); }
    const says = need(roomTexts(here()).find((one) => one.act === 'advance')).says;
    expect([here().bills, owesText(here())]).toEqual([0, 'Nothing']);
    expect(says).toContain('what it holds back from its merchants');
    expect(says).not.toMatch(/past (its|their) date/);
  }, 60_000);
  it('a dealer that is stopped is not told what would carry an issue', () => {
    const { engine, game } = BUSINESS_GAMES.smallDealer(assets), of = (s: GameState) => need(engine.groupMoney(s).companies.find((one) => one.line === 'muniDealerCompany')), b = need(game.businesses.cases.find((one) => one.terms.line === 'muniDealerCompany'));
    expect(shortText(of(game))).toContain('would carry the smallest');
    const stopped = { ...game, businesses: { ...game.businesses, cases: game.businesses.cases.map((one) => (one.id === b.id ? { ...one, status: 'suspended' as const } : one)) } };
    expect(capitalShort(engine.catalog, b.terms, of(stopped).equity)).not.toBeNull();
    expect(shortText(of(stopped))).toBeNull();
  }, 30_000);
});
