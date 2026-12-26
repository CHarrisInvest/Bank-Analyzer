import { bidFor, companiesLike, companyKey, renewProgram, serviceEdits, sponsorUi } from '@denovo/config';
import type { CorrespondentView, GameState, SponsorView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as programs from '../../../packages/sim/bin/baas';
import * as banks from '../../../packages/sim/bin/correspondent';
import { FAMILY_ORDERS, FAMILY_PANELS } from '../src/screens/businesses/families';
import { BankLimits, ClientBanks, Programs } from '../src/screens/businesses/family/sponsor';
import { bankRows, readSearch, sponsorRows } from '../src/screens/businesses/family/sponsor-words';

/** What the screens of the sponsor lines and of correspondent banking say and would sign (Stage 35, E3). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
const rowsPlain = (rows: ReturnType<typeof bankRows>) => rows.forEach((row) => plain([row.name, row.last, row.year, row.how, row.from ?? ''].join(' ')));
const programsOf = (s: GameState) => need(programs.engine.familyView(s, 1)) as SponsorView, banksOf = (s: GameState) => need(banks.engine.familyView(s, 1)) as CorrespondentView;
const now = (s: GameState) => ({ year: 2028, monthOfYear: 8, period: s.meta.monthIndex });

describe('the pages of the sponsor lines and of correspondent banking', () => {
  it('have their slots filled', () => {
    for (const line of ['baas_sponsor', 'prepaid_payroll', 'hsa_custodian', 'correspondent_banking']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS]) expect(slot[line], line).toBeDefined();
  });
  it.each(['baas_sponsor', 'hsa_custodian'])('read in plain words at every stage of a program: %s', (line) => {
    const { s } = programs.installed(line, true, 9);
    const seen = new Set<string>();
    for (let month = 0; month < 9; month++) {
      const view = programsOf(s), [first] = view.programs, text = textOf(renderToStaticMarkup(<Programs view={view} now={now(s)} />));
      rowsPlain(sponsorRows(view.months, view.hsa, view.processor !== null, view.deposits));
      plain(text);
      for (const [key, words] of Object.entries(sponsorUi.programStages)) if (text.includes(words)) seen.add(key);
      if (month === 1 && first) programs.order(s, { action: 'discrepancy', id: first.id });
      if (month === 3 && first) programs.order(s, { action: 'failure', id: first.id });
      if (month === 5 && first) programs.order(s, { action: 'verify', id: first.id, statement: first.balance, owners: first.registered, linked: 0, independent: true });
      if (month === 7) programs.sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
      programs.play(s);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['running', 'held', 'failed']));
  });
  it('read in plain words whatever becomes of a client bank', () => {
    const s = banks.opening();
    for (const status of [null, null, null, 'watch', 'blocked', 'draw', 'failed', 'missed', null] as const) {
      const view = banksOf(s), one = view.banks.find((b) => b.lent > 0 && b.lent < b.limit && b.failed === null);
      rowsPlain(bankRows(view.months));
      plain(textOf(renderToStaticMarkup(<><ClientBanks banks={view.banks} now={now(s)} /><BankLimits view={view} now={now(s)} /></>)));
      if (status && one) banks.notices(s, { notices: [{ id: one.id, status }], recall: false });
      else banks.play(s, 2);
    }
    expect(banksOf(s).banks.some((b) => b.failed !== null)).toBe(true);
  });
  it('explain every control', () => {
    for (const topic of [...Object.values(sponsorUi.topics), ...Object.values(sponsorUi.answers)]) for (const text of [topic.label, topic.what, topic.risks, topic.peers, ...topic.affects]) plain(text);
    for (const order of Object.values(sponsorUi.orders)) plain(`${order.name} ${order.sign} ${order.says}`);
  });
});

describe('what they would sign', () => {
  const { s } = programs.installed('baas_sponsor', true, 7), taken = (order: object, x = s) => {
    const service = { ...(order as { service: object }).service, month: x.meta.monthIndex };
    expect(serviceEdits.safeParse(service).success).toBe(true);
    return programs.engine.submitDecisions({ ...x }, { service: serviceEdits.parse(service) }).ok;
  };
  it('an amount for finding customers, from nothing to the most the game takes', () => {
    const { policy } = programsOf(s), search = (digital: number) => ({ service: { lines: [{ id: 1, policy, digital }] } });
    for (const text of ['0', '450', '1,000,000']) expect(taken(search(readSearch(text).cents))).toBe(true);
    expect(readSearch('450').cents).toBe(45_000);
    for (const text of ['', '-1', 'x', '1,000,001']) expect(readSearch(text).problem).toBe('Enter an amount from $0 to $1,000,000.');
    expect(serviceEdits.safeParse({ month: 1, lines: [{ id: 1, policy, digital: sponsorUi.searchMost + 1 }] }).success).toBe(false);
  });
  it('a bid at the least, the proposed and the most it takes, and the renewal of a program', () => {
    const x = programs.engine.load(programs.engine.save(s));
    for (let month = 0; !programs.engine.partnerships(x).offers.length; month++) { if (month > 6) throw new Error('nobody asked'); programs.play(x); }
    const { program } = need(programs.engine.partnerships(x).offers[0]), { order, proposed, ceiling, minimum } = need(program);
    for (const terms of [{ fee: 50, share: minimum }, proposed, { fee: ceiling, share: 1 }]) expect(taken(bidFor(order, terms), x)).toBe(true);
    for (let month = 0; !programsOf(x).programs.some((p) => p.end === x.meta.monthIndex); month++) { if (month > 14) throw new Error('none ends'); programs.play(x); }
    const renewal = need(programs.engine.partnerships(x).agreements.find((row) => row.kind === 'program' && row.until === x.meta.monthIndex)).renewal;
    expect(renewal.why).toBeNull();
    expect(taken(renewProgram(need(renewal.program).order, need(renewal.program).proposed), x)).toBe(true);
  });
  it('names a company to hand them to, by its label', () => {
    for (const company of Object.values(sponsorUi.companies)) expect(companiesLike(companyKey(`${company} 1`))[0]).toMatchObject({ label: `${company} 1` });
  });
});
