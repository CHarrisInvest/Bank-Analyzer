import { bankConfig, partnershipsUi, partnershipsUiFrom } from '@denovo/config';
import type { AgreementRow, Engine, GameState, MonthRef, OfferRow, PartnershipsView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { DESKS } from '../../../packages/sim/bin/every-line';
import { stormAssets } from '../../../packages/sim/bin/insurer-market';
import { companiesOf, earnedShort, endText, failureText, noticeText, renewalText, shareText, standsShort, standsText } from '../src/screens/businesses/partnership-words';
import { AgreementDetail, OfferDetail, Relied } from '../src/screens/businesses/Partnerships';
import { lineName } from '../src/screens/businesses/words';

/** What the player reads of every agreement with an outside company (Stage 35, C2). */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const strong = b.opening();
const nowOf = (s: Pick<GameState, 'meta'>): MonthRef => ({ year: 2026 + Math.floor((s.meta.monthIndex + 6) / 12), monthOfYear: ((s.meta.monthIndex + 6) % 12) + 1, period: s.meta.monthIndex });
const text = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node).replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (said: string) => expect(said).not.toMatch(/[·→_{}#]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*|explicit|\bcase\b/);
const stay = () => undefined;
function whole(view: PartnershipsView, now: MonthRef) {
  for (const row of view.agreements) {
    const said = text(<AgreementDetail row={row} now={now} onBack={stay} />);
    plain(said);
    expect(said).toContain(companiesOf(row));
    for (const part of [shareText(row), noticeText(row, now), endText(row, now), standsText(row, now), ...renewalText(row), ...failureText(row)]) expect(said).toContain(part.replaceAll('&', '&amp;'));
    if (row.line !== null) expect(said).toContain(lineName(row.line));
  }
  for (const offer of view.offers) plain(text(<OfferDetail offer={offer} now={now} onBack={stay} />));
  plain(text(<Relied view={view} now={now} />));
}

it.each(bankConfig.authority.profiles.flatMap((line) => line.modes.flatMap((mode) => (mode === 'buy' ? [] : [[line.id, mode] as const]))))('reads plainly as %s is signed by way of %s', (line, mode) => {
  const s = structuredClone(strong), id = s.businesses.next, terms = need(b.engine.launchProposal(s, line, mode)).terms;
  s.businesses = { ...s.businesses, next: id + 1, cases: [{ id, terms, jurisdiction: s.setup.homeState, vote: false, signed: s.meta.monthIndex, consent: s.meta.monthIndex, filed: null, earliest: null, effective: null, reviews: [], extended: false, status: 'queued', pending: null }] };
  whole(b.engine.partnerships(s), nowOf(s));
});
it.each(Object.entries(DESKS))('reads as plainly at work: %s', async (_, open) => {
  const { s, engine } = (await open()) as { s: GameState; engine: Engine };
  engine.advanceMonth(s);
  whole(engine.partnerships(s), nowOf(s));
}, 30_000);

describe('an agreement in every state it can be in', () => {
  const now: MonthRef = { year: 2029, monthOfYear: 5, period: 34 };
  const row: AgreementRow = {
    key: 'b1.clearing', kind: 'clearing', business: 1, line: 'muniDealer', companies: ['Clearing firm 1'], subject: null, stage: 'running', share: null, until: 74, license: null, atEnd: 'stops', again: true,
    renewal: { how: 'order', why: null, signed: null, agreement: { order: { by: 'underwriting', id: 1, company: 'Clearing firm 1', policy: null }, least: 75, most: 154, proposed: 94 }, program: null },
    earned: { basis: 'business', last: -12_300_00, year: 4_560_000_00, total: null }, failure: 'relied', failed: false, succeeded: false, back: null, restarts: true, review: null, cover: null,
  };
  const none: AgreementRow['renewal'] = { how: 'none', why: null, signed: null, agreement: null, program: null };
  it.each<[string, Partial<AgreementRow>, string]>([
    ['at work', {}, 'It ends in September 2032. The business then takes nothing new'],
    ['down', { back: 36, stage: 'stopped' }, 'Down until July 2029. The company is down until July 2029, when another takes over its agreement on the same terms.'],
    ['a dealer that failed', { kind: 'swapDealer', failed: true, failure: 'own' }, 'Nobody takes its place under this agreement.'],
    ['run out', { until: 33, stage: 'stopped', renewal: { ...none, how: 'order', why: 'Another order of the business stands in its way.' } }, 'It has ended. It ran out in April 2029.'],
    ['in the month it ends', { until: 34 }, 'It ends this month. The business is at work.'],
    ['in the month it ends, and open to renewal', { until: 34 }, 'It ends this month, unless it is renewed. The business then takes nothing new'],
    ['in the month it ends, with nothing to renew it', { until: 34, renewal: none }, 'When it ends It ends this month. The business then takes nothing new'],
    ['to be renewed next month', { renewal: { ...none, how: 'order', signed: 94 } }, 'It would run until May 2034, 5 years from now.'],
    ['a broker who may leave', { kind: 'broker', renewal: none, review: { month: 36, least: 100_000_000, now: 25_000_000 } }, 'In July 2029 the company looks at what clients hold with it. Under $1,000,000 it leaves, and the business winds down. They hold $250,000 now.'],
    ['an agreement nothing renews', { renewal: none }, partnershipsUi.renewals.again],
    ['a program in the month it ends', { kind: 'program', subject: 'payroll', until: 34, atEnd: 'leaves', again: null, renewal: { ...none, how: 'atEnd' } }, 'It ends this month, unless it is renewed. Its accounts then leave the bank'],
    ['cover against storms', { kind: 'stormCover', until: 46, atEnd: 'uncovered', earned: null, failure: 'own', renewal: { ...none, how: 'newCover' }, cover: { retention: 200_000_000, limit: 500_000_000, premium: 9_000_000 } }, 'It bears what a storm costs over $2.00M, up to $5.00M more, for $90,000 a year'],
    ['cover against storms in the month it ends, which is bought anew and never renewed', { kind: 'stormCover', until: 34, atEnd: 'uncovered', earned: null, failure: 'own', renewal: { ...none, how: 'newCover' } }, `It ends this month. ${partnershipsUi.ends.uncovered}`],
    ['cover against storms, of an insurer that winds down', { kind: 'stormCover', stage: 'ending', until: 46, atEnd: 'uncovered', earned: null, failure: 'own', renewal: { ...none, how: 'newCover' } }, `It ends in May 2030. ${partnershipsUi.ends.uncovered}`],
    ['a license', { until: null, atEnd: null, license: 100, renewal: none }, 'whose license runs to November 2034.'],
    ['a partner who sends loans', { kind: 'lender', business: null, line: null, subject: 'Auto loans', until: null, atEnd: null, again: null, share: { of: 'loans', part: 0.0225 }, renewal: none, failure: 'none', earned: { basis: 'lent', last: 12_000_000, year: null, total: 80_000_000 } }, '$120,000 was lent through it in the last month, and $800,000 since it began.'],
  ])('%s', (_, change, says) => {
    const changed = { ...row, ...change }, said = text(<AgreementDetail row={changed} now={now} onBack={stay} />);
    plain(said);
    expect(said).toContain(says);
    expect(standsShort(changed, now)).not.toBe('');
  });
  it('gives no figure where none is kept, and never calls lending income', () => {
    expect([earnedShort(row, 'last'), earnedShort(row, 'year')]).toEqual(['−$12.3K', '$4.56M']);
    expect(earnedShort({ earned: null }, 'last')).toBe('—');
    expect(earnedShort({ earned: { basis: 'lent', last: 1, year: null, total: 2 } }, 'last')).toBe('—');
  });
  it('says why a bid would be turned down, and that one is signed', () => {
    const offer: OfferRow = {
      key: 'o1.2', kind: 'program', business: 1, line: 'baas_sponsor', company: 'Program partner 2', subject: 'wallet', until: 35, signed: null, why: null, doubt: 'brokered', loans: null,
      program: { order: { id: 1, program: 2, policy: bankConfig.service.defaults }, proposed: { fee: 125, share: 0.25 }, ceiling: 200, minimum: 0.25, brokered: true },
    };
    const said = (change: Partial<OfferRow>) => text(<OfferDetail offer={{ ...offer, ...change }} now={now} onBack={stay} />);
    expect(said({})).toContain(partnershipsUi.offer.doubts.brokered);
    expect(said({ doubt: 'full' })).toContain(partnershipsUi.offer.doubts.full);
    expect(said({ signed: 'declined' })).toContain('Declined, as the month is played.');
    expect(said({ signed: 'declined' })).not.toContain('Bid for the program');
  });
});

it('writes in the figures the config holds, and refuses one it does not', () => {
  const { shocks } = bankConfig;
  expect(partnershipsUi.fails.relied).toContain('About 1% of such companies fail in a year. The business then takes nothing new for one to three months');
  expect(partnershipsUiFrom({ ...bankConfig, shocks: { ...shocks, suppliers: { ...shocks.suppliers, annual: 0.02 } } }).fails.relied).toContain('About 2% of such companies');
  expect(() => partnershipsUiFrom(bankConfig, { ...partnershipsUi, notice: { ...partnershipsUi.notice, none: '{months:nowhere.at.all}' } })).toThrow(/notice\.none/);
});
