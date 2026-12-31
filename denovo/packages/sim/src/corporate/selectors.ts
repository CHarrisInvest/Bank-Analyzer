import { groupConfig } from '@denovo/config';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { filingStanding, applicationMonths, applicationOdds } from '../game/applications';
import { priceLevel } from '../game/compliance';
import type { GameState } from '../game/state';
import { promised, supportMost } from '../governance/consent';
import { externalPayable, groupStatements, parentCatalog } from './books';
import { canFile, fhcEligibility, insuredStanding, structure } from './organization';

export function projectedOrganization(state: GameState, catalog: Catalog) {
  const org = state.organization;
  const last = org.cases.at(-1);
  const parent = org.parent;
  const books = parent ? groupStatements(parentCatalog(catalog), state.bank.ledger, parent.ledger, parent.settledThrough, catalog,externalPayable(state,parent.settledThrough),state.entityBooks) : null;
  const liquidity = parent && {
    unpaid: 0 - ledgerBalance(catalog, parent.ledger, catalog.roles.accruedExpenses),
    overdue: parent.unpaidSince !== null && parent.settledThrough - parent.unpaidSince >= groupConfig.operations.termsMonths,
    federalLoss: parent.tax.nol, stateLoss: parent.tax.stateNol, valuationAllowance: parent.tax.valuationAllowance,
  };
  return { listing:org.listing, access:state.access.at(-1)??null, books, supervision: parent?.review ?? null, liquidity, unpaidSince: parent?.unpaidSince ?? null, structure: structure(org), issuer: org.issuer, filing: last?.kind ?? null, status: last?.status ?? null,
    effective: last?.effective ?? null, newFinancialActivities: structure(org) === 'fhc' && state.status === 'active' };
}

/** Money in cents for books and recorded expenses. Quotes in current dollars like applicationsView. */
export function organizationView(catalog: Catalog, state: GameState) {
  const org = state.organization;
  const month = state.meta.monthIndex;
  const banks = insuredStanding(catalog, state, month);
  const prices = priceLevel(catalog, month);
  const { organization, kinds } = catalog.config.applications;
  const signed = promised(state), { support = null } = filingStanding(catalog, state);
  return {
    ...structuredClone(projectedOrganization(state, catalog)), regulator: 'Federal Reserve', bankName: state.bank.name,
    charter: state.setup.charter, charterNumber: state.setup.charterNumber,
    entities: structuredClone(org.entities), history: structuredClone(org.cases), banks, eligibility: fhcEligibility(banks,org.parent),
    since: org.fhcSince, restrictedSince: org.restrictedSince, cureDue: org.cureDue,
    reviewDue: org.cureDue !== null && month > org.cureDue,
    /** The most an answer signed now may be; null where there is nothing to answer. One signed before a bill came may be over it, and stands. */
    responseLimit: support === null ? null : Math.min(support, supportMost(catalog, state, 'answer')),
    /** What a contribution signed and not yet paid holds of the support capacity. */
    contribution: signed.contribution,
    /** The most a contribution signed now may be; null without a holding company. */
    contributionLimit: state.organization.parent ? supportMost(catalog, state, 'contribution') : null,
    queued: state.settings.filings.find(f => f.kind === 'bhc' || f.kind === 'fhc')?.kind ?? null,
    bhc: { canFile: canFile(catalog, state, 'bhc', month), months: applicationMonths(catalog, state, 'bhc', ''),
      odds: applicationOdds(catalog, state, 'bhc').odds, application: prices * kinds.bhc.cost, formation: prices * organization.formationCost },
    fhc: { canFile: canFile(catalog, state, 'fhc', month), days: organization.noticeDays },
  };
}
