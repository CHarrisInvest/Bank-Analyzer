import {
  encodeColumns,
  type ColumnSpec,
  type ColumnType,
  type CountyFeatureColumn,
  type CountyFeatureSeries,
  type FeatureUnit,
} from '@denovo/data-schema';

export interface FeatureDef {
  name: string;
  type: ColumnType;
  unit: FeatureUnit;
  label: string;
  source: string;
  /** Flag column; defaults to `<name>Flag`. Columns filled together share one. */
  flag?: string;
  /** True when negative values are meaningful (losses, net outflows, falling prices). */
  signed?: boolean;
}

export interface SeriesDef {
  id: string;
  type: ColumnType;
  unit: FeatureUnit;
  label: string;
  source: string;
  frequency: 'annual' | 'monthly';
}

const INTEGER_TYPES = new Set<ColumnType>(['u8', 'u16', 'u32', 'i32']);

/** Collects county columns with their imputation flags, checks them, and encodes a column table. */
export class FeatureTable {
  readonly columns: { def: FeatureDef; flag: string; values: Float64Array }[] = [];
  readonly series: CountyFeatureSeries[] = [];
  readonly flags = new Map<string, Uint8Array>();

  constructor(readonly count: number) {}

  private check(def: Pick<FeatureDef, 'name' | 'unit' | 'signed'>, values: Float64Array): void {
    if (values.length !== this.count) throw new Error(`County features: ${def.name} has ${values.length} rows, expected ${this.count}`);
    if (this.columns.some((column) => column.def.name === def.name)) throw new Error(`County features: duplicate column ${def.name}`);
    for (let c = 0; c < values.length; c += 1) {
      const value = values[c] ?? Number.NaN;
      if (!Number.isFinite(value)) throw new Error(`County features: ${def.name} has no value for county index ${c}`);
      if (!def.signed && value < 0) throw new Error(`County features: ${def.name} is negative (${value}) for county index ${c}`);
      if (def.unit === 'share' && value > 1 + 1e-9) throw new Error(`County features: ${def.name} is above 1 (${value}) for county index ${c}`);
    }
  }

  private setFlag(name: string, flags: Uint8Array): void {
    if (!this.flags.has(name)) this.flags.set(name, flags);
  }

  add(def: FeatureDef, values: Float64Array, flags: Uint8Array): void {
    this.check(def, values);
    const flag = def.flag ?? `${def.name}Flag`;
    this.setFlag(flag, flags);
    this.columns.push({ def, flag, values: INTEGER_TYPES.has(def.type) ? values.map(Math.round) : values });
  }

  addSeries(def: SeriesDef, periods: readonly string[], columns: readonly Float64Array[], flags: Uint8Array): void {
    const names = periods.map((period) => `${def.id}_${period.replace('-', '')}`);
    const flag = `${def.id}Flag`;
    columns.forEach((values, i) => {
      const name = names[i] ?? '';
      this.check({ name, unit: def.unit }, values);
      this.columns.push({ def: { name, type: def.type, unit: def.unit, label: def.label, source: def.source }, flag, values });
    });
    this.setFlag(flag, flags);
    this.series.push({ id: def.id, label: def.label, unit: def.unit, source: def.source, frequency: def.frequency, periods: [...periods], columns: names, flag });
  }

  get(name: string): Float64Array {
    const column = this.columns.find((entry) => entry.def.name === name);
    if (!column) throw new Error(`County features: no column ${name}`);
    return column.values;
  }

  meta(): CountyFeatureColumn[] {
    return this.columns.map(({ def, flag }) => ({ name: def.name, type: def.type, unit: def.unit, label: def.label, source: def.source, flag }));
  }

  encode(): Uint8Array {
    const specs: ColumnSpec[] = this.columns.map(({ def, values }) => ({ name: def.name, type: def.type, values }));
    for (const [name, values] of this.flags) specs.push({ name, type: 'u8', values });
    return encodeColumns(this.count, specs);
  }
}
