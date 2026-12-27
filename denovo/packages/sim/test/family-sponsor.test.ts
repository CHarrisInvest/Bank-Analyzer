import { bankConfig, companyKey, sponsorUi, sponsorUiFrom, type BankConfig, type Instructions, type ProgramAction } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import * as programs from '../bin/baas';
import * as banks from '../bin/correspondent';
import type { CorrespondentView, DecisionPatch, Engine, GameState, SponsorView } from '../src/index';

/** What the screens of the sponsor lines and of correspondent banking read (Stage 35, E3). */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const programsOf = (s: GameState) => need(programs.engine.familyView(s, 1)) as SponsorView;
const banksOf = (s: GameState) => need(banks.engine.familyView(s, 1)) as CorrespondentView;
const last = (s: GameState) => need(s.entityBooks?.services?.desks[0]?.history.at(-1));
const why = (engine: Engine, s: GameState, patch: DecisionPatch) => { const { ok, issues } = engine.submitDecisions({ ...s }, patch); return ok ? null : need(need(issues[0]).reason); };
const direct = (engine: Engine, s: GameState, line: string) => need(engine.profitability(s, { span: 'month' }).health.find((row) => row.name === line)).direct;
const answer = (s: GameState, program: ProgramAction) => why(programs.engine, s, { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy: programsOf(s).policy, program }] } });
const report = (s: GameState, interbank: Instructions) => why(banks.engine, s, { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy: banksOf(s).policy, interbank }] } });
const copy = (engine: Engine, s: GameState) => engine.load(engine.save(s));
const check = (p: SponsorView['programs'][number]): ProgramAction => ({ action: 'verify', id: p.id, statement: p.balance, owners: p.registered, linked: p.linked ?? 0, independent: true });

describe('the programs of a sponsor bank', () => {
  it.each(['baas_sponsor', 'prepaid_payroll', 'hsa_custodian'])('are told by the desk’s own record, and move nothing: %s', (line) => {
    const { s } = programs.installed(line, true, 12), hash = programs.engine.hash(s), view = programsOf(s), x = need(last(s).program), m = need(view.months.at(-1));
    expect(programs.engine.hash(s)).toBe(hash);
    expect(view).toMatchObject({ hsa: line === 'hsa_custodian', winding: false, maximum: 4, processor: null, bankShare: 1, search: 45_000 });
    expect(view.programs.map((p) => [p.id, p.balance, p.registered])).toEqual(x.book.programs.map((p) => [p.id, p.balance, p.registered]));
    expect(m).toMatchObject({ customers: x.stock, balance: x.balance, uninsured: x.uninsured, brokered: x.brokered, monthly: x.fees, interchange: x.interchange, distribution: x.distribution, interest: x.interest });
    expect(m.balance).toBeGreaterThan(0);
    // Every cost of the line in the accounts is in one of the page's lines, and none twice.
    expect(Math.abs(direct(programs.engine, s, line) - (m.partner + m.payroll + m.payout + m.running))).toBeLessThanOrEqual(2);
  });

  it('are refused each order with its reason, and closed in the same words', () => {
    const { s } = programs.installed('baas_sponsor', true, 12), [first] = programsOf(s).programs, p = need(first), successor = companyKey('Successor bank 1');
    const over: ProgramAction = { action: 'transfer', id: p.id, successor, consent: true };
    expect(answer(s, check(p))).toBe(p.checkClosed);
    expect(p.checkClosed).toBe('Its records agree with the bank’s: there is nothing to check.');
    expect(answer(s, over)).toBe(p.handoverClosed);
    expect(p.handoverClosed).toMatch(/Close it first\.$/);
    expect(p.endClosed).toBeNull();
    expect(answer(s, { action: 'renew', id: p.id, reviewed: true, fee: p.fee, share: p.share })).toBe('A program can be renewed only in the month it ends.');
    expect(answer(s, { action: 'decline', id: 99 })).toBe('The program no longer waits for an answer.');
    expect(answer(s, { action: 'terminate', id: 99 })).toBe('The bank no longer carries that program.');
    // One order a month, whichever program it is for.
    const x = copy(programs.engine, s);
    programs.order(x, { action: 'terminate', id: p.id });
    expect(answer(x, { action: 'terminate', id: p.id })).toBe(programsOf(x).closed);
    expect(programsOf(x).programs.every((one) => one.endClosed === programsOf(x).closed)).toBe(true);
    const before = need(programsOf(x).programs[0]).registered;
    programs.play(x);
    expect(need(programsOf(x).programs[0])).toMatchObject({ leaving: true, endClosed: 'The program is ending already.' });
    expect(need(programsOf(x).programs[0]).registered).toBeLessThan(before / 2);
  });

  it('are settled on the bank’s own count of a held program, and on no other', () => {
    const { s } = programs.installed('baas_sponsor', true, 12);
    programs.order(s, { action: 'discrepancy', id: need(programsOf(s).programs[0]).id }); programs.play(s);
    const p = need(programsOf(s).programs[0]);
    expect(p).toMatchObject({ held: true, checkClosed: null });
    expect(answer(s, { ...check(p), statement: p.balance + 1 } as ProgramAction)).toMatch(/does not agree with the bank’s own records/);
    expect(answer(s, check(p))).toBeNull();
    programs.order(s, check(p)); programs.play(s);
    expect(need(programsOf(s).programs[0]).held).toBe(false);
  });

  it('are handed over one a month once the business closes', () => {
    const { s } = programs.installed('baas_sponsor', true, 12);
    programs.sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }); programs.play(s);
    const view = programsOf(s), p = need(view.programs.find((one) => one.handoverClosed === null));
    expect(view).toMatchObject({ winding: true, searchClosed: 'It is winding down and looks for no new customers.' });
    programs.order(s, { action: 'transfer', id: p.id, successor: companyKey('Successor bank 1'), consent: true }); programs.play(s);
    expect(programsOf(s).programs.find((one) => one.id === p.id)).toBeUndefined();
  });
});

describe('the client banks', () => {
  const s = banks.opening();
  banks.play(s, 14);
  it('are told by the desk’s own record, and move nothing', () => {
    const hash = banks.engine.hash(s), view = banksOf(s), h = last(s), x = need(h.interbank), m = need(view.months.at(-1)), sum = (f: (b: (typeof view.banks)[number]) => number) => view.banks.reduce((n, b) => n + f(b), 0);
    expect(banks.engine.hash(s)).toBe(hash);
    expect(view).toMatchObject({ winding: false, limit: 10_000_000, placement: 5_000_000, expires: 180, largest: x.largest, rates: { paid: x.rate, lent: x.lending, placed: x.placement }, recallClosed: null });
    expect([sum((b) => b.theirs), sum((b) => b.ours), sum((b) => b.lent)]).toEqual([x.dueTo, x.dueFrom, x.drawn]);
    expect(view.banks.filter((b) => b.stage === 'served')).toHaveLength(x.stock);
    expect(m).toMatchObject({ theirs: x.dueTo, lending: x.interest, placing: x.earned, paid: x.expense, gone: 0 });
    expect(Math.abs(direct(banks.engine, s, banks.line) - (m.payroll + m.payout + m.running))).toBeLessThanOrEqual(2);
  });
  it('return what is called back', () => {
    const x = copy(banks.engine, s), before = need(last(x).interbank).dueFrom;
    banks.notices(x, { notices: [], recall: true });
    expect(before).toBeGreaterThan(0);
    expect(banksOf(x).recallClosed).toBe('Nothing is placed with client banks now.');
  });
  it('are released of a draw only when one of them failed with it, on what the last close shows', () => {
    const x = copy(banks.engine, s), one = need(banksOf(x).banks.find((b) => b.stage === 'served' && b.lent < b.limit));
    expect(banksOf(x).dischargeClosed).toBe('No bank that failed left a draw waiting to be paid.');
    expect(report(x, { notices: [{ id: one.id, status: 'discharge', chargedMonth: 1, verified: true }], recall: false })).toBe('That bank has not failed.');
    // A bank asks for the rest of its line while its accounts are held, and fails before it is paid.
    banks.notices(x, { notices: [{ id: one.id, status: 'blocked' }], recall: false });
    banks.notices(x, { notices: [{ id: one.id, status: 'draw' }], recall: false });
    banks.notices(x, { notices: [{ id: one.id, status: 'failed' }], recall: false });
    const view = banksOf(x), [found] = view.discharges;
    expect(found).toEqual({ id: one.id, failed: x.meta.monthIndex - 1, waiting: need(view.banks.find((b) => b.id === one.id)).waiting });
    expect(view.dischargeClosed).toBeNull();
    const { id, failed } = need(found), release = (month: number): Instructions => ({ notices: [{ id, status: 'discharge', chargedMonth: month, verified: true }], recall: false });
    expect(report(x, release(failed - 1))).toBe('The bank did not fail in that month.');
    expect(report(x, release(failed))).toBeNull();
    banks.notices(x, release(failed));
    expect(banksOf(x).discharges).toEqual([]);
    expect(need(banksOf(x).months.at(-1)).gone).toBeGreaterThanOrEqual(0);
  });
  it('are handed over once the business closes, and one order a month is taken', () => {
    const x = copy(banks.engine, s), hand: Instructions = { notices: [], recall: false, successor: { name: companyKey('Correspondent bank 1'), accepted: true } };
    expect(report(x, hand)).toBe(banksOf(x).handoverClosed);
    banks.sign(x, { business: { id: 1, month: x.meta.monthIndex, action: 'runoff' } }); banks.play(x);
    expect(banksOf(x).handoverClosed).toBeNull();
    banks.sign(x, { service: { month: x.meta.monthIndex, lines: [{ id: 1, policy: banksOf(x).policy, interbank: hand }] } });
    expect(report(x, hand)).toBe(banksOf(x).handoverClosed);
    banks.play(x);
    expect(banksOf(x)).toMatchObject({ handoverClosed: 'It has no client banks left to hand over.' });
  });
});

describe('client banking that closes after a bank it served has failed', () => {
  it.each([false, true])('can finish, whatever that bank still owed; with a draw it had asked for: %s', (drawing) => {
    const s = banks.opening();
    banks.play(s, 14);
    const { id } = need(banksOf(s).banks.find((b) => b.stage === 'served' && b.lent > 0 && b.lent < b.limit));
    for (const status of drawing ? (['blocked', 'draw', 'failed'] as const) : (['failed'] as const)) banks.notices(s, { notices: [{ id, status }], recall: false });
    banks.sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
    banks.play(s);
    if (drawing) banks.notices(s, { notices: banksOf(s).discharges.map((one) => ({ id: one.id, status: 'discharge', chargedMonth: one.failed, verified: true })), recall: false });
    // The hold this test put on its accounts ends.
    if (drawing) banks.notices(s, { notices: [{ id, status: 'released' }], recall: false });
    expect(need(banksOf(s).banks.find((b) => b.id === id)).claim).toBeGreaterThan(0);
    for (let month = 0; !need(banks.engine.businesses(s).cases[0]).standing.finished; month++) { if (month > 40) throw new Error('it never closed'); banks.play(s); }
  });
});

describe('their words', () => {
  it('follow the figures of the config', () => {
    const { baas, correspondent } = bankConfig, changed: BankConfig = { ...bankConfig, baas: { ...baas, term: 18, withdraw: 0.4 }, correspondent: { ...correspondent, usage: 0.3 } }, [was, now] = [JSON.stringify(sponsorUi), JSON.stringify(sponsorUiFrom(changed))];
    for (const [before, after] of [['A program taken runs 12 months', 'A program taken runs 18 months'], ['65% of those left each month', '40% of those left each month'], ['uses about 40% of it', 'uses about 30% of it']] as const) { expect(was).toContain(before); expect(now).toContain(after); expect(now).not.toContain(before); }
    expect(was).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
  });
});
