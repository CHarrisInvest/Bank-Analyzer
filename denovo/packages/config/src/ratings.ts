import { z } from 'zod';
import raw from '../data/corporate/ratings.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const labels = ['NR', 'AAA', 'AA', 'A', 'BBB+', 'BBB', 'BBB-', 'BB+', 'BB', 'B', 'CCC', 'D'] as const;
const share = z.number().min(0).max(1);
const positive = z.number().positive();
const steps = z
  .int()
  .positive()
  .max(labels.length - 1);
const weights = z.strictObject({
  capital: positive,
  credit: positive,
  earnings: positive,
  funding: positive,
  franchise: positive,
  management: positive,
});
const range = z.tuple([z.number(), z.number()]).refine(([a, b]) => a < b);
const inverse = z.tuple([z.number(), z.number()]).refine(([a, b]) => a > b);
export const ratingsSchema = versioned(1, {
  agency: z.string().min(1),
  fee: z.int().positive(),
  industryMinimum: positive,
  municipalShare: share,
  shockMonths: z.int().positive(),
  shockPerStep: share,
  watchGap: steps,
  stress: share,
  stressSteps: steps,
  scale: z
    .array(z.tuple([z.enum(labels), z.int(), share, z.int(), z.int().positive(), z.number().min(-1).max(1)]))
    .length(labels.length)
    .refine(
      (rows) =>
        rows.every(([label, score, line, cost, spread, trust], i) => {
          const prior = rows[i - 1];
          return (
            label === labels[i] &&
            (!prior ||
              (score < prior[1] &&
                (i === 1 || (line <= prior[2] && cost >= prior[3] && spread >= prior[4] && trust <= prior[5]))))
          );
        }) && rows.at(-2)?.[1] === 0,
    ),
  weights: weights.refine((w) => Object.values(w).reduce((n, v) => n + v, 0) === 100),
  bounds: z.strictObject({
    cet1: range,
    total: range,
    leverage: range,
    allIn: range,
    npa: inverse,
    nco: inverse,
    concentration: inverse,
    roa: range,
    ltd: inverse,
    wholesale: inverse,
    uninsured: inverse,
    coverage: range,
    assets: range.refine(([a]) => a > 0),
    counties: range,
    businesses: range,
    parentCashYears: range,
    cycle: inverse,
  }),
  missing: share,
  macroPoints: positive,
  sectorPoints: positive,
  structuralSteps: steps,
  cashPenalty: steps,
  distressCapital: share,
  shortMonths: z.int().positive().max(12),
  liquidHaircut: share,
  outflow: positive,
  source: z.string(),
});
export const ratings = parseConfig('corporate/ratings.json', ratingsSchema, raw);
export const ratingCommand = z.strictObject({
  entity: z.union([z.literal(1), z.literal(2)]),
  action: z.enum(['request', 'withdraw']),
  authorized: z.literal(true),
});
export type RatingCommand = z.infer<typeof ratingCommand>;
