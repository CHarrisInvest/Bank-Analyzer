/** 06 §1. One register per lending bank. Amounts are gross, before consolidation. */
import { groupConfig } from '@denovo/config';
import { cents } from '../core/money';

const rules = groupConfig.supervision;
export interface Covered {
  affiliate: number;
  amount: number;
  kind: 'credit' | 'guarantee' | 'purchase' | 'securities' | 'derivative';
  marketTerms: boolean;
  lowQuality: boolean;
  /** Net realizable value after prior liens. Affiliate-issued paper is ineligible. */
  security?: { type: keyof typeof rules.collateral; value: number; perfected: boolean; affiliateIssued: boolean };
}

export function affiliateRoom(capital: number, register: readonly Covered[], affiliate: number) {
  const base = Math.max(0, cents(capital));
  const single = Math.floor(base * rules.single);
  const aggregate = Math.floor(base * rules.aggregate);
  let used = 0;
  let all = 0;
  for (const item of register) {
    if (item.amount <= 0 || !Number.isSafeInteger(item.affiliate) || item.affiliate <= 0) throw new Error('Invalid exposure');
    all = cents(all + item.amount);
    if (item.affiliate === affiliate) used += item.amount;
  }
  return { affiliate, single, aggregate, used, all, remaining: Math.max(0, Math.min(single - used, aggregate - all)),
    breach: used > single || all > aggregate };
}

/** Agency remittances, equity pickup and paid-in capital never enter this
 * register. No caller-supplied exemption or netting against a parent balance. */
export function checkCovered(capital: number, register: readonly Covered[], item: Covered) {
  if (item.marketTerms !== true || item.lowQuality !== false) throw new Error('Unsafe affiliate terms');
  if (!['credit','guarantee','purchase','securities','derivative'].includes(item.kind)) throw new Error('Unknown exposure');
  const room = affiliateRoom(capital, [...register, item], item.affiliate);
  if (room.breach) throw new Error('Regulation W limit exceeded');
  if (item.kind === 'credit' || item.kind === 'guarantee') {
    const s = item.security;
    if (!s || !s.perfected || s.affiliateIssued !== false || !Object.hasOwn(rules.collateral, s.type) ||
      cents(s.value) < Math.ceil(item.amount * Math.round(rules.collateral[s.type] * 100) / 100))
      throw new Error('Insufficient eligible collateral');
  }
  return room;
}
