import { z } from 'zod';
import raw from '../data/customers/fees.json' with { type: 'json' };
import { CUSTOMER_KINDS } from './customers';
import { parseConfig, versioned } from './parse';
import { DEPOSIT_TYPES } from './products';

const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const dollars = z.number().min(0);
const share = z.number().min(0).max(1);

/** What waives a checking account's monthly charge (11 §3): nothing, a balance kept, the customer's primary relationship with the bank, or either. */
export const FEE_WAIVERS = ['none', 'balance', 'relationship', 'either'] as const;
export type FeeWaiver = (typeof FEE_WAIVERS)[number];

/** The controls of a fee schedule (11 §3, 08 §5), in the order a family lists them. */
export const FEE_CONTROLS = ['maintenanceFee', 'waiver', 'waiverBalance', 'overdraftFee', 'returnedItemFee', 'overdraftLimit', 'dailyCap', 'deMinimis', 'analysisFee', 'earningsCredit', 'atmReimbursement', 'openingBonus'] as const;
export type FeeControl = (typeof FEE_CONTROLS)[number];
/** The controls that take a number. */
export type FeeAmount = Exclude<FeeControl, 'waiver'>;

/**
 * A fee schedule: what a checking account of a family is charged, and what the bank gives its
 * owner. Dollars but `dailyCap` (charges a day, at most `limits.dailyCap.highest`, which is no cap)
 * and `earningsCredit` (the share of the federal funds rate credited on a business's balances).
 */
export const feeScheduleSchema = z.strictObject({
  /** Charged an account each month unless it is waived. */
  maintenanceFee: dollars,
  waiver: z.enum(FEE_WAIVERS),
  /** The balance that waives the monthly charge, where a balance does. */
  waiverBalance: dollars,
  /** Charged for an overdraft the bank pays, and for an item it returns unpaid. */
  overdraftFee: dollars,
  returnedItemFee: dollars,
  /** How far the bank pays an account's overdrafts; past it items are returned. */
  overdraftLimit: dollars,
  /** The most overdrafts charged an account in a day. */
  dailyCap: z.number().int().min(1),
  /** No charge for an overdraft of this much or less. */
  deMinimis: dollars,
  /** A business account's monthly charges for its services, before its earnings credit. */
  analysisFee: dollars,
  earningsCredit: share,
  /** What the bank gives back each month of what other banks' ATMs charged its customers. */
  atmReimbursement: dollars,
  /** Paid on each new checking account that meets its terms. */
  openingBonus: dollars,
});
export type FeeSchedule = z.infer<typeof feeScheduleSchema>;

const range = z.strictObject({ lowest: z.number().min(0), highest: z.number().positive() }).refine((r) => r.lowest < r.highest, 'the range needs its low end under its high end');
/** A table read by linear interpolation: points of (dollars or charges, share), the first coordinates rising. */
const curve = z
  .array(z.tuple([z.number().min(0), share]))
  .min(2)
  .refine((points) => points.every((point, i) => i === 0 || point[0] > (points[i - 1]?.[0] ?? 0)), 'the points rise');

/** A digital feature the bank can buy for its customers (11 §3; 13 §4). */
const feature = z.strictObject({
  id,
  name: z.string().min(1),
  description: z.string().min(1),
  /** What it costs a month from its vendor, dollars at opening prices: a fixed fee and a fee for each digital user. */
  monthly: dollars.max(100_000),
  perUser: dollars.max(10),
  /** The points it adds to each satisfaction score's target (`customers/satisfaction.json`, features). */
  points: z.strictObject({ retail: z.number().min(0).max(5), commercial: z.number().min(0).max(5) }),
  /**
   * What it does besides: multiplies the bank's pull on households' and small businesses' new
   * money, or on larger businesses' (`appeal`); adds to the share of the kinds of customer named
   * for whom the bank is primary (`primary`); multiplies what fraud takes on its debit cards (`fraud`).
   */
  effects: z.strictObject({
    retailAppeal: z.number().min(1).max(1.5).optional(),
    commercialAppeal: z.number().min(1).max(1.5).optional(),
    primary: z.strictObject({ add: z.number().min(0).max(0.3), kinds: z.array(z.enum(CUSTOMER_KINDS)).min(1) }).optional(),
    fraud: z.number().positive().max(1).optional(),
  }),
});

/**
 * Fees on deposit accounts, account features and debit card interchange (08_deposits_funding_liquidity.md
 * §5; 11_customers_satisfaction_marketing.md §3; appendix B §6). A fee schedule is set for each
 * family of checking accounts, from a preset or control by control; accounts are counted from the
 * balances of the kinds of depositor a family is for, at their average balance, and what one is
 * charged follows from how their balances spread (`customers/segments.json`), how often they
 * overdraw and the federal funds rate.
 */
export const feesConfigSchema = versioned(2, {
  /** The presets, from no fees to the highest, in order. */
  presets: z.array(z.strictObject({ id, name: z.string().min(1) })).min(2),
  /** The preset that stands for what the banks of a market charge: what fees are judged against. */
  market: id,
  /** The preset a bank opens with, by business model; `default` without one. */
  opening: z.strictObject({ default: id, consumer: id, commercial: id }),
  /** The kinds of account that are checking accounts: what a debit card and a service charge go with. */
  checkingKinds: z.array(z.enum(DEPOSIT_TYPES)).min(1),
  /** What each control may be set to. */
  limits: z.strictObject(Object.fromEntries(FEE_CONTROLS.filter((c): c is FeeAmount => c !== 'waiver').map((c) => [c, range])) as Record<FeeAmount, typeof range>),
  families: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1),
        description: z.string().min(1),
        /** The kinds of depositor (`customers/segments.json`) whose checking accounts are the family's. */
        segments: z.array(id).min(1),
        /** The controls a schedule of this family has; the rest are nothing in every preset. */
        controls: z.array(z.enum(FEE_CONTROLS)).min(1),
        /** By kind of depositor: how much more a business of that kind uses the services account analysis charges for, a multiple of `analysisFee` (1 where not named). */
        activity: z.record(id, z.number().positive().max(100)),
        /** One schedule for each preset, in the order of `presets`. */
        presets: z.array(feeScheduleSchema).min(2),
      }),
    )
    .min(1),
  /**
   * Overdrafts: how many times a year a household's checking account overdraws; the share of those
   * at or under a de minimis amount; the share of the charges a daily cap leaves; and the share
   * within an overdraft limit, the rest returned unpaid.
   */
  overdraft: z.strictObject({ attemptsPerAccount: z.number().min(0).max(24), underDeMinimis: curve, keptUnderCap: curve, withinLimit: curve }),
  /** ATM fees reimbursed: the share of checking accounts whose owners use other banks' ATMs, what those owners are charged a month on average (spread as an exponential), dollars at opening prices; a reimbursement of `unlimited` or more reimburses all of it. */
  atm: z.strictObject({ users: share, feesPerUser: dollars.max(100), unlimited: z.number().positive() }),
  /** Opening bonuses: the share of new checking accounts that meet the terms; what each $100 of bonus multiplies the pull on new money by (as a power), and the pace at which the bank's customers leave, as bonus-seekers come and go. */
  bonus: z.strictObject({ qualifying: share, appealPerHundred: z.number().min(0).max(0.5), attritionPerHundred: z.number().min(0).max(0.5) }),
  /** What a family's fees against the market's do to new customers' choice: the pull is multiplied by e to minus `perLoad` for each multiple of the market's charge over one, within the bounds; a charge is counted with `floor` dollars a year added, so that nothing against nothing is one. */
  appeal: z.strictObject({ perLoad: z.number().min(0).max(1), lowest: z.number().positive().max(1), highest: z.number().min(1).max(2), floor: dollars.max(1000) }),
  /** Digital features (11 §3): each bought from a vendor, the player's choice. */
  features: z.array(feature),
  interchange: z.strictObject({
    /** By kind of depositor: active debit cards for each checking account; none for a kind not named. */
    activeCardsPerAccount: z.record(id, z.number().min(0).max(5)),
    /** Purchases on an active card in a month when the economy is at its potential; and the range they keep to as it moves, by `purchasesPerOutputGap` for each unit of the output gap. */
    purchasesPerCardPerMonth: z.number().positive().max(200),
    purchasesRange: z.strictObject({ lowest: z.number().positive(), highest: z.number().positive() }).refine((r) => r.lowest <= r.highest, 'the range needs its low end no higher than its high end'),
    purchasesPerOutputGap: z.number().min(0).max(20),
    /** The average purchase, dollars at the start of the game: it and what is charged and paid on each purchase rise with consumer prices. */
    averageTicket: z.number().positive().max(1000),
    /** What an issuer the cap does not cover earns on a purchase, dollars. */
    exemptFee: dollars.max(5),
    /**
     * The cap on a covered issuer (Regulation II): a base amount, a share of the purchase and an
     * allowance for fraud prevention, none of which rises with prices. An issuer is covered from
     * the month `fromMonthOfYear` of the year after a December 31 on which its assets were
     * `fromAssets` dollars or more, and until the same month after one on which they were not.
     */
    covered: z.strictObject({ base: dollars.max(5), shareOfTicket: z.number().min(0).max(0.05), fraudAdjustment: dollars.max(1), fromAssets: z.number().positive(), fromMonthOfYear: z.number().int().min(1).max(12) }),
    /** What the networks and the processor charge the issuer on a purchase, dollars; and the share of what is bought that the issuer loses to fraud. */
    costPerPurchase: dollars.max(5),
    fraudLossShare: z.number().min(0).max(0.05),
  }),
  source: z.string().min(1),
}).superRefine((fees, ctx) => {
  const presets = fees.presets.map((preset) => preset.id);
  for (const [key, value] of [['market', fees.market], ...Object.entries(fees.opening).map(([model, preset]) => [`opening.${model}`, preset])] as const) {
    if (!presets.includes(value)) ctx.addIssue({ code: 'custom', path: key.split('.'), message: `${value} is not one of the presets` });
  }
  if (new Set(presets).size !== presets.length) ctx.addIssue({ code: 'custom', path: ['presets'], message: 'preset ids must be unique' });
  if (new Set(fees.families.map((family) => family.id)).size !== fees.families.length) ctx.addIssue({ code: 'custom', path: ['families'], message: 'family ids must be unique' });
  if (new Set(fees.features.map((entry) => entry.id)).size !== fees.features.length) ctx.addIssue({ code: 'custom', path: ['features'], message: 'feature ids must be unique' });
  const claimed = new Set<string>();
  fees.families.forEach((family, f) => {
    if (family.presets.length !== presets.length) ctx.addIssue({ code: 'custom', path: ['families', f, 'presets'], message: `a family has one schedule for each of the ${presets.length} presets` });
    for (const segment of Object.keys(family.activity)) if (!family.segments.includes(segment)) ctx.addIssue({ code: 'custom', path: ['families', f, 'activity'], message: `${segment} is not one of ${family.id}'s kinds of depositor` });
    for (const segment of family.segments) {
      if (claimed.has(segment)) ctx.addIssue({ code: 'custom', path: ['families', f, 'segments'], message: `${segment} belongs to two families` });
      claimed.add(segment);
    }
    family.presets.forEach((schedule, p) => {
      for (const control of FEE_CONTROLS) {
        const value = schedule[control];
        if (control === 'waiver') {
          if (value !== 'none' && !family.controls.includes(control)) ctx.addIssue({ code: 'custom', path: ['families', f, 'presets', p, control], message: `${family.id} has no ${control}` });
          continue;
        }
        const limit = fees.limits[control];
        if (typeof value !== 'number') continue;
        if (value < limit.lowest || value > limit.highest) ctx.addIssue({ code: 'custom', path: ['families', f, 'presets', p, control], message: `${control} is outside its limits` });
        const none = control === 'dailyCap' ? limit.highest : 0;
        if (!family.controls.includes(control) && value !== none) ctx.addIssue({ code: 'custom', path: ['families', f, 'presets', p, control], message: `${family.id} has no ${control}` });
      }
    });
  });
  const { lowest, highest } = fees.interchange.purchasesRange;
  if (fees.interchange.purchasesPerCardPerMonth < lowest || fees.interchange.purchasesPerCardPerMonth > highest) ctx.addIssue({ code: 'custom', path: ['interchange', 'purchasesPerCardPerMonth'], message: 'purchases at potential must be within their range' });
});
export type FeesConfig = z.infer<typeof feesConfigSchema>;
export const feesConfig: FeesConfig = parseConfig('customers/fees.json', feesConfigSchema, raw);
