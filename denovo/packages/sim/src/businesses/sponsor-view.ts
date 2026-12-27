/**
 * A sponsor bank's programs as their own page shows them (12 §4.3; Stage 35, E3): each outside company's program with its accounts,
 * its deposits and what of them is insured, how far the bank leans on one of them, the oversight they take, and what stands against
 * each order. What a program asks and how it is renewed is `partnerships`. Every figure is the desk's own record. Reads alone;
 * money in cents.
 */
import { COMPLIANCE_PROGRAMS, type BusinessCase, type kinds, type ServicePolicy } from '@denovo/config';
import { totalDeposits } from '../bank/measures';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { programBar } from './baas';
import { PROGRAM_SIGNED } from './service';
import { recent, serviceMonth, type ServiceMonth } from './service-view';

export interface SponsorMonth extends ServiceMonth {
  /** Accounts with money in them, and those used in the month. */
  readonly funded: number;
  readonly active: number;
  readonly balance: number;
  readonly uninsured: number;
  readonly brokered: number;
  readonly largest: number;
  /** What accounts paid, and what shops paid as their cards were used. */
  readonly monthly: number;
  readonly interchange: number;
  /** The outside companies' part of the fees, and what a processor keeps. */
  readonly distribution: number;
  readonly processor: number;
  readonly network: number;
  readonly fraud: number;
  /** Checks of accounts, of bids and of renewals. */
  readonly oversight: number;
  readonly search: number;
  /** Paid to the owners of the accounts. */
  readonly interest: number;
  readonly withdrawn: number;
}
export interface SponsoredProgram {
  readonly id: number;
  readonly partner: number;
  readonly kind: (typeof kinds)[number];
  readonly signed: number;
  readonly end: number;
  readonly fee: number;
  readonly share: number;
  readonly failed: boolean;
  /** Its records differ from the bank's: its money is held until they are checked. */
  readonly held: boolean;
  readonly leaving: boolean;
  readonly registered: number;
  readonly funded: number;
  readonly active: number;
  readonly balance: number;
  readonly uninsured: number;
  readonly brokered: boolean;
  /** What each owner is known to hold here besides, cents; null where nobody has looked. */
  readonly linked: number | null;
  readonly checkClosed: string | null;
  readonly endClosed: string | null;
  readonly handoverClosed: string | null;
}
export interface SponsorView {
  readonly family: 'sponsor';
  readonly id: number;
  readonly hsa: boolean;
  readonly winding: boolean;
  /** The terms every order of a service desk carries. */
  readonly policy: ServicePolicy;
  readonly maximum: number;
  /** The company that runs the accounts, where one does, and the bank's part of what is left to it. */
  readonly processor: string | null;
  readonly bankShare: number;
  readonly programs: readonly SponsoredProgram[];
  /** Why nothing can be ordered for any of them, or for one that asks; null where something may be. */
  readonly closed: string | null;
  /** All the bank's deposits, to set those of the programs beside. */
  readonly deposits: number;
  /** The two compliance programs that watch outside companies, of what the bank's size calls for; under `least` the desk takes nobody new. */
  readonly controls: { readonly bsaAml: number; readonly thirdParty: number; readonly least: number };
  /** A month, as it stands, and what of it was spent in the last one. */
  readonly search: number;
  readonly searched: number;
  readonly searchClosed: string | null;
  readonly months: readonly SponsorMonth[];
}

export function sponsorDetail(c: Catalog, s: GameState, b: BusinessCase): SponsorView | null {
  const d = s.entityBooks?.services?.desks.find((x) => x.id === b.id), { platform, route, line } = b.terms;
  if (!d || !platform) return null;
  const last = d.history.at(-1)?.program, book = last?.book, month = s.meta.monthIndex, winding = d.exit !== undefined || b.status === 'runoff', over = d.completed !== undefined;
  const strength = (program: (typeof COMPLIANCE_PROGRAMS)[number]) => Number(s.compliance.strength[COMPLIANCE_PROGRAMS.indexOf(program)]);
  const closed = over ? 'It has wound down for good.' : d.order ? PROGRAM_SIGNED : null, bar = (order: Parameters<typeof programBar>[1]) => closed ?? programBar(book, order, month, d.exit !== undefined);
  return {
    family: 'sponsor', id: b.id, hsa: line === 'hsa_custodian', winding, policy: { ...d.policy }, maximum: platform.maximum, processor: route.mode === 'partner' ? route.counterparty : null, bankShare: route.mode === 'partner' ? route.bankShare : 1,
    programs: (book?.programs ?? []).map((p) => ({
      id: p.id, partner: p.partner, kind: p.kind, signed: p.signed, end: p.end, fee: p.fee, share: p.share, failed: p.failed, held: p.held, leaving: p.leaving, registered: p.registered, funded: p.funded, active: p.active, balance: p.balance, uninsured: p.uninsured, brokered: p.brokered, linked: p.linked,
      checkClosed: bar({ action: 'verify', id: p.id, statement: p.balance, owners: p.registered, linked: p.linked ?? 0, independent: true }), endClosed: bar({ action: 'terminate', id: p.id }), handoverClosed: bar({ action: 'transfer', id: p.id, successor: 'another', consent: true }),
    })),
    closed, deposits: totalDeposits(c, s.bank.ledger.balances), controls: { bsaAml: strength('bsaAml'), thirdParty: strength('thirdParty'), least: c.config.service.compliance },
    search: d.digital ?? 0, searched: last?.input.digital ?? 0, searchClosed: winding ? 'It is winding down and looks for no new customers.' : null,
    months: recent(d).map((h): SponsorMonth => {
      const x = h.program;
      return {
        ...serviceMonth(d, h, { running: (x?.monitoring ?? 0) + (x?.network ?? 0) + (x?.fraud ?? 0) + (x?.input.digital ?? 0) }), partner: (x?.distribution ?? 0) + (x?.processor ?? 0),
        funded: x?.funded ?? 0, active: x?.active ?? 0, balance: x?.balance ?? 0, uninsured: x?.uninsured ?? 0, brokered: x?.brokered ?? 0, largest: x?.largest ?? 0, monthly: x?.fees ?? 0, interchange: x?.interchange ?? 0,
        distribution: x?.distribution ?? 0, processor: x?.processor ?? 0, network: x?.network ?? 0, fraud: x?.fraud ?? 0, oversight: x?.monitoring ?? 0, search: x?.input.digital ?? 0, interest: x?.interest ?? 0, withdrawn: x?.withdrawn ?? 0,
      };
    }),
  };
}
