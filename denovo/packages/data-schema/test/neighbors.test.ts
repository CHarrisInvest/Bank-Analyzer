import { describe, expect, it } from 'vitest';
import { decodeNeighbors, encodeNeighbors, neighborLists } from '../src/index';

describe('neighbors.bin', () => {
  const pairs = [
    { a: 0, b: 1, miles: 12.34 },
    { a: 0, b: 2, miles: 5 },
    { a: 1, b: 2, miles: 149.96 },
  ];

  it('round-trips pairs with distances in tenths of a mile', () => {
    const decoded = decodeNeighbors(encodeNeighbors(pairs));
    expect([...decoded.a]).toEqual([0, 0, 1]);
    expect([...decoded.b]).toEqual([1, 2, 2]);
    expect([...decoded.tenths]).toEqual([123, 50, 1500]);
  });

  it('expands to per-county lists in both directions, nearest first', () => {
    const lists = neighborLists(decodeNeighbors(encodeNeighbors(pairs)), 4);
    expect(lists[0]).toEqual([{ idx: 2, miles: 5 }, { idx: 1, miles: 12.3 }]);
    expect(lists[2]).toEqual([{ idx: 0, miles: 5 }, { idx: 1, miles: 150 }]);
    expect(lists[3]).toEqual([]);
  });

  it('rejects unordered pairs, out-of-range values and truncated files', () => {
    expect(() => encodeNeighbors([{ a: 2, b: 1, miles: 1 }])).toThrow(/Bad neighbor pair/);
    expect(() => encodeNeighbors([{ a: 0, b: 70000, miles: 1 }])).toThrow(/Bad neighbor pair/);
    expect(() => encodeNeighbors([{ a: 0, b: 1, miles: 7000 }])).toThrow(/out of range/);
    expect(() => decodeNeighbors(encodeNeighbors(pairs).slice(0, 10))).toThrow(/length/);
  });
});
