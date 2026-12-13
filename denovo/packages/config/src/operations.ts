import { z } from 'zod';
import raw from '../data/costs/operations.json' with { type: 'json' };
import { OFFICE_KINDS, type OfficeKind } from './network';
import { parseConfig, versioned } from './parse';
import { LOAN_FAMILIES } from './products';
import { STAFFED_FUNCTIONS } from './staffing';

/** The platforms a bank runs on (13 §4; appendix B §9.3): its core, its digital banking and its loan origination system, priced by tier. */
export const PLATFORMS = ['core', 'digital', 'origination'] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_TIERS = ['basic', 'standard', 'premium'] as const;
export type PlatformTier = (typeof PLATFORM_TIERS)[number];

/** The back-office functions a bank runs itself or buys from a vendor (13 §3). */
export const BACK_OFFICE_FUNCTIONS = ['internalAudit', 'loanReview', 'itSecurity', 'almModeling', 'payroll'] as const;
export type BackOfficeFunction = (typeof BACK_OFFICE_FUNCTIONS)[number];
/** How a back-office function is run, by position. */
export const SOURCINGS = ['outsourced', 'inHouse'] as const;
export type Sourcing = (typeof SOURCINGS)[number];

const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const money = z.number().min(0).max(1_000_000_000);
const rate = z.number().min(0).max(0.05);
const share = z.number().min(0).max(1);
const fte = z.number().min(0).max(1_000);

/** A space's size and what it costs to run beside its rent, a year at opening prices. */
const office = z.strictObject({
  squareFeet: z.number().positive().max(100_000),
  /** Utilities, upkeep, security and the furniture and fittings worn out, booked to premises. */
  operating: money,
  /** Cash moved, supplies and the like, booked to other operating expenses. */
  other: money,
  atms: z.number().int().min(0).max(20),
});

const tierPrice = z.strictObject({ monthly: money, perUnit: z.number().min(0).max(1_000) });
const tiers = z.strictObject(Object.fromEntries(PLATFORM_TIERS.map((tier) => [tier, tierPrice])) as Record<PlatformTier, typeof tierPrice>);

/**
 * What a back-office function costs bought from a vendor (a fixed fee and rates on the bank's
 * assets, loans and people), and run by the bank itself (people in one of its functions, and
 * what it buys beside them); and how well it is done either way.
 */
const backOffice = z.strictObject({
  name: z.string().min(1),
  outsourced: z.strictObject({ fixed: money, perAssets: rate.optional(), perLoans: rate.optional(), perEmployee: money.optional(), quality: share }),
  inHouse: z.strictObject({
    function: z.enum(STAFFED_FUNCTIONS),
    /** People: a fixed number, and so many for each $1 million of assets and of loans, and for each hundred employees, in dollars of the bank's opening. */
    fixed: fte,
    perAssets: z.number().min(0).max(1).optional(),
    perLoans: z.number().min(0).max(1).optional(),
    perHundredEmployees: z.number().min(0).max(100).optional(),
    /** Software and the like bought beside the people, a year at opening prices. */
    tools: money,
    /** How well the bank does it itself: from `lowest` at `from` dollars of assets to `highest` at `to`, on the logarithm of assets. */
    quality: z.strictObject({ lowest: share, highest: share, from: z.number().positive(), to: z.number().positive() }).refine((q) => q.to > q.from && q.highest >= q.lowest, 'quality rises from the smaller size to the larger'),
  }),
});

/**
 * Premises, vendors and the back office (13_costs_staffing_operations.md §3, §4, §6, §7;
 * appendix B §9.2-§9.3): what the bank's space costs where it is, the platforms it runs on, the
 * functions it buys or runs itself, its board, its insurance and what each person and each
 * account costs to keep. Each is booked to an operating cost line of `costs/opex.json`.
 */
export const operationsConfigSchema = versioned(1, {
  /** The cost lines of `costs/opex.json` the parts are booked to. */
  lines: z.strictObject({ premises: id, platforms: id, professional: id, other: id }),
  /**
   * The price of space in a county: its price parity for housing (1 the nation's) to `exponent`,
   * within the bounds, times a rent a square foot a year at the nation's price; 1 where the game
   * has no county figures.
   */
  space: z.strictObject({ exponent: z.number().min(0).max(2), lowest: z.number().positive(), highest: z.number().positive(), officeRent: money, branchRent: money }).refine((s) => s.lowest <= 1 && s.highest >= 1, 'the bounds hold 1'),
  /**
   * The head office: the seats it leases for the people who work there (everyone but branch
   * staff and the lenders of loan production offices), at least `minSeats`, leased with `room`
   * to grow; once its people reach `expandAt` of its seats more is leased, ready `leadMonths`
   * later and fitted out at `fitOut` a square foot. Past its seats it is crowded: the functions
   * there need `productivity` more people for each share over, up to `most` over.
   */
  headquarters: z.strictObject({
    squareFeetPerSeat: z.number().positive().max(1_000),
    minSeats: z.number().int().min(1).max(10_000),
    room: z.number().min(0).max(2),
    expandAt: z.number().positive().max(2),
    leadMonths: z.number().int().min(1).max(24),
    fitOut: money,
    /**
     * Past its seats: `productivity` more people for each share over, up to `most` over; and, for
     * each share over, `turnover` of its people leaving a month beyond the usual, each replaced at
     * `replacement` of a year's pay (recruiting and training: 7.2.8).
     */
    crowding: z.strictObject({ productivity: z.number().min(0).max(2), most: z.number().min(0).max(1), turnover: share, replacement: z.number().min(0).max(2) }),
    /** Space bought or built for the head office (13 §6): its months and price a square foot at the nation's price of space, opening prices, fitted out beside; `landShare` of the price is land. */
    own: z.strictObject({
      buy: z.strictObject({ leadMonths: z.number().int().min(1).max(36), pricePerSquareFoot: money }),
      build: z.strictObject({ leadMonths: z.number().int().min(1).max(36), pricePerSquareFoot: money }),
      landShare: share,
    }),
  }),
  offices: z.strictObject(Object.fromEntries(OFFICE_KINDS.map((kind) => [kind, office])) as Record<OfficeKind, typeof office>),
  /** An automated teller machine, a year all in, booked to premises. */
  atm: money,
  /** Computers, telephones and furniture for each employee, a year, booked to premises. */
  equipment: money,
  platforms: z.strictObject({
    /** The core, a month: a fixed fee and a fee for each deposit account. */
    core: tiers,
    /** Digital banking, a month: a fixed fee and a fee for each user; users for each deposit account. */
    digital: tiers,
    usersPerAccount: z.number().min(0).max(5),
    /** The loan origination system, a month for each kind of loan the bank makes: a fixed fee and a fee for each application. */
    origination: tiers,
    /** A typical application by kind of loan, dollars of the bank's opening: what counts the applications from the dollars asked for. */
    applicationSize: z.strictObject(Object.fromEntries(LOAN_FAMILIES.map((family) => [family, z.number().positive()])) as Record<(typeof LOAN_FAMILIES)[number], z.ZodNumber>),
  }),
  backOffice: z.strictObject(Object.fromEntries(BACK_OFFICE_FUNCTIONS.map((fn) => [fn, backOffice])) as Record<BackOfficeFunction, typeof backOffice>),
  /** The audit of the financial statements, and legal and other advice: a fixed amount and a rate on assets, booked to professional fees. */
  audit: z.strictObject({ fixed: money, perAssets: rate }),
  advice: z.strictObject({ fixed: money, perAssets: rate }),
  /**
   * The board (13 §2.4): `directors`, one more for each doubling of assets past `from`, to
   * `most`; each paid `fee` a year at a bank of `reference`, times its size over that to
   * `elasticity`, no less than `lowest` of it. Booked to other operating expenses.
   */
  board: z.strictObject({ directors: z.number().int().min(1).max(30), from: z.number().positive(), most: z.number().int().min(1).max(30), fee: money, reference: z.number().positive(), elasticity: z.number().min(0).max(1), lowest: z.number().positive().max(1) }),
  /** Insurance beside deposit insurance (directors and officers, the fidelity bond): a fixed amount and a rate on assets. */
  insurance: z.strictObject({ fixed: money, perAssets: rate }),
  /** What each employee costs beside pay and a desk (travel, training, telephones, supplies, dues), and each deposit account (statements, postage, printing), a year. */
  perEmployee: money,
  perAccount: z.number().min(0).max(1_000),
  /**
   * Phase 7's acceptance check (`pnpm sim:calibrate --layer operations`; 13 §8; OWNER_DECISIONS 7.P10): the player's bank's efficiency ratio and
   * its noninterest expense over its average assets, each over the year, between the 25th and 75th percentiles of the banks of its size as
   * filed, at each year's end it reaches `fromAssets` dollars from its `fromMonth`th month on (a de novo stands above them in its first years,
   * as the banks opened since 2022 do). And the deposits a leased full-service branch breaks even at, at mid-cycle margins, in a county at the
   * median price of space and in dollars of the start, within `breakEven` (13 §7.2: $40 to $70 million) at each year's end.
   */
  check: z.strictObject({ fromAssets: z.number().min(0), fromMonth: z.number().int().min(0).max(240), breakEven: z.tuple([z.number().min(0), z.number().min(0)]) }).refine((c) => c.breakEven[0] <= c.breakEven[1], 'the break-even runs from its lowest to its highest'),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  if (config.headquarters.expandAt > 1 + config.headquarters.room) ctx.addIssue({ code: 'custom', path: ['headquarters', 'expandAt'], message: 'more space is leased before the people reach what a new lease leaves room for' });
  if (config.board.most < config.board.directors) ctx.addIssue({ code: 'custom', path: ['board', 'most'], message: 'no fewer than the directors a bank starts with' });
});
export type OperationsConfig = z.infer<typeof operationsConfigSchema>;

export const operationsConfig: OperationsConfig = parseConfig('costs/operations.json', operationsConfigSchema, raw);
