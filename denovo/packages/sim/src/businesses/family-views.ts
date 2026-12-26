/**
 * What the screens of each family of businesses read beside what every business has (Stage 35, E): one engine method for all of
 * them, one line here for each line of the catalog that has a view of its own. A family writes its view in a file of its own,
 * names itself in `family`, and adds its line to the lists below; nothing else in the engine changes for it.
 */
import { treasuryModules, type BusinessCase, type BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { underwritingDetail, underwritingTeam, type UnderwritingTeam, type UnderwritingView } from './capital-markets-view';
import { cardsDetail, merchantDetail, type CardsView, type MerchantView } from './cards-view';
import { correspondentDetail, type CorrespondentView } from './correspondent-view';
import { filesDetail, type FilesView } from './files-view';
import { leasesDetail, type LeasesView } from './leases-view';
import { poolsDetail, type PoolsView } from './pools-view';
import { sponsorDetail, type SponsorView } from './sponsor-view';
import { swapsDetail, type SwapsView } from './swaps-view';
import { syndicationsDetail, type SyndicationsView } from './syndications-view';
import { treasuryDetail, type TreasuryView } from './treasury-view';

/** Each told from the rest by `family`. */
export type FamilyView = UnderwritingView | TreasuryView | CardsView | MerchantView | SponsorView | CorrespondentView | FilesView | LeasesView | PoolsView | SwapsView | SyndicationsView;
export type FamilyTeam = UnderwritingTeam;

type Detail = (c: Catalog, s: GameState, b: BusinessCase) => FamilyView | null;
type Team = (c: Catalog, terms: BusinessTerms) => FamilyTeam;
/** By line of the catalog: a business the bank has. */
const DETAILS: Readonly<Partial<Record<string, Detail>>> = {
  muniDealer: underwritingDetail, muniDealerCompany: underwritingDetail, investmentBank: underwritingDetail,
  agentCards: cardsDetail, ownCards: cardsDetail, merchant: merchantDetail, merchantSub: merchantDetail, merchantCompany: merchantDetail,
  baas_sponsor: sponsorDetail, prepaid_payroll: sponsorDetail, hsa_custodian: sponsorDetail, correspondent_banking: correspondentDetail,
  fund_finance: filesDetail, abl: filesDetail, warehouse_lending: filesDetail,
  equipment: leasesDetail, leasing: leasesDetail, leasingCompany: leasesDetail, securitization: poolsDetail, securitizationOffice: poolsDetail,
  customerSwaps: swapsDetail, swapOffice: swapsDetail, syndications: syndicationsDetail,
  ...Object.fromEntries(['treasury', ...treasuryModules, 'integratedPayables'].map((line) => [line, treasuryDetail])),
};
/** By line of the catalog: what the people of a launch cost and can do. */
const TEAMS: Readonly<Partial<Record<string, Team>>> = {
  muniDealer: underwritingTeam, muniDealerCompany: underwritingTeam, investmentBank: underwritingTeam,
};

/** Null where the bank has no such business, its line has no view of its own, or it is not set up yet. */
export function familyView(c: Catalog, s: GameState, id: number): FamilyView | null {
  const b = s.businesses.cases.find((x) => x.id === id);
  return (b && DETAILS[b.terms.line]?.(c, s, b)) ?? null;
}
export const familyTeam = (c: Catalog, terms: BusinessTerms): FamilyTeam | null => TEAMS[terms.line]?.(c, terms) ?? null;
