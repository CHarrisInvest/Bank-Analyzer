/**
 * The Federal Reserve's "Charge-Off and Delinquency Rates on Loans and Leases at Commercial
 * Banks" (REQUIRED_DATA_FILES.md item 20) as the credit model's calibration target
 * (22_calibration_and_validation.md §1): quarterly rates by kind of loan, seasonally adjusted,
 * for all banks, the hundred largest and the rest. Read by `pnpm sim:calibrate --layer credit`;
 * the game does not ship it.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CREDIT_HISTORY_BANKS, CREDIT_HISTORY_LOANS, creditHistorySchema, type CreditHistory } from '@denovo/data-schema';
import { parseCsv } from '../io/csv';
import { findRawFiles } from '../io/lines';

const DIR = 'macro/chgdel';
const FILES = { list: /^chgdel_series_list\.csv$/i, long: /^chgdel_all_series_long\.csv$/i };

/** The release's codes, and what each is called here. */
const LOANS: Readonly<Record<string, (typeof CREDIT_HISTORY_LOANS)[number]>> = {
  TOTAL: 'total',
  REALL: 'realEstate',
  RERES: 'residential',
  RECI: 'commercialRealEstate',
  REFARM: 'farmland',
  CI: 'business',
  CONALL: 'consumer',
  CONCC: 'creditCards',
  CONOTH: 'otherConsumer',
  AG: 'farmProduction',
  LEASE: 'leases',
};
const BANKS: Readonly<Record<string, (typeof CREDIT_HISTORY_BANKS)[number]>> = { ALL: 'all', TOP100: 'top100', OTHER: 'other' };
const MEASURES: Readonly<Record<string, 'chargeOff' | 'delinquency'>> = { CHG: 'chargeOff', DEL: 'delinquency' };

export interface CreditHistoryGate {
  readonly label: string;
  readonly value: string;
  readonly limit: string;
  readonly pass: boolean;
}

export interface CreditHistoryAssets {
  readonly history: CreditHistory;
  readonly gates: readonly CreditHistoryGate[];
}

/** Quarters since year 0 of a date `YYYY-MM-DD` that ends a quarter. */
function quarterOf(date: string, source: string): number {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
  const month = match ? Number(match[2]) : Number.NaN;
  if (!match || month % 3 !== 0) throw new Error(`${source}: "${date}" is not the end of a quarter`);
  return Number(match[1]) * 4 + month / 3 - 1;
}

const label = (quarter: number) => `${Math.floor(quarter / 4)}Q${(quarter % 4) + 1}`;

/** `asOf` is the game's data date: quarters that end after it are left out, as the game knows nothing of them. */
export function buildCreditHistory(list: Buffer | string, long: Buffer | string, asOf: string): CreditHistoryAssets {
  const lastKnown = Math.floor((Number(asOf.slice(0, 4)) * 12 + Number(asOf.slice(5, 7)) - 3) / 3);
  let later = 0;
  const listSource = `${DIR}/chgdel_series_list.csv`;
  const longSource = `${DIR}/chgdel_all_series_long.csv`;
  // Seasonally adjusted series only: the unadjusted ones repeat each rate in three forms.
  const wanted = new Map<string, { measure: 'chargeOff' | 'delinquency'; loans: (typeof CREDIT_HISTORY_LOANS)[number]; banks: (typeof CREDIT_HISTORY_BANKS)[number]; values: Map<number, number> }>();
  for (const row of parseCsv(list, listSource)) {
    const measure = MEASURES[row['measure'] ?? ''];
    const loans = LOANS[row['loan_type'] ?? ''];
    const banks = BANKS[row['bank_size'] ?? ''];
    if (row['seasonal_adj'] !== 'SA' || !measure || !loans || !banks) continue;
    if (row['unit'] !== 'Percentage') throw new Error(`${listSource}: series ${row['series_name']} is in "${row['unit']}", not percent`);
    wanted.set(row['series_name'] ?? '', { measure, loans, banks, values: new Map() });
  }
  if (wanted.size === 0) throw new Error(`${listSource}: no seasonally adjusted series found`);
  let first = Number.POSITIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  for (const row of parseCsv(long, longSource)) {
    const series = wanted.get(row['series_name'] ?? '');
    const text = (row['value'] ?? '').trim();
    if (!series || text === '') continue;
    const value = Number(text);
    if (!Number.isFinite(value)) throw new Error(`${longSource}: series ${row['series_name']} has "${text}" at ${row['period_end']}`);
    const quarter = quarterOf(row['period_end'] ?? '', longSource);
    if (quarter > lastKnown) {
      later += 1;
      continue;
    }
    series.values.set(quarter, value / 100);
    first = Math.min(first, quarter);
    last = Math.max(last, quarter);
  }
  if (!Number.isFinite(first)) throw new Error(`${longSource}: no observations of the seasonally adjusted series`);
  const quarters = last - first + 1;
  const order = (s: { measure: string; loans: string; banks: string }) => `${s.measure === 'chargeOff' ? 0 : 1}-${String(CREDIT_HISTORY_BANKS.indexOf(s.banks as never))}-${String(CREDIT_HISTORY_LOANS.indexOf(s.loans as never)).padStart(2, '0')}`;
  const series = [...wanted.values()]
    .filter((s) => s.values.size > 0)
    .sort((a, b) => order(a).localeCompare(order(b)))
    .map((s) => ({ measure: s.measure, loans: s.loans, banks: s.banks, values: Array.from({ length: quarters }, (_, i) => s.values.get(first + i) ?? null) }));
  const history: CreditHistory = creditHistorySchema.parse({
    schemaVersion: 1,
    source: 'Federal Reserve Board, Charge-Off and Delinquency Rates on Loans and Leases at Commercial Banks, seasonally adjusted',
    start: label(first),
    end: label(last),
    quarters,
    series,
  });
  const all = (measure: string) => CREDIT_HISTORY_LOANS.filter((loans) => series.some((s) => s.measure === measure && s.banks === 'all' && s.loans === loans));
  const worst = series.reduce((most, s) => Math.max(most, ...s.values.map((v) => v ?? 0)), 0);
  const least = series.reduce((low, s) => Math.min(low, ...s.values.map((v) => v ?? 0)), 0);
  const gates: CreditHistoryGate[] = [
    { label: 'Kinds of loan with a charge-off rate for all banks', value: String(all('chargeOff').length), limit: `all ${CREDIT_HISTORY_LOANS.length}`, pass: all('chargeOff').length === CREDIT_HISTORY_LOANS.length },
    { label: 'Kinds of loan with a delinquency rate for all banks', value: String(all('delinquency').length), limit: `all ${CREDIT_HISTORY_LOANS.length}`, pass: all('delinquency').length === CREDIT_HISTORY_LOANS.length },
    { label: 'Quarters covered', value: `${history.start} to ${history.end}${later > 0 ? `; ${later} later observations left out as after the data date` : ''}`, limit: `from 1991Q1 or earlier, to ${label(lastKnown)}`, pass: first <= 1991 * 4 && last === lastKnown },
    // A quarter's recoveries can exceed its charge-offs, so a rate may dip under nothing: the hundred largest banks' farm loans did, by 2.3% a year, in one quarter.
    { label: 'Rates', value: `${(least * 100).toFixed(2)}% to ${(worst * 100).toFixed(2)}%`, limit: 'between -5% and 25% a year', pass: least >= -0.05 && worst <= 0.25 },
  ];
  return { history, gates };
}

const esc = (text: string | number): string => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

export function renderCreditHistoryReport(assets: CreditHistoryAssets): string {
  const { history, gates } = assets;
  const first = Number(history.start.slice(0, 4)) * 4 + Number(history.start.slice(5)) - 1;
  const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
  const rows = history.series.map((s) => {
    const seen = s.values.map((value, i) => ({ value, i })).filter((entry): entry is { value: number; i: number } => entry.value !== null);
    const peak = seen.reduce((best, entry) => (entry.value > best.value ? entry : best), seen[0] as { value: number; i: number });
    const mean = seen.reduce((sum, entry) => sum + entry.value, 0) / seen.length;
    return [s.measure === 'chargeOff' ? 'Charge-offs' : 'Delinquencies', s.loans, s.banks, label(first + (seen[0]?.i ?? 0)), label(first + (seen.at(-1)?.i ?? 0)), pct(mean), `${pct(peak.value)} in ${label(first + peak.i)}`, pct(seen.at(-1)?.value ?? 0)];
  });
  const table = (head: string[], body: (string | number)[][]) => `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${body.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</table>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Charge-off and delinquency rates</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:2rem;max-width:70rem}table{border-collapse:collapse;margin:1rem 0}th,td{border:1px solid #ccc;padding:.25rem .6rem;text-align:left}th{background:#f3f3f3}.fail{color:#a00;font-weight:600}</style></head><body>
<h1>Charge-off and delinquency rates</h1>
<p>${esc(history.source)}. ${history.series.length} series, ${esc(history.start)} to ${esc(history.end)}. The credit model is calibrated against these; the game does not ship them.</p>
<h2>Checks</h2>
${table(['Check', 'Value', 'Required', ''], gates.map((gate) => [gate.label, gate.value, gate.limit, gate.pass ? 'ok' : 'FAILED']))}
<h2>Series</h2>
${table(['Measure', 'Loans', 'Banks', 'From', 'To', 'Average', 'Highest', 'Latest'], rows)}
</body></html>`;
}

/** Read the release, write the target and its report, then apply the gates. */
export async function runCreditHistoryStage(rawDir: string, processedDir: string, asOf: string): Promise<{ assets: CreditHistoryAssets; files: string[] }> {
  const [list] = await findRawFiles(rawDir, DIR, FILES.list);
  const [long] = await findRawFiles(rawDir, DIR, FILES.long);
  const assets = buildCreditHistory(await readFile(list as string), await readFile(long as string), asOf);
  const outputs: [string, string][] = [
    [path.join(processedDir, 'macro', 'credit-history.json'), JSON.stringify(assets.history)],
    [path.join(processedDir, 'reports', 'credit-history.html'), renderCreditHistoryReport(assets)],
  ];
  for (const [file, content] of outputs) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  const failed = assets.gates.filter((gate) => !gate.pass);
  if (failed.length > 0) throw new Error(`Charge-off history checks failed (see reports/credit-history.html):\n  ${failed.map((gate) => `${gate.label}: ${gate.value} (required: ${gate.limit})`).join('\n  ')}`);
  return { assets, files: outputs.map(([file]) => file) };
}
