/** What the player reads of an order signed for the month about to be played, and of taking it back (`orders` in `ui/businesses.json`). */
import { businessesUi, companyName } from '@denovo/config';
import type { SignedOrder } from '@denovo/sim';
import { formatMoneyFull, formatPercent } from '@denovo/ui';
import { lineName } from './screens/businesses/words';

const { orders: words, subjects } = businessesUi;
const { boxes = 'Safe boxes', allocation = 'How common costs are divided' } = subjects;

/** The key its words are under. */
function kindOf({ key, action, patch }: SignedOrder): string {
  if (action === 'transfer') return 'transfer';
  const command = patch.business;
  return command?.action === 'launch' && command.terms.merchant?.upgradeFrom ? 'business.raise' : `${key}.${action}`;
}
const joined = (parts: readonly string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** What the order is about, by name, and what it says. An outside company may be in the order by its key alone. */
export function orderText(order: SignedOrder): { readonly about: string; readonly says: string } {
  const { key, action, line, patch } = order;
  const about = line ? lineName(line) : key === 'allocation' ? allocation : boxes;
  const fixed = words.says[kindOf(order)];
  if (fixed) {
    const command = patch.business, moved = patch.entityOrders?.[0], handed = action === 'transfer' ? (patch[key as 'treasury'] as { counterparty?: string } | undefined) : command?.action === 'convert' ? command : undefined;
    const cents = command?.action === 'offer' ? command.askingCents : (moved?.amount ?? 0);
    const says = fixed
      .replace('{amount}', formatMoneyFull(cents / 100, { cents: false }))
      .replace('{share}', formatPercent(command?.action === 'offer' ? command.share : 0, { kind: 'ratio', decimals: 0 }))
      .replace('{counterparty}', handed?.counterparty?.replace(/^[a-z].*$/, companyName) ?? 'an outside company');
    return { about, says };
  }
  // A line's own order says what it asks. A desk's standing terms are in it as they stand, whatever else was signed.
  const asked = key === 'service' ? patch.service?.lines[0] : patch[key];
  const parts = Object.keys(asked ?? {}).flatMap((part) => words.parts[part] ?? []);
  const says = joined([...new Set(parts)]);
  return { about, says: says ? `${says.replace(/^./, (first) => first.toUpperCase())}.` : 'An order of its own.' };
}

/** What taking it back does, in a sentence or two. */
export const withdrawalText = (order: SignedOrder): string => {
  const kind = kindOf(order);
  const goes = words.goes[kind] ?? words.goes[order.key];
  return goes ? `${goes} ${words.rest}` : words.rest;
};
