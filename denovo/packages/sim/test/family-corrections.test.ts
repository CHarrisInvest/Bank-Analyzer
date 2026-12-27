import { bankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import * as programs from '../bin/baas';
import * as muni from '../bin/capital-markets';
import * as clients from '../bin/correspondent';
import { oneSwap, sold, failedDealer } from '../bin/swap-corrections';
import { engine as swapEngine, play as playSwaps } from '../bin/customer-derivatives';
import { engine as leasing, openLease } from '../bin/equipment';
import { bankBench, bounds, ask as askBanker, take, terms as banker } from '../bin/investment-bank';
import { launchIssuing } from '../bin/issuing';
import * as ndfi from '../bin/ndfi';
import { issue, openDesk as trusts, ticket } from '../bin/securitization';
import { engine as trustEngine } from '../bin/servicing';
import { defaulted, engine as agency, lead } from '../bin/syndications';
import * as treasury from '../bin/treasury';
import { holdText } from '../src/businesses/holds';
import type { CardsView, CorrespondentView, Engine, FamilyView, FilesView, GameState, LeasesView, PoolsView, SponsorView, SwapsView, SyndicationsView, TreasuryView, UnderwritingView } from '../src/index';
import { agent } from './loan-live-fixture';

/** What the review of the screens of part E found in the families' figures and reasons (Stage 35, round 1): each figure by a sum of its own from the desk's record. */
const { desk } = muni;
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const viewOf = <V extends FamilyView>(engine: Engine, s: GameState, id = 1) => need(engine.familyView(s, id)) as V;
const last = (s: GameState) => need(s.entityBooks?.services?.desks[0]?.history.at(-1)), copy = (engine: Engine, s: GameState) => engine.load(engine.save(s));
const sum = <T>(rows: readonly T[], f: (row: T) => number) => rows.reduce((n, row) => n + f(row), 0);

describe('figures no other test reaches', () => {
  it('of treasury management and of own cards', () => {
    const s = treasury.launch(); treasury.play(s, 6);
    const offset = need(last(s).treasury).offset;
    expect(offset).toBeGreaterThan(0);
    expect(need(viewOf<TreasuryView>(treasury.engine, s).months.at(-1)).offset).toBe(offset);
    const x = launchIssuing(); treasury.play(x, 14);
    const late = sum(need(last(x).issuing).books, (book) => book.late);
    expect(late).toBeGreaterThan(0);
    expect(need(need(viewOf<CardsView>(treasury.engine, x).months.at(-1)).own).late).toBe(late);
  });
  it('of a sponsor bank and of its client banks', () => {
    const { s } = programs.installed('baas_sponsor', true, 12), view = viewOf<SponsorView>(programs.engine, s);
    expect(need(view.months.at(-1)).largest).toBe(Math.max(...view.programs.map((one) => one.balance)));
    expect(need(view.months.at(-1)).largest).toBeGreaterThan(0);
    const x = clients.opening(); clients.play(x, 8);
    const banks = viewOf<CorrespondentView>(clients.engine, x), h = need(last(x).interbank), { material } = bankConfig, capital = need(x.bank.capital).totalCapital;
    expect(banks.exposed).toBe(sum(h.banks, (bank) => bank.limit + bank.dueFrom + bank.loanDue + bank.placementDue));
    expect(banks.exposed).toBeGreaterThan(0);
    expect(banks.single).toBe(h.input.single);
    expect(banks.single).toBeGreaterThan(0);
    expect(banks.single).toBeLessThanOrEqual(capital * material.lendingLimit.shareOfCapital * 1.05);
  });
  it('of funds, by the house that has most promised to it', () => {
    const s = ndfi.opening(); ndfi.play(s, 12);
    const view = viewOf<FilesView>(ndfi.engine, s), houses = new Map<number, number>();
    for (const line of need(last(s).ndfi).book.lines) if (line.failedAt === undefined) houses.set(line.specialty ? -line.id : line.sponsor, (houses.get(line.specialty ? -line.id : line.sponsor) ?? 0) + line.limit);
    expect(view.largest).toBe(Math.max(...houses.values()));
    expect(view.largest).toBeGreaterThan(0);
  });
  it('of leases and of issues of loans', () => {
    const s = openLease(); leasing.advance(s, { target: { months: 8 }, stopOn: [] });
    const h = need(s.entityBooks?.leases?.[0]?.history.at(-1)), m = need(viewOf<LeasesView>(leasing, s).months.at(-1));
    expect(m.used).toBeCloseTo(h.opened / (need(need(s.businesses.cases[0]).terms.lease).ticket * h.capacity), 10);
    expect(m.used).toBeGreaterThan(0);
    // One way of counting people, on the whole page.
    expect(h.support).toBeGreaterThan(0);
    expect(need(leasing.businesses(s).cases[0]).standing.close?.people).toBe(h.seats + h.support);
    const x = trusts(); issue(x, ticket(x)); trustEngine.advance(x, { target: { months: 4 }, stopOn: [] });
    const deal = need(viewOf<PoolsView>(trustEngine, x).deals[0]);
    // Of an issue sold, what the bank keeps of its notes is worth what they are.
    expect(deal.sold).toBe(true);
    expect(Math.abs(deal.worth - sum(deal.notes, (note) => note.worth))).toBeLessThanOrEqual(2);
    expect(deal.worth).toBeGreaterThan(0);
    // One borrowed on stays on the books at what is owed on its loans, but for their fees.
    const y = trusts(); issue(y, { ...ticket(y), isolated: false, fundInstead: true });
    const kept = need(viewOf<PoolsView>(trustEngine, y).deals[0]);
    expect(kept.sold).toBe(false);
    expect(Math.abs(kept.worth / kept.left - 1)).toBeLessThan(0.02);
  });
  it('of swaps', () => {
    const s = oneSwap(), view = viewOf<SwapsView>(swapEngine, s);
    expect(view.headroom).toBe(bankConfig.swaps.general - view.year);
    expect(view.pairs.map((pair) => pair.detached)).toEqual([false]);
    // Its loan is sold: the swap runs on by itself.
    expect(viewOf<SwapsView>(swapEngine, sold()).pairs.map((pair) => pair.detached)).toContain(true);
  });
  it('of an investment bank’s work in hand', () => {
    const b = bankBench(bankConfig, true), s = b.working(banker);
    b.sign(s, { underwriting: { id: desk(s).id, month: s.meta.monthIndex, policy: { ...bounds, mode: 'manual' } } }); b.play(s);
    askBanker(s, { ask: 'company' });
    b.sign(s, { underwriting: { id: desk(s).id, month: s.meta.monthIndex, takes: need(desk(s).history.at(-1)).offers.map(take) } }); b.play(s);
    const inHand = () => need(viewOf<UnderwritingView>(b.engine, s).months.at(-1)).inHand;
    expect(need(desk(s).history.at(-1)).engagements).toHaveLength(1);
    expect(inHand()).toBe(1);
    b.play(s);
    // Nothing new was signed: the sale of the company is still what the team is at.
    expect([need(desk(s).history.at(-1)).deals.length, inHand()]).toEqual([0, 1]);
  });
  it('of loans led with other banks', () => {
    const { s } = lead(), view = viewOf<SyndicationsView>(agency, s), h = need(s.entityBooks?.syndications?.[0]?.history.at(-1)), one = need(view.credits[0]);
    expect(one.held).toBe(h.stock); expect(one.held).toBeGreaterThan(0);
    expect(one.use).toBeCloseTo(one.kept / Math.floor(need(s.bank.capital).totalCapital * bankConfig.material.lendingLimit.shareOfCapital), 6);
    expect(agency.participations(s).sold.feesLastMonth).toBe(h.skim / 100);
    agency.advance(s, { target: { months: 1 }, stopOn: [] });
    const next = need(s.entityBooks?.syndications?.[0]?.history.at(-1));
    expect(next.skim).toBeGreaterThan(0);
    expect(agency.participations(s).sold.feesLastMonth).toBe(next.skim / 100);
    // More of the bank's piece sold later is placed with the rest.
    const x = agent(), { after } = x.selldown(), credit = need(viewOf<SyndicationsView>(x.engine, x.s).credits.find((row) => row.loan === after.loan.primary?.loan)), book = need(x.s.entityBooks?.syndications?.[0]?.book.credits.find((row) => row.loan === credit.loan));
    expect(credit.placed).toBe(book.placed + sum(need(book.placements), (row) => row.placed));
    expect(credit.placed).toBeGreaterThan(book.placed);
  });
  it('of what the other banks lost on them', () => {
    const made = lead(), { s } = made;
    expect(defaulted(made).totals.loss).toBeGreaterThan(0);
    const piece = () => s.bank.loans.material.loans.find((loan) => loan.agent === 1);
    let lost = 0;
    for (let k = 0; k < 40 && !lost; k++) { const loan = piece(); if (!loan) break; loan.health = 30; agency.advance(s, { target: { months: 1 }, stopOn: [] }); const h = need(s.entityBooks?.syndications?.[0]?.history.at(-1)); lost = h.loss; expect(need(viewOf<SyndicationsView>(agency, s).months.at(-1)).lost).toBe(h.loss); }
    expect(lost).toBeGreaterThan(0);
  });
});

describe('what stands in the way, by its true name', () => {
  it('of a dealer whose capital is used up, and of one stopped before its people came', () => {
    const b = muni.bench(bankConfig, true), s = b.working(), detail = () => viewOf<UnderwritingView>(b.engine, s);
    expect(detail().limits.issue).toBeGreaterThan(0);
    s.bank.capital = { ...need(s.bank.capital), totalCapital: -5_000_000 };
    expect(detail().limits).toMatchObject({ issue: 0, total: 0 });
    const d = muni.desk(s), c = need(s.businesses.cases[0]);
    d.seats = 0; d.hire = s.meta.monthIndex + 1;
    expect(detail().joins).toBe(d.hire);
    c.status = 'suspended';
    expect(detail().joins).toBeNull();
  });
  it('of prepaid cards beside a sponsor bank: the proposal is stopped where it is drawn up, and its setting up refused in the same words', () => {
    const { s } = programs.installed('baas_sponsor', true, 1), why = /uses the same kind of deposit account/, { engine } = programs;
    const review = engine.launchReview(s, { ...programs.terms, line: 'prepaid_payroll' });
    expect(review.open).toBe(false);
    expect(review.bars).toHaveLength(1); expect(review.bars[0]).toMatch(why);
    expect(engine.launchReview(s, { ...programs.terms, line: 'hsa_custodian' } as BusinessTerms).bars.some((bar) => why.test(bar))).toBe(false);
    // What the game takes is as it was.
    const x = copy(engine, s), id = x.businesses.next;
    expect(engine.submitDecisions(x, { business: { action: 'launch', id, month: x.meta.monthIndex, terms: { ...programs.terms, line: 'prepaid_payroll' } } }).ok).toBe(true);
    for (let k = 0; need(x.businesses.cases.find((one) => one.id === id)).status !== 'effective'; k++) { expect(k).toBeLessThan(24); programs.play(x); if (need(x.businesses.cases.find((one) => one.id === id)).status === 'expired') programs.sign(x, { business: { action: 'renew', id, month: x.meta.monthIndex } }); }
    const { ok, issues } = engine.submitDecisions(x, { entityOrders: [{ id, action: 'commit', month: x.meta.monthIndex, amount: 1_000_000 }] });
    expect(ok).toBe(false); expect(issues[0]?.reason).toMatch(why);
  });
  it('of a lending desk held by the holding company, by its own rule, or by nothing any more', () => {
    const s = ndfi.opening(); ndfi.play(s, 8);
    const cause = () => viewOf<FilesView>(ndfi.engine, s).cause;
    expect(viewOf<FilesView>(ndfi.engine, s).eligible).toBe(true); expect(cause()).toBeNull();
    const own = need(s.entityBooks?.services?.desks[0]);
    own.policy = { ...own.policy, mode: 'manual' };
    need(last(s).ndfi).input.eligible = false;
    expect(cause()).toBeNull();
    const parent = s.organization.parent;
    s.organization.parent = { ...parent, review: { input: { overdue: true }, restricted: true, plan: { deficient: false }, size: { small: true }, capital: { minimumMet: true } } } as unknown as typeof parent;
    expect(cause()).toBe(holdText('ownerBills'));
    s.organization.parent = parent;
    s.runs.player.months = 2;
    expect(cause()).toBe(holdText('run'));
    s.runs.player.months = 0;
    own.policy = { ...own.policy, mode: 'policy' }; need(last(s).ndfi).deficiency = 500;
    expect(cause()).toMatch(/its rule opens no line/);
  });
  it('of leases held back by the holding company and not by the bank’s capital', () => {
    const s = openLease(); leasing.advance(s, { target: { months: 5 }, stopOn: [] });
    const h = () => need(s.entityBooks?.leases?.[0]?.history.at(-1)), reason = () => viewOf<LeasesView>(leasing, s).reason;
    h().reason = 'Capital or house limit';
    expect(reason()).toBe('Capital or house limit');
    const parent = s.organization.parent;
    s.organization.parent = { ...parent, review: { input: { overdue: false }, restricted: false, plan: { deficient: true }, size: { small: true }, capital: { minimumMet: true } } } as unknown as typeof parent;
    expect(reason()).toBe(holdText('ownerCapital'));
    // The bank's own capital stands before it, by its name.
    s.bank.capital = { ...need(s.bank.capital), wellCapitalized: false };
    expect(reason()).toBe(holdText('capital'));
  });
  it('of a swap business whose dealer failed: nothing new is ever signed under its agreement, started again or not', () => {
    const s = oneSwap();
    expect(viewOf<SwapsView>(swapEngine, s).dealerFailed).toBe(false);
    failedDealer.advance(s, { target: { months: 1 }, stopOn: [] });
    for (let k = 0; k < 3; k++) {
      const view = viewOf<SwapsView>(swapEngine, s);
      expect(view.dealerFailed).toBe(true);
      expect(view.signClosed).toMatch(/dealer of its agreement has failed/);
      need(s.businesses.cases[0]).status = 'effective';
      playSwaps(s);
    }
  });
  it('of a syndications desk: nobody hired yet, and a run whose end its score says already', () => {
    const s = lead().s, d = need(s.entityBooks?.syndications?.[0]), says = () => viewOf<SyndicationsView>(agency, s).standstill;
    s.runs.player = { ...s.runs.player, months: 1, score: bankConfig.runs.score.watch + 1, severity: 0.6 };
    expect(says()).toBe('Funding interruption');
    s.runs.player = { ...s.runs.player, score: 0 };
    expect(says()).toBe('');
    d.seats = 0; d.hire = s.meta.monthIndex + 2;
    expect(says()).toBe('Hiring');
  });
  it('of an agent card program once the bank has cards of its own', () => {
    const s = launchIssuing();
    expect(viewOf<CardsView>(treasury.engine, s, need(s.businesses.cases.find((one) => one.terms.issuing)).id).replaced).toBe(false);
  });
});
