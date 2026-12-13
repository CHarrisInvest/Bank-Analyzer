/** Credit administration (07 §8.3, §8.4): each loan product's modification program, how property taken on its loans is disposed of, and the stance the area is run by. */
import { decideWorkouts } from '../../agents/assemble';
import { defaultWorkoutSettings, type PropertyAction, type WorkoutSettings } from '../../bank/workouts';
import type { ControlSet } from './types';

export interface WorkoutPolicy {
  stance: number;
  disposition: number;
}

export interface WorkoutControlSettings {
  workouts: WorkoutSettings;
  /** How single properties are to be disposed of from the coming month; cleared when it resolves. */
  propertyActions: PropertyAction[];
  /** Policy mode: the position of the workout stance, and of one way of disposing of property for every loan type (-1: as the stance has it). */
  workoutPolicy: WorkoutPolicy;
}

export interface WorkoutDecisions {
  readonly workouts: WorkoutSettings;
  readonly propertyActions: readonly PropertyAction[];
}

export interface WorkoutPatch {
  /** By loan product id: the modification program by id, and the way property taken on its loans is disposed of by id. */
  readonly workouts?: { readonly program?: Readonly<Record<string, string>>; readonly disposition?: Readonly<Record<string, string>> };
  /** Replaces the changes queued to how single properties are disposed of: the property's number, and the way by id (null to follow its product's). */
  readonly propertyActions?: readonly { readonly property: number; readonly disposition: string | null }[];
  /** The policy: the workout stance by id, and one way of disposing of property by id (null: as the stance has it). */
  readonly workoutPolicy?: { readonly stance?: string; readonly disposition?: string | null };
}

export const workoutControls: ControlSet<WorkoutControlSettings, WorkoutDecisions> = {
  defaults: (catalog) => ({
    workouts: defaultWorkoutSettings(catalog),
    propertyActions: [],
    // The policy starts from what a department head would do.
    workoutPolicy: { stance: catalog.policy.stance, disposition: -1 },
  }),
  queued: ['propertyActions'],
  patch({ catalog, patch, next, issues }) {
    const { programs, dispositions } = catalog.config.workouts;
    if (patch.workouts) {
      for (const [id, chosen] of Object.entries(patch.workouts.program ?? {})) {
        const i = catalog.loans.findIndex((p) => p.id === id);
        const k = programs.findIndex((program) => program.id === chosen);
        const control = `workouts.program.${id}`;
        if (i < 0 || k < 0) issues.push({ control, code: 'unknown' });
        // A program that is not for loans of the product's kind has nothing to offer its borrowers.
        else if (!catalog.programApplies[k]?.[i]) issues.push({ control, code: 'notAllowed' });
        else next.workouts.program[i] = k;
      }
      for (const [id, chosen] of Object.entries(patch.workouts.disposition ?? {})) {
        const i = catalog.loans.findIndex((p) => p.id === id);
        const k = dispositions.findIndex((entry) => entry.id === chosen);
        const control = `workouts.disposition.${id}`;
        if (i < 0 || k < 0) issues.push({ control, code: 'unknown' });
        // Only real property is taken, and only what can be let is leased.
        else if (!catalog.dispositionApplies[k]?.[i]) issues.push({ control, code: 'notAllowed' });
        else next.workouts.disposition[i] = k;
      }
    }
    if (patch.propertyActions) {
      next.propertyActions = [];
      patch.propertyActions.forEach((entry, i) => {
        const k = entry.disposition === null ? -1 : dispositions.findIndex((way) => way.id === entry.disposition);
        if (!Number.isInteger(entry.property) || entry.property < 1) issues.push({ control: `propertyActions.${i}.property`, code: 'unknown' });
        else if (entry.disposition !== null && k < 0) issues.push({ control: `propertyActions.${i}.disposition`, code: 'unknown' });
        else next.propertyActions.push({ property: entry.property, disposition: k });
      });
    }
    if (patch.workoutPolicy) {
      if (patch.workoutPolicy.stance !== undefined) {
        const at = catalog.config.policies.creditAdministration.stances.findIndex((entry) => entry.id === patch.workoutPolicy?.stance);
        if (at < 0) issues.push({ control: 'workoutPolicy.stance', code: 'unknown' });
        else next.workoutPolicy.stance = at;
      }
      if (patch.workoutPolicy.disposition !== undefined) {
        const at = patch.workoutPolicy.disposition === null ? -1 : dispositions.findIndex((entry) => entry.id === patch.workoutPolicy?.disposition);
        if (patch.workoutPolicy.disposition !== null && at < 0) issues.push({ control: 'workoutPolicy.disposition', code: 'unknown' });
        else next.workoutPolicy.disposition = at;
      }
    }
  },
  decide: ({ catalog, settings }) => ({
    workouts: decideWorkouts(catalog, settings.modes.creditAdministration, settings),
    // A way set for one property is the player's own in every mode.
    propertyActions: [...settings.propertyActions],
  }),
  // Workouts follow the stance: a change of stance is the player's own, taking charge the policy's or the department head's.
  changes({ catalog, previous, next, handed }) {
    const { programs, dispositions } = catalog.config.workouts;
    catalog.loans.forEach((p, i) => {
      handed('creditAdministration', `workouts.program.${p.id}`, programs[previous.workouts.program[i] as number]?.label ?? '', programs[next.workouts.program[i] as number]?.label ?? '', 'text');
      handed('creditAdministration', `workouts.disposition.${p.id}`, dispositions[previous.workouts.disposition[i] as number]?.label ?? '', dispositions[next.workouts.disposition[i] as number]?.label ?? '', 'text');
    });
  },
  takeBack({ catalog, patch, settings, last, taken }) {
    if (!taken('creditAdministration')) return;
    catalog.loans.forEach((product, i) => {
      if (patch.workouts?.program?.[product.id] === undefined) settings.workouts.program[i] = last.workouts.program[i] as number;
      if (patch.workouts?.disposition?.[product.id] === undefined) settings.workouts.disposition[i] = last.workouts.disposition[i] as number;
    });
  },
};
