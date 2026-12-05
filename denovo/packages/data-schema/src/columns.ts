/**
 * Columnar binary container used by the larger shipped assets (structure-of-arrays).
 *
 * Layout, little-endian: 4 bytes magic "DNVC", Uint32 header length H, H bytes of UTF-8 JSON
 * (`{ count, columns: [{ name, type, offset }] }`, space-padded so data starts 8-byte aligned),
 * then each column's values back to back at its 8-byte-aligned offset from the start of the file.
 */
const TYPES = {
  u8: { bytes: 1, make: (n: number) => new Uint8Array(n) },
  u16: { bytes: 2, make: (n: number) => new Uint16Array(n) },
  u32: { bytes: 4, make: (n: number) => new Uint32Array(n) },
  i32: { bytes: 4, make: (n: number) => new Int32Array(n) },
  f32: { bytes: 4, make: (n: number) => new Float32Array(n) },
  f64: { bytes: 8, make: (n: number) => new Float64Array(n) },
} as const;

export type ColumnType = keyof typeof TYPES;
export type ColumnArray = Uint8Array | Uint16Array | Uint32Array | Int32Array | Float32Array | Float64Array;

export interface ColumnSpec {
  name: string;
  type: ColumnType;
  values: ArrayLike<number>;
}

export interface ColumnTable {
  count: number;
  columns: Record<string, ColumnArray>;
  types: Record<string, ColumnType>;
}

const MAGIC = [0x44, 0x4e, 0x56, 0x43];
const align8 = (n: number): number => (n + 7) & ~7;

function write(view: DataView, type: ColumnType, at: number, value: number): void {
  if (type === 'u8') view.setUint8(at, value);
  else if (type === 'u16') view.setUint16(at, value, true);
  else if (type === 'u32') view.setUint32(at, value, true);
  else if (type === 'i32') view.setInt32(at, value, true);
  else if (type === 'f32') view.setFloat32(at, value, true);
  else view.setFloat64(at, value, true);
}

function read(view: DataView, type: ColumnType, at: number): number {
  if (type === 'u8') return view.getUint8(at);
  if (type === 'u16') return view.getUint16(at, true);
  if (type === 'u32') return view.getUint32(at, true);
  if (type === 'i32') return view.getInt32(at, true);
  if (type === 'f32') return view.getFloat32(at, true);
  return view.getFloat64(at, true);
}

const INTEGER_RANGE: Partial<Record<ColumnType, [number, number]>> = {
  u8: [0, 0xff],
  u16: [0, 0xffff],
  u32: [0, 0xffffffff],
  i32: [-0x80000000, 0x7fffffff],
};

export function encodeColumns(count: number, specs: readonly ColumnSpec[]): Uint8Array {
  const names = new Set<string>();
  for (const spec of specs) {
    if (names.has(spec.name)) throw new Error(`Duplicate column ${spec.name}`);
    names.add(spec.name);
    if (spec.values.length !== count) throw new Error(`Column ${spec.name} has ${spec.values.length} values, expected ${count}`);
  }
  const layout = (start: number) => {
    let offset = start;
    return specs.map((spec) => {
      const at = align8(offset);
      offset = at + count * TYPES[spec.type].bytes;
      return { name: spec.name, type: spec.type, offset: at };
    });
  };
  // Offsets depend on the header length and the header length on the offsets' digits: grow until it fits.
  let headerLength = 0;
  let columns = layout(8);
  for (;;) {
    const needed = align8(8 + JSON.stringify({ count, columns }).length) - 8;
    if (needed <= headerLength) break;
    headerLength = needed;
    columns = layout(8 + headerLength);
  }
  const header = JSON.stringify({ count, columns }).padEnd(headerLength, ' ');
  const last = columns.at(-1);
  const lastSpec = specs.at(-1);
  const total = last && lastSpec ? last.offset + count * TYPES[lastSpec.type].bytes : 8 + headerLength;
  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);
  MAGIC.forEach((b, i) => view.setUint8(i, b));
  view.setUint32(4, headerLength, true);
  bytes.set(new TextEncoder().encode(header), 8);
  specs.forEach((spec, c) => {
    const column = columns[c];
    if (!column) return;
    const range = INTEGER_RANGE[spec.type];
    const size = TYPES[spec.type].bytes;
    for (let i = 0; i < count; i += 1) {
      const value = spec.values[i] ?? Number.NaN;
      if (range ? !Number.isInteger(value) || value < range[0] || value > range[1] : !Number.isFinite(value)) {
        throw new Error(`Column ${spec.name} row ${i}: ${value} does not fit ${spec.type}`);
      }
      write(view, spec.type, column.offset + i * size, value);
    }
  });
  return bytes;
}

export function decodeColumns(bytes: Uint8Array): ColumnTable {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 8 || MAGIC.some((b, i) => view.getUint8(i) !== b)) throw new Error('Not a column table');
  const headerLength = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + headerLength))) as {
    count: number;
    columns: { name: string; type: ColumnType; offset: number }[];
  };
  const table: ColumnTable = { count: header.count, columns: {}, types: {} };
  for (const column of header.columns) {
    const type = TYPES[column.type];
    if (!type) throw new Error(`Column ${column.name}: unknown type ${String(column.type)}`);
    if (column.offset + header.count * type.bytes > bytes.byteLength) throw new Error(`Column ${column.name} is truncated`);
    const out = type.make(header.count);
    for (let i = 0; i < header.count; i += 1) out[i] = read(view, column.type, column.offset + i * type.bytes);
    table.columns[column.name] = out;
    table.types[column.name] = column.type;
  }
  return table;
}
