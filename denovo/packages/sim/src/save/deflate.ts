import { Zlib } from 'fflate';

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
