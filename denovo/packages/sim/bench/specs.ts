import { cohortsConfig } from '@denovo/config';
import type { SyntheticSpec } from './synthetic';

/** Banks in the scale benchmark (23_roadmap.md, Phase 1). */
export const BENCH_BANKS = 4300;
/** Month budget for the synthetic industry, in milliseconds (23_roadmap.md, Phase 1 acceptance). */
export const MONTH_BUDGET_MS = 1000;

const CD_TERMS = [3, 6, 12, 18, 24, 36, 60];

/** The Phase 1 product set: three loan products, four kinds of deposit, Treasuries and agency debt. */
export const PHASE1_SPEC: SyntheticSpec = {
  banks: BENCH_BANKS,
  loanProducts: 3,
  tiers: 5,
  seasoningWidths: cohortsConfig.aiSeasoningBucketMonths,
  cdTerms: CD_TERMS,
  securityLadders: [12, 120],
  nonMaturityProducts: 3,
};

/** The size the later phases grow to: the 25 loan books of the bank seeds and a full securities shelf. */
export const FULL_CATALOG_SPEC: SyntheticSpec = {
  ...PHASE1_SPEC,
  loanProducts: 25,
  securityLadders: [12, 120, 120, 120, 60, 60],
  nonMaturityProducts: 8,
};
