/** What the bank holds by title counts wherever its loans do, and what the
 * player is told of its orders is what settled (07 §§8, 10, 11). Invented banks. */
import { describe, expect, it } from 'vitest';
import { leafOf } from '../src/accounting/coa';
import { pastDueByProduct } from '../src/bank/capital';
import { createClosings } from '../src/bank/loan-book';
import { addLoans, type Position } from '../src/bank/rate-positions';
import { bankConcentration } from '../src/game/credit';
import { loanResults } from '../src/game/loan-results';
import { titlePays } from '../src/bank/title-rates';
import { consensusPath, holdToGate, type GameState } from '../src/index';
import type { LoanListing } from '../src/industry/loan-bids';
import { agent, buyer, fileOf, open, parted } from './loan-live-fixture';
import { need } from './syndication-fixture';

const lines = (s: GameState) => s.changes.filter(e => /^(loan|sale)\./.test(e.control)).map(e => e.control);

describe('loans held by title are the bank’s own', () => {
  it('in every total of what it lends and of what is late, and the totals are the ledger’s', () => {
    const x = buyer(), { s, c, engine } = x, { matched } = s.bank.loans, at = need(x.bought()[0]).loan.listing.lot.product;
    if (!matched) throw Error('Nothing bought');
    x.submit({ participationOrders: [] });
    const ledger = c.loans.reduce((n, p) => n + Number(s.bank.ledger.balances[leafOf(c.chart, p.ledger.balance)]), 0);
    const row = need(matched.products[at]), before = Number(pastDueByProduct(c, s.bank)[at]), quality = engine.creditQuality(s), workouts = engine.workouts(s);
    expect(row.face).toBeGreaterThan(0);
    expect(quality.loans).toBeCloseTo(ledger / 100, 4);
    // The same title, once its borrower stops paying.
    s.bank.loans.matched = { ...matched, positions: need(matched.positions).filter(q => q.product !== at), products: matched.products.map(m => m === row ? { ...m, pastDue: m.face, lateBasis: m.premium - m.discount } : m) };
    const late = engine.creditQuality(s), worked = engine.workouts(s);
    expect(Number(pastDueByProduct(c, s.bank)[at]) - before).toBe(row.face);
    expect(late.days90 + late.nonaccrual - quality.days90 - quality.nonaccrual).toBeCloseTo(row.face / 100, 4);
    expect(late.loans).toBe(quality.loans);
    expect(worked).not.toEqual(workouts);
    // What holds the bank’s lending reads it as the month's credit is done.
    const owedLate = s.governance.late;
    x.go();
    expect(s.governance.late).toBeGreaterThan(owedLate);
  });

  it('in the cap on lending on commercial property', () => {
    const x = buyer(), { s, c } = x, { matched, grid } = s.bank.loans, capital = need(s.bank.capital), gate = need(need(s.decisions).growthGate);
    const p = c.credit.inCommercialRealEstate.findIndex((v, i) => v === 1 && !c.credit.inConstruction[i]), was = bankConcentration(c, s).commercialRealEstate;
    if (!matched) throw Error('Nothing bought');
    const face = capital.totalCapital * 4, held = { ...matched, products: matched.products.map((m, i) => i === p ? { ...m, face } : m) };
    const lend = (titles: typeof held | undefined) => {
      const closing = createClosings(c);
      closing.volume[p * c.tiers] = 1e8;
      return holdToGate(c, grid, capital, need(s.decisions).capitalTargets, gate, c.loans.map(() => false), closing, false, 0, titles);
    };
    expect(lend(undefined)).toEqual({ held: 0, by: null });
    expect(lend(held)).toEqual({ held: 1e8, by: 'commercialRealEstate' });
    s.bank.loans.matched = held;
    expect(bankConcentration(c, s).commercialRealEstate - was).toBeCloseTo(4, 6);
  });

  it('forecast to earn what the game then pays, rates moving and all', () => {
    for (const [seed, office] of [['TRADES-1', 0], ['OFF-1', 300e6]] as const) {
      const x = buyer({ seed, ...(office && { office }) }), { s, engine } = x;
      x.submit({ participationOrders: [] });
      const f = engine.forecastState(s), positions = need(s.bank.loans.matched?.positions);
      const interest = (g: GameState, month: number) => g.bank.ledger.journal.filter(e => e.period === month && e.source === 'loans.matchedService')
        .flatMap(e => e.lines).reduce((n, l) => l.dims?.['kind'] === 'interest' ? n - l.amount : n, 0);
      expect(positions.every(q => q.floats > 0)).toBe(true);
      for (let m = 0; m < 6; m++) {
        const month = s.meta.monthIndex;
        x.go();
        engine.advanceMonth(f);
        // Nothing has fallen behind, so the borrowers did what a forecast expects.
        if (s.bank.loans.matched?.products.some(q => q.pastDue) || s.rates.sofr !== f.rates.sofr) break;
        expect(interest(s, month)).toBeGreaterThan(0);
        expect(Math.abs(interest(s, month) - interest(f, month))).toBeLessThan(100);
      }
    }
  });

  it('split between what follows its index and what is fixed, for the bank’s interest-rate risk', () => {
    const x = buyer(), { s, c } = x, at = need(s.bank.loans.matched?.positions?.[0]);
    const rows: Position[] = [];
    addLoans(c, s.bank, s.rates, s.meta.monthIndex, (row, product) => { if (product === at.product && row.cell === -1) rows.push(row); });
    const sum = (floats: boolean) => rows.filter(r => r.floats === floats).reduce((n, r) => n + r.amount, 0);
    const mine = need(s.bank.loans.matched?.positions).filter(q => q.product === at.product);
    expect(sum(true)).toBe(mine.reduce((n, q) => n + Math.round(q.amount * q.floats), 0));
    expect(sum(true) + sum(false)).toBe(mine.reduce((n, q) => n + q.amount, 0));
    // What it floats at is what it pays now.
    expect(need(rows.find(r => r.floats)).reset).toBeCloseTo(titlePays(c, at.product, at, s.rates), 6);
  });

  it('saved with how their rates go on, and refused where that is not laid out', () => {
    const x = buyer(), { s, engine } = x, good = need(s.bank.loans.matched);
    const wrong = [{ floats: 1.2 }, { floats: 'x' }, { over: null }, { id: 'another' }, { tier: 1e6 }, { resets: { ages: [0.5], first: 0, margin: 0 } }];
    for (const bad of wrong) {
      const game = engine.load(engine.save(s));
      game.bank.loans.matched = { ...good, positions: need(good.positions).map(q => ({ ...q, ...bad })) as never };
      expect(() => engine.load(engine.save(game)), JSON.stringify(bad)).toThrow();
    }
  });
});

describe('what the player is told of a sale', () => {
  it('is what settled: a loan that is not sold has no line that it was', () => {
    const x = open(), { s, engine } = x, reasons = new Set<string>();
    x.go(6);
    for (let i = 0; i < 20 && reasons.size < 2; i++) {
      const files = s.bank.loans.material.loans.filter(f => f.stage === -1 && !f.modified && f.made < s.meta.monthIndex);
      const trial = engine.load(engine.save(s));
      x.go(1, trial);
      // One that misses its payment in the month it is offered, and one that does not.
      const misses = files.find(f => trial.bank.loans.material.loans.some(y => y.id === f.id && y.stage !== -1));
      const file = reasons.has('withdrawn') ? files[0] : misses ?? (reasons.has('filled') ? undefined : files[0]);
      if (file) x.submit({ loanActions: [{ loan: file.id, action: 'sell' }] });
      x.go();
      if (!file) continue;
      const row = need(s.loanResults?.rows[0]), still = s.bank.loans.material.loans.some(f => f.id === file.id);
      reasons.add(row.reason);
      expect(lines(s).filter(l => l === 'loan.sell')).toHaveLength(still ? 0 : 1);
      if (still) {
        expect(row).toMatchObject({ reason: 'withdrawn', filled: 0 });
        expect(lines(s)).toContain('loan.unsold');
      } else {
        // Sold whole, after the month's payment: what was left to deliver is what was sold.
        expect(row.reason).toBe('filled');
        expect(row.asked).toBe(row.filled);
        expect(row.filled).toBeLessThan(file.balance);
      }
      x.submit({ loanActions: [] });
    }
    expect([...reasons].sort()).toEqual(['filled', 'withdrawn']);
  });

  it('refuses a second order on one loan, and the sale of a piece it leads for others', () => {
    const x = agent(), { s, engine } = x, led = Number(need(x.led().find(r => r.loan.primary?.paying)).loan.primary?.loan);
    const order = { loan: led, action: 'participate', share: 0.2 } as const;
    expect(engine.submitDecisions(s, { loanActions: [{ loan: led, action: 'sell' }] })).toMatchObject({ ok: false, issues: [{ control: 'loanActions.0.led', code: 'notAllowed' }] });
    expect(engine.submitDecisions(s, { loanActions: [order, order] })).toMatchObject({ ok: false, issues: [{ control: 'loanActions.1.again', code: 'notAllowed' }] });
    expect(engine.materialLoans(s).loans.find(f => f.id === led)?.actions).not.toContain('sell');
    x.submit({ loanActions: [order] });
  });

  it('refuses an order that could not be carried out, rather than drop it', () => {
    const x = parted(), { s, engine } = x, file = need(fileOf(x)), { id } = file;
    const refused = (loanActions: readonly object[], control: string, code = 'notAllowed') =>
      expect(engine.submitDecisions(s, { loanActions } as never)).toMatchObject({ ok: false, issues: [{ control, code }] });
    refused([{ loan: 999_999, action: 'sell' }], 'loanActions.0.loan', 'unknown');
    refused([{ loan: 999_999, action: 'participate', share: 0.2 }], 'loanActions.0.loan', 'unknown');
    refused([{ loan: 0, action: 'sell', title: 'gone' }], 'loanActions.0.title', 'unknown');
    // A borrower asked for collateral may leave, and those who share the loan would not hear of new terms.
    refused([{ loan: id, action: 'secure' }, { loan: id, action: 'sell' }], 'loanActions.1.asItStands');
    // One who is behind has nowhere to go, until new terms bring the loan up to date.
    const orders = (loanActions: readonly object[]) => engine.submitDecisions(s, { loanActions } as never).ok;
    expect(engine.participations(s).sold.sellable.some(f => f.id === id)).toBe(true);
    const alone = need(s.bank.loans.material.loans.find(f => f.share === 1 && f.stage === -1)), stage = alone.stage;
    alone.stage = 2;
    expect(orders([{ loan: alone.id, action: 'secure' }, { loan: alone.id, action: 'sell' }])).toBe(true);
    // In turn: asked while the loan is behind, it stays, and has given what it could by the time its new terms are agreed.
    expect(orders([{ loan: alone.id, action: 'secure' }, { loan: alone.id, action: 'restructure' }, { loan: alone.id, action: 'sell' }])).toBe(true);
    refused([{ loan: alone.id, action: 'sell' }, { loan: alone.id, action: 'secure' }], 'loanActions.0.afterSale');
    refused([{ loan: alone.id, action: 'restructure' }, { loan: alone.id, action: 'secure' }, { loan: alone.id, action: 'sell' }], 'loanActions.2.asItStands');
    // Written down and in liquidation, it takes no new terms to be shared on.
    alone.stage = 4;
    refused([{ loan: alone.id, action: 'restructure' }, { loan: alone.id, action: 'participate', share: 0.2 }], 'loanActions.1.part');
    // Nothing is left to restructure once it is sold: the new terms go first, or not at all.
    alone.stage = 2;
    refused([{ loan: alone.id, action: 'sell' }, { loan: alone.id, action: 'restructure' }], 'loanActions.0.afterSale');
    expect(orders([{ loan: alone.id, action: 'restructure' }, { loan: alone.id, action: 'sell' }])).toBe(true);
    alone.stage = stage;
    // A share of less than a cent is no part of a loan.
    refused([{ loan: alone.id, action: 'participate', share: 1e-12 }], 'loanActions.0.nothing');
    const { balance } = alone;
    alone.balance = 1;
    refused([{ loan: alone.id, action: 'participate', share: 0.6 }], 'loanActions.0.nothing');
    alone.balance = balance;
    refused([{ loan: id, action: 'sell' }, { loan: id, action: 'restructure' }], 'loanActions.0.asItStands');
    const share = { loan: id, action: 'participate', share: 0.2 } as const;
    expect(engine.submitDecisions(s, { loanActions: [share] }).ok).toBe(true);
    file.modified = true;
    refused([share], 'loanActions.0.part');
    expect(engine.participations(s).sold.sellable.some(f => f.id === id)).toBe(false);
    const whole = need(s.bank.loans.material.loans.find(f => f.share === 1 && f.stage === -1));
    whole.stage = 0;
    refused([{ ...share, loan: whole.id }], 'loanActions.0.part');
    expect(engine.submitDecisions(s, { loanActions: [{ loan: whole.id, action: 'restructure' }, { ...share, loan: whole.id }] }).ok).toBe(true);
  });

  it('gives each order to buy its own reason', () => {
    const x = open(), { s, c } = x;
    while (!x.sign(0.02).length) x.go();
    const offer = need(s.programs.participations.offers.find(o => 'listing' in o)) as { id: number; product: number; listing: LoanListing };
    // Five of a kind: won and past what the bank can pay, lost to another, gone before the auction, past its limit, and won.
    const offers = [1, 2, 3, 4, 5].map(id => ({ ...offer, id, listing: { ...offer.listing, lot: { ...offer.listing.lot, cell: id } } }));
    const order = (id: number) => ({ offer: id, amount: 1000, diligence: 'none' });
    const won = { product: offer.product, fill: { principal: 1000, consideration: 990 } };
    const lost = offers.map(({ id }) => ({ order: order(id), look: null, shortfall: id === 4 ? { offer: id, overLimit: 1000, unfunded: 0 } : undefined, purchase: id === 1 || id === 5 ? won : null }));
    const matches = offers.filter(o => o.id !== 3).map(o => ({ listing: o.listing, unfilled: 0, fills: [{ buyer: 5, principal: 1000, price: 1, consideration: 1000 }] }));
    const prior = { ...s, programs: { ...s.programs, participations: { ...s.programs.participations, offers } } } as never;
    const read = (orders: typeof lost, short?: typeof lost) => loanResults(c, prior, { ...need(s.decisions), poolSales: [], loanActions: [] }, { pool: () => false, file: () => false } as never,
      { orders, matches } as never, [], { withdrawn: new Set(), ...(short && { short: { orders: short, matches } }) } as never).map(r => r.reason);
    expect(read(lost)).toEqual(['filled', 'outbid', 'withdrawn', 'overLimit', 'filled']);
    // Played again without what it had won and could not pay for: only that is for want of cash.
    expect(read(lost.map(r => ({ ...r, purchase: null })), lost)).toEqual(['unfunded', 'outbid', 'withdrawn', 'overLimit', 'unfunded']);
  });
});

describe('a month on a given economy', () => {
  it('charges a bank with a desk nothing for the parts it asked to look into, which no bank is there to sell', () => {
    const x = agent(), { s, engine } = x, costs = (g: typeof s) => x.posted('loans.diligence', x.cash, g.meta.monthIndex - 1, g);
    while (!x.sign(0.3, 'standard').length) x.go();
    const g = engine.load(engine.save(s)), ahead = engine.forecast(s, { months: 2 }).months.length;
    engine.playAlong(g, consensusPath(need(g.macro).outlook), 1);
    expect([ahead, costs(g)]).toEqual([2, 0]);
    expect(engine.hash(engine.load(engine.save(g)))).toBe(engine.hash(g));
    x.go();
    expect(costs(s)).toBeLessThan(0);
  });

  it('is played by a copy made to look ahead, with a sale of the bank’s own signed', () => {
    const x = open(), { s, engine } = x;
    const whole = () => s.bank.loans.material.loans.find(f => f.stage === -1 && f.made < s.meta.monthIndex);
    while (!whole()) x.go();
    const ahead = engine.forecastState(s), { id } = need(whole());
    x.submit({ loanActions: [{ loan: id, action: 'sell' }] }, ahead);
    engine.advanceMonth(ahead);
    expect(ahead.bank.loans.material.loans.some(f => f.id === id)).toBe(false);
  });
});
