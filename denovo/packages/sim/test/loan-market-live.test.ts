/** A real decision, origination and two closes on invented banks.
 * The fixed seed and the original four-bank case predate the live join. */
import { bankConfig, type BankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { markets, setup } from '../bin/treasury';
import { consensusPath, createEngine, type DecisionPatch, type GameState } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import { cellOf, PAYING } from '../src/bank/material';
import { exp } from '../src/core/dmath';
import { derivedRng, parseSeed } from '../src/core/rng';
import { createLossRates, lossRates } from '../src/credit/losses';
import { createConditionsWork, playerConditions } from '../src/game/credit';
import type { LoanJournal } from '../src/game/month/loans';
import { MATERIAL_MONTH } from '../src/game/month/parts';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { last, mandate, need } from './syndication-fixture';
import { lockTermPipeline, participantIndustry } from './syndication-funding';

const partner: BusinessTerms = { line: 'syndications', syndication: mandate,
  route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };
const piece = (s: GameState) => need(s.bank.loans.material.loans.find(l => l.agent === 1));

function launch(seed: string, panel: 'thin' | 'county' | 'national', unobserved?: BankConfig) {
  const journals: LoanJournal[] = [], observed: number[] = [];
  const assets = { ...fixtureAssets(), industry: panel === 'thin' ? industryFixture() : participantIndustry(),
    ...(panel !== 'national' && { markets }) };
  const live = unobserved ? createEngine(unobserved, { assets, checkInvariants: true })
    : createEngine(bankConfig, { assets, checkInvariants: true,
      observeIndustry: line => observed.push(line.bank), observeLoanJournal: rows => journals.push(rows) });
  const c = live.catalog, model = need(live.industry);
  const s = live.newGame({ ...setup, seed });
  const submit = (patch: DecisionPatch) => expect(live.submitDecisions(s, patch).ok).toBe(true);
  const go = () => live.advanceMonth(s);
  submit({ modes: { securities: 'manual' } });
  go();
  submit({ business: { month: 1, id: 1, action: 'launch', terms: partner } });
  while (need(s.businesses.cases[0]).status !== 'effective') {
    if (s.meta.monthIndex > 30) throw Error('Desk not effective');
    if (need(s.businesses.cases[0]).status === 'expired')
      submit({ business: { month: s.meta.monthIndex, id: 1, action: 'renew' } });
    go();
  }
  submit({ entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: 500_000 }] });
  go();
  submit({ modes: { staffing: 'manual' } });
  const legal = Number(BigInt(need(s.bank.capital).totalCapital) * 15n / 100n);
  const product = c.loans.findIndex(l => l.id === 'ci_term');
  if (panel !== 'thin') lockTermPipeline(c, s, product);
  const asked = 4 * legal, retained = Math.floor(legal / 2), placed = asked - retained;
  s.bank.loans.material.forming[product] = asked;
  s.bank.loans.material.pending[product] = asked;
  const plans = need(s.loanMandates).plans;
  observed.length = journals.length = 0;

  function reconcile(balance: number, paying: boolean, issued: boolean) {
    const h = last(s), row = need(h.rows[0]);
    const b = need(s.industry), rights = need(b.matched);
    expect(rights.rights).toHaveLength(1);
    const { book, loan } = need(rights.rights[0]);
    const stock = Number(BigInt(placed) * BigInt(balance) / BigInt(retained));
    const principal = issued ? 0 : placed - stock;
    const rate = issued ? row.rate : need(h.tape.primary?.service[0]).begin.reading.rate;
    // The banks have the loan's rate whole. The agent's quarter point is the borrower's to pay on top.
    const skim = Math.round(placed * 0.0025 / 24);
    const gross = Math.round(placed * rate / 24) + skim;
    expect(h).toMatchObject({ retained: balance, stock, principal, interest: gross, skim,
      collected: principal + gross, remitted: principal + gross - skim, fee: issued ? Math.round(placed * 0.005) : 0 });
    expect(loan.primary).toMatchObject({ balance, paying, loan: piece(s).id });
    expect(loan.balance).toBe(balance + stock);
    expect(row).toMatchObject({ balance, paying, outstanding: stock, principal });
    const custody = leafOf(c.chart, '2377'), cash = leafOf(c.chart, c.roles.cash);
    expect(periodRecord(s.bank.ledger, h.month).closing[custody]).toBe(0);
    const entries = s.bank.ledger.journal.filter(e => e.period === h.month && e.phase === 'corporate');
    const paid = (kind: string) => entries.filter(e => e.source === 'syndications.' + kind)
      .flatMap(e => e.lines).filter(line => line.account === cash).reduce((sum, line) => sum + line.amount, 0);
    expect(paid('funded')).toBe(issued ? placed : 0);
    expect(paid('advanced')).toBe(issued ? -placed : 0);
    expect(paid('agentFee')).toBe(h.fee - Math.round(h.fee * 0.4));
    expect(paid('collected')).toBe(h.collected);
    expect(paid('remitted')).toBe(-h.remitted);
    const journal = need(journals.at(-1));
    expect(journal).toHaveLength(loan.shares.length - 1);
    expect(journal.reduce((sum, x) => sum + x.interest, 0)).toBe(gross - skim);
    expect(journal.reduce((sum, x) => sum + x.cash, 0)).toBe(h.remitted - (issued ? placed : 0));
    for (const [i, share] of loan.shares.slice(1).entries()) {
      const at = need(journal.find(x => x.bank === share.owner && x.book === book));
      const position = need(rights.positions[at.bp]);
      const holding = need(row.holding[i]);
      expect(position).toMatchObject({ face: holding, basis: 0 });
      expect(b.sheet[at.line]).toBe(position.ordinary + holding / 100);
      expect(at.spent).toBe(issued ? share.face : 0);
      expect(at.cash).toBe(need(row.remitted[i]) - at.spent);
      expect(at.cash + at.spent - at.interest).toBe(share.face - holding);
    }
  }
  return { live, c, s, model, product, asked, retained, placed, legal, plans, go, journals, observed, reconcile };
}

describe('primary market through the game month', () => {
  it('funds the fixed term file from prior mandates and follows its next ordinary draw into a miss', () => {
    const seed = 'TERM-16134';
    const { live, c, s, model, product, asked, retained, placed, legal, plans, go, journals, observed, reconcile } = launch(seed, 'county');
    expect(s.meta.monthIndex).toBe(8);
    expect(plans.length).toBeGreaterThanOrEqual(3);
    expect(plans.every(x => x.from === 6 && x.expires === 9)).toBe(true);
    const opening = structuredClone(s);
    go();
    const h = last(s), file = piece(s);
    expect(file).toMatchObject({ id: 14, made: 8, product, lent: retained, participated: placed, stage: PAYING });
    expect(h.led).toEqual([{ loan: file.id, asked, retained, placed }]);
    expect(h.legal).toBe(legal);
    expect(h.tape.primary?.subscriptions).toHaveLength(1);
    const match = need(h.tape.primary?.subscriptions[0]).delivery.match;
    expect(match.unfilled).toBe(0);
    expect(match.fills.length).toBeGreaterThanOrEqual(3);
    expect(new Set(match.fills.map(x => x.buyer)).size).toBe(match.fills.length);
    expect(match.fills.reduce((n, x) => n + x.principal, retained)).toBe(asked);
    for (const { buyer, principal, consideration, price } of match.fills) {
      const before = need(plans.find(p => p.bank === buyer));
      const after = need(s.loanMandates?.plans.find(p => p.bank === buyer));
      expect(price).toBe(1);
      expect(consideration).toBe(principal);
      expect(principal).toBeGreaterThan(0);
      expect(before.cash - after.cash).toBe(principal);
      expect(before.principal - after.principal).toBe(principal);
      expect(need(before.orders.find(o => o.product === product)).buy -
        need(after.orders.find(o => o.product === product)).buy).toBe(principal);
    }
    expect(journals).toHaveLength(1);
    expect(new Set(observed).size).toBe(observed.length);
    expect(observed.length).toBeGreaterThanOrEqual(3);
    expect(model.count).toBe(7);
    reconcile(retained, true, true);
    const month = s.meta.monthIndex;
    go();
    const missed = piece(s), { material, grid } = s.bank.loans;
    expect(missed).toMatchObject({ id: file.id, stage: LATE.missed });
    const rng = derivedRng(parseSeed(seed), 'credit', MATERIAL_MONTH, month);
    for (let i = 0; i < 13; i++) { rng.normal(); rng.uniform(); }
    const { sd, carryOver } = bankConfig.material.health, mean = -(sd * sd) / 2;
    expect(missed.health).toBe(mean + carryOver * (file.health - mean) + sd * Math.sqrt(1 - carryOver * carryOver) * rng.normal());
    const draw = rng.uniform(), cell = cellOf(grid, material, missed), rates = createLossRates(grid);
    lossRates(c.credit, grid, 0, playerConditions(c, live.regional, null, s, createConditionsWork(c), false), rates);
    const trouble = Number(rates.hazard[cell]) * exp(missed.health) / Number(c.credit.reaches[product]);
    expect(draw).toBeGreaterThanOrEqual(trouble);
    expect(draw).toBeLessThan(trouble + (1 - trouble) * Number(c.credit.late[product]));
    expect(need(grid.late)[cell * LATE_SLOTS + LATE.missed]).toBeGreaterThanOrEqual(missed.balance);
    expect(last(s).led).toEqual([]);
    expect(missed.balance).toBeLessThan(retained);
    expect(journals).toHaveLength(2);
    reconcile(missed.balance, false, false);
    // The same runner can continue a different copy without carrying
    // a bid, county handle, clock or credit reading forward.
    live.advanceMonth(opening);
    live.advanceMonth(opening);
    expect(live.hash(opening)).toBe(live.hash(s));
  });

  it('leaves the original thin market unfunded with no fee or buyer debit', () => {
    const { s, plans, asked, go, journals } = launch(setup.seed, 'thin');
    go();
    expect(last(s).led).toEqual([]);
    expect(last(s).tape.primary?.subscriptions).toEqual([]);
    expect(last(s).fee).toBe(0);
    expect(s.bank.loans.material.month.overLimit).toBeGreaterThanOrEqual(asked);
    expect(s.industry?.matched).toBeUndefined();
    expect(s.loanMandates?.plans).toEqual(plans);
    expect(journals).toEqual([[]]);
  });

  it('holds service on driven and detached paths with no new authority', () => {
    const { s, live, go, journals } = launch('TERM-16134', 'county');
    go();
    const hash = live.hash(s), copy = live.forecastState(s);
    expect(copy.loanMandates).toBeUndefined();
    expect(copy.participantPairs).toBeUndefined();
    expect(live.project(s, 1)).toHaveLength(1);
    expect(live.hash(s)).toBe(hash);
    const rng = structuredClone(s.meta.rng);
    live.playAlong(s, consensusPath(need(s.macro).outlook), 1);
    expect(s.meta.rng).toEqual(rng);
    expect(s.loanMandates).toMatchObject({ plans: [], made: 0 });
    expect(last(s).led).toEqual([]);
    expect(last(s).principal).toBeGreaterThan(0);
    expect(last(s).interest).toBeGreaterThan(0);
    expect(journals).toHaveLength(1);
  });

  it('rejects stale quarter authority without touching either book or notifying observers', () => {
    const { s, live, go, journals, observed } = launch('TERM-16134', 'national');
    const prior = need(s.loanMandates);
    s.loanMandates = { ...prior, month: prior.month - 1 };
    const hash = live.hash(s);
    expect(go).toThrow('Invalid loan mandate');
    expect(live.hash(s)).toBe(hash);
    expect(observed).toEqual([]);
    expect(journals).toEqual([]);
    s.loanMandates = prior;
    go();
    expect(last(s).tape.primary).toBeDefined();
    expect(s.participantPairs).toBeUndefined();
    expect(journals).toHaveLength(1);
  });
});

// Match both economyOf runs in syndication-capital, using the shared industry
// month. No industry or loan-journal callback is installed on these engines.
const lenient: BankConfig = { ...bankConfig, enforcement: { ...bankConfig.enforcement, pca: {
  ...bankConfig.enforcement.pca, restrictedFrom: 'criticallyUndercapitalized', prevailingRatesFrom: 'criticallyUndercapitalized',
} } };

function unobservedMonth(config: BankConfig, funded: boolean, seed = setup.seed) {
  const { live, c, model, s, plans, legal, asked, product, placed, retained, go } =
    launch(seed, funded ? 'county' : 'thin', config);
  const month = s.meta.monthIndex;
  const capacity = plans.reduce((sum, p) => sum + Math.min(p.cash, p.principal, p.perBorrower,
    config.syndications.panel.ticket, p.orders.find(x => x.product === product)?.buy ?? 0), 0);
  expect(model.count).toBe(funded ? 7 : 4);
  expect(capacity >= placed).toBe(funded);
  expect(s.industry?.matched).toBeUndefined();
  const custody = leafOf(c.chart, '2377'), fees = leafOf(c.chart, '7187');
  const reload = () => {
    const copy = live.load(live.save(s));
    expect(live.hash(copy)).toBe(live.hash(s));
    return copy;
  };
  function checkClose(issued: boolean) {
    const h = last(s), banks = need(s.industry), files = s.bank.loans.material.loans;
    const entries = s.bank.ledger.journal.filter(e => e.period === h.month && e.phase !== 'close');
    expect(periodRecord(s.bank.ledger, h.month).closing[custody]).toBe(0);
    expect(h.tape.primary?.subscriptions).toHaveLength(issued ? 1 : 0);
    expect(h.led).toHaveLength(issued ? 1 : 0);
    const fee = issued ? Math.round(placed * 0.005) : 0, partner = Math.round(fee * 0.4);
    expect(h).toMatchObject({ placed: issued ? placed : 0, fee, partner });
    expect(entries.flatMap(e => e.lines).filter(l => l.account === fees).map(l => l.amount))
      .toEqual(issued ? [-fee, partner] : []);
    const postings = entries.filter(e => e.source.startsWith('syndications.') && e.phase === 'corporate');
    for (const name of ['funded', 'advanced', 'agentFee'])
      expect(postings.filter(e => e.source === 'syndications.' + name)).toHaveLength(issued ? 1 : 0);
    const settlement = (kind: string) => postings.filter(e => e.source === 'syndications.' + kind)
      .flatMap(e => e.lines).filter(l => l.account === custody).map(l => l.amount);
    expect(settlement('funded')).toEqual(issued ? [-placed] : []);
    expect(settlement('advanced')).toEqual(issued ? [placed] : []);
    expect(files.filter(l => l.agent === 1)).toHaveLength(funded ? 1 : 0);
    expect(h.book.credits).toHaveLength(funded ? 1 : 0);
    if (!funded) {
      expect(postings).toEqual([]);
      expect(banks.matched).toBeUndefined();
      expect(files.some(l => l.made === month && l.product === product && l.lent + l.participated === asked)).toBe(false);
      expect(h).toMatchObject({ stock: 0, retained: 0, interest: 0, skim: 0, remitted: 0 });
      return;
    }
    const file = piece(s), { balance, id, tier, borrower } = file;
    const matched = need(banks.matched);
    expect(matched.rights).toHaveLength(1);
    const { book, loan } = need(matched.rights[0]);
    expect(file).toMatchObject({ made: month, product, lent: retained, participated: placed });
    expect(loan.listing).toMatchObject({ month, borrower, right: 'part', outside: false,
      lot: { agent: 1, material: id, product, tier, principal: asked, partial: placed, owner: 'player' } });
    expect(loan.shares[0]).toMatchObject({ owner: 'player', face: retained, basis: 0 });
    const stock = Number(BigInt(placed) * BigInt(balance) / BigInt(retained));
    const row = need(h.rows[0]), paying = file.stage === PAYING;
    expect(h).toMatchObject({ stock, retained: balance });
    expect(loan.primary).toMatchObject({ loan: id, balance, paying });
    expect(loan.balance).toBe(balance + stock);
    expect(h.tape.primary?.service).toHaveLength(issued ? 0 : 1);
    if (issued) {
      const skim = Math.round(placed * 0.0025 / 24), interest = Math.round(placed * row.rate / 24) + skim;
      expect(h).toMatchObject({ principal: 0, interest, skim, remitted: interest - skim });
    } else {
      expect(h.principal).toBe(placed - stock);
      expect(h.remitted).toBe(h.principal + h.interest - h.skim);
    }
    expect(h.book.credits[0]).toMatchObject({ primary: true, loan: id, balance, paying, retained, placed, asked });
    expect(row.holding.reduce((n, x) => n + x, 0)).toBe(stock);
    for (const [i, share] of loan.shares.slice(1).entries()) {
      if (typeof share.owner !== 'number') throw Error('Expected a reporting bank');
      const bp = share.owner * model.books.length + book;
      const position = need(matched.positions[bp]), face = need(row.holding[i]);
      expect(position).toMatchObject({ face, basis: 0 });
      expect(banks.sheet[share.owner * model.sheet.count + need(model.books[book]).line]).toBe(position.ordinary + face / 100);
      if (issued) expect(share).toMatchObject({ face, cost: face, price: 1 });
    }
  }

  go();
  const issue = last(s);
  expect(issue).toMatchObject({ month, legal, house: legal, reason: '', policy: { lead: true, hold: 0.5, fee: 0.005 } });
  checkClose(funded);
  if (funded) {
    const file = piece(s);
    expect(file).toMatchObject({ stage: PAYING, balance: retained });
    expect(retained).toBeLessThanOrEqual(legal);
    expect(10 * retained).toBeGreaterThanOrEqual(asked);
    expect(issue.led).toEqual([{ loan: file.id, asked, retained, placed }]);
    const { delivery } = need(issue.tape.primary?.subscriptions[0]);
    const { fills, unfilled } = delivery.match;
    expect(delivery.stock).toBe(asked);
    expect(delivery.remaining).toBe(60);
    expect(delivery.primary).toMatchObject({ servicingFee: 0.0025, agentFee: 0.005 });
    expect(unfilled).toBe(0);
    expect(fills.length).toBeGreaterThanOrEqual(3);
    expect(new Set(fills.map(f => f.buyer)).size).toBe(fills.length);
    expect(fills.reduce((sum, f) => sum + f.principal, 0)).toBe(placed);
    const { loan } = need(s.industry?.matched?.rights[0]);
    expect(loan.listing).toEqual(delivery.match.listing);
    expect(loan.shares).toHaveLength(fills.length + 1);
    for (const { buyer, price, principal, consideration } of fills) {
      expect(price).toBe(1);
      expect(principal).toBeGreaterThan(0);
      expect(consideration).toBe(principal);
      expect(loan.shares.find(x => x.owner === buyer)?.face).toBe(principal);
      const before = need(plans.find(x => x.bank === buyer)), after = need(s.loanMandates?.plans.find(x => x.bank === buyer));
      expect(before.cash - after.cash).toBe(principal);
      expect(before.principal - after.principal).toBe(principal);
    }
  } else {
    expect(s.bank.loans.material.month.overLimit).toBeGreaterThanOrEqual(asked);
    expect(s.loanMandates?.plans).toEqual(plans);
    expect(s.alerts.some(a => a.month === month && a.kind === 'overLendingLimit' && (a.amount ?? 0) >= asked)).toBe(true);
  }

  const copy = reload();
  go();
  live.advanceMonth(copy);
  expect(live.hash(copy)).toBe(live.hash(s));
  expect(last(s).month).toBe(month + 1);
  checkClose(false);
  const restored = reload();
  return { s, restored, issue };
}

describe('unobserved subscription and next close', () => {
  for (const [name, config] of Object.entries({ shipped: bankConfig, lenient })) {
    it('funds the original four-limit credit at par under ' + name + ' enforcement', () => {
      unobservedMonth(config, true);
    });
    it('refuses that credit on the original four banks and pipeline under ' + name + ' enforcement', () => {
      unobservedMonth(config, false);
    });
  }

  it('replays the funded first miss from the preceding close and reloads the missed file', () => {
    const { s, restored, issue } = unobservedMonth(bankConfig, true, 'TERM-16134');
    const file = piece(s), h = last(s);
    expect(file).toMatchObject({ id: 14, made: 8, stage: LATE.missed });
    const { listing } = need(s.industry?.matched?.rights[0]).loan;
    expect(listing.lot.remaining).toBe(60);
    // Compare the detached quote at the grid's seven decimal places.
    expect(Math.round(listing.lot.coupon * 10_000_000)).toBe(887_350);
    expect(piece(restored)).toEqual(file);
    expect(last(restored)).toEqual(h);
    const principal = issue.stock - h.stock;
    const rate = need(h.tape.primary?.service[0]).begin.reading.rate;
    const skim = Math.round(issue.stock * 0.0025 / 24), interest = Math.round(issue.stock * rate / 24) + skim;
    expect(principal).toBeGreaterThan(0);
    expect(h).toMatchObject({ month: 9, interest, skim, principal, collected: principal + interest,
      remitted: principal + interest - skim });
    // The detached seed paid only principal on a miss. At the live close
    // the paying opening endpoint also earns half a month for the holders.
    expect(h.remitted - principal).toBeGreaterThan(0);
  });
});
