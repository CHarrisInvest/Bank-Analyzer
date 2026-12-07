/** Deposits: the products the bank offers, the rate offered on each, and what the policy adds to the market's. */
import { decideDepositRates } from '../../agents/assemble';
import { plainDepositTerms, type DepositTerms } from '../../bank/deposit-pricing';
import { roundHalfAway } from '../../core/money';
import type { ChangeReason } from '../state';
import type { ControlSet } from './types';

export interface DepositSettings {
  /** Rate offered on each deposit product: the player's own in Manual, the last rate set for them otherwise. */
  depositRates: number[];
  /** Policy mode: deposit rates relative to the market median, decimal. */
  depositOffsetVsMarket: number;
  /** Which deposit products the bank offers, by product position: those its business model opened with, and what the player has added or dropped since. */
  depositOffered: boolean[];
  /** Pricing beyond one rate for each product (08 §3.1): balance tiers, rates for new money, the special, a relationship rate, exception pricing. */
  depositTerms: DepositTerms;
}

export interface DepositDecisions {
  readonly depositRates: readonly number[];
  readonly depositOffered: readonly boolean[];
  readonly depositTerms: Readonly<DepositTerms>;
}

export interface DepositPatch {
  readonly depositRates?: Readonly<Record<string, number>>;
  readonly depositOffsetVsMarket?: number;
  /** Deposit products to offer from the coming month (true) or to stop offering (false), by product id. */
  readonly depositOffered?: Readonly<Record<string, boolean>>;
  /** Only what is named changes. A tier's spread is over (or under) its product's rate; a promotion or the special set to null is withdrawn. */
  readonly depositTerms?: {
    readonly tierSpreads?: Readonly<Record<string, readonly number[]>>;
    readonly promotions?: Readonly<Record<string, { readonly add: number; readonly months: number } | null>>;
    readonly special?: { readonly termMonths: number; readonly rate: number } | null;
    readonly relationshipBonus?: number;
    readonly exceptionPricing?: boolean;
  };
}

export const depositControls: ControlSet<DepositSettings, DepositDecisions> = {
  defaults: (catalog, { startingDepositRates, model }) => ({
    depositRates: [...startingDepositRates],
    depositOffsetVsMarket: catalog.config.player.depositOffsetVsMarket,
    // Without a business model, every product a new bank can open with.
    depositOffered: model ? [...catalog.models[model].deposits] : [...catalog.depositOpening],
    depositTerms: plainDepositTerms(catalog),
  }),
  patch({ catalog, patch, next, issues, inRange, whole }) {
    for (const [id, offer] of Object.entries(patch.depositOffered ?? {})) {
      const i = catalog.deposits.findIndex((p) => p.id === id);
      const control = `depositOffered.${id}`;
      if (i < 0 || typeof offer !== 'boolean') issues.push({ control, code: 'unknown' });
      // A product raised through Treasury or opened with a business line is not added here.
      else if (offer && !catalog.depositOfferable[i]) issues.push({ control, code: 'notAllowed' });
      else {
        // Stopping is at once: no new money, certificates are paid out as they come due, and the accounts there are stay until their owners leave.
        next.depositOffered[i] = offer;
        if (!offer) next.takenOver.deposits[i] = false;
      }
    }
    for (const [id, rate] of Object.entries(patch.depositRates ?? {})) {
      const i = catalog.deposits.findIndex((p) => p.id === id);
      const control = `depositRates.${id}`;
      if (i < 0) issues.push({ control, code: 'unknown' });
      else if (catalog.deposits[i]?.type === 'nib' || !next.depositOffered[i]) issues.push({ control, code: 'notAllowed' });
      else if (inRange(control, rate, 0, catalog.config.player.maxDepositRate)) next.depositRates[i] = rate;
    }
    const asked = patch.depositTerms;
    if (asked) {
      const behavior = catalog.config.depositBehavior;
      const terms = next.depositTerms;
      const at = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
      for (const [id, spreads] of Object.entries(asked.tierSpreads ?? {})) {
        const i = at(id);
        const control = `depositTerms.tierSpreads.${id}`;
        if (i < 0 || !Array.isArray(spreads)) issues.push({ control, code: 'unknown' });
        else if ((catalog.depositTiers[i] as number) === 0 || spreads.length !== catalog.depositTiers[i] || !next.depositOffered[i]) issues.push({ control, code: 'notAllowed' });
        else if (spreads.every((spread, t) => inRange(`${control}.${t}`, spread as number, -behavior.tiers.mostSpread, behavior.tiers.mostSpread))) terms.tierSpreads[i] = [...(spreads as number[])];
      }
      for (const [id, promotion] of Object.entries(asked.promotions ?? {})) {
        const i = at(id);
        const control = `depositTerms.promotions.${id}`;
        const product = catalog.deposits[i];
        if (!product) issues.push({ control, code: 'unknown' });
        else if (promotion === null) {
          terms.promoAdd[i] = 0;
          terms.promoMonths[i] = 0;
        }
        // A rate for new money is for accounts without a term that pay interest; a certificate has its special.
        else if (product.type === 'nib' || product.type === 'time' || !next.depositOffered[i]) issues.push({ control, code: 'notAllowed' });
        else if (inRange(`${control}.add`, promotion.add, 0, behavior.promotion.mostAdd) && whole(`${control}.months`, promotion.months, 1, behavior.promotion.mostMonths)) {
          terms.promoAdd[i] = promotion.add;
          terms.promoMonths[i] = promotion.add > 0 ? promotion.months : 0;
        }
      }
      if (asked.special !== undefined) {
        const product = catalog.deposits[catalog.depositSpecial];
        if (asked.special === null) terms.special = null;
        else if (!product) issues.push({ control: 'depositTerms.special', code: 'notAllowed' });
        else if (whole('depositTerms.special.termMonths', asked.special.termMonths, behavior.special.shortestMonths, product.termMonths ?? 1) && inRange('depositTerms.special.rate', asked.special.rate, 0, catalog.config.player.maxDepositRate)) terms.special = { termMonths: asked.special.termMonths, rate: asked.special.rate };
      }
      if (asked.relationshipBonus !== undefined && inRange('depositTerms.relationshipBonus', asked.relationshipBonus, 0, behavior.relationship.mostBonus)) terms.relationshipBonus = asked.relationshipBonus;
      if (asked.exceptionPricing !== undefined) {
        if (typeof asked.exceptionPricing !== 'boolean') issues.push({ control: 'depositTerms.exceptionPricing', code: 'unknown' });
        else terms.exceptionPricing = asked.exceptionPricing;
      }
    }
    if (patch.depositOffsetVsMarket !== undefined && inRange('depositOffsetVsMarket', patch.depositOffsetVsMarket, -0.05, 0.05)) next.depositOffsetVsMarket = patch.depositOffsetVsMarket;
  },
  decide: ({ catalog, settings, rates, survey, automation }) => {
    // A department head keeps to one rate for each product; a policy keeps the pricing the player set beside it.
    const terms = settings.modes.depositPricing === 'delegated' ? plainDepositTerms(catalog) : structuredClone(settings.depositTerms);
    const depositRates = decideDepositRates(catalog, settings.modes.depositPricing, settings, rates, survey, automation.depositPremium);
    const depositOffered = [...settings.depositOffered];
    // The special is on offer while one is set, at its own rate.
    if (catalog.depositSpecial >= 0) {
      depositOffered[catalog.depositSpecial] = terms.special !== null;
      if (terms.special) depositRates[catalog.depositSpecial] = terms.special.rate;
    }
    return { depositRates, depositOffered, depositTerms: terms };
  },
  changes({ catalog, previous, next, digest, changes, funding, setting }) {
    const { month, modes } = next;
    // Pricing beyond the rates: whoever runs the area set it.
    const was = previous.depositTerms;
    const now = next.depositTerms;
    catalog.deposits.forEach((p, i) => {
      (now.tierSpreads[i] ?? []).forEach((spread, t) => setting('depositPricing', `depositTier.${p.id}.${t}`, was.tierSpreads[i]?.[t] ?? 0, spread, 'rate'));
      setting('depositPricing', `depositPromotion.${p.id}`, was.promoAdd[i] ?? 0, now.promoAdd[i] ?? 0, 'rate');
      if ((now.promoAdd[i] ?? 0) > 0 && (was.promoAdd[i] ?? 0) > 0) setting('depositPricing', `depositPromotion.${p.id}.months`, was.promoMonths[i] ?? 0, now.promoMonths[i] ?? 0, 'months');
    });
    setting('depositPricing', 'depositSpecial', was.special !== null, now.special !== null, 'flag');
    if (was.special && now.special) {
      setting('depositPricing', 'depositSpecial.rate', was.special.rate, now.special.rate, 'rate');
      setting('depositPricing', 'depositSpecial.termMonths', was.special.termMonths, now.special.termMonths, 'months');
    }
    setting('depositPricing', 'relationshipRate', was.relationshipBonus, now.relationshipBonus, 'rate');
    setting('depositPricing', 'exceptionPricing', was.exceptionPricing, now.exceptionPricing, 'flag');
    // Products added and dropped are the player's own doing in every mode.
    catalog.deposits.forEach((p, i) => {
      const offered = next.depositOffered[i] === true;
      if (i !== catalog.depositSpecial && (previous.depositOffered[i] === true) !== offered) changes.push({ month, area: 'depositPricing', mode: 'manual', kind: 'action', control: `product.${offered ? 'opened' : 'stopped'}.${p.id}`, to: offered, unit: 'flag' });
    });
    catalog.deposits.forEach((p, i) => {
      const from = previous.depositRates[i] as number;
      const to = next.depositRates[i] as number;
      // The rate of a product the bank does not offer is nobody's decision.
      if (from === to || !next.depositOffered[i] || i === catalog.depositSpecial) return;
      const control = `depositRate.${p.id}`;
      if (!digest || modes.depositPricing === 'manual' || digest.takenOver.deposits[i]) {
        changes.push({ month, area: 'depositPricing', mode: 'manual', kind: 'setting', control, from, to, unit: 'rate' });
        return;
      }
      // The rate moved with the market, or with the bank's own need for funding, whichever moved it more.
      const premium = digest.after.depositPremium - digest.before.depositPremium;
      const reason: ChangeReason = Math.abs(premium) > Math.abs(to - from - premium) ? funding(digest.depositBand) : { code: 'followedMarket' };
      changes.push({ month, area: 'depositPricing', mode: modes.depositPricing, kind: 'setting', control, from, to, unit: 'rate', reason, effect: { kind: 'annualInterestCost', amount: roundHalfAway((to - from) * (digest.depositBalances[i] as number)) } });
    });
  },
  // Settings follow what was decided, so an area switched back to Manual starts from here.
  locked(settings, decided) {
    settings.depositRates = [...decided.depositRates];
  },
  // Taken back from a department head, pricing starts from the one rate for each product it kept.
  takeBack({ patch, before, settings, last, taken }) {
    if (taken('depositPricing') && before.modes.depositPricing === 'delegated' && patch.depositTerms === undefined) settings.depositTerms = structuredClone(last.depositTerms);
  },
};
