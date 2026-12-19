/** Selling loans (07 §11): the share of each mortgage product made to be sold, the share of those sold forward as they are made, sales out of the portfolio, and the rule mortgage sales are run by. */
import { decideForwardShare, decideMortgageShare } from '../../agents/assemble';
import { MORTGAGE_TRIGGER } from '../../agents/credit-policy';
import type { PoolSale } from '../../bank/loan-book';
import type { ChangeReason } from '../state';
import type { ControlSet } from './types';

/** By loan product: the share of the month's new mortgages of the product that is made for sale, 0 to 1. */
export interface LoanSaleSettings {
  readonly mortgageShare: number[];
}

export interface MortgagePolicy {
  holdCap: number;
  sellWhenFundingShort: boolean;
}

export interface SaleSettings {
  loanSales: LoanSaleSettings;
  /** Sales out of the portfolio in the coming month; cleared when it resolves. */
  poolSales: PoolSale[];
  /** Policy mode: the rule by which saleable mortgages are all made to be sold. */
  mortgagePolicy: MortgagePolicy;
  /** The share of the mortgages made for sale that is sold forward on the day they are made, 0 to 1 (07 §16): the player's own, by hand and in Policy; a department head sells the house's share. */
  mortgageForwardShare: number;
}

export interface SaleDecisions {
  readonly loanSales: LoanSaleSettings;
  readonly poolSales: readonly PoolSale[];
  readonly mortgageForwardShare: number;
}

export interface SalePatch {
  /** By loan product id, the share of its new mortgages made for sale. */
  readonly loanSales?: { readonly mortgageShare?: Readonly<Record<string, number>> };
  /** Replaces the sales from the portfolio queued for the coming month: the loan product by id, the share of its paying loans or of its loans in default, and which. */
  readonly poolSales?: readonly { readonly product: string; readonly share: number; readonly kind: 'paying' | 'defaulted' }[];
  /** The rule for selling mortgages. */
  readonly mortgagePolicy?: { readonly holdCap?: number; readonly sellWhenFundingShort?: boolean };
  /** The share of the mortgages made for sale that is sold forward. */
  readonly mortgageForwardShare?: number;
}

export const saleControls: ControlSet<SaleSettings, SaleDecisions> = {
  defaults: (catalog) => ({
    // A bank opens keeping every loan it makes.
    loanSales: { mortgageShare: new Array<number>(catalog.loans.length).fill(0) },
    poolSales: [],
    // The rule starts from what a department head would do.
    mortgagePolicy: { holdCap: catalog.config.policies.mortgageSales.house.holdCap, sellWhenFundingShort: catalog.config.policies.mortgageSales.house.sellWhenFundingShort },
    mortgageForwardShare: catalog.config.policies.mortgageSales.house.forwardShare,
  }),
  queued: ['poolSales'],
  patch({ catalog, patch, next, issues, inRange }) {
    for (const [id, share] of Object.entries(patch.loanSales?.mortgageShare ?? {})) {
      const i = catalog.loans.findIndex((p) => p.id === id);
      const control = `loanSales.mortgageShare.${id}`;
      if (i < 0) issues.push({ control, code: 'unknown' });
      // Only the mortgages buyers take can be made for sale.
      else if (!catalog.loanSale[i]) issues.push({ control, code: 'notAllowed' });
      else if (inRange(control, share, 0, 1)) next.loanSales.mortgageShare[i] = share;
    }
    if (patch.poolSales) {
      next.poolSales = [];
      patch.poolSales.forEach((entry, n) => {
        const i = catalog.loans.findIndex((p) => p.id === entry.product);
        const control = `poolSales.${n}`;
        if (i < 0 || (entry.kind !== 'paying' && entry.kind !== 'defaulted')) issues.push({ control, code: 'unknown' });
        else if (entry.product==='securities_based'||entry.product.startsWith('credit_card_')) issues.push({control,code:'notAllowed'});
        else if (!inRange(`${control}.share`, entry.share, 0, 1)) return;
        // One sale of each kind for a product: a later one replaces an earlier.
        else if (entry.share > 0) next.poolSales = [...next.poolSales.filter((sale) => sale.product !== i || sale.kind !== entry.kind), { product: i, share: entry.share, kind: entry.kind }];
      });
    }
    if (patch.mortgagePolicy) {
      if (patch.mortgagePolicy.holdCap !== undefined && inRange('mortgagePolicy.holdCap', patch.mortgagePolicy.holdCap, 0, 1)) next.mortgagePolicy.holdCap = patch.mortgagePolicy.holdCap;
      if (patch.mortgagePolicy.sellWhenFundingShort !== undefined) next.mortgagePolicy.sellWhenFundingShort = patch.mortgagePolicy.sellWhenFundingShort === true;
    }
    if (patch.mortgageForwardShare !== undefined && inRange('mortgageForwardShare', patch.mortgageForwardShare, 0, 1)) next.mortgageForwardShare = patch.mortgageForwardShare;
  },
  decide: ({ catalog, settings, automation }) => ({
    loanSales: { mortgageShare: decideMortgageShare(catalog, settings.modes.mortgageSales, settings, automation.mortgageTrigger) },
    // Sales out of the portfolio are the player's own in every mode (26 §4: commitments a department head may recommend and never make).
    poolSales: settings.poolSales.map((sale) => ({ ...sale })),
    mortgageForwardShare: decideForwardShare(catalog, settings.modes.mortgageSales, settings),
  }),
  // Mortgages made to be sold: the rule's doing where what it turns on changed.
  changes({ catalog, previous, next, digest, changes, funding, handed }) {
    const { month, modes } = next;
    const trigger = digest ? [digest.before.mortgageTrigger, digest.after.mortgageTrigger] : [0, 0];
    catalog.loans.forEach((p, i) => {
      if (!catalog.loanSale[i]) return;
      const was = previous.loanSales.mortgageShare[i] as number;
      const now = next.loanSales.mortgageShare[i] as number;
      if (was === now) return;
      const control = `loanSales.mortgageShare.${p.id}`;
      if (digest && modes.mortgageSales !== 'manual' && trigger[0] !== trigger[1]) {
        const held = digest.signals?.mortgagesHeld ?? 0;
        const reason: ChangeReason = trigger[1] === MORTGAGE_TRIGGER.fundingShort ? funding(digest.mortgageBand ?? digest.loanBand) : { code: trigger[1] === MORTGAGE_TRIGGER.overCap ? 'mortgagesOverCap' : 'mortgagesUnderCap', value: held, limit: digest.mortgageCap ?? 1 };
        changes.push({ month, area: 'mortgageSales', mode: modes.mortgageSales, kind: 'setting', control, from: was, to: now, unit: 'share', reason });
      } else handed('mortgageSales', control, was, now, 'share');
    });
    // The share sold forward is the house's under a department head, from the month it takes charge; otherwise the player's own.
    handed('mortgageSales', 'loanSales.forwardShare', previous.mortgageForwardShare, next.mortgageForwardShare, 'share');
  },
  takeBack({ catalog, patch, settings, last, taken }) {
    if (!taken('mortgageSales')) return;
    if (patch.mortgageForwardShare === undefined) settings.mortgageForwardShare = last.mortgageForwardShare;
    catalog.loans.forEach((product, i) => {
      if (patch.loanSales?.mortgageShare?.[product.id] === undefined) settings.loanSales.mortgageShare[i] = last.loanSales.mortgageShare[i] as number;
    });
  },
};
