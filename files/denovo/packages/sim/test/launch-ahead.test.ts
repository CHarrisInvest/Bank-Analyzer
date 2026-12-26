import { authority, bankConfig, launchForm, withTerm, type BusinessTerms } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { launchAhead, renewable } from '../src/businesses/launch-ahead';
import { profile } from '../src/businesses/powers';
import { mostAtOnce } from '../src/businesses/settle';
import { companyBench, need } from '../bin/company-lines';
import { stormAssets } from '../bin/insurer-market';

/** A launch carried to its opening by orders nobody has signed yet (Stage 35, B2), beside the game that then signs them. */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const { engine, c } = b;
const strong = b.opening(), from = strong.meta.monthIndex;
const copy = (s: GameState) => engine.load(engine.save(s));
type Mode = BusinessTerms['route']['mode'];
const drawn = (s: GameState, line: string, mode: Mode) => need(engine.launchProposal(s, line, mode));

describe('a launch projected to its opening', () => {
  it.each<[string, Mode, string[]]>([
    ['abl', 'partner', ['setup']],
    ['syndications', 'build', ['renew', 'setup']],
    ['swapOffice', 'partner', ['capital', 'setup']],
    ['agency', 'build', ['renew', 'capital', 'setup']],
    ['processing', 'build', ['renew', 'capital', 'capital', 'setup']],
  ])('opens where the game does when the same orders are signed: %s, %s', (line, mode, whats) => {
    const { terms, capital } = drawn(strong, line, mode), before = engine.hash(strong);
    const { result, id, forecast, ahead } = engine.previewLaunch(strong, { terms, capital }, { months: 24 });
    expect(result.ok).toBe(true);
    expect(engine.hash(strong)).toBe(before);
    const { orders, opens, refused, stops } = need(ahead);
    expect(orders.map((order) => order.what)).toEqual(whats);
    expect([refused, stops]).toEqual([null, null]);
    expect(orders.filter((order) => order.what === 'capital').reduce((sum, order) => sum + order.amount, 0)).toBe(capital);
    const s = copy(strong);
    b.sign(s, { business: { action: 'launch', id, month: from, terms } });
    while (s.meta.monthIndex <= need(opens)) {
      const month = s.meta.monthIndex;
      for (const order of orders.filter((one) => one.month === month))
        // What the board lets an owner pay at once is a share of its equity, which the game's own months move a little.
        b.sign(s, order.what === 'renew' ? b.act(s, 'renew', id) : b.batch(s, order.what === 'capital' ? [id, 'capitalize', Math.min(order.amount, mostAtOnce(c, s, b.caseOf(s, id)).board)] : [id, 'commit', order.amount]));
      expect(engine.openingMoney(s, id) === null).toBe(b.caseOf(s, id).status !== 'effective');
      b.play(s);
    }
    expect(s.meta.monthIndex - 1).toBe(opens);
    expect(engine.openingMoney(s, id)).toBeNull();
    expect(need(forecast).businesses[need(opens) - from]?.find((one) => one.id === id)).toMatchObject({ status: 'effective', effective: b.caseOf(s, id).effective });
    // It earns or costs something from its opening on, and nothing before.
    const net = need(forecast).profitability.map((rows) => rows.filter((row) => row.line === line).reduce((sum, row) => sum + row.net, 0));
    expect(net.slice(need(opens) - from + 1).every((amount) => amount !== 0)).toBe(true);
  }, 60_000);

  it('renews in the very month the approval ends, where that is the month it could open, and not a month after', () => {
    // Its reviews and its setting up take just as long as the approval stands.
    const way = need(engine.businessCatalog(strong).lines.flatMap((line) => line.ways.map((one) => ({ line: line.id, ...one }))).find((one) => one.open && !one.proposal && one.months === c.config.governance.expires));
    const { terms, capital } = drawn(strong, way.line, way.mode), { ahead, id } = engine.previewLaunch(strong, { terms, capital }, { months: 24 }), ends = from + c.config.governance.expires;
    expect(need(ahead).orders[0]).toEqual({ what: 'renew', month: ends, amount: 0 });
    const s = copy(strong);
    b.sign(s, { business: { action: 'launch', id, month: from, terms } });
    while (s.meta.monthIndex < ends) {
      expect(renewable(c, b.caseOf(s, id), s.meta.monthIndex)).toBe(false);
      b.play(s);
    }
    expect([b.caseOf(s, id).status, b.caseOf(s, id).earliest, renewable(c, b.caseOf(s, id), ends)]).toEqual(['building', ends, true]);
    // The game takes it, and it is effective that month: a month later the approval would have run out first.
    b.sign(s, b.act(s, 'renew', id));
    b.play(s);
    expect(b.caseOf(s, id)).toMatchObject({ status: 'effective', effective: ends });
  }, 60_000);

  it('leaves the months before the opening as they are with nothing more signed', () => {
    const { terms, capital } = drawn(strong, 'treasury', 'partner');
    const { draft, forecast, ahead } = engine.previewLaunch(strong, { terms, capital }, { months: 12 });
    const alone = engine.forecast(draft, { months: 12 }).months, opens = need(need(ahead).opens) - from;
    expect(opens).toBeGreaterThan(2);
    expect(need(forecast).months.slice(0, opens)).toEqual(alone.slice(0, opens));
    expect(need(forecast).months[opens]).not.toEqual(alone[opens]);
  });

  it('has the bank’s own rivals to win customers from, handed over where the game carries none', () => {
    const s = copy(strong);
    b.sign(s, { modes: { staffing: 'policy' } });
    const { terms } = drawn(s, 'treasury', 'partner'), launch = { terms, capital: 0 }, rivals = engine.launchRivals(s, terms);
    expect(rivals.length).toBeGreaterThan(0);
    const stock = (months: ReturnType<typeof engine.previewLaunch>) => months.forecast?.businesses.at(-1)?.at(-1)?.service?.stock ?? 0;
    const own = engine.previewLaunch(s, launch, { months: 18 });
    expect(stock(own)).toBeGreaterThan(0);
    const packet = engine.loadForecast(engine.forecastPacket(s));
    expect(engine.launchRivals(packet, terms)).toEqual([]);
    expect(stock(engine.previewLaunch(packet, launch, { months: 18 }))).toBe(0);
    const handed = engine.previewLaunch(packet, launch, { months: 18 }, rivals);
    expect(need(handed.forecast).months.map((month) => month.netIncome)).toEqual(need(own.forecast).months.map((month) => month.netIncome));
    // Cards are sold to households, a market of its own that is there only for a business of cards.
    const pools = (line: string) => new Set(engine.launchRivals(s, drawn(s, line, 'partner').terms).map((pool) => pool.pool));
    expect([pools('treasury').has('cards'), pools('agentCards').has('cards')]).toEqual([false, true]);
  }, 60_000);

  it('says what stopped it on the way, or once it was open', () => {
    // Its license runs out within the months shown, and nobody signs for another.
    const title = drawn(strong, 'settlement', 'partner');
    const { ahead } = engine.previewLaunch(strong, title, { months: 48 });
    expect(need(ahead).stops).toMatchObject({ event: expect.stringContaining('Title license missing or expired') as unknown });
    expect(need(need(ahead).stops).month).toBeGreaterThan(need(need(ahead).opens));
    // A holding company with no cash left when the money is due.
    const poor = copy(strong), office = drawn(poor, 'ria', 'build');
    const { ahead: short } = engine.previewLaunch(poor, { terms: office.terms, capital: 1_000_000_000_000 }, { months: 24 });
    expect(need(short).opens).toBeNull();
    // What a review would refuse is refused: no order is signed for it.
    const barred = copy(strong), { follow, told } = launchAhead(c, engine.regional, 99, 0);
    follow(barred, from);
    expect(told()).toEqual({ orders: [], opens: null, refused: null, stops: null });
  }, 60_000);

  it('is refused with the reason where the launch itself would be, and carries a purchase nowhere', () => {
    const { terms } = drawn(strong, 'treasury', 'build');
    const dear = engine.previewLaunch(strong, { terms: withTerm(terms, 'route.platformCents', 9_000_000_000), capital: 0 });
    expect(dear).toMatchObject({ forecast: null, ahead: null, result: { ok: false } });
    expect(dear.result.issues[0]?.reason).toBeTruthy();
    const line = need(engine.businessCatalog(strong).lines.find((one) => one.ways.some((way) => way.proposal && way.open))).id;
    const bought = engine.previewLaunch(strong, { terms: drawn(strong, line, 'buy').terms, capital: 0 }, { months: 12 });
    // It is approved, again where its approval runs out on the way, and no money is asked for it.
    expect(bought.ahead).toMatchObject({ opens: null, refused: null, stops: null });
    expect(need(bought.ahead).orders.filter((order) => order.what !== 'renew')).toEqual([]);
    expect(bought.forecast?.businesses.at(-1)?.at(-1)?.status).toBe('marketplace');
  });
});

describe('what a launch as drafted would meet', () => {
  it('is what the catalog says of the way on the terms proposed, with the board’s own answer', () => {
    for (const line of engine.businessCatalog(strong).lines) for (const way of line.ways) {
      if (!way.open) continue;
      const review = engine.launchReview(strong, drawn(strong, line.id, way.mode).terms);
      expect(review).toMatchObject({ ...way });
      expect(review.board).toMatchObject({ accepted: true });
      expect([review.company, review.owner]).toEqual([profile(c, line.id).entity !== 'bank', ['bhc_sub', 'fhc_sub'].includes(profile(c, line.id).entity) ? 'parent' : 'bank']);
    }
  }, 60_000);

  it('turns to the terms: a dearer setup the board refuses, and a sale to the agencies that waits for them', () => {
    const { terms } = drawn(strong, 'treasury', 'build'), hash = engine.hash(strong);
    const review = engine.launchReview(strong, withTerm(terms, 'route.platformCents', 9_000_000_000));
    expect(review).toMatchObject({ open: false, setup: 9_000_000_000, board: { accepted: false } });
    expect(need(review.board).part).toBeCloseTo(9_000_000_000 / need(review.board).equity, 12);
    const loans = drawn(strong, 'mortgage', 'build').terms;
    const kinds = (t: BusinessTerms) => engine.launchReview(strong, t).reviews.map((one) => one.kind);
    expect([kinds(loans).includes('gse'), kinds(withTerm(loans, 'mortgage.agency', 'gse')).includes('gse')]).toEqual([false, true]);
    expect(engine.hash(strong)).toBe(hash);
  });
});

describe('whether a line may be had once', () => {
  it('is told of a launch as the closing form tells it of the business, for every line', () => {
    const onces = authority.profiles.filter((p) => {
      const { terms } = need(p.modes.map((mode) => engine.launchProposal(strong, p.id, mode)).find((one) => one !== null)), { once } = engine.launchReview(strong, terms), s = { ...strong };
      s.businesses = { ...s.businesses, next: 2, cases: [{ id: 1, terms, jurisdiction: s.setup.homeState, vote: false, signed: from, consent: from, filed: null, earliest: null, effective: null, reviews: [], extended: false, status: 'queued', pending: null }] };
      expect([p.id, once]).toEqual([p.id, !need(engine.businesses(s).cases[0]).standing.again]);
      return once;
    }).map((p) => p.id);
    expect(onces).toEqual(expect.arrayContaining(['treasury', 'mortgage', 'servicing', 'sba', 'baas_sponsor', 'lockbox', 'trust', 'agentCards']));
    expect(onces).not.toContain('abl');
    expect(engine.launchReview(strong, drawn(strong, 'mortgage', 'buy').terms).once).toBe(false);
  });
});

describe('the odds of a launch’s reviews', () => {
  it('are those of Risk, Applications for the same kinds, on every line and way', () => {
    const { kinds } = engine.applications(strong), seen = new Set<string>();
    for (const p of authority.profiles) for (const mode of p.modes) for (const { kind, odds } of engine.launchReview(strong, drawn(strong, p.id, mode).terms).reviews) {
      seen.add(kind);
      expect([p.id, mode, kind, odds]).toEqual([p.id, mode, kind, (kind === 'plan' ? kinds.planAmendment : kinds.guaranteedLending).odds]);
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it('are those a review is decided at when nothing changes at the bank, and fall as its standing does', () => {
    const { terms } = drawn(strong, 'settlement', 'build'), s = copy(strong), told = engine.launchReview(s, terms).reviews, id = s.businesses.next;
    b.sign(s, { business: { action: 'launch', id, month: from, terms } });
    while (b.caseOf(s, id).reviews.some((one) => one.granted === null) || !b.caseOf(s, id).reviews.length) b.play(s);
    expect(b.caseOf(s, id).reviews.map(({ kind, odds }) => [kind, odds])).toEqual(told.map(({ kind, odds }) => [kind, odds]));
    const weaker = copy(strong);
    weaker.supervision.ratings.fill(3);
    for (const { odds } of engine.launchReview(weaker, terms).reviews) expect(odds).toBeLessThan(need(told[0]).odds);
  });
});

describe('what a launch as drafted must reach', () => {
  it('is the catalog’s study on the terms proposed, for every line and way', () => {
    for (const p of authority.profiles) for (const usual of engine.businessStudies(strong, p.id)) expect([p.id, engine.businessStudies(strong, p.id, drawn(strong, p.id, usual.mode).terms)]).toEqual([p.id, [usual]]);
  }, 60_000);

  it('follows the team, the bank’s share and the setup as they are changed', () => {
    const study = (terms: BusinessTerms) => need(engine.businessStudies(strong, terms.line, terms)[0]).usual;
    // One person cannot serve enough customers to pay for the desk, and two can.
    const desk = drawn(strong, 'treasury', 'build').terms;
    expect(study(desk)).toMatchObject({ breakEven: null, most: { count: 100 } });
    const two = study(withTerm(desk, 'route.producers', 2));
    expect(two.most.count).toBe(200);
    expect(need(two.breakEven).count).toBeLessThanOrEqual(200);
    // A partner that leaves the bank half as much has to bring more of them, for a desk of every kind of study.
    for (const line of ['treasury', 'abl', 'sba', 'fund_finance'] as const) {
      const { terms } = drawn(strong, line, 'partner'), route = terms.route as Extract<BusinessTerms['route'], { mode: 'partner' }>;
      const less = study({ ...terms, route: { ...route, bankShare: route.bankShare / 2 } });
      expect([line, Number(less.breakEven?.count ?? Infinity) >= Number(need(study(terms).breakEven).count)]).toEqual([line, true]);
      expect([line, less]).not.toEqual([line, study(terms)]);
    }
    // What the bank is paid for card spending is its share of a card program.
    const cards = drawn(strong, 'agentCards', 'partner').terms;
    expect(Number(study(withTerm(cards, 'cards.bps', 20)).breakEven?.count)).toBeLessThan(Number(study(cards).breakEven?.count));
    // A larger team than a study reads is told as the largest it does.
    const most = launchForm.studiedTeam;
    expect(study(withTerm(desk, 'route.producers', 500))).toEqual(study(withTerm(desk, 'route.producers', most)));
  });
});

describe('the money an approved business waits for', () => {
  let s: GameState, approved: GameState, id = 0;
  beforeAll(() => {
    s = b.opening();
    id = need(b.authorize(s, { id: 'brokerDealer', terms: drawn(s, 'brokerDealer', 'build').terms, capital: 0 })[0]);
    approved = copy(s);
  }, 60_000);

  it('is the capital of its company, then its setup, each from the month it may be signed', () => {
    const { setup, least, proposed, ...rest } = need(engine.openingMoney(s, id)), effective = need(b.caseOf(s, id).effective);
    // The dealer's legal minimum beside its setup.
    expect(least).toBe(setup + bankConfig.dealer.minimum);
    expect(proposed).toBeGreaterThanOrEqual(least);
    expect(rest).toEqual({ company: true, held: null, from: effective + 1, next: { action: 'capitalize', amount: proposed, signed: false, why: null } });
    const month = s.meta.monthIndex;
    b.sign(s, { entityOrders: [{ id, month, action: 'capitalize', amount: proposed }] });
    expect(need(engine.openingMoney(s, id)).next).toEqual({ action: 'capitalize', amount: proposed, signed: true, why: null });
    b.play(s);
    expect(engine.openingMoney(s, id)).toMatchObject({ least: 0, proposed: 0, next: { action: 'commit', amount: setup, signed: false, why: null } });
    b.sign(s, { entityOrders: [{ id, month: month + 1, action: 'commit', amount: setup }] });
    b.play(s);
    expect(engine.openingMoney(s, id)).toBeNull();
  });

  it('is signed again in a projection where a month did not settle it, and told once, in the month it was paid', () => {
    const { proposed, setup } = need(engine.openingMoney(approved, id)), first = approved.meta.monthIndex;
    /** Follows it with the orders of these months lost before the month is played, as where the money was not there to settle them. */
    const told = (...lost: number[]) => {
      const game = copy(approved), { follow, told: tell } = launchAhead(c, engine.regional, id, proposed);
      follow(game, first - 1);
      for (let month = first; month < first + 5; month++) {
        const books = need(game.entityBooks);
        if (lost.includes(month)) {
          expect(books.pending.filter((order) => order.id === id)).toHaveLength(1);
          game.entityBooks = { ...books, pending: books.pending.filter((order) => order.id !== id) };
        }
        b.play(game);
        follow(game, month);
      }
      return tell();
    };
    const orders = (capital: number, payment: number) => ({ orders: [{ what: 'capital', month: capital, amount: proposed }, { what: 'setup', month: payment, amount: setup }], opens: payment, refused: null, stops: null });
    expect(told()).toEqual(orders(first, first + 1));
    expect(told(first)).toEqual(orders(first + 1, first + 2));
    expect(told(first, first + 2)).toEqual(orders(first + 1, first + 3));
  });
});
