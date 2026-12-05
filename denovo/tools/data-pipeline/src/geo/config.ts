import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const box = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const fips2 = z.string().regex(/^\d{2}$/);

const projectionSchema = z.strictObject({
  type: z.enum(['conicEqualArea', 'mercator']),
  rotate: z.tuple([z.number(), z.number()]),
  parallels: z.tuple([z.number(), z.number()]).optional(),
});

const frameSchema = z.strictObject({
  id: z.string(),
  label: z.string(),
  /** State FIPS codes drawn in this frame. Exactly one frame omits it and takes every other state. */
  states: z.array(fips2).optional(),
  /** County GEOIDs drawn in this frame; takes precedence over a state-level frame. */
  geoids: z.array(z.string().regex(/^\d{5}$/)).optional(),
  /** [x0, y0, x1, y1] on the canvas. */
  box,
  /** [west, south, east, north] to fit instead of the full geometry; parts outside are dropped. */
  fitBounds: box.optional(),
  projection: projectionSchema,
});

export const geographyConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** County equivalents in cb_2023_us_county_500k; the build fails on any other count. */
  expectedShapefileCounties: z.number().int().positive(),
  /** Frame that takes every county not claimed by an inset. */
  mainFrame: z.string(),
  canvas: z.strictObject({ width: z.number().positive(), height: z.number().positive() }),
  frames: z.array(frameSchema).min(1),
  /** Freely associated states have no shapes; each market is drawn as a circle in this frame. */
  pointMarketFrame: z.strictObject({ id: z.string(), label: z.string(), box, radius: z.number().positive() }),
  pointMarkets: z.array(
    z.strictObject({
      fips: z.string().regex(/^\d{5}$/),
      name: z.string(),
      state: fips2,
      lon: z.number(),
      lat: z.number(),
    }),
  ),
  freelyAssociatedStates: z.array(z.strictObject({ fips: fips2, abbr: z.string().length(2), name: z.string() })),
  lods: z.array(
    z.strictObject({
      id: z.string(),
      file: z.string(),
      /** Simplification threshold: triangles smaller than this many square canvas units are removed. */
      minArea: z.number().nonnegative(),
      /** Island parts smaller than this many square canvas units are dropped (never a county's largest part). */
      minPartArea: z.number().nonnegative(),
      outputQuantization: z.number().int().positive(),
      maxGzipBytes: z.number().int().positive(),
    }),
  ),
  neighbors: z.strictObject({ maxMiles: z.number().positive(), file: z.string() }),
});

export type GeographyConfig = z.infer<typeof geographyConfigSchema>;
export type FrameConfig = GeographyConfig['frames'][number];

export async function loadGeographyConfig(): Promise<GeographyConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'geography.json');
  return geographyConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}
