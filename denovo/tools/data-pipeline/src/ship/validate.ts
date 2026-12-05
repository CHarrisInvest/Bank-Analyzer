/**
 * Schema checks on the files that ship (02_data_pipeline.md §8): every JSON file is parsed with
 * its schema from `@denovo/data-schema`, and every table is opened and compared with the
 * description that lists its rows and columns. A file the game could not read must not ship.
 */
import type { z } from 'zod';
import { nameBankSchema } from '@denovo/config';
import {
  BRANCH_FILE_COLUMNS,
  bankSeedsMetaSchema,
  banksFileSchema,
  countyFeaturesMetaSchema,
  creditUnionsFileSchema,
  decodeColumns,
  decodeNeighbors,
  depositModelsFileSchema,
  depositTamMetaSchema,
  geoIndexSchema,
  geoMsasSchema,
  geoStatesSchema,
  hcSeedsMetaSchema,
  holdingCompaniesFileSchema,
  loanFeeTamMetaSchema,
  loanFootprintMetaSchema,
  macroHistoryMetaSchema,
  macroInitialStateSchema,
  regionalMetaSchema,
  type ColumnTable,
  type ColumnType,
} from '@denovo/data-schema';

/** The kinds of file the shipping stage knows how to check; `schema` in config/shipping.json names one. */
export const ASSET_SCHEMAS = [
  'topology',
  'geoIndex',
  'geoStates',
  'geoMsas',
  'neighbors',
  'countyFeatures',
  'depositTam',
  'loanFeeTam',
  'regional',
  'banks',
  'holdingCompanies',
  'branches',
  'depositModels',
  'creditUnions',
  'bankSeeds',
  'loanFootprint',
  'hcSeeds',
  'macroHistory',
  'macroInitialState',
  'nameBank',
] as const;
export type AssetSchema = (typeof ASSET_SCHEMAS)[number];

export interface SchemaCheck {
  /** What is wrong with the file or with a table it describes; empty when it is sound. */
  problems: string[];
  /** Tables the file describes, which this check covered as well. */
  covers: string[];
}

/** A column a description expects of its table; `type` left out when the description does not say. */
interface ExpectedColumn {
  name: string;
  type?: ColumnType;
}

interface TableRef {
  file: string;
  count: number;
  columns: readonly ExpectedColumn[];
}

const MAX_ISSUES = 5;

function parseJson(content: Uint8Array): unknown {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(content));
}

function parsed<T>(schema: z.ZodType<T>, content: Uint8Array, problems: string[]): T | null {
  let value: unknown;
  try {
    value = parseJson(content);
  } catch (error) {
    problems.push(`not readable as JSON (${(error as Error).message})`);
    return null;
  }
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues;
  for (const issue of issues.slice(0, MAX_ISSUES)) problems.push(`${issue.path.length > 0 ? issue.path.join('.') : 'the file'}: ${issue.message}`);
  if (issues.length > MAX_ISSUES) problems.push(`and ${issues.length - MAX_ISSUES} more`);
  return null;
}

function checkTable(label: string, content: Uint8Array | undefined, count: number | null, columns: readonly ExpectedColumn[], problems: string[]): ColumnTable | null {
  if (!content) {
    problems.push(`${label}: the table it describes is not among the shipped files`);
    return null;
  }
  let table: ColumnTable;
  try {
    table = decodeColumns(content);
  } catch (error) {
    problems.push(`${label}: not a readable table (${(error as Error).message})`);
    return null;
  }
  if (count !== null && table.count !== count) problems.push(`${label}: ${table.count} rows, described as ${count}`);
  const absent = columns.filter((column) => table.columns[column.name] === undefined).map((column) => column.name);
  if (absent.length > 0) problems.push(`${label}: no column ${absent.slice(0, MAX_ISSUES).join(', ')}${absent.length > MAX_ISSUES ? ` and ${absent.length - MAX_ISSUES} more` : ''}`);
  const mistyped = columns.filter((column) => column.type !== undefined && table.types[column.name] !== undefined && table.types[column.name] !== column.type);
  for (const column of mistyped.slice(0, MAX_ISSUES)) problems.push(`${label}: column ${column.name} is ${table.types[column.name]}, described as ${column.type}`);
  return table;
}

/** Checks one shipped file. `sibling` returns another shipped file of the same folder by name. */
export function checkAsset(schema: AssetSchema, path: string, content: Uint8Array, sibling: (name: string) => Uint8Array | undefined): SchemaCheck {
  const problems: string[] = [];
  const covers: string[] = [];
  const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
  const described = (ref: TableRef | null): void => {
    if (!ref) return;
    covers.push(`${folder}${ref.file}`);
    checkTable(`${folder}${ref.file}`, sibling(ref.file), ref.count, ref.columns, problems);
  };
  const json = <T>(zod: z.ZodType<T>): T | null => parsed(zod, content, problems);

  switch (schema) {
    case 'topology': {
      let value: unknown;
      try {
        value = parseJson(content);
      } catch (error) {
        problems.push(`not readable as JSON (${(error as Error).message})`);
        break;
      }
      const topology = value as { type?: unknown; objects?: unknown; arcs?: unknown } | null;
      if (topology === null || typeof topology !== 'object' || topology.type !== 'Topology') problems.push('not a TopoJSON topology');
      else if (typeof topology.objects !== 'object' || topology.objects === null || !Array.isArray(topology.arcs) || topology.arcs.length === 0) problems.push('a topology with no objects or no arcs');
      break;
    }
    case 'geoIndex':
      json(geoIndexSchema);
      break;
    case 'geoStates':
      json(geoStatesSchema);
      break;
    case 'geoMsas':
      json(geoMsasSchema);
      break;
    case 'neighbors':
      try {
        const pairs = decodeNeighbors(content);
        if (pairs.a.length === 0) problems.push('no pairs of neighboring counties');
      } catch (error) {
        problems.push(`not a readable list of neighbors (${(error as Error).message})`);
      }
      break;
    case 'countyFeatures': {
      const meta = json(countyFeaturesMetaSchema);
      if (!meta) break;
      described({ file: meta.features.file, count: meta.count, columns: meta.features.columns.flatMap((column) => [{ name: column.name, type: column.type }, { name: column.flag, type: 'u8' as const }]) });
      described({ file: meta.history.file, count: meta.count, columns: meta.history.series.flatMap((series) => [...series.columns.map((name) => ({ name })), { name: series.flag, type: 'u8' as const }]) });
      break;
    }
    case 'depositTam': {
      const meta = json(depositTamMetaSchema);
      if (meta) described({ file: meta.file, count: meta.count, columns: meta.columns });
      break;
    }
    case 'loanFeeTam': {
      const meta = json(loanFeeTamMetaSchema);
      if (meta) described({ file: meta.file, count: meta.count, columns: meta.columns });
      break;
    }
    case 'regional': {
      const meta = json(regionalMetaSchema);
      if (meta) described({ file: meta.file, count: meta.count, columns: [] });
      break;
    }
    case 'banks':
      json(banksFileSchema);
      break;
    case 'holdingCompanies':
      json(holdingCompaniesFileSchema);
      break;
    case 'branches':
      checkTable(path, content, null, BRANCH_FILE_COLUMNS, problems);
      break;
    case 'depositModels':
      json(depositModelsFileSchema);
      break;
    case 'creditUnions':
      json(creditUnionsFileSchema);
      break;
    case 'bankSeeds': {
      const meta = json(bankSeedsMetaSchema);
      if (meta) described({ file: meta.file, count: meta.count, columns: meta.columns });
      break;
    }
    case 'loanFootprint': {
      const meta = json(loanFootprintMetaSchema);
      if (meta) described({ file: meta.file, count: meta.count, columns: [{ name: meta.instColumn }, { name: meta.countyColumn }, ...meta.markets.map((market) => ({ name: market.column }))] });
      break;
    }
    case 'hcSeeds': {
      const meta = json(hcSeedsMetaSchema);
      if (meta) described({ file: meta.file, count: meta.count, columns: meta.columns });
      break;
    }
    case 'macroHistory': {
      const meta = json(macroHistoryMetaSchema);
      if (meta) described({ file: meta.file, count: meta.count, columns: meta.columns.map((column) => ({ name: column.name })) });
      break;
    }
    case 'macroInitialState':
      json(macroInitialStateSchema);
      break;
    case 'nameBank':
      json(nameBankSchema);
      break;
  }
  return { problems, covers };
}
