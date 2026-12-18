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
export function mortgageClose(chart: ChartOfAccounts, ledger: Ledger, accounts: MortgageAccounts, month: number) {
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

function subsidiary(c: Catalog,s: GameState, id: number) {
  const x = s.entityBooks?.children.find(x=>x.scope===id);
  if (!x) return null;
  const row = x.history.at(-1);
  const cash=Number(x.ledger.balances[leafOf(c.chart,c.roles.cash)]);
  const due=row?.order?.action==='advance' ? row.order.amount : 0;
  const retained=-Number(x.ledger.balances[c.chart.retainedEarnings]);
  const available=Math.max(0,cash-x.tax.payable-due-(row?.collateral??0));
  return { cash, available, due, retained, distributionCeiling:Math.max(0,Math.min(available,retained)), id:x.id, owner:x.owner, since:x.since, kind:x.kind, committed:x.committed,
    income:x.ledger.periods.at(-1)?.netIncome, loss:x.tax.nol, reserve:x.tax.valuationAllowance,
    capital:row?.capital, fee:row?.fee, collateral:row?.collateral, order:row?.order };
}

export function projectedBusinesses(catalog: Catalog,s: GameState) {
  return s.businesses.cases.filter(c => !['cancelled','refused'].includes(c.status)).map(c => ({
    entity: subsidiary(catalog,s,c.id), id: c.id, line: c.terms.line, status: c.status, earliest: c.earliest, effective: c.effective,
    reviews: c.reviews.map(r => ({ kind: r.kind, due: r.due, granted: r.granted })),
  }));
}

export function businessView(catalog: Catalog, regional: RegionalModel | null, state: GameState) {
  const book = state.businesses;
  return structuredClone({
    month: state.meta.monthIndex, next: book.next,
    guidance: {
      funding: "After effectiveness, sign a separate capital order. Commit the exact quoted cost once. Cash stays with its owner.",
      advance: "A one-month bank advance costs prime at settlement. Existing cash secures it. Repayment survives runoff.",
      distribute: "Return only available cash from closed retained earnings. Existing obligations take priority.",
      launch: 'Sign exact terms for board review and filing. Reviews overlap, then allow six months or three for partners and add-ons.',
      renew: 'Request fresh consent for unchanged terms. To change terms, cancel and file again.',
      restart: 'After curing a restriction, request authority to resume. Existing duties continue.',
      cancel: 'Withdraw before effectiveness. Filed costs are not refunded.',
      runoff: 'Stop intake and keep servicing obligations. No sale proceeds.',
      forecast: 'Conditional on likely approvals, frozen rivals and current ratings. No new examinations or operating income modeled.',
    },
    profiles: catalog.config.authority.profiles.map(p => ({ ...p, bars: powers(catalog, regional, state, p),
      modesWithConditions: p.modes.map(mode => ({ mode, bars: powers(catalog, regional, state, p, mode),
        leadMonths: p.addonOf || mode === 'partner' ? catalog.config.authority.shortMonths : catalog.config.authority.newMonths })),
      breakEven: null, basis: 'Awaiting family costs, volumes and capacity' })),
    cases: book.cases.map(c => {
      const p = profile(catalog, c.terms.line);
      const cash = liquidity(catalog, state, p);
      const bars = powers(catalog, regional, state, p, c.terms.route.mode);
      const entity=subsidiary(catalog,state,c.id);
      const constraints=readiness(c,cash);
      if (entity) constraints.funding=entity.committed!==null || exposure(c.terms.route)===0;
      return { ...c, entity, expires: c.consent + catalog.config.governance.expires,
        cash, exposure: exposure(c.terms.route), constraints, bars };
    }),
    events: book.events, digest: state.changes.filter(e => e.control.startsWith('business.')),
  });
}
