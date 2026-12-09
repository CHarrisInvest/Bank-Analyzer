/**
 * Lending under guarantees, through partners and by buying parts of other banks' loans
 * (07 §13-§15): approvals applied for, what is spent finding partners and asked of them, and
 * the parts of loans to buy. Each is the player's own in every mode (26 §4: commitments a
 * department head may recommend and never make).
 */
import { APPROVAL, defaultPartnerSettings, type ParticipationOrder, type PartnerAction, type PartnerSettings } from '../programs';
import type { ControlSet } from './types';

export interface ProgramSettings {
  /** Approvals to apply for in the coming month, by position among the config's; cleared when it resolves. */
  applications: number[];
  /** How much the bank spends finding partners. */
  partners: PartnerSettings;
  /** What is asked of partners in the coming month; cleared when it resolves. */
  partnerActions: PartnerAction[];
  /** Parts of other banks' loans to buy in the coming month; cleared when it resolves. */
  participationOrders: ParticipationOrder[];
}

export interface ProgramDecisions {
  readonly applications: readonly number[];
  readonly partners: PartnerSettings;
  readonly partnerActions: readonly PartnerAction[];
  readonly participationOrders: readonly ParticipationOrder[];
}

export interface ProgramPatch {
  /** Replaces the approvals to apply for in the coming month, by id. */
  readonly approvals?: readonly string[];
  /** How much is spent finding partners, by the level's id. */
  readonly partners?: { readonly development?: string };
  /** Replaces what is asked of partners in the coming month: an offer accepted, a program's terms changed, or a program ended. `tiers` is how many credit tiers, strongest first, the bank takes; `cap` the most it takes in a month, cents (0: no limit). */
  readonly partnerActions?: readonly ({ readonly kind: 'accept'; readonly offer: number; readonly tiers?: number; readonly cap?: number } | { readonly kind: 'set'; readonly program: number; readonly tiers: number; readonly cap: number } | { readonly kind: 'end'; readonly program: number })[];
  /** Replaces the parts of other banks' loans to buy in the coming month: the offer's number, how much of it (cents), and how hard to look first, by the level's id (the usual level when left out). */
  readonly participationOrders?: readonly { readonly offer: number; readonly amount: number; readonly diligence?: string }[];
}

export const programControls: ControlSet<ProgramSettings, ProgramDecisions> = {
  defaults: (catalog) => ({ applications: [], partners: defaultPartnerSettings(catalog), partnerActions: [], participationOrders: [] }),
  queued: ['applications', 'partnerActions', 'participationOrders'],
  patch({ catalog, patch, next, standing, issues, whole }) {
    if (patch.approvals) {
      next.applications = [];
      for (const id of patch.approvals) {
        const at = catalog.config.programs.approvals.findIndex((approval) => approval.id === id);
        const control = `approvals.${id}`;
        if (at < 0) issues.push({ control, code: 'unknown' });
        // One that is held or applied for already has nothing to apply for.
        else if (!standing || standing.approvals[at] !== APPROVAL.none || standing.approvalsWaiting?.includes(id)) issues.push({ control, code: 'notAllowed' });
        else if (!standing.approvalsAllowed) issues.push({ control, code: 'undercapitalized' });
        else if (standing.activities?.barred) issues.push({ control, code: 'restricted' });
        else if (!next.applications.includes(at)) next.applications.push(at);
      }
    }
    if (patch.partners?.development !== undefined) {
      const at = catalog.config.programs.partners.development.findIndex((level) => level.id === patch.partners?.development);
      if (at < 0) issues.push({ control: 'partners.development', code: 'unknown' });
      else next.partners = { development: at };
    }
    if (patch.partnerActions) {
      next.partnerActions = [];
      let accepted = 0;
      patch.partnerActions.forEach((entry, n) => {
        const control = `partnerActions.${n}`;
        const tiers = entry.kind === 'end' ? 1 : (entry.tiers ?? catalog.tiers);
        const cap = entry.kind === 'end' ? 0 : (entry.cap ?? 0);
        if (entry.kind !== 'accept' && entry.kind !== 'set' && entry.kind !== 'end') issues.push({ control, code: 'unknown' });
        else if (!standing || !(entry.kind === 'accept' ? standing.partnerOffers.includes(entry.offer) : standing.partnerPrograms.includes(entry.program))) issues.push({ control, code: 'unknown' });
        else if (!whole(`${control}.tiers`, tiers, 1, catalog.tiers) || !whole(`${control}.cap`, cap, 0, Number.MAX_SAFE_INTEGER)) return;
        // A partner's program is a new line of business: barred while an action or the bank's capital bars new activities, and beyond the de novo plan where it does not cover one.
        else if (entry.kind === 'accept' && standing.activities?.barred) issues.push({ control, code: 'restricted' });
        else if (entry.kind === 'accept' && standing.activities?.plan && !standing.activities.plan.partners) issues.push({ control, code: 'notInPlan' });
        else if (entry.kind === 'accept' && ++accepted > standing.partnerRoom) issues.push({ control, code: 'outOfRange', min: 0, max: Math.max(0, standing.partnerRoom) });
        else next.partnerActions.push(entry.kind === 'accept' ? { kind: 'accept', offer: entry.offer, tiers, cap } : entry.kind === 'set' ? { kind: 'set', program: entry.program, tiers, cap } : { kind: 'end', program: entry.program });
      });
    }
    if (patch.participationOrders) {
      next.participationOrders = [];
      const levels = catalog.config.programs.participations;
      patch.participationOrders.forEach((entry, n) => {
        const control = `participationOrders.${n}`;
        const offered = standing?.participations.get(entry.offer);
        const diligence = levels.diligence.findIndex((level) => level.id === (entry.diligence ?? levels.defaultDiligence));
        if (offered === undefined || next.participationOrders.some((order) => order.offer === entry.offer)) issues.push({ control: `${control}.offer`, code: 'unknown' });
        else if (diligence < 0) issues.push({ control: `${control}.diligence`, code: 'unknown' });
        else if (whole(`${control}.amount`, entry.amount, 1, offered)) next.participationOrders.push({ offer: entry.offer, amount: entry.amount, diligence });
      });
    }
  },
  decide: ({ settings }) => ({
    applications: [...settings.applications],
    partners: { ...settings.partners },
    partnerActions: settings.partnerActions.map((action) => ({ ...action })),
    participationOrders: settings.participationOrders.map((order) => ({ ...order })),
  }),
  changes({ catalog, previous, next, setting }) {
    const levels = catalog.config.programs.partners.development;
    setting('loanPricing', 'partners.development', levels[previous.partners.development]?.label ?? '', levels[next.partners.development]?.label ?? '', 'text');
  },
};
