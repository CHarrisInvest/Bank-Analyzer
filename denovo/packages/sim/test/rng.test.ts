import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { derivedRng, initialStreamStates, parseSeed, Rng, RNG_STREAMS, splitMix64, type RngState } from '../src/index';

/** xoshiro128** written the slow, obvious way, to check the engine's version word for word. */
function referenceU32(s: Uint32Array): number {
  const rotl = (x: number, k: number) => ((x << k) | (x >>> (32 - k))) >>> 0;
  const result = (rotl((Math.imul(s[1] as number, 5)) >>> 0, 7) * 9) % 4294967296;
  const t = ((s[1] as number) << 9) >>> 0;
  s[2] = (s[2] as number) ^ (s[0] as number);
  s[3] = (s[3] as number) ^ (s[1] as number);
  s[1] = (s[1] as number) ^ (s[2] as number);
  s[0] = (s[0] as number) ^ (s[3] as number);
  s[2] = (s[2] as number) ^ t;
  s[3] = rotl(s[3] as number, 11);
  return result;
}

const word = fc.integer({ min: 0, max: 0xffffffff });
const rngState = fc.tuple(word, word, word, word).filter((s) => s.some((w) => w !== 0)) as fc.Arbitrary<RngState>;

describe('SplitMix64', () => {
  it('matches the published sequence for seed 1234567', () => {
    const next = splitMix64(1234567n);
    expect([next(), next(), next()]).toEqual([6457827717110365317n, 3203168211198807973n, 9817491932198370423n]);
  });
});

describe('Rng', () => {
  it('matches a reference xoshiro128** for any state', () => {
    fc.assert(
      fc.property(rngState, (state) => {
        const rng = new Rng(state);
        const reference = Uint32Array.from(state);
        for (let i = 0; i < 64; i++) expect(rng.u32()).toBe(referenceU32(reference));
        expect(rng.state()).toEqual([...reference]);
      }),
    );
  });

  it('resumes from a saved state with the same numbers', () => {
    const a = new Rng(initialStreamStates(parseSeed('resume')).credit);
    for (let i = 0; i < 1000; i++) a.u32();
    const b = new Rng(JSON.parse(JSON.stringify(a.state())) as RngState);
    for (let i = 0; i < 1000; i++) expect(b.normal()).toBe(a.normal());
  });

  it('rejects an all-zero state', () => {
    expect(() => new Rng([0, 0, 0, 0])).toThrow(RangeError);
  });

  it('keeps uniform in [0, 1) and int in [0, n)', () => {
    fc.assert(
      fc.property(rngState, fc.integer({ min: 1, max: 1_000_000 }), (state, n) => {
        const rng = new Rng(state);
        for (let i = 0; i < 50; i++) {
          const u = rng.uniform();
          expect(u).toBeGreaterThanOrEqual(0);
          expect(u).toBeLessThan(1);
          const k = rng.int(n);
          expect(Number.isInteger(k) && k >= 0 && k < n).toBe(true);
        }
      }),
    );
  });

  it('draws uniforms and normals with the right moments', () => {
    const rng = new Rng(initialStreamStates(parseSeed('moments')).macro);
    const n = 200_000;
    let sumU = 0;
    let sumZ = 0;
    let sumZ2 = 0;
    for (let i = 0; i < n; i++) {
      sumU += rng.uniform();
      const z = rng.normal();
      sumZ += z;
      sumZ2 += z * z;
    }
    expect(sumU / n).toBeCloseTo(0.5, 2);
    expect(sumZ / n).toBeCloseTo(0, 2);
    expect(sumZ2 / n).toBeCloseTo(1, 1);
  });
});

describe('streams', () => {
  it('gives every stream its own state, fixed by the seed', () => {
    const a = initialStreamStates(parseSeed('De Novo'));
    const b = initialStreamStates(parseSeed('De Novo'));
    const c = initialStreamStates(parseSeed('De Novo 2'));
    expect(a).toEqual(b);
    const keys = new Set(RNG_STREAMS.map((s) => a[s].join(',')));
    expect(keys.size).toBe(RNG_STREAMS.length);
    for (const s of RNG_STREAMS) expect(a[s]).not.toEqual(c[s]);
  });

  it('pins the first draws of a known seed', () => {
    // Golden values: a change here means every saved game and golden run changes.
    const rng = new Rng(initialStreamStates(parseSeed('De Novo')).macro);
    expect([rng.u32(), rng.u32(), rng.u32()]).toMatchInlineSnapshot(`
      [
        2670324151,
        3799466398,
        419843506,
      ]
    `);
    expect(derivedRng(parseSeed('De Novo'), 'credit', 4248, 119).u32()).toMatchInlineSnapshot(`1334622909`);
  });
});

describe('derivedRng', () => {
  it('depends only on seed, stream, entity and month', () => {
    const seed = parseSeed('derive');
    const first = derivedRng(seed, 'credit', 17, 5).u32();
    // Other entities drawn in between, in any order, change nothing.
    derivedRng(seed, 'credit', 16, 5).u32();
    derivedRng(seed, 'agents', 17, 5).u32();
    expect(derivedRng(seed, 'credit', 17, 5).u32()).toBe(first);
  });

  it('separates neighbouring entities, months and streams', () => {
    const seed = parseSeed('separate');
    const seen = new Set<number>();
    for (let entity = 0; entity < 4300; entity++) {
      for (let month = 0; month < 3; month++) seen.add(derivedRng(seed, 'credit', entity, month).u32());
    }
    // 12,900 draws from 2^32: a collision or two is chance, more is a flaw in the derivation.
    expect(seen.size).toBeGreaterThan(12_890);
    expect(derivedRng(seed, 'credit', 1, 0).u32()).not.toBe(derivedRng(seed, 'agents', 1, 0).u32());
    expect(derivedRng(seed, 'credit', 1, 0).u32()).not.toBe(derivedRng(seed, 'credit', 0, 1).u32());
  });
});
