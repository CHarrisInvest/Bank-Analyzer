import { describe, expect, it } from 'vitest';
import type { XY } from '../src/geo/layout';
import { greatCircleMiles, neighborPairs, polygonArea, polygonCentroid } from '../src/geo/metrics';

const square = (x: number, y: number, size: number): XY[] => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
  [x, y],
];

describe('geometry helpers', () => {
  it('measures great-circle distance', () => {
    // New York City to Los Angeles is about 2,446 miles.
    expect(greatCircleMiles([-74.006, 40.7128], [-118.2437, 34.0522])).toBeCloseTo(2446, -1);
    // One degree of latitude is about 69.1 miles.
    expect(greatCircleMiles([-100, 40], [-100, 41])).toBeCloseTo(69.1, 0);
    expect(greatCircleMiles([10, 10], [10, 10])).toBe(0);
  });

  it('computes area and centroid regardless of winding, subtracting holes', () => {
    const outer = square(0, 0, 10);
    const hole = square(6, 6, 2);
    expect(polygonArea([outer])).toBe(100);
    expect(polygonArea([[...outer].reverse()])).toBe(100);
    expect(polygonArea([outer, hole])).toBe(96);
    expect(polygonCentroid([outer])).toEqual([5, 5]);
    expect(polygonCentroid([[...outer].reverse()])).toEqual([5, 5]);
    const [cx, cy] = polygonCentroid([outer, hole]);
    // (100 * 5 - 4 * 7) / 96
    expect(cx).toBeCloseTo(4.9167, 3);
    expect(cy).toBeCloseTo(4.9167, 3);
  });

  it('falls back to the vertex mean for a zero-area polygon', () => {
    expect(polygonCentroid([[[0, 0], [2, 0], [4, 0], [0, 0]]])).toEqual([1.5, 0]);
  });

  it('lists pairs within range once each, ordered by index', () => {
    const points: [number, number][] = [
      [-100, 40],
      [-100, 41], // 69 miles from 0
      [-100, 43], // 207 from 0, 138 from 1
      [-60, 40], // far away
    ];
    const pairs = neighborPairs(points, 150);
    expect(pairs.map((p) => [p.a, p.b])).toEqual([[0, 1], [1, 2]]);
    expect(pairs[0]?.miles).toBeCloseTo(69.1, 0);
  });
});
