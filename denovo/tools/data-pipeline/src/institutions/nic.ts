import path from 'node:path';
import { parseCsv, type CsvRow } from '../io/csv';
import { readZipEntry } from '../io/zip';

/** Attributes of one NIC entity as of the data date. */
export interface NicEntity {
  rssd: number;
  name: string;
  /** NIC entity type, e.g. BHC, FHD (domestic financial holding company), SLHC, NMB, DEO. */
  entityType: string;
  bhc: boolean;
  fhc: boolean;
  slhc: boolean;
  domestic: boolean;
  /** NIC charter type; 340 is an industrial bank. */
  charterType: number;
  secReportingCode: number;
}

export interface NicData {
  entities: Map<number, NicEntity>;
  /** Controlling parent -> offspring links in force on the data date. */
  controlLinks: { parent: number; child: number }[];
}

const ATTRIBUTE_COLUMNS = [
  'ID_RSSD', 'DT_START', 'DT_END', 'NM_LGL', 'ENTITY_TYPE', 'BHC_IND', 'FHC_IND', 'SLHC_IND', 'DOMESTIC_IND',
  'CHTR_TYPE_CD', 'SEC_RPTG_STATUS',
] as const;
const RELATIONSHIP_COLUMNS = ['ID_RSSD_PARENT', 'ID_RSSD_OFFSPRING', 'DT_START', 'DT_END', 'CTRL_IND'] as const;

const toEntity = (row: CsvRow): NicEntity => ({
  rssd: Number(row['ID_RSSD']),
  name: (row['NM_LGL'] ?? '').trim(),
  entityType: (row['ENTITY_TYPE'] ?? '').trim(),
  bhc: row['BHC_IND'] === '1',
  fhc: row['FHC_IND'] === '1' || row['FHC_IND'] === '2',
  slhc: row['SLHC_IND'] === '1',
  domestic: row['DOMESTIC_IND'] !== 'N',
  charterType: Number(row['CHTR_TYPE_CD'] ?? 0),
  secReportingCode: Number(row['SEC_RPTG_STATUS'] ?? 0),
});

/**
 * Pick each entity's attribute row in force on `asOf` (YYYYMMDD). Entities with no row covering
 * that date fall back to their latest row starting on or before it, else their earliest row.
 */
export function selectAttributes(rows: readonly CsvRow[], asOf: number): Map<number, NicEntity> {
  const best = new Map<number, { rank: number; start: number; row: CsvRow }>();
  for (const row of rows) {
    const rssd = Number(row['ID_RSSD']);
    const start = Number(row['DT_START']);
    const end = Number(row['DT_END']);
    if (!Number.isInteger(rssd)) continue;
    // rank 2: covers asOf; rank 1: started before asOf; rank 0: starts after.
    const rank = start <= asOf && asOf <= end ? 2 : start <= asOf ? 1 : 0;
    const current = best.get(rssd);
    const better =
      !current ||
      rank > current.rank ||
      (rank === current.rank && (rank === 0 ? start < current.start : start > current.start));
    if (better) best.set(rssd, { rank, start, row });
  }
  return new Map([...best].map(([rssd, entry]) => [rssd, toEntity(entry.row)]));
}

export function selectControlLinks(rows: readonly CsvRow[], asOf: number): { parent: number; child: number }[] {
  const seen = new Set<string>();
  const links: { parent: number; child: number }[] = [];
  for (const row of rows) {
    if (row['CTRL_IND'] !== '1') continue;
    if (!(Number(row['DT_START']) <= asOf && asOf <= Number(row['DT_END']))) continue;
    const parent = Number(row['ID_RSSD_PARENT']);
    const child = Number(row['ID_RSSD_OFFSPRING']);
    const key = `${parent}>${child}`;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ parent, child });
  }
  return links.sort((a, b) => a.parent - b.parent || a.child - b.child);
}

export async function readNic(rawDir: string, asOf: number): Promise<NicData> {
  const read = async (name: string, columns: readonly string[]) =>
    parseCsv(await readZipEntry(path.join(rawDir, 'nic', `${name}.zip`), /\.csv$/i), name, columns);
  const active = await read('CSV_ATTRIBUTES_ACTIVE', ATTRIBUTE_COLUMNS);
  const closed = await read('CSV_ATTRIBUTES_CLOSED', ATTRIBUTE_COLUMNS);
  const relationships = await read('CSV_RELATIONSHIPS', RELATIONSHIP_COLUMNS);
  return {
    entities: selectAttributes([...active, ...closed], asOf),
    controlLinks: selectControlLinks(relationships, asOf),
  };
}
