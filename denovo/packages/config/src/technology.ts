import { z } from 'zod';
import raw from '../data/costs/technology.json' with { type: 'json' };
import { PLATFORM_TIERS, PLATFORMS, type Platform, type PlatformTier } from './operations';
import { parseConfig, versioned } from './parse';
import { LOAN_FAMILIES } from './products';
import { STAFFED_FUNCTIONS } from './staffing';

const multiple = z.number().positive().max(5);
const share = z.number().min(0).max(1);
const money = z.number().min(0).max(100_000_000);
const months = z.number().int().min(1).max(36);
/** A figure for each tier. */
const byTier = z.strictObject(Object.fromEntries(PLATFORM_TIERS.map((tier) => [tier, multiple])) as Record<PlatformTier, typeof multiple>);
/** A fixed amount at opening prices and a rate on the bank's assets. */
const priced = z.strictObject({ fixed: money, perAssets: z.number().min(0).max(0.05) });

/** What an upgrade does once it is live; each a multiple of what the bank would have without it, 1 where left out. */
const upgradeEffects = z.strictObject({
  /** What a lender of each kind closes in a month. */
  lenders: z.partialRecord(z.enum(LOAN_FAMILIES), multiple).optional(),
  /** The share of approved loans of each kind that close. */
  pullThrough: z.partialRecord(z.enum(LOAN_FAMILIES), multiple).optional(),
  /** What a function's work calls for. */
  staff: z.partialRecord(z.enum(STAFFED_FUNCTIONS), multiple).optional(),
  /** The pace of selling to the bank's customers. */
  crossSell: multiple.optional(),
  /** The bank's pull on households' money that comes for the bank. */
  retailAppeal: multiple.optional(),
  /** The odds of an employee's or a borrower's fraud. */
  fraud: multiple.optional(),
  /** The base operational losses, and the errors staff short of their work make. */
  errors: multiple.optional(),
  /** The noise in what marketing sees of its results. */
  measurement: share.optional(),
  /** Marketing sees its true incremental results. */
  incremental: z.boolean().optional(),
});

const upgrade = z.strictObject({
  id: z.string().regex(/^[a-z][A-Za-z0-9]*$/),
  name: z.string().min(1),
  description: z.string().min(1),
  /** Months from the order until it is live. */
  months,
  /** What it costs once, as it is ordered, and a year to run once live. */
  oneTime: priced,
  yearly: priced,
  effects: upgradeEffects,
});
export type TechnologyUpgrade = z.infer<typeof upgrade>;

/** A platform's conversion to another tier: its months, a fixed fee at opening prices and a fee for each unit (a deposit account for the core, a digital user for digital banking; for loan origination the fixed fee is for each kind of loan the bank makes). */
const conversion = z.strictObject({ months, fixed: money, perUnit: z.number().min(0).max(1_000) });

/**
 * Technology (13_costs_staffing_operations.md §4; OWNER_DECISIONS.md 7.P1): the tier of each
 * platform as a choice, with what each tier does; converting a platform to another tier and
 * refreshing it; platforms that age; and the system upgrades a bank can buy. The platforms' prices
 * by tier are `costs/operations.json`'s.
 */
export const technologyConfigSchema = versioned(1, {
  /** The tier of each platform a bank opens on. */
  opening: z.strictObject(Object.fromEntries(PLATFORMS.map((platform) => [platform, z.enum(PLATFORM_TIERS)])) as Record<Platform, z.ZodEnum<{ basic: 'basic'; standard: 'standard'; premium: 'premium' }>>),
  /** What a function's work calls for, by the tier of the platform it works on. */
  staff: z.partialRecord(z.enum(STAFFED_FUNCTIONS), z.strictObject({ platform: z.enum(PLATFORMS), tiers: byTier })),
  /** By the loan origination system's tier: what a lender closes, and the share of approved loans that close. */
  lenders: byTier,
  pullThrough: byTier,
  /** By digital banking's tier: the pace of selling to the bank's customers. */
  crossSell: byTier,
  /** The odds of an outage, by the tiers of the core and digital banking (their mean); of a cyber incident, by digital banking's. */
  outage: byTier,
  cyber: byTier,
  conversion: z.strictObject({
    core: conversion,
    digital: conversion,
    origination: conversion,
    /** A refresh at the same tier: its share of a conversion's cost and of its months. */
    refresh: z.strictObject({ costShare: share, monthsShare: share }),
    /** What multiplies the odds of an outage while the core or digital banking converts. */
    outage: multiple,
  }),
  /**
   * Platforms age: fresh for `freshMonths`, then their fees rise `costPerYear` a year (to
   * `costMost` over) and the odds of their outages and of a cyber incident `hazardPerYear` (to
   * `hazardMost` times); the player is told once one reaches `toldAtMonths`.
   */
  aging: z.strictObject({ freshMonths: z.number().int().min(1).max(240), costPerYear: share, costMost: z.number().min(0).max(5), hazardPerYear: share, hazardMost: multiple, toldAtMonths: z.number().int().min(1).max(480) }),
  upgrades: z.array(upgrade).min(1),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  const ids = config.upgrades.map((entry) => entry.id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['upgrades'], message: 'each upgrade has an id of its own' });
  if (config.aging.hazardMost < 1) ctx.addIssue({ code: 'custom', path: ['aging', 'hazardMost'], message: 'age raises the odds, never lowers them' });
});
export type TechnologyConfig = z.infer<typeof technologyConfigSchema>;

export const technologyConfig: TechnologyConfig = parseConfig('costs/technology.json', technologyConfigSchema, raw);
