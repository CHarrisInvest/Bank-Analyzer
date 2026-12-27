import * as config from '@denovo/config';
import type { SignedOrder } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import { companyBench, lineOf } from '../../../packages/sim/bin/company-lines';
import { createHost } from '../src/engine/host';
import { orderText, withdrawalText } from '../src/order-words';

const { orders } = config.businessesUi;
/** Nothing of the engine's in what the player reads. */
const readable = (text: string) => expect(text).toMatch(/^[A-Z$](?!.*(?:[→_{}#·]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*)).*\.$/);

describe('an order signed for the month about to be played, in the player’s words', () => {
  it('has words for everything a line’s own order may ask', () => {
    const shapeOf = (schema: unknown): string[] => {
      const inner = schema as { shape?: object; element?: unknown };
      return inner.shape ? Object.keys(inner.shape) : [];
    };
    const own = [config.swapOrder, config.syndicationOrder, config.underwriterOrder, config.insurerOrder, config.communityOrder, config.titleCompanyOrder, config.servicesOrder, config.absOrder, config.leaseOrder, config.sbaOrder, config.servicingOrder, config.mortgageOrder].map(shapeOf);
    const desk = shapeOf((config.serviceEdits.shape.lines as { element: unknown }).element);
    for (const keys of [...own, desk]) {
      expect(keys).toContain('policy');
      // The month and the business are said by the screen; a desk's standing terms are in its order whatever is asked, and are told as its terms.
      const asked = keys.filter((key) => !['id', 'month', 'digital', 'brokerage', 'issuing'].includes(key));
      for (const key of asked) expect(orders.parts, key).toHaveProperty(key);
    }
  });
  it('says each order of a business and of the group’s money, and what goes when it is withdrawn', () => {
    const b = companyBench(), s = b.opening(), { engine } = b;
    const [swaps = 0, closings = 0] = b.authorize(s, lineOf('swapOffice'), lineOf('settlement'));
    const read = () => engine.signedOrders(s).map((order) => {
      const { about, says } = orderText(order);
      readable(says);
      readable(withdrawalText(order));
      return `${about}: ${says}`;
    });
    b.sign(s, b.batch(s, [swaps, 'capitalize', 20_000_000], [closings, 'capitalize', 60_000_000]));
    b.sign(s, b.launch(s, lineOf('cdcCompany').terms));
    b.sign(s, { allocation: { month: s.meta.monthIndex, method: 'rwa' } });
    expect(read()).toEqual([
      'How common costs are divided: Change the way they are shared among the lines.',
      `${config.businessesUi.lines['cdcCompany']?.name}: Start it.`,
      `${config.businessesUi.lines['swapOffice']?.name}: Pay $200,000 of capital into its company.`,
      `${config.businessesUi.lines['settlement']?.name}: Pay $600,000 of capital into its company.`,
    ]);
    b.play(s);
    b.open(s, closings);
    b.sign(s, b.act(s, 'runoff', swaps));
    b.sign(s, { business: { id: closings, month: s.meta.monthIndex, action: 'convert', counterparty: 'closingCompany1', bankShare: 0.4, setupCents: 1_000_000 } });
    expect(read()).toEqual([
      `${config.businessesUi.lines['swapOffice']?.name}: Close it.`,
      `${config.businessesUi.lines['settlement']?.name}: Hand it to Closing company 1, which runs it from then on.`,
    ]);
  });
  it('says who decides where that is all that changes, and its terms where they do too (review 3, finding 8)', () => {
    const b = companyBench(), s = b.opening(), { engine } = b, ids = b.authorize(s, lineOf('ria'), lineOf('settlement'), lineOf('swapOffice'));
    for (const id of ids) { b.form(s, id); b.open(s, id); }
    b.play(s, 2);
    const says = (x: typeof s) => engine.signedOrders(x).map((order) => { const text = orderText(order).says; readable(text); return text; }), was = new Map(engine.deskTerms(s).map((row) => [row.id, row.mode]));
    const [adviser = 0, closings = 0] = ids, words = { manual: 'Decide on it yourself, by hand.', policy: 'Let a policy decide on it.', delegated: 'Let a department head decide on it.' };
    for (const mode of ['manual', 'policy', 'delegated'] as const) for (const id of ids) if (was.get(id) !== mode) {
      const copy = engine.load(engine.save(s)), { patch } = engine.changeTerms(copy, [id], { mode });
      if (!patch) throw new Error('nothing to sign');
      b.sign(copy, patch);
      expect([id, mode, says(copy)]).toEqual([id, mode, [words[mode]]]);
    }
    const sign = (id: number, change: Parameters<typeof engine.changeTerms>[2]) => { const copy = engine.load(engine.save(s)), { patch } = engine.changeTerms(copy, [id], change); if (!patch) throw new Error('nothing to sign'); b.sign(copy, patch); return says(copy); };
    const other = was.get(adviser) === 'policy' ? 'delegated' : 'policy';
    expect(sign(adviser, { pricing: 'premium' })).toEqual(['Set its terms.']);
    expect(sign(closings, { pricing: 'premium' })).toEqual(['Set its terms.']);
    expect(sign(adviser, { mode: other, pricing: 'premium' })).toEqual([`${words[other].slice(0, -1)} and set its terms.`]);
  }, 60_000);
  it('says every other order there is', () => {
    const say = (order: Partial<SignedOrder>) => orderText({ key: 'business', action: 'order', id: 1, line: 'treasury', patch: {}, why: null, ...order });
    const month = 1, id = 1;
    for (const action of ['renew', 'restart', 'cancel', 'runoff'] as const) readable(say({ action, patch: { business: { action, id, month } } }).says);
    expect(say({ action: 'offer', patch: { business: { action: 'offer', id, month, share: 0.5, askingCents: 125_000_000 } } }).says).toBe('Ask $1,250,000 for 50% of its customers.');
    expect(say({ key: 'treasury', action: 'transfer', patch: { treasury: { action: 'transfer', id, month, counterparty: 'Successor 2', cost: 0 } } }).says).toBe('Hand its customers to Successor 2.');
    expect(say({ key: 'trustTransfer', action: 'transfer', patch: { trustTransfer: { action: 'transfer', id, month, counterparty: 'Successor 2', cost: 0, clientConsent: true, successorQualified: true } } }).says).toBe('Hand its customers to Successor 2.');
    expect(say({ key: 'treasury', action: 'boxes', line: null, patch: {} })).toEqual({ about: 'Safe boxes', says: orders.says['treasury.boxes'] });
    expect(say({ key: 'swaps', line: 'customerSwaps', patch: { swaps: { id, month, close: { loan: 1, customerConsent: true, dealerConsent: true } } } }).says).toBe('End a swap.');
    expect(say({ key: 'service', patch: { service: { month, lines: [{ id, policy: config.serviceConfig.defaults, ndfi: { notices: [] }, digital: 5 }] } } as SignedOrder['patch'] }).says).toBe('Set its terms and give orders for its files.');
  });
});

describe('the engine as the screens ask it', () => {
  it('takes a signed order back from the game as it was opened, and moves the game only where it did', () => {
    const b = companyBench(), s = b.opening();
    const never = b.engine.hash(s), next = s.businesses.next;
    b.sign(s, b.launch(s, lineOf('swapOffice').terms));
    b.sign(s, b.launch(s, lineOf('cdcCompany').terms));
    const host = createHost({ checkInvariants: true });
    const opened = host.loadGame(b.engine.save(s));
    if (!opened.ok) throw new Error('not opened');
    const { revision } = opened.value;
    const refused = host.withdraw({ key: 'business', action: 'launch', id: next });
    expect([refused.result.ok, refused.result.first?.id, refused.snapshot.revision]).toEqual([false, next + 1, revision]);
    for (const [k, order] of [...host.signedOrders()].reverse().entries()) expect(host.withdraw(order)).toMatchObject({ result: { ok: true }, snapshot: { revision: revision + k + 1 } });
    expect([host.signedOrders(), host.saveGame('x').stateHash]).toEqual([[], never]);
  });
});
