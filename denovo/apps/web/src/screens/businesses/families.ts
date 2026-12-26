/**
 * Where a family of businesses adds what is its own to the business page. A component listed here for a line is shown on
 * the page of each business of that line, under the panels every business has: its figures, its files and its orders.
 * It is handed the whole view the page asked for once, and asks the engine for nothing the view already holds.
 */
import type { ComponentType } from 'react';
import type { MonthRef } from '@denovo/sim';
import { AgencyOrders, AgencyPanels, AgencyTerms } from './family/agency';
import { UnderwritingOrders, UnderwritingPanels, UnderwritingTerms } from './family/capital-markets';
import { CardOrders, CardPanels, MerchantOrders, MerchantPanels, OwnCardTerms } from './family/cards';
import { FilesOrders, FilesPanels } from './family/files';
import { LeaseOrders, LeasePanels, PoolOrders, PoolPanels } from './family/pools';
import { InsurerOrders, InsurerPanels, InsurerTerms } from './family/insurer';
import { TitleOrders, TitlePanels, TitleTerms } from './family/title';
import { CorrespondentOrders, CorrespondentPanels, SponsorOrders, SponsorPanels } from './family/sponsor';
import { SwapOrders, SwapPanels } from './family/swaps';
import { SyndicationOrders, SyndicationPanels } from './family/syndications';
import { TreasuryOrders, TreasuryPanels } from './family/treasury';
import { CommunityOrders, CommunityPanels, CommunityTerms } from './family/community';
import { GuaranteedOrders, GuaranteedPanels, LendingTerms, MortgageOrders, MortgagePanels, ServicingOrders, ServicingPanels } from './family/lending';
import { ProcessingOrders, ProcessingPanels, ProcessingTerms } from './family/processing';
import { TrustOrders, TrustPanels, TrustTerms } from './family/trust';
import { WealthOrders, WealthPanels, WealthTerms } from './family/wealth';
import type { TermsProps } from './TermFields';
import type { Business, BusinessesView } from './words';

export interface FamilyProps {
  readonly view: BusinessesView;
  readonly business: Business;
  /** The month about to be played. */
  readonly now: MonthRef;
}
type Slot<P> = Readonly<Partial<Record<string, ComponentType<P>>>>;

/** What it is doing: its holdings and customers, its figures and their months, its limits. */
export const FAMILY_PANELS: Slot<FamilyProps> = {
  muniDealer: UnderwritingPanels, muniDealerCompany: UnderwritingPanels, investmentBank: UnderwritingPanels,
  agentCards: CardPanels, ownCards: CardPanels, merchant: MerchantPanels, merchantSub: MerchantPanels, merchantCompany: MerchantPanels,
  baas_sponsor: SponsorPanels, prepaid_payroll: SponsorPanels, hsa_custodian: SponsorPanels, correspondent_banking: CorrespondentPanels,
  fund_finance: FilesPanels, abl: FilesPanels, warehouse_lending: FilesPanels,
  equipment: LeasePanels, leasing: LeasePanels, leasingCompany: LeasePanels, securitization: PoolPanels, securitizationOffice: PoolPanels,
  customerSwaps: SwapPanels, swapOffice: SwapPanels, syndications: SyndicationPanels,
  treasury: TreasuryPanels, achOrigin: TreasuryPanels, remoteCapture: TreasuryPanels, positivePay: TreasuryPanels, lockbox: TreasuryPanels, reconciliation: TreasuryPanels, domesticWire: TreasuryPanels, internationalWire: TreasuryPanels, sweep: TreasuryPanels, integratedPayables: TreasuryPanels,
  trust: TrustPanels, estate: TrustPanels, custody: TrustPanels, institutional: TrustPanels, retirement: TrustPanels, collective: TrustPanels,
  networking: WealthPanels, privateBanking: WealthPanels, ria: WealthPanels, advisory: WealthPanels, brokerDealer: WealthPanels,
  protection: AgencyPanels, localAgency: AgencyPanels, limitedAgency: AgencyPanels, agency: AgencyPanels,
  mortgage: MortgagePanels, mortgageOffice: MortgagePanels, servicing: ServicingPanels, servicingOffice: ServicingPanels, sba: GuaranteedPanels,
  communityDesk: CommunityPanels, cdc: CommunityPanels, cdcCompany: CommunityPanels, processing: ProcessingPanels,
  insurer: InsurerPanels, settlement: TitlePanels, title: TitlePanels,
};

/** The orders of its own kind of desk, who decides on it among them: over its panels, and in place of the page's words on who decides. Not shown once it is over. */
export const FAMILY_ORDERS: Slot<FamilyProps> = {
  muniDealer: UnderwritingOrders, muniDealerCompany: UnderwritingOrders, investmentBank: UnderwritingOrders,
  agentCards: CardOrders, ownCards: CardOrders, merchant: MerchantOrders, merchantSub: MerchantOrders, merchantCompany: MerchantOrders,
  baas_sponsor: SponsorOrders, prepaid_payroll: SponsorOrders, hsa_custodian: SponsorOrders, correspondent_banking: CorrespondentOrders,
  fund_finance: FilesOrders, abl: FilesOrders, warehouse_lending: FilesOrders,
  equipment: LeaseOrders, leasing: LeaseOrders, leasingCompany: LeaseOrders, securitization: PoolOrders, securitizationOffice: PoolOrders,
  customerSwaps: SwapOrders, swapOffice: SwapOrders, syndications: SyndicationOrders,
  treasury: TreasuryOrders,
  trust: TrustOrders, networking: WealthOrders, privateBanking: WealthOrders, ria: WealthOrders, advisory: WealthOrders, brokerDealer: WealthOrders,
  protection: AgencyOrders, localAgency: AgencyOrders, limitedAgency: AgencyOrders, agency: AgencyOrders,
  mortgage: MortgageOrders, mortgageOffice: MortgageOrders, servicing: ServicingOrders, servicingOffice: ServicingOrders, sba: GuaranteedOrders,
  communityDesk: CommunityOrders, cdc: CommunityOrders, cdcCompany: CommunityOrders, processing: ProcessingOrders,
  insurer: InsurerOrders, settlement: TitleOrders, title: TitleOrders,
};

/**
 * Where a family has a form of its own for what its agreement says as it is launched, by line. It is handed the draft and the
 * fields of the agreement (`TermFields.tsx`), and changes the draft through `set`. A line with none here has the plain form.
 */
export const FAMILY_TERMS: Slot<TermsProps> = {
  muniDealer: UnderwritingTerms, muniDealerCompany: UnderwritingTerms, investmentBank: UnderwritingTerms,
  ownCards: OwnCardTerms,
  trust: TrustTerms, estate: TrustTerms, custody: TrustTerms, institutional: TrustTerms, retirement: TrustTerms, collective: TrustTerms,
  networking: WealthTerms, privateBanking: WealthTerms, ria: WealthTerms, advisory: WealthTerms, brokerDealer: WealthTerms,
  protection: AgencyTerms, localAgency: AgencyTerms, limitedAgency: AgencyTerms, agency: AgencyTerms,
  mortgage: LendingTerms, mortgageOffice: LendingTerms, servicing: LendingTerms, servicingOffice: LendingTerms, sba: LendingTerms,
  communityDesk: CommunityTerms, cdc: CommunityTerms, cdcCompany: CommunityTerms, processing: ProcessingTerms,
  insurer: InsurerTerms, settlement: TitleTerms, title: TitleTerms,
};
