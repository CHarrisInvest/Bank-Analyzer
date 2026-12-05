import { z } from 'zod';
import raw from '../data/macro/calibration.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/**
 * What the economy must do over many simulated years (22_calibration_and_validation.md §1): each
 * band is a figure measured from the model and the range it has to fall in, with where the range
 * comes from. `pnpm sim:calibrate` reports them and the calibration tests assert them.
 */
export const calibrationConfigSchema = versioned(1, {
  run: z.strictObject({
    seeds: z.number().int().min(1),
    years: z.number().int().min(10),
    /** Seeds for the figures that need the survey taken every month, which is slower. */
    consensusSeeds: z.number().int().min(1),
  }),
  bands: z
    .array(
      z
        .strictObject({
          id: z.string().regex(/^[a-z][A-Za-z0-9]*$/),
          label: z.string().min(1),
          /** How the figure is written: 0.12 as "12.0%", or as it is. */
          unit: z.enum(['percent', 'number']),
          low: z.number(),
          high: z.number(),
          source: z.string().min(1),
        })
        .refine((band) => band.low <= band.high, 'low must not exceed high'),
    )
    .min(1),
});
export type CalibrationConfig = z.infer<typeof calibrationConfigSchema>;
export type CalibrationBand = CalibrationConfig['bands'][number];

export const calibrationConfig: CalibrationConfig = parseConfig('macro/calibration.json', calibrationConfigSchema, raw);
