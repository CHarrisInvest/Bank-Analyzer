/** Securities: the rule spare cash is invested by, and trades queued for the coming month. */
import { decideAutoInvest } from '../../agents/assemble';
import type { SecurityDesignation } from '../../bank/catalog';
import { defaultSecuritiesPolicy, type SecuritiesPolicy } from './house';
import type { ControlSet } from './types';

/** A one-off securities trade for the coming month. Amounts in cents. */
export type SecurityOrder =
  | { readonly kind: 'buy'; readonly classIndex: number; readonly designation: SecurityDesignation; readonly maturityMonths: number; readonly amount: number }
  | { readonly kind: 'sell'; readonly classIndex: number; readonly share: number };

export interface SecuritiesSettings {
  securitiesPolicy: SecuritiesPolicy;
  /** Trades queued for the coming month; cleared when it resolves. */
  orders: SecurityOrder[];
}

export interface SecuritiesDecisions {
  readonly orders: readonly SecurityOrder[];
  /** Null when spare cash is left where it is. */
  readonly autoInvest: SecuritiesPolicy | null;
  /** The share of assets kept in cash before any is spare: the player's own, the house's under a department head. What spare cash does when it is not invested by the rule above is a setting of funding. */
  readonly cashTargetShareOfAssets: number;
}

export interface SecuritiesPatch {
  readonly securitiesPolicy?: Partial<Omit<SecuritiesPolicy, 'classIndex'>> & { readonly classId?: string };
  /** Replaces the queued trades. */
  readonly orders?: readonly SecurityOrder[];
}

export const securitiesControls: ControlSet<SecuritiesSettings, SecuritiesDecisions> = {
  defaults: (catalog) => ({ securitiesPolicy: defaultSecuritiesPolicy(catalog), orders: [] }),
  queued: ['orders'],
  patch({ catalog, patch, next, issues, inRange, whole }) {
    const maturity = (control: string, classIndex: number, months: number): boolean => {
      const c = catalog.securities[classIndex];
      if (!c) {
        issues.push({ control, code: 'unknown' });
        return false;
      }
      return whole(control, months, c.minMaturityMonths, c.maxMaturityMonths);
    };
    if (patch.securitiesPolicy) {
      const p = patch.securitiesPolicy;
      const policy = next.securitiesPolicy;
      if (p.classId !== undefined) {
        const i = catalog.securities.findIndex((c) => c.id === p.classId);
        if (i < 0) issues.push({ control: 'securitiesPolicy.classId', code: 'unknown' });
        else policy.classIndex = i;
      }
      if (p.maturityMonths !== undefined) policy.maturityMonths = p.maturityMonths;
      if (p.designation !== undefined) policy.designation = p.designation;
      if (p.targetCashShareOfAssets !== undefined && inRange('securitiesPolicy.targetCashShareOfAssets', p.targetCashShareOfAssets, 0, 1)) policy.targetCashShareOfAssets = p.targetCashShareOfAssets;
      maturity('securitiesPolicy.maturityMonths', policy.classIndex, policy.maturityMonths);
      if (policy.designation !== 'afs' && policy.designation !== 'htm') issues.push({ control: 'securitiesPolicy.designation', code: 'unknown' });
    }
    if (patch.orders) {
      next.orders = [];
      patch.orders.forEach((order, i) => {
        const control = `orders.${i}`;
        if (order.kind === 'buy') {
          const okMaturity = maturity(`${control}.maturityMonths`, order.classIndex, order.maturityMonths);
          const okAmount = whole(`${control}.amount`, order.amount, 1, Number.MAX_SAFE_INTEGER);
          const okDesignation = order.designation === 'afs' || order.designation === 'htm';
          if (!okDesignation) issues.push({ control: `${control}.designation`, code: 'unknown' });
          if (okMaturity && okAmount && okDesignation) next.orders.push({ kind: 'buy', classIndex: order.classIndex, designation: order.designation, maturityMonths: order.maturityMonths, amount: order.amount });
        } else if (order.kind === 'sell') {
          if (!catalog.securities[order.classIndex]) issues.push({ control: `${control}.classIndex`, code: 'unknown' });
          else if (inRange(`${control}.share`, order.share, 0, 1)) next.orders.push({ kind: 'sell', classIndex: order.classIndex, share: order.share });
        } else {
          issues.push({ control, code: 'unknown' });
        }
      });
    }
  },
  decide: ({ catalog, settings }) => ({
    orders: settings.orders.map((o) => ({ ...o })),
    autoInvest: decideAutoInvest(catalog, settings.modes.securities, settings),
    cashTargetShareOfAssets: (settings.modes.securities === 'delegated' ? defaultSecuritiesPolicy(catalog) : settings.securitiesPolicy).targetCashShareOfAssets,
  }),
  changes({ catalog, previous, next, setting }) {
    const was = previous.autoInvest;
    const now = next.autoInvest;
    setting('securities', 'autoInvest', was !== null, now !== null, 'flag');
    if (was && now) {
      setting('securities', 'autoInvest.targetCashShareOfAssets', was.targetCashShareOfAssets, now.targetCashShareOfAssets, 'share');
      setting('securities', 'autoInvest.class', catalog.securities[was.classIndex]?.id ?? '', catalog.securities[now.classIndex]?.id ?? '', 'text');
      setting('securities', 'autoInvest.maturityMonths', was.maturityMonths, now.maturityMonths, 'months');
      setting('securities', 'autoInvest.designation', was.designation, now.designation, 'text');
    }
    // With no rule investing it, the target is still what cash is kept before any is lent overnight or put into bills.
    if (!was && !now) setting('securities', 'cashTargetShareOfAssets', previous.cashTargetShareOfAssets, next.cashTargetShareOfAssets, 'share');
  },
};
