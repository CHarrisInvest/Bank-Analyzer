import { bankConfig, cardsUi, filesUi, poolsUi, swapsUi, swapsUiFrom, syndicationsUi, tiersConfig } from '@denovo/config';
import type { AgreementRow, CardsView, LeasesView, PoolsView, SwapsView, SyndicationsView, UnderwritingView } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import * as muni from '../../../packages/sim/bin/capital-markets';
import * as swapDesk from '../../../packages/sim/bin/customer-derivatives';
import * as leases from '../../../packages/sim/bin/equipment';
import { openDesk as trusts } from '../../../packages/sim/bin/securitization';
import { engine as trustEngine } from '../../../packages/sim/bin/servicing';
import * as agency from '../../../packages/sim/bin/syndications';
import { eventText } from '../src/business-words';
import { countedText, issueTexts, type Ahead, verdictOf as offerVerdict, draftTerms, limitRows } from '../src/screens/businesses/family/capital-markets-words';
import { forOwner } from '../src/screens/businesses/family/lease-owner';
import { planIssue, planLeaseTerms, planPoolTerms } from '../src/screens/businesses/family/pools-words';
import { same } from '../src/screens/businesses/family/same';
import { claimsOf, planSwaps, planTerms as planSwapTerms, turnedDownText } from '../src/screens/businesses/family/swaps-words';
import { planTerms as planLeading, resultText } from '../src/screens/businesses/family/syndications-words';
import { endText, failureText, noticeText, nowText, renewalText, standsShort, standsText } from '../src/screens/businesses/partnership-words';
import { BUSINESS_GAMES, marketAssets } from './business-games';

/** What the review of part E found in the families' forms and words (Stage 35, round 1). */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const turned = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).reverse()) as T;

describe('a form nobody touched', () => {
  it('has nothing to sign, in whatever order the desk holds its terms', () => {
    const pools = need(trustEngine.familyView(trusts(), 1)) as PoolsView, lease = need(leases.engine.familyView(leases.openLease(), 1)) as LeasesView, swaps = need(swapDesk.engine.familyView(swapDesk.openDesk(), 1)) as SwapsView, led = need(agency.engine.familyView(agency.openDesk(), 1)) as SyndicationsView;
    const b = muni.bench(undefined, true), dealer = need(b.engine.familyView(b.working(), 1)) as UnderwritingView;
    for (const policy of [pools.policy, turned(pools.policy)]) expect(same(planPoolTerms(policy, {}).policy, { ...policy, override: false })).toBe(true);
    for (const policy of [lease.policy, turned(lease.policy)]) expect(same(planLeaseTerms(policy, {}).policy, policy)).toBe(true);
    for (const policy of [swaps.policy, turned(swaps.policy)]) expect(same(planSwapTerms(policy, {}).policy, { ...policy, override: false })).toBe(true);
    for (const policy of [led.policy, turned(led.policy)]) expect(same(planLeading(policy, {}).policy, policy)).toBe(true);
    for (const policy of [dealer.policy, turned(dealer.policy)]) expect(same(draftTerms({ ...dealer, policy }, {}).policy, { ...policy, override: false })).toBe(true);
    expect(same(planPoolTerms(pools.policy, { review: !pools.policy.review }).policy, { ...pools.policy, override: false })).toBe(false);
    expect(same({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });
});

describe('the fee of a swap and of leading a loan', () => {
  it('goes no higher than the usual one, since nobody would turn a higher one down', () => {
    const { study: { fees: [, usual] } } = bankConfig.swaps, { fees: [, house] } = bankConfig.syndications;
    const swap = { mode: 'manual', fee: usual, utilization: 1, review: true } as SwapsView['policy'], lead = { mode: 'manual', lead: true, hold: 0.5, fee: house } as const;
    expect([planSwapTerms(swap, { fee: String(usual * 100) }).problems.fee, planLeading(lead, { fee: String(house * 100) }).problems.fee]).toEqual([undefined, undefined]);
    for (const over of ['0.36', '0.6']) expect(planSwapTerms(swap, { fee: over }).problems.fee).toBe('Enter a figure from 0.15% to 0.35%, the usual fee.');
    for (const over of ['0.51', '1']) expect(planLeading(lead, { fee: over }).problems.fee).toBe('Enter a figure from 0.25% to 0.5%, the usual fee.');
    // The guidance no longer says that it decides whether customers sign.
    expect(swapsUi.topics.fee.affects).toEqual(['Fee income']);
    expect(syndicationsUi.topics.fee.affects).toEqual(['Fee income']);
    const { swaps } = bankConfig;
    expect(swapsUiFrom({ ...bankConfig, swaps: { ...swaps, study: { ...swaps.study, fees: [0.001, 0.004, 0.006] } } }).topics.fee.risks).toContain('The usual fee is 0.4%');
  });
});

describe('single figures of the forms', () => {
  it('a swap’s papers, the last notes of an issue, and a limit passed with what is held', () => {
    const s = swapDesk.openDesk(), view = need(swapDesk.engine.familyView(s, 1)) as SwapsView, two = view.loans.slice(0, 2), plan = planSwaps(view, { loans: two.map((loan) => loan.loan) });
    expect(plan.costs).toBe(need(plan.order).tickets.reduce((sum, ticket) => sum + Math.round(ticket.notional * bankConfig.swaps.execution), 0) + two.length * bankConfig.swaps.documents);
    const issue = need(planIssue(need(trustEngine.familyView(trusts(), 1)) as PoolsView, { senior: '70', mezzanine: '10' }));
    expect(issue.rest).toBeCloseTo(0.2, 10);
    const limits = { capital: 1_000, issue: 100, total: 300, held: 250, company: true, least: 0 }, offers = [{ issuer: 1, buys: 60 }] as unknown as UnderwritingView['offers'];
    const all = (held: number) => limitRows({ limits: { ...limits, held }, netCapital: null, offers }, [1], null).map((row) => row.over);
    expect([all(240), all(241)]).toEqual([[false, false], [false, true]]);
  });
  it('what is to come back from a dealer that failed is one sum, and a customer turned down is named', () => {
    expect(claimsOf([{ party: 'a', due: 3, amount: 5 }, { party: 'a', due: 3, amount: 7 }, { party: 'b', due: 3, amount: 1 }])).toEqual([{ party: 'a', due: 3, amount: 12 }, { party: 'b', due: 3, amount: 1 }]);
    expect(turnedDownText({ loan: 1, borrower: 'Kestrel Tools', reason: 'Loan changed' })).toBe('Last month the swap for Kestrel Tools was not signed. The loan was repaid, sold or changed in the meantime.');
  });
});

describe('sentences the review found untrue', () => {
  it('an order that bought nothing says so, in the same words on the page and in the news', () => {
    const { none } = syndicationsUi.results.buy;
    for (const reason of ['outbid', 'withdrawn'] as const) expect(resultText({ side: 'buy', reason, filled: 0 })).toBe(none);
    expect(none).not.toContain('the rest');
    expect(resultText({ side: 'buy', reason: 'outbid', filled: 5 })).toBe('Filled in part. Other banks paid more for the rest.');
    const news = eventText('syndications #1 Order 7 for 250000000 cents. No available bid. Review skipped. Bought 0 cents for 0 cents.');
    expect(news.toLowerCase()).toContain(none.toLowerCase().replace(/\.$/, ''));
  });
  it('the change list names the weakest credit the rule takes, and not the one above it', () => {
    for (const [grade, name] of tiersConfig.commercial.names.entries()) expect(eventText(`syndications #1 Rule: 0.25 of the legal limit a part, tier ${String(grade)} or stronger, standard look, 0.25 of capital in all. Proposes 1 of 6 parts on offer for 250000000 cents. The player signed 1, of which 1 outside the rule. The rule advises: nothing is bought without the player’s order, and the player’s order is carried out as signed.`)).toContain(`credit of ${name.toLowerCase()} or stronger`);
  });
  it('a company of the holding company is not written up as the bank', () => {
    for (const { says } of poolsUi.how.leases) expect(forOwner('leasingCompany', says)).not.toMatch(/\bthe bank\b/i);
    for (const { how } of Object.values(poolsUi.figures)) expect(forOwner('leasingCompany', how)).not.toMatch(/\bthe bank’s money\b/);
    expect(forOwner('leasing', need(poolsUi.how.leases[0]).says)).toMatch(/^The bank buys/);
  });
  it('handing over says what it eases, and raising the merchants’ agreement what it ends', () => {
    expect(poolsUi.topics.handLeases.risks).toMatch(/people and systems for them are paid no more/);
    expect(filesUi.orders.handover.says).toContain('It eases nothing here');
    expect(poolsUi.orders.poolHandover.says).toContain('Where another company collects them already, nothing changes.');
    expect(cardsUi.orders.raise.says).toMatch(/cannot be started again.*whatever the review says.*left with neither/);
  });
  it('an agent card program is told that the bank’s own cards ended its intake, and wins nobody from then on', async () => {
    const { engine, game } = BUSINESS_GAMES.issuing(await marketAssets()), agent = () => need(engine.familyView(game, need(game.businesses.cases.find((one) => one.terms.cards)).id)) as CardsView;
    expect(agent().replaced).toBe(true);
    engine.advance(game, { target: { months: 3 }, stopOn: [] });
    expect(agent().months.slice(-3).map((month) => month.won)).toEqual([0, 0, 0]);
  }, 40_000);
});

describe('round 2', () => {
  const now = { year: 2028, monthOfYear: 8, period: 25 }, row = { key: 'b1.swapDealer', kind: 'swapDealer', business: 1, line: 'customerSwaps', companies: ['clearing'], subject: null, stage: 'running', share: null, until: 60, license: null, atEnd: 'stops', again: true, renewal: { how: 'none', why: null, signed: null, agreement: null, program: null }, earned: null, failure: 'own', failed: true, succeeded: false, back: null, restarts: true, review: null, cover: null } as AgreementRow;
  it('tells one truth of a company that failed: nothing longer, nothing to come, and no "Works" beside it', () => {
    const all = [standsShort(row, now), standsText(row, now), endText(row, now), ...renewalText(row), noticeText(row, now), ...failureText(row)].join(' ');
    expect(all).toContain('The company has failed');
    expect(all).toContain('It cannot be renewed: a failed company signs nothing.');
    expect(all).not.toMatch(/An order in any month|may fail in any month|does not leave before the end|of such companies fail|takes the agreement over/);
    expect(nowText({ back: null, failed: true }, now)).toMatch(/^Failed\./);
    const other = { ...row, kind: 'clearing', line: 'muniDealer', failed: false, succeeded: true } as AgreementRow;
    expect(`${standsShort(other, now)}. ${standsText(other, now)}`).toBe('Its successor serves. The company has failed. A successor goes on with this agreement on the same terms, and the business with it.');
  });
  it('says once that nothing was bought', () => {
    const news = (result: string) => eventText(`syndications #1 Order 7 for 250000000 cents. ${result}. Review skipped. Bought 0 cents for 0 cents.`);
    expect(news('No available bid').match(/nothing was bought/gi)).toHaveLength(1);
    expect(news('Insufficient funds').match(/nothing was bought/gi)).toHaveLength(1);
  });
  it('names the company’s equity, and no bound of the player’s, for an issue it is too small for; and tells a launch what its capital carries', () => {
    const ahead = { deals: [], refusals: [{ issuer: 1, by: 'policy', reason: 'Over the largest commitment' }], sales: [], evidence: {} } as unknown as Ahead, limits = { issue: 50_000_000, company: true };
    expect(offerVerdict({ issuer: 1, buys: 150_000_000 }, ahead, limits).says).toBe('Left. One issue may take $500K of the company’s own equity, no bound of yours');
    expect(offerVerdict({ issuer: 1, buys: 150_000_000 }, ahead, { ...limits, company: false }).says).toContain('of the bank’s total capital');
    expect(offerVerdict({ issuer: 1, buys: 40_000_000 }, ahead, limits).says).toContain('your bounds');
    const room = { capital: 200_000_000, company: true, carries: 47_500_000, least: 150_000_000, usual: 300_000_000, most: 4_500_000_000, fits: 0, needs: 1_210_000_000, other: false };
    expect(issueTexts(room, 1, { by: 'board', most: 700_000_000 })).toEqual(['Clients bring issues of $1.50M to $45.0M, most often of about $3.00M.', 'On a first capital of $2.00M, less what setting it up costs, the largest it can take on is $475K, smaller than any of them: it could not take on one.', 'To carry an issue of $3.00M it needs $12.1M. The board lets no more than $7.00M be put in at once now.']);
    expect(issueTexts({ ...room, company: false, carries: 5_000_000_000, fits: 1, other: true }, 0.4, null)).toEqual(['Clients bring issues of $1.50M to $45.0M, most often of about $3.00M. The bank’s part of each is 40%.', 'On the bank’s total capital of $2.00M, the largest it can take on is $50.0M, every one of them.', 'Placements and sales of companies buy nothing, and stay open to it.']);
  });
  it('says what the study of a dealer counts in, and that its capital cannot take that', () => {
    const one = { least: 1_000_000_000, most: 1_000_000_000, share: 1, carries: 212_000_000, company: true, other: false }, mix = { ...one, most: 6_000_000_000, other: true };
    expect(countedText(one)).toBe('This counts issues of $10.0M each. The company’s capital carries no issue over $2.12M, so it can take on none of these and cannot cover its costs that way.');
    expect(countedText({ ...one, carries: 1_000_000_000 })).toBe('This counts issues of $10.0M each.');
    expect(countedText({ ...one, share: 0.4, company: false })).toBe('This counts issues of $10.0M each, 40% of each the bank’s part. The bank’s capital carries no issue over $2.12M, so it can take on none of these and cannot cover its costs that way.');
    expect(countedText(mix)).toContain('only placements and sales are left to cover its costs');
    expect(countedText({ ...mix, carries: 2_000_000_000 })).toContain('cannot take the larger of these');
    expect(countedText({ ...mix, carries: 6_000_000_000 })).toBe('This counts a mix of all the work clients bring, issues of $10.0M to $60.0M among it.');
  });
});
