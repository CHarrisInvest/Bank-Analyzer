/**
 * `geo/neighbors.bin`: every pair of counties whose centroids are within the neighbor radius.
 *
 * Little-endian. Uint32 pair count N, then three Uint16 columns of length N: lower county index,
 * higher county index, distance in tenths of a mile. Pairs are sorted by lower then higher index.
 * Distances are shipped rather than recomputed so every browser uses identical values.
 */
export interface NeighborPairs {
  a: Uint16Array;
  b: Uint16Array;
  /** Distance in tenths of a mile. */
  tenths: Uint16Array;
}

const MAX_UINT16 = 0xffff;

export function encodeNeighbors(pairs: readonly { a: number; b: number; miles: number }[]): Uint8Array {
  const bytes = new Uint8Array(4 + pairs.length * 6);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, pairs.length, true);
  pairs.forEach((pair, i) => {
    const tenths = Math.round(pair.miles * 10);
    if (!Number.isInteger(pair.a) || !Number.isInteger(pair.b) || pair.a < 0 || pair.a >= pair.b || pair.b > MAX_UINT16) {
      throw new Error(`Bad neighbor pair ${pair.a}, ${pair.b}`);
    }
    if (tenths < 0 || tenths > MAX_UINT16) throw new Error(`Neighbor distance out of range: ${pair.miles} miles`);
    view.setUint16(4 + i * 2, pair.a, true);
    view.setUint16(4 + pairs.length * 2 + i * 2, pair.b, true);
    view.setUint16(4 + pairs.length * 4 + i * 2, tenths, true);
  });
  return bytes;
}

export function decodeNeighbors(bytes: Uint8Array): NeighborPairs {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 4) throw new Error('neighbors.bin is truncated');
  const count = view.getUint32(0, true);
  if (bytes.byteLength !== 4 + count * 6) throw new Error('neighbors.bin length does not match its pair count');
  const column = (n: number): Uint16Array => {
    const out = new Uint16Array(count);
    for (let i = 0; i < count; i += 1) out[i] = view.getUint16(4 + count * 2 * n + i * 2, true);
    return out;
  };
  return { a: column(0), b: column(1), tenths: column(2) };
}

/** Per-county neighbor lists, nearest first: `lists[i]` is [{ idx, miles }, ...]. */
export function neighborLists(pairs: NeighborPairs, countyCount: number): { idx: number; miles: number }[][] {
  const lists: { idx: number; miles: number }[][] = Array.from({ length: countyCount }, () => []);
  for (let i = 0; i < pairs.a.length; i += 1) {
    const a = pairs.a[i] ?? 0;
    const b = pairs.b[i] ?? 0;
    const miles = (pairs.tenths[i] ?? 0) / 10;
    lists[a]?.push({ idx: b, miles });
    lists[b]?.push({ idx: a, miles });
  }
  for (const list of lists) list.sort((p, q) => p.miles - q.miles || p.idx - q.idx);
  return lists;
}
