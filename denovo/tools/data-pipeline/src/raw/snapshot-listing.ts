/**
 * One-time snapshot of the BankSift screener's public-bank listing into data/raw/market/ (spec
 * item #16). Run by hand with `pnpm data:snapshot-listing`; the data build never calls it and
 * reads only the snapshot. It reads two of the site's data files and does not change them.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { repoRoot, rawDir } from '../paths';

interface Filer {
  ticker?: string | null;
  rssd?: number | null;
  status?: string;
  banks?: { cert: number }[];
}
interface ScreenerBank {
  cik: string | number;
  ticker?: string | null;
  exchange?: string | null;
  otcTier?: string | null;
  sharesOutstanding?: number | null;
  price?: number | null;
  ttmDividendPerShare?: number | null;
  dataDate?: string | null;
}

const csvCell = (value: unknown): string => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

async function main(): Promise<void> {
  const idsFile = path.join(repoRoot, 'scripts', 'data', 'bank-ids.json');
  const screenerFile = path.join(repoRoot, 'public', 'data', 'banks.json');
  const ids = JSON.parse(await readFile(idsFile, 'utf8')) as { built?: string; filers: Record<string, Filer> };
  const screener = JSON.parse(await readFile(screenerFile, 'utf8')) as ScreenerBank[];
  const byCik = new Map(screener.map((bank) => [String(bank.cik).padStart(10, '0'), bank]));

  const header = ['cik', 'rssd', 'certs', 'ticker', 'exchange', 'otc_tier', 'status', 'shares_outstanding', 'price', 'ttm_dividend_per_share', 'financials_date'];
  const lines = [header.join(',')];
  let withExchange = 0;
  for (const cik of Object.keys(ids.filers).sort()) {
    const filer = ids.filers[cik];
    if (!filer) continue;
    const bank = byCik.get(cik);
    if (bank?.exchange) withExchange += 1;
    lines.push(
      [
        cik,
        filer.rssd ?? '',
        (filer.banks ?? []).map((b) => b.cert).join(' '),
        bank?.ticker ?? filer.ticker ?? '',
        bank?.exchange ?? '',
        bank?.otcTier ?? '',
        filer.status ?? '',
        bank?.sharesOutstanding ?? '',
        bank?.price ?? '',
        bank?.ttmDividendPerShare ?? '',
        bank?.dataDate ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  const dir = path.join(rawDir(), 'market');
  await mkdir(dir, { recursive: true });
  const today = new Date().toISOString().slice(0, 10);
  await writeFile(path.join(dir, 'public_banks_listing.csv'), `${lines.join('\n')}\n`);
  await writeFile(
    path.join(dir, 'README.txt'),
    [
      '#16 Public bank listing -- snapshot of the BankSift screener data',
      `Taken ${today} from scripts/data/bank-ids.json (built ${ids.built ?? 'unknown'}) and public/data/banks.json.`,
      'One row per SEC filer: cik, rssd (holding company or bank), certs (space separated FDIC',
      'certificates of its banks), ticker, exchange (NYSE, NASDAQ, TXSE, OTC or blank), otc_tier,',
      'status (active or acquired), shares_outstanding, price, ttm_dividend_per_share, financials_date.',
      'Listing and exchange are used by the data build. Shares and dividends are as of',
      'financials_date. The screener file carries no stored price, so the price column is blank',
      'and starting stock prices are still imputed.',
      'Regenerate with: pnpm data:snapshot-listing (from denovo/).',
      '',
    ].join('\n'),
  );
  console.log(`Wrote ${lines.length - 1} filers (${withExchange} with an exchange) to ${path.join(dir, 'public_banks_listing.csv')}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
