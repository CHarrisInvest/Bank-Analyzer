/**
 * Interest-rate risk (09 §4, §5): the limits the board sets on what a move in rates may cost the
 * bank's net interest income and the economic value of its equity, and what the bank assumes of
 * its deposits without a term. Both are the board's: the player's own in every control mode.
 */
import { RATE_RISK_MEASURES, type RateRiskMeasure } from '@denovo/config';
import { houseDepositAssumptions, type DepositAssumptions } from '../../bank/rate-positions';
import { houseRateRiskLimits, type RateRiskLimits } from '../../bank/rate-risk';
import type { ControlSet } from './types';

export interface RateRiskSettings {
  /** For each measure, the most it may fall for a move in rates of each size (`rateRisk.limits.shocks`), as a share of what it is with rates unmoved. */
  rateRiskLimits: RateRiskLimits;
  /** By kind of depositor (`catalog.depositSegments`): how long its money without a term is taken to stay, and what share of a move in the policy rate it is taken to be paid. */
  depositAssumptions: DepositAssumptions;
}

export interface RateRiskDecisions {
  readonly rateRiskLimits: Readonly<RateRiskLimits>;
  readonly depositAssumptions: Readonly<DepositAssumptions>;
}

export interface RateRiskPatch {
  /** Only the limits named change: by measure, then by the size of the move in basis points ("200"). */
  readonly rateRiskLimits?: Partial<Record<RateRiskMeasure, Readonly<Record<string, number>>>>;
  /** Only what is named changes: by kind of depositor's id. */
  readonly depositAssumptions?: { readonly lifeYears?: Readonly<Record<string, number>>; readonly betaRising?: Readonly<Record<string, number>>; readonly betaFalling?: Readonly<Record<string, number>> };
}

const ASSUMED = ['lifeYears', 'betaRising', 'betaFalling'] as const;

export const rateRiskControls: ControlSet<RateRiskSettings, RateRiskDecisions> = {
  defaults: (catalog) => ({ rateRiskLimits: houseRateRiskLimits(catalog), depositAssumptions: houseDepositAssumptions(catalog) }),
  patch({ catalog, patch, next, issues, inRange }) {
    const config = catalog.config.rateRisk;
    for (const [measure, byShock] of Object.entries(patch.rateRiskLimits ?? {})) {
      if (!(RATE_RISK_MEASURES as readonly string[]).includes(measure) || byShock === null || typeof byShock !== 'object') {
        issues.push({ control: `rateRiskLimits.${measure}`, code: 'unknown' });
        continue;
      }
      for (const [points, value] of Object.entries(byShock)) {
        const control = `rateRiskLimits.${measure}.${points}`;
        const at = config.limits.shocks.findIndex((shock) => String(Math.round(shock * 10_000)) === points);
        const range = config.limits[measure as RateRiskMeasure][at];
        if (!range || typeof value !== 'number') issues.push({ control, code: 'unknown' });
        else if (inRange(control, value, range.lowest, range.highest)) next.rateRiskLimits[measure as RateRiskMeasure][at] = value;
      }
    }
    const assumed = patch.depositAssumptions;
    if (assumed) {
      const { lowest, highest } = config.nonMaturity.lifeYears;
      for (const key of ASSUMED) {
        for (const [id, value] of Object.entries(assumed[key] ?? {})) {
          const control = `depositAssumptions.${key}.${id}`;
          const s = catalog.depositSegments.findIndex((segment) => segment.id === id);
          if (s < 0 || typeof value !== 'number') issues.push({ control, code: 'unknown' });
          else if (key === 'lifeYears' ? inRange(control, value, lowest, highest) : inRange(control, value, 0, 1)) next.depositAssumptions[key][s] = value;
        }
      }
    }
  },
  decide: ({ settings }) => ({
    rateRiskLimits: { netInterestIncome: [...settings.rateRiskLimits.netInterestIncome], economicValue: [...settings.rateRiskLimits.economicValue] },
    depositAssumptions: { lifeYears: [...settings.depositAssumptions.lifeYears], betaRising: [...settings.depositAssumptions.betaRising], betaFalling: [...settings.depositAssumptions.betaFalling] },
  }),
  changes({ catalog, previous, next, changes }) {
    // The board's, and so the player's own in every mode: listed under funding, where the bank's treasury is run.
    const { month } = next;
    const own = (control: string, from: number, to: number, unit: 'share' | 'text') => {
      if (from !== to) changes.push({ month, area: 'funding', mode: 'manual', kind: 'setting', control, from: unit === 'text' ? String(from) : from, to: unit === 'text' ? String(to) : to, unit });
    };
    const { shocks } = catalog.config.rateRisk.limits;
    for (const measure of RATE_RISK_MEASURES) shocks.forEach((shock, i) => own(`rateRiskLimit.${measure}.${Math.round(shock * 10_000)}`, previous.rateRiskLimits[measure][i] as number, next.rateRiskLimits[measure][i] as number, 'share'));
    catalog.depositSegments.forEach((segment, s) => {
      own(`depositAssumption.lifeYears.${segment.id}`, previous.depositAssumptions.lifeYears[s] as number, next.depositAssumptions.lifeYears[s] as number, 'text');
      own(`depositAssumption.betaRising.${segment.id}`, previous.depositAssumptions.betaRising[s] as number, next.depositAssumptions.betaRising[s] as number, 'share');
      own(`depositAssumption.betaFalling.${segment.id}`, previous.depositAssumptions.betaFalling[s] as number, next.depositAssumptions.betaFalling[s] as number, 'share');
    });
  },
};
