/** A real decision, origination and two closes on invented banks.
 * The fixed seed and the original four-bank case predate the live join. */
import { bankConfig, type BusinessTerms } from '@denovo/config';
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

function launch(seed: string, panel: 'thin' | 'county' | 'national') {
  const journals: LoanJournal[] = [], observed: number[] = [];
  const assets = { ...fixtureAssets(), industry: panel === 'thin' ? industryFixture() : participantIndustry(),
    ...(panel !== 'national' && { markets }) };
  const live = createEngine(bankConfig, { assets, checkInvariants: true,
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
    const gross = Math.round(placed * rate / 24);
    const skim = Math.round(placed * 0.0025 / 24);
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
    expect(s.loanMandates).toBeUndefined();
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
