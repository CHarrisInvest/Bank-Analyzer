/**
 * Loan pricing and standards: each product's pricing and standards levels, its term sheet and
 * tier limits, the products the bank offers, and the policy the area is run by (the risk appetite,
 * the floor on return, how far pricing may be moved).
 */
import { decideLoanPricing, decideLoanStandards, decideLoanTerms, approvedTierLimits } from '../../agents/assemble';
import { standardsCalls } from '../../agents/lending-policy';
import { exp } from '../../core/dmath';
import type { Catalog } from '../../bank/catalog';
import { loanAddable } from '../programs';
import type { ChangeReason } from '../state';
import { defaultLoanTerms } from './house';
import type { ControlSet } from './types';

export interface LendingPolicy {
  appetite: number;
  returnFloor: number;
  /** The most of the supervisors' guidance on construction and commercial real estate the bank's lending in them may reach, as a multiple of it. */
  concentrationCap: number;
}

/**
 * The growth gate an automated lending area holds new loans to (10 §4.5; 26 §2): the bank's own
 * capital targets, and the cap on construction and commercial real estate as a multiple of the
 * supervisors' guidance. Null by hand: the player lends as far as the bank's money goes.
 */
export interface GrowthGate {
  readonly concentrationCap: number;
}

export interface LendingSettings {
  /** Pricing and credit standards levels 1-5 by loan product. */
  loanPricingLevel: number[];
  loanStandardsLevel: number[];
  /** Which loan products the bank offers, by product position. Set by the business model at opening. */
  loanOffered: boolean[];
  /** By loan product: the month from which a product the bank is adding will be offered; -1 for a product it is not adding. */
  loanOpens: number[];
  /** Policy mode: how many levels loan pricing may be moved below and above the level set for a product. */
  loanPricingMoves: { down: number; up: number };
  /** The term sheet (07_lending_and_credit.md §3.3): for each loan product × term of the catalog, the position of the option chosen. */
  loanTerms: number[];
  /** By loan product × tier: the most of the approvable applications of the tier the bank will book, 0 to 1 (07 §4). */
  loanTierLimits: number[];
  /** Policy mode (26 §2): the position of the risk appetite, and the least a new loan must return a year on the capital held against it (0: no floor). */
  lendingPolicy: LendingPolicy;
}

export interface LendingDecisions {
  readonly loanPricingLevel: readonly number[];
  readonly loanStandardsLevel: readonly number[];
  readonly loanOffered: readonly boolean[];
  readonly loanOpens: readonly number[];
  readonly loanTerms: readonly number[];
  readonly loanTierLimits: readonly number[];
  /** What new lending is held to while the area is not run by hand; null by hand. */
  readonly growthGate: GrowthGate | null;
}

export interface LendingPatch {
  readonly loanPricingLevel?: Readonly<Record<string, number>>;
  readonly loanStandardsLevel?: Readonly<Record<string, number>>;
  /** Adds a loan product (true: it is offered after the lead time) or stops offering one (false: at once; its loans run off). By product id. */
  readonly loanOffered?: Readonly<Record<string, boolean>>;
  readonly loanPricingMoves?: { readonly down?: number; readonly up?: number };
  /** The option chosen for a term of a product's term sheet: product id, then term id, then option id. */
  readonly loanTerms?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** A product's tier limits: one share for each tier, strongest first. By product id. */
  readonly loanTierLimits?: Readonly<Record<string, readonly number[]>>;
  /** The policy for loan pricing and standards: the risk appetite by id, and the floor on a new loan's return. */
  readonly lendingPolicy?: { readonly appetite?: string; readonly returnFloor?: number; readonly concentrationCap?: number };
}

/** True where the bank offers, or is adding, a product of the same kind of lending as product `i`. */
function lendsIn(catalog: Catalog, settings: { readonly loanOffered: readonly boolean[]; readonly loanOpens: readonly number[] }, i: number): boolean {
  const family = catalog.loans[i]?.family;
  return catalog.loans.some((p, j) => p.family === family && (settings.loanOffered[j] === true || (settings.loanOpens[j] as number) >= 0));
}

export const lendingControls: ControlSet<LendingSettings, LendingDecisions> = {
  defaults: (catalog, { model }) => ({
    loanPricingLevel: catalog.loans.map(() => catalog.config.tiers.defaultPricingLevel),
    loanStandardsLevel: catalog.loans.map(() => catalog.config.tiers.defaultStandardsLevel),
    // Without a business model, every product a bank may add from Lending.
    loanOffered: model ? [...catalog.models[model].loans] : [...catalog.loanOfferable],
    loanOpens: catalog.loans.map(() => -1),
    loanPricingMoves: { ...catalog.config.player.loanPricingMoves },
    loanTerms: defaultLoanTerms(catalog, catalog.loans.length),
    loanTierLimits: new Array<number>(catalog.loans.length * catalog.tiers).fill(1),
    // The policy starts from what a department head would do.
    lendingPolicy: { appetite: catalog.policy.appetite, returnFloor: catalog.config.policies.lending.returnFloor.house, concentrationCap: catalog.config.policies.lending.concentrationCap.house },
  }),
  patch({ catalog, patch, settings, next, month, standing, issues, inRange, whole }) {
    if (patch.loanPricingMoves) {
      const down = patch.loanPricingMoves.down ?? next.loanPricingMoves.down;
      const up = patch.loanPricingMoves.up ?? next.loanPricingMoves.up;
      const most = catalog.config.tiers.pricingLevels.length - 1;
      if (whole('loanPricingMoves.down', down, 0, most) && whole('loanPricingMoves.up', up, 0, most)) next.loanPricingMoves = { down, up };
    }
    for (const [key, target] of [['loanPricingLevel', next.loanPricingLevel], ['loanStandardsLevel', next.loanStandardsLevel]] as const) {
      for (const [id, level] of Object.entries(patch[key] ?? {})) {
        const i = catalog.loans.findIndex((p) => p.id === id);
        if (i < 0) issues.push({ control: `${key}.${id}`, code: 'unknown' });
        else if (!settings.loanOffered[i]&&!(standing?.equipment&&id==='equipment_lease')) issues.push({ control: `${key}.${id}`, code: 'notAllowed' });
        else if (whole(`${key}.${id}`, level, 1, 5)) target[i] = level;
      }
    }
    for (const [id, offer] of Object.entries(patch.loanOffered ?? {})) {
      const i = catalog.loans.findIndex((p) => p.id === id);
      const control = `loanOffered.${id}`;
      if (i < 0 || typeof offer !== 'boolean') issues.push({ control, code: 'unknown' });
      else if (!offer) {
        // Stopping is at once: no new loans, and what is on the books runs off. A product still being added is dropped.
        next.loanOffered[i] = false;
        next.loanOpens[i] = -1;
        next.takenOver.loans[i] = false;
      } else if (!loanAddable(catalog, standing?.approvals, i)) issues.push({ control, code: 'notAllowed' });
      // A kind of lending the bank does not lend in is a new line of business: barred while an action or the bank's capital bars new activities, and beyond the de novo plan where the plan does not lend in it. A product a guarantor's approval opens is that approval's.
      else if (!settings.loanOffered[i] && (settings.loanOpens[i] as number) < 0 && standing?.activities?.barred && !lendsIn(catalog, settings, i)) issues.push({ control, code: 'restricted' });
      else if (!settings.loanOffered[i] && (settings.loanOpens[i] as number) < 0 && catalog.loanOfferable[i] && standing?.activities?.plan && !standing.activities.plan.loans[i]) issues.push({ control, code: 'notInPlan' });
      else if (!next.loanOffered[i] && (next.loanOpens[i] as number) < 0) {
        const lead = catalog.config.player.loanProductLaunch.leadMonths;
        if (lead === 0) next.loanOffered[i] = true;
        else next.loanOpens[i] = month + lead;
      }
    }
    for (const [id, chosen] of Object.entries(patch.loanTerms ?? {})) {
      const i = catalog.loans.findIndex((p) => p.id === id);
      if (i < 0) {
        issues.push({ control: `loanTerms.${id}`, code: 'unknown' });
        continue;
      }
      for (const [termId, optionId] of Object.entries(chosen)) {
        const control = `loanTerms.${id}.${termId}`;
        const k = catalog.terms.findIndex((term) => term.id === termId);
        const option = k < 0 ? -1 : (catalog.config.funnel.terms[k]?.options.findIndex((o) => o.id === optionId) ?? -1);
        if (k < 0 || option < 0) issues.push({ control, code: 'unknown' });
        // A term the product does not have, or a product the bank does not offer, has nothing to set.
        else if (!catalog.terms[k]?.applies[i] || !settings.loanOffered[i]) issues.push({ control, code: 'notAllowed' });
        else next.loanTerms[i * catalog.terms.length + k] = option;
      }
    }
    for (const [id, limits] of Object.entries(patch.loanTierLimits ?? {})) {
      const i = catalog.loans.findIndex((p) => p.id === id);
      const control = `loanTierLimits.${id}`;
      if (i < 0 || !Array.isArray(limits) || limits.length !== catalog.tiers) issues.push({ control, code: 'unknown' });
      else if (!settings.loanOffered[i]&&!(standing?.equipment&&id==='equipment_lease')) issues.push({ control, code: 'notAllowed' });
      else if (limits.every((limit, t) => inRange(`${control}.${t}`, limit as number, 0, 1))) limits.forEach((limit, t) => (next.loanTierLimits[i * catalog.tiers + t] = limit as number));
    }
    if (patch.lendingPolicy) {
      const { appetites, returnFloor, concentrationCap } = catalog.config.policies.lending;
      if (patch.lendingPolicy.appetite !== undefined) {
        const at = appetites.findIndex((entry) => entry.id === patch.lendingPolicy?.appetite);
        if (at < 0) issues.push({ control: 'lendingPolicy.appetite', code: 'unknown' });
        else next.lendingPolicy.appetite = at;
      }
      if (patch.lendingPolicy.returnFloor !== undefined && inRange('lendingPolicy.returnFloor', patch.lendingPolicy.returnFloor, 0, returnFloor.highest)) next.lendingPolicy.returnFloor = patch.lendingPolicy.returnFloor;
      if (patch.lendingPolicy.concentrationCap !== undefined && inRange('lendingPolicy.concentrationCap', patch.lendingPolicy.concentrationCap, concentrationCap.lowest, concentrationCap.highest)) next.lendingPolicy.concentrationCap = patch.lendingPolicy.concentrationCap;
    }
  },
  decide: ({ catalog, settings, automation }) => {
    const mode = settings.modes.loanPricing;
    return {
      loanPricingLevel: decideLoanPricing(catalog, mode, settings, automation.loanPosture, automation.floorMoves),
      loanStandardsLevel: decideLoanStandards(catalog, mode, settings, automation.standardsHeld),
      loanOffered: [...settings.loanOffered],
      loanOpens: [...settings.loanOpens],
      loanTerms: decideLoanTerms(catalog, mode, settings),
      loanTierLimits: approvedTierLimits(catalog, mode, settings, automation.tierSqueeze),
      // A policy holds lending to the player's cap, a department head to the house's; the capital targets are the player's own in every mode.
      growthGate: mode === 'manual' ? null : { concentrationCap: mode === 'policy' ? settings.lendingPolicy.concentrationCap : Math.min(settings.lendingPolicy.concentrationCap, catalog.config.policies.lending.concentrationCap.house) },
    };
  },
  changes({ catalog, previous, next, digest, changes, funding, tookCharge, handed }) {
    const { month, modes } = next;
    // The cap new lending is held to, while the area is automated before and after (a change of mode has its own line): the player's own, or the department head's in the month it took charge.
    const caps = [previous.growthGate?.concentrationCap, next.growthGate?.concentrationCap];
    if (caps[0] !== undefined && caps[1] !== undefined) handed('loanPricing', 'growthGate.concentrationCap', caps[0], caps[1], 'share');
    catalog.loans.forEach((p, i) => {
      const from = previous.loanPricingLevel[i] as number;
      const to = next.loanPricingLevel[i] as number;
      const control = `loanPricingLevel.${p.id}`;
      // A level the bank's funding moved is the policy's or the department head's doing; any other change is the player's own.
      const floored = digest !== undefined && (digest.after.floorMoves[i] ?? 0) !== (digest.before.floorMoves[i] ?? 0);
      const automated = digest && modes.loanPricing !== 'manual' && !digest.takenOver.loans[i] && (digest.after.loanPosture !== digest.before.loanPosture || floored);
      if (from !== to && digest && automated) {
        const levels = catalog.config.tiers.pricingLevels;
        const dearer = (levels[to - 1]?.dispersions ?? 0) - (levels[from - 1]?.dispersions ?? 0);
        // The floor on return moved it, or the bank's funding did.
        const reason: ChangeReason = floored ? { code: to > from ? 'returnBelowFloor' : 'returnAboveFloor', ...(typeof digest.signals?.returns[i] === 'number' ? { value: digest.signals.returns[i] as number } : {}), limit: digest.returnFloor ?? 0 } : funding(digest.loanBand);
        changes.push({ month, area: 'loanPricing', mode: modes.loanPricing, kind: 'setting', control, from, to, unit: 'level', reason, effect: { kind: 'newLendingShare', amount: exp(-digest.loanPriceSensitivity * dearer) - 1 } });
      } else if (from !== to) {
        changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'setting', control, from, to, unit: 'level' });
      }
      // Credit standards: tightened or eased by the policy or the department head where what the kind of loan carries moved; any other change is the player's own.
      const family = catalog.loanFamily[i] as number;
      const lending = modes.loanPricing !== 'manual' && digest !== undefined && !digest.takenOver.loans[i];
      const charge = lending && tookCharge('loanPricing');
      const standards = [previous.loanStandardsLevel[i] as number, next.loanStandardsLevel[i] as number] as const;
      if (standards[0] !== standards[1]) {
        const carried = digest ? [digest.before.standardsHeld[family] ?? 0, digest.after.standardsHeld[family] ?? 0] : [0, 0];
        if (lending && digest && (carried[0] !== carried[1] || charge)) {
          const table = catalog.config.tiers.standards;
          const mix = catalog.config.tiers[p.credit.tiers].applicantMix;
          const approves = (level: number) => mix.reduce((sum, share, t) => sum + share * (table[level - 1]?.approval[t] ?? 0), 0);
          const signals = digest.signals;
          const reference = catalog.config.policies.lending.delinquencyReference[p.family];
          const calls = signals && digest.appetite ? standardsCalls(digest.appetite, { tightening: signals.tightening[family] ?? 0, delinquency: signals.delinquency[family] ?? 0, reference }) : null;
          const reason: ChangeReason = carried[0] === carried[1] || !calls || !signals ? { code: 'tookCharge' } : standards[1] < standards[0] ? { code: 'creditEased', value: signals.delinquency[family] ?? 0, limit: reference } : calls.own >= calls.lenders ? { code: 'loansFallingBehind', value: signals.delinquency[family] ?? 0, limit: reference } : { code: 'lendersTightening', value: signals.tightening[family] ?? 0 };
          const before = approves(standards[0]);
          changes.push({ month, area: 'loanPricing', mode: modes.loanPricing, kind: 'setting', control: `loanStandardsLevel.${p.id}`, from: standards[0], to: standards[1], unit: 'level', reason, ...(before > 0 ? { effect: { kind: 'newLendingShare' as const, amount: approves(standards[1]) / before - 1 } } : {}) });
        } else changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'setting', control: `loanStandardsLevel.${p.id}`, from: standards[0], to: standards[1], unit: 'level' });
      }
      // The term sheet is the player's own, except where a department head has taken the area and lends on the standard terms.
      catalog.terms.forEach((term, k) => {
        const at = i * catalog.terms.length + k;
        const options = catalog.config.funnel.terms[k]?.options ?? [];
        const was = previous.loanTerms[at] as number;
        const now = next.loanTerms[at] as number;
        if (was !== now) changes.push({ month, area: 'loanPricing', mode: charge ? modes.loanPricing : 'manual', kind: 'setting', control: `loanTerm.${p.id}.${term.id}`, from: options[was]?.label ?? '', to: options[now]?.label ?? '', unit: 'text', ...(charge ? { reason: { code: 'tookCharge' as const } } : {}) });
      });
      // Tier limits: a department head gives the weaker tiers up while the pipeline is full; any other change is the player's own.
      const squeezed = digest ? [digest.before.tierSqueeze[family] ?? 0, digest.after.tierSqueeze[family] ?? 0] : [0, 0];
      for (let t = 0; t < catalog.tiers; t++) {
        const was = previous.loanTierLimits[i * catalog.tiers + t] as number;
        const now = next.loanTierLimits[i * catalog.tiers + t] as number;
        if (was === now) continue;
        const control = `loanTierLimit.${p.id}.${catalog.config.tiers.labels[t]}`;
        const moved = lending && squeezed[0] !== squeezed[1];
        if (moved || charge) changes.push({ month, area: 'loanPricing', mode: modes.loanPricing, kind: 'setting', control, from: was, to: now, unit: 'share', reason: moved ? { code: now < was ? 'pipelineFull' : 'pipelineCleared', value: digest?.signals?.waitingMonths[family] ?? 0, limit: catalog.config.policies.lending.capacity.waitingMonths } : { code: 'tookCharge' } });
        else changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'setting', control, from: was, to: now, unit: 'share' });
      }
    });
  },
  // Taking loan pricing, or one product of it, back into one's own hands starts from the level, the standards, the term sheet and the tier limits last decided for it, not from where the policy began.
  takeBack({ catalog, patch, before, settings, last }) {
    if (before.modes.loanPricing === 'manual') return;
    const K = catalog.terms.length;
    catalog.loans.forEach((product, i) => {
      const wasOwn = before.takenOver.loans[i] === true;
      const nowOwn = settings.modes.loanPricing === 'manual' || settings.takenOver.loans[i] === true;
      if (wasOwn || !nowOwn) return;
      if (patch.loanPricingLevel?.[product.id] === undefined) settings.loanPricingLevel[i] = last.loanPricingLevel[i] as number;
      if (patch.loanStandardsLevel?.[product.id] === undefined) settings.loanStandardsLevel[i] = last.loanStandardsLevel[i] as number;
      catalog.terms.forEach((term, k) => {
        if (patch.loanTerms?.[product.id]?.[term.id] === undefined) settings.loanTerms[i * K + k] = last.loanTerms[i * K + k] as number;
      });
      if (patch.loanTierLimits?.[product.id] === undefined) for (let t = 0; t < catalog.tiers; t++) settings.loanTierLimits[i * catalog.tiers + t] = last.loanTierLimits[i * catalog.tiers + t] as number;
    });
  },
};
