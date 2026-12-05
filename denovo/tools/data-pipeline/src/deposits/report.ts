import type { GeoContext } from '../geo/context';
import type { InstitutionAssets } from '../institutions/build';
import type { DepositAssets } from './build';

const esc = (text: string | number): string =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const table = (head: string[], rows: (string | number)[][]): string =>
  rows.length === 0
    ? '<p class="none">None.</p>'
    : `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
        .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
        .join('')}</table>`;

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
export function dollars(value: number): string {
  const size = Math.abs(value);
  if (size >= 1e12) return `$${(value / 1e12).toFixed(3)} trillion`;
  if (size >= 1e9) return `$${(value / 1e9).toFixed(2)} billion`;
  if (size >= 1e6) return `$${(value / 1e6).toFixed(1)} million`;
  return `$${whole(value)}`;
}
const pct = (value: number, digits = 1): string => `${(value * 100).toFixed(digits)}%`;
const MODEL_LABELS: Record<string, string> = {
  branch_retail: 'Branch retail',
  money_center_wholesale: 'Money center',
  digital_national: 'Digital national',
  card_bank: 'Card bank',
  ilc_or_captive: 'Industrial or captive',
  brokerage_sweep: 'Brokerage sweep',
  custodial_trust: 'Custodial or trust',
};
const SEGMENT_LABELS: Record<string, string> = {
  consumerTransaction: 'Consumer checking',
  consumerSavings: 'Consumer savings and money market',
  consumerTime: 'Consumer time deposits',
  smallBusiness: 'Small business',
  commercial: 'Commercial',
  publicFunds: 'Public funds',
  highBalanceWealth: 'High-balance wealth',
};

/** Dev-only validation report for the deposit stage. Shows real bank names; never shipped. */
export function renderDepositsReport(
  assets: DepositAssets,
  geo: Pick<GeoContext, 'geoIndex' | 'states'>,
  crosswalk: Pick<InstitutionAssets['crosswalk'], 'banks'>,
): string {
  const s = assets.summary;
  const countyName = (index: number) => {
    const county = geo.geoIndex.counties[index];
    return county ? `${county.name}, ${geo.states.states[county.state]?.abbr ?? ''}` : String(index);
  };
  const bankName = (inst: number) => crosswalk.banks[inst]?.realName ?? `bank ${inst}`;
  const cu = s.creditUnions;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Deposit market validation</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c2430;max-width:1280px}
h1{font-size:20px} h2{font-size:15px;margin-top:28px}
table{border-collapse:collapse;margin-bottom:8px} td,th{padding:3px 14px 3px 0;text-align:left;border-bottom:1px solid #e3e7ec;vertical-align:top}
td:not(:first-child),th:not(:first-child){font-variant-numeric:tabular-nums}
.none{color:#6b7b8d} .warn{background:#fff4e0;padding:8px 12px;border-left:3px solid #c9862b} .fail{color:#b3261e;font-weight:600}
</style></head><body>
<h1>Deposit market validation</h1>
<p class="warn">This report shows real institution names and is never shipped.</p>

<h2>Checks</h2>
${table(['Check', 'Result', 'Required', ''], s.gates.map((gate) => [gate.label, gate.value, gate.limit, gate.pass ? 'pass' : 'FAIL']))}
<p>Every bank's adjusted deposits equal its reported deposits to the dollar; the build stops otherwise.</p>

<h2>Totals</h2>
${table(['', 'Amount'], [
    ['Bank deposits as reported', dollars(s.totals.sod)],
    ['Held through branches after adjustment', dollars(s.totals.branch)],
    ['Corporate and institutional channel', dollars(s.totals.channels.corporate)],
    ['Digital channel', dollars(s.totals.channels.digital)],
    ['Custodial and brokerage channel', dollars(s.totals.channels.custodial)],
    ['Credit union shares and deposits', dollars(s.totals.creditUnions)],
    ['Unbanked potential', dollars(s.totals.unbanked)],
    ['Deposit market', dollars(s.totals.tam)],
  ])}
<p>${s.countiesWithoutOffice} of ${s.counties} markets have no bank office.</p>

<h2>Files</h2>
${table(['File', 'Size', 'Gzipped'], s.files.map((file) => [file.file, `${whole(file.bytes / 1024)} KB`, `${whole(file.gzipBytes / 1024)} KB`]))}

<h2>Deposit potential</h2>
<p>Fitted on ${whole(s.potential.fitCounties)} counties; ${whole(s.potential.excludedCounties)} left out because non-branch banks hold too much of their deposits; ${whole(s.potential.downweighted)} given reduced weight as outliers.
Correlation with county deposits (logs): ${s.potential.logCorrelationBefore.toFixed(3)} as reported, ${s.potential.logCorrelationAfter.toFixed(3)} after adjustment.</p>
${table(['Term', 'Deposits per unit', 'National amount explained'], s.potential.terms.map((term) => [term.label, term.coefficient.toPrecision(4), dollars(term.nationalAmount)]))}

<h2>Deposit models</h2>
${table(['Model', 'Banks', 'Deposits', 'Kept at offices', 'Moved to a channel'], Object.entries(s.models).map(([model, entry]) => [
    MODEL_LABELS[model] ?? model, whole(entry.banks), dollars(entry.deposits), dollars(entry.keptAtOffices), dollars(entry.pooled),
  ]))}
<p>Among branch banks, ${whole(s.branchBanksMoved.banks)} had head-office deposits above the office limit; ${dollars(s.branchBanksMoved.amount)} moved to their other offices.</p>
${table(['Office limit for counties', 'Deposits'], s.tierCaps.map((tier) => [tier.tier, dollars(tier.cap)]))}

<h2>Banks not classed as branch retail (${s.classified.length})</h2>
<p>To change one, add a row to data/raw/overrides/deposit_models.csv (columns CERT, deposit_model).</p>
${table(['Bank', 'Model', 'Why', 'Offices', 'Deposits', 'Moved to channel', 'Spread over'], s.classified.map((entry) => [
    bankName(entry.inst), MODEL_LABELS[entry.model] ?? entry.model, entry.rule, whole(entry.offices), dollars(entry.deposits), dollars(entry.pooled),
    entry.pooled > 0 ? (entry.states === null ? 'all states' : `${entry.states} states`) : '',
  ]))}

<h2>25 largest reallocations</h2>
${table(['Bank', 'Model', 'Deposits', 'Moved', 'Share'], s.largestMoves.map((entry) => [
    bankName(entry.inst), MODEL_LABELS[entry.model] ?? entry.model, dollars(entry.deposits), dollars(entry.moved), entry.deposits > 0 ? pct(entry.moved / entry.deposits) : '',
  ]))}

<h2>Bank deposits per person: 50 highest counties</h2>
<p>Median county: ${dollars(s.perCapita.medianBefore)} as reported, ${dollars(s.perCapita.medianAfter)} after adjustment.</p>
${table(['County', 'People', 'As reported', 'Adjusted', 'Multiple of median', ''], s.perCapita.top.map((entry) => [
    countyName(entry.county), whole(entry.population), dollars(entry.before), dollars(entry.after),
    s.perCapita.medianAfter > 0 ? (entry.after / s.perCapita.medianAfter).toFixed(1) : '', entry.allowed ? 'allowed' : '',
  ]))}

<h2>Credit unions</h2>
${table(['', ''], [
    ['Credit unions in the file', whole(cu.filers)],
    ['Federally insured, kept', whole(cu.kept)],
    ['Not federally insured, left out', `${whole(cu.uninsured.count)} with ${dollars(cu.uninsured.shares)}`],
    ['Shares and deposits', dollars(cu.shares)],
    ['Loans', dollars(cu.loans)],
    ['Members', whole(cu.members)],
    ['Office rows', `${whole(cu.offices.rows)} (${whole(cu.offices.abroad)} abroad, not used)`],
    ['Offices placed by', Object.entries(cu.offices.byMethod).map(([method, count]) => `${method}: ${whole(count)}`).join('; ')],
    ['Credit unions placed by mailing address', whole(cu.placedByMailingAddress)],
    ['Markets with a credit union office', whole(cu.countiesWithOffice)],
    ['Loan types scaled to total loans', whole(cu.loanTypesScaled)],
    ['No filing a year earlier (no growth figure)', whole(cu.newFilers)],
  ])}
<p>Offices with no county (${cu.offices.unresolved.length}): ${cu.offices.unresolved.length === 0 ? 'none' : esc(cu.offices.unresolved.join('; '))}</p>

<h2>Unbanked potential</h2>
<p>${s.unbanked.year} survey; national rate ${pct(s.unbanked.nationalRate)}. States and territories not in the survey, at the national rate: ${s.unbanked.statesAtNationalRate.join(', ') || 'none'}.</p>

<h2>Segments</h2>
<p>National split from the deposit schedule of ${whole(s.rce.filers)} call reports (${dollars(s.rce.totalDeposits)} of domestic deposits; ${whole(s.rce.consumerReporters)} banks report the consumer breakdown).</p>
${table(['Segment', 'National share', 'After fitting', 'Banks', 'Banks and credit unions'], s.segments.map((entry) => [
    SEGMENT_LABELS[entry.segment] ?? entry.segment, pct(entry.nationalShare), pct(entry.fittedShare), dollars(entry.bankAmount), dollars(entry.tamAmount),
  ]))}

<h2>Assumptions in config</h2>
${table(['What', 'Value'], s.assumptions.map((entry) => [entry.what, entry.value]))}
</body></html>
`;
}
