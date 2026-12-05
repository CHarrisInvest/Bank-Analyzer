import { describe, expect, it } from 'vitest';
import { sealGeometry, sealTraits } from '../src/index';

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('seal', () => {
  it('is the same every time for the same charter', () => {
    expect(sealGeometry(10021)).toEqual(sealGeometry(10021));
    expect(sealGeometry('10021', 'mark')).toEqual(sealGeometry(10021, 'mark'));
    expect(sealTraits(10021)).toMatchInlineSnapshot(`
      {
        "innerLobes": 7,
        "lobes": 8,
        "markEye": false,
        "markTurns": 1,
        "strands": 5,
        "turns": 3,
        "waves": 36,
      }
    `);
  });

  it('differs between neighboring charters', () => {
    const drawn = new Set<string>();
    const marks = new Set<string>();
    for (let charter = 1; charter <= 400; charter++) {
      drawn.add(JSON.stringify(sealTraits(charter)));
      const t = sealTraits(charter);
      marks.add(`${t.innerLobes}/${t.markTurns}/${t.markEye}`);
    }
    // Hundreds of distinct full seals; the small mark has fewer forms by design.
    expect(drawn.size).toBeGreaterThan(250);
    expect(marks.size).toBeGreaterThanOrEqual(16);
    expect(sealGeometry(7)).not.toEqual(sealGeometry(8));
  });

  it('draws closed curves inside its box', () => {
    for (const charter of [1, 42, 10021, 'A-77']) {
      for (const detail of ['mark', 'full'] as const) {
        const { paths, rings } = sealGeometry(charter, detail);
        expect(paths.length).toBeGreaterThan(0);
        for (const path of paths) {
          expect(path.d.startsWith('M')).toBe(true);
          expect(path.d.endsWith('Z')).toBe(true);
          expect(path.d).not.toMatch(/NaN|Infinity/);
          for (const n of numbers(path.d)) expect(Math.abs(n)).toBeLessThanOrEqual(100);
        }
        for (const ring of rings) expect(ring.r).toBeLessThan(100);
      }
    }
  });

  it('keeps the small mark light enough to draw thousands of times', () => {
    const mark = sealGeometry(10021, 'mark');
    const full = sealGeometry(10021, 'full');
    const size = (g: typeof mark) => g.paths.reduce((sum, p) => sum + p.d.length, 0);
    expect(mark.paths).toHaveLength(1);
    expect(size(mark)).toBeLessThan(3_000);
    expect(size(full)).toBeLessThan(150_000);
  });

  it('picks petal counts that close into a rosette', () => {
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    for (let charter = 0; charter < 300; charter++) {
      const t = sealTraits(charter);
      expect(gcd(t.lobes, t.turns)).toBe(1);
      expect(gcd(t.innerLobes, t.markTurns)).toBe(1);
      expect(t.innerLobes).not.toBe(t.lobes);
    }
  });
});
