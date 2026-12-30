import { allocationOrder, businessCommandSchema, commonCommand, disclosureCommand, dividendSchema, entityOrder, instrumentCommand, ratingCommand, serviceEdits, treasuryOrder } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { DecisionPatch } from '../src/index';
import { asked, company, FIRST, group, life, need, sign, signed, sound, type Point } from './order-gate';
import { entries, ORDERS, settings, SETTINGS, type Entry } from './order-table';

/**
 * The regression gate of the review of Phase 9: every order the engine takes, at the points of a business's life and of a company's.
 * A bounded part. At each point all that is open is signed together, forward or in reverse, so that at one point or another each stands
 * before and after every other the bank takes with it; and the orders that shut each other out are signed two by two.
 * `order-gate-alone.test.ts` gives each alone. The long part, kept with the phase's tools, takes every pair at every point of every line.
 */
const LONG = 90_000, field = (one: Entry) => need(one.key.split('.')[0]);
const line = life(group()), corporate = company(), support = asked(), points = [...line, ...corporate, support];
// Before a bank's first month each change projects its business plan again: the orders alone are given there.
const all = [...entries, ...settings], givenAt = (at: Point) => (at.name === FIRST ? entries : all);
const open = new Map(points.map((at) => [at.name, givenAt(at).filter((one) => signed(at, one) !== null)]));
const openAt = (at: Point) => need(open.get(at.name));

/** Never open here: the orders of a desk of another line, and what takes a market, an exam or a year this company does not have. */
const ELSEWHERE = 'filings.fhc filings.brokeredWaiver instrument.sellBond common.market common.accelerated common.split dividend.cancel disclosure.respond business.relicense business.convert service.digital service.linkedDeposits service.brokerage service.issuing service.merchant service.program service.ndfi service.abl service.warehouse service.interbank service.delivery service.receipt treasury.terms treasury.boxes treasury.transfer agencyTransfer.transfer trustTransfer.transfer cardTransfer.transfer swaps.policy swaps.renew swaps.tickets swaps.replace swaps.close underwriting.policy underwriting.renew underwriting.takes underwriting.clear insurer.policy insurer.appointment insurer.cover community.policy community.renew community.takes titleCompany.policy titleCompany.license dataServices.policy dataServices.step dataServices.signs dataServices.stop syndications.policy syndications.renew syndications.rule securitization.policy securitization.renew securitization.successor securitization.issue lease.policy lease.successor sba.policy sba.transfer servicing.policy servicing.contract servicing.transfer mortgage.policy mortgage.purchase partnerActions.set partnerActions.end officeActions.sell propertyActions.sell'.split(' ');

describe('the table', () => {
  it('has every field the engine reads of a patch, and no other', () => {
    const read = new Set<string>(), patch = new Proxy({}, { get: (_, key) => { if (typeof key === 'string') read.add(key); return undefined; }, has: (_, key) => { if (typeof key === 'string') read.add(key); return false; } });
    expect(line[0] && { ...line[0].engine.submitDecisions(structuredClone(line[0].s), patch as DecisionPatch) }).toMatchObject({ ok: true });
    expect([...read].toSorted()).toEqual([...Object.keys(ORDERS), ...Object.keys(SETTINGS)].toSorted());
  });
  it('has every kind of order the schemas of the config list', () => {
    type Def = { readonly options?: readonly Def[]; readonly shape?: Readonly<Record<string, Def>>; readonly values?: ReadonlySet<unknown>; readonly element?: Def };
    const kinds = (schema: unknown, key: string): string[] => { const def = schema as Def, own = def.shape?.[key]; return def.options && !own ? def.options.flatMap((one) => kinds(one, key)) : own?.options ? (own.options as unknown as string[]) : [...(own?.values ?? [])].map(String); };
    const listed: [keyof typeof ORDERS, unknown, string][] = [['business', businessCommandSchema, 'action'], ['treasury', treasuryOrder, 'action'], ['instrument', instrumentCommand, 'action'], ['common', commonCommand, 'action'], ['entityOrders', entityOrder, 'action'], ['rating', ratingCommand, 'action'], ['dividend', dividendSchema, 'action'], ['disclosure', disclosureCommand, 'action'], ['allocation', allocationOrder, 'method']];
    for (const [name, schema, key] of listed) expect([name, [...new Set(kinds(schema, key))].toSorted()]).toEqual([name, Object.keys(ORDERS[name]).toSorted()]);
    const row = (serviceEdits as unknown as Def).shape?.['lines']?.element?.shape ?? {};
    expect(Object.keys(row).filter((key) => key !== 'id').toSorted()).toEqual(Object.keys(ORDERS.service).toSorted());
  });
  it('opens at these points all but the orders of other lines and a few of the bank’s, which are named here', () => {
    const seen = new Set([...open.values()].flat().map((one) => one.key)), left = all.filter((one) => !seen.has(one.key)).map((one) => one.key);
    expect(left).toEqual(ELSEWHERE);
  });
});

describe.each(points.map((at, k) => [at.name, at, k] as const))('%s', (_, at, k) => {
  it('is sound with all that is open signed', async () => {
    const orders = openAt(at), least = at.name === FIRST ? 3 : 20;
    // Both ways round for the business and for the request for support, and by turns along the rest of the company's life.
    for (const way of corporate.includes(at) ? [k % 2 ? orders : orders.toReversed()] : [orders, orders.toReversed()]) expect((await sound(at, way)).length).toBeGreaterThan(least);
  }, LONG);
});

describe('orders that shut each other out', () => {
  /** The pairs of these the bank takes, both ways round. */
  const pairs = (at: Point, some: readonly Entry[]) => some.flatMap((first) => some.filter((second) => second !== first && sign(at, [first, second]).taken.length === 2).map((second) => [first, second]));
  it.each(line.map((at) => [at.name, at] as const))('are sound two by two, for the business itself: %s', async (_, at) => {
    // A business proposed beside them shuts none of them out.
    for (const pair of pairs(at, openAt(at).filter((one) => ['business', 'entityOrders'].includes(field(one)) && one.key !== 'business.launch'))) await sound(at, pair);
  }, LONG);
  it('are sound two by two, for a holding company asked for support', async () => {
    const some = openAt(support).filter((one) => ['filings', 'instrument'].includes(field(one))), given = pairs(support, some);
    expect(given.length).toBeGreaterThan(4);
    for (const pair of given) await sound(support, pair);
  }, LONG);
});
