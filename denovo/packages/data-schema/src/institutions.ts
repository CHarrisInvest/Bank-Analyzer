import { z } from 'zod';

const index = z.number().int().nonnegative();

/** Where an institution's shares trade. `exchange` is set only when `listing` is "exchange". */
const listingFields = {
  listing: z.enum(['exchange', 'otc', 'private']),
  exchange: z.enum(['NYSE', 'NASDAQ', 'TXSE']).nullable(),
};

export const bankSchema = z.strictObject({
  /** InstId: position in CERT order. */
  id: index,
  /** Fictional name. */
  name: z.string().min(1),
  /** FDIC bank class: N national, NM state nonmember, SM state member, SB savings bank, SL savings and loan, OI insured branch of a foreign bank. */
  bkClass: z.enum(['N', 'NM', 'SM', 'SB', 'SL', 'OI']),
  regulator: z.enum(['OCC', 'FDIC', 'FED']),
  charter: z.enum(['state', 'federal']),
  /** HcId, or null for a bank with no holding company. */
  hc: index.nullable(),
  /** County index of the main office. */
  hqCounty: index,
  established: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** FDIC asset-concentration group (SPECGRP), 0-9. */
  specGroup: z.number().int().min(0).max(9),
  /** The bank's own shares; a bank owned by a listed holding company is "private" here. */
  ...listingFields,
  offices: z.number().int().positive(),
  /** Dollars, June 30 2026. */
  assets: z.number().nonnegative(),
  /** Deposits in dollars: the sum of the bank's offices in the Summary of Deposits. */
  deposits: z.number().nonnegative(),
  flags: z.strictObject({
    communityBank: z.boolean(),
    mutual: z.boolean(),
    industrial: z.boolean(),
    sCorp: z.boolean(),
    deNovo: z.boolean(),
    trustPowers: z.boolean(),
  }),
});

export const banksFileSchema = z.strictObject({ schemaVersion: z.literal(1), banks: z.array(bankSchema) });

export const holdingCompanySchema = z.strictObject({
  /** HcId: position in RSSD order. */
  id: index,
  name: z.string().min(1),
  type: z.enum(['BHC', 'FHC', 'SLHC']),
  foreignOwned: z.boolean(),
  ...listingFields,
  /** State index of the head office, when known. */
  hqState: index.nullable(),
  banks: z.array(index).min(1),
  /** Controlled non-bank entities by regulatory entity type (types and counts only). */
  nonbankSubs: z.array(z.strictObject({ type: z.string().min(1), count: z.number().int().positive() })),
});

export const holdingCompaniesFileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  holdingCompanies: z.array(holdingCompanySchema),
});

/** Columns of `institutions/branches.bin` (a column table; row index = BranchId). */
export const BRANCH_COLUMNS = [
  { name: 'inst', type: 'u16' },
  { name: 'county', type: 'u16' },
  { name: 'x', type: 'f32' },
  { name: 'y', type: 'f32' },
  /** FDIC BRSERTYP: 11 full service, 12 retail, 13 cyber, 21 administrative, 22 military, 23 drive-through, 29 mobile, 30 trust. */
  { name: 'serviceType', type: 'u8' },
  { name: 'main', type: 'u8' },
  { name: 'establishedYear', type: 'u16' },
  /** Deposits as reported in the Summary of Deposits, dollars. */
  { name: 'deposits', type: 'f64' },
] as const;

export type Bank = z.infer<typeof bankSchema>;
export type BanksFile = z.infer<typeof banksFileSchema>;
export type HoldingCompany = z.infer<typeof holdingCompanySchema>;
export type HoldingCompaniesFile = z.infer<typeof holdingCompaniesFileSchema>;
