import { childInventory } from '../businesses/capital-markets';
import { insurerBonds, requiredOf } from '../businesses/insurer-capital';
import { childCommunity } from '../businesses/community';
import { companyAllowance } from '../businesses/company-allowance';
import { eliminate, interests, type EntityBooks } from '../businesses/books';
import type { GameState } from '../game/state';
/** H4, 06 §4. One wholly owned bank. No group cash account or writable group ledger. */
import { coaConfigSchema, groupConfig as g, type BankConfig } from '@denovo/config';
import { leafOf } from '../accounting/coa';
import { checkLedger } from '../accounting/invariants';
import { closePeriod, createLedger, credit, debit, openPeriod, periodRecord, post, type Ledger } from '../accounting/ledger';
import { incomeTotals } from '../accounting/selectors';
import { buildCatalog, type Catalog } from '../bank/catalog';
import { classTotal } from '../bank/measures';
import { createTaxState, type TaxState } from '../bank/tax';
import type { Covered } from './affiliates';
import type { Review } from './supervision';
import { cents } from '../core/money';

export function groupCatalog(config: BankConfig): Catalog {
  const accounts = [...config.coa.accounts, g.investment, g.dividendDue, g.parentDebt, g.equityIncome, g.equityOci, g.affiliateCredit, g.affiliatePayable];
  const catalog = buildCatalog({ ...config, coa: coaConfigSchema.parse({ ...config.coa, accounts }) });
  const { chart } = catalog;
  for (const [code, kind] of [[g.investment.code, 'asset'], [g.dividendDue.code, 'asset'],
    [g.affiliateCredit.code, 'asset'], [g.affiliatePayable.code, 'liability'], [g.parentDebt.code, 'liability'], [g.dividendPayable, 'liability'],
    [g.equityIncome.code, 'noninterestIncome'], [g.equityOci.code, 'oci']] as const) {
    if (chart.leaves[leafOf(chart, code)]?.class !== kind) throw new Error('Wrong group account class: ' + code);
  }
  return catalog;
}

const groups = new WeakMap<Catalog, Catalog>();
/** The bank retains its original chart. Resolve the appended group leaves only when needed. */
export function parentCatalog(bank: Catalog): Catalog {
  let found = groups.get(bank);
  if (!found) {
    found = groupCatalog(bank.config);
    if (bank.chart.leaves.some((a, i) => found?.chart.leaves[i]?.code !== a.code)) throw new Error('Incompatible group chart');
    groups.set(bank, found);
  }
  return found;
}

export interface Parent {
  ledger: Ledger;
  tax: TaxState;
  unpaidSince: number | null;
  shares: number;
  settledThrough: number;
  dividendMonth: number | null;
  affiliates: Covered[];
  review: Review | null;
}

/** Opening balance sheet at the prior close, at carrying value. Exchange existing shares without moving bank cash. */
export function openingParent(catalog: Catalog, bank: Ledger, shares: number): Parent {
  const prior = openPeriod(bank) - 1;
  if (prior < -1 || !Number.isSafeInteger(shares) || shares <= 0) throw new Error('Invalid opening exchange');
  const { chart } = catalog;
  const ledger = createLedger(chart);
  if (prior >= 0) ledger.firstPeriod = prior;
  const opening = periodRecord(bank, prior).closing;
  const lines = chart.leaves.filter(a => a.class === 'equity'&&a.code!=='3130').map(a => {
    const balance = opening[a.leaf] as number;
    return balance > 0 ? debit(a.code, cents(balance)) : credit(a.code, cents(-balance));
  });
  post(chart, ledger, { period: prior, phase: 'opening', source: 'parent.exchange',
    lines: [debit(g.investment.code, cents(classTotal(catalog, opening, 'equity')+Number(opening[leafOf(chart,'3130')]))), ...lines] });
  closePeriod(chart, ledger);
  return { ledger, tax: createTaxState(catalog), unpaidSince: null, shares, settledThrough: prior, dividendMonth: null, affiliates: [], review: null };
}

/** Takes over what was posted on a working copy. The bank keeps the ledger it opened the month with, which the month's
 * witnesses hold it to (game/loan-purchases.ts, bank/retained-runoff.ts). Never put another in its place. */
export function adoptLedger(ledger: Ledger, copy: Ledger): void {
  Object.assign(ledger, copy);
}
/** Use independent arrays for tentative entries. Closed records and prior entries are immutable. */
export function workingCopy(ledger: Ledger): Ledger {
  return { ...ledger, balances: ledger.balances.slice(), periods: ledger.periods.slice(), journal: ledger.journal.slice() };
}

/** Equity method. Bank distributions reduce carrying value at declaration. */
export function closeParent(catalog: Catalog, bank: Ledger, parent: Parent, bankCatalog = catalog, external = 0, children?: EntityBooks) {
  const { chart } = catalog;
  const period = openPeriod(parent.ledger);
  if (parent.settledThrough !== period || openPeriod(bank) !== period + 1) throw new Error('Group close out of order');
  const record = periodRecord(bank, period);
  const ledger = workingCopy(parent.ledger);
  function recognize(code: string, amount: number) {
    const value = cents(Math.abs(amount));
    post(chart, ledger, { period, phase: 'postingAndCapital', source: 'parent.equityMethod',
      lines: amount < 0 ? [debit(code, value), credit(g.investment.code, value)]
        : [debit(g.investment.code, value), credit(code, value)] });
  }
  recognize(g.equityIncome.code, record.netIncome);
  recognize(g.equityOci.code, record.otherComprehensiveIncome);
  // External subsidiary preferred never belongs to the common owner.
  for(const move of record.equityMoves)if(move.account===chart.retainedEarnings&&move.source.startsWith('preferred.')){
    post(chart,ledger,{period,phase:'postingAndCapital',source:'parent.preferredShare',
      lines:[debit(catalog.config.coa.closing.retainedEarnings,cents(-move.amount)),credit(g.investment.code,cents(-move.amount))]});
  }
  closePeriod(chart, ledger);
  const errors = [...checkLedger(bankCatalog.chart, 'bank', bank), ...checkLedger(chart, 'parent', ledger)];
  if (errors.length) throw new Error(errors.join('\n'));
  const result = groupStatements(catalog, bank, ledger, period, bankCatalog, external, children);
  parent.ledger = ledger;
  return result;
}

/** What a holding company has in its companies at the close of `period`: its bank, with what the bank itself owns, and those it owns directly. */
export const investedBy = (bankCatalog: Catalog, inBank: number, books: EntityBooks | undefined, period: number) => inBank + interests(bankCatalog, books, period, 2).carrying;
/** That over its equity: over one, it has borrowed to invest in them. Nothing is told of a holding company without equity. */
export const doubleLeverage = (invested: number, equity: number) => (equity > 0 ? invested / equity : null);

function totals(catalog: Catalog, balances: Float64Array, activity: Float64Array) {
  const assets = cents(classTotal(catalog, balances, 'asset'));
  const liabilities = cents(classTotal(catalog, balances, 'liability'));
  const equity = cents(classTotal(catalog, balances, 'equity'));
  const cash = cents(balances[leafOf(catalog.chart, catalog.roles.cash)] as number);
  if (assets !== liabilities + equity) throw new Error('Unbalanced statement');
  return { assets, liabilities, equity, cash, ...incomeTotals(catalog.chart, activity) };
}

/** Reconstruct any close without relying on retained journal detail. All money in cents. */
export function consolidatedClose(catalog: Catalog, bank: Ledger, parent: Ledger, period: number, bankCatalog = catalog, external = 0, children?: EntityBooks) {
  const { chart } = catalog;
  const b = periodRecord(bank, period);
  const p = periodRecord(parent, period);
  // Parent-only leaves are appended. Never resize or renumber the operating bank's books.
  const subsidiary = totals(bankCatalog, b.closing, b.activity);
  const owner = totals(catalog, p.closing, p.activity);
  const investment = p.closing[leafOf(chart, g.investment.code)] as number;
  const due = p.closing[leafOf(chart, g.dividendDue.code)] as number;
  const amount=(r:typeof p,code:string)=>0-Number(r.closing[leafOf(chart,code)]);
  const bankPreferred=amount(b,'3130');
  const preferred=bankPreferred+amount(p,'3130');
  const subordinated=amount(b,'2240')+amount(p,'2240');
  const debt = amount(p,g.parentDebt.code)+amount(p,'2240')+amount(p,'2245');
  const advance = b.closing[leafOf(chart, g.affiliateCredit.code)] ?? 0;
  if (advance < 0 || advance !== -(p.closing[leafOf(chart, g.affiliatePayable.code)] as number)) throw new Error('Unmatched affiliate credit');
  if (investment !== subsidiary.equity-bankPreferred || external < 0 || due + external !== -(b.closing[leafOf(chart, g.dividendPayable)] as number)
    || due < 0 || debt < 0 || owner.cash < 0
    || p.activity[leafOf(chart, g.equityIncome.code)] !== -b.netIncome
    || p.activity[leafOf(chart, g.equityOci.code)] !== -b.otherComprehensiveIncome) {
    throw new Error('Unmatched group balances or equity pickup');
  }
  const closing = p.closing.slice();
  const activity = p.activity.slice();
  for (const a of chart.leaves) {
    const i = a.leaf;
    if (a.code === g.dividendPayable) closing[i] = cents(Number(closing[i]) + Number(b.closing[i]) + due);
    else if (a.code === g.investment.code || a.code === g.dividendDue.code || a.code === g.affiliateCredit.code || a.code === g.affiliatePayable.code) closing[i] = 0;
    else if (i < bankCatalog.chart.leaves.length && (a.class !== 'equity'||a.code==='3130') && a.code !== g.dividendPayable) closing[i] = cents((closing[i] as number) + (b.closing[i] as number));
    if (a.code === g.equityIncome.code || a.code === g.equityOci.code) activity[i] = 0;
    else if (i < bankCatalog.chart.leaves.length) activity[i] = cents((activity[i] as number) + (b.activity[i] as number));
  }
  const base = totals(catalog, closing, activity);
  if (base.cash !== owner.cash + subsidiary.cash || base.equity !== owner.equity+bankPreferred
    || base.netIncome !== p.netIncome || base.otherComprehensiveIncome !== p.otherComprehensiveIncome
    || base.assets !== owner.assets - investment - due - advance + subsidiary.assets
    || base.liabilities !== owner.liabilities + subsidiary.liabilities - due - advance) throw new Error('Group reconciliation failed');
  const record = eliminate(bankCatalog, { ...p, closing, activity, equityMoves:[...p.equityMoves,
    ...b.equityMoves.filter(a=>a.account===leafOf(chart,'3130'))] }, children);
  const consolidated = children ? totals(catalog,record.closing,record.activity) : base;
  if (consolidated.equity !== base.equity || consolidated.netIncome !== base.netIncome ||
    consolidated.otherComprehensiveIncome !== base.otherComprehensiveIncome) throw Error("Subsidiary elimination mismatch");
  // What the holding company's dealer holds of clients' issues, by risk: HC-R weighs the bonds, not the account.
  const underwriting = childInventory(bankCatalog, children, period);
  // What its community development corporation holds, by risk.
  const community = childCommunity(bankCatalog, children, period);
  // What the states require of the group's insurers: HC-R takes it out of capital, on a line of its own.
  const insurance = requiredOf(bankCatalog, children, period);
  // Their bonds, by risk, and the marks on them, which follow the bank's own choice to keep marks out of capital.
  const bonds = insurerBonds(bankCatalog, children, period);
  // The allowance on its companies' loans, which joins Tier 2 with the bank's own.
  const allowance = companyAllowance(bankCatalog, children, period, 'group');
  return { record, totals: { ...(allowance ? { allowance } : {}), ...(underwriting.length ? { underwriting } : {}), ...(community.length ? { community } : {}), ...(insurance ? { insurance } : {}), ...(bonds.items.length || bonds.oci ? { bonds } : {}), bank: subsidiary, parent: owner, consolidated, investment, due, debt, advance, preferred, bankPreferred, subordinated, adjustment:amount(p,'2246'),
    doubleLeverage: doubleLeverage(investedBy(bankCatalog, investment, children, period), owner.equity),
    debtToEquity: owner.equity > 0 ? debt / owner.equity : null } };
}

export function groupStatements(catalog: Catalog, bank: Ledger, parent: Ledger, period: number, bankCatalog = catalog, external = 0, children?: EntityBooks) {
  return consolidatedClose(catalog, bank, parent, period, bankCatalog, external, children).totals;
}

/** Rights fixed before the share exchange remain external. The fixture
 * has no predecessor obligations and still requires exact reciprocity. */
export function externalPayable(s: GameState, period: number) {
  return s.distributions.orders.reduce((n,o) => n + (o.entity === 1 && !o.internal &&
    o.declared !== null && o.declared <= period && (o.paid === null || o.paid > period) ? o.amount : 0),0);
}
