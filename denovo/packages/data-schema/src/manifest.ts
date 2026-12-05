import { z } from 'zod';

/** One shipped asset, path relative to the dataVersion folder. */
export const assetEntrySchema = z.strictObject({
  path: z.string().min(1),
  bytes: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});

/** `manifest.json` written by the data pipeline (02_data_pipeline.md §1). */
export const assetManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  dataVersion: z.string().min(1),
  assets: z.array(assetEntrySchema),
});

export type AssetEntry = z.infer<typeof assetEntrySchema>;
export type AssetManifest = z.infer<typeof assetManifestSchema>;
