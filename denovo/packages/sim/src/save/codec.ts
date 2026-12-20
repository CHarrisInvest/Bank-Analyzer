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
      if (!ctor || !Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length < 0) throw new CodecError('malformed array marker');
      sections.push({ offset, length, bytesEach: ctor.BYTES_PER_ELEMENT });
      return;
    }
    for (const key of Object.keys(value)) visit((value as Record<string, unknown>)[key]);
  };
  visit(parsed);
  return sections;
}
export function parseTree(json:string):unknown {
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

export function encodeTree(root: unknown, layout?:ArraySection[]): EncodedTree {
  if (!littleEndian) throw new CodecError('saves are written on little-endian machines only');
  const sections: { bytes: Uint8Array; offset: number }[] = [];
  let size = 0;
  const visit = (value: unknown, path: string): unknown => {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new CodecError(`${path} is ${value}, which a save cannot hold`);
      // JSON has no negative zero; the state never depends on one outside typed arrays.
      return value === 0 ? 0 : value;
    }
    if (value === undefined) return undefined;
    const type = typeOf(value);
    if (type) {
      const array = value as AnyArray;
      const offset = size;
      layout?.push({offset,length:array.length,bytesEach:array.BYTES_PER_ELEMENT});
      sections.push({ bytes: new Uint8Array(array.buffer, array.byteOffset, array.byteLength), offset });
      size += Math.ceil(array.byteLength / ALIGN) * ALIGN;
      return { [MARKER]: [type, offset, array.length] };
    }
    if (Array.isArray(value)) return value.map((item, i) => visit(item, `${path}[${i}]`) ?? null);
    if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(value)) {
        if (key === MARKER) throw new CodecError(`${path} uses the reserved key ${MARKER}`);
        const item = visit((value as Record<string, unknown>)[key], `${path}.${key}`);
        if (item !== undefined) out[key] = item;
      }
      return out;
    }
    throw new CodecError(`${path} holds a ${Object.prototype.toString.call(value)}, which a save cannot hold`);
  };
  const json = JSON.stringify(visit(root, 'state'));
  const binary = new Uint8Array(size);
  for (const section of sections) binary.set(section.bytes, section.offset);
  return { json, binary };
}

export function decodeTree(json: string, binary: Uint8Array, parsed:unknown=parseTree(json)): unknown {
  const revive = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(revive);
    const marker = (value as Record<string, unknown>)[MARKER];
    if (marker !== undefined) {
      if (!Array.isArray(marker) || marker.length !== 3) throw new CodecError('malformed array marker');
      const [type, offset, length] = marker as [ArrayType, number, number];
      const ctor = ARRAY_TYPES[type];
      if (!ctor || !Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length < 0) throw new CodecError('malformed array marker');
      const end = offset + length * ctor.BYTES_PER_ELEMENT;
      if (end > binary.length) throw new CodecError('array data runs past the end of the save');
      // A copy, so the array owns aligned memory of its own.
      return new ctor(binary.slice(offset, end).buffer);
    }
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) out[key] = revive((value as Record<string, unknown>)[key]);
    return out;
  };
  return revive(parsed);
}
