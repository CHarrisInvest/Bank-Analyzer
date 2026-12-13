/**
 * The only source of randomness in the engine (CLAUDE.md §2.4, 01_architecture.md §4.3).
 *
 * One master seed. Each named stream is a xoshiro128** generator whose state comes from
 * SplitMix64. Per-entity draws use a generator derived from (seed, stream, entity, month), so
 * adding or removing one bank does not shift anyone else's numbers.
 */
import { log } from './dmath';
import { hashString, mix64, splitMix64 } from './hash';

export const RNG_STREAMS = [
  'macro',
  'regional',
  'markets',
  'credit',
  'deposits',
  'agents',
  'mna',
  'events',
  'disasters',
  /** Examiners' judgment (10 §6.1). */
  'regulation',
  /** Cosmetic only: never read by anything that changes simulation state. */
  'noise_ui',
] as const;
export type RngStream = (typeof RNG_STREAMS)[number];

/** The four 32-bit words of a xoshiro128** generator. Plain numbers, so it serializes as is. */
export type RngState = readonly [number, number, number, number];

const TWO_POW_26 = 67108864;
const TWO_POW_53 = 9007199254740992;

export class Rng {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;

  constructor(state: RngState) {
    this.s0 = state[0] >>> 0;
    this.s1 = state[1] >>> 0;
    this.s2 = state[2] >>> 0;
    this.s3 = state[3] >>> 0;
    if ((this.s0 | this.s1 | this.s2 | this.s3) === 0) throw new RangeError('Rng state must not be all zero');
  }

  state(): RngState {
    return [this.s0 >>> 0, this.s1 >>> 0, this.s2 >>> 0, this.s3 >>> 0];
  }

  /** Uniform integer in [0, 2^32). */
  u32(): number {
    const result = Math.imul(rotl(Math.imul(this.s1, 5), 7), 9) >>> 0;
    const t = this.s1 << 9;
    this.s2 ^= this.s0;
    this.s3 ^= this.s1;
    this.s1 ^= this.s2;
    this.s0 ^= this.s3;
    this.s2 ^= t;
    this.s3 = rotl(this.s3, 11);
    return result;
  }

  /** Uniform in [0, 1) with 53 random bits. */
  uniform(): number {
    const hi = this.u32() >>> 5;
    const lo = this.u32() >>> 6;
    return (hi * TWO_POW_26 + lo) / TWO_POW_53;
  }

  /** Uniform in [lo, hi). */
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.uniform();
  }

  /** Uniform integer in [0, n). Unbiased (rejection sampling). */
  int(n: number): number {
    if (!Number.isInteger(n) || n <= 0 || n > 4294967296) throw new RangeError(`int(n) needs 1 <= n <= 2^32, got ${n}`);
    const limit = 4294967296 - (4294967296 % n);
    for (;;) {
      const x = this.u32();
      if (x < limit) return x % n;
    }
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.uniform() < p;
  }

  /**
   * Standard normal, by the polar method: pairs of uniforms are drawn until one falls inside the
   * unit circle. One value is returned and no spare is kept, so the four state words are the
   * whole state. Needs only a logarithm and a square root, which are the same on every engine.
   */
  normal(): number {
    for (;;) {
      const u = 2 * this.uniform() - 1;
      const v = 2 * this.uniform() - 1;
      const s = u * u + v * v;
      if (s > 0 && s < 1) return u * Math.sqrt((-2 * log(s)) / s);
    }
  }
}

function rotl(x: number, k: number): number {
  return (x << k) | (x >>> (32 - k));
}

/** A seed as the player types or sees it (any text) to the 64-bit master seed. */
export function parseSeed(text: string): bigint {
  return hashString(text);
}

function stateFrom(seed64: bigint): RngState {
  const next = splitMix64(seed64);
  const a = next();
  const b = next();
  const state: RngState = [
    Number(a & 0xffffffffn),
    Number(a >> 32n),
    Number(b & 0xffffffffn),
    Number(b >> 32n),
  ];
  // SplitMix64 gives four zero words for one seed in 2^128 draws; keep the type honest anyway.
  return (state[0] | state[1] | state[2] | state[3]) === 0 ? [1, 0, 0, 0] : state;
}

function streamKey(masterSeed: bigint, stream: RngStream): bigint {
  // Keyed by name, not position, so reordering or adding streams leaves the others unchanged.
  return mix64(masterSeed ^ hashString(`stream:${stream}`));
}

/** Starting state of every stream for a new game. */
export function initialStreamStates(masterSeed: bigint): Record<RngStream, RngState> {
  const states = {} as Record<RngStream, RngState>;
  for (const stream of RNG_STREAMS) states[stream] = stateFrom(streamKey(masterSeed, stream));
  return states;
}

/**
 * Generator for one entity in one month on one stream. It depends on nothing else, so it can be
 * created in any order and any number of times with the same result.
 */
export function derivedRng(masterSeed: bigint, stream: RngStream, entity: number, month: number): Rng {
  return derivedRngFromKey(streamKey(masterSeed, stream), entity, month);
}

/** The per-stream keys behind `derivedRng`, for callers that derive many generators from one seed. */
export function streamKeys(masterSeed: bigint): Record<RngStream, bigint> {
  const keys = {} as Record<RngStream, bigint>;
  for (const stream of RNG_STREAMS) keys[stream] = streamKey(masterSeed, stream);
  return keys;
}

/** `derivedRng` given the stream's key from `streamKeys`. */
export function derivedRngFromKey(key: bigint, entity: number, month: number): Rng {
  return new Rng(stateFrom(mix64(key ^ mix64((BigInt(entity) << 32n) | BigInt(month >>> 0)))));
}
