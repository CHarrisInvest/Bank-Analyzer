import { describe, expect, it } from 'vitest';
import { assetManifestSchema } from '../src/index';

describe('asset manifest schema', () => {
  it('accepts a well-formed manifest', () => {
    const manifest = {
      schemaVersion: 1,
      dataVersion: '2026-06-30-0123456789',
      assets: [{ path: 'geo/geo-index.json', bytes: 10, gzipBytes: 8, sha256: 'a'.repeat(64), variant: 'all' }],
    };
    expect(assetManifestSchema.parse(manifest)).toEqual(manifest);
  });

  it('rejects a bad hash, a negative size and a version of another shape', () => {
    const entry = { path: 'a', bytes: 1, gzipBytes: 1, sha256: 'a'.repeat(64), variant: 'all' };
    const parse = (dataVersion: string, change: object) => assetManifestSchema.safeParse({ schemaVersion: 1, dataVersion, assets: [{ ...entry, ...change }] }).success;
    expect(parse('2026-06-30-0123456789', {})).toBe(true);
    expect(parse('2026-06-30-0123456789', { sha256: 'nope' })).toBe(false);
    expect(parse('2026-06-30-0123456789', { bytes: -1 })).toBe(false);
    expect(parse('2026-06-30-0123456789', { variant: 'tablet' })).toBe(false);
    expect(parse('2026-06-30.1', {})).toBe(false);
  });
});
