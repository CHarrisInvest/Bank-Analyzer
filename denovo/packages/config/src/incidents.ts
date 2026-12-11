import { z } from 'zod';
import raw from '../data/costs/incidents.json' with { type: 'json' };
import { COMPLIANCE_PROGRAMS } from './compliance';
import { BACK_OFFICE_FUNCTIONS } from './operations';
import { parseConfig, versioned } from './parse';
import { LOAN_FAMILIES } from './products';
import { STAFF_POSTURES, STAFFED_FUNCTIONS } from './staffing';

/**
 * The operational incidents a bank can meet (13 §9; appendix B §13), in the order the state keeps
 * them: a material cyber incident, an outage of the core or digital banking of more than a day, an
 * employee's or a borrower's fraud, a wire fraud loss, a lawsuit, a reputation event (social media,
 * fee backlash, a creator's post), and the departure of a producer team.
 */
export const INCIDENT_KINDS = ['cyber', 'outage', 'fraud', 'wireFraud', 'lawsuit', 'reputation', 'keyPerson'] as const;
export type IncidentKind = (typeof INCIDENT_KINDS)[number];

const share = z.number().min(0).max(1);
const odds = z.number().min(0).max(1);
const elasticity = z.number().min(0).max(5);
const money = z.number().min(0).max(100_000_000);
const points = z.number().min(0).max(20);
/** What an incident costs: a fixed amount at opening prices and a rate on assets, drawn around it within a lognormal `spread`. */
const severity = z.strictObject({ fixed: money, perAssets: z.number().min(0).max(0.05), spread: z.number().min(0).max(3) });
/** The points it strikes from each score at once. */
const satisfaction = z.strictObject({ retail: points, commercial: points });
const program = z.enum(COMPLIANCE_PROGRAMS);
/** What every kind is: its base odds a year, what it costs, what it does to satisfaction and the program whose odds of a finding it raises. */
const kind = { annual: odds, severity, satisfaction, program };

/**
 * Operational losses and incidents (13_costs_staffing_operations.md §9; appendix B §13;
 * OWNER_DECISIONS.md 7.P7): a base loss rate on what each business runs on, expected every month
 * and drawn around it in the game; the tail events, drawn in the game alone, at their base odds
 * scaled by size, staffing, controls, growth, third parties and what each kind turns on; what each
 * costs and does to satisfaction and to examiners' findings; and what examiners read of staffing
 * and the back office.
 */
export const incidentsConfigSchema = versioned(1, {
  /** The base losses a year: dollars for each deposit account, at opening prices, and a rate on each kind of loan's balances; drawn in the game within a lognormal `noise`. */
  base: z.strictObject({ perAccount: money, perLoans: z.strictObject(Object.fromEntries(LOAN_FAMILIES.map((f) => [f, z.number().min(0).max(0.05)])) as Record<(typeof LOAN_FAMILIES)[number], z.ZodNumber>), noise: z.number().min(0).max(2) }),
  /** Errors: the share the functions named stand short of what their work calls for, `perShort` times it, multiplies the base losses and the odds of fraud, to `most`. */
  errors: z.strictObject({ functions: z.array(z.enum(STAFFED_FUNCTIONS)).min(1), perShort: z.number().min(0).max(20), most: z.number().min(1).max(10) }),
  /** Growth: assets over a year past `from` multiply them by 1 plus `perShare` of the share past it, to `most`. */
  growth: z.strictObject({ from: z.number().min(0).max(5), perShare: z.number().min(0).max(10), most: z.number().min(1).max(10) }),
  /** Controls: the back office's quality against a vendor's (`reference`), and how examiners weigh each function's (`weights`). */
  controls: z.strictObject({ reference: z.number().positive().max(1), weights: z.partialRecord(z.enum(BACK_OFFICE_FUNCTIONS), share) }),
  /** Size: every kind's odds but a cyber incident's are multiplied by assets over `reference` to `elasticity`, within the bounds. */
  size: z.strictObject({ reference: z.number().positive(), elasticity, lowest: z.number().positive().max(1), highest: z.number().min(1).max(10) }),
  kinds: z.strictObject({
    /** Odds from `annual` at `from` dollars of assets to `largest` at `to`, on the logarithm of assets; IT security's quality, the IT and cyber program, vendors past `vendorsFree` and partners' programs. */
    cyber: z.strictObject({ ...kind, largest: odds, from: z.number().positive(), to: z.number().positive(), security: elasticity, programElasticity: elasticity, vendorsFree: z.number().int().min(0).max(100), perVendor: share, perPartner: share }),
    /** IT security's quality. */
    outage: z.strictObject({ ...kind, security: elasticity }),
    /** Internal audit's and loan review's quality. */
    fraud: z.strictObject({ ...kind, audit: elasticity, loanReview: elasticity }),
    /** Internal audit's quality and the BSA/AML program. */
    wireFraud: z.strictObject({ ...kind, audit: elasticity, programElasticity: elasticity }),
    /** The consumer compliance program, complaints and teasers. */
    lawsuit: z.strictObject({ ...kind, programElasticity: elasticity, complaints: elasticity, perTeaser: z.number().min(0).max(10) }),
    /** Complaints, teasers and what fees take off satisfaction. */
    reputation: z.strictObject({ ...kind, complaints: elasticity, perTeaser: z.number().min(0).max(10), perFeePoint: z.number().min(0).max(1) }),
    /** For each kind of loan the bank lends in with lenders on staff: the share of its lenders who leave, and the lending posture. */
    keyPerson: z.strictObject({ annual: odds, share, satisfaction, postures: z.strictObject(Object.fromEntries(STAFF_POSTURES.map((p) => [p, z.number().positive().max(5)])) as Record<(typeof STAFF_POSTURES)[number], z.ZodNumber>) }),
  }),
  /** Each incident on a program since the last exam multiplies its odds of a finding there by 1 plus `perIncident`, to `most`. */
  findingOdds: z.strictObject({ perIncident: z.number().min(0).max(10), most: z.number().min(1).max(10) }),
  /** The functions examiners read for one held short of its work for long. */
  lean: z.strictObject({ functions: z.array(z.enum(STAFFED_FUNCTIONS)).min(1) }),
  /** Incidents kept in the record. */
  historyKept: z.number().int().min(1).max(200),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  const { cyber } = config.kinds;
  if (!(cyber.to > cyber.from)) ctx.addIssue({ code: 'custom', path: ['kinds', 'cyber', 'to'], message: 'the odds run from a smaller bank to a larger' });
  const weights = Object.values(config.controls.weights).reduce((sum, value) => sum + (value ?? 0), 0);
  if (Math.abs(weights - 1) > 1e-9) ctx.addIssue({ code: 'custom', path: ['controls', 'weights'], message: 'the weights add up to one' });
});
export type IncidentsConfig = z.infer<typeof incidentsConfigSchema>;

export const incidentsConfig: IncidentsConfig = parseConfig('costs/incidents.json', incidentsConfigSchema, raw);
