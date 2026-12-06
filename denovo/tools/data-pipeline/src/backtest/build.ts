/**
 * Inputs for the backtest of the other banks (22_calibration_and_validation.md §3): the banks of
 * the game as their call reports showed them two years before the data date, the economy as it
 * stood then, the months that followed as they actually went, and which banks took over
 * another in between (their growth is not their own). Written to `data/processed/backtest/`
 * and never shipped: the game does not replay history.
 */
import { gameConfig } from '@denovo/config';
import { decodeColumns, type MacroInitialState } from '@denovo/data-schema';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { DepositAssets } from '../deposits/build';
import type { InstitutionAssets } from '../institutions/build';
import { parseCsv } from '../io/csv';
import { readZipEntry } from '../io/zip';
import { buildMacro, readMacroSources } from '../macro/build';
import type { MacroConfig } from '../macro/config';
import { buildBankSeeds, readSeedInputs } from '../seeds/build';
import type { BankSeedsConfig } from '../seeds/config';
import type { TamAssets } from '../tam/build';
import type { LoanFeeTamConfig } from '../tam/config';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const backtestConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** The quarter end the banks are read as of. */
  asOf: date,
  /** The first day of the first month replayed. */
  startDate: date,
  /**
   * NIC transformation codes that put another institution's business into a bank: 1 a charter
   * discontinued (a merger), 7 a sale of assets, 9 a merger in which the charter was kept, and
   * 50 a failure taken over with assistance.
   */
  mergerCodes: z.array(z.number().int()).min(1),
});
export type BacktestConfig = z.infer<typeof backtestConfigSchema>;

export async function loadBacktestConfig(): Promise<BacktestConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'backtest.json');
  return backtestConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}

/** `backtest/macro-path.json`: every series of the macro history for the months replayed, oldest first. */
export interface BacktestMacroPath {
  /** First month replayed, `YYYY-MM`. */
  start: string;
  months: number;
  series: Record<string, (number | null)[]>;
}

/** `backtest/mergers.json`: the banks that absorbed another institution between the two dates, by InstId. */
export interface BacktestMergers {
  from: string;
  through: string;
  banks: number[];
}

export interface BacktestSummary {
  asOf: string;
  through: string;
  banks: number;
  /** Banks of the game that filed a call report for the earlier quarter. */
  filed: number;
  quarters: string[];
  totals: { assets: number; loans: number; deposits: number; equity: number };
  months: number;
  mergers: number;
  /** The seed build's own checks, for the earlier date. They do not stop the build: some are set for the game's data. */
  gates: { label: string; value: string; limit: string; pass: boolean }[];
}

const monthNumber = (label: string): number => Number(label.slice(0, 4)) * 12 + Number(label.slice(5, 7)) - 1;

/** The banks that took in another institution after `from` and up to `through` (both `YYYYMMDD`), from the NIC transformations. */
export function absorbingBanks(rows: readonly Record<string, string | undefined>[], bankRssd: readonly number[], from: number, through: number, codes: readonly number[]): number[] {
  const idOf = new Map<number, number>();
  bankRssd.forEach((rssd, id) => {
    if (rssd > 0) idOf.set(rssd, id);
  });
  const found = new Set<number>();
  for (const row of rows) {
    const when = Number(row['DT_TRANS']);
    if (!(when > from && when <= through) || !codes.includes(Number(row['TRNSFM_CD']))) continue;
    const id = idOf.get(Number(row['ID_RSSD_SUCCESSOR']));
    // A bank renamed or rechartered is its own successor; that is no merger.
    if (id !== undefined && Number(row['ID_RSSD_PREDECESSOR']) !== Number(row['ID_RSSD_SUCCESSOR'])) found.add(id);
  }
  return [...found].sort((a, b) => a - b);
}

export async function runBacktestStage(
  rawDir: string,
  processedDir: string,
  institutions: InstitutionAssets,
  deposits: DepositAssets,
  tam: TamAssets,
  tamConfig: LoanFeeTamConfig,
  seedsConfig: BankSeedsConfig,
  macroConfig: MacroConfig,
  config: BacktestConfig,
): Promise<{ summary: BacktestSummary; files: string[] }> {
  const through = gameConfig.dataAsOf;

  // The banks, as their call reports of the earlier quarter showed them.
  const inputs = await readSeedInputs(rawDir, institutions, deposits, tam, tamConfig, seedsConfig, config.asOf, false);
  const seeds = buildBankSeeds(inputs, seedsConfig);

  // The economy as it stood then, and the months since as they went.
  const sources = await readMacroSources(rawDir, macroConfig);
  const then: MacroInitialState = buildMacro({ asOf: config.asOf, startDate: config.startDate, ...sources, leaveOutLateSeries: true }, macroConfig).initialState;
  const now = buildMacro({ asOf: through, startDate: gameConfig.startDate, ...sources }, macroConfig);
  const history = decodeColumns(now.history);
  const first = monthNumber(config.startDate) - monthNumber(now.historyMeta.start);
  const months = monthNumber(through) - monthNumber(config.startDate) + 1;
  if (first < 0 || months < 1 || first + months !== now.historyMeta.count) throw new Error(`backtest: the macro history (${now.historyMeta.start} to ${now.historyMeta.end}) does not cover ${config.startDate} to ${through}`);
  const macroPath: BacktestMacroPath = { start: config.startDate.slice(0, 7), months, series: {} };
  for (const column of now.historyMeta.columns) {
    const values = history.columns[column.name];
    if (!values) throw new Error(`backtest: the macro history has no column ${column.name}`);
    macroPath.series[column.name] = Array.from({ length: months }, (_, i) => {
      const value = values[first + i] as number;
      return Number.isFinite(value) ? value : null;
    });
  }

  // The banks whose two years include somebody else's business.
  const stamp = (text: string) => Number(text.replaceAll('-', ''));
  const transformations = parseCsv(await readZipEntry(path.join(rawDir, 'nic', 'CSV_TRANSFORMATIONS.zip'), /\.csv$/i), 'CSV_TRANSFORMATIONS', ['ID_RSSD_PREDECESSOR', 'ID_RSSD_SUCCESSOR', 'DT_TRANS', 'TRNSFM_CD']);
  const mergers: BacktestMergers = { from: config.asOf, through, banks: absorbingBanks(transformations, inputs.bankRssd, stamp(config.asOf), stamp(through), config.mergerCodes) };

  const dir = path.join(processedDir, 'backtest');
  await mkdir(dir, { recursive: true });
  const outputs: [string, string | Uint8Array][] = [
    [path.join(dir, 'seeds.json'), JSON.stringify(seeds.meta)],
    [path.join(dir, seeds.meta.file), seeds.seeds],
    [path.join(dir, 'macro-initial-state.json'), JSON.stringify(then)],
    [path.join(dir, 'macro-path.json'), JSON.stringify(macroPath)],
    [path.join(dir, 'mergers.json'), JSON.stringify(mergers)],
  ];
  for (const [file, content] of outputs) await writeFile(file, content);
  const s = seeds.summary;
  return {
    summary: { asOf: config.asOf, through, banks: s.banks, filed: s.filed, quarters: s.quarters, totals: { assets: s.totals.assets, loans: s.totals.loans, deposits: s.totals.deposits, equity: s.totals.equity }, months, mergers: mergers.banks.length, gates: s.gates },
    files: outputs.map(([file]) => file),
  };
}
