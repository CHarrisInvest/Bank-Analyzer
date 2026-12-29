import type { EntityOrder } from '@denovo/config';
import { expect } from 'vitest';
import { LINES, need, tied, type companyBench, type Line } from '../bin/company-lines';
import { openingPaid } from '../src/businesses/companies';
import { exposure } from '../src/businesses/powers';

/** Lines of the catalog at work together, for what holds of all of them alike: in as many groups of invented banks as their boards' limits ask for. */
const BANK_LINES = ['treasury', 'agentCards', 'ownCards', 'merchant', 'sba', 'servicing', 'baas_sponsor', 'fund_finance', 'abl', 'warehouse_lending', 'correspondent_banking', 'protection', 'trust', 'securitization',
  'customerSwaps', 'syndications', 'muniDealer', 'communityDesk'];
const APART = ['privateBanking', 'ria', 'processing', 'insurer', 'investmentBank', 'title', 'leasing', 'limitedAgency'];
/** What a group is, its lines, and one line more that is granted and never paid for. */
export const GROUPS: readonly (readonly [string, readonly string[], string])[] = [
  ['eighteen desks of the bank', BANK_LINES, 'muniDealerCompany'],
  ['thirteen companies', LINES.map((x) => x.id).filter((id) => !APART.includes(id) && id !== 'merchantCompany'), 'merchantCompany'],
  ['a processor, a private bank, an adviser and a title company', ['processing', 'privateBanking', 'ria', 'title'], 'cdc'],
  ['an insurer, an investment bank and a lessor', ['insurer', 'investmentBank', 'leasing'], 'cdc'],
];

/** Asks for each line, funds what is granted and leaves the last of them granted and unfunded. */
export function group({ engine, ...b }: ReturnType<typeof companyBench>, ids: readonly string[], unfunded: string) {
  const s = b.opening(), given = new Map<number, number>();
  const line = (id: string): Pick<Line, 'terms' | 'capital'> => LINES.find((x) => x.id === id) ?? { terms: need(engine.launchProposal(s, id, 'build')).terms, capital: 0 };
  const want = [...ids, unfunded].map((id) => ({ id, ...line(id), at: 0 }));
  /** Asked for, and asked for again half a year after a refusal. */
  const ask = (x: (typeof want)[number]) => { const at = s.businesses.next; if (engine.submitDecisions(s, b.launch(s, tied(s, x.terms))).ok) x.at = at; };
  want.forEach(ask);
  // A bank whose capital carries so many desks at once.
  b.sign(s, { instrument: { action: 'contribute', entity: 2, authorized: true, amount: 1_500_000_000 } });
  const done = (x: (typeof want)[number]) => openingPaid(s, { id: x.at });
  const left = () => want.filter((x) => !done(x) && (x.id !== unfunded || b.caseOf(s, x.at).status !== 'effective'));
  for (let k = 0; k < 40 && left().length; k++) {
    const month = s.meta.monthIndex, orders: EntityOrder[] = [];
    for (const x of left()) {
      // What a board allows at once is a share of its capital: the processor is paid for in three parts.
      const { status, terms } = b.caseOf(s, x.at), id = x.at, owed = x.capital - (given.get(id) ?? 0);
      if (status === 'refused') ask(x);
      if (status === 'expired') b.sign(s, b.act(s, 'renew', id));
      if (status !== 'effective' || x.id === unfunded) continue;
      const order: EntityOrder = owed > 0 ? { id, month, action: 'capitalize', amount: x.id === 'processing' ? Math.min(owed, 300_000_000) : owed } : { id, month, action: 'commit', amount: exposure(terms.route) };
      if (engine.submitDecisions(structuredClone(s), { entityOrders: [...orders, order] }).ok) orders.push(order);
    }
    if (orders.length) b.sign(s, { entityOrders: orders });
    b.play(s);
    for (const x of orders) if (x.action === 'capitalize' && s.entityBooks?.children.find((y) => y.scope === x.id)?.history.at(-1)?.order?.amount === x.amount) given.set(x.id, (given.get(x.id) ?? 0) + x.amount);
  }
  expect(left().map((x) => x.id)).toEqual([]);
  return s;
}
