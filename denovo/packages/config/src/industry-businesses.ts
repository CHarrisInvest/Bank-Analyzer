import { z } from 'zod';
import raw from '../data/industry/businesses.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/** A column of `institutions/seeds.bin`. */
const column = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);
const share = z.number().min(0).max(1);

/** The businesses the other banks' filings show, in the order their state keeps them. */
export const INDUSTRY_FAMILIES = ['accounts', 'trust', 'brokerageInsurance', 'mortgageBanking', 'trading'] as const;
export type IndustryFamily = (typeof INDUSTRY_FAMILIES)[number];
/** Business lines of the catalog (12 §3). */
const CATALOG_LINES = 42;

const family = z.strictObject({
  /** The filed line its income is. */
  column,
  /** For each dollar of income: what is paid away at once, and what its own people cost. */
  payout: share,
  people: share,
});

/**
 * Where the other banks' fee income comes from (14 §§2.2, 4.1 to 4.5; Phase 9 Stage 34): five
 * businesses their filings show, what each costs, and how they hire, start and close. Used in a
 * game alone; a replay of the banks' past keeps their fees and costs as filed.
 */
export const industryBusinessesConfigSchema = versioned(1, {
  /** For proof only, and no setting of the player's: off, every bank earns its filed share of assets. */
  on: z.boolean(),
  families: z.strictObject({ accounts: family, trust: family, brokerageInsurance: family, mortgageBanking: family, trading: family }),
  /** What the seeds say of a family's volume: client assets, trading assets, home loans, and those of them held away from the bank's offices. */
  columns: z.strictObject({ clientAssets: column, tradingAssets: column, homeLoans: column, homeLoansAway: column }),
  /** The most of a bank's filed costs its families may be. */
  costs: z.strictObject({ most: share }),
  /** People by the quarter: the most added and let go in one, and the work they can do over their usual. */
  capacity: z.strictObject({ hire: share, cut: share, overtime: share }),
  entry: z.strictObject({
    families: z.array(z.enum(INDUSTRY_FAMILIES)),
    /** Odds a year of a start, as a share of how common the business is among banks of its kind; and how few banks are too few to be a kind. */
    pace: share,
    fewest: z.int().positive(),
    /** Bounds of what the bank's counties make of those odds. */
    poor: z.number().positive().max(1),
    rich: z.number().min(1).max(10),
    starts: z.int().positive(),
    /** Months to its full size, and the share of its people hired on the first day. */
    ramp: z.int().positive(),
    team: share,
  }),
  /** Calendar years of losses in a row that close a business, and the months it takes. */
  exit: z.strictObject({ years: z.int().positive(), months: z.int().positive().max(60) }),
  /** Every line of the catalog: the family it is in at the other banks, or none, and why. */
  catalog: z.array(z.strictObject({ id: z.int().positive(), line: z.string().min(1), family: z.enum(INDUSTRY_FAMILIES).nullable(), reason: z.string().min(1) })),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  const entries = INDUSTRY_FAMILIES.map((id) => config.families[id]);
  if (new Set(entries.map((entry) => entry.column)).size !== entries.length) ctx.addIssue({ code: 'custom', path: ['families'], message: 'each filed line belongs to one family' });
  if (entries.some((entry) => entry.payout + entry.people >= 1)) ctx.addIssue({ code: 'custom', path: ['families'], message: 'a family costs less than it earns at the opening' });
  if (new Set(config.entry.families).size !== config.entry.families.length) ctx.addIssue({ code: 'custom', path: ['entry', 'families'], message: 'a family is named once' });
  if (config.catalog.length !== CATALOG_LINES || config.catalog.some((entry, i) => entry.id !== i + 1)) ctx.addIssue({ code: 'custom', path: ['catalog'], message: 'every line of the catalog stands once, in order' });
});

export type IndustryBusinessesConfig = z.infer<typeof industryBusinessesConfigSchema>;

export const industryBusinessesConfig: IndustryBusinessesConfig = parseConfig('industry/businesses.json', industryBusinessesConfigSchema, raw);
