/**
 * Money raised in Treasury (08 §6): certificates sold through brokers and rate boards, the bid for
 * local governments' deposits, and the reciprocal network. The settings and the certificates
 * ordered are the player's own in every control mode; while funding is not run by hand its rule
 * adds to them what keeps the bank inside the board's limits (26 §2): certificates sold, the
 * network, and the bid while loans have outgrown funding.
 */
import { decideFunding, decideWholesale } from '../../agents/assemble';
import { defaultWholesaleSettings, type DepositOrder, type WholesaleSettings } from '../../bank/wholesale';
import type { ControlSet } from './types';

export interface WholesaleControlSettings {
  wholesale: WholesaleSettings;
  /** Certificates to sell in the coming month; cleared when it resolves. */
  depositOrders: DepositOrder[];
}

export interface WholesaleDecisions {
  readonly wholesale: Readonly<WholesaleSettings>;
  readonly depositOrders: readonly DepositOrder[];
  /** Certificates the funding rule sells this month. */
  readonly ruledDepositOrders: readonly DepositOrder[];
}

export interface WholesalePatch {
  /** Only what is named changes. */
  readonly wholesale?: {
    readonly certificates?: Readonly<Record<string, { readonly termMonths?: number; readonly renew?: boolean }>>;
    readonly publicFunds?: { readonly bid?: boolean; readonly spread?: number };
    readonly reciprocal?: boolean;
  };
  /** Replaces the certificates queued to be sold in the coming month: a product by id, and cents. */
  readonly depositOrders?: readonly DepositOrder[];
}

export const wholesaleControls: ControlSet<WholesaleControlSettings, WholesaleDecisions> = {
  defaults: (catalog) => ({ wholesale: defaultWholesaleSettings(catalog), depositOrders: [] }),
  queued: ['depositOrders'],
  patch({ catalog, patch, next, standing, issues, inRange, whole }) {
    const certificate = (id: string) => catalog.certificates.find((entry) => entry.terms.product === id);
    /** Brokered deposits are for a bank with the capital for them (12 CFR 337.6). */
    const barred = (id: string): boolean => catalog.deposits[certificate(id)?.product ?? -1]?.source === 'brokered' && standing !== undefined && !standing.brokeredAllowed;
    const asked = patch.wholesale;
    if (asked) {
      const settings = next.wholesale;
      for (const [id, change] of Object.entries(asked.certificates ?? {})) {
        const entry = certificate(id);
        const setting = settings.certificates[id];
        const control = `wholesale.certificates.${id}`;
        if (!entry || !setting || change === null || typeof change !== 'object') {
          issues.push({ control, code: 'unknown' });
          continue;
        }
        if (change.termMonths !== undefined && whole(`${control}.termMonths`, change.termMonths, entry.terms.shortestMonths, catalog.deposits[entry.product]?.termMonths ?? entry.terms.standardMonths)) setting.termMonths = change.termMonths;
        if (change.renew !== undefined) {
          if (typeof change.renew !== 'boolean') issues.push({ control: `${control}.renew`, code: 'unknown' });
          else if (change.renew && barred(id)) issues.push({ control: `${control}.renew`, code: 'undercapitalized' });
          else setting.renew = change.renew;
        }
      }
      if (asked.publicFunds) {
        const range = catalog.config.wholesale.publicFunds.spreadRange;
        if (asked.publicFunds.bid !== undefined) {
          if (typeof asked.publicFunds.bid !== 'boolean') issues.push({ control: 'wholesale.publicFunds.bid', code: 'unknown' });
          else if (asked.publicFunds.bid && catalog.publicFunds < 0) issues.push({ control: 'wholesale.publicFunds.bid', code: 'notAllowed' });
          else settings.publicFunds.bid = asked.publicFunds.bid;
        }
        if (asked.publicFunds.spread !== undefined && inRange('wholesale.publicFunds.spread', asked.publicFunds.spread, range.lowest, range.highest)) settings.publicFunds.spread = asked.publicFunds.spread;
      }
      if (asked.reciprocal !== undefined) {
        if (typeof asked.reciprocal !== 'boolean') issues.push({ control: 'wholesale.reciprocal', code: 'unknown' });
        else if (asked.reciprocal && catalog.reciprocal < 0) issues.push({ control: 'wholesale.reciprocal', code: 'notAllowed' });
        // A network takes a bank that is well capitalized.
        else if (asked.reciprocal && standing !== undefined && !standing.wellCapitalized) issues.push({ control: 'wholesale.reciprocal', code: 'undercapitalized' });
        else settings.reciprocal = asked.reciprocal;
      }
    }
    if (patch.depositOrders) {
      next.depositOrders = [];
      patch.depositOrders.forEach((order, i) => {
        const control = `depositOrders.${i}`;
        if (order === null || typeof order !== 'object' || !certificate(order.product)) issues.push({ control, code: 'unknown' });
        else if (barred(order.product)) issues.push({ control, code: 'undercapitalized' });
        else if (whole(`${control}.amount`, order.amount, 1, Number.MAX_SAFE_INTEGER)) next.depositOrders.push({ product: order.product, amount: order.amount });
      });
    }
  },
  decide: ({ catalog, settings, funding, ratio }) => {
    const mode = settings.modes.funding;
    const raised = decideWholesale(catalog, mode, settings, decideFunding(catalog, mode, settings, funding), ratio);
    return { wholesale: raised.wholesale, depositOrders: settings.depositOrders.map((order) => ({ ...order })), ruledDepositOrders: raised.orders };
  },
  changes({ catalog, previous, next, digest, funding, setting, changes }) {
    const { month } = next;
    const was = previous.wholesale;
    const now = next.wholesale;
    const calls = digest?.fundingCalls;
    // Each is the player's own, but for what the funding rule called for this month.
    const own = (control: string, from: number | boolean, to: number | boolean, unit: 'rate' | 'months' | 'flag') => {
      if (from !== to) changes.push({ month, area: 'funding', mode: 'manual', kind: 'setting', control, from, to, unit });
    };
    for (const { terms, product } of catalog.certificates) {
      const before = was.certificates[terms.product];
      const after = now.certificates[terms.product];
      if (!before || !after) continue;
      own(`certificates.renew.${terms.product}`, before.renew, after.renew, 'flag');
      // The term is the rule's doing in a month it sells certificates of its own, or has just done.
      const ruled = catalog.certificates[catalog.brokeredCertificate]?.product === product && (previous.ruledDepositOrders.length > 0 || next.ruledDepositOrders.length > 0);
      if (ruled) setting('funding', `certificates.termMonths.${terms.product}`, before.termMonths, after.termMonths, 'months', next.ruledFundingReason ?? undefined);
      else own(`certificates.termMonths.${terms.product}`, before.termMonths, after.termMonths, 'months');
    }
    // The bid follows the band where the rule bids; the network is joined by the rule where it called for it.
    const bids = digest?.fundingBand !== undefined && next.modes.funding !== 'manual';
    if (bids) setting('funding', 'publicFunds.bid', was.publicFunds.bid, now.publicFunds.bid, 'flag', funding(digest.fundingBand as NonNullable<typeof digest.fundingBand>));
    else own('publicFunds.bid', was.publicFunds.bid, now.publicFunds.bid, 'flag');
    if (was.publicFunds.bid && now.publicFunds.bid) own('publicFunds.spread', was.publicFunds.spread, now.publicFunds.spread, 'rate');
    if (calls?.network) setting('funding', 'reciprocal', was.reciprocal, now.reciprocal, 'flag', next.ruledFundingReason ?? undefined);
    else own('reciprocal', was.reciprocal, now.reciprocal, 'flag');
  },
  // What the rule began stays begun: the network, and the bid until the rule or the player stops it.
  locked(settings, decided) {
    if (decided.modes.funding === 'manual') return;
    settings.wholesale.reciprocal = decided.wholesale.reciprocal;
    settings.wholesale.publicFunds.bid = decided.wholesale.publicFunds.bid;
  },
};
