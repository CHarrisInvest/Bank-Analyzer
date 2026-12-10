import { z } from 'zod';
import complianceRaw from '../data/regulation/compliance.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { SEGMENTS } from './products';

/** The compliance programs a bank runs (10 §12), in the order they are kept. */
export const COMPLIANCE_PROGRAMS = ['bsaAml', 'consumer', 'itCyber', 'thirdParty', 'privacy'] as const;
export type ComplianceProgram = (typeof COMPLIANCE_PROGRAMS)[number];

/**
 * What examiners find (10 §6.2-§6.3): each a condition the bank must come to meet by a deadline.
 * The first nine are read from the books; the last five are the programs', found by chance where
 * a program is weak.
 */
export const FINDING_KINDS = ['liquidityLimits', 'rateRiskLimits', 'depositAssumptions', 'investmentPolicy', 'capitalAllIn', 'concentration', 'propertyHeld', 'partnerOversight', 'allowance', ...COMPLIANCE_PROGRAMS] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

/** What a program's cost turns on, beyond a fixed amount: balances, dollars. */
export const COMPLIANCE_DRIVERS = ['assets', 'deposits', 'loans', 'householdLoans'] as const;
export type ComplianceDriver = (typeof COMPLIANCE_DRIVERS)[number];

const share = z.number().min(0).max(1);
const lineId = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const money = z.number().min(0);

const programSchema = z.strictObject({
  /** The operating cost line what the program buys from vendors is booked to. */
  line: lineId,
  /** The share of what the program calls for that is people of the risk and compliance function (`costs/staffing.json`); the rest is bought from vendors (Phase 7 stage 2: 7.P2). Partners' part is all bought. */
  staffShare: share,
  /** What the bank's size calls for, a year: a fixed amount at opening prices and rates on balances. */
  fixed: money,
  perDollar: z.partialRecord(z.enum(COMPLIANCE_DRIVERS), z.number().min(0).max(0.01)),
  /** What each partner program the bank runs adds, a year, at opening prices: complexity beyond size. */
  perPartner: money,
  /** The odds of a finding on the program at a full-scope exam, where it is run as the bank's size and complexity call for. */
  findingOdds: share,
  /** A civil money penalty, dollars: a fixed amount and a rate on assets. */
  penalty: z.strictObject({ fixed: money, perAssets: z.number().min(0).max(0.01) }),
});

/** Compliance programs, examiners' findings and civil money penalties (10 §6.2-§6.3, §12). */
export const complianceConfigSchema = versioned(1, {
  source: z.string().min(1),
  programs: z.strictObject(Object.fromEntries(COMPLIANCE_PROGRAMS.map((id) => [id, programSchema])) as Record<ComplianceProgram, typeof programSchema>),
  /** The kinds of borrower whose loans the rules on consumer lending cover. */
  householdSegments: z.array(z.enum(SEGMENTS)).min(1),
  /** What the bank spends on a program, as a share of what its size and complexity call for: the standard is what examiners expect. */
  level: z.strictObject({ lowest: z.number().positive(), highest: z.number().positive(), standard: z.number().positive() }).refine((l) => l.lowest <= l.standard && l.standard <= l.highest, 'the standard lies between the lowest and the highest'),
  /** The share of the gap between where a program stands and what is spent on it that a month closes: a program is built, and run down, over months. */
  buildPace: z.number().positive().max(1),
  /** The odds of a finding on a program are its own odds times its standing to the power of minus `elasticity`, never more than `highest`: more spending buys less and less. */
  odds: z.strictObject({ elasticity: z.number().min(0).max(10), highest: share }),
  /** A finding on a program is met once the program has stood at the standard or above for `months` months in a row; it costs `shareOfYear` of a year of the program, once, on `line`. */
  remediation: z.strictObject({ months: z.number().int().min(1).max(36), shareOfYear: z.number().min(0).max(2), line: lineId }),
  /** A civil money penalty: drawn at an exam with `odds` for each program standing under `below`, and with `pastDueOdds` when a finding on a program passes its deadline unmet. */
  penalties: z.strictObject({ below: z.number().positive().max(1), odds: share, pastDueOdds: share }),
  findings: z.strictObject(Object.fromEntries(FINDING_KINDS.map((kind) => [kind, z.strictObject({ deadlineMonths: z.number().int().min(1).max(60) })])) as Record<FindingKind, z.ZodObject<{ deadlineMonths: z.ZodNumber }>>),
  /** What management's findings metric counts: a finding of the exam one each, an earlier one still open `earlierOpen`, one past its deadline `pastDue`. */
  findingsScore: z.strictObject({ earlierOpen: z.number().min(0), pastDue: z.number().min(0) }),
  /** The most months property taken in foreclosure may be held. */
  propertyHoldingMonths: z.number().int().min(12).max(240),
  /** What third-party risk oversees at the standard: a year's lending through partners as a share of tier 1 capital, in proportion to where the program stands. */
  partnerOversight: z.strictObject({ ofTier1: z.number().positive() }),
  /** Examiners require a build where the allowance stands under what the model calls for by more than this share. */
  allowanceShortfall: share,
  /** Examiners find capital all in wanting under this ratio of tangible equity, marks and all, to assets. */
  capitalAllInBelow: share,
  /**
   * The guidance on commercial real estate (07 §7.4): beyond the lines of `credit/pd-lgd.json`'s
   * `concentration`, commercial real estate counts only where it has grown by `growth` over
   * `growthQuarters` quarters. A bank past the guidance spends on heightened risk management.
   */
  concentration: z.strictObject({
    growthQuarters: z.number().int().min(1).max(40),
    growth: z.number().min(0),
    stepUp: z.strictObject({ fixed: money, perPropertyLoans: z.number().min(0).max(0.01), line: lineId }),
  }),
  /** Closed findings and penalties kept for the record. */
  historyKept: z.number().int().min(1).max(200),
});
export type ComplianceConfig = z.infer<typeof complianceConfigSchema>;
export const complianceConfig: ComplianceConfig = parseConfig('regulation/compliance.json', complianceConfigSchema, complianceRaw);
