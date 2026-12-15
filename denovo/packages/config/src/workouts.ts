import { z } from 'zod';
import rawStates from '../data/regulation/states.json' with { type: 'json' };
import raw from '../data/credit/workouts.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { LOAN_FAMILIES } from './products';

const share = z.number().min(0).max(1);
const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const sentence = z.string().min(1);

/** Minimum foreclosure coverage for the founding markets, independent of player taxes. */
export const MODELED_STATES: readonly string[] = 'AK AL AR AZ CA CO CT DC DE FL GA GU HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA PR RI SC SD TN TX UT VA VI VT WA WI WV WY'.split(' ');

/** How a lender forecloses: through the courts, or by the power of sale in the deed. */
export const FORECLOSURE_PROCESSES = ['judicial', 'nonJudicial'] as const;
export type ForeclosureProcess = (typeof FORECLOSURE_PROCESSES)[number];

/**
 * What differs from state to state (appendix A): the process by which lenders customarily
 * foreclose, by postal abbreviation. `source` says where the table comes from.
 */
export const statesConfigSchema = versioned(1, {
  source: sentence,
  foreclosure: z.record(z.string().regex(/^[A-Z]{2}$/), z.enum(FORECLOSURE_PROCESSES)),
});
export type StatesConfig = z.infer<typeof statesConfigSchema>;
export const statesConfig: StatesConfig = parseConfig('regulation/states.json', statesConfigSchema, rawStates);

/**
 * Foreclosure, property taken in foreclosure and modifications (07_lending_and_credit.md §8.3,
 * §8.4): how long a foreclosure runs and what it costs, what holding and selling a property
 * taken costs, and what each modification program gives the borrower and how often its loans
 * fail again.
 */
export const workoutsConfigSchema = versioned(1, {
  foreclosure: z.strictObject({
    /** Months a foreclosure takes on average, by the state's process. */
    months: z.strictObject({ judicial: z.number().min(1).max(60), nonJudicial: z.number().min(1).max(60) }),
    /** Lawyers, taxes and insurance paid while a foreclosure runs: a share of what the loans in foreclosure are carried at, a year. */
    costPerYear: share,
  }),
  /**
   * By loss model (`lgd` of credit/pd-lgd.json): the kinds of collateral that are real property
   * the bank forecloses on and takes. What holding it costs a year, and what letting it brings,
   * each a share of what it is worth; no rent where it cannot be let.
   */
  property: z.record(id, z.strictObject({ holdingCostPerYear: share, rentPerYear: share })),
  /** The ways of disposing of a property taken: the months a sale takes on average in an ordinary market, and what is given up on the price. A lease sells nothing. */
  dispositions: z
    .array(z.strictObject({ id, label: sentence, what: sentence, months: z.number().min(0).max(60), discount: share, lease: z.boolean() }))
    .min(1)
    .refine((list) => list.every((entry) => entry.lease || entry.months >= 1), 'a way of selling takes at least a month')
    .refine((list) => new Set(list.map((entry) => entry.id)).size === list.length, 'two dispositions share an id'),
  defaultDisposition: id,
  /** How the pace of sales answers to prices: 1 where they rise at their trend, more or less by `sensitivity` for each point a year they rise faster or slower, within the bounds. */
  absorption: z.strictObject({ sensitivity: z.number().min(0).max(20), lowest: z.number().positive().max(1), highest: z.number().min(1).max(5) }),
  /** Dollars: what is left of a pool of property below this is sold in one piece. */
  smallestLot: z.number().min(0),
  /**
   * The modification programs. `takeUp`: the share of loans 60 days late modified each month.
   * `redefault`: the share of modified loans that fail again. `rateCut`: taken off the rate.
   * `extendMonths`: added to the term. `forgiven`: the share of what is owed written off, and
   * `recovered` the share of that expected back. `health`: what a single loan's own odds take
   * (the logit of its default probability). `families`: the kinds of loan it is for; all when left out.
   */
  programs: z
    .array(
      z.strictObject({
        id,
        label: sentence,
        what: sentence,
        takeUp: share,
        redefault: z.number().min(0).max(0.95),
        rateCut: z.number().min(0).max(0.1),
        extendMonths: z.number().int().min(0).max(240),
        forgiven: share,
        recovered: share,
        health: z.number().min(-5).max(5),
        /** What working a loan out costs in staff time: a share of what is put on modified terms, spent the month it is. */
        cost: z.number().min(0).max(0.2),
        /** Each month, the share of borrowers a payment behind who stay behind to be offered the program, where they would have caught up without it. */
        induced: z.number().min(0).max(0.5),
        families: z.array(z.enum(LOAN_FAMILIES)).min(1).optional(),
      }),
    )
    .min(1)
    .refine((list) => new Set(list.map((entry) => entry.id)).size === list.length, 'two programs share an id'),
  defaultProgram: id,
  /** The expense line the staff time of working loans out is paid on. */
  programCostLine: id,
  /** The program a single loan is restructured on where the player names none. */
  singleLoanProgram: id,
  /** Months a modified loan must pay before it is a loan like any other again. */
  seasoningMonths: z.number().int().min(1).max(120),
}).superRefine((config, ctx) => {
  const programs = new Set(config.programs.map((entry) => entry.id));
  for (const key of ['defaultProgram', 'singleLoanProgram'] as const) {
    if (!programs.has(config[key])) ctx.addIssue({ code: 'custom', path: [key], message: `${config[key]} is not one of the programs` });
  }
  const standard = config.dispositions.find((entry) => entry.id === config.defaultDisposition);
  if (!standard) ctx.addIssue({ code: 'custom', path: ['defaultDisposition'], message: `${config.defaultDisposition} is not one of the dispositions` });
  // Every property can be sold in the default way: a lease is only for what can be let.
  else if (standard.lease) ctx.addIssue({ code: 'custom', path: ['defaultDisposition'], message: 'the default disposition must sell the property' });
});
export type WorkoutsConfig = z.infer<typeof workoutsConfigSchema>;
export const workoutsConfig: WorkoutsConfig = parseConfig('credit/workouts.json', workoutsConfigSchema, raw);
