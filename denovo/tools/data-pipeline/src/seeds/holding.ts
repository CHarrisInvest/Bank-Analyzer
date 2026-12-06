/**
 * Holding company seeds from the FR Y-9 bulk files (02_data_pipeline.md §6). One file carries
 * three reports: the consolidated FR Y-9C (BHCK and BHCA columns), the parent-only FR Y-9LP
 * (BHCP) and the small parent-only FR Y-9SP (BHSP, June and December only). Amounts are
 * thousands of dollars in the files and dollars here.
 */
import { HC_SOURCES, type HcSeedsMeta } from '@denovo/data-schema';
import { findRawFiles } from '../io/lines';
import { listZipEntries, readZipEntry } from '../io/zip';

/** Codes read, by form. The same four-character suffix means the same line on each form. */
const PARENT = ['2170', '3210', '3239', '3283', '4073', '4340', '0508'];
const CODES = [
  ...PARENT.flatMap((suffix) => [`BHCP${suffix}`, `BHSP${suffix}`]),
  'BHSP8519',
  ...['2170', '3210', '3163', '4074', '4079', '4093', '4340', '4460', '4598', '4783', '4062', 'C699'].map((suffix) => `BHCK${suffix}`),
  ...['P859', '8274', '3792', 'A223'].map((suffix) => `BHCA${suffix}`),
  // Advanced-approaches companies leave BHCAP859 blank and report common equity tier 1 here.
  'BHCWP859',
];

/** Filled-in codes by RSSD id, dollars. */
export type Y9File = Map<number, Map<string, number>>;

export function parseY9(text: string): Y9File {
  const lines = text.split(/\r?\n/);
  const header = (lines[0] ?? '').split('^');
  const id = header.indexOf('RSSD9001');
  if (id === -1) throw new Error('FR Y-9 file: no RSSD9001 column');
  const wanted = new Set(CODES);
  const columns = header.flatMap((code, at) => (wanted.has(code) ? [{ code, at }] : []));
  const out: Y9File = new Map();
  for (const line of lines.slice(1)) {
    if (line === '') continue;
    const row = line.split('^');
    const rssd = Number(row[id]);
    if (!Number.isInteger(rssd) || rssd <= 0) continue;
    const filer = new Map<string, number>();
    for (const { code, at } of columns) {
      const cell = (row[at] ?? '').trim();
      const value = cell === '' ? Number.NaN : Number(cell);
      if (Number.isFinite(value)) filer.set(code, value * 1000);
    }
    out.set(rssd, filer);
  }
  return out;
}

export interface Y9Inputs {
  /** The quarter of the seeds. */
  latest: Y9File;
  /** The December before it and the same quarter a year earlier, to turn year-to-date income into a year's. */
  yearEnd: Y9File | null;
  yearAgo: Y9File | null;
}

async function readY9File(rawDir: string, asOf: string): Promise<Y9File | null> {
  const stamp = asOf.replaceAll('-', '');
  const zip = (await findRawFiles(rawDir, 'y9c', new RegExp(`^BHCF${stamp}\\.ZIP$`, 'i')))[0];
  if (!zip) return null;
  const entry = (await listZipEntries(zip)).find((name) => /\.txt$/i.test(name));
  if (!entry) throw new Error(`${zip}: no text file inside`);
  return parseY9((await readZipEntry(zip, new RegExp(`^${entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`))).toString('latin1'));
}

export async function readY9(rawDir: string, asOf: string): Promise<Y9Inputs> {
  const year = Number(asOf.slice(0, 4));
  const [latest, yearEnd, yearAgo] = await Promise.all([readY9File(rawDir, asOf), readY9File(rawDir, `${year - 1}-12-31`), readY9File(rawDir, `${year - 1}${asOf.slice(4)}`)]);
  if (!latest) throw new Error(`data/raw/y9c has no BHCF file for ${asOf}`);
  return { latest, yearEnd, yearAgo };
}

export const HC_COLUMNS = [
  { name: 'source', type: 'u8', unit: 'level', label: 'Which filing the figures come from' },
  { name: 'bankAssets', type: 'f64', unit: 'dollars', label: 'Total assets of the bank subsidiaries' },
  { name: 'bankEquity', type: 'f64', unit: 'dollars', label: 'Equity of the bank subsidiaries' },
  { name: 'consolidatedAssets', type: 'f64', unit: 'dollars', label: 'Consolidated total assets' },
  { name: 'consolidatedEquity', type: 'f64', unit: 'dollars', label: 'Consolidated equity' },
  { name: 'nonbankAssets', type: 'f64', unit: 'dollars', label: 'Consolidated assets beyond the bank subsidiaries' },
  { name: 'goodwill', type: 'f64', unit: 'dollars', label: 'Consolidated goodwill' },
  { name: 'parentAssets', type: 'f64', unit: 'dollars', label: 'Parent company total assets' },
  { name: 'parentInvestmentInBanks', type: 'f64', unit: 'dollars', label: 'Parent company equity investment in bank subsidiaries' },
  { name: 'parentLiabilities', type: 'f64', unit: 'dollars', label: 'Parent company liabilities (debt and other)' },
  { name: 'parentEquity', type: 'f64', unit: 'dollars', label: 'Parent company equity' },
  { name: 'preferredStock', type: 'f64', unit: 'dollars', label: 'Perpetual preferred stock' },
  { name: 'subordinatedDebt', type: 'f64', unit: 'dollars', label: 'Consolidated subordinated notes, including those held by trusts' },
  { name: 'cet1', type: 'f64', unit: 'dollars', label: 'Common equity tier 1 capital' },
  { name: 'tier1', type: 'f64', unit: 'dollars', label: 'Tier 1 capital' },
  { name: 'totalCapital', type: 'f64', unit: 'dollars', label: 'Total capital' },
  { name: 'riskWeightedAssets', type: 'f64', unit: 'dollars', label: 'Risk-weighted assets' },
  { name: 'netIncome', type: 'f64', unit: 'dollarsPerYear', label: 'Net income' },
  { name: 'parentInterestExpense', type: 'f64', unit: 'dollarsPerYear', label: 'Parent company interest expense' },
  { name: 'bankDividends', type: 'f64', unit: 'dollarsPerYear', label: 'Dividends received from bank subsidiaries' },
  { name: 'netInterestIncome', type: 'f64', unit: 'dollarsPerYear', label: 'Consolidated net interest income' },
  { name: 'noninterestIncome', type: 'f64', unit: 'dollarsPerYear', label: 'Consolidated noninterest income' },
  { name: 'noninterestExpense', type: 'f64', unit: 'dollarsPerYear', label: 'Consolidated noninterest expense' },
  { name: 'commonDividends', type: 'f64', unit: 'dollarsPerYear', label: 'Dividends declared on common stock' },
  { name: 'preferredDividends', type: 'f64', unit: 'dollarsPerYear', label: 'Dividends declared on preferred stock' },
  { name: 'buybacks', type: 'f64', unit: 'dollarsPerYear', label: 'Purchases of treasury stock' },
  { name: 'doubleLeverage', type: 'f32', unit: 'ratio', label: 'Investment in bank subsidiaries over parent equity' },
] as const satisfies readonly HcSeedsMeta['columns'][number][];
export type HcColumn = (typeof HC_COLUMNS)[number]['name'];

export interface HcBankTotals {
  assets: number;
  equity: number;
  netIncome: number;
}

const filedAssets = (filer: ReadonlyMap<string, number> | undefined): number => filer?.get('BHCK2170') ?? filer?.get('BHCP2170') ?? filer?.get('BHSP2170') ?? 0;

/**
 * Which company's filing stands for the holding company: its own (the first candidate) when it
 * files, otherwise the largest filer among the other companies above its banks. A group owned
 * abroad files through its United States intermediate holding company, not its foreign parent.
 */
export function chooseFiler(candidates: readonly number[], latest: Y9File): number {
  const own = candidates[0] ?? 0;
  if (filedAssets(latest.get(own)) > 0) return own;
  let best = own;
  for (const rssd of candidates.slice(1)) if (filedAssets(latest.get(rssd)) > filedAssets(latest.get(best))) best = rssd;
  return best;
}

/**
 * One holding company's seed. Without a filing the parent is taken to hold its banks' equity
 * and nothing else.
 */
export function buildHcSeed(candidates: readonly number[], banks: HcBankTotals, y9: Y9Inputs, asOf: string): Record<HcColumn, number> {
  const rssd = chooseFiler(candidates, y9.latest);
  const filer = y9.latest.get(rssd);
  const form = filer?.has('BHCP2170') ? 'BHCP' : filer?.has('BHSP2170') ? 'BHSP' : null;
  const consolidated = filer?.has('BHCK2170') ?? false;
  const now = (code: string): number => filer?.get(code) ?? 0;
  const monthsElapsed = Number(asOf.slice(5, 7));
  /** A year-to-date line over the latest twelve months, or scaled up to a year when an earlier file is missing. */
  const yearly = (code: string): number => {
    if (!filer?.has(code)) return 0;
    const yearEnd = y9.yearEnd?.get(rssd)?.get(code);
    const yearAgo = y9.yearAgo?.get(rssd)?.get(code);
    if (monthsElapsed === 12) return now(code);
    return yearEnd !== undefined && yearAgo !== undefined ? now(code) + yearEnd - yearAgo : (now(code) * 12) / monthsElapsed;
  };
  const parentAssets = form ? now(`${form}2170`) : banks.equity;
  const parentEquity = form ? now(`${form}3210`) : banks.equity;
  const investment = form ? now(`${form}3239`) : banks.equity;
  const consolidatedAssets = consolidated ? now('BHCK2170') : form === 'BHSP' && now('BHSP8519') > 0 ? now('BHSP8519') : banks.assets;
  return {
    source: HC_SOURCES.indexOf(consolidated ? 'consolidated' : form === 'BHCP' ? 'parentOnly' : form === 'BHSP' ? 'smallParent' : 'none'),
    bankAssets: banks.assets,
    bankEquity: banks.equity,
    consolidatedAssets,
    consolidatedEquity: consolidated ? now('BHCK3210') : parentEquity,
    nonbankAssets: Math.max(0, consolidatedAssets - banks.assets),
    goodwill: now('BHCK3163'),
    parentAssets,
    parentInvestmentInBanks: investment,
    parentLiabilities: parentAssets - parentEquity,
    parentEquity,
    preferredStock: form ? now(`${form}3283`) : 0,
    subordinatedDebt: now('BHCK4062') + now('BHCKC699'),
    cet1: filer?.has('BHCAP859') ? now('BHCAP859') : now('BHCWP859'),
    tier1: now('BHCA8274'),
    totalCapital: now('BHCA3792'),
    riskWeightedAssets: now('BHCAA223'),
    netIncome: consolidated ? yearly('BHCK4340') : form ? yearly(`${form}4340`) : banks.netIncome,
    parentInterestExpense: form ? yearly(`${form}4073`) : 0,
    bankDividends: form ? yearly(`${form}0508`) : 0,
    netInterestIncome: yearly('BHCK4074'),
    noninterestIncome: yearly('BHCK4079'),
    noninterestExpense: yearly('BHCK4093'),
    commonDividends: yearly('BHCK4460'),
    preferredDividends: yearly('BHCK4598'),
    buybacks: yearly('BHCK4783'),
    doubleLeverage: parentEquity > 0 ? investment / parentEquity : 0,
  };
}
