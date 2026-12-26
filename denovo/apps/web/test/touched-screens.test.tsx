import { businessesUi, lineProductsUi, lineProductsUiFrom } from '@denovo/config';
import type { CraView, CustomersView, DepositsView, EngineAssets } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import raw from '../../../packages/config/data/ui/line-products.json' with { type: 'json' };
import { need } from '../../../packages/sim/bin/company-lines';
import { ComesWith } from '../src/screens/businesses/ComesWith';
import { IntroductionPanel } from '../src/screens/businesses/Introduction';
import { lineBehind } from '../src/screens/businesses/line-product-words';
import { answersOf, hasText, lineName, type Business, type BusinessesView } from '../src/screens/businesses/words';
import { creditRows } from '../src/screens/CreditQuality';
import { LineCustomers } from '../src/screens/customers/CustomerViews';
import { Development } from '../src/screens/risk/Cra';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame } from './business-games';

/** The screens outside Businesses that its lines touch (Stage 35, E13). */
let assets: EngineAssets, clientAssets: EngineAssets;
beforeAll(async () => {
  [assets, clientAssets] = await Promise.all([marketAssets(), marketAssets(true)]);
});
const play = (name: BusinessGame) => BUSINESS_GAMES[name](WITH_CLIENTS.has(name) ? clientAssets : assets);
const textOf = (node: React.ReactNode) => renderToStaticMarkup(node).replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ').replaceAll(' .', '.').trim();
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const products = Object.keys(businessesUi.products);
const { states } = lineProductsUi;

describe('the line of business a product comes with', () => {
  const profiles = [{ id: 'sweep', addonOf: 'treasury' }] as unknown as BusinessesView['profiles'];
  const made = (line: string, status: Business['status'], more: { mode?: string; opened?: boolean; finished?: boolean; again?: boolean } = {}) =>
    ({ id: 7, status, terms: { line, route: { mode: more.mode ?? 'build' } }, standing: { opened: more.opened ?? true, finished: more.finished ?? false, again: more.again ?? true } }) as unknown as Business;
  const stands = (product: string, balance: number, ...cases: Business[]) => need(lineBehind({ cases, profiles }, product, balance)).stands;
  it('says whether the bank has it in every state a business may be in', () => {
    expect(stands('abl', 0)).toBe(states.none);
    expect(stands('abl', 0, made('warehouse_lending', 'effective'))).toBe(states.none);
    for (const status of ['queued', 'review', 'building'] as const) expect(stands('abl', 0, made('abl', status, { opened: false }))).toBe(states.proposed);
    expect(stands('abl', 0, made('abl', 'expired', { opened: false }))).toBe(states.expired);
    expect(stands('abl', 0, made('abl', 'effective', { opened: false }))).toBe(states.unopened);
    for (const status of ['queued', 'review', 'building', 'expired', 'marketplace'] as const) expect(stands('abl', 0, made('abl', status, { mode: 'buy', opened: false }))).toBe(states.purchase);
    expect(stands('abl', 5, made('abl', 'effective'))).toBe(states.atWork);
    expect(stands('abl', 0, made('abl', 'effective'))).toBe(states.idle);
    expect(stands('abl', 5, made('abl', 'suspended'))).toBe(states.stopped);
    expect(stands('abl', 5, made('abl', 'runoff'))).toBe(states.closing);
    expect(stands('abl', 0, made('abl', 'runoff', { finished: true }))).toBe(states.closed);
    expect(stands('abl', 0, made('abl', 'runoff', { finished: true, again: false }))).toBe(states.once);
    expect(stands('abl', 0, made('abl', 'refused', { finished: true }))).toBe(states.refused);
    expect(stands('abl', 0, made('abl', 'cancelled', { finished: true }))).toBe(states.none);
    // A later proposal takes the place of what went before it.
    expect(stands('abl', 0, made('abl', 'runoff', { finished: true }), made('abl', 'review', { opened: false }))).toBe(states.proposed);
    // Money that never stands on the bank's books is not missed there.
    expect(stands('escrow', 0, made('servicing', 'effective'))).toBe(states.atWork);
    // A service goes with the line it is part of.
    expect(stands('commercial_sweep', 0, made('treasury', 'runoff', { finished: true, again: false }))).toBe(states.gone.replace('{line}', 'Treasury management'));
    expect(stands('commercial_sweep', 0, made('treasury', 'suspended'))).toBe(states.none);
  });
  it('names, of two lines that bring a product, the one the bank has', () => {
    const name = (...cases: Business[]) => need(lineBehind({ cases, profiles }, 'baas_program', 1)).name;
    expect([name(), name(made('prepaid_payroll', 'effective')), name(made('prepaid_payroll', 'review', { opened: false }), made('baas_sponsor', 'effective'))]).toEqual(['Sponsor bank', 'Prepaid and payroll cards', 'Sponsor bank']);
  });
  it('says of one still under review that it is proposed, and of one closing that it closes', () => {
    expect([made('abl', 'review', { opened: false }), made('abl', 'effective', { opened: false }), made('abl', 'effective'), made('abl', 'suspended'), made('abl', 'runoff'), made('abl', 'review', { mode: 'buy' })].map(hasText)).toEqual([
      'The bank has proposed this business', 'The bank has proposed this business', 'The bank has this business', 'The bank has this business', 'The bank is closing this business', businessesUi.purchase.has,
    ]);
  });
  it.each<[BusinessGame, string, string]>([
    ['issuing', 'credit_card_consumer', states.atWork],
    ['fiduciary', 'sweep_brokerage', states.atWork],
    ['refused', 'commercial_sweep', states.gone.replace('{line}', 'Treasury management')],
    ['desks', 'abl', states.unopened],
    ['payments', 'commercial_sweep', states.proposed],
    ['behind', 'abl', states.stopped],
    ['partnered', 'credit_card_consumer', states.none],
  ])('is told as it stands, by the catalog’s name for every product: %s', (name, product, expected) => {
    const { engine, game } = play(name), view = engine.businesses(game), deposits: DepositsView = engine.deposits(game);
    const loans = game.bank.ledger.balances, { catalog } = engine;
    const balanceOf = (id: string) => {
      const loan = catalog.loans.find((one) => one.id === id);
      return loan ? Number(loans[need(catalog.chart.leafByCode.get(loan.ledger.balance))]) / 100 : need(deposits.products.find((one) => one.id === id)).balance;
    };
    for (const id of products) {
      const text = textOf(<ComesWith product={id} balance={balanceOf(id)} view={view} />), behind = need(lineBehind(view, id, balanceOf(id)));
      plain(text);
      expect(text).toBe(`Comes with ${lineName(behind.line)}. ${behind.stands} ${behind.adds}`);
    }
    expect(need(lineBehind(view, product, balanceOf(product))).stands).toBe(expected);
    // Until the engine has answered, the line is named and nothing is claimed of it.
    expect(textOf(<ComesWith product={product} balance={0} view={null} />)).toMatch(/^Comes with [^.]+\.$/);
  });
  it('has words for every product a line brings, and for no other', () => {
    expect(() => lineProductsUiFrom({ ...raw, adds: { ...raw.adds, savings: { says: 'It saves.' } } })).toThrow(/savings: no line of business brings it/);
    expect(() => lineProductsUiFrom({ ...raw, adds: Object.fromEntries(Object.entries(raw.adds).filter(([id]) => id !== 'hsa')) })).toThrow(/hsa has no words/);
    expect(() => lineProductsUiFrom({ ...raw, development: { ...raw.development, outside: 'nothing' } })).toThrow(/nothing is no line of business/);
  });
});

describe('the bank’s own figures where its lines stand in them', () => {
  it('gives loans to community development funds a row, so that the credit table adds up to what stands over it', () => {
    const { engine, game } = play('lendingToFunds'), view = engine.creditQuality(game), rows = creditRows(view);
    expect(rows).toHaveLength(view.products.length + 1);
    expect(rows.reduce((total, row) => total + row.balance, 0)).toBeCloseTo(view.loans, 4);
    const { programs } = engine.cra(game), text = textOf(<Development programs={programs} />);
    plain(text);
    expect(text).toContain('The level set, in force 100%');
    expect(text).toContain('$750K');
  });
  it('says what is set, what is on the books and what of them counts', () => {
    const programs = (more: Partial<CraView['programs']>) => ({ development: 1, standard: 1, developmentBooked: 0, bookedLevel: 0, developmentLevel: 1, developmentExpected: 1e6, developmentCost: 20_000, ...more }) as CraView['programs'];
    const says = (more: Partial<CraView['programs']>) => textOf(<Development programs={programs(more)} />);
    expect(says({})).toContain('What is on the books counts first. The rest of the level set costs $20.0K a year.');
    expect(says({ bookedLevel: 1, developmentBooked: 1e6, developmentCost: 0 })).toContain('covers the level set, so nothing more is paid for it. Such');
    expect(says({ bookedLevel: 1.5, developmentBooked: 1.5e6, developmentLevel: 1.5, developmentCost: 0 })).toContain('nothing more is paid for it, and lifts what counts over it. Such');
    expect(says({ bookedLevel: 3, developmentBooked: 3e6, developmentLevel: 2, developmentCost: 0 })).toContain('lifts what counts over it, to 200%, the most that counts. Such');
  });
  it('names the lines whose customers are counted among the bank’s, where there are any', () => {
    const told = (name: BusinessGame) => {
      const { engine, game } = play(name), view: CustomersView = engine.customers(game);
      return textOf(<LineCustomers kinds={view.kinds} businesses={engine.businesses(game)} />);
    };
    expect(told('issuing')).toBe('Credit cards counts those who hold a card of Agent card program and of Own card issuing.');
    expect(told('refused')).toBe('');
  });
  it('finds the people of the bank’s desks at the head office, and none of a company’s', () => {
    const { engine, game } = play('desks'), { businesses, people } = engine.operations(game).headOffice;
    expect(businesses.map((one) => one.line)).toEqual(['treasury']);
    expect(need(businesses[0]).people).toBeGreaterThan(0);
    expect(need(businesses[0]).people).toBeLessThan(people);
  });
});

describe('what the section says of itself', () => {
  it('asks the five questions the page of a business answers, in their order', () => {
    const text = textOf(<IntroductionPanel onClose={() => undefined} />);
    plain(text);
    const { engine, game } = play('atWork'), view = engine.businesses(game);
    expect(lineProductsUi.introduction.questions.map((one) => one.asks)).toEqual(answersOf(view, need(view.cases[0])).map((one) => one.asks));
  });
});
