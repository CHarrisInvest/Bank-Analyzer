/** The player's own sales and purchases in the live month: bid for by the
 * other banks, paid for on both books and serviced to the last cent.
 * Invented banks. Every invariant is asserted at every month end. */
import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { markets, setup } from '../bin/treasury';
import { leafOf } from '../src/accounting/coa';
import { consensusPath, createEngine, industryFailures, type DecisionPatch, type GameState } from '../src/index';
import type { advanceLoanMonth, LoanAttempt } from '../src/game/loan-attempt';
import type { LoanJournal } from '../src/game/month/loans';
import type { fundLoanTrades } from '../src/industry/loan-funding';
import { matchedBalances, positionBalances } from '../src/industry/matched-loans';
import { fixtureAssets } from './macro-fixture';
import { last, mandate, need } from './syndication-fixture';
import { lockTermPipeline, participantIndustry } from './syndication-funding';

/** Each attempt at a month, and a hand on what happens as it settles. */
const month = vi.hoisted(() => ({ attempts: 0, run: null as null | ((buyers: number[]) => number[]), refuse: null as null | ((n: number, attempt: unknown, ctx: unknown) => void) }));
vi.mock('../src/game/loan-attempt', async (load) => {
  const real = await load<{ advanceLoanMonth: typeof advanceLoanMonth }>();
  return { ...real, advanceLoanMonth: ((state, runner, market) => {
    month.attempts = 0;
    return real.advanceLoanMonth(state, runner, market && { ...market, build(attempt: LoanAttempt) {
      const n = ++month.attempts;
      return market.build({ ...attempt, deliver(ctx, claims) {
        month.refuse?.(n, attempt, ctx);
        return attempt.deliver(ctx, claims);
      } });
    } });
  }) as typeof advanceLoanMonth };
});

/** A run on a bank that comes as its trades settle: it can buy nothing. */
vi.mock('../src/industry/loan-funding', async (load) => {
  const real = await load<{ fundLoanTrades: typeof fundLoanTrades }>();
  return { ...real, fundLoanTrades: ((model, state, tick, order, opening, failed) => {
    const buyers = order.deliveries.filter(d => d.match.listing.lot.owner === 'player').flatMap(d => d.match.fills.flatMap(f => typeof f.buyer === 'number' ? [f.buyer] : []));
    for (const bank of month.run?.(buyers) ?? []) state.runMonths[bank] = 1;
    return real.fundLoanTrades(model, state, tick, order, opening, failed);
  }) as typeof fundLoanTrades };
});

const ELM = 4, FIR = 5, GROVE = 6;
type Order = { offer: number; amount: number; diligence?: string };

/** As in the test of the other banks' own trades: Elm and Fir have business
 * loans to sell, and Grove has room for them. */
function open(o: { config?: BankConfig; county?: boolean; seed?: string } = {}) {
  const journals: LoanJournal[] = [];
  const engine = createEngine(o.config ?? bankConfig, { checkInvariants: true, observeLoanJournal: rows => journals.push(rows),
    assets: { ...fixtureAssets(), industry: participantIndustry(), ...(o.county !== false && { markets }) } });
  const model = need(engine.industry), c = engine.catalog, s = engine.newGame({ ...setup, seed: o.seed ?? 'TRADES-1' });
  for (const [bank, more] of [[ELM, -400e6], [FIR, -300e6], [GROVE, 300e6]] as const) {
    const ci = model.column('loanCi'), homes = model.column('loanMortgage');
    ci[bank] = Number(ci[bank]) + more;
    homes[bank] = Number(homes[bank]) - more;
  }
  const go = (n = 1, g = s) => { for (let i = 0; i < n; i++) engine.advanceMonth(g); };
  const submit = (patch: DecisionPatch, g = s) => expect(engine.submitDecisions(g, patch)).toEqual({ ok: true, issues: [] });
  /** Signs for `share` of the most the bank may take of each offer. */
  function sign(share: number, diligence = 'none', g = s): Order[] {
    const orders = engine.participations(g).offers.filter(x => x.most > 0)
      .map(x => ({ offer: x.id, amount: Math.floor(x.most * share), diligence }));
    submit({ participationOrders: orders }, g);
    return orders;
  }
  const rights = (g: GameState = s) => g.industry?.matched?.rights ?? [];
  const bought = (g: GameState = s) => rights(g).filter(r => r.loan.shares.some(x => x.owner === 'player'));
  const sold = (g: GameState = s) => rights(g).filter(r => r.loan.listing.lot.owner === 'player');
  /** The month just closed, by the source of the entry and the account. */
  function posted(source: string, code: string, m = s.meta.monthIndex - 1, g = s) {
    const at = leafOf(c.chart, code);
    return g.bank.ledger.journal.filter(e => e.period === m && e.source === source)
      .flatMap(e => e.lines).reduce((n, l) => l.account === at ? n + l.amount : n, 0);
  }
  /** Cents owed on the bank's paying loans of a product. */
  const owed = (product: string, g = s) => {
    const p = c.loans.findIndex(x => x.id === product), { grid } = g.bank.loans, n = grid.tiers * grid.buckets;
    return grid.balance.slice(p * n, (p + 1) * n).reduce((a, b) => a + b, 0);
  };
  /** Its capital gone, and owed to someone: closed at this month's end. */
  function ruin(bank: number) {
    const { sheet } = need(s.industry), L = model.sheet.count, at = bank * L, owed = at + model.sheet.columns.indexOf('otherLiabilities');
    const equity = model.sheet.equity.reduce((n, i) => n + Number(sheet[at + i]), 0) + 50e6;
    sheet[at + model.sheet.retainedEarnings] = Number(sheet[at + model.sheet.retainedEarnings]) - equity;
    sheet[owed] = Number(sheet[owed]) + equity;
  }
  return { ruin, engine, model, c, s, journals, go, submit, sign, rights, bought, sold, posted, owed, cash: c.roles.cash };
}

/** The first month whose signed purchase is won. */
function buyer(o: Parameters<typeof open>[0] = {}, diligence = 'none') {
  const x = open(o);
  for (let m = 0; m < 14 && !x.bought().length; m++) {
    x.sign(0.5, diligence);
    x.go();
  }
  const right = need(x.bought()[0]);
  return { ...x, id: right.loan.id };
}

describe('loans the player buys', () => {
  it('shows only what the other banks have to sell, for the month to come', () => {
    const x = open();
    let seen = 0;
    for (let m = 0; m < 8; m++) {
      x.go();
      const files = x.s.programs.participations.offers;
      for (const f of files) {
        if (!('listing' in f)) throw Error('An offer with no bank behind it');
        const { lot, month: made } = f.listing as { lot: { owner: number; partial: number; principal: number }; month: number };
        expect(f.lead).toBe('bank:' + lot.owner);
        expect(made).toBe(x.s.meta.monthIndex);
        expect(f.expires).toBe(made);
        expect(f.amount).toBeLessThanOrEqual(lot.partial || lot.principal);
        seen++;
      }
      for (const view of x.engine.participations(x.s).offers) {
        expect(x.model.banks.some(b => b.name === view.lead)).toBe(true);
        expect(view.borrower).not.toContain(':');
      }
    }
    expect(seen).toBeGreaterThan(3);
  });

  it.each([true, false])('pays the seller what it bid at the month’s end, and no one else, county markets %s', county => {
    const x = buyer({ county }), { s, c } = x, m = s.meta.monthIndex - 1;
    const { loan } = need(x.bought()[0]), mine = need(loan.shares.find(p => p.owner === 'player'));
    const seller = Number(loan.listing.lot.owner), account = need(c.loans[loan.listing.lot.product]).ledger.balance;
    expect(mine.cost).toBe(Math.round(mine.face * mine.price));
    expect(x.posted('loans.matchedPurchase', x.cash)).toBe(-mine.cost);
    expect(x.posted('loans.matchedPurchase', account)).toBe(mine.face);
    expect(s.bank.loans.matched).toMatchObject({ month: m, rights: 1 });
    expect(need(s.bank.loans.matched).products[loan.listing.lot.product]?.face).toBe(mine.face);
    // The bank's cash and every other bank's: only outside buyers of whole slices add to it.
    const journal = need(x.journals.at(-1)), outside = x.rights().every(r => r.loan.month !== m || r.loan.listing.right === 'part');
    expect(journal.some(r => r.bank === seller)).toBe(true);
    const net = journal.reduce((n, r) => n + r.cash, 0);
    if (outside) expect(net).toBeGreaterThanOrEqual(mine.cost);
    expect(x.engine.participations(s).bought).toMatchObject({ kept: 1, month: { bought: mine.face / 100, diligence: 0, declined: 0 } });
    expect(industryFailures(x.model, need(s.industry))).toEqual([]);
  });

  it('collects its share of every payment, loss and recovery until nothing is owed', () => {
    const x = buyer(), { s, c, id } = x;
    let was = need(x.bought()[0]).loan, paid = 0, lost = 0, months = 0;
    const slot = was.shares.findIndex(p => p.owner === 'player'), face = Number(matchedBalances(was)[slot]);
    const product = was.listing.lot.product, { ledger } = need(c.loans[product]);
    // A short loan reaches its end inside the test; a longer one goes on being paid.
    for (; months < 40 && was; months++) {
      x.go();
      const now = x.bought().find(r => r.loan.id === id)?.loan;
      const before = Number(matchedBalances(was)[slot]), after = now ? Number(matchedBalances(now)[slot]) : 0;
      const principal = -x.posted('loans.matchedService', ledger.balance);
      const interest = -x.posted('loans.matchedService', ledger.interestIncome);
      const charged = x.posted('loans.matchedService', c.roles.allowance), cash = x.posted('loans.matchedService', x.cash);
      expect(principal).toBe(before - after);
      expect(interest).toBeGreaterThan(0);
      // Never more than a month's interest at the note's own rate, with the discount earned beside it.
      const basis = Number(was.shares[slot]?.basis) - Number(now?.shares[slot]?.basis ?? 0);
      expect(interest + basis).toBeLessThan(before * (was.listing.lot.coupon + 0.03) * 31 / 360);
      // Cash in, by hand: principal and interest, less what was charged to the allowance and the discount earned.
      const gain = -x.posted('loans.matchedService', c.roles.loanSaleGains), fee = -x.posted('loans.matchedService', c.roles.loanServicingFees);
      expect(cash).toBe(principal + interest + gain + fee - charged + basis);
      expect(need(s.bank.loans.matched).products[product]?.face).toBe(after);
      paid += principal;
      lost += charged;
      if (!now) break;
      was = now;
    }
    expect(paid).toBeGreaterThan(face / 4);
    expect(lost).toBeGreaterThan(0);
    // Its pass-through account holds nothing at any month's end.
    expect(s.bank.ledger.balances[leafOf(c.chart, '2377')]).toBe(0);
  });

  const lemon: BankConfig = structuredClone(bankConfig);
  Object.assign(lemon.programs.participations.lemons, { share: 1 });
  for (const level of lemon.programs.participations.diligence) if (level.id === 'thorough') Object.assign(level, { catches: 1 });

  it('walks away after looking, for what the look cost', () => {
    const x = open({ config: lemon });
    let declined = 0;
    for (let m = 0; m < 14 && !declined; m++) {
      x.sign(0.5, 'thorough');
      x.go();
      declined = x.s.programs.participations.month.declined;
      const spent = x.s.programs.participations.month.diligence;
      expect(x.posted('loans.diligence', x.cash) + spent).toBe(0);
      if (declined) expect(spent % 1_800_000).toBe(0);
    }
    expect(declined).toBeGreaterThan(0);
    expect(x.bought()).toEqual([]);
    expect(x.posted('loans.matchedPurchase', x.cash)).toBe(0);
  });

  it('looks at nothing it could not pay to look at', () => {
    const config: BankConfig = structuredClone(bankConfig);
    for (const level of config.programs.participations.diligence) Object.assign(level, { cost: 1e9 });
    const x = open({ config });
    let short = 0;
    for (let m = 0; m < 14 && !short; m++) {
      x.sign(0.5);
      x.go();
      expect(x.posted('loans.diligence', x.cash)).toBe(0);
      short = x.s.alerts.filter(a => a.kind === 'loansTurnedAway').length;
    }
    expect(short).toBeGreaterThan(0);
    expect(x.bought()).toEqual([]);
  });

  it('loses to a bank that bids more, and pays nothing', () => {
    const x = open();
    let lost = 0;
    for (let m = 0; m < 12; m++) {
      const orders = x.sign(0.1), before = x.bought().length;
      const wanted = x.s.programs.participations.offers.filter(f => orders.some(o => o.offer === f.id))
        .flatMap(f => 'listing' in f ? [(f.listing as { lot: { owner: number; cell: number; tier: number } }).lot] : []);
      const at = x.s.meta.monthIndex;
      x.go();
      if (x.bought().length > before || !wanted.length) continue;
      expect(x.posted('loans.matchedPurchase', x.cash)).toBe(0);
      if (wanted.some(l => x.rights().some(r => r.loan.listing.month === at && r.loan.listing.lot.owner === l.owner &&
        r.loan.listing.lot.cell === l.cell && r.loan.listing.lot.tier === l.tier))) lost++;
    }
    expect(lost).toBeGreaterThan(0);
  });

  it('withdraws what the player cannot pay for, looks once and draws nothing again', () => {
    // The month in which the first purchase is won, played over with the money gone.
    const x = open();
    let kept: ReturnType<typeof x.engine.save> | undefined;
    for (let m = 0; m < 14 && !x.bought().length; m++) {
      x.sign(0.5, 'standard');
      kept = x.engine.save(x.s);
      x.go();
    }
    const fee = x.s.programs.participations.month.diligence, won = x.bought().length;
    expect([won, fee]).toEqual([1, 600_000]);
    const s = x.engine.load(need(kept));
    let refused = 0;
    month.refuse = (n, attempt, ctx) => {
      if (n > 1) return;
      refused++;
      (attempt as LoanAttempt).unfunded(ctx as never);
    };
    try { x.go(1, s); } finally { month.refuse = null; }
    expect(refused).toBe(1);
    expect(month.attempts).toBeGreaterThan(1);
    expect(x.bought(s)).toEqual([]);
    expect(s.programs.participations.month).toEqual({ diligence: fee, declined: 0 });
    expect(x.posted('loans.diligence', x.cash, s.meta.monthIndex - 1, s)).toBe(-fee);
    // The same borrowers, and the same luck, as where it was won.
    expect(s.bank.loans.material.loans.map(f => [f.borrower, f.balance, f.stage])).toEqual(x.s.bank.loans.material.loans.map(f => [f.borrower, f.balance, f.stage]));
    expect(s.meta.rng).toEqual(x.s.meta.rng);
    x.go(6, s);
  });

  it('is the same through a save in the middle of a title’s life', () => {
    const x = buyer();
    x.go(2);
    const twin = x.engine.load(x.engine.save(x.s));
    expect(x.engine.hash(twin)).toBe(x.engine.hash(x.s));
    x.go(8);
    x.go(8, twin);
    expect(x.bought().length).toBe(1);
    expect(x.engine.hash(twin)).toBe(x.engine.hash(x.s));
  });

  it('goes on being paid where the bank that sold it fails', () => {
    const config: BankConfig = { ...bankConfig, resolution: { ...bankConfig.resolution, bidders: { ...bankConfig.resolution.bidders, most: 0 } } };
    const x = buyer({ config }), { s } = x, { loan } = need(x.bought()[0]), seller = Number(loan.listing.lot.owner);
    x.ruin(seller);
    x.go();
    expect(need(s.industry).closed[seller]).not.toBe(-1);
    const after = need(x.bought().find(r => r.loan.id === x.id)).loan;
    expect(after.shares.some(p => p.owner === seller)).toBe(false);
    expect(after.shares.find(p => p.owner === 'player')?.face).toBe(loan.shares.find(p => p.owner === 'player')?.face);
    x.go(6);
    expect(need(x.bought()[0]).loan.balance).toBeLessThan(after.balance);
  });
});

describe('loans the player sells', () => {
  const pool = (share: number, product = 'ci_term'): DecisionPatch => ({ poolSales: [{ product, share, kind: 'paying' }] });

  it.each([[true, 'ci_term'], [false, 'auto_direct']] as const)('delivers a pool to the banks that bid for it, and what is left over to investors, county markets %s', (county, id) => {
    const x = open({ county }), { s, c } = x;
    let banks = 0, investors = 0;
    x.go(8);
    for (let k = 0; k < 4; k++) {
      x.submit(pool(0.3, id));
      const before = new Set(x.sold().map(r => r.loan.id)), twin = x.engine.load(x.engine.save(s));
      x.submit({ poolSales: [] }, twin);
      x.go();
      x.go(1, twin);
      const p = c.loans.findIndex(l => l.id === id), done = s.bank.loans.sales.month;
      const made = x.sold().filter(r => !before.has(r.loan.id)), face = made.reduce((n, r) => n + r.loan.balance, 0);
      const amount = Number(done.poolSold[p]), got = Number(done.poolProceeds[p]);
      expect(amount).toBeGreaterThan(0);
      // Every cent sold left the book, and nothing else did.
      expect(x.owed(id, twin) - x.owed(id)).toBe(amount);
      expect(x.posted('loans.poolSold', x.cash)).toBe(got);
      expect(face).toBeLessThanOrEqual(amount);
      const cost = made.reduce((n, r) => n + r.loan.shares.reduce((k, y) => k + y.cost, 0), 0);
      expect(cost).toBeLessThanOrEqual(got);
      if (face) banks++;
      if (face < amount) investors++;
      for (const { loan } of made) expect(loan.shares).toHaveLength(1);
      expect(s.changes.filter(y => y.control === 'sale.paying.' + id)).toMatchObject([{ to: amount }]);
    }
    expect(banks).toBeGreaterThan(0);
    // Outside the county markets the two that want these loans take all of them.
    if (county) expect(investors).toBeGreaterThan(0);
  });

  it('keeps on its own books what no one takes', () => {
    const x = open(), { s, c } = x;
    x.go(7);
    x.submit(pool(0.3));
    const twin = x.engine.load(x.engine.save(s));
    x.submit({ poolSales: [] }, twin);
    x.go(1, twin);
    // Every slice is found pledged as it is delivered, one after another.
    month.refuse = (n, attempt, ctx) => {
      const a = attempt as LoanAttempt & { player?: boolean };
      const sold = a.deliverSales(ctx as never, new Map())?.deliveries[0];
      if (sold) a.withdraw(ctx as never, sold.original, 'pledge');
      expect(n).toBeGreaterThan(0);
    };
    try { x.engine.advanceMonth(s); } finally { month.refuse = null; }
    expect(month.attempts).toBeGreaterThan(1);
    expect(s.meta.monthIndex).toBe(8);
    expect(x.owed('ci_term')).toBe(x.owed('ci_term', twin));
    expect(Number(s.bank.loans.sales.month.poolSold[c.loans.findIndex(l => l.id === 'ci_term')])).toBe(0);
    expect(s.bank.loans.material).toEqual(twin.bank.loans.material);
    expect(s.meta.rng).toEqual(twin.meta.rng);
  });

  it('sells a named loan whole, to one buyer at the price of its grade', () => {
    const x = open(), { s } = x;
    x.go(8);
    const file = structuredClone(need(s.bank.loans.material.loans.find(f => f.stage === -1 && !f.modified && f.made < 7)));
    x.submit({ loanActions: [{ loan: file.id, action: 'sell' }] });
    const twin = x.engine.load(x.engine.save(s));
    x.submit({ loanActions: [] }, twin);
    x.go();
    x.go(1, twin);
    const left = need(twin.bank.loans.material.loans.find(f => f.id === file.id));
    expect(s.bank.loans.material.loans.some(f => f.id === file.id)).toBe(false);
    expect(x.owed('ci_term', twin) - x.owed('ci_term')).toBe(left.balance);
    const got = x.posted('loans.poolSold', x.cash), right = x.sold().find(r => r.loan.listing.borrower === file.borrower);
    expect(got).toBeGreaterThan(left.balance * 0.7);
    if (right) expect(right.loan.shares).toMatchObject([{ face: left.balance, cost: got }]);
    // The others go on as they would have.
    expect(s.bank.loans.material.loans).toEqual(twin.bank.loans.material.loans.filter(f => f.id !== file.id));
    x.go(4);
  });

  it('is played over where a buyer cannot pay, on the same luck, and sold to those that can', () => {
    const x = open(), { s, c } = x, p = c.loans.findIndex(l => l.id === 'ci_term');
    x.go(8);
    for (;;) {
      expect(s.meta.monthIndex).toBeLessThan(16);
      x.submit(pool(0.5));
      const twin = x.engine.load(x.engine.save(s)), plain = x.engine.load(x.engine.save(s));
      x.submit({ poolSales: [] }, plain);
      x.go();
      const buyer = x.sold().find(r => r.loan.month === s.meta.monthIndex - 1)?.loan.shares[0]?.owner;
      if (typeof buyer !== 'number') continue;
      month.run = buyers => buyers.includes(buyer) ? [buyer] : [];
      try { x.go(1, twin); } finally { month.run = null; }
      expect(month.attempts).toBe(2);
      x.go(1, plain);
      // The bank under a run is as it was, and its slices went to others.
      expect(need(twin.industry).runMonths[buyer]).toBe(0);
      expect(x.sold(twin).some(r => r.loan.month === s.meta.monthIndex - 1 && r.loan.shares[0]?.owner === buyer)).toBe(false);
      expect(twin.bank.loans.sales.month.poolSold[p]).toBe(s.bank.loans.sales.month.poolSold[p]);
      expect(x.owed('ci_term', plain) - x.owed('ci_term', twin)).toBe(Number(twin.bank.loans.sales.month.poolSold[p]));
      expect(twin.bank.loans.material).toEqual(plain.bank.loans.material);
      expect(twin.meta.rng).toEqual(plain.meta.rng);
      return;
    }
  });

  it('is serviced by its buyer until it is paid, with the seller’s part in it over', () => {
    const x = open(), { s } = x;
    x.go(6);
    while (!x.sold().length) {
      expect(s.meta.monthIndex).toBeLessThan(20);
      x.submit(pool(0.5));
      x.go();
    }
    const before = new Map(x.sold().map(r => [r.loan.id, r.loan.balance]));
    const twin = x.engine.load(x.engine.save(s));
    x.go(12);
    x.go(12, twin);
    for (const { loan } of x.sold()) if (before.has(loan.id)) expect(loan.balance).toBeLessThan(Number(before.get(loan.id)));
    expect(x.engine.hash(twin)).toBe(x.engine.hash(s));
    expect(before.size).toBeGreaterThan(0);
    expect(s.bank.loans.matched).toBeUndefined();
  });
});

/** A bank that has led a credit alone in its first months as an agent, with
 * the other banks' appetite as the test of their trades left it. */
function agent(o: Parameters<typeof open>[0] = {}) {
  const x = open({ seed: 'TERM-16134', ...o }), { engine, s, c } = x;
  const model = x.model, ci = model.column('loanCi'), homes = model.column('loanMortgage');
  for (const [bank, back] of [[FIR, 300e6], [GROVE, -300e6]] as const) {
    ci[bank] = Number(ci[bank]) + back;
    homes[bank] = Number(homes[bank]) - back;
  }
  x.submit({ modes: { securities: 'manual' } });
  x.go();
  x.submit({ business: { month: 1, id: 1, action: 'launch', terms: { line: 'syndications', syndication: mandate,
    route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } } } });
  while (need(s.businesses.cases[0]).status !== 'effective') {
    expect(s.meta.monthIndex).toBeLessThan(30);
    if (need(s.businesses.cases[0]).status === 'expired') x.submit({ business: { month: s.meta.monthIndex, id: 1, action: 'renew' } });
    x.go();
  }
  x.submit({ entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: 500_000 }] });
  x.go();
  x.submit({ modes: { staffing: 'manual' } });
  const product = c.loans.findIndex(l => l.id === 'ci_term');
  const led = (g: GameState = s) => x.rights(g).filter(r => r.loan.primary);
  for (let k = 0; k < 8 && !led().some(r => r.loan.primary?.paying); k++) {
    const legal = Number(BigInt(need(s.bank.capital).totalCapital) * 15n / 100n);
    lockTermPipeline(c, s, product);
    s.bank.loans.material.forming[product] = 3 * legal;
    s.bank.loans.material.pending[product] = 3 * legal;
    x.go();
  }
  /** Offers a fifth of every paying piece it keeps, month after month, until a part of one is taken. */
  function selldown() {
    for (let m = 0; m < 9; m++) {
      const pieces = led().filter(r => r.loan.primary?.paying && !r.loan.claims.length);
      x.submit({ loanActions: pieces.map(r => ({ loan: Number(r.loan.primary?.loan), action: 'participate', share: 0.2 })) });
      const before = engine.load(engine.save(s));
      x.go();
      const after = led().find(r => r.loan.placements?.at(-1)?.month === s.meta.monthIndex - 1);
      if (after) return { before, after };
    }
    throw Error('No bank took a part');
  }
  return { ...x, led, selldown, product };
}

describe('a part of a piece the player kept', () => {
  it('goes to banks alone, is paid for at the month’s end, and leaves the agent its share', () => {
    const x = agent(), { s, c } = x, { before, after } = x.selldown();
    const { loan } = after, sale = need(loan.placements?.at(-1)), id = Number(loan.primary?.loan);
    const twin = before;
    x.submit({ loanActions: [] }, twin);
    x.go(1, twin);
    const whole = need(twin.bank.loans.material.loans.find(f => f.id === id)), kept = need(s.bank.loans.material.loans.find(f => f.id === id));
    const buyers = loan.shares.slice(sale.first, sale.first + sale.count);
    const cost = buyers.reduce((n, p) => n + p.cost, 0);
    expect(buyers.every(p => typeof p.owner === 'number')).toBe(true);
    // The borrower's month is the same. What is sold is what the piece is short by.
    expect(whole.balance - kept.balance).toBe(sale.placed);
    expect(kept.balance).toBe(sale.retained);
    expect(kept.balance).toBeGreaterThanOrEqual(Math.ceil(loan.balance * c.config.syndications.skin));
    expect(x.owed('ci_term', twin) - x.owed('ci_term')).toBe(sale.placed);
    expect(x.posted('loans.poolSold', x.cash)).toBe(cost);
    // The agent's fee is for placing the credit at the start: none is taken again.
    expect(last(s).fee).toBe(last(twin).fee);
    expect(last(s).stock - last(twin).stock).toBe(sale.placed);
    expect(last(s).resold).toBe(sale.placed);
    expect(last(s).collected).toBe(last(twin).collected);
    expect(s.bank.ledger.balances[leafOf(c.chart, '2377')]).toBe(0);
    expect(industryFailures(x.model, need(s.industry))).toEqual([]);
  });

  it('is serviced with the rest of the credit until it is discharged, and may be sold down again', () => {
    const x = agent(), { s, c } = x, id = x.selldown().after.loan.id;
    const twin = x.engine.load(x.engine.save(s)), service = new Set<number>();
    expect(x.engine.hash(twin)).toBe(x.engine.hash(s));
    let was = need(x.led().find(r => r.loan.id === id)).loan, again = 0, gone = false;
    for (let m = 0; m < 24 && !gone; m++) {
      if (m === 3 && was.primary?.paying && !was.claims.length) {
        const order: DecisionPatch = { loanActions: [{ loan: was.primary.loan, action: 'participate', share: 0.4 }] };
        x.submit(order);
        x.submit(order, twin);
      }
      x.go();
      x.go(1, twin);
      const now = x.led().find(r => r.loan.id === id)?.loan;
      gone = !now;
      expect(s.bank.ledger.balances[leafOf(c.chart, '2377')]).toBe(0);
      const h = last(s), row = need(h.rows.find(r => r.loan === was.primary?.loan));
      // What was collected for the others is remitted to the cent, less the agent's fee.
      expect(row.remitted.reduce((a, b) => a + b, 0)).toBe(row.principal + row.interest + row.proceeds + row.recovered - row.skim);
      expect(row.skim).toBeLessThanOrEqual(row.interest);
      service.add(m);
      if (now) {
        if (Number(now.placements?.length) > Number(was.placements?.length)) again++;
        expect(now.balance).toBeLessThanOrEqual(was.balance);
        expect(positionBalances(now).reduce((a, b) => a + b, 0)).toBe(now.balance);
        was = now;
      }
    }
    expect(service.size).toBeGreaterThan(6);
    expect(again).toBeGreaterThan(0);
    expect(x.engine.hash(twin)).toBe(x.engine.hash(s));
  });

  it('shares every arrear, workout and loss with those who joined later', () => {
    const x = agent(), { s, c } = x, id = x.selldown().after.loan.id, seen = new Set<string>();
    for (let m = 0; m < 30 && s.meta.monthIndex < 50; m++) {
      const right = x.led().find(r => r.loan.id === id);
      if (!right) break;
      const was = right.loan, file = s.bank.loans.material.loans.find(f => f.id === was.primary?.loan);
      // A borrower in trouble.
      if (file && file.stage === -1) file.health = 8;
      x.submit({ loanActions: file && file.stage >= 0 && file.stage < 4 && !file.modified ? [{ loan: file.id, action: 'restructure', program: 'forgiveness' }] : [] });
      const balances = positionBalances(was);
      x.go();
      const h = last(s), row = need(h.rows.find(r => r.loan === was.primary?.loan));
      const events = h.tape.events.filter(e => e.loan === was.primary?.loan);
      for (const e of events) seen.add(e.kind);
      // Principal out equals principal in, forgiven, lost or taken, for each cent they held.
      const held = balances.slice(1).reduce((a, b) => a + b, 0);
      expect(held - row.outstanding).toBe(row.principal + row.proceeds + row.inKind + row.loss + row.forgiven + row.noted);
      expect(row.remitted.reduce((a, b) => a + b, 0)).toBe(row.principal + row.interest + row.proceeds + row.recovered - row.skim);
      // A cut of the piece kept is a cut of the whole, in the proportions of the sale.
      for (const e of events) if (e.kind === 'forgiven') expect(row.forgiven + row.noted).toBeGreaterThan(e.amount * (held / Number(balances[0])) * 0.999);
      expect(s.bank.ledger.balances[leafOf(c.chart, '2377')]).toBe(0);
    }
    expect(seen.has('forgiven')).toBe(true);
    const copy = x.engine.load(x.engine.save(s));
    expect(x.engine.hash(copy)).toBe(x.engine.hash(s));
  });

  it('goes on in a forecast and under a given economy', () => {
    const x = agent(), { s } = x, id = x.selldown().after.loan.id, hash = x.engine.hash(s);
    expect(x.engine.project(s, 6)).toHaveLength(6);
    expect(x.engine.hash(s)).toBe(hash);
    const before = need(x.led().find(r => r.loan.id === id)).loan.balance;
    x.engine.playAlong(s, consensusPath(need(s.macro).outlook), 3);
    expect(need(x.led().find(r => r.loan.id === id)).loan.balance).toBeLessThan(before);
    x.go(2);
  });

  it('follows its buyer into a failure', () => {
    const config: BankConfig = { ...bankConfig, resolution: { ...bankConfig.resolution, bidders: { ...bankConfig.resolution.bidders, most: 0 } } };
    const x = agent({ config }), { s } = x, { after } = x.selldown(), sale = need(after.loan.placements?.at(-1));
    const buyer = Number(after.loan.shares[sale.first]?.owner);
    x.ruin(buyer);
    x.go();
    expect(need(s.industry).closed[buyer]).not.toBe(-1);
    const now = need(x.led().find(r => r.loan.id === after.loan.id)).loan;
    expect(now.shares.some(p => p.owner === buyer)).toBe(false);
    expect(now.shares[sale.first]).toMatchObject({ owner: 'outside', original: buyer });
    const copy = x.engine.load(x.engine.save(s));
    x.go(4);
    x.go(4, copy);
    expect(x.engine.hash(copy)).toBe(x.engine.hash(s));
  });
});

describe('months that are not the game', () => {
  it('forecasts what the player holds at its terms, and marks nothing', () => {
    const x = buyer(), { s } = x, hash = x.engine.hash(s);
    const copy = x.engine.forecastState(s);
    expect(copy.industry).toBeNull();
    const held = need(s.bank.loans.matched), face = held.products.reduce((n, p) => n + p.face, 0);
    // An offer signed for is another bank's: with no other banks in a projection, it buys nothing.
    x.sign(0.5);
    const path = x.engine.project(s, 12);
    expect(path).toHaveLength(12);
    x.submit({ participationOrders: [] });
    expect(x.engine.project(s, 12)).toEqual(path);
    expect(x.engine.hash(s)).toBe(hash);
    expect(need(s.bank.loans.matched).products.reduce((n, p) => n + p.face, 0)).toBe(face);
  });

  it('services what the player holds under a given economy, and trades nothing', () => {
    const x = buyer(), { s } = x, before = need(x.bought()[0]).loan.balance;
    x.sign(0.5);
    x.engine.playAlong(s, consensusPath(need(s.macro).outlook), 4);
    expect(x.bought()).toHaveLength(1);
    expect(need(x.bought()[0]).loan.balance).toBeLessThan(before);
    x.go(2);
  });
});
