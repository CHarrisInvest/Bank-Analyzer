import type { Catalog } from '../bank/catalog';
import { applicationMonths, applicationOdds } from '../game/applications';
import { priceLevel } from '../game/compliance';
import type { GameState } from '../game/state';
import { groupStatements, parentCatalog } from './books';
import { canFile, fhcEligibility, insuredStanding, structure } from './organization';

export function projectedOrganization(state: GameState) {
  const org = state.organization;
  const last = org.cases.at(-1);
  return { structure: structure(org), issuer: org.issuer, filing: last?.kind ?? null, status: last?.status ?? null,
    effective: last?.effective ?? null, newFinancialActivities: structure(org) === 'fhc' && state.status === 'active' };
}

/** Money in cents for books and recorded expenses. Quotes in current dollars like applicationsView. */
export function organizationView(catalog: Catalog, state: GameState) {
  const org = state.organization;
  const month = state.meta.monthIndex;
  const banks = insuredStanding(catalog, state, month);
  const prices = priceLevel(catalog, month);
  const { organization, kinds } = catalog.config.applications;
  return {
    ...projectedOrganization(state), regulator: 'Federal Reserve', listing: org.listing, bankName: state.bank.name,
    charter: state.setup.charter, charterNumber: state.setup.charterNumber,
    entities: structuredClone(org.entities), history: structuredClone(org.cases), banks, eligibility: fhcEligibility(banks),
    since: org.fhcSince, restrictedSince: org.restrictedSince, cureDue: org.cureDue,
    reviewDue: org.cureDue !== null && month > org.cureDue,
    queued: state.settings.filings.find(f => f.kind === 'bhc' || f.kind === 'fhc')?.kind ?? null,
    bhc: { canFile: canFile(catalog, state, 'bhc', month), months: applicationMonths(catalog, state, 'bhc', ''),
      odds: applicationOdds(catalog, state, 'bhc').odds, application: prices * kinds.bhc.cost, formation: prices * organization.formationCost },
    fhc: { canFile: canFile(catalog, state, 'fhc', month), days: organization.noticeDays },
    books: org.parent ? groupStatements(parentCatalog(catalog), state.bank.ledger, org.parent.ledger, month - 1, catalog) : null,
  };
}
