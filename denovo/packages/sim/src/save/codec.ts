/**
 * Turns a state tree into bytes and back. Plain values go to JSON; typed arrays go to a binary
 * section as their raw bytes, so every number comes back bit for bit. The JSON holds a marker
 * `{ "$array": [type, byteOffset, length] }` where each array was.
 *
 * Bytes are written in the machine's own order; every platform this runs on is little-endian,
 * and `encodeTree` refuses to run on one that is not.
 */

const ARRAY_TYPES = {
  f64: Float64Array,
  f32: Float32Array,
  i32: Int32Array,
  u32: Uint32Array,
  u8: Uint8Array,
} as const;
type ArrayType = keyof typeof ARRAY_TYPES;
type AnyArray = InstanceType<(typeof ARRAY_TYPES)[ArrayType]>;

const MARKER = '$array';
const ALIGN = 8;

export class CodecError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CodecError';
  }
}

function typeOf(value: unknown): ArrayType | null {
  if (!ArrayBuffer.isView(value)) return null;
  for (const type of Object.keys(ARRAY_TYPES) as ArrayType[]) if (value instanceof ARRAY_TYPES[type]) return type;
  return null;
}

const littleEndian = new Uint8Array(Uint16Array.of(1).buffer)[0] === 1;

export interface EncodedTree {
  readonly json: string;
  readonly binary: Uint8Array;
}

/** Where one array sits in the binary section: its first byte, how many numbers it holds and how many bytes each takes. */
export interface ArraySection {
  readonly offset: number;
  readonly length: number;
  readonly bytesEach: number;
}

/** The arrays a tree's JSON points to, in the order they are met. */
export function arraySections(json: string, parsed: unknown = parseTree(json)): ArraySection[] {
  const sections: ArraySection[] = [];
  const visit = (value: unknown): void => {
    if (value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    const marker = (value as Record<string, unknown>)[MARKER];
    if (marker !== undefined) {
      if (!Array.isArray(marker) || marker.length !== 3) throw new CodecError('malformed array marker');
      const [type, offset, length] = marker as [ArrayType, number, number];
      const ctor = ARRAY_TYPES[type];
      if (!Object.hasOwn(ARRAY_TYPES, type) || !Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0) throw new CodecError('malformed array marker');
      sections.push({ offset, length, bytesEach: ctor.BYTES_PER_ELEMENT });
      return;
    }
    for (const key of Object.keys(value)) visit((value as Record<string, unknown>)[key]);
  };
  visit(parsed);
  return sections;
}
export function parseTree(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    throw new CodecError('the save does not hold valid JSON');
  }
}

/**
 * Regroups the bytes of every array of a binary section: all the first bytes of its numbers,
 * then all the second bytes, and so on. Neighbouring numbers of one array share their high
 * bytes far more often than whole numbers repeat, so the regrouped bytes compress better; no
 * bit is changed. `back` undoes it.
 */
export function regroupBytes(binary: Uint8Array, sections: readonly ArraySection[], back: boolean, out: Uint8Array = new Uint8Array(binary.length)): Uint8Array {
  out.set(binary);
  for (const { offset, length, bytesEach } of sections) {
    if (bytesEach === 1 || length === 0) continue;
    if (offset + length * bytesEach > binary.length) throw new CodecError('array data runs past the end of the save');
    for (let k = 0; k < bytesEach; k++) {
      const plane = offset + k * length;
      if (back) for (let i = 0; i < length; i++) out[offset + i * bytesEach + k] = binary[plane + i] as number;
      else for (let i = 0; i < length; i++) out[plane + i] = binary[offset + i * bytesEach + k] as number;
    }
  }
  return out;
}

export function encodeTree(root: unknown, layout?: ArraySection[]): EncodedTree {
  if (!littleEndian) throw new CodecError('saves are written on little-endian machines only');
  const sections: { bytes: Uint8Array; offset: number; }[] = [];
  let size = 0;
  // Only materialize a diagnostic path on failure. Reuse plain JSON subtrees
  // during this synchronous traversal, copying only ancestors of markers.
  const keys: (string | number)[] = [];
  const path = (depth: number) => 'state' + keys.slice(0, depth).map(k => typeof k === 'number' ? '[' + k + ']' : '.' + k).join('');
  const visit = (value: unknown, depth: number): unknown => {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new CodecError(`${path(depth)} is ${value}, which a save cannot hold`);
      // JSON has no negative zero; the state never depends on one outside typed arrays.
      return value === 0 ? 0 : value;
    }
    if (value === undefined) return undefined;
    const type = typeOf(value);
    if (type) {
      const array = value as AnyArray;
      const offset = size;
      layout?.push({ offset, length: array.length, bytesEach: array.BYTES_PER_ELEMENT });
      sections.push({ bytes: new Uint8Array(array.buffer, array.byteOffset, array.byteLength), offset });
      size += Math.ceil(array.byteLength / ALIGN) * ALIGN;
      return { [MARKER]: [type, offset, array.length] };
    }
    if (Array.isArray(value)) {
      let out = value;
      for (let i = 0; i < value.length; i++) {
        keys[depth] = i;
        const item = visit(value[i], depth + 1);
        if (item !== value[i]) {
          if (out === value) out = value.slice();
          out[i] = item;
        }
      }
      return out;
    }
    if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
      const source = value as Record<string, unknown>;
      let out = source;
      for (const key of Object.keys(source)) {
        if (key === MARKER) throw new CodecError(`${path(depth)} uses the reserved key ${MARKER}`);
        keys[depth] = key;
        const item = visit(source[key], depth + 1);
        if (item !== source[key]) {
          if (out === source) out = { ...source };
          out[key] = item;
        }
      }
      return out;
    }
    throw new CodecError(`${path(depth)} holds a ${Object.prototype.toString.call(value)}, which a save cannot hold`);
  };
  const json = JSON.stringify(visit(root, 0));
  const binary = new Uint8Array(size);
  for (const section of sections) binary.set(section.bytes, section.offset);
  return { json, binary };
}

export interface Destination extends ArraySection { bytes: Uint8Array; }
export function decodeTree(json: string, binary: Uint8Array, layout?: Destination[]): unknown {
  const parsed = parseTree(json);
  let next = 0;
  const revive = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') return value;
    // The parsed document belongs exclusively to this decode.
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) value[i] = revive(value[i]);
      return value;
    }
    const marker = (value as Record<string, unknown>)[MARKER];
    if (marker !== undefined) {
      if (!Array.isArray(marker) || marker.length !== 3) throw new CodecError('malformed array marker');
      const [type, offset, length] = marker as [ArrayType, number, number];
      const ctor = ARRAY_TYPES[type];
      if (!Object.hasOwn(ARRAY_TYPES, type) || !Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0) throw new CodecError('malformed array marker');
      const end = offset + length * ctor.BYTES_PER_ELEMENT;
      if (end > binary.length) throw new CodecError('array data runs past the end of the save');
      if (layout) {
        if (offset !== next || Object.keys(value).length !== 1) throw new CodecError('malformed array layout');
        const array = new ctor(length);
        layout.push({ offset, length, bytesEach: ctor.BYTES_PER_ELEMENT, bytes: new Uint8Array(array.buffer) });
        next = Math.ceil(end / ALIGN) * ALIGN;
        return array;
      }
      // A copy, so the array owns aligned memory of its own.
      return new ctor(binary.slice(offset, end).buffer);
    }
    const out = value as Record<string, unknown>;
    for (const key of Object.keys(value)) out[key] = revive((value as Record<string, unknown>)[key]);
    return out;
  };
  const result = revive(parsed);
  if (layout && next !== binary.length) throw new CodecError('invalid array section length');
  return result;
}
