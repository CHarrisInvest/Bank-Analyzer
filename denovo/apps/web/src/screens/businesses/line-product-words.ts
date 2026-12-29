/** What a screen of Lending or Deposits says of the line of business a product comes with: what the line adds and whether the bank has it (`ui/line-products.json`). */
import { lineProductsUi } from '@denovo/config';
import { isForming, isPurchase, lineName, lineOfProduct, type Business, type BusinessesView } from './words';

const { adds, states } = lineProductsUi;
type State = keyof typeof states;

/** Where the bank stands with a line: the business it has in it, or else what became of the last one. */
function stateOf(cases: readonly Business[], line: string): { readonly state: State; readonly own: Business | null } {
  const past = cases.filter((c) => c.terms.line === line && c.status !== 'cancelled'), own = past.findLast((c) => !c.standing.finished && c.status !== 'refused');
  if (own) return { own, state: isPurchase(own) ? 'purchase' : own.status === 'expired' ? 'expired' : own.status === 'runoff' ? 'closing' : own.status === 'suspended' ? 'stopped' : own.status === 'effective' && !own.standing.opened ? 'unopened' : isForming(own) ? 'proposed' : 'atWork' };
  const closed = past.findLast((c) => c.status === 'runoff'), last = past.at(-1);
  return { own: null, state: last?.status === 'refused' ? 'refused' : closed ? 'closed' : 'none' };
}

export interface LineOfProduct {
  readonly line: string;
  readonly name: string;
  /** What the line adds, and whether the bank has it. */
  readonly adds: string;
  readonly stands: string;
  /** The business the bank has in it, or has proposed, by its number. */
  readonly business: number | null;
}
/** The line a product comes with, of several the one the bank has; null for a product of the bank's own. `balance`: what stands of the product on the books. */
export function lineBehind(view: Pick<BusinessesView, 'cases'>, product: string, balance: number): LineOfProduct | null {
  const first = lineOfProduct(product), words = adds[product];
  if (first === null || !words) return null;
  const { cases } = view, lines = [first, ...(words.also ?? [])], at = lines.map((line) => ({ line, ...stateOf(cases, line) }));
  const { line, state, own } = at.find((one) => one.state === 'atWork') ?? at.find((one) => one.own !== null) ?? at.find((one) => one.line === first) ?? { line: first, state: 'none' as const, own: null };
  const says = states[state === 'atWork' && !words.apart && Math.abs(balance) < 0.005 ? 'idle' : state];
  return { line, name: lineName(line), adds: words.says, stands: says, business: own?.id ?? null };
}
