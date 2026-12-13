import { z } from 'zod';
import raw from '../data/costs/staffing.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { LOAN_FAMILIES } from './products';

/** The functions a bank is staffed by (13_costs_staffing_operations.md §2), in the order they are kept. Lending's people are its lenders, by kind of loan. */
export const STAFF_FUNCTIONS = ['executive', 'finance', 'riskCompliance', 'creditAdministration', 'lending', 'operations', 'branches', 'technology', 'support'] as const;
export type StaffFunction = (typeof STAFF_FUNCTIONS)[number];
/** The functions whose headcount is read from the bank's size and books; lending's is its lenders. */
export const STAFFED_FUNCTIONS = STAFF_FUNCTIONS.filter((id): id is Exclude<StaffFunction, 'lending'> => id !== 'lending');
export type StaffedFunction = (typeof STAFFED_FUNCTIONS)[number];
/** How fully a function is staffed against what its work calls for (13 §2.2). */
export const STAFF_POSTURES = ['lean', 'standard', 'generous'] as const;
export type StaffPosture = (typeof STAFF_POSTURES)[number];

const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const share = z.number().min(0).max(1);
const fte = z.number().min(0).max(10_000);
const rate = z.number().min(0).max(1);
const perFamily = <T extends z.ZodType>(item: T) => z.strictObject(Object.fromEntries(LOAN_FAMILIES.map((family) => [family, item])) as Record<(typeof LOAN_FAMILIES)[number], T>);

const role = z.strictObject({
  name: z.string().min(1),
  /** Dollars a year before the loading, at a bank of `pay.reference` where wages are the nation's average. */
  salary: z.number().positive().max(10_000_000),
  /** How pay rises with the bank's size, in place of `pay.elasticity`. */
  elasticity: z.number().min(0).max(1).optional(),
});

/**
 * What a function's work calls for, in full-time employees: a fixed number, and so many for each
 * $1 million of assets, of loans by kind and for each thousand deposit accounts, each branch and
 * loan production office, in dollars of the bank's opening; `doublings` more for each time assets
 * double past a size (layers of management); `ofOthers` a share of every other function's people.
 */
const staffedFunction = z
  .strictObject({
    name: z.string().min(1),
    /** Who does the work: each role's share of the function's people. */
    roles: z.record(id, share),
    fixed: fte.optional(),
    perAssets: rate.optional(),
    perDepositAccounts: z.number().min(0).max(100).optional(),
    perLoans: z.partialRecord(z.enum(LOAN_FAMILIES), rate).optional(),
    perBranch: fte.optional(),
    perLoanOffice: fte.optional(),
    doublings: z.strictObject({ from: z.number().positive(), each: fte }).optional(),
    ofOthers: share.optional(),
  })
  .refine((f) => Math.abs(Object.values(f.roles).reduce((sum, value) => sum + value, 0) - 1) < 1e-9, { path: ['roles'], message: 'the roles’ shares sum to 1' });

/**
 * Staffing (13_costs_staffing_operations.md §2; appendix B §9.1): the roles and what each is paid,
 * the functions and what their work turns on, lenders and what one closes, how pay moves with
 * size, place and time, and how fast headcount follows what is needed. No person is kept one by
 * one: a function's people are a number, and its pay their roles' average.
 */
export const staffingConfigSchema = versioned(1, {
  /** The expense line of `costs/opex.json` pay, commissions and severance are booked to. */
  line: id,
  roles: z.record(id, role),
  functions: z.strictObject(Object.fromEntries(STAFFED_FUNCTIONS.map((fn) => [fn, staffedFunction])) as Record<StaffedFunction, typeof staffedFunction>),
  lenders: z.strictObject({
    /** The role a lender of each kind of loan is paid as. */
    roles: perFamily(id),
    /** What one lender closes in a month, dollars of the bank's opening. */
    closesPerMonth: perFamily(z.number().positive()),
    /** The lenders a bank keeps for each kind of loan it makes, however little it lends: at its head office, for each branch and for each loan production office. */
    fixed: perFamily(fte),
    perBranch: perFamily(fte),
    perLoanOffice: perFamily(fte),
    /** The share of their time lenders are kept busy: a bank hires lenders for what it is asked to close over this. */
    targetUse: z.number().positive().max(1),
    /** The share of the gap to the latest month's loans ready to close that what lenders are hired for closes each month, as it rises and as it falls: a bank hires when its lenders are busy and lets them go reluctantly. */
    smoothing: z.strictObject({ up: z.number().positive().max(1), down: z.number().positive().max(1) }),
  }),
  /** A loan officer's commission on every loan closed on the collateral named, as a share of the loan. */
  commission: z.strictObject({ rate: share, collateral: z.array(id).min(1) }),
  /**
   * Pay: a role's salary times the loading (taxes and benefits), times the bank's assets over
   * `reference` to the power of the role's elasticity (or this one), held within `lowest` and
   * `highest`; then the wage index of where its people work and the raises since the bank opened.
   */
  pay: z.strictObject({ loading: z.number().min(1).max(2), reference: z.number().positive(), elasticity: z.number().min(0).max(1), lowest: z.number().positive(), highest: z.number().positive() }).refine((p) => p.lowest <= 1 && p.highest >= 1, 'the bounds hold 1'),
  /** A county's wage index: its business payroll per employee against the nation's, to `exponent`, within the bounds; 1 where the game has no county figures. */
  wageIndex: z.strictObject({ exponent: z.number().min(0).max(2), lowest: z.number().positive(), highest: z.number().positive() }).refine((w) => w.lowest <= 1 && w.highest >= 1, 'the bounds hold 1'),
  /**
   * The raise every January (`monthOfYear`): consumer inflation over the last year, and
   * `perSlack` for each point unemployment stands under its natural rate, within the bounds;
   * `frozen` a year in a game whose economy is frozen.
   */
  raises: z.strictObject({ monthOfYear: z.number().int().min(1).max(12), perSlack: z.number().min(0).max(5), lowest: z.number().min(-0.1).max(0.1), highest: z.number().min(0).max(0.3), frozen: z.number().min(-0.1).max(0.3) }),
  /** Each posture's headcount, as a share of what the work calls for. */
  postures: z.strictObject(Object.fromEntries(STAFF_POSTURES.map((posture) => [posture, z.number().positive().max(2)])) as Record<StaffPosture, z.ZodNumber>),
  /**
   * How headcount follows what is needed: the months a gap takes to fill (a month fills its
   * reciprocal), for lenders and for everyone else. Where a function has more people than it
   * needs, `turnover` of them leave a month and are not replaced; past `keepOver` over what is
   * needed it is cut down to it, each cut paid `severanceMonths` of its pay.
   */
  hiring: z.strictObject({ staffMonths: z.number().min(1).max(24), producerMonths: z.number().min(1).max(24), turnover: z.number().min(0).max(0.2), keepOver: z.number().min(0).max(1), severanceMonths: z.number().min(0).max(24) }),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  const roles = new Set(Object.keys(config.roles));
  for (const [fn, entry] of Object.entries(config.functions)) {
    for (const name of Object.keys(entry.roles)) if (!roles.has(name)) ctx.addIssue({ code: 'custom', path: ['functions', fn, 'roles', name], message: `no role ${name}` });
  }
  for (const [family, name] of Object.entries(config.lenders.roles)) if (!roles.has(name)) ctx.addIssue({ code: 'custom', path: ['lenders', 'roles', family], message: `no role ${name}` });
  if (config.postures.lean > config.postures.standard || config.postures.standard > config.postures.generous) ctx.addIssue({ code: 'custom', path: ['postures'], message: 'lean, standard and generous in order' });
});
export type StaffingConfig = z.infer<typeof staffingConfigSchema>;

export const staffingConfig: StaffingConfig = parseConfig('costs/staffing.json', staffingConfigSchema, raw);
