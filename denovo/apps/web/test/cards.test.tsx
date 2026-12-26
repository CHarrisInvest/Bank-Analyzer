import { beyondUsual, businessCommandSchema, cardsUi, companyKey, fieldsOf, launchForm, serviceEdits, takeoverKey, termsHold, tiersConfig, type BusinessTerms } from '@denovo/config';
import type { CardsView, GameState, MerchantView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { launchCards } from '../../../packages/sim/bin/cards';
import { launchIssuing } from '../../../packages/sim/bin/issuing';
import { install } from '../../../packages/sim/bin/merchant';
import { engine as merchants } from '../../../packages/sim/bin/ndfi';
import { engine as cards, play, sign } from '../../../packages/sim/bin/treasury';
import { CreditTerms, MerchantsMoney, stepProblem, StepReview } from '../src/screens/businesses/family/cards';
import { cardRows, merchantRows, tierText, usualMove } from '../src/screens/businesses/family/cards-words';
import { FAMILY_ORDERS, FAMILY_PANELS, FAMILY_TERMS } from '../src/screens/businesses/families';
import { chosen, readable } from '../src/screens/businesses/launch-words';
import { drawUp } from '../src/screens/businesses/TermFields';

/** What the screens of the card programs and of merchant services say and would sign (Stage 35, E2). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const now = { year: 2028, monthOfYear: 8, period: 25 };
const rowsPlain = (rows: ReturnType<typeof cardRows>) => rows.forEach((row) => plain([row.name, row.last, row.year, row.how, row.from ?? ''].join(' ')));
const cardsOf = (s: GameState) => need(cards.familyView(s, 1)) as CardsView;

describe('the pages of the cards and of the merchants', () => {
  it('have their slots filled', () => {
    for (const line of ['agentCards', 'ownCards', 'merchant', 'merchantSub', 'merchantCompany']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS]) expect(slot[line], line).toBeDefined();
    expect(FAMILY_TERMS['ownCards']).toBeDefined();
  });
  it('read in plain words at every stage of a card program', () => {
    for (const s of [launchCards(), launchIssuing()]) for (let month = 0; month < 16; month++) {
      const view = cardsOf(s);
      rowsPlain(cardRows(view.months));
      if (view.own) plain(textOf(renderToStaticMarkup(<CreditTerms view={view} now={now} />)));
      if (month === 10) sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
      play(s);
    }
    expect(tierText({ tier: 5, accepted: false, approves: 0.2, limit: 0 })).toBe('Not accepted');
    expect(usualMove(12.2, 'card')).toBe(13 * cardsUi.handover.card);
  });
  it.each(['referral', 'iso', 'own'] as const)('read in plain words for merchants: %s', (model) => {
    const s = install(model);
    for (let month = 0; month < 8; month++) {
      const view = need(merchants.familyView(s, 1)) as MerchantView;
      rowsPlain(merchantRows(view.months));
      plain(textOf(renderToStaticMarkup(<MerchantsMoney view={{ ...view, statement: { held: month === 4, sum: view.statement.sum } }} now={now} />)));
      if (view.raise) plain(textOf(renderToStaticMarkup(<StepReview review={merchants.launchReview(s, view.raise.terms)} line="merchant" now={now} />)));
      merchants.advanceMonth(s);
    }
  });
  it('explain every control', () => {
    for (const topic of Object.values(cardsUi.topics)) for (const text of [topic.label, topic.what, topic.risks, topic.peers, ...topic.affects]) plain(text);
  });
});

describe('the credit terms of cards at work', () => {
  const s = launchIssuing(), usual = need(cards.launchProposal(s, 'ownCards', 'partner')).terms, { terms } = cardsOf(s), at = s.meta.monthIndex;
  const held = (term: BusinessTerms) => beyondUsual(term, usual).filter((path) => path.startsWith('issuing.policy.'));
  it('names the tiers as the rest of the game does', () => {
    expect(Object.values(need(launchForm.fields.find((field) => field.path === 'issuing.policy.tier')).choices ?? {})).toEqual(tiersConfig.consumer.names);
    const { tier } = need(terms.issuing).policy;
    expect(typeof chosen('3', tier)).toBe('number');
  });
  it('may be no better than at the launch, though the game would take them', () => {
    const dear = drawUp(usual, { 'issuing.policy.spread': '25' }, at, terms);
    expect(dear.problems['issuing.policy.spread']).toMatch(/what cardholders usually pay/);
    // The yearly fee has no field, and one that came in another way is named.
    expect(fieldsOf(terms, usual).some((field) => field.path === 'issuing.policy.annual')).toBe(false);
    const issuing = need(terms.issuing);
    expect(held({ ...terms, issuing: { ...issuing, policy: { ...issuing.policy, annual: 100_000 } } })).toEqual(['issuing.policy.annual']);
    expect(held({ ...terms, issuing: { ...issuing, policy: { ...issuing.policy, spread: 0.3 } } })).toEqual(['issuing.policy.spread']);
  });
  it.each([
    ['the strictest', { 'issuing.policy.tier': 1, 'issuing.policy.line': '0.25', 'issuing.policy.review': 'cut', 'issuing.policy.spread': '2', 'issuing.policy.reward.kind': 'none' }],
    ['the loosest', { 'issuing.policy.tier': 5, 'issuing.policy.line': '2', 'issuing.policy.review': 'raise', 'issuing.policy.spread': '13', 'issuing.policy.reward.kind': 'cash', 'issuing.policy.reward.rate': '2' }],
    ['premium rewards', { 'issuing.policy.reward.kind': 'premium' }],
  ] as const)('are taken by the game at %s', (_, changes) => {
    const { terms: drawn, problems } = drawUp(usual, changes, at, terms), policy = need(s.entityBooks?.services?.desks[0]).policy, order = { month: at, lines: [{ id: 1, policy, issuing: need(drawn.issuing).policy }] };
    expect(problems).toEqual({});
    expect(held(drawn)).toEqual([]);
    expect(serviceEdits.safeParse(order).success).toBe(true);
    expect(cards.submitDecisions({ ...s }, { service: serviceEdits.parse(order) }).ok).toBe(true);
  });
});

describe('what a launch of the bank’s own cards may have beside the plain terms', () => {
  it('goes into the agreement and out of it again, and is taken by the game', () => {
    const s = launchCards();
    play(s, 5);
    const proposed = need(cards.launchProposal(s, 'ownCards', 'partner')).terms, at = s.meta.monthIndex, plainTerms = drawUp(proposed, {}, at).terms;
    const chosen = drawUp(proposed, { 'issuing.coBrand': companyKey('Card partner 1'), 'issuing.conversion': takeoverKey(1, 'issuer') }, at);
    expect(chosen.problems).toEqual({});
    expect(chosen.terms.issuing).toMatchObject({ coBrand: 'cardPartner1', conversion: { agent: 1, issuer: 'issuer', release: true } });
    expect(beyondUsual(chosen.terms, proposed)).toEqual([]);
    expect(businessCommandSchema.safeParse({ action: 'launch', id: 2, month: at, terms: chosen.terms }).success).toBe(true);
    expect(cards.launchReview(s, chosen.terms).open).toBe(true);
    // The review reads both as words, and each left out leaves the agreement as it was.
    for (const field of fieldsOf(chosen.terms, proposed).filter((one) => one.optional)) plain(readable(field, field.path === 'issuing.coBrand' ? chosen.terms.issuing?.coBrand : chosen.terms.issuing?.conversion, now));
    expect(drawUp(proposed, { 'issuing.coBrand': '', 'issuing.conversion': '' }, at).terms).toEqual(plainTerms);
    // A partner’s card without a reward is no agreement.
    expect(termsHold(drawUp(proposed, { 'issuing.coBrand': 'cardPartner1', 'issuing.policy.reward.kind': 'none' }, at).terms)).toBe(false);
    expect(launchForm.fields.filter((field) => field.optional).map((field) => field.path)).toEqual(['issuing.coBrand', 'issuing.conversion']);
  });
});

describe('the next step of a merchant agreement', () => {
  it.each(['referral', 'iso'] as const)('is held to what is usual, and to the share the step has: from %s', (model) => {
    const s = install(model);
    merchants.advance(s, { target: { months: 3 }, stopOn: [] });
    const { terms } = need((need(merchants.familyView(s, 1)) as MerchantView).raise);
    expect(stepProblem(terms, terms)).toBeNull();
    expect(stepProblem({ ...terms, merchant: { ...need(terms.merchant), margin: 0.006 } }, terms)).toBe(launchForm.beyond);
    if (terms.route.mode === 'partner') expect(stepProblem({ ...terms, route: { ...terms.route, bankShare: 0.5 } }, terms)).toBe(launchForm.beyond);
    const cheap = terms.route.mode === 'partner' ? { ...terms.route, setupCents: 0 } : terms.route.mode === 'build' ? { ...terms.route, platformCents: 0 } : terms.route;
    expect(stepProblem({ ...terms, route: cheap }, terms)).toBe(launchForm.beyond);
    expect(merchants.submitDecisions({ ...s }, { business: { action: 'launch', id: s.businesses.next, month: s.meta.monthIndex, terms } }).ok).toBe(merchants.launchReview(s, terms).open);
  });
});
