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

export function projectedBusinesses(s: GameState) {
  return s.businesses.cases.filter(c => !['cancelled','refused'].includes(c.status)).map(c => ({
    id: c.id, line: c.terms.line, status: c.status, earliest: c.earliest, effective: c.effective,
    reviews: c.reviews.map(r => ({ kind: r.kind, due: r.due, granted: r.granted })),
  }));
}

export function businessView(catalog: Catalog, regional: RegionalModel | null, state: GameState) {
  const book = state.businesses;
  return structuredClone({
    month: state.meta.monthIndex, next: book.next,
    guidance: {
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
      return { ...c, expires: c.consent + catalog.config.governance.expires,
        cash, exposure: exposure(c.terms.route), constraints: readiness(c, cash), bars };
    }),
    events: book.events, digest: state.changes.filter(e => e.control.startsWith('business.')),
  });
}
