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
 * What the player's policies and the department heads steer by (26_automation_and_delegation.md
 * §2): lending and credit, then deposit pricing, funding and interest-rate risk, compliance, and
 * Phase 7's marketing, staffing, fees, the branch network and technology. A department
 * head uses the `house` figures; a policy starts from them and is the player's to change. What
 * the securities rule starts from is in `player/defaults.json`.
 */
export const policiesConfigSchema = versioned(4, {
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
      /**
       * The most of the supervisors' guidance on construction and commercial real estate (`credit.concentration`) a policy lets
       * the bank's lending in them reach, as a multiple of it: what a department head holds to, and the least and most a player may set.
       */
      concentrationCap: z.strictObject({ house: z.number().gt(0).max(10), lowest: z.number().gt(0).max(10), highest: z.number().gt(0).max(10) }).refine((cap) => cap.lowest <= cap.house && cap.house <= cap.highest, 'the house cap must lie between the least and the most'),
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
    /** `forwardShare`: the share of the mortgages made for sale that is sold forward on the day they are made (07 §16). */
    house: z.strictObject({ holdCap: share, sellWhenFundingShort: z.boolean(), forwardShare: share }),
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
  depositPricing: z
    .strictObject({
      /**
       * Postures (08 §3.1): where in its market's range of rates a kind of account is priced.
       * `position` 0 is the rate a tenth of the banks there pay no more than, 0.5 the middle
       * bank's, 1 the rate nine tenths of them pay no more than; between them, in proportion.
       */
      postures: z
        .array(z.strictObject({ id, label: sentence, what: sentence, position: share }))
        .min(2)
        .refine(unique, 'two postures share an id')
        .refine((list) => list.every((entry, at) => at === 0 || entry.position > (list[at - 1]?.position ?? 0)), 'the postures run from the lowest position to the highest'),
      housePosture: id,
      /** Paying for funding with a rate for new money alone, not on every balance: whether the house does, and the months new money keeps the rate. */
      newMoney: z.strictObject({ house: z.boolean(), months: z.number().int().min(1).max(36) }),
      source: sentence,
    })
    .refine((pricing) => pricing.postures.some((entry) => entry.id === pricing.housePosture), 'the house posture must be among the postures'),
  funding: z.strictObject({
    /**
     * What a department head may do to keep the bank inside the board's limits on liquidity: join
     * the Federal Home Loan Bank once the bank has had to borrow, place large balances through a
     * reciprocal network, and bid for local governments' deposits while loans have outgrown funding.
     */
    house: z.strictObject({ joinHomeLoanBank: z.boolean(), useNetwork: z.boolean(), bidForPublicFunds: z.boolean() }),
    source: sentence,
  }),
  rateRisk: z.strictObject({
    /**
     * The share of what there is to hedge that the rule keeps hedged: never more than `high` of
     * anything, and of what the bank holds at fixed rates never less than `low`; and the term of
     * the swaps it writes, months.
     */
    house: z.strictObject({ hedgeBand: z.strictObject({ low: share, high: share }).refine((band) => band.low <= band.high, 'the band needs its low end no higher than its high end'), swapMonths: z.number().int().min(1).max(360) }),
    /** The bank's position is reviewed against the board's limits every this many months. */
    everyMonths: z.number().int().min(1).max(12),
    source: sentence,
  }),
  compliance: z.strictObject({
    /**
     * What a department head does with the compliance programs (10 §12): raise a program standing
     * under the standard back to it, run third-party risk at what lending through partners calls
     * for, and take no program over `most` for either.
     */
    house: z.strictObject({ restorePrograms: z.boolean(), coverPartners: z.boolean(), most: z.number().min(1).max(5) }),
    /** The level a program standing under the standard is run at until it stands there again; and what is run over what partners call for. */
    restoreLevel: z.number().gt(1).max(5),
    partnerMargin: z.number().min(0).max(1),
    source: sentence,
  }),
  staffing: z.strictObject({
    /** What a department head does with the bank's people (13 §2.2): every function at standard and no freeze; and, past the de novo period, every function but lending lean while the bank has lost money over the last year. */
    house: z.strictObject({ leanWhileLosing: z.boolean() }),
    /** The postures are reviewed every this many months. */
    everyMonths: z.number().int().min(1).max(12),
    source: sentence,
  }),
  fees: z
    .strictObject({
      /** The floor on the customers' score a policy holds its fees to, and the least and most a player may set it to. */
      house: z.strictObject({ floor: z.number().min(0).max(100) }),
      lowestFloor: z.number().min(0).max(100),
      highestFloor: z.number().min(0).max(100),
      /** A department head flags a score this many points over the floor or under it; a policy takes fees back toward the player's own once a score stands this many over it. */
      atRisk: z.number().min(0).max(20),
      recover: z.number().min(0).max(20),
      /** Fees are reviewed against the floor every this many months. */
      everyMonths: z.number().int().min(1).max(12),
      source: sentence,
    })
    .refine((fees) => fees.lowestFloor <= fees.house.floor && fees.house.floor <= fees.highestFloor, 'the house floor must lie between the least and the most'),
  marketing: z
    .strictObject({
      /** The most months a customer won at the margin may take to pay back what it cost, weighed by spend: the house's, and the least and most a player may set. */
      house: z.strictObject({ paybackCeiling: z.number().positive().max(600) }),
      lowestCeiling: z.number().positive().max(600),
      highestCeiling: z.number().positive().max(600),
      /** The least share of the budget set the rule spends, and the steps the share in force moves in. */
      leastBudget: share,
      budgetStep: z.number().gt(0).max(1),
      /** The share of the way the budget in force, and a department head's weights, move each month; and how strongly they answer to a ratio. */
      adjustmentPerMonth: z.number().gt(0).max(1),
      elasticity: z.number().gt(0).max(2),
      /** A department head's weight on each target, against the emphasis's: its bounds and the steps it is in force in. */
      tilt: z.strictObject({ lowest: z.number().gt(0).max(1), highest: z.number().min(1).max(20), step: z.number().gt(0).max(1) }),
      /** A department head refreshes a channel's creative once this many years of the response it has lost are worth more than a refresh costs. */
      creative: z.strictObject({ worthYears: z.number().gt(0).max(10) }),
      source: sentence,
    })
    .refine((m) => m.lowestCeiling <= m.house.paybackCeiling && m.house.paybackCeiling <= m.highestCeiling, 'the house ceiling must lie between the least and the most'),
  branchNetwork: z
    .strictObject({
      /** The least a branch should contribute a year after transfer pricing, dollars; the share of new its appeal falls to before it is remodelled (0: never); how the head office grows. */
      house: z.strictObject({ minimumContribution: z.number(), remodelAt: share, headOffice: z.enum(['lease', 'hold']) }),
      lowestContribution: z.number(),
      highestContribution: z.number(),
      /** A branch is judged once it has been open this many months; the branches are judged every this many months. */
      openMonths: z.number().int().min(0).max(60),
      everyMonths: z.number().int().min(1).max(12),
      source: sentence,
    })
    .refine((n) => n.lowestContribution <= n.house.minimumContribution && n.house.minimumContribution <= n.highestContribution, 'the house minimum must lie between the least and the most'),
  technology: z
    .strictObject({
      /** Refresh policies: a platform is refreshed at its tier once it is `months` old (null: never). */
      refresh: z.array(z.strictObject({ id, label: sentence, what: sentence, months: z.number().int().min(1).max(240).nullable() })).min(1).refine(unique, 'two refresh policies share an id'),
      /** Outsourcing preferences: every function bought, a function in-house where the bank would do it as well as a vendor, or as the player sets it. */
      sourcing: z.array(z.strictObject({ id: z.enum(['outsource', 'byQuality', 'asSet']), label: sentence, what: sentence })).min(1).refine(unique, 'two preferences share an id'),
      house: z.strictObject({ refresh: id, sourcing: z.enum(['outsource', 'byQuality', 'asSet']) }),
      qualityMargin: z.number().min(0).max(0.5),
      /** Under a department head: the bank's assets, dollars of its opening, from which digital banking and loan origination run on each tier above the basic. */
      tiers: z.strictObject({ digital: z.strictObject({ standard: z.number().positive(), premium: z.number().positive() }), origination: z.strictObject({ standard: z.number().positive(), premium: z.number().positive() }) }),
      /** Under a department head: the assets, dollars of its opening, from which each upgrade is bought, by id. */
      upgrades: z.record(z.string().min(1), z.number().positive()),
      source: sentence,
    })
    .refine((t) => t.refresh.some((entry) => entry.id === t.house.refresh), 'the house refresh policy must be among the policies')
    .refine((t) => t.sourcing.some((entry) => entry.id === t.house.sourcing), 'the house preference must be among the preferences')
    .refine((t) => t.tiers.digital.standard < t.tiers.digital.premium && t.tiers.origination.standard < t.tiers.origination.premium, 'a better tier comes at a larger size'),
});
export type PoliciesConfig = z.infer<typeof policiesConfigSchema>;
export const policiesConfig: PoliciesConfig = parseConfig('player/policies.json', policiesConfigSchema, raw);
