import { z } from 'zod';

/**
 * Who loads an asset when a game starts: every client, or only wide or only narrow screens (the
 * county map comes at two levels of detail and a client loads one).
 */
export const ASSET_VARIANTS = ['all', 'desktop', 'mobile'] as const;
export type AssetVariant = (typeof ASSET_VARIANTS)[number];

/** One shipped asset, path relative to the dataVersion folder. */
export const assetEntrySchema = z.strictObject({
  path: z.string().min(1),
  bytes: z.number().int().nonnegative(),
  /** Size when served gzipped, for load progress. */
  gzipBytes: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  variant: z.enum(ASSET_VARIANTS),
});

/** `manifest.json` written by the data pipeline (02_data_pipeline.md §1). */
export const assetManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** The data date and a digest of the assets: it changes whenever any asset does. */
  dataVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}-[0-9a-f]{10}$/),
  assets: z.array(assetEntrySchema),
});

/** `current.json` beside the version folders: which one the app loads. */
export const currentDataSchema = z.strictObject({
  schemaVersion: z.literal(1),
  dataVersion: assetManifestSchema.shape.dataVersion,
  manifest: z.string().min(1),
});

export type AssetEntry = z.infer<typeof assetEntrySchema>;
export type AssetManifest = z.infer<typeof assetManifestSchema>;
export type CurrentData = z.infer<typeof currentDataSchema>;
