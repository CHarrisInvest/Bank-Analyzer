import { describe, expect, it } from 'vitest';
import { assetManifestSchema } from '../src/index';

describe('asset manifest schema', () => {
  it('accepts a well-formed manifest', () => {
    const manifest = {
      schemaVersion: 1,
      dataVersion: '2026-06-30.1',
      assets: [{ path: 'geo/geo-index.json', bytes: 10, sha256: 'a'.repeat(64) }],
    };
    expect(assetManifestSchema.parse(manifest)).toEqual(manifest);
  });

  it('rejects a bad hash and negative size', () => {
    const result = assetManifestSchema.safeParse({
      schemaVersion: 1,
      dataVersion: 'x',
      assets: [{ path: 'a', bytes: -1, sha256: 'nope' }],
    });
    expect(result.success).toBe(false);
  });
});
