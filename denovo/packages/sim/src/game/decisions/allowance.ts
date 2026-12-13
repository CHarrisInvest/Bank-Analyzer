/** The allowance for credit losses (07 §9): management's overlay, the scenarios it is reckoned on, and the rule the area is run by. */
import { decideAllowance } from '../../agents/assemble';
import type { ControlSet } from './types';

/**
 * How the allowance is reckoned: management's overlay on the model (0.1 adds 10%), and the
 * weights of the adverse and severely adverse scenarios in the economic forecast it is reckoned
 * on; the consensus takes the rest.
 */
export interface AllowanceSettings {
  overlay: number;
  adverseWeight: number;
  severelyAdverseWeight: number;
}

export interface AllowancePolicy {
  rule: number;
}

export interface AllowanceControlSettings {
  allowance: AllowanceSettings;
  /** Policy mode: the position of the rule it is reckoned by. */
  allowancePolicy: AllowancePolicy;
}

export interface AllowanceDecisions {
  readonly allowance: Readonly<AllowanceSettings>;
}

export interface AllowancePatch {
  readonly allowance?: Partial<AllowanceSettings>;
  /** The rule the allowance is reckoned by, by id. */
  readonly allowancePolicy?: { readonly rule?: string };
}

export const allowanceControls: ControlSet<AllowanceControlSettings, AllowanceDecisions> = {
  defaults: (catalog) => ({
    allowance: { overlay: catalog.config.player.allowance.overlay, adverseWeight: catalog.config.player.allowance.adverseWeight, severelyAdverseWeight: catalog.config.player.allowance.severelyAdverseWeight },
    // The rule starts from what a department head would do.
    allowancePolicy: { rule: catalog.policy.allowanceRule },
  }),
  patch({ catalog, patch, next, issues, inRange }) {
    if (patch.allowancePolicy?.rule !== undefined) {
      const at = catalog.config.policies.allowance.rules.findIndex((entry) => entry.id === patch.allowancePolicy?.rule);
      if (at < 0) issues.push({ control: 'allowancePolicy.rule', code: 'unknown' });
      else next.allowancePolicy = { rule: at };
    }
    if (patch.allowance) {
      const limits = catalog.config.player.allowance;
      const wanted = { ...next.allowance, ...patch.allowance };
      const okOverlay = inRange('allowance.overlay', wanted.overlay, limits.lowestOverlay, limits.highestOverlay);
      const okWeights = inRange('allowance.adverseWeight', wanted.adverseWeight, 0, 1) && inRange('allowance.severelyAdverseWeight', wanted.severelyAdverseWeight, 0, 1);
      // The consensus takes what the two scenarios leave: together they cannot be given more than the whole.
      if (okWeights && wanted.adverseWeight + wanted.severelyAdverseWeight > 1 + 1e-9) issues.push({ control: 'allowance.severelyAdverseWeight', code: 'outOfRange', min: 0, max: 1 - wanted.adverseWeight });
      else if (okOverlay && okWeights) next.allowance = { overlay: wanted.overlay, adverseWeight: wanted.adverseWeight, severelyAdverseWeight: wanted.severelyAdverseWeight };
    }
  },
  decide: ({ catalog, settings, automation }) => ({ allowance: decideAllowance(catalog, settings.modes.allowance, settings, automation.allowanceOverlay) }),
  // What its rule adds moves with the bank's late loans; any other change is the player's own, or the rule's in the month it took charge.
  changes({ catalog, previous, next, digest, changes, handed }) {
    const { month, modes } = next;
    const overlaid = digest !== undefined && modes.allowance !== 'manual' && digest.before.allowanceOverlay !== digest.after.allowanceOverlay;
    if (overlaid && previous.allowance.overlay !== next.allowance.overlay) {
      const reference = catalog.config.policies.allowance.delinquencyReference;
      changes.push({ month, area: 'allowance', mode: modes.allowance, kind: 'setting', control: 'allowance.overlay', from: previous.allowance.overlay, to: next.allowance.overlay, unit: 'share', reason: { code: next.allowance.overlay > previous.allowance.overlay ? 'loansFallingBehind' : 'creditEased', value: digest.signals?.delinquencyAll ?? 0, limit: reference } });
    } else handed('allowance', 'allowance.overlay', previous.allowance.overlay, next.allowance.overlay, 'share');
    handed('allowance', 'allowance.adverseWeight', previous.allowance.adverseWeight, next.allowance.adverseWeight, 'share');
    handed('allowance', 'allowance.severelyAdverseWeight', previous.allowance.severelyAdverseWeight, next.allowance.severelyAdverseWeight, 'share');
  },
  takeBack({ patch, settings, last, taken }) {
    if (!taken('allowance')) return;
    settings.allowance = {
      overlay: patch.allowance?.overlay === undefined ? last.allowance.overlay : settings.allowance.overlay,
      adverseWeight: patch.allowance?.adverseWeight === undefined ? last.allowance.adverseWeight : settings.allowance.adverseWeight,
      severelyAdverseWeight: patch.allowance?.severelyAdverseWeight === undefined ? last.allowance.severelyAdverseWeight : settings.allowance.severelyAdverseWeight,
    };
  },
};
