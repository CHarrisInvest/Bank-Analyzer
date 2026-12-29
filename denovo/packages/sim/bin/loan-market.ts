/**
 * `pnpm sim:run --loan-market-example`: one loan bought from another bank, followed through the
 * real month runner on invented banks (Phase 9 stage 27) from the tape to its discharge, with both
 * books beside each other every month. `--loan-market-history <years>` plays the same banks for
 * years and shows what the titles come to in number and in the save. Nothing here reads shipped data.
 */
import { bankConfig } from '@denovo/config';
import { createEngine, industryFailures, type GameState } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import type { LoanJournal, PublishLoans } from '../src/game/month/loans';
import { positionBalances } from '../src/industry/matched-loans';
import { fixtureAssets } from '../test/macro-fixture';
import { participantIndustry } from '../test/syndication-funding';
import { markets, setup } from './treasury';

const [ELM, FIR, GROVE] = [4, 5, 6];
function need<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw Error('Missing loan market evidence');
  return v;
}

/** Elm and Fir filed with fewer business loans than they hold and Grove with more: two have loans to sell and one wants them. */
export function open(checkInvariants = true) {
  const journals: LoanJournal[] = [], sold: Parameters<PublishLoans>[1][] = [];
  const engine = createEngine(bankConfig, { checkInvariants, observeLoanJournal: (rows, now) => { journals[0] = rows; sold[0] = now; },
    assets: { ...fixtureAssets(), industry: participantIndustry(), markets } });
  const model = need(engine.industry), s = engine.newGame({ ...setup, seed: 'TRADES-1' });
  const ci = model.column('loanCi'), homes = model.column('loanMortgage');
  for (const [bank, more] of [[ELM, -400e6], [FIR, -300e6], [GROVE, 300e6]] as const) {
    ci[bank] = Number(ci[bank]) + more;
    homes[bank] = Number(homes[bank]) - more;
  }
  return { engine, model, s, journals, sold };
}

export function example() {
  const { engine, model, s, journals } = open(), c = engine.catalog, name = (bank: number) => model.banks[bank]?.name ?? '';
  const cash = leafOf(c.chart, c.roles.cash);
  /** What the bank's own ledger took or paid for its titles in the month just closed. */
  const posted = (source: string) => s.bank.ledger.journal.filter(e => e.period === s.meta.monthIndex - 1 && e.source === source)
    .flatMap(e => e.lines).reduce((n, l) => l.account === cash ? n + l.amount : n, 0);
  const mine = () => (s.industry?.matched?.rights ?? []).find(r => r.loan.shares.some(p => p.owner === 'player'))?.loan;
  const orders = [];
  while (!mine()) {
    if (s.meta.monthIndex > 24) throw Error('Nothing was ever bought');
    const [offer] = engine.participations(s).offers.filter(x => x.most > 0);
    const wanted = offer ? [{ offer: offer.id, amount: Math.floor(offer.most * 50), diligence: 'standard' }] : [];
    const signed = engine.submitDecisions(s, { participationOrders: wanted });
    if (!signed.ok) throw Error(JSON.stringify(signed));
    engine.advanceMonth(s);
    orders.push({ month: s.meta.monthIndex - 1, onOffer: offer ? { seller: offer.lead, amount: offer.amount, rate: offer.rate } : null, became: engine.loanMarket(s)?.results ?? [] });
  }
  const { id, shares, listing } = need(mine()), seller = Number(listing.lot.owner), others = shares.filter(p => p.owner !== 'player');
  const own = need(shares.find(p => p.owner === 'player'));
  const row = need(journals[0]).find(x => x.bank === seller && x.book === need(s.industry?.matched?.rights.find(r => r.loan.id === id)).book);
  const trade = { month: listing.month, id, seller: name(seller), others: others.map(p => ({ holder: name(Number(p.owner)), principal: p.face })), principal: own.face, price: own.price,
    paid: own.cost, onTheBanksLedger: posted('loans.matchedPurchase'), looked: posted('loans.diligence'), sellersMonth: row && { removed: row.removed, received: row.cash, bought: row.spent } };
  engine.submitDecisions(s, { participationOrders: [] });
  const months = [];
  const total = { principal: 0, received: 0 };
  let before = own.face, ties = true;
  for (let loan = mine(); loan; loan = mine()) {
    engine.advanceMonth(s);
    const now = mine(), parts = now ? positionBalances(now) : [], at = now?.shares.findIndex(p => p.owner === 'player') ?? -1;
    const owed = Number(parts[at] ?? 0), received = posted('loans.matchedService');
    // The bank's own books, the industry's and the counties' are all checked against the title every month.
    ties &&= industryFailures(model, need(s.industry)).length === 0 && (s.bank.loans.matched?.products.reduce((n, p) => n + p.face, 0) ?? 0) === owed;
    total.principal += before - owed;
    total.received += received;
    months.push({ month: s.meta.monthIndex - 1, principal: before - owed, received, owed, others: (now?.balance ?? 0) - owed });
    before = owed;
  }
  return { units: 'cents; orders and offers in dollars', orders, trade, months, discharged: { month: s.meta.monthIndex - 1, ...total, everyPenny: total.principal === own.face, ties } };
}

/** Titles, and their share of the save, at each tenth of the way: they rise until the first loans run off, and then hold. */
export function history(years: number) {
  const { engine, s } = open(false), months = years * 12, step = Math.max(12, Math.round(months / 120) * 12);
  const without = (g: GameState) => {
    const copy = structuredClone(g);
    for (const x of [copy, copy.industry]) if (x) for (const key of ['matched', 'loanMandates', 'participantPairs']) Reflect.deleteProperty(x, key);
    return copy;
  };
  const bytes = (g: GameState) => engine.save(g).length;
  const rows = [];
  let made = 0;
  for (let m = 1; m <= months; m++) {
    engine.advanceMonth(s);
    const rights = s.industry?.matched?.rights ?? [];
    made += rights.filter(r => r.loan.listing.month === m - 1).length;
    if (m % step && m !== months) continue;
    const whole = bytes(s);
    rows.push({ year: m / 12, made, titles: rights.length, spent: rights.filter(r => !r.loan.balance && !r.loan.claims.length).length, oldestYears: Math.max(0, ...rights.map(r => m - 1 - r.loan.listing.month)) / 12, claims: rights.reduce((n, r) => n + r.loan.claims.length, 0),
      holders: Math.max(0, ...rights.map(r => r.loan.shares.length)), saveBytes: whole, ofThemTitles: whole - bytes(without(s)), status: s.status });
    if (s.status !== 'active') break;
  }
  return { years, rows };
}
