/** Supplement closed ledgers only with information lost at year reset or journal/book rollover. */
import { isBalanceSheetClass, leafOf } from '../accounting/coa';
import { entriesBetween, openPeriod, periodRecord, type Ledger } from '../accounting/ledger';
import { securityLadder, type Catalog } from '../bank/catalog';
import { titledLoans } from '../bank/loan-book';
import { hedgeTotals } from '../bank/hedges';
import type { ReturnSchedule } from '../bank/tax';
import { createCalendar, MONTHS_PER_QUARTER } from '../core/time';
import { monthIndex } from '../core/ids';
import { cents } from '../core/money';
import { undrawnByProduct } from '../credit/draws';
import type { GameState } from '../game/state';
import { LATE, LATE_SLOTS } from '../kernels/loan-grid';
import { parentCatalog } from './books';
import { communityFigures } from '../businesses/community';
import { heldApart } from '../businesses/held-apart';

const loanInvestment = new Set(['community.loan','community.recovered',
  'trust.sale','trust.principal','equipment.invest','loans.matured', 'loans.originated', 'loans.drawn', 'loans.principalRepaid',
  'loans.sold', 'loans.matchedPurchase', 'loans.matchedSale', 'loans.recovered', 'loans.collateralSold', 'loans.poolSold', 'loans.soldInDefault', 'property.sold']);
const investments = new Set(['community.deposit','community.fund',
  'trust.distribution','correspondent.placement', 'securities.purchased', 'securities.sold', 'securities.matured', 'securities.principalRepaid',
  'fedFundsSold.lent', 'fedFundsSold.returned', 'homeLoanBank.joined', 'homeLoanBank.stockBought',
  'homeLoanBank.stockRedeemed', 'reserveBank.stockBought', 'reserveBank.stockRedeemed']);
const facilities = new Set(['premises.bought', 'software.bought', 'premises.sold', 'premises.closed']);
const deposits = new Set(['treasury.sweep', 'deposits.flows', 'deposits.certificatesSold', 'deposits.certificatesPaidOut', 'deposits.certificatesBroken']);
const funding = new Set(['homeLoanBank.advanceTaken', 'homeLoanBank.advancesRepaid', 'parent.borrow']);
const equity = new Set(['common.excise','common.issue','common.retire','common.cost','preferred.issue','preferred.cost','preferred.retire','preferred.premium','preferred.payment','bank.contribution', 'bank.dividendPaid', 'parent.distribution', 'parent.issue', 'parent.issueCosts']);

/** Where an entry's cash stands in the statement of cash flows, by its source. Null where it is operating: whatever is named nowhere is. */
export function cashGroup(source: string) {
  if (source === 'loans.matchedService' || source === 'dealer.principal' || loanInvestment.has(source)) return 'loans';
  if (investments.has(source)) return 'securitiesAndPlacements';
  if (facilities.has(source)) return 'premisesAndSoftware';
  if (source === 'parent.invest' || source === 'entity.invest' || source === 'entity.advance') return 'subsidiary';
  if (deposits.has(source)) return 'deposits';
  if (funding.has(source) || source.endsWith('.borrowed') || source.endsWith('.repaid')) return 'borrowings';
  if (equity.has(source) || source === 'entity.equity') return 'capitalAndDistributions';
  return null;
}

export function emptyFlows() {
  return {
    adjustments: { provision: 0, depreciation: 0, deferred: 0, equityMethod: 0, gains: 0, accruals: 0, other: 0 },
    investing: { loans: 0, securitiesAndPlacements: 0, premisesAndSoftware: 0, subsidiary: 0 },
    financing: { deposits: 0, borrowings: 0, capitalAndDistributions: 0 },
    paid: 0, refunded: 0, agencyPaid: 0, agencyRefunded: 0,
  };
}
export type Flows = ReturnType<typeof emptyFlows>;

export const sum = (row: Record<string, number>) => cents(Object.values(row).reduce((a,b) => a + b, 0));

/** Indirect cash flow. Reverse non-operating income and operating noncash debits
 * line by line before trimming. Never infer operating cash from the cash residual. */
export function cashMovements(catalog: Catalog, ledger: Ledger, period: number) {
  const f = emptyFlows();
  const { adjustments: adj, investing, financing } = f;
  const { chart, roles } = catalog;
  const cash = leafOf(chart, roles.cash);
  for (const { source, lines, phase } of entriesBetween(ledger, period, period)) {
    if (phase === 'close') continue;
    let money = 0;
    let earningsDebits = 0;
    let operating = 0;
    let exitCosts = 0;
    for (const { account, amount } of lines) {
      const a = chart.leaves[account];
      if (!a) throw new Error('Unmapped cash flow');
      if (account === cash) money += amount;
      else if (isBalanceSheetClass(a.class) || a.class === 'oci') operating -= amount;
      else {
        earningsDebits += amount;
        if (a.class === 'noninterestExpense') exitCosts += amount;
      }
    }
    if (source === 'tax.paid') f.paid -= money;
    if (source === 'tax.refund') f.refunded += money;
    if (source === 'agent.to.authority') f.agencyPaid -= money;
    if (source === 'agent.from.authority') f.agencyRefunded += money;

    if (source === 'loans.matchedService') {
      // One receipt of a title held: what was earned is operating, and the rest of the cash is the loan's coming back.
      const earned = lines.reduce((n, x) => x.dims?.kind === 'interest' || x.dims?.kind === 'servicing' ? n - x.amount : n, 0);
      investing.loans += money - earned;
      adj.other += operating - (money - earned);
      continue;
    }
    const group = cashGroup(source);
    if (group === 'loans' || group === 'securitiesAndPlacements' || group === 'subsidiary') investing[group] += money;
    else if (group === 'premisesAndSoftware') {
      investing.premisesAndSoftware += money + exitCosts;
      earningsDebits -= exitCosts; // severance and lease termination are operating
    } else if (group === 'deposits') {
      financing.deposits += money + earningsDebits; // keep early withdrawal penalties in interest
      continue;
    } else if (group) financing[group] += money;
    else {
      if (source === 'loans.provision' || source === 'loans.matchedProvision' || source === 'equipment.provision'||source==='trust.provision'||source==='community.provision') adj.provision += operating;
      else if (source === 'operations.paid') adj.depreciation += operating;
      else if (source === 'tax.deferred') adj.deferred += operating;
      else if (source === 'parent.equityMethod' || source === 'entity.pickup') adj.equityMethod += operating;
      else if (source === 'tax.current' || source.startsWith('parent.') || source.includes('interest') || source === 'tax.paid' || source === 'tax.refund') adj.accruals += operating;
      else adj.other += operating;
      continue;
    }
    adj.gains += earningsDebits;
  }
  checkCash(catalog, ledger, period, f);
  return f;
}

export function checkCash(catalog: Catalog, ledger: Ledger, period: number, f: Flows) {
  const cash = leafOf(catalog.chart, catalog.roles.cash);
  const close = periodRecord(ledger, period);
  const change = close.netIncome + sum(f.adjustments) + sum(f.investing) + sum(f.financing);
  if ((periodRecord(ledger, period - 1).closing[cash] as number) + change !== close.closing[cash])
    throw new Error('Cash flow mismatch in month ' + period);
}

function bankDetail(catalog: Catalog, state: GameState) {
  const { loans, capital, securities, hedges } = state.bank;
  if (!capital) throw new Error('Missing bank capital');
  const { grid } = loans;
  const undrawn = undrawnByProduct(grid, 0, new Float64Array(catalog.loans.length));
  const credit = catalog.loans.map((p,i) => {
    const stages = new Float64Array(LATE_SLOTS);
    const width = grid.tiers * grid.buckets;
    if (grid.late) for (let cell = i * width; cell < (i+1) * width; cell++) {
      if (!grid.balance[cell]) continue;
      for (let k = 0; k < LATE_SLOTS; k++) stages[k] = (stages[k] as number) + (grid.late[cell * LATE_SLOTS + k] as number);
    }
    const external=grid.ndfi?.product===i?grid.ndfi:grid.abl?.product===i?grid.abl:grid.warehouse?.product===i?grid.warehouse:grid.interbank;
    if(external?.product===i)for(const r of external.positions){
        const k=r.nonaccrual?LATE.liquidation:r.late>=3?LATE.days90:r.late===2?LATE.days60:r.late?LATE.missed:-1;
        if(k>=0)stages[k]=Number(stages[k])+r.amount;
      }
    stages[LATE.days90] = (stages[LATE.days90] as number) + titledLoans(loans, i).late;
    const stops = catalog.credit.nonaccrualAt90[i] === 1;
    const late = stages[LATE.days90] as number;
    return { id: p.id, days30: (stages[LATE.missed] as number) + (stages[LATE.troubled] as number),
      days60: stages[LATE.days60] as number, days90: stops ? 0 : late,
      nonaccrual: (stages[LATE.liquidation] as number) + (stops ? late : 0),
      undrawn: undrawn[i] as number, chargedOff: loans.chargedOff[i] as number, recovered: loans.recovered[i] as number,
      provision: loans.provision[i] as number, allowance: loans.allowance[i] as number, unfunded: loans.unfunded[i] as number };
  });
  // Leases, and collateral that backs a trust's debt, remain bank credit. Sold pools
  // contribute no loan arrears or ACL, even without capital relief.
  for (const x of heldApart(catalog, state, state.meta.monthIndex)) {
    const row = credit[x.product];
    if (!row) throw Error('Missing pool product');
    for (const key of ['days30', 'days60', 'nonaccrual', 'chargedOff', 'recovered', 'provision', 'allowance'] as const) row[key] += x[key];
  }
  // summarize has already totaled the closing ladders.
  const holdings = catalog.securities.map((s,i) => ({ id: s.id, afs: securities.par[securityLadder(i,'afs')] as number,
    htm: securities.par[securityLadder(i,'htm')] as number }));
  const face=state.bank.finance.holdings.reduce((v,h)=>v+h.par,0);
  if(face)holdings.push({id:'sub_debt_banks',afs:face,htm:0});
  // What the bank itself holds in community development stands beside the products: it is none of them.
  const x = state.bank.community;
  const community = x && communityFigures(x);
  return { ...(community ? { community } : {}), credit, holdings, hedges: hedgeTotals(hedges), capital: structuredClone(capital), assessment: state.insurance.monthAssessed };
}

/** Settlement belongs to the prior estimate. April also clears frozen December
 * receivables, even when a different return owes an estimate that same day. */
export function settlements(catalog: Catalog, state: GameState, period: number, entity: 'bank' | 'parent') {
  const month = createCalendar(catalog.config.game.startDate).monthOfYear(monthIndex(period));
  const prior = state.closes[period - 1]?.[entity]?.tax;
  const december = state.closes[period - month]?.[entity]?.tax;
  function split(key: 'federal' | 'state'): { paid: number; refunded: number } {
    const paid = prior && (month - 1) % MONTHS_PER_QUARTER === 0 ? Math.max(0, prior[key].unpaid) : 0;
    const refunded = december && month === catalog.config.tax.refundMonth ? Math.max(0, -december[key].unpaid) : 0;
    return { paid, refunded };
  }
  return { federal: split('federal'), state: split('state') };
}

export function archiveClose(catalog: Catalog, state: GameState, tax: ReturnSchedule, parentTax: ReturnSchedule | null) {
  const period = openPeriod(state.bank.ledger) - 1;
  const parent = state.organization.parent;
  if (!!parent !== !!parentTax) throw new Error('Missing entity return');
  const bank = { id: 1, settlement: settlements(catalog, state, period, 'bank'), tax, flows: cashMovements(catalog, state.bank.ledger, period), ...bankDetail(catalog, state) };
  const owner = parent && parentTax ? { id: state.organization.issuer, review: parent.review, basis: state.bank.capitalBasis, settlement: settlements(catalog, state, period, 'parent'), tax: parentTax,
    flows: cashMovements(parentCatalog(catalog), parent.ledger, period) } : null;
  if (owner && (owner.flows.agencyPaid !== bank.flows.paid || owner.flows.agencyRefunded !== bank.flows.refunded))
    throw new Error('Unmatched tax agency');
  return { period, bank, parent: owner };
}
export type Close = ReturnType<typeof archiveClose>;
