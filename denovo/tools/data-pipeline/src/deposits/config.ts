import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { DEPOSIT_MODELS } from '@denovo/data-schema';

const fraction = z.number().min(0).max(1);
const positive = z.number().positive();

export const depositsConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** Deposit potential per county (02_data_pipeline.md §4.1). */
  potential: z.strictObject({
    /** Employees counted per establishment of each County Business Patterns size class, smallest first. */
    sizeClassWeights: z.array(positive).length(8),
    /** A county is left out of the fit when more than this share of its deposits is in banks of `excludedModels`. */
    maxExcludedShare: fraction,
    excludedModels: z.array(z.enum(DEPOSIT_MODELS)),
    /** Huber tuning constant, in robust standard deviations. */
    huberK: positive,
    /** Residuals are compared after dividing by personal income raised to this power. */
    scaleExponent: fraction,
    maxIterations: z.number().int().positive(),
  }),
  /** Deposit model rules (§4.2). */
  classification: z.strictObject({
    custodialMaxOffices: z.number().int().positive(),
    custodialMinDeposits: positive,
    custodialSpecGroups: z.array(z.number().int()),
    brokerageMaxOffices: z.number().int().positive(),
    cardSpecGroup: z.number().int(),
    industrialMaxOffices: z.number().int().positive(),
    digitalMinDepositsPerOffice: positive,
    digitalMaxOffices: z.number().int().positive(),
    /** FDIC service type of an internet office. */
    cyberServiceType: z.number().int(),
    digitalMinCyberShare: fraction,
    moneyCenterMinDeposits: positive,
    /**
     * Words looked for in the real name of a bank or its holding company, at build time only.
     * A match assigns the model before any other rule.
     */
    nameKeywords: z.array(z.strictObject({ model: z.enum(DEPOSIT_MODELS), keywords: z.array(z.string().min(1)).min(1) })),
  }),
  /** Local and relocatable deposits of each office (§4.3). */
  split: z.strictObject({
    /** Upper bounds of the county population tiers; the last tier is open-ended. */
    populationTiers: z.array(positive).min(1),
    /** FDIC service type of a full-service office. */
    fullServiceType: z.number().int(),
    capQuantile: fraction,
    kLocal: positive,
    /** Local deposits of an office of a non-branch bank, as a share of its county's potential. */
    nonBranchLocalShare: fraction,
  }),
  /** Where relocatable deposits go (§4.4). */
  reallocation: z.strictObject({
    /** A money-center bank present in at least this many states is spread over the whole country. */
    nationalFootprintStates: z.number().int().positive(),
    /**
     * County GDP columns left out of the corporate weight: output booked where it is extracted,
     * not where the companies that hold the deposits are.
     */
    corporateGdpExcluded: z.array(z.string().min(1)),
    /** Exponent on county median household income relative to the national median in the digital weight. */
    digitalIncomeExponent: z.number().nonnegative(),
  }),
  creditUnions: z.strictObject({
    /** NCUA credit union types kept (1 federal, 2 federally insured state). */
    insuredTypes: z.array(z.number().int()).min(1),
    mainOfficeWeight: positive,
  }),
  unbanked: z.strictObject({ potentialBalance: positive }),
  /** County deposit segments (§4.7). */
  segments: z.strictObject({
    /** Share of consumer savings and money market balances treated as high-balance wealth. */
    wealthShareOfConsumerSavings: fraction,
    /** Share of time deposits over $250,000 treated as high-balance wealth; the rest is commercial. */
    wealthShareOfLargeTime: fraction,
    /** Share of business balances held by small businesses. */
    smallBusinessShareOfBusiness: fraction,
    /** Largest establishment size class (position in the size classes) counted as small business. */
    smallBusinessMaxSizeClass: z.number().int().min(0).max(7),
    iterations: z.number().int().positive(),
  }),
  gates: z.strictObject({
    /** Dollars. */
    conservationTolerance: positive,
    perCapitaMaxOverMedian: positive,
    /** Counties with fewer people are left out of the per-capita test. */
    perCapitaMinPopulation: z.number().nonnegative(),
    /** County codes allowed above the per-capita limit, each with the reason. */
    perCapitaAllow: z.array(z.strictObject({ fips: z.string().regex(/^\d{5}$/), reason: z.string().min(1) })),
    minLogCorrelation: fraction,
    /** Total shares and deposits of federally insured credit unions (22_calibration_and_validation.md §2). */
    creditUnionShares: z.strictObject({ target: positive, tolerance: fraction }),
    /** Largest share of credit union offices in the United States that may fail to resolve to a county. */
    maxUnresolvedOfficeShare: fraction,
  }),
});
export type DepositsConfig = z.infer<typeof depositsConfigSchema>;

export async function loadDepositsConfig(): Promise<DepositsConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'deposit-tam.json');
  return depositsConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}
