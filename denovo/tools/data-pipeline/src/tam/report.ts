import { IMPUTATION_LEVELS } from '@denovo/data-schema';
import { dollars } from '../deposits/report';
import type { GeoContext } from '../geo/context';
import type { TamAssets } from './build';

const esc = (text: string | number): string =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const table = (head: string[], rows: (string | number)[][]): string =>
  rows.length === 0
    ? '<p class="none">None.</p>'
    : `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
        .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
        .join('')}</table>`;

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
const pct = (value: number, digits = 1): string => `${(value * 100).toFixed(digits)}%`;
const LEVEL_LABELS: Record<string, string> = {
  reported: 'in the file',
  split: 'divided from a state or combined-area total',
  metro: 'estimated from the metro area',
  state: 'estimated from the state',
  national: 'estimated from the national ratio',
  assumed: 'no file: stand-in column',
};
const levels = (counts: readonly number[]): string =>
  IMPUTATION_LEVELS.flatMap((level, i) => ((counts[i] ?? 0) > 0 ? [`${whole(counts[i] ?? 0)} ${LEVEL_LABELS[level] ?? level}`] : [])).join('; ');
const GROUP_LABELS: Record<string, string> = { purchase: 'Home purchase', refinance: 'Refinancing', homeEquity: 'Home equity' };

/** Dev-only validation report for the loan and fee TAM stage. */
export function renderTamReport(assets: TamAssets, geo: Pick<GeoContext, 'geoIndex' | 'states'>): string {
  const s = assets.summary;
  const countyName = (index: number) => {
    const county = geo.geoIndex.counties[index];
    return county ? `${county.name}, ${geo.states.states[county.state]?.abbr ?? ''}` : String(index);
  };
  const call = s.callReport;
  const totals = s.loans.reduce((t, loan) => ({ banks: t.banks + loan.banks, creditUnions: t.creditUnions + loan.creditUnions, other: t.other + loan.other, stock: t.stock + loan.stock, flow: t.flow + loan.flow }), {
    banks: 0, creditUnions: 0, other: 0, stock: 0, flow: 0,
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Loan and fee market validation</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c2430;max-width:1280px}
h1{font-size:20px} h2{font-size:15px;margin-top:28px}
table{border-collapse:collapse;margin-bottom:8px} td,th{padding:3px 14px 3px 0;text-align:left;border-bottom:1px solid #e3e7ec;vertical-align:top}
td:not(:first-child),th:not(:first-child){font-variant-numeric:tabular-nums}
.none{color:#6b7b8d} .fail{color:#b3261e;font-weight:600}
</style></head><body>
<h1>Loan and fee market validation</h1>

<h2>Checks</h2>
${table(['Check', 'Result', 'Required', ''], s.gates.map((gate) => [gate.label, gate.value, gate.limit, gate.pass ? 'pass' : 'FAIL']))}
<p>Every market's counties add up to its national amount; the build stops otherwise.</p>

<h2>Files</h2>
${table(['File', 'Size', 'Gzipped'], s.files.map((file) => [file.file, `${whole(file.bytes / 1024)} KB`, `${whole(file.gzipBytes / 1024)} KB`]))}

<h2>Call reports</h2>
<p>${whole(call.banksMatched)} of the game's ${whole(call.banks)} banks have a call report (${whole(call.filers)} banks filed).
${whole(call.filersOutsideGame.count)} filers are not banks of the game; their ${dollars(call.filersOutsideGame.loans)} of loans are left out.
Loans in domestic offices of the game's banks: ${dollars(call.totalLoans)}; placed below: ${dollars(call.assigned)}.</p>

<h2>Loan markets</h2>
<p>Stock = (banks + credit unions) ÷ (1 − share held elsewhere). The share held elsewhere and the turnover are config figures unless the lending is counted by HMDA.</p>
${table(['Market', 'Banks', 'Credit unions', 'Other lenders', 'Share other', 'Owed in all', 'Lent in a year', 'Turnover', 'Lending from'], [
    ...s.loans.map((loan) => [loan.label, dollars(loan.banks), dollars(loan.creditUnions), dollars(loan.other), pct(loan.otherShare, 0), dollars(loan.stock), dollars(loan.flow), pct(loan.turnover, 0), loan.flowSource]),
    ['All county markets', dollars(totals.banks), dollars(totals.creditUnions), dollars(totals.other), totals.stock > 0 ? pct(totals.other / totals.stock, 0) : '', dollars(totals.stock), dollars(totals.flow), '', ''],
  ])}

<h2>How each market is spread over counties</h2>
${table(['Market', 'Spread by', 'Median county, per person', 'Highest county', 'Per person there'], s.loans.map((loan) => [
    loan.label, loan.driver, dollars(loan.perCapitaMedian), countyName(loan.top.county), dollars(loan.top.perCapita),
  ]))}

<h2>Bank loans with no county</h2>
${table(['Pool', 'Banks'], s.nationalPools.map((pool) => [pool.label, dollars(pool.banks)]))}

<h2>Mortgage lending (HMDA)</h2>
<p>Years ${s.hmda.years.join(', ')}. The level is the latest year; counties share it in proportion to all years together.
${whole(s.hmda.reportedCounties)} counties are in the latest file. County figures: ${levels(s.hmda.levels)}.
${pct(s.hmda.governmentShare)} of mortgage lending carries a government guarantee. Mortgage debt is ${pct(s.mortgageLoanToValue)} of the value of owner-occupied homes.</p>
${table(['Purpose', ...s.hmda.years.map((year) => `${year} in the files`), 'Counties of the game'], s.hmda.groups.map((group) => [GROUP_LABELS[group.group] ?? group.group, ...group.byYear.map(dollars), dollars(group.national)]))}
<p>State totals divided among counties the files lack: ${s.hmda.stateSplits.map((split) => `${split.state} (${whole(split.counties)} counties, ${dollars(split.amount)} over all years)`).join('; ') || 'none'}.
Purpose codes left out in the latest year: ${s.hmda.leftOut.map((entry) => `${entry.code} (${dollars(entry.amount)})`).join('; ') || 'none'}.
County codes in the latest file that are not counties of the game: ${whole(s.hmda.unmatched.codes)} with ${dollars(s.hmda.unmatched.amount)}.</p>

<h2>Small business and small farm lending (CRA)</h2>
${table(['Year', 'Small business loans made', 'Small farm loans made'], s.cra.byYear.map((year) => [year.year, dollars(year.smallBusiness), dollars(year.smallFarm)]))}
<p>${whole(s.cra.counties)} counties in the latest table. ${whole(s.cra.reporters)} lenders reported in ${s.cra.reporterYear}; ${whole(s.cra.reportersInGame)} are banks of the game.
County codes in the latest tables that are not counties of the game: ${whole(s.cra.unmatched.codes)} with ${dollars(s.cra.unmatched.amount)}.</p>
<p>Balances are from the call reports. Reporting banks' balances are placed where CRA lending is; other banks' balances near their offices. Other banks are taken to lend at the reporting banks' turnover.</p>
${table(['', 'Owed to banks', 'Reporting banks', 'Other banks', 'Turnover', 'Lent by banks in a year'], s.smallLoans.map((entry) => [
    entry.label, dollars(entry.bankStock), dollars(entry.reporterStock), dollars(entry.otherBanks), pct(entry.turnover, 0), dollars(entry.bankFlow),
  ]))}

<h2>Farm receipts and expenses</h2>
<p>Source: ${esc(s.farm.source)}${s.farm.years.length > 0 ? `, average of ${s.farm.years.join(', ')}` : ''}. County figures: ${levels(s.farm.levels)}.</p>

<h2>Fee-business pools</h2>
${table(['Pool', 'National', 'At banks', 'Changes provider in a year', 'National amount from', 'Spread by'], s.fees.map((fee) => [
    fee.label, fee.unit === 'dollars' ? dollars(fee.national) : whole(fee.national), fee.nationalBanks === null ? '' : dollars(fee.nationalBanks), pct(fee.switchRate), fee.source, fee.driver,
  ]))}

<h2>Loans per person: 25 highest counties</h2>
<p>All county loan markets together. Median county: ${dollars(s.perCapita.median)}.</p>
${table(['County', 'People', 'Loans per person', 'Multiple of median'], s.perCapita.top.map((entry) => [
    countyName(entry.county), whole(entry.population), dollars(entry.loans), s.perCapita.median > 0 ? (entry.loans / s.perCapita.median).toFixed(1) : '',
  ]))}

<h2>Assumptions in config</h2>
<p>None of these comes from a supplied file. They are in config/loan-fee-tam.json.</p>
${table(['What', 'Value'], s.assumptions.map((entry) => [entry.what, entry.value]))}
</body></html>
`;
}
