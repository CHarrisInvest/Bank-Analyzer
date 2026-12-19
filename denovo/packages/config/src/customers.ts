import { z } from 'zod';
import raw from '../data/customers/customers.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { DEPOSIT_TYPES, LOAN_FAMILIES, SEGMENTS } from './products';

/** The kinds of customer counted (11 §1), in the order they are kept. */
export const CUSTOMER_KINDS = ['households', 'wealth', 'smallBusinesses', 'commercial', 'municipal'] as const;
export type CustomerKind = (typeof CUSTOMER_KINDS)[number];
/** What a customer holds: three kinds of deposit account and a loan of each kind (11 §1). */
export const DEPOSIT_HOLDINGS = ['checking', 'savings', 'certificates'] as const;
export const HOLDINGS = [...DEPOSIT_HOLDINGS, ...LOAN_FAMILIES, 'agentCard'] as const;
export type DepositHolding = (typeof DEPOSIT_HOLDINGS)[number];
export type Holding = (typeof HOLDINGS)[number];

const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const rate = z.number().min(0).max(0.1);
const positive = z.number().positive();
const perHolding = <T extends z.ZodType>(item: T) => z.strictObject(Object.fromEntries(HOLDINGS.map((h) => [h, item])) as Record<Holding, T>);
const perDepositHolding = <T extends z.ZodType>(item: T) => z.strictObject(Object.fromEntries(DEPOSIT_HOLDINGS.map((h) => [h, item])) as Record<DepositHolding, T>);

const kind = z.strictObject({
  name: z.string().min(1),
  /** The deposit segment (`customers/segments.json`) each kind of account's money of this kind of customer is kept by. */
  segments: perDepositHolding(id),
  /** The kinds of borrower (`products/loans`) whose loans are this kind of customer's. */
  loanSegments: z.array(z.enum(SEGMENTS)).min(1),
  /** Who sells to them: the staff of the bank's branches, or its lenders of business loans. */
  coverage: z.enum(['branches', 'lenders']),
  /** The products a new customer comes with. */
  atOpening: z.number().min(1).max(5),
  /** The share of customers whose primary bank the bank is when they hold one product, and what each product more adds. */
  primary: z.strictObject({ base: z.number().min(0).max(1), perProduct: z.number().min(0).max(1) }),
  /** By what they hold: the share of the customers without it who take it a month, at full capacity to sell. */
  crossSell: perHolding(rate),
});

/**
 * Customers (11 §1, §1.1): the player's bank's households and businesses, counted, with what each
 * kind holds, how many products each holds and how many take the bank for their primary bank;
 * won with new money and loans, lost as their accounts close, and sold more products by the bank's
 * bankers and lenders. Their relationships slow attrition and soften what a rate gap does; what the
 * bank sells them is money drawn from its counties as theirs.
 */
export const customersConfigSchema = versioned(1, {
  kinds: z.strictObject(Object.fromEntries(CUSTOMER_KINDS.map((k) => [k, kind])) as Record<CustomerKind, typeof kind>),
  /** The kind of account each kind of deposit product is. */
  depositHoldings: z.strictObject(Object.fromEntries(DEPOSIT_TYPES.map((t) => [t, z.enum(DEPOSIT_HOLDINGS)])) as Record<(typeof DEPOSIT_TYPES)[number], z.ZodEnum<{ checking: 'checking'; savings: 'savings'; certificates: 'certificates' }>>),
  /** Accounts or loans a customer who holds one kind has of it. */
  accountsPerHolder: perHolding(z.number().min(1).max(10)),
  /** A loan of each kind, dollars of the bank's opening: what counts loans from balances. Deposit accounts are counted at their segment's average balance. */
  averageLoan: z.strictObject(Object.fromEntries(LOAN_FAMILIES.map((f) => [f, positive])) as Record<(typeof LOAN_FAMILIES)[number], z.ZodNumber>),
  /** Most products a customer holds on average; nothing more is sold past it. */
  mostProducts: z.number().min(1).max(9),
  /**
   * How well the bank can sell to its customers: its branch staff against `perBanker` retail
   * customers, its business lenders against `perLender` business customers; the ratio to
   * `elasticity`, within the bounds, multiplies every propensity.
   */
  capacity: z.strictObject({ perBanker: positive, perLender: positive, elasticity: z.number().min(0).max(2), lowest: positive, highest: positive }).refine((c) => c.lowest <= 1 && c.highest >= 1, 'the bounds hold 1'),
  /**
   * What relationships do: products per customer against `reference`, to minus `attrition` and
   * `sensitivity`, within the bounds, multiply how fast their money leaves and how hard a rate
   * gap speeds it; the share of them for whom the bank is primary, against `primaryReference`,
   * slows it by `primaryAttrition` for each share over and raises their card spending by
   * `primaryInterchange`. At most `mostPrimary` of a kind are primary. A customer who makes the
   * bank its primary bank brings `primaryChecking` of its kind's average balance more to checking
   * (its pay, its bills).
   */
  relationship: z
    .strictObject({ reference: z.number().min(1).max(9), attrition: z.number().min(0).max(3), sensitivity: z.number().min(0).max(3), lowest: positive, highest: positive, primaryReference: z.number().min(0).max(1), primaryAttrition: z.number().min(0).max(2), primaryInterchange: z.number().min(0).max(2), mostPrimary: z.number().min(0).max(1), primaryChecking: z.number().min(0).max(3) })
    .refine((r) => r.lowest <= 1 && r.highest >= 1, 'the bounds hold 1'),
  /** What a customer is worth: a year's margin over the years it stays, discounted at `discount`; the years it stays from attrition no less than `leastAttrition` a year. */
  value: z.strictObject({ discount: z.number().min(0).max(0.5), leastAttrition: z.number().positive().max(1) }),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  const kinds = Object.values(config.kinds);
  for (const segment of SEGMENTS) if (kinds.filter((k) => k.loanSegments.includes(segment)).length !== 1) ctx.addIssue({ code: 'custom', path: ['kinds'], message: `the borrowers of ${segment} are one kind of customer's` });
});
export type CustomersConfig = z.infer<typeof customersConfigSchema>;

export const customersConfig: CustomersConfig = parseConfig('customers/customers.json', customersConfigSchema, raw);
