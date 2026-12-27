/** What the screen of the broker-dealer says of its net capital, its clients' money and the accounts brought over (`ui/families/wealth.json`; Stage 35, E8). Pure, so that each is tested. */
import { wealthUi } from '@denovo/config';
import type { DealerView, DeliveryView, MonthAhead, MonthRef } from '@denovo/sim';
import { companyName } from '@denovo/config';
import { monthNameAt, share } from '../../../figures';
import { dollars } from '../words';
import { clientsText, short } from './clients-words';

const { dealer: words, delivery } = wealthUi;
export interface CapitalRow {
  readonly name: string;
  readonly amount: string;
  readonly sum: boolean;
  readonly bad: boolean;
}
/** From the company's equity to what is left over the least it must keep. */
export const capitalRows = ({ equity, deductions, net, required, excess }: NonNullable<DealerView['capital']>): CapitalRow[] => [
  { name: words.equity, amount: short(equity), sum: false, bad: false }, { name: words.deductions, amount: short(-deductions || 0), sum: false, bad: false }, { name: words.net, amount: short(net), sum: true, bad: false },
  { name: words.required, amount: short(-required), sum: false, bad: false }, { name: words.excess, amount: short(excess), sum: true, bad: excess < 0 },
];
export const standingText = ({ excess }: NonNullable<DealerView['capital']>): string => words[excess < 0 ? 'poor' : 'good'];
export const memberText = (membership: DealerView['membership'], now: MonthRef): string | null => (membership?.granted ? words.member.replace('{month}', monthNameAt(now, membership.due)) : null);
/** Clients' money apart from its own, what it lent them, and what it lost on that. */
export function flowTexts({ flows, clearing }: Pick<DealerView, 'flows' | 'clearing'>): string[] {
  if (!flows) return [];
  const { segregated, custody, pending, draw, repaid, interest, charged } = flows;
  return [
    words.apart.replace('{cash}', short(segregated)).replace('{custody}', short(custody)).replace('{pending}', short(pending)).replace('{firm}', clearing),
    ...(draw || repaid || interest ? [words.lent.replace('{draw}', short(draw)).replace('{repaid}', short(repaid)).replace('{interest}', dollars(interest))] : []),
    ...(charged ? [words.lost.replace('{charged}', dollars(charged))] : []),
  ];
}

const fill = (text: string, month: string) => text.replace('{month}', month);
/** Why the accounts cannot be ordered over; null where they can. */
export const deliveryBar = ({ bar }: DeliveryView): string | null => (bar === null ? null : delivery.bars[bar]);
/** Who would come, and what is usual, a sentence each. */
export function deliveryTexts({ source }: DeliveryView): string[] {
  if (!source) return [];
  const { consent, portable, disputed } = delivery.part;
  return [
    delivery.from.replace('{provider}', companyName(source.provider)).replace('{clients}', clientsText(source.clients)).replace('{assets}', short(source.assets)),
    delivery.usual.replace('{consent}', share(consent)).replace('{portable}', share(portable)).replace('{disputed}', share(disputed)), delivery.states,
  ];
}
/** What the coming month would make of the order, as `monthAhead` plays it, with what stops it where nobody would come. */
export function comesText(ahead: MonthAhead | null, stop: DeliveryView['stop'], now: MonthRef): { readonly says: string; readonly comes: boolean } | null {
  const h = ahead?.month?.service, month = monthNameAt(now, now.period);
  if (!h || h.month !== now.period) return null;
  if (h.movement) return { says: fill(delivery.comes, month).replace('{assets}', short(h.movement.small + h.movement.large)), comes: true };
  // What else would keep them away is said at once, and not found out a month later.
  const full = h.policy.growth === 0 ? 'closed' as const : 'room' as const;
  return { says: `${fill(delivery.stops[stop ?? full], month)}${stop === 'trades' && h.room <= 0 ? ` ${delivery.beside[full]}` : ''}`, comes: false };
}
/** The order: how many agree, can move and are held back is what is usual. */
export const deliveryOrder = ({ source }: DeliveryView) => source && ({ source: source.id, provider: source.provider, ...delivery.part, authorized: true, release: true, accepted: true } as const);
