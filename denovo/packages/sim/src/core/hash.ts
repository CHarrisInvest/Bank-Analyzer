/** 64-bit hashing and mixing. Used to turn seeds into generator states and to fingerprint state. */

const MASK64 = (1n << 64n) - 1n;
const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;

/** FNV-1a over bytes, continuing from `start` so several buffers can be chained. */
export function fnv1a64(bytes: Uint8Array, start: bigint = FNV_OFFSET): bigint {
  let h = start;
  for (let i = 0; i < bytes.length; i++) {
    h ^= BigInt(bytes[i] as number);
    h = (h * FNV_PRIME) & MASK64;
  }
  return h;
}

/** FNV-1a over the UTF-16 code units of a string (two bytes each, low byte first). */
export function hashString(text: string): bigint {
  let h = FNV_OFFSET;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    h ^= BigInt(unit & 0xff);
    h = (h * FNV_PRIME) & MASK64;
    h ^= BigInt(unit >>> 8);
    h = (h * FNV_PRIME) & MASK64;
  }
  return h;
}

/** The SplitMix64 output function: a bijective scramble of a 64-bit value. */
export function mix64(value: bigint): bigint {
  let z = value & MASK64;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK64;
  return z ^ (z >> 31n);
}

const GOLDEN_GAMMA = 0x9e3779b97f4a7c15n;

/** SplitMix64 as a sequence: returns a function yielding successive 64-bit values. */
export function splitMix64(seed: bigint): () => bigint {
  let state = seed & MASK64;
  return () => {
    state = (state + GOLDEN_GAMMA) & MASK64;
    return mix64(state);
  };
}

/** Sixteen lower-case hex digits. */
export function hex64(value: bigint): string {
  return (value & MASK64).toString(16).padStart(16, '0');
}

function murmur32(bytes: Uint8Array, seed: number): number {
  let h = seed | 0;
  const whole = bytes.length & ~3;
  for (let i = 0; i < whole; i += 4) {
    let k = (bytes[i] as number) | ((bytes[i + 1] as number) << 8) | ((bytes[i + 2] as number) << 16) | ((bytes[i + 3] as number) << 24);
    k = Math.imul(k, 0xcc9e2d51);
    k = (k << 15) | (k >>> 17);
    h ^= Math.imul(k, 0x1b873593);
    h = (h << 13) | (h >>> 19);
    h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  }
  let k = 0;
  for (let i = bytes.length - 1; i >= whole; i--) k = (k << 8) | (bytes[i] as number);
  if (bytes.length > whole) {
    k = Math.imul(k, 0xcc9e2d51);
    k = (k << 15) | (k >>> 17);
    h ^= Math.imul(k, 0x1b873593);
  }
  h ^= bytes.length;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * A 64-bit fingerprint of a byte buffer as sixteen hex digits: two 32-bit MurmurHash3 passes
 * with different seeds. Fast on megabytes (no big integers); for detecting any difference
 * between two states, not for security.
 */
export function fingerprint(bytes: Uint8Array): string {
  const hex = (n: number) => n.toString(16).padStart(8, '0');
  return hex(murmur32(bytes, 0x9747b28c)) + hex(murmur32(bytes, 0x3c6ef372));
}
