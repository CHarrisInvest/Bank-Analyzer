/** What Stage 27 closes of the open items of Phase 9 (STATUS 1, 12, 17, 18,
 * 20, 22, 23), each in the live month with both books worked by hand.
 * Invented banks. Every invariant is asserted at every month end. */
import { describe, expect, it, vi } from 'vitest';
import { consensusPath, recoveryDue, type GameState } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { openingLoanExposure } from '../src/game/loan-mandates';
import { ownLoanFunds } from '../src/game/month/loans';
import type { fundLoanTrades } from '../src/industry/loan-funding';
import { positionBalances } from '../src/industry/matched-loans';
import { LATE, lateIn } from '../src/kernels/loan-grid';
import { agent, landlord, open } from './loan-live-fixture';
import { last, need } from './syndication-fixture';

/** Runs on banks that come as their purchases settle: they can buy nothing. */
const month = vi.hoisted(() => ({ run: [] as number[], tries: 0 }));
vi.mock('../src/industry/loan-funding', async (load) => {
  const real = await load<{ fundLoanTrades: typeof fundLoanTrades }>();
  return { ...real, fundLoanTrades: ((model, state, tick, order, opening, failed) => {
    month.tries++;
    for (const bank of month.run) if (order.deliveries.some(d => d.match.fills.some(f => f.buyer === bank))) state.runMonths[bank] = 1;
    return real.fundLoanTrades(model, state, tick, order, opening, failed);
  }) as typeof fundLoanTrades };
});

type Game = ReturnType<typeof landlord>;
const floorOf = (a: number, b: number, d: number) => Number(BigInt(a) * BigInt(b) / BigInt(d));
const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const fileOf = (s: GameState, id: number) => s.bank.loans.material.loans.find(f => f.id === id);

describe('one accrual convention on both books (item 18)', () => {
  /** What every other loan of the product earns in half a month, by hand. */
  function others(x: Game, g: GameState, id: number) {
    const { grid, material } = g.bank.loans, n = grid.tiers * grid.buckets;
    let whole = 0;
    for (let i = x.product * n; i < (x.product + 1) * n; i++) whole += (Number(grid.balance[i]) - (grid.late ? lateIn(grid.late, i) : 0)) * Number(grid.coupon[i]);
    const file = material.loans.find(f => f.id === id), title = need(x.led(g).find(r => r.loan.primary?.loan === id)).loan;
    return whole - (file?.stage === -1 ? file.balance * Number(title.primary?.rate) : 0);
  }

  it('pays half a month at the opening, half when a payment is missed, and all that was missed at the cure', () => {
    const x = landlord(), { s, engine, c } = x, fee = c.config.sales.participations.servicingFee, seen = new Set<string>();
    const title = need(x.led()[0]).loan, id = Number(title.primary?.loan), kept = Number(title.shares[0]?.face), placed = title.listing.lot.partial;
    expect(title.month).toBe(s.meta.monthIndex - 1);
    let before: GameState | null = null, was = { balance: 0, paying: false, rate: Number(title.primary?.rate) };
    const theirs = (n: number) => floorOf(placed, n, kept);
    for (let m = 0; m < 60 && !seen.has('cure'); m++) {
      expect(x.rights().every(r => r.loan.primary)).toBe(true);
      const now = need(x.led().find(r => r.loan.primary?.loan === id)).loan.primary;
      if (!now) throw Error('The credit is gone');
      const h = last(s), row = h.rows.find(r => r.loan === id), missed = h.tape.events.find(e => e.loan === id);
      const start = was.paying ? was.balance : 0, end = now.paying ? now.balance : 0;
      const kind = !m ? 'opening' : start && !end ? 'miss' : missed?.kind === 'cured' ? 'cure' : start ? 'paying' : 'late';
      seen.add(kind);
      // Theirs: half a month on what they had, half on what they have, and what a cure catches up.
      const months = kind === 'cure' ? Number(missed?.months) : 0;
      const accrued = Math.round((theirs(start) * was.rate + theirs(end) * now.rate) / 24), late = Math.round(theirs(was.balance) * now.rate / 12 * months);
      const skim = Math.round((theirs(start) + theirs(end)) * fee / 24) + Math.round(theirs(was.balance) * months / 12 * fee);
      // The banks took all of that to income. The borrower pays the agent's fee on top, and the bank has it.
      const journal = x.journals.at(-1) ?? [];
      if (x.led().length === 1) {
        expect(sum(journal.map(r => r.interest))).toBe(accrued + late);
        expect(h.skim).toBe(skim);
      }
      if (row) expect(row).toMatchObject({ interest: accrued + late + skim, skim });
      // The bank's own piece, on its own ledger: the same halves of the same months.
      const own = (start * was.rate + end * now.rate) / 24;
      const rest = ((before ? others(x, before, id) : 0) + others(x, s, id)) / 24;
      if (before) expect(Math.abs(Number(s.bank.loans.interest[x.product]) - own - rest)).toBeLessThanOrEqual(1);
      expect(Number(s.bank.loans.curedInterest[x.product])).toBe(Math.round(was.balance * now.rate / 12 * months));
      expect(s.bank.ledger.balances[leafOf(c.chart, '2377')]).toBe(0);
      was = { ...now };
      before = engine.load(engine.save(s));
      const file = need(fileOf(s, id));
      // Its fortunes turn as the test needs them.
      file.health = seen.has('miss') ? -30 : 2;
      x.go();
    }
    expect(['cure', 'miss', 'opening', 'paying'].filter(k => !seen.has(k))).toEqual([]);
  });
});

describe('two workout notes of one product in one month (item 22)', () => {
  it('collects each on both books, and the pooled schedule agrees by the last month', () => {
    const x = landlord(), { s, c, engine } = x, { fromMonth, toMonth } = c.credit.config.recoveries;
    x.ask();
    x.go();
    const ids = x.led().map(r => Number(r.loan.primary?.loan));
    expect(ids).toHaveLength(2);
    for (let m = 0; m < 12 && !ids.every(id => Number(fileOf(s, id)?.stage) >= 0); m++) {
      for (const id of ids) { const f = need(fileOf(s, id)); if (f.stage === -1) f.health = 30; }
      x.go();
    }
    const month = s.meta.monthIndex, before = ids.map(id => structuredClone(need(x.led().find(r => r.loan.primary?.loan === id)).loan));
    x.submit({ loanActions: ids.map(loan => ({ loan, action: 'restructure' as const, program: 'abNote' })) });
    for (const id of ids) need(fileOf(s, id)).health = -30;
    x.go();
    const back = before.map(t => Math.round(Math.round(Number(t.primary?.balance) * 0.25) * 0.3));
    // A share of each note is each bank's, by the credit's own proportions.
    const rights = before.map((t, i) => floorOf(t.listing.lot.partial, Number(back[i]), Number(t.shares[0]?.face)));
    ids.forEach((id, i) => {
      const note = need(x.led().find(r => r.loan.primary?.loan === id)?.loan.claims[0]);
      expect(note).toMatchObject({ month, collected: 0 });
      expect(note.parts.map(p => p.face)[0]).toBe(back[i]);
      expect(sum(note.parts.slice(1).map(p => p.face))).toBe(rights[i]);
    });
    const twin = engine.load(engine.save(s)), paid = [0, 0], gaps: number[] = [];
    let pooled = 0, own = 0;
    for (let age = 1; age <= toMonth; age++) {
      for (const g of [s, twin]) for (const id of ids) { const f = fileOf(g, id); if (f) f.health = -30; }
      x.go();
      x.go(1, twin);
      const h = last(s), received = x.journals.at(-2) ?? [];
      const each = back.map(b => recoveryDue(c.credit, b, age));
      ids.forEach((id, i) => {
        const cumulative = sum(Array.from({ length: age }, (_, k) => recoveryDue(c.credit, Number(back[i]), k + 1)));
        const held = before[i], due = floorOf(Number(held?.listing.lot.partial), cumulative, Number(held?.shares[0]?.face)) - Number(paid[i]);
        expect(need(h.rows.find(r => r.loan === id)).recovered).toBe(due);
        paid[i] = Number(paid[i]) + due;
      });
      // The banks' own ledgers have it as recoveries of what they charged off, to the cent.
      expect(sum(received.map(r => r.nco)) + h.recovered).toBe(0);
      const pool = Number(s.bank.loans.recovered[x.product]);
      pooled += pool;
      own += sum(each);
      gaps.push(pool - sum(each));
      if (age < fromMonth) expect([pool, h.recovered]).toEqual([0, 0]);
      expect(s.bank.ledger.balances[leafOf(c.chart, '2377')]).toBe(0);
    }
    expect(paid).toEqual(rights);
    // The bank pools the two write-offs of a month: a cent apart in a month, and nothing over the note's life.
    expect(own).toBe(sum(back));
    expect(pooled).toBe(own);
    expect(gaps.slice(0, -1).every(n => Math.abs(n) <= 1)).toBe(true);
    expect(Math.abs(Number(gaps.at(-1)))).toBeLessThanOrEqual(toMonth - fromMonth);
    for (const id of ids) expect(x.led().find(r => r.loan.primary?.loan === id)?.loan.claims ?? []).toEqual([]);
    expect(engine.hash(twin)).toBe(engine.hash(s));
  });
});

describe('real banks stand behind every trade (items 1 and 12)', () => {
  it('buys from banks and sells to banks, and each side’s cents are the other’s', () => {
    const x = open(), { s, model } = x;
    const seen = new Set<string>();
    for (let m = 0; m < 18 && seen.size < 2; m++) {
      x.sign(0.5);
      x.submit({ poolSales: [{ product: 'ci_term', share: 0.3, kind: 'paying' }] });
      x.go();
      const at = s.meta.monthIndex - 1, made = x.rights().filter(r => r.loan.month === at && r.loan.listing.month === at).map(r => r.loan);
      const mine = made.filter(l => l.shares.some(p => p.owner === 'player')), sold = made.filter(l => l.listing.lot.owner === 'player');
      for (const l of made) for (const p of [l.listing.lot.owner, ...l.shares.map(y => y.owner)])
        if (p !== 'player') expect(model.banks[Number(p)]?.name).toBeTruthy();
      if (mine.length) seen.add('bought');
      if (sold.length) seen.add('sold');
      // A bank is charged for its shares, but for what it kept of a loan of its own.
      const journal = x.journals.at(-1) ?? [];
      for (let bank = 0; bank < model.count; bank++) {
        const cost = made.reduce((n, l) => n + sum(l.shares.map(p => p.owner === bank && l.listing.lot.owner !== bank ? p.cost : 0)), 0);
        expect(sum(journal.map(r => r.bank === bank ? r.spent : 0))).toBe(cost);
      }
      expect(x.posted('loans.matchedPurchase', x.cash) + sum(mine.flatMap(l => l.shares.map(p => p.owner === 'player' ? p.cost : 0)))).toBe(0);
      // Investors had what no bank bid for of the pool: the rest of the proceeds are the banks'.
      expect(x.posted('loans.poolSold', x.cash)).toBeGreaterThanOrEqual(sum(sold.flatMap(l => l.shares.map(p => p.cost))));
    }
    expect([...seen].sort()).toEqual(['bought', 'sold']);
  });

  it('places a credit with the others where a participant cannot pay, and leads none that they cannot take', () => {
    const x = landlord(), { s, engine, c } = x, custody = leafOf(c.chart, '2377');
    x.ask();
    const short = engine.load(engine.save(s)), none = engine.load(engine.save(s));
    x.go();
    const title = need(x.led().find(r => r.loan.listing.month === s.meta.monthIndex - 1)).loan, placed = title.listing.lot.partial;
    const members = title.shares.slice(1).map(p => Number(p.owner)), first = need(members.find(b => b > 3));
    try {
      month.run = [first];
      month.tries = 0;
      x.go(1, short);
      expect(month.tries).toBe(2);
      const again = need(x.led(short).find(r => r.loan.listing.month === s.meta.monthIndex - 1)).loan;
      expect(again.shares.some(p => p.owner === first)).toBe(false);
      expect(again.listing.lot.partial).toBe(placed);
      expect(sum(again.shares.slice(1).map(p => p.face))).toBe(placed);
      expect(need(short.industry).runMonths[first]).toBe(0);
      // The same loan on the same luck; the agent's fee once, on what was placed.
      expect(fileOf(short, Number(again.primary?.loan))).toEqual(fileOf(s, Number(title.primary?.loan)));
      expect([last(short).fee, last(short).placed]).toEqual([last(s).fee, placed]);
      month.run = members;
      x.go(1, none);
      expect(x.led(none).some(r => r.loan.listing.month === s.meta.monthIndex - 1)).toBe(false);
      expect([last(none).fee, last(none).led]).toEqual([0, []]);
    } finally { month.run = []; }
    for (const g of [s, short, none]) expect(g.bank.ledger.balances[custody]).toBe(0);
  });

  it('sells down a piece kept to a bank, for cash the bank pays to the cent', () => {
    const x = agent(), { after } = x.selldown(), { loan } = after, sale = need(loan.placements?.at(-1));
    const buyers = loan.shares.slice(sale.first, sale.first + sale.count), at = x.s.meta.monthIndex - 1;
    const others = x.rights().filter(r => r.loan.month === at && r.loan.listing.month === at && !r.loan.primary).map(r => r.loan);
    for (const { owner } of buyers) {
      const more = sum(others.flatMap(l => l.shares.map(p => p.owner === owner && l.listing.lot.owner !== owner ? p.cost : 0)));
      const mine = sum(buyers.map(p => p.owner === owner ? p.cost : 0));
      const led = sum(x.led().filter(r => r.loan.listing.month === at).flatMap(r => r.loan.shares.slice(1).map(p => p.owner === owner ? p.cost : 0)));
      expect(sum((x.journals.at(-1) ?? []).map(r => r.bank === owner ? r.spent : 0))).toBe(mine + more + led);
    }
    expect(x.posted('loans.poolSold', x.cash)).toBe(sum(buyers.map(p => p.cost)));
    expect(sum(buyers.map(p => p.face))).toBe(sale.placed);
  });

  it('adds one borrower’s debt up over files, led credits and titles at the lock', () => {
    // The game names every new borrower afresh, so two credits are put in one name here.
    const x = landlord(), { s } = x;
    x.ask();
    x.go();
    const rights = structuredClone(x.led()), material = structuredClone(s.bank.loans.material);
    expect(rights).toHaveLength(2);
    const files = rights.map(r => need(material.loans.find(f => f.id === r.loan.primary?.loan)));
    for (const f of files) Object.assign(f, { borrower: 'One borrower' });
    const named = rights.map(r => ({ ...r, loan: { ...r.loan, listing: { ...r.loan.listing, borrower: 'One borrower' } } }));
    const found = openingLoanExposure(s.meta.monthIndex, material, named).filter(e => e.borrower === 'One borrower');
    // By hand: the bank's two pieces, and each bank's share of both.
    const expected = new Map<number | string, number>();
    for (const { loan } of named) positionBalances(loan).forEach((n, i) => {
      const owner = need(loan.shares[i]).owner;
      expected.set(owner, (expected.get(owner) ?? 0) + n);
    });
    expect(new Map(found.map(e => [e.buyer, e.principal]))).toEqual(expected);
    expect(expected.get('player')).toBe(sum(files.map(f => f.balance)));
    expect([...expected.keys()].length).toBeGreaterThan(3);
  });
});

describe('signed parts larger than the cash to hand (item 17)', () => {
  it('looks once, buys what the money left pays for to the last cent, and pays for no look it cannot afford', () => {
    const x = open(), { s, engine, c } = x, look = 600_000;
    x.submit({ modes: { funding: 'manual' } });
    let done = 0;
    for (let m = 0; m < 14 && !done; m++, x.go()) {
      x.submit({ participationOrders: [] });
      const { 0: order } = x.sign(1, 'standard');
      if (!order) continue;
      x.submit({ participationOrders: [order] } as never);
      const whole = engine.load(engine.save(s)), had = x.bought().length;
      x.go(1, whole);
      const at = s.meta.monthIndex, won = x.bought(whole).slice(had)[0]?.loan.shares.find(p => p.owner === 'player');
      // The month is locked on what the bank may spend: the floor under its cash is set to leave so much.
      const funds = (share: number) => ownLoanFunds(c, s, { ...need(whole.decisions), minimumCashShareOfDeposits: share }).cash;
      const left = Math.floor(order.amount / 2);
      x.submit({ participationOrders: [] });
      if (won?.face !== order.amount || funds(1) >= look + left) continue;
      done++;
      for (const [spare, bought] of [[look + left, true], [look - 1, false]] as const) {
        const g = engine.load(engine.save(s));
        let low = 0, high = 1;
        for (let k = 0; k < 80; k++) { const mid = (low + high) / 2; if (funds(mid) > spare) low = mid; else high = mid; }
        const cash = funds(high);
        expect([cash <= spare, cash > spare - 100]).toEqual([true, true]);
        x.submit({ minimumCashShareOfDeposits: high, participationOrders: [order] } as never, g);
        x.go(1, g);
        const paid = 0 - x.posted('loans.matchedPurchase', x.cash, at, g), part = x.bought(g).slice(had)[0]?.loan.shares.find(p => p.owner === 'player');
        expect(0 - x.posted('loans.diligence', x.cash, at, g)).toBe(bought ? look : 0);
        if (!bought) { expect([paid, part]).toEqual([0, undefined]); continue; }
        // One more cent of the loan would have cost more than there was.
        expect(part?.cost).toBe(paid);
        expect(paid).toBe(Math.round(Number(part?.face) * won.price));
        expect(paid).toBeLessThanOrEqual(cash - look);
        expect(Math.round((Number(part?.face) + 1) * won.price)).toBeGreaterThan(cash - look);
        expect(Number(part?.face)).toBeLessThan(order.amount);
        x.go(3, g);
      }
    }
    expect(done).toBe(1);
  });
});

describe('a led loan on a property under a given economy (item 20)', () => {
  const cases: [string, { failures?: boolean }][] = [['', {}], [', with failures', { failures: true }]];
  it.each(cases)('waits for its foreclosure%s, is the same reloaded, and is taken in the game that follows', (_, options) => {
    const x = landlord(), { s, engine, model } = x, id = Number(need(x.led()[0]).loan.primary?.loan);
    for (let m = 0; m < 20 && fileOf(s, id)?.stage !== LATE.liquidation; m++) { need(fileOf(s, id)).health = 30; x.go(); }
    const waiting = need(x.led()[0]).loan, file = structuredClone(need(fileOf(s, id)));
    expect(file.stage).toBe(LATE.liquidation);
    const path = consensusPath(need(s.macro).outlook), copy = engine.load(engine.save(s));
    for (const g of [s, copy]) engine.playAlong(g, path, 1, options);
    const middle = engine.load(engine.save(copy));
    for (const g of [s, middle]) engine.playAlong(g, { ...path, start: path.start + 1 }, 1, options);
    expect(engine.hash(middle)).toBe(engine.hash(s));
    // Nothing is drawn, so nothing completes: neither book has lost or gained a cent on it.
    expect(fileOf(s, id)?.balance).toBe(file.balance);
    expect(need(x.led()[0]).loan).toMatchObject({ balance: waiting.balance, liquidating: true, month: waiting.month + 2 });
    expect(last(s)).toMatchObject({ collected: 0, inKind: 0, loss: 0 });
    const other = model.sheet.columns.indexOf('otherRealEstate');
    for (let m = 0; m < 80; m++) {
      const twin = engine.load(engine.save(s)), prior = need(x.led()[0]).loan;
      x.go();
      x.go(1, twin);
      expect(engine.hash(twin)).toBe(engine.hash(s));
      if (fileOf(s, id)) continue;
      const kept = need(s.bank.loans.workouts.properties.at(-1)).cost, row = need(last(s).rows.find(r => r.loan === id));
      // Of the property, each bank has its share at what the piece kept was worth, and no money moves.
      expect(row.inKind).toBe(floorOf(prior.listing.lot.partial, kept, Number(prior.shares[0]?.face)));
      expect(sum((x.journals.at(-1) ?? []).map(r => r.inKind))).toBe(row.inKind);
      expect(row.remitted.every(n => n === 0)).toBe(true);
      expect(Number(s.industry?.sheet[Number(prior.shares[1]?.owner) * model.sheet.count + other])).toBeGreaterThan(0);
      return;
    }
    throw Error('The foreclosure never completed');
  });
});

describe('a led credit beside the same loan not led, in a forecast (item 23)', () => {
  // Measured on this bank over 24 months: how far the led piece's forecast falls
  // short of its twin's in net interest income (a share of the twin's), and in
  // net charge-offs (a share of the piece). A month's miss 4.9% and 1.9%, 60
  // days 3.5% and 31%, 90 days 22.7% and 62%: no cure and no loss is shown of
  // it, and at 90 days its standing holds the bank's lending back (9.26.34).
  it.each([['a missed payment', LATE.missed, 0.049, 0.019], ['60 days', LATE.days60, 0.035, 0.307], ['90 days', LATE.days90, 0.227, 0.62]] as const)('at %s holds the led piece and projects the other with its cohort', (name, stage, income, losses) => {
    const x = landlord(), { s, engine } = x, id = Number(need(x.led()[0]).loan.primary?.loan);
    for (let m = 0; m < 60 && fileOf(s, id)?.stage !== stage; m++) {
      const f = need(fileOf(s, id));
      f.health = f.stage === -1 && stage !== LATE.missed ? 30 : f.stage === -1 ? 2 : 30;
      if (f.stage === LATE.liquidation) break;
      x.go();
    }
    const piece = need(fileOf(s, id));
    if (piece.stage !== stage) throw Error('The piece never stood at ' + name);
    // The same bank, had it made the piece alone: no desk's credit, no title and no name of its own.
    const alone = structuredClone(s);
    delete alone.industry?.matched;
    alone.bank.loans.material.loans = alone.bank.loans.material.loans.filter(f => f.agent === undefined);
    const desk = need(alone.entityBooks?.syndications?.[0]);
    desk.book.credits = [];
    delete desk.book.titles;
    const run = (g: GameState) => {
      const { months, businesses } = engine.forecast(g, { months: 24 });
      return { nii: sum(months.map(m => m.netInterestIncome)), nco: sum(months.map(m => m.netChargeOffs)),
        held: businesses.map(m => Number(m.find(b => b.id === 1)?.syndications?.book.credits.find(y => y.loan === id)?.balance)) };
    };
    const a = run(s), b = run(alone);
    expect(a.held.every(n => n === piece.balance)).toBe(true);
    expect(1 - a.nii / b.nii).toBeCloseTo(income, 2);
    expect((b.nco - a.nco) / piece.balance).toBeCloseTo(losses, 2);
  });
});
