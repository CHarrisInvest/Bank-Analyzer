import { agencyBooks, agencyUi, agencyUiFrom, bankConfig, withTerm, type AgencyContract, type BankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { mandate, openAgency } from '../bin/agency';
import { example, openBroker } from '../bin/brokerage';
import { openDealer } from '../bin/dealer';
import { engine, play, sign } from '../bin/treasury';
import { partner } from '../bin/wealth';
import type { AgencyTeam, AgencyView, DecisionPatch, GameState, WealthTeam, WealthView } from '../src/index';

/** What the screens of the broker-dealer and the insurance agencies read (Stage 35, E8): the desks' own records, the money that adds up, why an order is not open, and an order as the month carries it out. */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const made = new Map<string, Uint8Array>();
const short: AgencyContract = { ...mandate, expires: 26 };
const MAKE: Record<string, () => GameState> = {
  dealer: () => { const s = openDealer(); play(s, 9); return s; },
  agency: () => { const s = openAgency(); play(s, 20); return s; },
  outside: () => { const s = openAgency(mandate, partner); play(s, 6); return s; },
  expiring: () => { const s = openAgency(short); play(s, 2); return s; },
  both: () => { const s = openDealer(); if (!example.sweep) throw new Error('no sweep'); openBroker({ supervised: true, policy: example.policy, sweep: example.sweep }, s); play(s, 7); return s; },
};
const game = (name: string) => { const bytes = made.get(name) ?? engine.save(need(MAKE[name])()); made.set(name, bytes); return engine.load(bytes); };
const agencyOf = (s: GameState) => need(engine.familyView(s, 1)) as AgencyView, wealthOf = (s: GameState) => need(engine.familyView(s, 1)) as WealthView, dealerOf = (s: GameState) => need(wealthOf(s).dealer);
const deskOf = (s: GameState) => need(s.entityBooks?.services?.desks.find((d) => d.id === 1)), closeOf = (s: GameState) => need(deskOf(s).history.at(-1));

describe('the words of the agencies', () => {
  it('follow the figures of the config wherever they are told', () => {
    const { agency } = bankConfig, changed: BankConfig = { ...bankConfig, agency: { ...agency, threshold: 31_000_000, payout: 0.28 } };
    for (const [before, after] of [['$200,000 of premium', '$310,000 of premium'], ['35% of what comes in', '28% of what comes in']] as const) {
      expect(JSON.stringify(agencyUi)).toContain(before);
      expect(JSON.stringify(agencyUiFrom(changed))).toContain(after);
      expect(JSON.stringify(agencyUiFrom(changed))).not.toContain(before);
    }
    // What a filing costs moves with prices: the page and the proposal say it, and no fixed text does (review 3.6).
    expect(JSON.stringify(agencyUi)).not.toContain('$1,500');
    expect(JSON.stringify(agencyUi)).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
  });
});

describe('an agency', () => {
  it.each(['agency', 'outside'])('has a premium that adds up over any span, its insurers’ and its products’ alike: %s', (name) => {
    const s = game(name), hash = engine.hash(s), view = agencyOf(s), { last, year } = need(view.flows), x = need(closeOf(s).agency);
    expect(engine.hash(s)).toBe(hash);
    for (const f of [last, year]) expect(f.opening + f.placed - f.expired - f.cancelled - f.handed).toBe(f.ending);
    expect(last.ending).toBe(x.premium);
    expect(year.expired).toBeGreaterThan(name === 'agency' ? 0 : -1);
    for (const rows of [view.products, view.insurers]) expect(rows.reduce((n, row) => n + row.premium, 0)).toBe(x.premium);
    expect(view.insurers.reduce((n, row) => n + row.part, 0)).toBeCloseTo(1, 9);
    expect(view.products.reduce((n, row) => n + row.part, 0)).toBeCloseTo(1, 9);
  });
  it.each(['agency', 'outside', 'dealer'])('has months that are what the books hold for it: %s', (name) => {
    const s = game(name), last = need((need(engine.familyView(s, 1)) as AgencyView | WealthView).months.at(-1)), h = closeOf(s), row = engine.profitability(s, { span: 'month' }).health.find((x) => x.name === need(s.businesses.cases[0]).terms.line);
    expect(last.kept).toBe(h.revenue);
    expect(last.lending).toBe(h.dealer ? h.dealer.interest - h.dealer.charged + h.dealer.recovered : 0);
    expect(last.result).toBe(last.kept + last.lending - last.people - last.office - last.work);
    // The company's own costs are its people, its systems and its work; the group has what it spent on advertising beside these.
    const media = need((h.agency ?? h.wealth)?.inputs.media);
    expect(need(row).direct - media).toBe(last.people + last.office + last.work);
  });
  it('may file for a new license exactly where the game takes it, and says why not', () => {
    const s = game('expiring'), seen = new Set<string>();
    let filed = false;
    for (let month = 0; month < 14; month++) {
      const { license } = agencyOf(s), copy = { ...s };
      const patch = { business: { action: 'relicense', id: 1, month: s.meta.monthIndex, evidence: license.evidence } } as unknown as DecisionPatch;
      expect([engine.submitDecisions(copy, patch).ok, license.why === null], `month ${String(s.meta.monthIndex)}`).toEqual([license.open, license.open]);
      seen.add(license.why ?? 'open');
      if (license.open && !filed) {
        const before = engine.save(s);
        sign(s, patch);
        filed = true;
        expect(agencyOf(s).license.why).toBe('waiting');
        // Until the month is played it can be taken back.
        const [order] = engine.signedOrders(s);
        expect(engine.withdraw(s, need(order)).ok).toBe(true);
        expect(engine.save(s, 'x')).toEqual(engine.save(engine.load(before), 'x'));
        sign(s, patch);
      }
      play(s);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['valid', 'open', 'waiting']));
    expect(need(agencyOf(s).license.filed).granted).not.toBeNull();
  });
  it('hands its policies on where the game lets it, as the month was said to', () => {
    const s = game('agency');
    const order = (cost: number): DecisionPatch => ({ agencyTransfer: { action: 'transfer', id: 1, month: s.meta.monthIndex, counterparty: 'Insurance agency 1', cost, clientConsent: true, successorQualified: true } });
    let handed = false;
    for (let month = 0; month < 16 && !handed; month++) {
      const { handing } = agencyOf(s), { ok, issues } = engine.submitDecisions({ ...s }, order(handing.cost));
      expect([ok, issues[0]?.reason ?? null]).toEqual([handing.why === null, handing.why]);
      if (month === 0) { sign(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } }); }
      if (!ok) { play(s); continue; }
      const ahead = engine.monthAhead(s, 1, order(handing.cost)).month?.service;
      sign(s, order(handing.cost));
      play(s);
      expect(!!closeOf(s).handoff).toBe(!!ahead?.handoff);
      handed = !!closeOf(s).handoff;
      if (handed) expect(need(agencyOf(s).flows).last.ending).toBe(0);
    }
  });
  it('is told what its people cost, and pays that', () => {
    for (const name of ['agency', 'outside']) {
      const s = game(name), team = need(engine.familyTeam(s, need(s.businesses.cases[0]).terms)) as AgencyTeam, h = closeOf(s);
      expect(team.sellers === 0).toBe(name === 'outside');
      if (team.sellers === h.team.producers && team.sellers > 0) expect(team.payroll / h.payroll).toBeCloseTo(1, 1);
      if (team.sellers === 0) expect([team.payroll, h.payroll]).toEqual([0, 0]);
    }
  });
  it('sells what the form offers, with the license each kind needs, and a second insurer for as long as the first', () => {
    const s = game('agency'), at = (line: string) => need(engine.launchProposal(s, line, 'build')).terms, holds = (terms: BusinessTerms) => engine.launchReview(s, terms);
    for (const book of ['homeBusiness', 'life', 'health', 'everything']) {
      const terms = withTerm(withTerm(at('agency'), 'agency.book', book), 'agency.alternate', true), { mix, licenses, alternate, appointmentEnd } = need(terms.agency);
      expect(Object.fromEntries(mix.map((x) => [x.product, x.share]))).toEqual(agencyBooks.books[book]);
      expect(new Set(licenses)).toEqual(new Set(mix.map((x) => bankConfig.agency.products[x.product].license)));
      expect(need(alternate).end).toBe(appointmentEnd);
      expect(need(withTerm(terms, 'agency.appointmentEnd', appointmentEnd - 9).agency?.alternate).end).toBe(appointmentEnd - 9);
      expect(holds(terms).reviews.find((x) => x.kind === 'license')?.cost).toBe(Math.round(licenses.length * bankConfig.agency.filing * 100 * (1 + bankConfig.opex.annualGrowth) ** (s.meta.monthIndex / 12)));
    }
  });
});

describe('the broker-dealer', () => {
  it('has a net capital that adds up, and clients’ money that is all of what they have with it', () => {
    const s = game('dealer'), { capital, flows, membership } = dealerOf(s), { equity, deductions, net, required, excess } = need(capital), f = need(flows);
    expect([equity - deductions, net - required]).toEqual([net, excess]);
    expect(need(membership).granted).toBe(true);
    expect(f.segregated + f.custody + f.external + f.sweep + f.pending).toBe(need(closeOf(s).wealth).total);
    expect((need(engine.familyTeam(s, need(s.businesses.cases[0]).terms)) as WealthTeam).advisers).toBe(2);
  });
  it('is told why no account would come over, or how many do, as the month then does', () => {
    const s = game('both'), seen = new Set<string>();
    let came = 0;
    for (let month = 0; month < 8; month++) {
      const { delivery } = dealerOf(s), policy = { ...deskOf(s).policy, mode: 'manual' as const, growth: 100 }, order = { source: 2, provider: 'outside', authorized: true, release: true, consent: 0.5, portable: 0.8, disputed: 0.25, accepted: true } as const;
      const patch = { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy, delivery: order }] } } as unknown as DecisionPatch, { ok } = engine.submitDecisions({ ...s }, patch);
      expect(ok).toBe(delivery.bar === null);
      seen.add(delivery.stop ?? 'comes');
      const ahead = engine.monthAhead(s, 1, patch).month?.service?.movement;
      sign(s, patch);
      expect(dealerOf(s).delivery.bar).toBe('signed');
      play(s);
      const moved = closeOf(s).movement;
      expect(!!ahead).toBe(!!moved);
      if (delivery.stop !== null) expect(moved).toBeUndefined();
      if (moved) came++;
    }
    expect(came).toBeGreaterThan(0);
    expect(seen.has('trades')).toBe(true);
    // Another service in the program, or a closing, and nobody comes.
    const other = openDealer();
    openBroker({ supervised: true, policy: example.policy, ...(example.research ? { research: example.research } : {}) }, other);
    play(other, 4);
    expect(dealerOf(other).delivery.stop).toMatch(/services|open/);
    sign(other, { business: { action: 'runoff', id: 1, month: other.meta.monthIndex } });
    expect(dealerOf(other).delivery.bar).toBe('busy');
    expect(dealerOf(game('dealer')).delivery).toEqual({ source: null, bar: 'none', stop: null });
  });
});
