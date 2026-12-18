import {servicingEconomics,servicingQuote} from './servicing-economics';
import { mortgageQuote } from './mortgage-economics';
import type { MarketModel } from '../markets/model';
import { acquisition, deskEconomics, templateQuote } from './economics';
import { loanTotals } from '../kernels/loan-kernels';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { exposure, liquidity, powers, profile, readiness } from './powers';

import { leafOf, type ChartOfAccounts } from '../accounting/coa';
import { periodRecord, type Ledger } from '../accounting/ledger';
import { cents } from '../core/money';

export interface MortgageAccounts {
  cash: string;
  principal: string;
  right: string;
  gain: string;
  commission: string;
  fee: string;
}

/** The isolated fixture has one loan and no tax. Read posted balances, never re-price the sale. */
export function mortgageClose(
  chart: ChartOfAccounts,
  ledger: Ledger,
  accounts: MortgageAccounts,
  month: number,
) {
  const { closing, activity, netIncome } = periodRecord(ledger, month);
  const at = (key: keyof MortgageAccounts) => leafOf(chart, accounts[key]);
  return {
    month,
    cash: cents(closing[at('cash')] as number),
    held: cents(closing[at('principal')] as number),
    right: cents(closing[at('right')] as number),
    commission: cents(activity[at('commission')] as number),
    gain: cents(-(activity[at('gain')] as number)),
    netServicing: cents(-(activity[at('fee')] as number)),
    pretax: netIncome,
  };
}

function subsidiary(c: Catalog, s: GameState, id: number) {
  const x = s.entityBooks?.children.find((x) => x.scope === id);
  if (!x) return null;
  const row = x.history.at(-1);
  const cash = Number(x.ledger.balances[leafOf(c.chart, c.roles.cash)]);
  const due = row?.order?.action === 'advance' ? row.order.amount : 0;
  const retained = -Number(x.ledger.balances[c.chart.retainedEarnings]);
  const unpaid = s.entityBooks?.services?.desks.find((d) => d.id === id)?.history.at(-1)?.unpaid ?? s.entityBooks?.servicing?.find(d=>d.id===id)?.history.at(-1)?.unpaid ?? 0;
  const available = Math.max(0, cash - x.tax.payable - due - unpaid - (row?.collateral ?? 0));
  return {
    cash,
    available,
    due,
    retained,
    distributionCeiling: Math.max(0, Math.min(available, retained)),
    id: x.id,
    owner: x.owner,
    since: x.since,
    kind: x.kind,
    committed: x.committed,
    income: x.ledger.periods.at(-1)?.netIncome,
    loss: x.tax.nol,
    reserve: x.tax.valuationAllowance,
    capital: row?.capital,
    fee: row?.fee,
    collateral: row?.collateral,
    order: row?.order,
  };
}

export function projectedBusinesses(catalog: Catalog, s: GameState) {
  return s.businesses.cases
    .filter((c) => !['cancelled', 'refused'].includes(c.status))
    .map((c) => ({
      servicing:s.entityBooks?.servicing?.find(d=>d.id===c.id)?.history.at(-1)??null,
      mortgage: s.mortgages?.find((d) => d.id === c.id)?.history.at(-1) ?? null,
      service: s.entityBooks?.services?.desks.find((d) => d.id === c.id)?.history.at(-1) ?? null,
      entity: subsidiary(catalog, s, c.id),
      id: c.id,
      line: c.terms.line,
      status: c.status,
      earliest: c.earliest,
      effective: c.effective,
      reviews: c.reviews.map((r) => ({ kind: r.kind, due: r.due, granted: r.granted })),
    }));
}

export function businessView(
  catalog: Catalog,
  regional: RegionalModel | null,
  state: GameState,
  markets: MarketModel | null = null,
) {
  const book = state.businesses;
  return structuredClone({
    month: state.meta.monthIndex,
    next: book.next,
    markets: state.entityBooks?.services?.markets ?? [],
    advisers: state.entityBooks?.services?.advisers ?? [],
    templates: catalog.config.service.pools,
    allocation: { method: state.management.method, pending: state.management.pending },
    products: productAttribution(catalog, state),
    guidance: {
      servicing:'Set retention and a monthly principal limit in cents. Utilization reserves room for arrears. Automatic modes pause on prior losses. External contracts require separate signatures. Surrender on runoff transfers custody without proceeds and writes off remaining rights. Advances still settle.',
      mortgage:
        'Choose a channel and approved delivery route. The limit caps monthly processing in cents. Processors join after hiring and need existing lenders to close. Hedge covers expected eligible locks until closing. Closing forwards cover only funded sales. Purchases need a fresh order each month. Uncommitted swaps retain pass-throughs. Release is the default. An approved, funded servicer can retain instead.',
      allocation:
        'Allocate corporate costs by positive revenue after FTP or by risk-weighted assets next month. Both views leave reported income and cash unchanged.',
      convert:
        'Sign runoff and file a separate referral partnership. Intake stops even if consent fails. Wait for review and commit the new quote. Existing clients and queues stay with the original desk.',
      sale: 'Indications include quality and cycle discounts. No cash, transfer or release until a marketplace closing.',
      service:
        'A dated policy changes staffing and intake at the next lock. Growth is a monthly client ceiling. Utilization reserves service room. Manual producer overrides still incur local pay and hiring delays.',
      pricing:
        'Discounts draw more requests at a lower unit price. Partner receipts use the signed share. A delegated team stops growth under stress.',
      queue:
        'Backlog consumes service before new work. Unserved switches return to competition. Existing duties survive suspension.',
      funding:
        'After effectiveness, sign a separate capital order. Commit the exact quoted cost once. Cash stays with its owner.',
      advance:
        'A one-month bank advance costs prime at settlement. Existing cash secures it. Repayment survives runoff.',
      distribute:
        'Return only available cash from closed retained earnings. Existing obligations take priority.',
      launch:
        'Sign exact terms for board review and filing. Reviews overlap, then allow six months or three for partners and add-ons.',
      renew: 'Request fresh consent for unchanged terms. To change terms, cancel and file again.',
      restart: 'After curing a restriction, request authority to resume. Existing duties continue.',
      cancel: 'Withdraw before effectiveness. Filed costs are not refunded.',
      runoff: 'Stop intake and keep servicing obligations. No sale proceeds.',
      forecast:
        'Conditional on likely approvals, frozen rivals and current ratings. Holds rivals and county growth flat. Reviews are conditional. Omits new examinations, marketing reviews, automatic hedge changes and new runs.',
    },
    profiles: catalog.config.authority.profiles.map((p) => ({
      ...p,
      bars: powers(catalog, regional, state, p),
      modesWithConditions: p.modes.map((mode) => ({
        mode,
        bars: powers(catalog, regional, state, p, mode),
        leadMonths:
          p.addonOf || mode === 'partner'
            ? catalog.config.authority.shortMonths
            : catalog.config.authority.newMonths,
      })),
      breakEven: p.id==="servicing"?servicingQuote(catalog.config.servicing):templateQuote(catalog, state, p, markets),
      basis:
        'If available, minimum team at local pay or reference partner, including a dedicated platform. Signed price, ramp, overhead and payback belong to the funded desk.',
    })),
    cases: book.cases.map((c) => {
      const p = profile(catalog, c.terms.line);
      const cash = liquidity(catalog, state, p);
      const bars = powers(catalog, regional, state, p, c.terms.route.mode);
      const entity = subsidiary(catalog, state, c.id);
      const constraints = readiness(c, cash);
      if (entity) constraints.funding = entity.committed !== null || exposure(c.terms.route) === 0;
      const servicing=state.entityBooks?.servicing?.find(d=>d.id===c.id);
      if(servicing){
        const h=servicing.history.at(-1);
        constraints.staffing=!!h?.seats;
        constraints.funding=!!h&&!h.unpaid&&h.reason!=='Advance liquidity';
        constraints.operational=!!h&&!h.reason;
        constraints.capacity=h?.capacity??0;
        constraints.intake=constraints.authority&&!!h?.room;
      }
      const mortgage = state.mortgages?.find((d) => d.id === c.id);
      if (mortgage) {
        const h = mortgage.history.at(-1);
        constraints.funding = (cash ?? 0) > 0;
        constraints.staffing = !!h?.processors;
        constraints.operational = !!h && !h.reason;
        constraints.capacity = h?.capacity ?? 0;
        constraints.intake =
          constraints.authority &&
          constraints.funding &&
          constraints.staffing &&
          constraints.operational &&
          constraints.capacity > 0;
      }
      const desk = state.entityBooks?.services?.desks.find((d) => d.id === c.id);
      if (desk) {
        const h = desk.history.at(-1);
        constraints.funding = h?.funding ?? true;
        constraints.staffing = h?.staffing ?? false;
        constraints.operational = h?.operational ?? false;
        constraints.capacity = h?.limit ?? 0;
        constraints.intake = constraints.authority && !bars.length && (h?.room ?? 0) > 0;
      }
      return {
        ...c,
        servicing:servicing??null,
        servicingQuote:c.terms.servicing?servicingEconomics(catalog,state,c,servicing):null,
        mortgage: mortgage ?? null,
        mortgageQuote: mortgageQuote(catalog, state, c, mortgage),
        desk: desk ?? null,
        economics: desk ? deskEconomics(catalog, state, desk) : null,
        acquisition: c.terms.route.mode === 'buy' ? acquisition(c.terms.route) : null,
        entity,
        expires: c.consent + catalog.config.governance.expires,
        cash,
        exposure: exposure(c.terms.route),
        constraints,
        bars,
      };
    }),
    events: book.events,
    digest: state.changes.filter((e) => e.control.startsWith('business.')),
  });
}

// Memo owners only. Product switches and programs remain the sole intake
// path, including all six family deposit routes. No shadow balances.
export function productAttribution(c: Catalog, s: GameState) {
  const loan = new Float64Array(c.loans.length);
  loanTotals(s.bank.loans.grid, loan, new Float64Array(loan.length));
  const decisions = s.decisions ?? s.settings;
  return {
    deposits: c.deposits.map((p, i) => ({
      id: p.id,
      through: p.offered.through,
      owner:
        p.offered.through === 'business'
          ? p.offered.business
          : p.source === 'customers'
            ? 'deposits'
            : 'funding',
      offered: decisions.depositOffered[i],
      balance: Number(s.bank.deposits.balance[i]),
    })),
    loans: c.loans.map((p, i) => ({
      id: p.id,
      through: p.offered.through,
      owner: p.offered.through === 'business' ? p.offered.business : p.family,
      offered: decisions.loanOffered[i],
      balance: Number(loan[i]),
    })),
  };
}
