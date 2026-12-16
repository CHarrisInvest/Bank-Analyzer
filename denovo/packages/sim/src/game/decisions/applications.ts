/**
 * Applications filed beside those that come with a decision of their own (an approval to lend
 * under a guarantee, an office, membership of the Home Loan Bank): the FDIC's waiver to take
 * brokered deposits while adequately capitalized, a conversion to another charter, and an amended
 * de novo business plan for the regulator's non-objection (10 §5, §7). Each is the player's own in
 * every mode: a charter change and a response to regulators are never automated (26 §4).
 */
import { CHARTERS, type Charter } from '@denovo/config';
import type { PlanAsk } from '../applications';
import type { ControlSet } from './types';

/** An application to file in the coming month. */
export type Filing = { readonly kind: 'support'; readonly amount: number } | { readonly kind: 'bhc' | 'fhc' } | { readonly kind: 'brokeredWaiver' } | { readonly kind: 'charter'; readonly charter: Charter } | { readonly kind: 'planAmendment'; readonly plan: PlanAsk };

export interface ApplicationSettings {
  /** Applications to file in the coming month; cleared when it resolves. */
  filings: Filing[];
}

export interface ApplicationDecisions {
  readonly filings: readonly Filing[];
}

export interface ApplicationPatch {
  /**
   * Replaces the applications to file in the coming month: Fed formation or FHC notice, the waiver to take brokered deposits;
   * a conversion to `charter`; an amended plan, whose assets, loans and deposits for the quarters
   * still to come are times `assets` (1 by default), with `wholesale` points of assets more of
   * wholesale funding for a term, the kinds of lending of the loan products named, and partners.
   */
  readonly filings?: {
    readonly bhc?: boolean;
    readonly fhc?: boolean;
    /** Cents authorized for a pending request. Zero reports inability. */
    readonly support?: number;
    readonly brokeredWaiver?: boolean;
    readonly charter?: Charter;
    readonly planAmendment?: { readonly assets?: number; readonly wholesale?: number; readonly loans?: readonly string[]; readonly partners?: boolean };
  };
}

export const applicationControls: ControlSet<ApplicationSettings, ApplicationDecisions> = {
  defaults: () => ({ filings: [] }),
  queued: ['filings'],
  patch({ catalog, patch, next, standing, issues, inRange }) {
    const asked = patch.filings;
    if (!asked) return;
    next.filings = [];
    const open = standing?.filings;
    for (const kind of ['bhc', 'fhc'] as const) {
      if (asked[kind] === undefined || asked[kind] === false) continue;
      if (asked[kind] !== true) issues.push({ control: 'filings.' + kind, code: 'unknown' });
      else if (!open?.[kind]) issues.push({ control: 'filings.' + kind, code: open?.restricted ? 'restricted' : 'notAllowed' });
      else next.filings.push({ kind });
    }
    if (asked.support !== undefined) {
      if (open?.support === undefined || open.support === null || !Number.isSafeInteger(asked.support) || asked.support < 0 || asked.support > open.support)
        issues.push({ control: 'filings.support', code: 'notAllowed' });
      else next.filings.push({ kind: 'support', amount: asked.support });
    }
    if (asked.brokeredWaiver !== undefined) {
      if (typeof asked.brokeredWaiver !== 'boolean') issues.push({ control: 'filings.brokeredWaiver', code: 'unknown' });
      else if (asked.brokeredWaiver) {
        if (!open || open.waiver === 'notNeeded' || open.waiver === 'held' || open.waiver === 'busy') issues.push({ control: 'filings.brokeredWaiver', code: 'notAllowed' });
        else if (open.waiver === 'undercapitalized') issues.push({ control: 'filings.brokeredWaiver', code: 'undercapitalized' });
        else next.filings.push({ kind: 'brokeredWaiver' });
      }
    }
    if (asked.charter !== undefined) {
      const charter = asked.charter;
      if (!(CHARTERS as readonly string[]).includes(charter)) issues.push({ control: 'filings.charter', code: 'unknown' });
      else if (!open || charter === open.charter || open.busy.includes('charter')) issues.push({ control: 'filings.charter', code: 'notAllowed' });
      else if (open.restricted) issues.push({ control: 'filings.charter', code: 'restricted' });
      else next.filings.push({ kind: 'charter', charter });
    }
    if (asked.planAmendment !== undefined) {
      const ask = asked.planAmendment;
      const { mostAssets, mostWholesale } = catalog.config.applications.planAmendment;
      const assets = ask.assets ?? 1;
      const wholesale = ask.wholesale ?? 0;
      const loans: number[] = [];
      let known = true;
      for (const id of ask.loans ?? []) {
        const at = catalog.loans.findIndex((product) => product.id === id);
        if (at < 0) {
          issues.push({ control: `filings.planAmendment.loans.${id}`, code: 'unknown' });
          known = false;
        } else if (!loans.includes(at)) loans.push(at);
      }
      const ranged = inRange('filings.planAmendment.assets', assets, 1, mostAssets) && inRange('filings.planAmendment.wholesale', wholesale, 0, mostWholesale);
      const partners = ask.partners === true;
      if (!known || !ranged) return;
      if (!open || !open.planOpen || open.busy.includes('planAmendment') || (assets === 1 && wholesale === 0 && loans.length === 0 && !partners)) issues.push({ control: 'filings.planAmendment', code: 'notAllowed' });
      else if (open.restricted) issues.push({ control: 'filings.planAmendment', code: 'restricted' });
      else next.filings.push({ kind: 'planAmendment', plan: { assets, wholesale, loans, partners } });
    }
  },
  decide: ({ settings }) => ({ filings: settings.filings.map((filing) => (filing.kind === 'planAmendment' ? { kind: filing.kind, plan: { ...filing.plan, loans: [...filing.plan.loans] } } : { ...filing })) }),
};
