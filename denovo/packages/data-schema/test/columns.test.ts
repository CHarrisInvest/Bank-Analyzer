import { describe, expect, it } from 'vitest';
import { decodeColumns, encodeColumns } from '../src/index';

describe('column table', () => {
  it('round-trips every column type', () => {
    const bytes = encodeColumns(3, [
      { name: 'a', type: 'u8', values: [0, 7, 255] },
      { name: 'b', type: 'u16', values: [0, 4248, 65535] },
      { name: 'c', type: 'u32', values: [0, 75858, 4294967295] },
      { name: 'd', type: 'i32', values: [-5, 0, 2147483647] },
      { name: 'e', type: 'f32', values: [0.5, -1.25, 1000] },
      { name: 'f', type: 'f64', values: [19_050_196_416_000, 0.1, -3] },
    ]);
    const table = decodeColumns(bytes);
    expect(table.count).toBe(3);
    expect([...(table.columns['a'] ?? [])]).toEqual([0, 7, 255]);
    expect([...(table.columns['b'] ?? [])]).toEqual([0, 4248, 65535]);
    expect([...(table.columns['c'] ?? [])]).toEqual([0, 75858, 4294967295]);
    expect([...(table.columns['d'] ?? [])]).toEqual([-5, 0, 2147483647]);
    expect([...(table.columns['e'] ?? [])]).toEqual([0.5, -1.25, 1000]);
    expect([...(table.columns['f'] ?? [])]).toEqual([19_050_196_416_000, 0.1, -3]);
    expect(table.types).toEqual({ a: 'u8', b: 'u16', c: 'u32', d: 'i32', e: 'f32', f: 'f64' });
  });

  it('handles an empty table and a view into a larger buffer', () => {
    expect(decodeColumns(encodeColumns(0, [{ name: 'a', type: 'f64', values: [] }])).count).toBe(0);
    const bytes = encodeColumns(2, [{ name: 'x', type: 'f64', values: [1.5, 2.5] }]);
    const padded = new Uint8Array(bytes.length + 3);
    padded.set(bytes, 3);
    expect([...(decodeColumns(padded.subarray(3)).columns['x'] ?? [])]).toEqual([1.5, 2.5]);
  });

  it('round-trips a wide table with few rows', () => {
    // The header is far larger than the data, so column offsets have more digits than a first guess assumes.
    for (const width of [1, 9, 10, 99, 100, 250, 1200]) {
      const specs = Array.from({ length: width }, (_, c) => ({ name: `column${c}`, type: 'f64' as const, values: [c, c + 0.5] }));
      const table = decodeColumns(encodeColumns(2, specs));
      expect(Object.keys(table.columns).length).toBe(width);
      expect([...(table.columns[`column${width - 1}`] ?? [])]).toEqual([width - 1, width - 0.5]);
    }
  });

  it('rejects values that do not fit, wrong lengths, duplicates and corrupt input', () => {
    expect(() => encodeColumns(1, [{ name: 'a', type: 'u8', values: [256] }])).toThrow(/does not fit u8/);
    expect(() => encodeColumns(1, [{ name: 'a', type: 'u16', values: [1.5] }])).toThrow(/does not fit u16/);
    expect(() => encodeColumns(1, [{ name: 'a', type: 'f64', values: [Number.NaN] }])).toThrow(/does not fit f64/);
    expect(() => encodeColumns(2, [{ name: 'a', type: 'u8', values: [1] }])).toThrow(/expected 2/);
    expect(() => encodeColumns(1, [{ name: 'a', type: 'u8', values: [1] }, { name: 'a', type: 'u8', values: [1] }])).toThrow(/Duplicate/);
    expect(() => decodeColumns(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow(/Not a column table/);
    const bytes = encodeColumns(2, [{ name: 'x', type: 'f64', values: [1, 2] }]);
    expect(() => decodeColumns(bytes.slice(0, bytes.length - 4))).toThrow(/truncated/);
  });
});
