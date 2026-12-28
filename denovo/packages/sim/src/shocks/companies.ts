import { PLATFORMS, type BankConfig, type BusinessCase, type BusinessTerms, type Platform } from '@denovo/config';
import { appointments } from '../businesses/agency';
import type { GameState } from '../game/state';

/**
 * Who relies on whom (Stage 33): the providers of the bank's three platforms, and the outside company each
 * business line names in the terms it signed. Read from those terms each time, never kept. One name is one
 * company wherever it is signed.
 */
const LABELS: Readonly<Record<Platform, string>> = { core: 'Core provider 1', digital: 'Digital banking provider 1', origination: 'Loan origination provider 1' };
/** The company behind one of the bank's own platforms: by label and number, since no real one is named. */
export const platformProvider = (platform: Platform): string => LABELS[platform];
export const COUNTED = ['effective', 'suspended'];

/** An agency's carriers, while each one's appointment stands: its own, and the one that takes part of what it places. */
const carriers = (terms: BusinessTerms, month: number) => (terms.agency ? appointments(terms.agency, month).map((entry) => entry.carrier) : []);

/** The terms of a line that name an outside company, beside a partner's route, which any line may sign. */
const NAMED: Readonly<Record<string, (terms: BusinessTerms, month: number) => readonly (string | undefined)[]>> = {
  agentCards: (t) => [t.cards?.issuer],
  ownCards: (t) => [t.issuing?.processor],
  equipment: (t) => [t.lease?.vendor?.name],
  leasing: (t) => [t.lease?.vendor?.name],
  leasingCompany: (t) => [t.lease?.vendor?.name],
  brokerDealer: (t) => [t.wealth?.dealer?.clearing],
  protection: carriers,
  limitedAgency: carriers,
  agency: carriers,
  localAgency: carriers,
  securitization: (t) => [t.arranger?.trustee, t.arranger?.servicer, t.arranger?.rater],
  securitizationOffice: (t) => [t.arranger?.trustee, t.arranger?.servicer, t.arranger?.rater],
  muniDealer: (t) => [t.underwriter?.clearing],
  muniDealerCompany: (t) => [t.underwriter?.clearing],
  investmentBank: (t) => [t.underwriter?.clearing],
  communityDesk: (t) => [t.community?.source],
  cdc: (t) => [t.community?.source],
  cdcCompany: (t) => [t.community?.source],
  title: (t) => [t.titleCompany?.insurer],
  processing: (t) => [t.dataServices?.licensor],
};
/** Lines whose own month already draws the failure of the company they rely on: this draw leaves that company out for them. */
export const OWN_DRAW: Readonly<Record<string, string>> = {
  merchant: 'its processor (merchant.json, provider)',
  merchantSub: 'its processor (merchant.json, provider)',
  merchantCompany: 'its processor (merchant.json, provider)',
  baas_sponsor: 'each program it sponsors (baas.json, failure)',
  prepaid_payroll: 'each program it sponsors (baas.json, failure)',
  hsa_custodian: 'each program it sponsors (baas.json, failure)',
  customerSwaps: 'its dealer (swaps.json, dealerDefault); a partner who runs the desk is another company',
  swapOffice: 'its dealer (swaps.json, dealerDefault); a partner who runs the office is another company',
};
/** Lines that name nobody outside in any terms they may sign, and why. */
export const ON_NOBODY: Readonly<Record<string, string>> = {
  privateBanking: 'the bank’s own advisers and custody',
  ria: 'its own advisers; clients’ assets are at the bank’s own custody',
  advisory: 'its own advisers; clients’ assets are at the bank’s own custody',
  estate: 'the trust department’s own officers',
  custody: 'the trust department’s own vault',
  institutional: 'the trust department’s own officers',
  retirement: 'the trust department’s own officers',
  collective: 'the trust department’s own officers',
  mortgageOffice: 'its own team; it may sign no partner',
  servicingOffice: 'its own team; it may sign no partner',
};
/** How a line of the catalog may come to rely on an outside company. */
export function reliance(config: Pick<BankConfig, 'authority'>, line: string): 'named' | 'partner' | 'ownDraw' | 'nobody' | undefined {
  if (OWN_DRAW[line]) return 'ownDraw';
  if (NAMED[line]) return 'named';
  if (ON_NOBODY[line]) return 'nobody';
  return config.authority.profiles.find((profile) => profile.id === line)?.modes.includes('partner') ? 'partner' : undefined;
}

/** The outside companies a line's signed terms name in a month, each once; an insurer of the bank's own group is none. */
export function companiesOf(state: Pick<GameState, 'businesses'>, item: Pick<BusinessCase, 'terms'>, month: number): string[] {
  const { terms } = item;
  // Of a line for customers' swaps only the dealer is left out.
  if (OWN_DRAW[terms.line] && !terms.swap) return [];
  const own = new Set(state.businesses.cases.flatMap((other) => (other.terms.insurer ? [other.terms.insurer.company] : [])));
  const names = [terms.route.mode === 'partner' ? terms.route.counterparty : undefined, ...(NAMED[terms.line]?.(terms, month) ?? [])];
  return [...new Set(names.filter((name): name is string => !!name && !own.has(name) && name !== terms.swap?.dealer))];
}

/** The month a line's opening was paid for, or undefined for one approved, licensed or funded and not opened: it has nobody at work and nothing to stop. Its desk says so, or its place in the desk it is an add-on of. */
export function openedIn(state: Pick<GameState, 'entityBooks' | 'mortgages'>, id: number): number | undefined {
  const books = state.entityBooks;
  const desks: readonly { readonly id: number; readonly paid?: number | null }[] = [
    ...(state.mortgages ?? []),
    ...(books?.syndications ?? []),
    ...(books?.underwriters ?? []),
    ...(books?.insurers ?? []),
    ...(books?.communities ?? []),
    ...(books?.titleCompanies ?? []),
    ...(books?.dataServices ?? []),
    ...(books?.swaps ?? []),
    ...(books?.trusts ?? []),
    ...(books?.leases ?? []),
    ...(books?.sba ?? []),
    ...(books?.servicing ?? []),
    ...(books?.services?.desks.flatMap((desk) => [desk, ...(desk.modules ?? []), ...(desk.fiduciary ?? [])]) ?? []),
  ];
  return desks.find((desk) => desk.id === id)?.paid ?? undefined;
}

/** Why nothing is approved again, paid for or set up under an agreement with one of them. */
export const DEALER_FAILED = 'The swap dealer of its agreement has failed, and signs nothing more.';
/** The dealers that customers' swap lines have seen fail, by those lines' own draw: gone for good, for whoever else names them too. */
export const dealersFailed = (state: Pick<GameState, 'entityBooks'>): Set<string> => new Set((state.entityBooks?.swaps ?? []).flatMap((desk) => desk.history.at(-1)?.tape.failed ?? []));

export interface Relied {
  readonly name: string;
  /** The bank's platform it provides, or null. */
  readonly platform: Platform | null;
  /** The lines that name it, by case. */
  readonly lines: readonly number[];
}
/** Everybody the bank and its open lines rely on, as signed today: the platforms' providers first, then each company in the order it was first signed. */
export function register(state: Pick<GameState, 'businesses' | 'entityBooks' | 'mortgages'>, month: number): Relied[] {
  const relied = new Map<string, { name: string; platform: Platform | null; lines: number[] }>(PLATFORMS.map((platform) => [platformProvider(platform), { name: platformProvider(platform), platform, lines: [] }]));
  for (const item of state.businesses.cases) {
    if (!COUNTED.includes(item.status) || openedIn(state, item.id) === undefined) continue;
    for (const name of companiesOf(state, item, month)) {
      const known = relied.get(name);
      if (known) known.lines.push(item.id);
      else relied.set(name, { name, platform: null, lines: [item.id] });
    }
  }
  return [...relied.values()];
}
