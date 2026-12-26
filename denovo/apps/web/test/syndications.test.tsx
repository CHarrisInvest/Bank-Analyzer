import { syndicationsUi } from '@denovo/config';
import type { DecisionPatch, GameState, LoanMarketView, SyndicationsView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Engine } from '@denovo/sim';
import { eventText } from '../src/business-words';
import { BoughtLoans, OrderResults } from '../src/screens/LoanTrades';
import { FAMILY_ORDERS, FAMILY_PANELS } from '../src/screens/businesses/families';
import { BuyingPanel, LedLoans, SyndicationLimits } from '../src/screens/businesses/family/syndications';
import { heldText, outsideText, planRule, planTerms, resultText, standstillText, syndicationRows } from '../src/screens/businesses/family/syndications-words';
import { loanGame } from './loan-games';

/** What the screens of loans led with other banks and of the loan market say and would sign (Stage 35, E9). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => { expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/); return text; };
let engine: Engine, game: GameState;
beforeAll(async () => { ({ engine, game } = await loanGame()); }, 60_000);
const viewOf = (s: GameState) => need(engine.familyView(s, 1)) as SyndicationsView, now = (s: GameState) => ({ year: 2027, monthOfYear: 12, period: s.meta.monthIndex });
const dated = (s: GameState, order: object) => ({ syndications: { month: s.meta.monthIndex, id: 1, ...order } }) as DecisionPatch;
const pages = (s: GameState) => { const view = viewOf(s); return plain(textOf(renderToStaticMarkup(<><SyndicationLimits view={view} now={now(s)} business={1} /><LedLoans credits={view.credits} now={now(s)} /><BuyingPanel view={view} /></>))); };
const nothing = () => undefined;

it('have their slots filled, and explain every control', () => {
  for (const slot of [FAMILY_PANELS, FAMILY_ORDERS]) expect(slot.syndications).toBeDefined();
  for (const topic of Object.values(syndicationsUi.topics)) for (const text of [topic.label, topic.what, topic.risks, topic.peers, ...topic.affects]) plain(text);
});

describe('the orders drafted', () => {
  it('are taken by the game at each end of their bounds, and no fee is better than borrowers usually pay', () => {
    const { policy, rule } = viewOf(game);
    for (const draft of [{ hold: '10', fee: '0.25', lead: false, mode: 'manual' }, { hold: '100', fee: '0.5', mode: 'policy' }] as const) {
      const set = planTerms(policy, draft);
      expect(set.problems).toEqual({});
      expect(engine.submitDecisions({ ...game }, dated(game, { policy: set.policy })).ok).toBe(true);
    }
    for (const fee of ['0.6', '1', '0.2', '']) expect(planTerms(policy, { fee }).problems.fee).toMatch(/the usual fee\.$/);
    for (const hold of ['9', '101', 'x']) expect(planTerms(policy, { hold }).problems.hold).toBe('Enter a figure from 10% to 100%.');
    for (const draft of [{ amount: '1', concentration: '0', grade: 0, diligence: 'none' }, { amount: '100', concentration: '100', grade: 4, diligence: 'thorough' }]) {
      const set = planRule(rule.own, draft);
      expect(set.problems).toEqual({});
      expect(engine.submitDecisions({ ...game }, dated(game, { rule: set.rule })).ok).toBe(true);
    }
    expect(Object.keys(planRule(rule.own, { amount: '0', concentration: '101' }).problems)).toEqual(['amount', 'concentration']);
  });
});

describe('what the pages say', () => {
  it('reads in plain words at work, stopped, short of capital and winding down', () => {
    expect(viewOf(game).credits).toHaveLength(1);
    expect(pages(game)).toContain('The rule would buy');
    const weak = engine.load(engine.save(game));
    weak.bank.capital = { ...need(weak.bank.capital), wellCapitalized: false };
    expect(pages(weak)).toContain('by hand the desk cannot lead either');
    const stopped = engine.load(engine.save(game));
    stopped.compliance.strength.fill(0);
    engine.advanceMonth(stopped);
    expect(pages(stopped)).toContain('The rule proposes nothing now. It is stopped.');
    const ending = engine.load(engine.save(game));
    engine.submitDecisions(ending, { business: { id: 1, month: ending.meta.monthIndex, action: 'runoff' } });
    for (let month = 0; month < 3; month++) { engine.advanceMonth(ending); pages(ending); for (const row of syndicationRows(viewOf(ending).months)) plain([row.name, row.last, row.year, row.how, row.from ?? ''].join(' ')); }
  });
  it('says which limit of the rule each order lies outside, on the desk and on Participations alike', () => {
    const s = engine.load(engine.save(game)), offer = need(engine.participations(s).offers[0]), { rule } = viewOf(s), cents = Math.round(need(offer.rule).amount * 100);
    const told = (amount: number, diligence: string) => { expect(engine.submitDecisions(s, { participationOrders: [{ offer: offer.id, amount, diligence }] }).ok).toBe(true); return [need(viewOf(s).rule.signed[0]).outside, need(engine.participations(s).offers[0]).outside]; };
    expect(rule.inForce.diligence).toBe('standard');
    expect(told(cents, 'standard')).toEqual(['', '']);
    expect(told(cents, 'none')).toEqual(['Diligence', 'Diligence']);
    expect(told(cents + 100, 'standard')).toEqual(['Amount', 'Amount']);
  });
  it('tells what a projection makes of a loan led that is behind, at each standing it holds', () => {
    const at = (stage: SyndicationsView['credits'][number]['stage']) => heldText([{ borrower: 'Kestrel Tools', stage }]).map(plain)[0];
    expect(at('missed')).toContain('at one missed payment for all of their months. It neither recovers nor is lost there. In a test over 24 months, that left net interest income 4.9% too low, and loan losses too low by 1.9% of the bank’s piece.');
    expect(at('days60')).toMatch(/3\.5% too low.* by 31% /);
    expect(at('troubled')).toBe(at('days60'));
    expect(at('days90')).toMatch(/22\.7% too low.* by 62% .*hold back the bank’s lending/);
    for (const stage of ['paying', 'liquidation', 'gone'] as const) expect(at(stage)).toBeUndefined();
  });
  it('says suspended as suspended, and each limit of the rule in words', () => {
    expect(outsideText('suspended')).toBe('The rule proposes nothing now. It is stopped.');
    for (const reason of ['Grade', 'Diligence', 'Amount', 'Concentration', 'Offer', 'runoff', 'Capital', 'Funding interruption']) plain(outsideText(reason));
    expect(standstillText({ standstill: '' })).toBeNull();
    for (const standstill of ['Capital', 'suspended', 'runoff', 'Paused', 'Hiring', 'Documentation', 'Funding interruption']) plain(need(standstillText({ standstill })));
    const order = (limit: string) => plain(eventText(`syndications #1 The player’s order for part 7 (250000000 cents) lies outside the purchase rule in force: ${limit}. It is the player’s own and is carried out as signed.`));
    expect(order('suspended')).toMatch(/proposed nothing when you signed for a part of \$2\.50M\. It is stopped\. Your order is carried out/);
    expect(order('Concentration')).toContain('lies outside your purchase rule: more in all than the rule allows. It is carried out');
  });
  it('tells every way an order in the loan market can end, and the loans that can be sold on', () => {
    const { results, held, month } = need(engine.loanMarket(game)), row = need(results[0]);
    const all: LoanMarketView['results'][number][] = [...results];
    for (const side of ['buy', 'sell'] as const) for (const reason of Object.keys(syndicationsUi.results[side]) as (typeof row)['reason'][]) {
      expect(resultText({ side, reason, filled: 0 })).not.toBe('');
      all.push({ ...row, side, reason, filled: reason === 'filled' ? row.filled : 0, price: null }, { ...row, side, reason });
    }
    expect(resultText({ side: 'buy', reason: 'outbid', filled: 5 })).toBe('Filled in part. Other banks paid more for the rest.');
    plain(textOf(renderToStaticMarkup(<OrderResults results={all} month={month} now={now(game)} />)));
    expect(plain(textOf(renderToStaticMarkup(<BoughtLoans loans={[...held, { ...need(held[0]), price: null, behind: true }, { ...need(held[0]), own: 0 }]} now={now(game)} sells={() => true} onSell={nothing} onFocus={nothing} />)))).toMatch(/Investors pay about .* No one buys it now/);
  });
});
