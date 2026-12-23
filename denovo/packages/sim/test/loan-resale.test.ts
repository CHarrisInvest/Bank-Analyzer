/** What the bank may sell of a loan it does not hold whole (07 §§10, 11):
 * the rest of one it sold parts of, and a part it bought. Invented banks. */
import { describe, expect, it } from 'vitest';
import { consensusPath, industryFailures, type GameState } from '../src/index';
import { matchedBalances } from '../src/industry/matched-loans';
import { LATE } from '../src/kernels/loan-grid';
import { agent, buyer, fileOf, open, parted, titleOf } from './loan-live-fixture';
import { need } from './syndication-fixture';

type Parted = ReturnType<typeof parted>;
const sell = (x: Parted) => x.submit({ loanActions: [{ loan: x.file.id, action: 'sell' }] });
const same = (x: Pick<Parted, 'engine' | 's' | 'go'>, months = 3) => {
  const { engine, s } = x, copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(engine.hash(s));
  x.go(months);
  x.go(months, copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
};

describe('the rest of a loan the bank sold parts of', () => {
  it('goes whole to a bank or to investors at the price they bid, and the parts sold before go on with it', () => {
    const buyers = new Set<string>();
    for (const seed of ['TRADES-1', 'PARTS-2', 'PARTS-3']) {
      const x = parted({ seed }), { s, engine, c } = x;
      const was = need(titleOf(x)), twin = engine.load(engine.save(s));
      sell(x);
      x.go();
      x.go(1, twin);
      x.submit({ loanActions: [] });
      const rest = need(fileOf(x, twin)), part = need(titleOf(x)), other = need(titleOf(x, twin)), month = s.meta.monthIndex - 1;
      expect(fileOf(x)).toBeUndefined();
      // The earlier buyers have what they would have had: only whom they are paid by has changed.
      expect([part.balance, part.shares]).toEqual([other.balance, other.shares]);
      expect(part.follows).toBeUndefined();
      expect(part.joined).toMatchObject({ listing: { month, right: 'whole', lot: { material: x.file.id, principal: rest.balance } } });
      // The loan leaves the bank's book at its face, for the cash it was bid.
      expect(x.owed('ci_term', twin) - x.owed('ci_term')).toBe(rest.balance);
      const row = need(engine.loanMarket(s)?.results.find(r => r.side === 'sell'));
      expect(row).toMatchObject({ reason: 'filled', asked: rest.balance / 100, filled: rest.balance / 100 });
      expect(x.posted('loans.poolSold', x.cash)).toBe(Math.round(row.cash * 100));
      expect(Number(s.bank.loans.allowance[rest.product])).toBeLessThan(Number(twin.bank.loans.allowance[rest.product]));
      const whole = x.rights().find(r => r.loan.listing.month === month && r.loan.listing.lot.material === x.file.id && r.loan.listing.right === 'whole')?.loan;
      buyers.add(whole ? 'bank' : 'investors');
      expect(part.joined?.buyer).toBe(whole ? whole.shares[0]?.owner : 'outside');
      expect(industryFailures(x.model, need(s.industry))).toEqual([]);
      // From here both have the same share of the loan every month, and the fee is no longer the bank's.
      const from = { part: part.balance, whole: whole?.balance ?? 0 };
      for (let m = 0; m < 8 && titleOf(x); m++) {
        const old = need(titleOf(x));
        x.go();
        const books = need(x.journals.at(-1));
        x.go(1, twin);
        const now = titleOf(x), left = whole && x.rights().find(r => r.loan.id === whole.id)?.loan;
        if (left && now) expect(Math.abs(now.balance / from.part - left.balance / from.whole)).toBeLessThan(1e-5);
        if (now) expect(now.balance).toBeLessThan(old.balance);
        expect(x.posted('loans.servicingFees', x.cash)).toBeLessThan(x.posted('loans.servicingFees', x.cash, undefined, twin));
        expect(industryFailures(x.model, need(s.industry))).toEqual([]);
        if (whole && now && m === 0) {
          const { servicingFee } = c.config.sales.participations;
          const at = books.filter(j => j.bank === whole.shares[0]?.owner && j.book === need(x.rights().find(r => r.loan.id === whole.id)).book);
          expect(at).toHaveLength(1);
          // By hand: a twelfth of the year’s fee on what the parts owed on average, less what of it is behind.
          expect(Math.abs(Number(at[0]?.fees) - (old.balance + now.balance) / 24 * servicingFee)).toBeLessThan((old.balance * servicingFee) / 12 / 100);
        }
      }
      expect(was.shares.map(p => p.original)).toEqual(part.shares.map(p => p.original));
      same(x);
    }
    expect([...buyers].sort()).toContain('bank');
  });

  it.each(['behind', 'eased', 'given economy'] as const)('leaves by the sales desk where the market does not take it, and the parts go on: %s', how => {
    const x = parted(), { s, engine } = x;
    const file = need(fileOf(x));
    if (how === 'behind') for (let m = 0; m < 12 && need(fileOf(x)).stage !== LATE.days60; m++) {
      need(fileOf(x)).health = 30;
      x.go();
    }
    if (how === 'eased') file.modified = true;
    const now = need(fileOf(x)), before = need(titleOf(x)), sold = now.balance;
    if (how === 'behind') expect(now.stage).toBe(LATE.days60);
    sell(x);
    if (how === 'given economy') engine.playAlong(s, consensusPath(need(s.macro).outlook), 1);
    else x.go();
    x.submit({ loanActions: [] });
    expect(fileOf(x)).toBeUndefined();
    const cash = s.bank.loans.sales.month.poolProceeds.reduce((a, b) => a + b, 0);
    expect(cash).toBeGreaterThanOrEqual(0);
    expect(cash).toBeLessThan(sold);
    const after = need(titleOf(x));
    expect(after.joined).toMatchObject({ buyer: 'outside', ...(how === 'behind' && { stage: LATE.days60 }) });
    // What is behind is not paid down on time; what pays is, and is not taken for paid off.
    expect(after.balance).toBeLessThanOrEqual(before.balance);
    expect(after.balance).toBeGreaterThan(before.balance * 0.6);
    expect(industryFailures(x.model, need(s.industry))).toEqual([]);
    expect(x.posted('loans.servicingFees', x.cash)).toBe(0);
    same(x, 6);
  });

  it('is saved with the sale it went with, and refused where that is not laid out', () => {
    const x = parted(), { s, engine } = x;
    sell(x);
    x.go();
    const { joined } = need(titleOf(x)), good = need(joined);
    expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
    for (const bad of [{ buyer: 1e6 }, { buyer: 'player' }, { stage: 9 }, { listing: { ...good.listing, right: 'part' } }, { listing: { ...good.listing, month: s.meta.monthIndex + 4 } }]) {
      const game = engine.load(engine.save(s));
      Object.assign(need(titleOf(x, game)), { joined: { ...good, ...bad } });
      expect(() => engine.load(engine.save(game)), JSON.stringify(bad)).toThrow();
    }
  });
});

/** Totals of what the bank holds by title, cents. */
const held = (g: GameState) => (g.bank.loans.matched?.products ?? []).reduce((n, m) => ({ face: n.face + m.face, basis: n.basis + m.premium - m.discount, acl: n.acl + m.acl }), { face: 0, basis: 0, acl: 0 });

describe('a part bought of another bank’s loan', () => {
  const takers = new Set<string>();
  it.each([['TRADES-1', 0], ['TRADES-2', 0], ['OFF-1', 300e6], ['OFF-2', 300e6]] as const)('is sold on whole at the price bid, and every book ties: %s', (seed, office) => {
    const x = buyer({ seed, ...(office && { office }) }), { s, engine, c, id } = x;
    x.submit({ participationOrders: [] });
    x.go();
    const twin = engine.load(engine.save(s)), loan = need(x.bought()[0]).loan, product = need(c.loans[loan.listing.lot.product]).id;
    x.submit({ loanActions: [{ loan: 0, action: 'sell', title: id }] });
    expect(engine.loanMarket(s)?.held.find(t => t.id === id)?.selling).toBe(true);
    x.go(1, twin);
    const others = x.journals.length;
    x.go();
    x.submit({ loanActions: [] });
    const row = need(engine.loanMarket(s)?.results.find(r => r.side === 'sell'));
    // The month was the bank's: what it had left at the end of it is what it sold.
    const month = s.meta.monthIndex - 1, now = need(x.rights().find(r => r.loan.id === id)).loan, other = need(x.rights(twin).find(r => r.loan.id === id)).loan;
    const at = other.shares.findIndex(y => y.owner === 'player'), all = held(twin), rest = held(s);
    const mine = { face: Number(matchedBalances(other)[at]), basis: need(other.shares[at]).basis, acl: all.acl - rest.acl };
    expect(row).toMatchObject({ reason: 'filled', asked: mine.face / 100, filled: mine.face / 100 });
    // What else it holds by title stays as it was.
    expect(rest).toMatchObject({ face: all.face - mine.face, basis: all.basis - mine.basis });
    expect(mine.acl).toBeGreaterThan(0);
    if (x.bought(twin).length === 1) expect(rest).toEqual({ face: 0, basis: 0, acl: 0 });
    expect(x.posted('loans.matchedService', x.cash)).toBe(x.posted('loans.matchedService', x.cash, month, twin));
    const cash = x.posted('loans.matchedSale', x.cash);
    expect(cash).toBe(Math.round(row.cash * 100));
    expect(x.posted('loans.matchedSale', need(c.loans.find(p => p.id === product)).ledger.balance)).toBe(-mine.face);
    // By hand: what it brought, less what it was carried at.
    expect(x.posted('loans.matchedSale', c.roles.loanSaleGains)).toBe(-(cash - mine.face - mine.basis));
    const p = loan.listing.lot.product;
    expect(Number(twin.bank.loans.allowance[p]) - Number(s.bank.loans.allowance[p])).toBe(mine.acl);
    // One place of the right has a new holder, on its own terms. No cent of the loan moved.
    expect(now.balance).toBe(other.balance);
    expect(now.shares.filter((_, i) => i !== at)).toEqual(other.shares.filter((_, i) => i !== at));
    const share = need(now.shares[at]);
    expect(share).toMatchObject({ original: 'player', basis: cash - mine.face });
    takers.add(row.banks ? 'bank' : 'investors');
    if (row.banks) {
      expect(typeof share.owner).toBe('number');
      expect(need(x.journals[others]).filter(j => j.bank === share.owner).reduce((n, j) => n + j.spent, 0)).toBeGreaterThanOrEqual(cash);
    } else expect(share.owner).toBe('outside');
    expect(s.changes.filter(e => e.month === month && e.control === 'loan.sell')).toHaveLength(1);
    expect(industryFailures(x.model, need(s.industry))).toEqual([]);
    same(x, 6);
  });

  it('has been taken by banks and by investors', () => {
    expect([...takers].sort()).toEqual(['bank', 'investors']);
  });

  it('goes to investors at its grade’s price where it is behind, or where no bank is there to bid', () => {
    for (const how of ['behind', 'given economy'] as const) {
      const x = buyer(), { s, engine, id, c } = x;
      x.submit({ participationOrders: [] });
      x.go();
      const { matched } = s.bank.loans;
      if (how === 'behind' && matched) {
        // As its month would leave it once most of the right had stopped paying.
        const loan = need(x.bought()[0]).loan, m = need(matched.products[loan.listing.lot.product]);
        s.bank.loans.matched = { ...matched, positions: [], products: matched.products.map(y => y === m ? { ...y, pastDue: y.face, lateBasis: y.premium - y.discount } : y) };
      }
      const twin = engine.load(engine.save(s));
      for (const g of [s, twin]) {
        x.submit({ loanActions: g === s ? [{ loan: 0, action: 'sell', title: id }] : [] }, g);
        if (how === 'given economy') engine.playAlong(g, consensusPath(need(g.macro).outlook), 1);
        else x.go(1, g);
      }
      const left = held(twin).face, cash = x.posted('loans.matchedSale', x.cash), { discount } = c.config.material.actions.sale;
      expect(held(s).face).toBe(0);
      const tier = need(x.rights().find(r => r.loan.id === id)).loan.listing.lot.tier, grade = how === 'behind' ? c.tiers + 2 : tier;
      expect(cash / left).toBeCloseTo(1 - Number(discount[grade]), 2);
      expect(need(x.rights().find(r => r.loan.id === id)).loan.shares.some(y => y.owner === 'outside')).toBe(true);
      expect(industryFailures(x.model, need(s.industry))).toEqual([]);
      same(x);
    }
  });

  it('is sold in a forecast at its grade’s price, and is no order once it is gone', () => {
    const x = buyer(), { s, engine, id } = x;
    x.submit({ participationOrders: [] });
    x.go();
    x.submit({ loanActions: [{ loan: 0, action: 'sell', title: id }] });
    const f = engine.forecastState(s);
    engine.advanceMonth(f);
    expect(held(f)).toEqual({ face: 0, basis: 0, acl: 0 });
    expect(x.posted('loans.matchedSale', x.cash, s.meta.monthIndex, f)).toBeGreaterThan(0);
    engine.advanceMonth(f);
    const twice = { loan: 0, action: 'sell', title: id } as const;
    expect(engine.submitDecisions(s, { loanActions: [twice, twice] })).toMatchObject({ ok: false, issues: [{ control: 'loanActions.1.again' }] });
    x.go();
    expect(engine.submitDecisions(s, { loanActions: [twice] })).toMatchObject({ ok: false, issues: [{ control: 'loanActions.0.title' }] });
  });
});

describe('a loan held by title sold beside the bank’s other business', () => {
  it('goes to a bank from a bank that leads a credit, whatever else the month settles', () => {
    const x = agent(), { s, engine } = x, buyers: unknown[] = [];
    for (let k = 0; k < 6; k++) {
      x.sign(0.5);
      x.go();
      x.submit({ participationOrders: [] });
      const id = engine.loanMarket(s)?.held[0]?.id, led = x.led().find(r => r.loan.primary?.paying)?.loan.primary?.loan;
      if (id === undefined) continue;
      for (const more of led === undefined ? [[]] : [[], [{ loan: Number(led), action: 'participate' as const, share: 0.2 }]]) {
        const g = engine.load(engine.save(s));
        x.submit({ loanActions: [{ loan: 0, action: 'sell', title: id }, ...more] }, g);
        x.go(1, g);
        buyers.push(x.rights(g).find(r => r.loan.id === id)?.loan.shares.map(y => y.owner).find(owner => owner !== 'player'));
        expect(x.bought(g).some(r => r.loan.id === id)).toBe(false);
      }
    }
    expect(buyers.filter(b => typeof b === 'number').length).toBeGreaterThan(1);
  });

  it('goes with a share of the bank’s own loans of its kind', () => {
    let both = 0;
    for (const seed of ['TRADES-1', 'TRADES-3']) for (const wait of [1, 3]) {
      const x = buyer({ seed }), { s, engine, id } = x;
      x.submit({ participationOrders: [] });
      x.go(wait);
      x.submit({ loanActions: [{ loan: 0, action: 'sell', title: id }], poolSales: [{ product: 'ci_term', share: 0.1, kind: 'paying' }] });
      x.go();
      x.submit({ loanActions: [], poolSales: [] });
      if (engine.loanMarket(s)?.results.filter(r => r.side === 'sell' && r.reason === 'filled').length === 2) both++;
      same(x, 2);
    }
    expect(both).toBeGreaterThan(0);
  });
});

it('lets loans the bank sold parts of follow a given economy, apart from the loans they stand among', () => {
  const x = open({ seed: 'P-1' }), { s, engine } = x;
  let most = 0;
  for (let k = 0; k < 11; k++) {
    const whole = s.bank.loans.material.loans.filter(f => f.stage === -1 && f.share === 1 && !f.modified && f.made < s.meta.monthIndex);
    x.submit({ loanActions: whole.slice(0, 2).map(f => ({ loan: f.id, action: 'participate' as const, share: 0.4 })) });
    x.go();
    x.submit({ loanActions: [] });
    const shared = s.bank.loans.material.loans.filter(f => f.titled).length;
    if (shared <= most) continue;
    most = shared;
    const g = engine.load(engine.save(s));
    engine.playAlong(g, consensusPath(need(g.macro).outlook), 3);
    expect(g.bank.loans.material.loans.filter(f => f.titled).length).toBe(shared);
  }
  expect(most).toBeGreaterThan(3);
});

describe('a late loan given new terms and sold in the month another loan of its cohort is sold', () => {
  it.each(['sell', 'participate', 'pool'] as const)('leaves the other’s own terms as they were: %s', how => {
    let both = 0;
    for (const seed of ['TRADES-1', 'PARTS-2']) {
      const x = open({ seed }), { s, engine } = x;
      for (let k = 0; k < 9; k++) {
        x.go();
        const files = s.bank.loans.material.loans.filter(f => f.stage === -1 && f.share === 1 && !f.modified && f.made < s.meta.monthIndex);
        const [late, other] = files.flatMap(a => files.filter(b => b.id !== a.id && b.product === a.product && b.tier === a.tier && b.cohort === a.cohort).map(b => [a, b]))[0] ?? [];
        if (!late || !other) continue;
        // It falls behind in the month.
        const g = engine.load(engine.save(s));
        need(g.bank.loans.material.loans.find(f => f.id === late.id)).health = 30;
        x.go(1, g);
        if (g.bank.loans.material.loans.find(f => f.id === late.id)?.stage === -1 || g.bank.loans.material.loans.find(f => f.id === other.id)?.stage !== -1) continue;
        const product = need(x.c.loans[late.product]).id;
        x.submit({ loanActions: [{ loan: late.id, action: 'restructure' }, { loan: late.id, action: 'sell' },
          ...(how === 'pool' ? [] : [{ loan: other.id, action: how, ...(how === 'participate' && { share: 0.4 }) }])],
        ...(how === 'pool' && { poolSales: [{ product, share: 0.2, kind: 'paying' as const }] }) }, g);
        x.go(1, g);
        expect(g.bank.loans.material.loans.some(f => f.id === late.id)).toBe(false);
        if (engine.loanMarket(g)?.results.some(r => r.side === 'sell' && r.filled > 0)) both++;
        x.go(2, g);
        break;
      }
    }
    expect(both).toBeGreaterThan(0);
  });
});

it('reviews a loan the bank leads once a month, whatever else it sells in it', () => {
  const x = agent(), { s } = x;
  x.submit({ loanActions: [], material: { program: 'none' } });
  const own = () => s.bank.loans.material.loans.find(f => f.agent === undefined && f.stage === -1 && f.made < s.meta.monthIndex);
  const led = () => need(s.bank.loans.material.loans.find(f => f.agent !== undefined));
  while (!own() || s.meta.monthIndex - led().reviewed < x.c.config.material.review.watchEveryMonths) x.go();
  // Its fortunes have changed since its file was last read, and the other goes by the bank's own desk.
  led().health = 3;
  const other = need(own());
  other.modified = true;
  const { id, reviewed } = led(), twin = structuredClone(s);
  x.submit({ loanActions: [{ loan: id, action: 'watch' }, { loan: other.id, action: 'sell' }] });
  x.go();
  expect(led()).toMatchObject({ id, reviewed, watch: true });
  expect(s.bank.loans.material.loans.some(f => f.id === other.id)).toBe(false);
  x.submit({ loanActions: [{ loan: id, action: 'watch' }] }, twin);
  x.go(1, twin);
  expect(s.bank.loans.material.month.reviews).toBe(twin.bank.loans.material.month.reviews);
});
