import { z } from 'zod';

const index = z.number().int().nonnegative();
const box = z.tuple([z.number(), z.number(), z.number(), z.number()]);

export const geoCountySchema = z.strictObject({
  idx: index,
  fips: z.string().regex(/^\d{5}$/),
  name: z.string().min(1),
  /** Index into states.json. */
  state: index,
  /** Index into msas.json `cbsas`, or null outside any CBSA. */
  cbsa: index.nullable(),
  /** Id of the map frame the county is drawn in. */
  frame: z.string(),
  lon: z.number(),
  lat: z.number(),
  /** Centroid on the map canvas. */
  x: z.number(),
  y: z.number(),
  landSqMi: z.number().nonnegative().nullable(),
  /** True for the six freely-associated-state markets drawn as circles. */
  pointMarket: z.boolean(),
  /** Counties sharing a border. */
  adjacent: z.array(index),
});

export const geoIndexSchema = z.strictObject({
  schemaVersion: z.literal(1),
  canvas: z.strictObject({ width: z.number().positive(), height: z.number().positive() }),
  frames: z.array(z.strictObject({ id: z.string(), label: z.string(), box })),
  lods: z.array(z.strictObject({ id: z.string(), file: z.string() })),
  /** Distance-ranked neighbors live in a binary sidecar (see neighbors.ts). */
  neighbors: z.strictObject({ file: z.string(), radiusMiles: z.number().positive(), pairs: z.number().int().nonnegative() }),
  counties: z.array(geoCountySchema),
});

export const geoStatesSchema = z.strictObject({
  schemaVersion: z.literal(1),
  states: z.array(
    z.strictObject({
      idx: index,
      fips: z.string().regex(/^\d{2}$/),
      abbr: z.string().length(2),
      name: z.string().min(1),
      freelyAssociated: z.boolean(),
      counties: z.array(index),
    }),
  ),
});

export const geoMsasSchema = z.strictObject({
  schemaVersion: z.literal(1),
  cbsas: z.array(
    z.strictObject({
      idx: index,
      code: z.string().regex(/^\d{5}$/),
      title: z.string().min(1),
      type: z.enum(['metro', 'micro']),
      /** Index into `csas`, or null. */
      csa: index.nullable(),
      counties: z.array(index),
      centralCounties: z.array(index),
      divisions: z.array(z.strictObject({ code: z.string(), title: z.string(), counties: z.array(index) })),
    }),
  ),
  csas: z.array(
    z.strictObject({
      idx: index,
      code: z.string().regex(/^\d{3}$/),
      title: z.string().min(1),
      cbsas: z.array(index),
    }),
  ),
});

export type GeoCounty = z.infer<typeof geoCountySchema>;
export type GeoIndex = z.infer<typeof geoIndexSchema>;
export type GeoStates = z.infer<typeof geoStatesSchema>;
export type GeoMsas = z.infer<typeof geoMsasSchema>;
