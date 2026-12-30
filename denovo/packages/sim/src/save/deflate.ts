import { Unzlib, Zlib } from 'fflate';

/** One array of the parts, in order. */
export function joined(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/**
 * Lets go of bytes that are done with. A save works on several copies as large as the game, and a
 * browser's worker can hold on to those of many saves before it looks for what is no longer used.
 * Where the platform cannot do it they wait for that.
 */
export function release(bytes: Uint8Array): void {
  (bytes.buffer as ArrayBuffer & { transfer?: (length: number) => ArrayBuffer }).transfer?.(0);
}

/** Compresses a body where it stands, a piece at a time, and lets the host answer others after each: `pause` gives them their turn. */
export async function compressInPieces(body: Uint8Array, level: 3 | 6, piece: number, pause: () => Promise<void>): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const stream = new Zlib({ level }, (part) => parts.push(part));
  for (let at = 0; at < body.length; at += piece) {
    stream.push(body.subarray(at, at + piece), at + piece >= body.length);
    await pause();
  }
  return joined(parts);
}

/** Read at a time. Deflate makes at most about a thousand bytes of one, so what a file can take beyond the limit is bounded too. */
const READ = 65_536;

/** The bytes a zlib form holds, or null as soon as they are more than `most`: a small file can claim to hold any amount. Throws on a damaged one. */
export function inflateWithin(compressed: Uint8Array, most: number): Uint8Array | null {
  const parts: Uint8Array[] = [];
  let size = 0;
  const stream = new Unzlib((part) => {
    size += part.length;
    if (size <= most) parts.push(part);
  });
  for (let at = 0; at < compressed.length && size <= most; at += READ) stream.push(compressed.subarray(at, at + READ), at + READ >= compressed.length);
  return size <= most ? joined(parts) : null;
}
