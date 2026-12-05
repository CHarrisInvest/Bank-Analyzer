import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { ASSET_VARIANTS } from '@denovo/data-schema';
import { ASSET_SCHEMAS } from './validate';

/** A path inside data/processed: forward slashes, no "." or ".." steps. */
const relativePath = z
  .string()
  .regex(/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*\/?$/)
  .refine((value) => value.split('/').every((step) => step !== '.' && step !== '..'), 'must stay inside data/processed');

export const shippingConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** Files of data/processed that ship. A file that is neither here nor under `exclude` stops the build. */
  ship: z
    .array(
      z.strictObject({
        path: relativePath,
        variant: z.enum(ASSET_VARIANTS).default('all'),
        /** What the file must be: it is read with this schema before anything ships. A table is checked through the file that describes it. */
        schema: z.enum(ASSET_SCHEMAS).optional(),
        /** A binary format that holds numbers only and no text, so there is nothing to scan for names. */
        numericOnly: z.boolean().default(false),
        /** JSON properties of this file left out of the name scan, and why they cannot hold an institution's name. */
        exemptKeys: z.array(z.string().min(1)).default([]),
        exemptReason: z.string().min(1).optional(),
      })
        .refine((entry) => entry.exemptKeys.length === 0 || entry.exemptReason !== undefined, 'exemptKeys needs an exemptReason'),
    )
    .min(1),
  /** Files that must not ship: an exact path, or a folder ending in "/". */
  exclude: z.array(z.strictObject({ path: relativePath, reason: z.string().min(1) })),
  scan: z.strictObject({
    /** JSON properties that hold fixed regulatory codes, not names (a few real institutions are named after such codes). */
    codeKeys: z.array(z.string().min(1)),
    /**
     * Words of the files' own schema (column names, category values) that are also the whole name
     * of some institution. Matched exactly, in this spelling and case, so a display name is never excused.
     */
    vocabulary: z.array(z.string().regex(/^[a-z][A-Za-z0-9]*$/)),
  }),
  /** When true, a shipped file that no schema covers stops the build. */
  requireSchemas: z.boolean().default(false),
  budget: z.strictObject({
    /** Most a client may download before the first screen, gzipped (01_architecture.md §8). */
    initialLoadGzipBytes: z.number().int().positive(),
  }),
});
export type ShippingConfig = z.infer<typeof shippingConfigSchema>;

export async function loadShippingConfig(): Promise<ShippingConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'shipping.json');
  return shippingConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}
