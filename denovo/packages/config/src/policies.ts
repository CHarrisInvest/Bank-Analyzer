import { z } from 'zod';
import raw from '../data/player/policies.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { LOAN_FAMILIES } from './products';

const share = z.number().min(0).max(1);
const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const sentence = z.string().min(1);
const unique = (list: readonly { readonly id: string }[]) => new Set(list.map((entry) => entry.id)).size === list.length;
const byFamily = <T extends z.ZodTypeAny>(value: T) => z.strictObject(Object.fromEntries(LOAN_FAMILIES.map((family) => [family, value])) as Record<(typeof LOAN_FAMILIES)[number], T>);
/** A grade counted from the first criticized grade (0: special mention; -1: the weakest grade that passes), or null for never. */
const fromGrade = z.number().int().min(-8).max(8).nullable();

/**
 * What the player's policies and the department heads steer by in the areas of lending and
 * credit (26_automation_and_delegation.md §2). A department head uses the `house` figures; a
 * policy starts from them and is the player's to change.
 */
export const policiesConfigSchema = versioned(1, {
  lending: z
    .strictObject({
      /** Risk appetites: how far and how fast credit standards tighten, and the most taken of each credit tier (strongest first). */
      appetites: z
        .array(
          z.strictObject({
            id,
            label: sentence,
            what: sentence,
            /** Levels tighter for each unit of lenders' net tightening, and for each point that loans 30 days late or more stand over their usual share. */
            perTightening: z.number().min(0).max(10),
            perDelinquencyPoint: z.number().min(0).max(10),
            /** The most levels standards are tightened from where they were set. */
            mostTighter: z.number().min(0).max(4),
            tierLimits: z.array(share).min(1),
          }),
        )
        .min(1)
        .refine(unique, 'two appetites share an id'),
      houseAppetite: id,
      /** The share of the way standards move each month toward where the rule puts them. */
      adjustmentPerMonth: z.number().gt(0).max(1),
      /** Standards are in force by whole levels: a level is added once what is called for passes its halfway point by this much, and taken back once it falls short of it by as much, so that a figure near the halfway point does not move them every month. */
      hysteresis: z.number().min(0).max(0.45),
      /** By kind of loan: the usual share of loans 30 days late or more. */
      delinquencyReference: byFamily(share),
      /** The least a new loan must earn on the capital held against it, a year, before tax: what a department head asks (and a policy starts with), and the most a player may ask. Pricing is reviewed against it every `everyMonths` months. */
      returnFloor: z.strictObject({ house: z.number().min(0).max(1), highest: z.number().gt(0).max(2), everyMonths: z.number().int().min(1).max(12) }),
      /**
       * A department head with more approved loans waiting than its offices close in
       * `waitingMonths` months gives up the weakest credit tiers first, part of the way each
       * month, and never the strongest `tiersKept`. A tier's limit moves in steps of `step`.
       */
      capacity: z.strictObject({ waitingMonths: z.number().gt(0).max(12), adjustmentPerMonth: z.number().gt(0).max(1), tiersKept: z.number().int().min(1).max(10), step: z.number().gt(0).max(1) }),
      source: sentence,
    })
    .refine((lending) => lending.appetites.some((entry) => entry.id === lending.houseAppetite), 'the house appetite must be among the appetites')
    .refine((lending) => lending.returnFloor.house <= lending.returnFloor.highest, 'a floor on return cannot be above the highest'),
  creditAdministration: z
    .strictObject({
      /** Workout stances: the modification programs offered, in order of preference (the first that is for loans of the product's kind), and how property taken is disposed of. */
      stances: z.array(z.strictObject({ id, label: sentence, what: sentence, programs: z.array(id).min(1), disposition: id })).min(1).refine(unique, 'two stances share an id'),
      houseStance: id,
      source: sentence,
    })
    .refine((admin) => admin.stances.some((entry) => entry.id === admin.houseStance), 'the house stance must be among the stances'),
  materialLoans: z.strictObject({
    /** What a department head does with the loans kept one by one: the review program by id, the bank's own limit, and the grades from which a loan is watched, asked for more collateral, and not renewed. */
    house: z.strictObject({ program: id, houseLimitShare: z.number().gt(0).max(1), participate: z.boolean(), watchFrom: fromGrade, secureFrom: fromGrade, exitFrom: fromGrade }),
    source: sentence,
  }),
  mortgageSales: z.strictObject({
    /** Saleable mortgages held, as a share of assets, above which every new one is made to be sold; and whether they are also sold while loans have outgrown the bank's funding. */
    house: z.strictObject({ holdCap: share, sellWhenFundingShort: z.boolean() }),
    source: sentence,
  }),
  allowance: z
    .strictObject({
      /** Rules for the allowance's forecast and overlay: the weights of the two scenarios, and what is added for each point that loans 30 days late or more stand over the reference share. */
      rules: z
        .array(z.strictObject({ id, label: sentence, what: sentence, adverseWeight: share, severelyAdverseWeight: share, overlayPerDelinquencyPoint: z.number().min(0).max(1), mostOverlay: z.number().min(0).max(5) }).refine((rule) => rule.adverseWeight + rule.severelyAdverseWeight <= 1, 'the scenario weights add to no more than 1'))
        .min(1)
        .refine(unique, 'two rules share an id'),
      houseRule: id,
      delinquencyReference: share,
      /** A rule is applied every this many months (26 §2: each quarter). */
      everyMonths: z.number().int().min(1).max(12),
      /** What the overlay a rule adds is rounded to. */
      overlayStep: z.number().gt(0).max(1),
      source: sentence,
    })
    .refine((allowance) => allowance.rules.some((entry) => entry.id === allowance.houseRule), 'the house rule must be among the rules'),
});
export type PoliciesConfig = z.infer<typeof policiesConfigSchema>;
export const policiesConfig: PoliciesConfig = parseConfig('player/policies.json', policiesConfigSchema, raw);
