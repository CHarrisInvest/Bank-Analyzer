/** The loans kept one by one (07 §10): the review program, the bank's own limit on a loan, what is done about single loans, and the rule the area is run by. */
import { decideLoanActions, decideMaterial } from '../../agents/assemble';
import type { Catalog, MaterialRule } from '../../bank/catalog';
import { LOAN_ACTIONS, type LoanAction, type MaterialSettings } from '../../bank/material';
import type { ControlSet } from './types';

export interface MaterialLoanSettings {
  /** The review program, the bank's own limit on a loan, and what it does with a loan over it. */
  material: MaterialSettings;
  /** What to do about single loans in the coming month; cleared when it resolves. */
  loanActions: LoanAction[];
  /** Policy mode: the grades from which a loan is watched, asked for more collateral, and not renewed. */
  materialPolicy: MaterialRule;
}

export interface MaterialLoanDecisions {
  readonly material: MaterialSettings;
  /** What the player queued on single loans, then what the rule adds. */
  readonly loanActions: readonly LoanAction[];
  /** How many of `loanActions`, counted from the end, a rule added to what the player queued. */
  readonly ruledLoanActions: number;
}

export interface MaterialLoanPatch {
  /** The review program by id, the bank's own limit as a share of the legal one, and whether what is over it is sold to other banks. */
  readonly material?: { readonly program?: string; readonly houseLimitShare?: number; readonly participate?: boolean };
  /** Replaces the actions queued on single loans. */
  readonly loanActions?: readonly LoanAction[];
  /** The rule: the grade (its position among the tiers and then the criticized grades) from which each thing is done, or null for never. */
  readonly materialPolicy?: { readonly watchAt?: number | null; readonly secureAt?: number | null; readonly exitAt?: number | null };
}

export function defaultMaterialSettings(catalog: Catalog): MaterialSettings {
  const { review, lendingLimit } = catalog.config.material;
  return { program: Math.max(0, review.programs.findIndex((program) => program.id === review.defaultProgram)), houseLimitShare: lendingLimit.defaultHouseShare, participate: lendingLimit.participate };
}

export const materialControls: ControlSet<MaterialLoanSettings, MaterialLoanDecisions> = {
  defaults: (catalog) => ({
    material: defaultMaterialSettings(catalog),
    loanActions: [],
    // The rule starts from what a department head would do.
    materialPolicy: { ...catalog.policy.material.houseRule },
  }),
  queued: ['loanActions'],
  patch({ catalog, patch, next, issues, inRange, whole }) {
    if (patch.material) {
      const { review, lendingLimit } = catalog.config.material;
      let { program, houseLimitShare, participate } = next.material;
      if (patch.material.program !== undefined) {
        const at = review.programs.findIndex((entry) => entry.id === patch.material?.program);
        if (at < 0) issues.push({ control: 'material.program', code: 'unknown' });
        else program = at;
      }
      if (patch.material.houseLimitShare !== undefined && inRange('material.houseLimitShare', patch.material.houseLimitShare, lendingLimit.lowestHouseShare, 1)) houseLimitShare = patch.material.houseLimitShare;
      if (patch.material.participate !== undefined) participate = patch.material.participate === true;
      next.material = { program, houseLimitShare, participate };
    }
    if (patch.loanActions) {
      next.loanActions = [];
      patch.loanActions.forEach((entry, i) => {
        if (entry.title !== undefined) {
          if (typeof entry.title !== 'string' || !entry.title || entry.loan !== 0 || entry.action !== 'sell' || entry.share !== undefined || entry.program !== undefined) issues.push({ control: `loanActions.${i}.title`, code: 'unknown' });
          else next.loanActions.push({ loan: 0, action: 'sell', title: entry.title });
        } else if (!Number.isInteger(entry.loan) || entry.loan < 1) issues.push({ control: `loanActions.${i}.loan`, code: 'unknown' });
        else if (!(LOAN_ACTIONS as readonly string[]).includes(entry.action)) issues.push({ control: `loanActions.${i}.action`, code: 'unknown' });
        else if (entry.action === 'participate' ? !(typeof entry.share === 'number' && entry.share > 0 && entry.share < 1) : entry.share !== undefined) issues.push({ control: `loanActions.${i}.share`, code: 'outOfRange', min: 0, max: 1 });
        else if (entry.action === 'participate') next.loanActions.push({ loan: entry.loan, action: entry.action, share: entry.share as number });
        else if (entry.program !== undefined && (entry.action !== 'restructure' || !catalog.config.workouts.programs.some((program) => program.id === entry.program && program.takeUp > 0))) issues.push({ control: `loanActions.${i}.program`, code: 'unknown' });
        else next.loanActions.push(entry.program === undefined ? { loan: entry.loan, action: entry.action } : { loan: entry.loan, action: entry.action, program: entry.program });
      });
    }
    if (patch.materialPolicy) {
      for (const key of ['watchAt', 'secureAt', 'exitAt'] as const) {
        const grade = patch.materialPolicy[key];
        if (grade === undefined) continue;
        if (grade === null) next.materialPolicy = { ...next.materialPolicy, [key]: -1 };
        else if (whole(`materialPolicy.${key}`, grade, 0, catalog.policy.grades - 1)) next.materialPolicy = { ...next.materialPolicy, [key]: grade };
      }
    }
  },
  decide: ({ catalog, settings, loans }) => {
    const mode = settings.modes.materialLoans;
    const ruled = decideLoanActions(catalog, mode, settings, loans);
    return { material: decideMaterial(catalog, mode, settings), loanActions: [...settings.loanActions, ...ruled], ruledLoanActions: ruled.length };
  },
  // The review program and the bank's own limit are the player's except when a department head has the loans kept one by one.
  changes({ catalog, previous, next, handed }) {
    const { programs } = catalog.config.material.review;
    handed('materialLoans', 'material.program', programs[previous.material.program]?.label ?? '', programs[next.material.program]?.label ?? '', 'text');
    handed('materialLoans', 'material.houseLimitShare', previous.material.houseLimitShare, next.material.houseLimitShare, 'share');
    handed('materialLoans', 'material.participate', previous.material.participate, next.material.participate, 'flag');
  },
  takeBack({ patch, settings, last, taken }) {
    if (!taken('materialLoans')) return;
    settings.material = {
      program: patch.material?.program === undefined ? last.material.program : settings.material.program,
      houseLimitShare: patch.material?.houseLimitShare === undefined ? last.material.houseLimitShare : settings.material.houseLimitShare,
      participate: patch.material?.participate === undefined ? last.material.participate : settings.material.participate,
    };
  },
};
