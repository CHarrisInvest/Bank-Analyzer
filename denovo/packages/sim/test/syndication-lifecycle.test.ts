/**
 * Catalog 20, the ways the desk is started, what stops and restarts it, how it is run in each
 * control mode and how it is left (Phase 9 stage 26; 12 §§1, 7; 26 §§1–2, 4–6, 8, 10). An
 * invented bank through the real month runner, invariants checked every month. Costs and fees
 * are worked out here from the signed terms and the config's unit prices.
 */
import { bankConfig, DECISION_AREAS, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { consensusPath, createEngine, type GameState } from '../src/index';
import { leadTerms } from '../src/businesses/syndication-book';
import { markets, setup as national } from '../bin/treasury';
import { fixtureAssets } from './macro-fixture';
import { industryFixture } from './industry-fixture';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import { setup } from '../bin/servicing';
import { lockTermPipeline, participantIndustry } from './syndication-funding';
import { ask, commitment, desk, engine, last, launch, mandate, need, openDesk, play, sign, terms } from './syndication-fixture';

const c = engine.catalog, q = c.config.syndications;
const leaf = (code: string) => leafOf(c.chart, code);
const CASH = leaf(c.roles.cash), CUSTODY = leaf('2377'), FEES = leaf('7187'), SERVICING = leaf(c.roles.loanServicingFees);
const clone = (s: GameState) => engine.load(engine.save(s));
const month = (s: GameState) => s.meta.monthIndex;
const legalOf = (s: GameState) => Number((BigInt(need(s.bank.capital).totalCapital) * 15n) / 100n);
const status = (s: GameState, id = 1) => need(s.businesses.cases.find((b) => b.id === id)).status;
const deskOf = (s: GameState, id: number) => need(s.entityBooks?.syndications?.find((d) => d.id === id));
const closeOf = (s: GameState, id: number, m: number) => need(deskOf(s, id).history.find((h) => h.month === m));
const view = (s: GameState, id = 1) => need(engine.businesses(s).cases.find((x) => x.id === id));
const entries = (s: GameState, m: number, source: string) => s.bank.ledger.journal.filter((e) => e.period === m && e.source === source);
const cashOf = (s: GameState, m: number, prefix: string) => s.bank.ledger.journal.filter((e) => e.period === m && e.source.startsWith(prefix)).flatMap((e) => e.lines).filter((l) => l.account === CASH).reduce((n, l) => n + l.amount, 0);
const send = (s: GameState, action: string, more: object = {}, id = 1) => engine.submitDecisions(s, { business: { month: month(s), id, action, ...more } as never });
const order = (s: GameState, o: object, id = 1) => sign(s, { syndications: { month: month(s), id, ...o } as never });
const bpsOf = (amount: number, bps: number) => Number((BigInt(amount) * BigInt(bps) + 5000n) / 10000n);
/** Unit prices the config froze: a producer and the platform a month, a credit's administration, the step, and the notice paid on leaving. */
const STAFF = 1_600_000, PLATFORM = 900_000, ADMINISTER = 15_000, STEP = 400_000;
const partner: BusinessTerms = { line: 'syndications', syndication: mandate, route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };
const liftout: BusinessTerms = { line: 'syndications', syndication: mandate, route: { mode: 'liftout', producers: 2, signingCents: 5_000_000, guaranteesCents: 3_000_000, portableClients: 4, disputeRisk: 0.1, attrition: 0.2, rampMonths: 2 } };
const purchase: BusinessTerms = { line: 'syndications', syndication: mandate, route: { mode: 'buy', seller: 'sellerDesk', priceCents: 50_000_000, incomingBookCents: 400_000_000, integrationCents: 5_000_000, integrationRisk: 0.2 } };

/** Plays a filed case to authority without funding it: consent that ran out during the build is renewed by hand. */
function toAuthority(s: GameState, id = 1) {
  while (!['effective', 'marketplace', 'refused', 'cancelled'].includes(status(s, id))) {
    if (month(s) > 40) throw Error('No decision on the case: ' + status(s, id));
    if (status(s, id) === 'expired') sign(s, { business: { month: month(s), id, action: 'renew' } });
    play(s);
  }
  return s;
}
// One bank: its desk funded at month 11, staffed by hand from month 15, and a credit led in month 15.
const opened = openDesk();
const staffed = (() => {
  const s = clone(opened);
  sign(s, { modes: { staffing: 'manual' } });
  play(s, 3);
  return s;
})();
function lead(s: GameState, multiple = 4) {
  const asked = multiple * legalOf(s);
  ask(s, 'ci_term', asked);
  play(s);
  return asked;
}
const one = (() => {
  const s = clone(staffed);
  lead(s);
  return s;
})();

describe('the routes and what each declares (C4)', () => {
  it('declares entity, powers, approvals, cost, delay, dependencies, economics, KPIs, alternatives and exit basis for all four', () => {
    const fresh = launch();
    const { routes, unavailable } = engine.businesses(fresh).syndications;
    expect(routes.map((r) => r.mode)).toEqual(['partner', 'build', 'liftout', 'buy']);
    for (const r of routes) {
      // The bank itself, an ordinary power, no licence: nothing in law locks the line, and its size locks nothing.
      expect(r).toMatchObject({ entity: 'bank', power: 'ordinary', bars: [], available: true, licenses: [], licenseCost: 0, proposalOnly: r.mode === 'buy' });
      expect(r.approvals).toContain('Board consent to the signed terms');
      expect(r.approvals.some((x) => /participation agreement/.test(x))).toBe(true);
      expect(r.approvals.some((x) => /plan review, 2 months/.test(x))).toBe(true);
      expect(r.dependencies).toEqual([{ line: 'commercial', lock: false, note: r.dependencies[0]?.note }, { line: 'customerSwaps', lock: false, note: r.dependencies[1]?.note }]);
      expect(r.kpis).toEqual(['placed', 'fee', 'stock', 'retained', 'loss']);
      expect(r.alternatives).toEqual(['partner', 'build', 'liftout', 'buy'].filter((m) => m !== r.mode));
      expect(r.exit).toMatchObject({ basis: 'revenue', cycleSensitivity: c.config.profit.cycleDiscount });
      expect(r.cost.length).toBeGreaterThan(20);
      expect(r.note.length).toBeGreaterThan(20);
      // One producer and the platform for a year is $300,000.00; at the house's 50 bp that is $60,000,000.00 placed. Far below the $3B advice.
      expect(r.economics).toMatchObject({ fees: [0.0025, 0.005, 0.01], servicing: c.config.sales.participations.servicingFee, staff: STAFF, platform: PLATFORM, administer: ADMINISTER, step: STEP, span: 25, capacity: 4,
        fixedAnnual: 30_000_000, placedToCover: 6_000_000_000, advice: 300_000_000_000 });
    }
    // Three turns with a partner, six otherwise, after the two-month plan review a de novo bank owes.
    expect(routes.map((r) => r.delay)).toEqual([{ review: 2, turns: 3, months: 5 }, { review: 2, turns: 6, months: 8 }, { review: 2, turns: 6, months: 8 }, { review: 2, turns: 6, months: 8 }]);
    expect(routes.map((r) => r.exit.ways)).toEqual([['runoff', 'offer'], ['runoff', 'offer', 'convert'], ['runoff', 'offer', 'convert'], []]);
    // What cannot be had, each with its reason.
    expect(unavailable).toHaveLength(6);
    for (const x of unavailable) expect(x.reason.length).toBeGreaterThan(30);
    expect(unavailable.map((x) => x.combination).join(' | ')).toMatch(/subsidiary.*Buy, closed.*portable book.*converted to a partner.*line of credit.*second syndications desk/);
    // The catalog's own declaration agrees: one bank line, four modes, the same delays.
    const profile = need(engine.businesses(fresh).profiles.find((p) => p.id === 'syndications'));
    expect(profile).toMatchObject({ entity: 'bank', power: 'ordinary', modes: ['partner', 'build', 'liftout', 'buy'], bars: [] });
    expect(profile.modesWithConditions.map((m) => [m.mode, m.leadMonths, m.bars])).toEqual([['partner', 3, []], ['build', 6, []], ['liftout', 6, []], ['buy', 6, []]]);
    expect(c.config.authority.profiles.filter((p) => p.id.startsWith('syndication')).map((p) => p.id)).toEqual(['syndications']);
  });

  it('is locked only by law: a bank with no approved plan is barred on every route, and a small one is not', () => {
    const s = engine.newGame({ ...setup });
    play(s);
    // $3B is advice. This bank has a few tens of millions and every route is open to it.
    expect(engine.businesses(s).syndications.routes.every((r) => r.available)).toBe(true);
    // An invented loss of the approved business plan while the de novo period runs: a legal bar, on every route.
    s.plan = null;
    for (const r of engine.businesses(s).syndications.routes) expect(r).toMatchObject({ available: false, bars: ['Missing approved plan'] });
    expect(engine.submitDecisions(s, { business: { month: 1, id: 1, action: 'launch', terms } })).toMatchObject({ ok: false, issues: [{ control: 'business.powers' }] });
    expect(s.businesses.cases).toEqual([]);
  });

  it('partner: three turns, the setup paid once, its people at once and its share of every fee', () => {
    const s = launch(partner);
    play(s, 2);
    expect(need(s.businesses.cases[0])).toMatchObject({ filed: 1, earliest: 6, terms: { route: { counterparty: 'agentPartner', bankShare: 0.6 } } });
    toAuthority(s);
    const effective = need(s.businesses.cases[0]).effective;
    expect(effective).toBeGreaterThanOrEqual(6);
    sign(s, { entityOrders: [{ id: 1, action: 'commit', month: month(s), amount: 500_000 }] });
    const paid = month(s);
    play(s);
    expect(entries(s, paid, 'business.commit').flatMap((e) => e.lines.map((l) => l.amount))).toEqual([500_000, -500_000]);
    sign(s, { modes: { staffing: 'manual' } });
    order(s, { policy: { mode: 'manual', lead: true, hold: 0.5, fee: 0.01 } });
    const asked = lead(s), placed = asked - Number(BigInt(legalOf(s) > 0 ? need(last(s).legal) : 0) / 2n);
    // In its first month: a partner's people need no hiring.
    expect(last(s)).toMatchObject({ month: paid + 1, seats: 1, reason: '', placed });
    // 100 bp on what was placed, of which the partner keeps four tenths.
    expect(last(s).fee).toBe(bpsOf(placed, 100));
    expect(last(s).partner).toBe(Math.round(bpsOf(placed, 100) * 0.4));
    play(s, 2);
    expect(s.bank.ledger.journal.filter((e) => e.source === 'business.commit')).toHaveLength(1);
  });

  it('build: its team on the hiring lag, the platform commitment once, and capacity that ramps over the signed months', () => {
    const slow: BusinessTerms = { ...terms, route: { mode: 'build', producers: 1, platformCents: 1_000_000, rampMonths: 8 } };
    const s = openDesk(slow);
    sign(s, { modes: { staffing: 'manual' } });
    const paid = desk(s).paid;
    expect(entries(s, paid, 'business.commit').flatMap((e) => e.lines.map((l) => l.amount))).toEqual([1_000_000, -1_000_000]);
    play(s, 5);
    // Hired in the month after funding, a producer joins three months on; until then the platform alone is paid.
    expect(c.config.staffing.hiring.producerMonths).toBe(3);
    const rows = desk(s).history.map((h) => [h.month - paid, h.seats, h.reason, h.capacity, h.cost]);
    expect(rows).toEqual([[1, 0, 'Hiring', 0, PLATFORM], [2, 0, 'Hiring', 0, PLATFORM], [3, 0, 'Hiring', 0, PLATFORM],
      // Four eighths of four credits a month is two, and five eighths is still two; one producer and the platform.
      [4, 1, '', 2, STAFF + PLATFORM], [5, 1, '', 2, STAFF + PLATFORM]]);
    play(s, 3);
    // Eight eighths: the full four.
    expect(last(s)).toMatchObject({ month: paid + 8, capacity: 4, slots: 4 });
    expect(s.bank.ledger.journal.filter((e) => e.source === 'business.commit')).toHaveLength(1);
  });

  it('lift-out: signing and guarantees paid once, the team on the usual lag, and no book brought with it', () => {
    const s = openDesk(liftout);
    const paid = desk(s).paid;
    // $50,000.00 of signing payments and $30,000.00 of guarantees, expensed once when funded.
    expect(commitment(liftout)).toBe(8_000_000);
    expect(entries(s, paid, 'business.commit').flatMap((e) => e.lines.map((l) => l.amount))).toEqual([8_000_000, -8_000_000]);
    expect(desk(s)).toMatchObject({ seats: 0, book: { credits: [] }, history: [] });
    sign(s, { modes: { staffing: 'manual' } });
    play(s, 5);
    expect(desk(s).history.map((h) => [h.month - paid, h.seats, h.cost])).toEqual([[1, 0, PLATFORM], [2, 0, PLATFORM], [3, 0, PLATFORM], [4, 2, 2 * STAFF + PLATFORM], [5, 2, 2 * STAFF + PLATFORM]]);
    // Two producers, fully ramped after two months: eight credits a month. Four portable clients were signed for and none is admitted.
    expect(last(s)).toMatchObject({ capacity: 8, slots: 8, led: [], placed: 0, fee: 0, stock: 0 });
    expect(desk(s).book.credits).toEqual([]);
    expect(s.bank.loans.material.loans.some((x) => x.agent !== undefined)).toBe(false);
    expect(s.bank.ledger.journal.filter((e) => e.source === 'business.commit')).toHaveLength(1);
  });

  it('buy: terms and valuation only, with no desk, no cash and no closing', () => {
    const s = launch(purchase);
    const before = s.bank.ledger.journal.filter((e) => e.source === 'business.commit').length;
    toAuthority(s);
    expect(status(s)).toBe('marketplace');
    expect(need(s.businesses.cases[0]).effective).toBeNull();
    expect(s.businesses.events.some((e) => /proposal only\. Acquisition closing unavailable/.test(e.message))).toBe(true);
    // The proposal cannot be funded, opens no desk and moves no cash, this month or later.
    expect(engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', month: month(s), amount: commitment(purchase) }] }).ok).toBe(false);
    play(s, 3);
    expect(s.entityBooks?.syndications).toBeUndefined();
    expect(s.bank.ledger.journal.filter((e) => e.source === 'business.commit')).toHaveLength(before);
    expect(s.bank.ledger.journal.some((e) => e.source.startsWith('syndications.'))).toBe(false);
    expect(Number(s.bank.ledger.balances[FEES])).toBe(0);
    // Price and integration are $550,000.00 against a $4,000,000.00 book: all kept, a fifth lost as signed, all lost.
    const v = view(s);
    expect(v.acquisition).toMatchObject({ seller: 'sellerDesk', incoming: 400_000_000, cost: 55_000_000, settled: 0, available: false,
      cases: [{ loss: 0, lost: 0, retained: 400_000_000, netBookLessCost: 345_000_000 }, { loss: 0.2, lost: 80_000_000, retained: 320_000_000, netBookLessCost: 265_000_000 }, { loss: 1, lost: 400_000_000, retained: 0, netBookLessCost: -55_000_000 }] });
    expect(v.constraints).toMatchObject({ authority: false, funding: false, intake: false, serviceExisting: false });
    expect(need(v.syndications).valuation.conversion).toBeNull();
    // A sale or a conversion of what was never opened is refused.
    expect(send(s, 'offer', { askingCents: 1_000_000, share: 1 }).ok).toBe(false);
    expect(send(s, 'convert', { counterparty: 'agentPartner', bankShare: 0.6, setupCents: 0 }).ok).toBe(false);
    engine.load(engine.save(s));
  });

  it('refuses the combinations that cannot be had', () => {
    // A second desk beside a live one, a desk on a subsidiary, a partner converted to a partner.
    const s = clone(staffed);
    expect(send(s, 'launch', { terms }, 2).ok).toBe(false);
    expect(send(s, 'launch', { terms: { ...terms, line: 'syndicationOffice' } }, 2).ok).toBe(false);
    expect(send(s, 'launch', { terms: { line: 'customerSwaps', route: terms.route, syndication: mandate } }, 2).ok).toBe(false);
    const p = openDesk(partner);
    expect(send(p, 'convert', { counterparty: 'another', bankShare: 0.5, setupCents: 0 }).ok).toBe(false);
    // A led credit is not sold on or participated out again while the bank is its agent.
    const led = clone(one);
    const loan = need(desk(led).book.credits[0]).loan;
    sign(led, { modes: { materialLoans: 'manual' } });
    sign(led, { loanActions: [{ loan, action: 'sell' }] });
    const before = need(led.bank.loans.material.loans.find((x) => x.id === loan)).balance;
    play(led);
    const after = need(led.bank.loans.material.loans.find((x) => x.id === loan));
    expect(after.agent).toBe(1);
    expect(after.balance).toBeLessThan(before);
    expect(after.balance).toBeGreaterThan(before * 0.9);
    expect(desk(led).book.credits).toHaveLength(1);
  });
});

describe('refusal, cancellation, expiry, suspension and restart (C5)', () => {
  it('refuses the desk at its first effective turn where the panel has not accepted, has not been approved or lapses first', () => {
    for (const bad of [{ accepted: false }, { approved: false }, { expires: 9 }]) {
      const s = launch({ ...terms, syndication: { ...mandate, ...bad } });
      play(s, 8);
      // The last blocked turn: still building at the open of month 9.
      expect(status(s)).toBe('building');
      play(s);
      expect(status(s)).toBe('refused');
      expect(s.businesses.events.at(-1)).toMatchObject({ month: 9, message: 'syndications #1 Participation agreement declined or expired' });
      expect(engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', month: 10, amount: commitment(terms) }] }).ok).toBe(false);
      expect(send(s, 'restart').ok).toBe(false);
      expect(send(s, 'renew').ok).toBe(false);
      play(s, 2);
      expect(s.entityBooks?.syndications).toBeUndefined();
      expect(s.bank.ledger.journal.some((e) => e.source === 'business.commit' || e.source.startsWith('syndications.'))).toBe(false);
    }
  });

  it('cancels before effectiveness at no further cost, and lets the line be filed again', () => {
    const s = launch();
    play(s, 2);
    expect(status(s)).toBe('review');
    expect(send(s, 'cancel').ok).toBe(true);
    // One instruction at a time: a second in the same month is refused.
    expect(send(s, 'cancel').ok).toBe(false);
    play(s);
    expect(status(s)).toBe('cancelled');
    expect(s.businesses.events.at(-1)).toMatchObject({ month: 3, message: 'syndications #1 cancelled' });
    expect(send(s, 'cancel').ok).toBe(false);
    expect(send(s, 'renew').ok).toBe(false);
    expect(engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', month: month(s), amount: commitment(terms) }] }).ok).toBe(false);
    // The line is free again: a new case is filed under a new number and reviewed afresh.
    expect(send(s, 'launch', { terms }, 2).ok).toBe(true);
    play(s, 2);
    expect(s.businesses.cases.map((b) => [b.id, b.status, b.filed])).toEqual([[1, 'cancelled', 1], [2, 'review', 4]]);
    expect(s.entityBooks?.syndications).toBeUndefined();
    // Once effective a desk cannot be cancelled: it is run off.
    expect(send(clone(opened), 'cancel').ok).toBe(false);
  });

  it('expires where the board’s consent has run out, and is effective the turn after an explicit renewal', () => {
    const s = launch();
    play(s, 8);
    expect(need(s.businesses.cases[0])).toMatchObject({ status: 'building', earliest: 9, effective: null });
    play(s);
    // Month 9, the earliest turn: the consent signed in month 1 is too old. Nothing renews it but the player.
    expect(status(s)).toBe('expired');
    play(s, 3);
    expect(status(s)).toBe('expired');
    expect(send(s, 'renew').ok).toBe(true);
    const at = month(s);
    play(s);
    expect(need(s.businesses.cases[0])).toMatchObject({ status: 'effective', effective: at });
    // Authority alone opens nothing: no desk, no cost, no leading, until the commitment is funded.
    expect(s.entityBooks?.syndications).toBeUndefined();
    play(s, 2);
    expect(s.entityBooks?.syndications).toBeUndefined();
    expect(s.bank.ledger.journal.some((e) => e.source.startsWith('syndications.'))).toBe(false);
  });

  it('shows funding, staffing, capacity and readiness as separate constraints', () => {
    const unfunded = toAuthority(launch());
    expect(view(unfunded).constraints).toMatchObject({ authority: true, funding: false, staffing: false, capacity: 0, operational: false, intake: false });
    // A commitment for any amount but the quote is refused; the quote is $10,000.00.
    expect(engine.submitDecisions(unfunded, { entityOrders: [{ id: 1, action: 'commit', month: month(unfunded), amount: commitment(terms) - 1 }] }).ok).toBe(false);
    expect(engine.submitDecisions(unfunded, { entityOrders: [{ id: 1, action: 'commit', month: month(unfunded), amount: commitment(terms) + 1 }] }).ok).toBe(false);
    // Funded and hiring: money is no longer what holds it.
    const hiring = clone(opened);
    play(hiring);
    expect(view(hiring).constraints).toMatchObject({ authority: true, funding: true, staffing: false, capacity: 0, operational: false, intake: false });
    // Staffed and leading: four credits a month.
    expect(view(one).constraints).toMatchObject({ authority: true, funding: true, staffing: true, capacity: 4, operational: true, intake: true, serviceExisting: true });
    // Paused by its own policy: staffed and funded, not operating.
    const paused = clone(one);
    order(paused, { policy: { mode: 'manual', lead: false, hold: 0.5, fee: 0.005 } });
    play(paused);
    expect(view(paused).constraints).toMatchObject({ authority: true, funding: true, staffing: true, capacity: 0, operational: false, intake: false, serviceExisting: true });
    // A hiring freeze holds the people back and nothing else.
    const frozen = clone(opened);
    sign(frozen, { modes: { staffing: 'manual' } });
    sign(frozen, { staffing: { hiringFreeze: true } });
    play(frozen, 6);
    expect(last(frozen)).toMatchObject({ seats: 0, reason: 'Hiring' });
    expect(view(frozen).constraints).toMatchObject({ authority: true, funding: true, staffing: false });
  });

  it('suspends on a compliance finding, keeps servicing, and restarts only when cured and told to', () => {
    const s = clone(one);
    const credit = need(desk(s).book.credits[0]);
    // An invented lapse: every compliance program at nothing.
    const sound = Array.from(s.compliance.strength);
    s.compliance.strength.fill(0);
    ask(s, 'ci_term', 4 * legalOf(s));
    play(s);
    expect(status(s)).toBe('suspended');
    expect(last(s)).toMatchObject({ month: 16, reason: 'suspended', finding: true, capacity: 0, led: [], fee: 0 });
    // Servicing went on: the participants were paid their month.
    expect(need(last(s).rows[0]).principal).toBeGreaterThan(0);
    expect(need(last(s).purchase).open).toBe('suspended');
    // Not cured: a restart is refused. Nothing restarts it meanwhile.
    expect(send(s, 'restart').ok).toBe(false);
    play(s, 2);
    expect(status(s)).toBe('suspended');
    // Cured (the programs restored), and still suspended until the player says so.
    s.compliance.strength.set(sound);
    play(s);
    expect(last(s)).toMatchObject({ reason: 'suspended', finding: false });
    play(s, 2);
    expect(status(s)).toBe('suspended');
    // The last blocked turn and the first effective one: the restart signed in a month takes effect in it.
    const before = last(s).month;
    expect(send(s, 'restart').ok).toBe(true);
    const asked = lead(s);
    expect(status(s)).toBe('effective');
    expect(last(s)).toMatchObject({ month: before + 1, reason: '', led: [{ asked }] });
    expect(closeOf(s, 1, before)).toMatchObject({ reason: 'suspended', led: [] });
    expect(desk(s).book.credits).toHaveLength(2);
    expect(desk(s).book.credits[0]?.loan).toBe(credit.loan);
  });

  it('cannot restart on an agreement that has run out: it is renewed first, and then restarted, each by hand', () => {
    const short = openDesk({ ...terms, syndication: { ...mandate, expires: 17 } });
    sign(short, { modes: { staffing: 'manual' } });
    play(short, 6);
    // Month 17 was the first month past the agreement.
    expect(status(short)).toBe('suspended');
    expect(closeOf(short, 1, 16).reason).toBe('');
    expect(closeOf(short, 1, 17).reason).toBe('suspended');
    expect(send(short, 'restart').ok).toBe(false);
    order(short, { renew: { panel: mandate.panel, expires: 240, accepted: true } });
    // The renewal is locked with the month: a restart signed beside it is still against the old date.
    expect(send(short, 'restart').ok).toBe(false);
    play(short);
    expect(desk(short).expires).toBe(240);
    expect(status(short)).toBe('suspended');
    expect(send(short, 'restart').ok).toBe(true);
    lead(short);
    expect(status(short)).toBe('effective');
    expect(last(short).led).toHaveLength(1);
  });
});

describe('the desk’s life: idle, overloaded, in a strained market (C6)', () => {
  it('no activity: costs its people and platform and nothing else, month after month', () => {
    const s = clone(staffed);
    // No credit above the hold comes: the month's closings are left as the bank's lenders made them.
    play(s, 3);
    for (const h of desk(s).history.slice(-3)) {
      expect(h).toMatchObject({ seats: 1, reason: '', led: [], placed: 0, fee: 0, partner: 0, collected: 0, remitted: 0, skim: 0, stock: 0, retained: 0, cost: STAFF + PLATFORM, payroll: STAFF });
      expect(s.bank.ledger.journal.filter((e) => e.period === h.month && e.source.startsWith('syndications.')).map((e) => e.source)).toEqual(['syndications.office']);
      expect(cashOf(s, h.month, 'syndications.')).toBe(-(STAFF + PLATFORM));
      expect(periodRecord(s.bank.ledger, h.month).activity[FEES]).toBe(0);
      expect(periodRecord(s.bank.ledger, h.month).closing[CUSTODY]).toBe(0);
    }
    expect(s.bank.loans.material.loans.some((x) => x.agent !== undefined)).toBe(false);
  });

  it('overload: leads no more a month than its people can, administers no more than their span, and pays the step', () => {
    // An invented small desk: one credit a month for each producer, two administered in all.
    const small = createEngine({ ...bankConfig, syndications: { ...q, capacity: 1, span: 2 } }, { checkInvariants: true });
    const s = clone(staffed);
    const go = () => small.advance(s, { target: { months: 1 }, stopOn: [] });
    const limit = (g: GameState) => Number(BigInt(legalOf(g)) / 2n);
    // Month 15: a credit of four legal limits is asked, and closings enough for several more are waiting behind it.
    const first = 4 * legalOf(s);
    ask(s, 'ci_term', first);
    s.bank.loans.material.pending[c.loans.findIndex((l) => l.id === 'ci_term')] = 6 * legalOf(s);
    const hold = limit(s);
    go();
    expect(last(s)).toMatchObject({ capacity: 1, slots: 1, led: [{ asked: first, retained: hold, placed: first - hold }] });
    // Other credits were made that month, and none of them was led: the desk had no producer free.
    const others = s.bank.loans.material.loans.filter((x) => x.made === 15 && x.agent === undefined && x.lead === '');
    expect(others.length).toBeGreaterThan(0);
    expect(s.bank.loans.material.loans.filter((x) => x.agent === 1)).toHaveLength(1);
    // Month 16: the second and last the desk can administer.
    ask(s, 'ci_term', 4 * legalOf(s));
    go();
    expect(last(s)).toMatchObject({ capacity: 1, slots: 1 });
    expect(last(s).led).toHaveLength(1);
    expect(desk(s).book.credits).toHaveLength(2);
    // Month 17: full. A third credit of the same size is made the old way, sold down at the limit with no fee.
    const third = 4 * legalOf(s), house = legalOf(s);
    ask(s, 'ci_term', third);
    go();
    expect(last(s)).toMatchObject({ capacity: 1, slots: 0, led: [], fee: 0, placed: 0 });
    expect(s.bank.loans.material.loans.some((x) => x.made === 17 && x.agent === undefined && x.lent === house && x.participated === third - house)).toBe(true);
    // Two credits administered and one step of the platform reached: $16,000 + $9,000 + 2 × $150 + $4,000.
    expect(last(s).cost).toBe(STAFF + PLATFORM + 2 * ADMINISTER + STEP);
    expect(need(small.businesses(s).cases.find((x) => x.id === 1)).constraints).toMatchObject({ capacity: 0, intake: false, staffing: true, funding: true });
    small.load(small.save(s));
  });

  /** A bank in a simulated economy (the invented macro, industry and market fixtures), its desk opened with a partner. */
  function economyOf(industry: ReturnType<typeof industryFixture>) {
    const assets = { ...fixtureAssets(), industry, markets };
    const live = createEngine(bankConfig, { assets, checkInvariants: true });
    const s = live.newGame(national);
    const submit = (o: object) => expect(live.submitDecisions(s, o as never).ok).toBe(true);
    submit({ modes: { securities: 'manual' } });
    live.advance(s, { target: { months: 1 }, stopOn: [] });
    submit({ business: { month: 1, id: 1, action: 'launch', terms: partner } });
    while (status(s) !== 'effective') {
      if (month(s) > 30) throw Error('The desk never became effective');
      if (status(s) === 'expired') submit({ business: { month: month(s), id: 1, action: 'renew' } });
      live.advance(s, { target: { months: 1 }, stopOn: [] });
    }
    submit({ entityOrders: [{ id: 1, action: 'commit', month: month(s), amount: 500_000 }] });
    live.advance(s, { target: { months: 1 }, stopOn: [] });
    submit({ modes: { staffing: 'manual' } });
    const at = month(s), legal = legalOf(s), asked = 4 * legal, kept = Number(BigInt(legal) / 2n), placed = asked - kept;
    // An invented panel that takes twice this credit's placement a month in ordinary markets.
    const panel = createEngine({ ...bankConfig, syndications: { ...q, panel: { ...q.panel, monthly: 2 * placed } } }, { assets, checkInvariants: true });
    return { live, panel, s, at, legal, asked, kept, placed };
  }

  // The owner, 2026-12-22 (9.27): other banks fund a new credit in full or it is not led. The original
  // four small banks cannot, whatever the panel's room, so the desk leads nothing and earns nothing.
  it('leads nothing in a calm market whose banks cannot fund the credit', () => {
    const { live, panel, s, at, asked, placed } = economyOf(industryFixture());
    const calm = live.load(live.save(s));
    ask(calm, 'ci_term', asked);
    panel.advance(calm, { target: { months: 1 }, stopOn: [] });
    expect(last(calm)).toMatchObject({ month: at, stress: 1, room: 2 * placed, led: [], placed: 0, fee: 0 });
    expect(calm.bank.loans.material.loans.some((x) => x.agent !== undefined)).toBe(false);
    expect(calm.industry?.matched?.rights.some((r) => r.loan.primary) ?? false).toBe(false);
    expect(Number(periodRecord(calm.bank.ledger, at).activity[FEES])).toBe(0);
  });

  it('adverse: a strained credit market cuts what the panel will take, and a credit it cannot take whole is not led', () => {
    // Banks with the room to fund it, and coupons they accept at par.
    const { live, panel, s, at, legal, asked, kept, placed } = economyOf(participantIndustry());
    lockTermPipeline(panel.catalog, s, panel.catalog.loans.findIndex((p) => p.id === 'ci_term'));
    const calm = live.load(live.save(s));
    ask(calm, 'ci_term', asked);
    panel.advance(calm, { target: { months: 1 }, stopOn: [] });
    // Spreads at rest: the panel's room is its usual, and the credit is led.
    expect(last(calm)).toMatchObject({ month: at, stress: 1, room: 2 * placed, led: [{ asked, retained: kept, placed }], fee: bpsOf(placed, 50) });
    // The same month with corporate spreads ten points wide, well past what the loan market calls its worst.
    expect(c.config.sales.market).toMatchObject({ spreadSensitivity: 40, highestStress: 3 });
    const strained = live.load(live.save(s));
    const path = consensusPath(need(strained.macro).outlook), count = path.values.length / path.months;
    const wide = { ...path, values: Float64Array.from(path.values) };
    for (let row = 0; row < path.months; row++) wide.values[row * count + panel.catalog.macro.layout.at.bbbSpread] = 0.1;
    panel.playAlong(strained, wide, 1);
    // Stress is capped at three times: the panel takes a third of its usual, two thirds of this placement.
    const cut = Math.floor((2 * placed) / 3);
    expect(last(strained)).toMatchObject({ month: at, stress: 3, room: cut, led: [], placed: 0, fee: 0 });
    expect(cut).toBeLessThan(placed);
    // With that room the credit is not one the desk can lead, where the calm market's room took it whole.
    const limits = { legal, house: legal, hold: 0.5, skin: q.skin, slots: 4 };
    expect(leadTerms(asked, { ...limits, room: cut })).toEqual({ led: false, reason: 'Panel' });
    expect(leadTerms(asked, { ...limits, room: 2 * placed })).toEqual({ led: true, retained: kept, placed });
    // A third of the credit's placement fits and one cent more does not.
    expect(leadTerms(kept + cut, { ...limits, room: cut })).toEqual({ led: true, retained: kept, placed: cut });
    expect(leadTerms(kept + cut + 1, { ...limits, room: cut })).toEqual({ led: false, reason: 'Panel' });
    expect(strained.bank.loans.material.loans.some((x) => x.agent !== undefined)).toBe(false);
    expect(Number(periodRecord(strained.bank.ledger, at).activity[FEES])).toBe(0);
    // The credit the calm month led, carried through two months of the strained path: an economy made to follow a path
    // draws no loan one by one, and the participants are neither paid off nor forgotten. They are serviced with the cohort.
    const stock = last(calm).stock;
    panel.playAlong(calm, { ...wide, start: wide.start + 1 }, 2);
    const driven = need(calm.entityBooks?.syndications?.[0]).history.slice(-2);
    expect(driven.map((h) => [h.month, h.stress, h.led.length, h.rows.length, h.fee])).toEqual([[at + 1, 3, 0, 1, 0], [at + 2, 3, 0, 1, 0]]);
    expect(need(driven[1]).stock).toBeLessThan(stock);
    expect(need(driven[1]).stock).toBeGreaterThan(stock * 0.9);
    for (const h of driven) {
      expect(need(h.rows[0])).toMatchObject({ loss: 0, proceeds: 0, inKind: 0, forgiven: 0, paying: true });
      expect(h.remitted).toBe(h.collected - h.skim);
      expect(periodRecord(calm.bank.ledger, h.month).closing[CUSTODY]).toBe(0);
    }
    expect(calm.bank.loans.material.loans.filter((x) => x.agent === 1)).toHaveLength(1);
    // Back in its own economy the game goes on, and saves.
    panel.advance(calm, { target: { months: 2 }, stopOn: [] });
    expect(need(calm.entityBooks?.syndications?.[0]).book.credits).toHaveLength(1);
    panel.load(panel.save(calm));
  });
});

describe('leaving the desk (C6)', () => {
  it('wind-down with nothing led: intake stops, notice and termination are paid once, and the desk is discharged', () => {
    const s = clone(staffed);
    play(s);
    expect(send(s, 'runoff').ok).toBe(true);
    const exit = month(s);
    ask(s, 'ci_term', 4 * legalOf(s));
    play(s);
    expect(status(s)).toBe('runoff');
    // One producer's pay doubled as notice ($32,000.00) and one month of the platform ($9,000.00), in the month of exit.
    expect(c.config.profit.terminationMonths).toBe(1);
    expect(last(s)).toMatchObject({ month: exit, reason: 'runoff', capacity: 0, led: [], fee: 0, payroll: 2 * STAFF, cost: 2 * STAFF + PLATFORM });
    expect(cashOf(s, exit, 'syndications.')).toBe(-(2 * STAFF + PLATFORM));
    expect(desk(s)).toMatchObject({ exit, seats: 0 });
    play(s);
    // The month after costs nothing, and discharges the desk.
    expect(last(s)).toMatchObject({ month: exit + 1, seats: 0, cost: 0, payroll: 0 });
    expect(desk(s).completed).toBe(exit + 1);
    play(s, 3);
    expect(desk(s).history.at(-1)?.month).toBe(exit + 1);
    for (let m = exit + 1; m < month(s); m++) expect(s.bank.ledger.journal.some((e) => e.period === m && e.source.startsWith('syndications.'))).toBe(false);
    // In its life the producer was paid for one month's work and then the notice, once.
    expect(desk(s).history.map((h) => h.payroll)).toEqual([0, 0, 0, STAFF, 2 * STAFF, 0]);
    // No instruction reaches a desk that has left; the line itself may be filed again.
    expect(engine.submitDecisions(s, { syndications: { month: month(s), id: 1, policy: { mode: 'manual', lead: true, hold: 0.5, fee: 0.005 } } }).ok).toBe(false);
    expect(send(s, 'restart').ok).toBe(false);
    expect(send(s, 'launch', { terms }, 2).ok).toBe(true);
    engine.load(engine.save(s));
  });

  it('wind-down with a credit led: services the participants to nothing, then pays its notice and is discharged', () => {
    const s = clone(one);
    const credit = need(desk(s).book.credits[0]);
    expect(send(s, 'runoff').ok).toBe(true);
    const exit = month(s);
    // Asked in the month of exit and after: nothing more is led.
    ask(s, 'ci_term', 4 * legalOf(s));
    play(s);
    ask(s, 'ci_term', 4 * legalOf(s));
    play(s, 2);
    for (const h of desk(s).history.slice(-3)) {
      expect(h).toMatchObject({ reason: 'runoff', capacity: 0, led: [], fee: 0, seats: 1, cost: STAFF + PLATFORM + ADMINISTER });
      expect(need(h.rows[0]).principal).toBeGreaterThan(0);
      expect(need(h.purchase).open).toBe('runoff');
    }
    expect(desk(s).book.credits.map((x) => x.loan)).toEqual([credit.loan]);
    expect(desk(s)).toMatchObject({ exit, seats: 1 });
    expect(desk(s).completed).toBeUndefined();
    // An invented certainty that the borrower repays: asked for more collateral, it takes the loan elsewhere.
    const sure = createEngine({ ...bankConfig, material: { ...bankConfig.material, actions: { ...bankConfig.material.actions, secure: { ...bankConfig.material.actions.secure, leaves: 1 } } } }, { checkInvariants: true });
    sign(s, { modes: { materialLoans: 'manual' }, loanActions: [{ loan: credit.loan, action: 'secure' }] });
    const go = () => sure.advance(s, { target: { months: 1 }, stopOn: [] });
    const held = need(last(s).rows[0]).outstanding;
    go();
    const paid = last(s);
    // Every cent the participants still held came back to them, with the month's interest, once.
    expect(need(paid.rows[0])).toMatchObject({ principal: held, outstanding: 0, balance: 0, loss: 0 });
    expect(paid).toMatchObject({ stock: 0, retained: 0, cost: STAFF + PLATFORM + ADMINISTER });
    expect(periodRecord(s.bank.ledger, paid.month).closing[CUSTODY]).toBe(0);
    expect(desk(s).book.credits).toEqual([]);
    go();
    // Nothing left to service: notice and termination, once.
    expect(last(s)).toMatchObject({ month: paid.month + 1, payroll: 2 * STAFF, cost: 2 * STAFF + PLATFORM, rows: [], collected: 0 });
    go();
    expect(last(s)).toMatchObject({ month: paid.month + 2, cost: 0, seats: 0 });
    expect(desk(s).completed).toBe(paid.month + 2);
    // Over its whole life the participants were paid back exactly what they put in: no loss, no forgiveness, nothing in kind.
    const rows = desk(s).history.flatMap((h) => h.rows);
    expect(rows.reduce((n, r) => n + r.principal, 0)).toBe(credit.placed);
    expect(rows.reduce((n, r) => n + r.loss + r.forgiven + r.inKind + r.proceeds, 0)).toBe(0);
    // One agent fee in its life, and notice paid once.
    expect(desk(s).history.filter((h) => h.fee > 0).map((h) => h.month)).toEqual([15]);
    expect(desk(s).history.filter((h) => h.payroll === 2 * STAFF)).toHaveLength(1);
    expect(Number(s.bank.ledger.balances[CUSTODY])).toBe(0);
    sure.load(sure.save(s));
  });

  it('sale: a dated proposal with no buyer changes no book and brings no proceeds, early or late', () => {
    const s = clone(one);
    play(s);
    const stock = last(s).stock;
    const before = { cash: cashOf(s, month(s) - 1, ''), credits: desk(s).book.credits.length };
    expect(send(s, 'offer', { askingCents: 50_000_000, share: 1 }).ok).toBe(true);
    const at = month(s);
    // One proposal a month.
    expect(send(s, 'offer', { askingCents: 60_000_000, share: 1 }).ok).toBe(false);
    const twin = clone(s);
    Reflect.deleteProperty(need(twin.businesses.cases[0]), 'offer');
    play(s);
    play(twin);
    expect(need(s.businesses.cases[0]).offer).toEqual({ month: at, share: 1, askingCents: 50_000_000, stock, queue: 0, unpaid: 0 });
    expect(s.businesses.events.some((e) => e.month === at && /sale proposed at 50000000 cents, no buyer\. Book and obligations retained/.test(e.message))).toBe(true);
    // Beside a game that never proposed it: the same ledger to the cent, the same desk, the same credits.
    expect(Array.from(s.bank.ledger.balances)).toEqual(Array.from(twin.bank.ledger.balances));
    expect(desk(s).book).toEqual(desk(twin).book);
    expect(last(s)).toEqual(last(twin));
    expect(status(s)).toBe('effective');
    expect(before.credits).toBe(1);
    const v = need(view(s).syndications).valuation;
    expect(v.sale).toMatchObject({ buyer: null, proceeds: 0, offer: { askingCents: 50_000_000 } });
    expect(v.sale.indication).toBeGreaterThan(0);
    // Marked down in a strained market by the config's cycle discount.
    // 2026-12-26, Stage 34 (the owner): was the rounded indication marked down and rounded again, to the cent. The engine marks down the exact price and
    // rounds once, so the two may differ by half a cent and by the discounted half cent of the indication: 0.85 at a discount of 0.3. Repair 2 (a borrower
    // who catches up pays all the interest missed) moved the price to where they do, 7300685 against 7300686.
    const kept = 1 - c.config.profit.cycleDiscount;
    expect(Number.isSafeInteger(v.sale.adverse)).toBe(true);
    expect(Math.abs(v.sale.adverse - v.sale.indication * kept)).toBeLessThanOrEqual(0.5 + 0.5 * kept + 1e-6);
    expect(v.quality).toBe(1);
    expect(v.obligations).toEqual({ credits: 1, stock: last(s).stock, retained: last(s).retained });
    // Months later nothing has been received for it.
    play(s, 3);
    play(twin, 3);
    expect(Array.from(s.bank.ledger.balances)).toEqual(Array.from(twin.bank.ledger.balances));
    expect(s.bank.ledger.journal.some((e) => /sale|proceeds|divest/i.test(e.source) && e.source.includes('business'))).toBe(false);
  });

  it('sale against conversion: the same year of fees, valued as a sale and as a partner’s share', () => {
    const value = (s: GameState) => {
      const v = need(view(s).syndications).valuation, history = desk(s).history, annual = 12 / history.length;
      const year = (f: (h: (typeof history)[number]) => number) => Math.round(annual * history.reduce((n, h) => n + f(h), 0));
      return { v, history, year };
    };
    // One producer, built: with a partner the bank would still pay one seat, so a conversion saves no pay and only
    // gives up the partner's share. On these figures no share short of the whole leaves the bank as well off.
    const s = clone(one);
    play(s, 2);
    const built = value(s);
    const fees = built.year((h) => h.fee), payroll = built.year((h) => h.payroll);
    expect(built.v.months).toBe(built.history.length);
    expect(payroll).toBe(built.year((h) => (h.seats > 0 ? STAFF : 0)));
    expect(built.v.conversion).toMatchObject({ fees, kept: fees, payroll, partnerPayroll: payroll, saved: 0, evenShare: 1, proceeds: 0 });
    expect(built.v.sale.proceeds).toBe(0);
    expect(built.v.sale.indication).toBeGreaterThan(0);
    expect(built.v.revenue).toBe(built.year((h) => h.fee - h.partner + h.skim));
    expect(built.v.pretax).toBeLessThan(built.v.revenue);
    // Two producers, lifted out: a partner's one seat saves the second producer's pay, and the two courses are even
    // where the share of the fees given up equals that pay.
    const two = openDesk(liftout);
    sign(two, { modes: { staffing: 'manual' } });
    play(two, 3);
    lead(two);
    play(two);
    const team = value(two);
    const teamFees = team.year((h) => h.fee), saved = team.year((h) => (h.seats > 0 ? STAFF : 0));
    expect(team.history.filter((h) => h.seats === 2)).toHaveLength(2);
    expect(team.v.conversion).toMatchObject({ fees: teamFees, kept: teamFees, payroll: 2 * saved, partnerPayroll: saved, saved, proceeds: 0 });
    expect(need(team.v.conversion).evenShare).toBeCloseTo((teamFees - saved) / teamFees, 12);
    expect(need(need(team.v.conversion).evenShare)).toBeLessThan(1);
    // A partner desk has nothing to convert to.
    expect(need(view(openDesk(partner)).syndications).valuation.conversion).toBeNull();
  });

  it('conversion to a partner: the old desk runs off what it led, the partner desk leads what is new, and each cent is counted once', () => {
    const s = clone(one);
    // The player's own purchase rule, signed on the desk before it is converted.
    const own = { amount: 0.4, grade: 3, diligence: 'thorough', concentration: 0.3 } as const;
    order(s, { rule: own });
    play(s);
    expect(desk(s).rule).toEqual(own);
    const old = need(desk(s).book.credits[0]);
    expect(send(s, 'convert', { counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 }).ok).toBe(true);
    const signed = month(s);
    play(s);
    // A runoff of the desk and a separately reviewed partnership: nothing transferred, nothing received.
    expect(s.businesses.cases.map((b) => [b.id, b.terms.route.mode, b.status, b.converts])).toEqual([[1, 'build', 'runoff', undefined], [2, 'partner', 'review', 1]]);
    expect(desk(s)).toMatchObject({ exit: signed });
    expect(desk(s).book.credits.map((x) => x.loan)).toEqual([old.loan]);
    toAuthority(s, 2);
    // Filed in the month signed; two months of plan review and three turns.
    expect(need(s.businesses.cases[1])).toMatchObject({ filed: signed, earliest: signed + 5, effective: signed + 5 });
    // Until the partnership is funded there is one desk, in runoff, and it leads nothing.
    expect(s.entityBooks?.syndications).toHaveLength(1);
    expect(desk(s).history.slice(-5).every((h) => h.led.length === 0 && h.reason === 'runoff' && h.rows.length === 1)).toBe(true);
    sign(s, { entityOrders: [{ id: 2, action: 'commit', month: month(s), amount: 500_000 }] });
    const funded = month(s);
    play(s);
    expect(deskOf(s, 2)).toMatchObject({ paid: funded, book: { credits: [] } });
    // The player's own rule goes with them to the desk that now governs: it is not put back to the house's figures by the conversion.
    expect(deskOf(s, 2).rule).toEqual(own);
    expect(deskOf(s, 2).rule).not.toBe(deskOf(s, 1).rule);
    order(s, { policy: { mode: 'manual', lead: true, hold: 0.5, fee: 0.005 } }, 2);
    const asked = lead(s), placed = asked - Number(BigInt(closeOf(s, 2, funded + 1).legal) / 2n);
    const led = closeOf(s, 2, funded + 1);
    // The new credit is the partner desk's; the old one is still the old desk's. Neither is in both.
    expect(led).toMatchObject({ seats: 1, led: [{ asked, placed }], fee: bpsOf(placed, 50), partner: Math.round(bpsOf(placed, 50) * 0.4) });
    expect(deskOf(s, 1).book.credits.map((x) => x.loan)).toEqual([old.loan]);
    expect(deskOf(s, 2).book.credits.map((x) => x.loan)).toEqual([led.led[0]?.loan]);
    expect(closeOf(s, 1, funded + 1)).toMatchObject({ led: [], fee: 0, reason: 'runoff' });
    play(s, 2);
    // Every month since the conversion: fee income is the two desks' net fees, servicing their two skims and the old
    // product skim, custody empty, and the desks' cash their fees and skims less their costs.
    for (let m = signed; m < month(s); m++) {
      const rows = [1, 2].flatMap((id) => s.entityBooks?.syndications?.find((d) => d.id === id)?.history.filter((h) => h.month === m) ?? []);
      const r = periodRecord(s.bank.ledger, m);
      expect(Number(r.activity[FEES]) + rows.reduce((n, h) => n + h.fee - h.partner, 0)).toBe(0);
      expect(r.closing[CUSTODY]).toBe(0);
      const skim = rows.reduce((n, h) => n + h.skim, 0);
      const posted = entries(s, m, 'syndications.servicing').flatMap((e) => e.lines).filter((l) => l.account === SERVICING).reduce((n, l) => n + l.amount, 0);
      expect(posted + skim).toBe(0);
      expect(cashOf(s, m, 'syndications.')).toBe(rows.reduce((n, h) => n + h.fee - h.partner + h.skim - h.cost, 0));
      // Each credit is serviced by one desk only.
      const serviced = rows.flatMap((h) => h.rows.map((x) => x.loan));
      expect(new Set(serviced).size).toBe(serviced.length);
    }
    // The purchase rule passed to the desk with authority, with the player's own figures: by hand they are the rule in force.
    expect(need(view(s, 2).syndications).purchase).toMatchObject({ governs: true, own, rule: { amount: 0.4, grade: 3, diligence: 2, concentration: 0.3 } });
    expect(closeOf(s, 2, month(s) - 1).purchase).toMatchObject({ rule: { amount: 0.4, grade: 3, diligence: 2, concentration: 0.3 } });
    expect(need(view(s, 1).syndications).purchase).toMatchObject({ governs: false });
    expect(closeOf(s, 1, month(s) - 1).purchase).toBeUndefined();
    expect(closeOf(s, 2, month(s) - 1).purchase).toMatchObject({ open: '' });
    engine.load(engine.save(s));
  });

  it('a conversion whose partnership is refused leaves a runoff and no partner, and nothing is presumed', () => {
    const fresh = clone(one);
    play(fresh);
    expect(send(fresh, 'convert', { counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 }).ok).toBe(true);
    const signed = month(fresh);
    play(fresh, 2);
    // Withdrawn before it is effective.
    expect(send(fresh, 'cancel', {}, 2).ok).toBe(true);
    play(fresh);
    expect(fresh.businesses.cases.map((b) => [b.id, b.status])).toEqual([[1, 'runoff'], [2, 'cancelled']]);
    // The first desk stays in runoff: intake stopped at the signature and does not come back.
    expect(deskOf(fresh, 1).exit).toBe(signed);
    expect(send(fresh, 'restart').ok).toBe(false);
    lead(fresh);
    expect(last(fresh)).toMatchObject({ reason: 'runoff', led: [] });
    expect(fresh.entityBooks?.syndications).toHaveLength(1);
    expect(fresh.bank.ledger.journal.filter((e) => e.source === 'business.commit')).toHaveLength(1);
  });
});

describe('control modes at the lock (C9)', () => {
  it('switches the desk alone by its own order, and with its area by a style or a set-all', () => {
    const s = clone(staffed);
    expect(s.settings.modes.staffing).toBe('manual');
    order(s, { policy: { mode: 'policy', lead: true, hold: 0.5, fee: 0.005 } });
    // A draft until the lock: the desk is as it was.
    expect(desk(s).policy.mode).toBe('manual');
    play(s);
    // The desk follows a policy; staffing, the area it sits in, is still by hand, and so is every other area.
    expect(desk(s).policy.mode).toBe('policy');
    expect(s.settings.modes.staffing).toBe('manual');
    const noted = need(s.changes.find((x) => x.month === 15 && x.control === 'business.syndications.1'));
    expect(noted).toMatchObject({ area: 'corporate', mode: 'policy', kind: 'action' });
    // A style reaches every area and the desk with it; so does a set-all.
    sign(s, { style: 'chair' });
    expect(desk(s).policy.mode).toBe('delegated');
    sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'manual'])) });
    expect(desk(s).policy.mode).toBe('manual');
    // Taken back by hand, the desk keeps the figures it had: nothing is reset.
    expect(desk(s).policy).toEqual({ mode: 'manual', lead: true, hold: 0.5, fee: 0.005 });
    // A switch of some other area leaves it alone.
    sign(s, { modes: { marketing: 'delegated' } });
    expect(desk(s).policy.mode).toBe('manual');
    // A desk that has left keeps the mode it had.
    const gone = clone(staffed);
    sign(gone, { business: { month: 15, id: 1, action: 'runoff' } });
    play(gone);
    sign(gone, { style: 'chair' });
    expect(desk(gone).policy.mode).toBe('manual');
  });

  it('by hand keeps the player’s figures, a policy holds them to the house’s bounds, and a department head uses the house’s own', () => {
    // The player's own figures: three hundredths of the legal limit kept, a 3% fee. Outside the house's bounds on both.
    const run = (mode: 'manual' | 'policy' | 'delegated', multiple: number, tenths: number) => {
      const s = clone(staffed);
      order(s, { policy: { mode, lead: true, hold: 0.03, fee: 0.03 } });
      const legal = legalOf(s), asked = Math.floor((legal * multiple) / tenths);
      ask(s, 'ci_term', asked);
      play(s);
      return { s, legal, asked, h: last(s) };
    };
    // By hand: 3% of the limit kept of a credit a quarter of the limit, and 300 bp on the rest.
    const hand = run('manual', 1, 4);
    const kept = Math.floor(hand.legal * 0.03);
    expect(hand.h.policy).toEqual({ mode: 'manual', lead: true, hold: 0.03, fee: 0.03 });
    expect(hand.h.led).toEqual([{ loan: hand.h.led[0]?.loan, asked: hand.asked, retained: kept, placed: hand.asked - kept }]);
    expect(hand.h.fee).toBe(bpsOf(hand.asked - kept, 300));
    // A policy: the hold brought up to the house's least, a tenth, and the fee down to its most, 100 bp.
    const policy = run('policy', 9, 10);
    const tenth = Math.floor(policy.legal * 0.1);
    expect(policy.h.policy).toEqual({ mode: 'policy', lead: true, hold: 0.1, fee: 0.01 });
    expect(policy.h.led).toEqual([{ loan: policy.h.led[0]?.loan, asked: policy.asked, retained: tenth, placed: policy.asked - tenth }]);
    expect(policy.h.fee).toBe(bpsOf(policy.asked - tenth, 100));
    // The player's own figures are kept on the desk for the day it is taken back by hand.
    expect(desk(policy.s).policy).toEqual({ mode: 'policy', lead: true, hold: 0.03, fee: 0.03 });
    // A department head: the house's half of the limit and 50 bp.
    const head = run('delegated', 4, 1);
    const half = Number(BigInt(head.legal) / 2n);
    expect(head.h.policy).toEqual({ mode: 'delegated', lead: true, hold: 0.5, fee: 0.005 });
    expect(head.h.led).toEqual([{ loan: head.h.led[0]?.loan, asked: head.asked, retained: half, placed: head.asked - half }]);
    expect(head.h.fee).toBe(bpsOf(head.asked - half, 50));
    // Each is in the change list and the digest with the mode that decided it, what it applied and what came of it.
    for (const x of [hand, policy, head]) {
      const mode = x.h.policy.mode;
      const noted = need(x.s.changes.find((e) => e.month === 15 && e.control === 'business.syndications.1'));
      expect(noted).toMatchObject({ mode, to: 'Leading, hold ' + x.h.policy.hold + ' of the legal limit, fee ' + x.h.policy.fee + ', 4 credits this month' });
      expect(engine.businesses(x.s).digest.some((e) => e.month === 15 && e.control === 'business.syndications.1' && e.mode === mode)).toBe(true);
      expect(x.s.businesses.events.some((e) => e.month === 15 && e.message === 'syndications #1 Led 1 credits, placed ' + x.h.placed + ' cents for a fee of ' + x.h.fee + '. Participants lost 0 and took 0 in kind.')).toBe(true);
    }
  });

  it('a department head stops leading when the bank is short of capital, and the player’s own order still stands by hand', () => {
    const run = (mode: 'manual' | 'delegated') => {
      const s = clone(staffed);
      order(s, { policy: { mode, lead: true, hold: 0.5, fee: 0.005 } });
      ask(s, 'ci_term', 4 * legalOf(s));
      // An invented weakness in the last report.
      (need(s.bank.capital) as { wellCapitalized: boolean }).wellCapitalized = false;
      play(s);
      return last(s);
    };
    expect(run('delegated')).toMatchObject({ reason: 'Paused', policy: { lead: false }, led: [], fee: 0 });
    // By hand the house's caution is the player's to take: the desk itself still holds back a bank short of capital.
    expect(run('manual')).toMatchObject({ reason: 'Capital', policy: { lead: true }, led: [] });
  });

  it('automates none of the reserved acts: no launch, exit, renewal, restart, conversion, funding or purchase under any style', () => {
    // A chair's bank, everything delegated, with an agreement about to run out and parts on offer.
    const s = openDesk({ ...terms, syndication: { ...mandate, expires: 15 } });
    sign(s, { style: 'chair' });
    expect(Object.values(s.settings.modes).every((m) => m === 'delegated')).toBe(true);
    play(s, 10);
    expect(month(s)).toBe(22);
    // Suspended at its agreement's end and left so: not renewed, not restarted, not run off, not converted, not replaced.
    expect(s.businesses.cases.map((b) => [b.id, b.status, b.pending])).toEqual([[1, 'suspended', null]]);
    expect(desk(s)).toMatchObject({ expires: 15, policy: { mode: 'delegated' } });
    expect(desk(s).exit).toBeUndefined();
    expect(desk(s).history.every((h) => h.order === undefined)).toBe(true);
    expect(s.entityBooks?.pending).toEqual([]);
    expect(s.bank.ledger.journal.filter((e) => e.source === 'business.commit')).toHaveLength(1);
    // Parts were on offer throughout and none was bought.
    expect(desk(s).history.some((h) => (h.purchase?.proposed.length ?? 0) > 0)).toBe(true);
    expect(desk(s).history.every((h) => (h.purchase?.signed.length ?? 0) === 0 && (h.purchase?.bought ?? 0) === 0)).toBe(true);
    expect(s.programs.participations.bought).toEqual([]);
    // An effective line is not funded for the player either: authority without a commitment stays that way.
    const unfunded = toAuthority(launch());
    sign(unfunded, { style: 'chair' });
    play(unfunded, 6);
    expect(status(unfunded)).toBe('effective');
    expect(unfunded.entityBooks?.syndications).toBeUndefined();
    expect(unfunded.bank.ledger.journal.some((e) => e.source === 'business.commit')).toBe(false);
    // And a line never asked for is never launched.
    const plain = engine.newGame({ ...setup });
    sign(plain, { style: 'chair' });
    play(plain, 12);
    expect(plain.businesses.cases).toEqual([]);
  });
});
