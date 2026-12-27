/**
 * What the screens of each family of businesses read beside what every business has (Stage 35, E): one engine method for all of
 * them, one line here for each line of the catalog that has a view of its own. A family writes its view in a file of its own,
 * names itself in `family`, and adds its line to the lists below; nothing else in the engine changes for it.
 */
import { treasuryModules, type BusinessCase, type BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { MarketModel } from '../markets/model';
import type { RegionalModel } from '../regional/model';
import { agencyDetail, agencyTeam, type AgencyTeam, type AgencyView } from './agency-view';
import { endedIn } from './companies';
import { communityDetail, communityTeam, type CommunityDeskView, type CommunityTeam } from './community-desk-view';
import { guaranteedDetail, lendingTeam, mortgageDetail, servicingDetail, type LendingTeam, type LendingDeskView } from './lending-view';
import { processingDetail, processingTeam, type ProcessingTeam, type ProcessingView } from './processing-view';
import { trustDetail, trustTeam, type TrustTeam, type TrustView } from './trust-view';
import { wealthDetail, wealthTeam, type WealthTeam, type WealthView } from './wealth-view';
import { underwritingDetail, underwritingTeam, type UnderwritingTeam, type UnderwritingView } from './capital-markets-view';
import { cardsDetail, merchantDetail, type CardsView, type MerchantView } from './cards-view';
import { correspondentDetail, type CorrespondentView } from './correspondent-view';
import { filesDetail, type FilesView } from './files-view';
import { leasesDetail, type LeasesView } from './leases-view';
import { poolsDetail, type PoolsView } from './pools-view';
import { insurerDetail, insurerLaunch, type InsurerTeam, type InsurerView } from './insurer-view';
import { titleDetail, titleTeam, type ClosingTeam, type ClosingView } from './title-view';
import { sponsorDetail, type SponsorView } from './sponsor-view';
import { swapsDetail, type SwapsView } from './swaps-view';
import { syndicationsDetail, type SyndicationsView } from './syndications-view';
import { treasuryDetail, type TreasuryView } from './treasury-view';

/** Each told from the rest by `family`. */
export type FamilyView = UnderwritingView | TreasuryView | CardsView | MerchantView | SponsorView | CorrespondentView | TrustView | WealthView | AgencyView | LendingDeskView | FilesView | LeasesView | PoolsView | CommunityDeskView | ProcessingView | SwapsView | InsurerView | ClosingView | SyndicationsView;
export type FamilyTeam = UnderwritingTeam | TrustTeam | WealthTeam | AgencyTeam | LendingTeam | CommunityTeam | ProcessingTeam | InsurerTeam | ClosingTeam;

type Detail = (c: Catalog, s: GameState, b: BusinessCase, markets: MarketModel | null, regional: RegionalModel | null) => FamilyView | null;
type Team = (c: Catalog, terms: BusinessTerms, s: GameState, markets: MarketModel | null) => FamilyTeam;
/** By line of the catalog: a business the bank has. */
const DETAILS: Readonly<Partial<Record<string, Detail>>> = {
  muniDealer: underwritingDetail, muniDealerCompany: underwritingDetail, investmentBank: underwritingDetail,
  agentCards: cardsDetail, ownCards: cardsDetail, merchant: merchantDetail, merchantSub: merchantDetail, merchantCompany: merchantDetail,
  baas_sponsor: sponsorDetail, prepaid_payroll: sponsorDetail, hsa_custodian: sponsorDetail, correspondent_banking: correspondentDetail,
  fund_finance: filesDetail, abl: filesDetail, warehouse_lending: filesDetail,
  equipment: leasesDetail, leasing: leasesDetail, leasingCompany: leasesDetail, securitization: poolsDetail, securitizationOffice: poolsDetail,
  customerSwaps: swapsDetail, swapOffice: swapsDetail, syndications: syndicationsDetail,
  ...Object.fromEntries(['treasury', ...treasuryModules, 'integratedPayables'].map((line) => [line, treasuryDetail])),
  trust: trustDetail, estate: trustDetail, custody: trustDetail, institutional: trustDetail, retirement: trustDetail, collective: trustDetail,
  networking: wealthDetail, privateBanking: wealthDetail, ria: wealthDetail, advisory: wealthDetail, brokerDealer: wealthDetail,
  protection: agencyDetail, localAgency: agencyDetail, limitedAgency: agencyDetail, agency: agencyDetail,
  mortgage: mortgageDetail, mortgageOffice: mortgageDetail, servicing: servicingDetail, servicingOffice: servicingDetail, sba: guaranteedDetail,
  communityDesk: communityDetail, cdc: communityDetail, cdcCompany: communityDetail, processing: processingDetail,
  insurer: insurerDetail, settlement: titleDetail, title: titleDetail,
};
/** By line of the catalog: what the people of a launch cost and can do. */
const TEAMS: Readonly<Partial<Record<string, Team>>> = {
  muniDealer: underwritingTeam, muniDealerCompany: underwritingTeam, investmentBank: underwritingTeam,
  trust: trustTeam, estate: trustTeam, custody: trustTeam, institutional: trustTeam, retirement: trustTeam, collective: trustTeam,
  networking: wealthTeam, privateBanking: wealthTeam, ria: wealthTeam, advisory: wealthTeam, brokerDealer: wealthTeam,
  protection: agencyTeam, localAgency: agencyTeam, limitedAgency: agencyTeam, agency: agencyTeam,
  mortgage: lendingTeam, mortgageOffice: lendingTeam, servicing: lendingTeam, servicingOffice: lendingTeam, sba: lendingTeam,
  communityDesk: communityTeam, cdc: communityTeam, cdcCompany: communityTeam, processing: processingTeam,
  insurer: insurerLaunch, settlement: titleTeam, title: titleTeam,
};

/** The game with the months a desk is closed in after its end left out: a page tells one that is over to its last month, and no further. */
function asLeft(s: GameState, b: BusinessCase): GameState {
  const last = b.status === 'runoff' ? endedIn(s, b) : null, books = s.entityBooks;
  if (last === null) return s;
  const cut = <T,>(all: T): T => (Array.isArray(all) ? all.map((d: { readonly id: number; readonly history: readonly { readonly month: number }[] }) => (d.id === b.id && d.history.some((h) => h.month > last) ? { ...d, history: d.history.filter((h) => h.month <= last) } : d)) as T : all);
  return {
    ...s, ...(s.mortgages ? { mortgages: cut(s.mortgages) } : {}),
    ...(books ? { entityBooks: { ...books, ...(books.services ? { services: { ...books.services, desks: cut(books.services.desks) } } : {}), ...(books.leases ? { leases: cut(books.leases) } : {}), ...(books.trusts ? { trusts: cut(books.trusts) } : {}), ...(books.sba ? { sba: cut(books.sba) } : {}), ...(books.servicing ? { servicing: cut(books.servicing) } : {}) } } : {}),
  };
}

/** Null where the bank has no such business, its line has no view of its own, or it is not set up yet. */
export function familyView(c: Catalog, s: GameState, id: number, markets: MarketModel | null, regional: RegionalModel | null): FamilyView | null {
  const b = s.businesses.cases.find((x) => x.id === id);
  return (b && DETAILS[b.terms.line]?.(c, asLeft(s, b), b, markets, regional)) ?? null;
}
export const familyTeam = (c: Catalog, terms: BusinessTerms, s: GameState, markets: MarketModel | null): FamilyTeam | null => TEAMS[terms.line]?.(c, terms, s, markets) ?? null;
