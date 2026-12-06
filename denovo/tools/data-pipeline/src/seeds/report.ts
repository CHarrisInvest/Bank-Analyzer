import { SEASONING_BUCKETS, type HC_SOURCES } from '@denovo/data-schema';
import { dollars } from '../deposits/report';
import type { SeedAssets } from './build';

const esc = (text: string | number): string =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const table = (head: string[], rows: (string | number)[][]): string =>
  rows.length === 0
    ? '<p class="none">None.</p>'
    : `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
        .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
        .join('')}</table>`;

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
const pct = (value: number, digits = 1): string => (Number.isFinite(value) ? `${(value * 100).toFixed(digits)}%` : 'n/a');
const plain = (value: number): string => (Number.isFinite(value) ? value.toFixed(3) : 'n/a');
const signed = (value: number): string => (value < 0 ? `-${dollars(-value)}` : dollars(value));
const SOURCE_LABELS: Record<(typeof HC_SOURCES)[number], string> = {
  none: 'No filing: the parent is taken to hold its banks’ equity and nothing else',
  smallParent: 'Small parent-only report (FR Y-9SP)',
  parentOnly: 'Parent-only report (FR Y-9LP)',
  consolidated: 'Consolidated report (FR Y-9C) with a parent-only report',
};
const BUSINESS_LABELS: Record<string, string> = { trust: 'Trust and fiduciary', brokerageInsurance: 'Brokerage, investment banking or insurance', mortgageBanking: 'Mortgage banking', card: 'Credit cards', trading: 'Trading' };
const PERCENT_COLUMNS = /^(beta|depositCost$|yield|chargeOffRate|noncurrentRate|serviceChargeRate|marketingToAssets|efficiency|compensation|payout|assetGrowth|loanGrowth|depositGrowth|leverageRatio|noninterestIncomeShare|mortgageBankingShare|fiduciaryFeeRate)/;

/** Dev-only validation report for the bank seeds stage. Bank names here are the fictional ones. */
export function renderSeedsReport(assets: SeedAssets): string {
  const s = assets.summary;
  const show = (column: string, value: number): string => (PERCENT_COLUMNS.test(column) ? pct(value, 2) : plain(value));
  const bucketLabel = (bucket: (typeof SEASONING_BUCKETS)[number]): string => (bucket.toQuarter === null ? `${bucket.fromQuarter}+ qtrs` : `${bucket.fromQuarter}-${bucket.toQuarter} qtrs`);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Bank seed validation</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c2430;max-width:1280px}
h1{font-size:20px} h2{font-size:15px;margin-top:28px}
table{border-collapse:collapse;margin-bottom:8px} td,th{padding:3px 14px 3px 0;text-align:left;border-bottom:1px solid #e3e7ec;vertical-align:top}
td:not(:first-child),th:not(:first-child){font-variant-numeric:tabular-nums}
.none{color:#6b7b8d} .fail{color:#b3261e;font-weight:600}
</style></head><body>
<h1>Bank seed validation</h1>

<h2>Checks</h2>
${table(['Check', 'Result', 'Required', ''], s.gates.map((gate) => [gate.label, gate.value, gate.limit, gate.pass ? 'pass' : 'FAIL']))}

<h2>Files</h2>
${table(['File', 'Size', 'Gzipped'], s.files.map((file) => [file.file, `${whole(file.bytes / 1024)} KB`, `${whole(file.gzipBytes / 1024)} KB`]))}

<h2>Call reports read</h2>
<p>${whole(s.filed)} of the game's ${whole(s.banks)} banks filed for ${esc(s.quarters.at(-1) ?? '')}. The ${whole(s.notFiled.length)} that did not
(insured branches of foreign banks) start as cash funded by their office deposits and their head office, with every parameter at its peer median.</p>
${table(['Quarter', 'Banks of the game that filed'], s.quarters.map((label, q) => [label, whole(s.filersByQuarter[q] ?? 0)]))}
${table(['Quarters of income behind the yearly lines', 'Banks'], s.incomeQuarters.map((banks, quarters) => [quarters === 0 ? 'First filing: year to date at a yearly rate' : quarters, whole(banks)]))}
<p>A bank with fewer than ${whole(s.incomeQuarters.length - 1)} quarters is too new to show what it earns and spends in a normal year: its opening months
include start-up costs. Its yearly lines are kept as filed, and every trait that rests on income (yields, cost of deposits, efficiency, fee
shares, charge-offs, payout, marketing) is its peer group's median.</p>

<h2>All banks together</h2>
${table(['', 'Amount'], [
    ['Assets', dollars(s.totals.assets)],
    ['Loans and leases', dollars(s.totals.loans)],
    ['Debt securities', dollars(s.totals.securities)],
    ['Deposits', dollars(s.totals.deposits)],
    ['Equity', dollars(s.totals.equity)],
    ['Net income, latest year', dollars(s.totals.netIncome)],
    ['Net interest income over average assets', pct(s.ratios.netInterestMargin, 2)],
    ['Return on average assets', pct(s.ratios.returnOnAssets, 2)],
    ['Efficiency ratio', pct(s.ratios.efficiency, 1)],
    ['Cost of interest-bearing deposits (weighted by balance)', pct(s.ratios.depositCost, 2)],
    ['Net charge-offs a year over loans (weighted by balance)', pct(s.ratios.chargeOffRate, 2)],
    ['Tier 1 capital over average assets', pct(s.ratios.leverage, 2)],
  ])}

<h2>Tie-out</h2>
<p>Each group of balance sheet lines ends in a line that takes what the named lines leave of the reported total, so a seed ties out whenever the filing does.
Largest gap in a filing: $${whole(s.tieOut.worstReported)}; in a seed: $${s.tieOut.worstSeed.toFixed(2)}.
Largest gap between loans on a balance sheet and the loan schedule total: $${whole(s.tieOut.worstLoanSchedule)} (carried in other assets).
Largest gap between the loan schedule's lines and its own total, before the books are scaled to it: $${whole(s.tieOut.worstLoanLines)}.</p>
${s.negativeResiduals
    .map(
      (entry) =>
        `<p>${esc(entry.label)} (<code>${esc(entry.column)}</code>) below zero at ${whole(entry.banks)} banks.</p>${entry.banks === 0 ? '' : table(['InstId', 'Bank', 'Amount'], entry.worst.map((bank) => [bank.inst, bank.name, signed(bank.amount)]))}`,
    )
    .join('\n')}

<h2>Loan books</h2>
<p>The books are the county loan markets and national pools of the loan and fee market stage, plus loans booked abroad. "Market" is what that stage counted for banks.</p>
${table(
    ['Book', 'Banks hold', 'Market', 'Banks with any', '30-89 days past due', 'Noncurrent', 'Net charge-offs', ...SEASONING_BUCKETS.map(bucketLabel)],
    s.books.map((book) => [book.label, dollars(book.banks), book.market === null ? '' : dollars(book.market), whole(book.holders), pct(book.pastDue30, 2), pct(book.noncurrent, 2), pct(book.chargeOffRate, 2), ...book.seasoning.map((share) => pct(share, 0))]),
  )}

<h2>Where the loans are</h2>
<p>${whole(s.footprintPairs)} bank and county pairs. A bank's book is laid over the counties of its offices by the deposits it gathers there; where the banks of a county
would hold more than the county's bank-held stock they are cut back together, and what a bank cannot place at home it lends in the counties left short.</p>
${table(
    ['Market', 'Lent in office counties', 'Lent elsewhere', 'Share elsewhere', 'Counties cut back', 'Banks lending elsewhere'],
    s.footprint.map((entry) => [entry.label, dollars(entry.local), dollars(entry.remote), pct(entry.local + entry.remote > 0 ? entry.remote / (entry.local + entry.remote) : 0, 0), whole(entry.cappedCounties), whole(entry.remoteBanks)]),
  )}

<h2>Revealed parameters</h2>
<p>"Own figure" counts banks whose filings give the figure; the rest take the median of their peer group and are flagged.</p>
${table(
    ['Parameter', 'Own figure', 'Peer median used', '5th', '25th', 'Median', '75th', '95th'],
    s.parameters.map((p) => [p.label, whole(p.own), whole(p.anchored), show(p.column, p.p5), show(p.column, p.p25), show(p.column, p.p50), show(p.column, p.p75), show(p.column, p.p95)]),
  )}
${table(['Peer group', 'Banks'], s.peerGroups.map((group) => [group.label, whole(group.banks)]))}
${table(['Business line', 'Banks in it'], s.businesses.map((entry) => [BUSINESS_LABELS[entry.flag] ?? entry.flag, whole(entry.banks)]))}

<h2>Holding companies</h2>
${table(['Source', 'Holding companies', 'Consolidated assets'], s.holdingCompanies.sources.map((entry) => [SOURCE_LABELS[entry.source as (typeof HC_SOURCES)[number]] ?? entry.source, whole(entry.count), dollars(entry.assets)]))}
<p>${whole(s.holdingCompanies.throughIntermediate)} of these are read from a company between the holding company and its banks (a group owned abroad files through its United States holding company).
Largest without a filing:</p>
${table(['HcId', 'Holding company', 'Assets of its banks'], s.holdingCompanies.largestWithoutFiling.map((hc) => [hc.hc, hc.name, dollars(hc.bankAssets)]))}
<p>Parent company liabilities: ${dollars(s.holdingCompanies.parentLiabilities)}. Consolidated assets beyond the bank subsidiaries: ${dollars(s.holdingCompanies.nonbankAssets)}.
${whole(s.holdingCompanies.doubleLeverageOver1)} parents have more invested in their banks than they have equity.</p>

<h2>Largest banks</h2>
${table(
    ['InstId', 'Bank', 'Assets', 'Loans', 'Deposits', 'Equity', 'Net income', 'Standards level', 'Deposit beta, increases'],
    s.largest.map((bank) => [bank.inst, bank.name, dollars(bank.assets), dollars(bank.loans), dollars(bank.deposits), dollars(bank.equity), signed(bank.netIncome), bank.standards.toFixed(2), bank.betaRising.toFixed(2)]),
  )}

<h2>Assumptions in config</h2>
${table(['Figure', 'Value'], s.assumptions.map((entry) => [entry.what, entry.value]))}
</body></html>
`;
}
