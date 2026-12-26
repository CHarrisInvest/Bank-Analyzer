/**
 * The terms the game proposes for a launch (Stage 35, the owner's answer 2): one answer for each line and each way into it,
 * made of `ui/launch-terms.json`, the figures the families' config holds and what the bank is today. The catalog studies a
 * line on them, and the launch opens with them; whatever the player changes is checked where every launch is, by the schema
 * and by `submitBusiness`. Reads the game and changes nothing of it.
 */
import { agencyConfig, bankingLine, companyKey, figureAt, launchTerms, servicesMarket, type AuthorityProfile, type BankConfig, type BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { creditFiles } from './agency';
import { discharged } from './agency-license';

type Route = BusinessTerms['route'];
type LaunchMode = Route['mode'];
const groupOf = (line: string) => {
  const group = launchTerms.groups.find((one) => one.lines.includes(line));
  if (!group) throw Error('No reference terms');
  return group;
};
/** The figure itself, or the one the config holds where the file names a place. */
function read(config: BankConfig, figure: number | string): number {
  const value = typeof figure === 'number' ? figure : figureAt(config, figure);
  if (value === undefined) throw Error('No figure at ' + figure);
  return value;
}
/** The first invented company of a kind. The player may name another. */
const first = (kind: string) => kind + ' 1';
const outside = (part: keyof typeof launchTerms.companies) => first(launchTerms.companies[part] ?? '');

/** What a way costs and who comes with it, on reference terms. Cents and months. Null where the line has no such way. */
export function proposedRoute(config: BankConfig, line: string, mode: LaunchMode): Route | null {
  const { partner, own } = groupOf(line), { hired, bought } = launchTerms;
  if (mode === 'partner') {
    if (!partner) return null;
    // Its share of what customers spend is written in hundredths of a percent.
    const bankShare = line === 'agentCards' ? read(config, partner.share) / 10_000 : read(config, partner.share);
    return { mode, counterparty: companyKey(first(partner.name)), bankShare, setupCents: read(config, partner.setup) };
  }
  if (mode === 'buy') return { mode, seller: companyKey(outside('seller')), priceCents: bought.price, incomingBookCents: bought.book, integrationCents: bought.integration, integrationRisk: bought.risk };
  if (!own) return null;
  const producers = read(config, own.producers);
  if (mode === 'build') return { mode, producers, rampMonths: read(config, own.ramp), platformCents: read(config, own.platform) };
  return { mode, producers, rampMonths: hired.ramp, signingCents: producers * hired.signing, guaranteesCents: producers * hired.guarantee,
    portableClients: producers * read(config, own.clients), disputeRisk: hired.dispute, attrition: hired.attrition };
}

/** The bank's loans in good standing, held one by one, that no agency covers yet: what credit cover may be tied to. */
function loansToCover(s: GameState): number[] {
  const month = s.meta.monthIndex, loans = s.bank.loans.material.loans.map((l) => l.id);
  const covered = new Set(s.businesses.cases.filter((b) => b.terms.agency && !['cancelled', 'refused', 'marketplace'].includes(b.status) && !discharged(s, b, month)).flatMap((b) => b.terms.agency?.loans ?? []));
  return creditFiles(s, { loans } as Parameters<typeof creditFiles>[1]).filter((l) => l.eligible && !covered.has(l.id)).map((l) => l.id);
}

type Family = Omit<BusinessTerms, 'line' | 'route'>;
/** What the line's own agreement says, signed this month: its family's part of the terms. */
function familyTerms(c: Catalog, s: GameState, line: string, route: Route): Family {
  const { config } = c, { terms: t } = launchTerms, month = s.meta.monthIndex, expires = month + launchTerms.agreementMonths, state = s.setup.homeState;
  const partner = route.mode === 'partner' ? route.counterparty : null, signed = { accepted: true, approved: true, expires };
  const advice = { schedule: 'blended', equity: t.equity, expires, large: t.large, fund: 0, model: 0, qualified: true } as const;
  const median = (product: string) => Number(config.material.sizes[product]?.median) * 100;
  switch (line) {
    case 'agentCards': return { cards: { issuer: partner ?? companyKey(outside('cardIssuer')), bounty: Number(config.cards.study.bounty[1]), bps: Number(config.cards.study.bps[1]), accepted: true, expires } };
    case 'ownCards': return { issuing: { processor: partner ?? companyKey(outside('cardProcessor')), accepted: true, expires, interchange: config.issuing.study.interchange, processing: config.issuing.study.processor, businessShare: t.cards.businessShare,
      policy: { tier: t.cards.tier, line: t.cards.line, review: 'hold', spread: t.cards.spread, annual: 0, reward: { kind: 'cash', rate: t.cards.reward } } } };
    case 'merchant': case 'merchantSub': case 'merchantCompany':
      return { merchant: { model: partner ? 'referral' : 'own', processor: partner ?? companyKey(outside('merchantProcessor')), accepted: true, expires, margin: config.merchant.reference, concentration: t.concentration, ...(partner ? {} : { network: companyKey(outside('cardNetwork')), pci: true as const }) } };
    case 'baas_sponsor': case 'prepaid_payroll': case 'hsa_custodian':
      return { platform: { accepted: true, reconciler: true, heightened: line === 'baas_sponsor', maximum: t.programs } };
    case 'fund_finance': return { ndfi: { accepted: true, reviewed: true, expires, limit: median('ndfi_fund_finance'), advance: config.ndfi.advance, segment: 'fund', binding: true, exclusive: true } };
    case 'abl': return { abl: { accepted: true, reviewed: true, expires, limit: median('abl'), owned: true, perfected: true, firstLien: true, receivable: config.abl.receivable, inventory: config.abl.inventory } };
    case 'warehouse_lending': return { warehouse: { accepted: true, reviewed: true, expires, limit: config.warehouse.limit, advance: config.warehouse.advance, independent: true, perfected: true, closed: true } };
    case 'correspondent_banking': return { correspondent: { domestic: true, accepted: true, expires, reviewed: true, limit: config.correspondent.line, placement: config.correspondent.placement } };
    case 'mortgage': case 'mortgageOffice': return { mortgage: { product: 'res_1st_fixed30', agency: 'aggregator', rural: false } };
    case 'servicing': case 'servicingOffice': return { servicing: { government: false, fairValue: false } };
    case 'equipment': case 'leasing': case 'leasingCompany':
      return { lease: { ticket: config.equipment.tickets[1], months: config.equipment.terms[1], residual: config.equipment.residuals[1], option: 'return',
        ...(partner ? { vendor: { name: partner, accepted: true, share: config.equipment.vendorLimit, expires, dispute: t.vendorDispute } } : {}) } };
    case 'securitization': case 'securitizationOffice':
      return { arranger: { ...signed, trustee: companyKey(outside('trustee')), rater: companyKey(outside('rater')), servicer: companyKey(outside('backupServicer')) } };
    case 'trust': return { trust: { schedule: 'blended', custodyBps: t.custodyBps, equity: t.equity, engagement: 'qualified', expires } };
    case 'networking': return { wealth: { ...advice, network: { licensedProvider: true, separatePremises: true, disclosures: true, referralsOnly: true, accepted: true } } };
    case 'privateBanking': case 'ria': case 'advisory': return { wealth: advice };
    case 'brokerDealer': return { wealth: { ...advice, dealer: { sec: true, sipc: true, principal: true, representatives: true, segregated: true, control: true, clearing: outside('clearing'), accepted: true,
      brokerage: { policy: { rate: t.brokerage.rate, free: false, ltv: t.brokerage.ltv }, supervised: true } } } };
    case 'protection': case 'limitedAgency': case 'agency': case 'localAgency': {
      const tied = line === 'protection' || line === 'limitedAgency', loans = tied ? loansToCover(s) : [];
      const mix = tied ? [{ product: 'credit' as const, share: 1 }] : t.agencyMix;
      return { agency: { state, licenses: [...new Set(mix.map((x) => agencyConfig.products[x.product].license))], expires, carrier: outside('carrier'), accepted: true, appointmentEnd: expires, consent: true, disclosures: true, mix, ...(tied ? { loans } : {}) } };
    }
    case 'customerSwaps': case 'swapOffice': return { swap: { ...signed, dealer: outside('swapDealer'), isda: true, csa: true, netting: true, dealerLimit: Number(config.swaps.study.tickets[1]), reset: 1 } };
    case 'syndications': return { syndication: { ...signed, panel: outside('panel') } };
    case 'muniDealer': case 'muniDealerCompany': return { underwriter: { ...signed, clearing: outside('clearing'), principal: true, msrb: true } };
    case 'investmentBank': return { underwriter: { ...signed, clearing: outside('clearing'), principal: true, sec: true, sipc: true } };
    case 'insurer': return { insurer: { company: outside('insurer'), state, actuary: true, expires, accepted: true } };
    case 'communityDesk': case 'cdc': case 'cdcCompany': return { community: { ...signed, source: outside('communityFunds'), welfare: true } };
    // A state's license runs from the month it is granted.
    case 'settlement': case 'title': return { titleCompany: { state, expires: month + config.titleCompany.state.months + config.titleCompany.state.life, accepted: true, ...(line === 'title' ? { insurer: outside('titleInsurer') } : {}) } };
    case 'processing': return { dataServices: { licensor: outside('licensor'), people: config.dataServices.study.people, ...servicesMarket(config.dataServices, s.staff.prices), accepted: true, approved: true } };
    default: return {};
  }
}

/** What credit cover lacks while the bank has no loan of its own to tie it to: such terms cannot be signed. */
export const NO_LOAN = 'No loan to insure';
export interface ProposedTerms { readonly terms: BusinessTerms; /** Why nobody can sign them yet, whatever else bars the line: a word of `ui/businesses.json`. */ readonly lacks: string | null }

/**
 * The terms proposed for a line entered this way, this month. Null where the line has no such way. Agreements run from the
 * month of the game and prices are the day's, so they are drawn up again each month.
 */
export function proposedTerms(c: Catalog, s: GameState, p: Pick<AuthorityProfile, 'id' | 'modes'>, mode: LaunchMode): ProposedTerms | null {
  const route = p.modes.includes(mode) ? proposedRoute(c.config, p.id, mode) : null;
  if (!route) return null;
  const terms: BusinessTerms = { line: p.id, route, ...familyTerms(c, s, p.id, route) };
  return { terms, lacks: terms.agency?.loans && !terms.agency.loans.length ? NO_LOAN : null };
}

/** The least the owner of a business must put in and keep there, by its license or its registration, beside the setup, cents. */
export const leastCapital = (c: Catalog, terms: BusinessTerms): number => (terms.insurer ? c.config.insurer.license.surplus : terms.wealth?.dealer || terms.line === bankingLine ? c.config.dealer.minimum : 0);
/** What the game proposes a company's owner puts into it to form it, cents: its setup, what its license asks for and its first months' costs. Nothing for a desk of the bank's own. */
export const proposedCapital = (p: Pick<AuthorityProfile, 'id' | 'entity'>): number => (p.entity === 'bank' ? 0 : (launchTerms.capital[p.id] ?? 0));

export interface LaunchProposal extends ProposedTerms { /** Cents. */ readonly capital: number }
/** What the launch of a line opens with on the screen. */
export function launchProposal(c: Catalog, s: GameState, p: Pick<AuthorityProfile, 'id' | 'modes' | 'entity'>, mode: LaunchMode): LaunchProposal | null {
  const proposed = proposedTerms(c, s, p, mode);
  return proposed && { ...proposed, capital: proposedCapital(p) };
}
