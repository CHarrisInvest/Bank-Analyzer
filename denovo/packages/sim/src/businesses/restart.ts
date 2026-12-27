/**
 * What stands against starting a stopped business again (Stage 35, corrections of parts A to D): each thing once, with the
 * month it ends by itself where it does, the company it is about, and the agreement whose renewal mends it. A read model for
 * the screens alone. Whether the restart is open is the game's own answer, tried on a copy; the reasons are read where the
 * game's own rules ask them, and where it refuses for something none of these names, its own word is given.
 */
import type { BusinessCase } from '@denovo/config';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { downFor, interrupted, stopped } from '../shocks/interrupted';
import { licenseExpiry } from './agency';
import { deskAt, owedBefore } from './companies';
import { servicesHeld } from './data-services';
import { FINDINGS, type Finding } from './findings';
import { stopsOf, undone } from './intake';
import { barMet } from './line-history';
import { AGREEMENTS, asksRestart, lockBars, merchantBar, partnerGone, submitBusiness } from './lifecycle';
import type { AgreementKind } from './partnerships';
import { agreedWith, endsIn, extendedNow } from './agreement';
import { insurersMoney } from './title-company';

export interface Stand {
  /** `other`: `why` is the game's own word for it. */
  readonly what: Finding | 'license' | 'licenseFiled' | 'supplier' | 'office' | 'incident' | 'statement' | 'gone' | 'other';
  /** The word or the sentence of the engine's it stands for. */
  readonly why: string;
  /** The first month of the game it no longer stands, where it ends by itself or has an answer due; null where the player mends it. */
  readonly until: number | null;
  /** Set on an agreement or a license that ends in the month to be played, and has not run out before it. */
  readonly due?: true;
  /** The companies that are down. */
  readonly companies: readonly string[];
  /** For an agreement that has run out: the row of Partnerships where it is renewed; null where it cannot be. */
  readonly agreement: string | null;
  /** The renewal is signed, and takes effect as the month is played. */
  readonly signed: boolean;
  /** Cents it owes, where that is what stands, and what the company holds of its own beside it. */
  readonly owed: number;
  readonly holds: number;
}
export interface Restart {
  /** Whether the order to start it again would be taken now. */
  readonly open: boolean;
  /** Everything that stands against it; nothing where it is open. */
  readonly stands: readonly Stand[];
}

/** An agreement with nobody outside, which its business makes longer on its own page. */
export const OWN = 'own';
/** The kind of agreement of each line that is renewed by an order: the row of Partnerships it is renewed in. */
const RENEWED: readonly (readonly [keyof BusinessCase['terms'], AgreementKind])[] = [
  ['merchant', 'merchantProcessor'], ['syndication', 'panel'], ['underwriter', 'clearing'], ['swap', 'swapDealer'], ['arranger', 'poolCompanies'], ['community', 'communitySource'],
];
/** Cents a company holds that are its own to spend: not the premiums it keeps for a title insurer, nor its clients' deposits. */
export function moneyOf(c: Catalog, s: GameState, id: number): number {
  const child = s.entityBooks?.children.find((x) => x.scope === id);
  return child ? Math.max(0, ledgerBalance(c, child.ledger, c.roles.cash) - insurersMoney(s.entityBooks, id) - servicesHeld(s.entityBooks, id)) : 0;
}
/** The row of an agreement the business itself makes longer: by its company, or its own page where it has none (`own`). */
const extendedAs = ({ terms: { cards, issuing, trust, wealth } }: Pick<BusinessCase, 'terms'>): AgreementKind | null =>
  cards ? 'cardIssuer' : issuing ? 'cardProcessor' : wealth?.network ? 'broker' : wealth?.dealer ? 'clearing' : trust ? 'partner' : null;
/** That row, by its key; null for a line whose agreement no order renews. */
export function agreementOf({ id, terms }: Pick<BusinessCase, 'id' | 'terms'>): string | null {
  const by = RENEWED.find(([key]) => terms[key]);
  if (endsIn({ terms }) !== undefined) return `b${String(id)}.${agreedWith({ terms }) === null ? OWN : (extendedAs({ terms }) ?? OWN)}`;
  return by ? `b${String(id)}.${by[1]}` : null;
}
/** The bars that say what is told here with its month and its remedy. */
const TOLD = new Set([
  'Processor unavailable or statement unresolved', 'NDFI agreement expired', 'ABL agreement expired', 'Warehouse agreement expired', 'respondent agreement expired', 'processor expired', 'issuer contract expired',
  'Settlement interrupted. Review before restarting.', 'Engagement expired', 'Wealth agreement expired', 'Home license missing or expired', 'Insurance license missing or expired', 'Title license missing or expired',
]);

function standsOf(c: Catalog, regional: RegionalModel | null, s: GameState, b: BusinessCase): Stand[] {
  const month = s.meta.monthIndex, { terms: t, id } = b, stands: Stand[] = [], findings = new Set(stopsOf(c, s, b));
  const add = (what: Stand['what'], why: string, more: Partial<Stand> = {}) => stands.push({ what, why, until: null, companies: [], agreement: null, signed: false, owed: 0, holds: 0, ...more });
  const desk = deskAt(s.entityBooks, id) as { readonly expires?: number; readonly pending?: { readonly renew?: object } } | undefined, service = s.entityBooks?.services?.desks.find((d) => d.id === id);
  const statement = service?.history.at(-1)?.merchant?.carry;

  // What it rests on, and whether that can be made longer.
  const agreement = agreementOf(b);
  const ends = t.merchant ? (statement?.expires ?? t.merchant.expires) : AGREEMENTS.some((key) => t[key]) && !t.insurer && !t.titleCompany ? desk?.expires : (t.ndfi ?? t.abl ?? t.warehouse ?? t.correspondent)?.expires ?? endsIn(b, month - 1);
  const signed = t.merchant ? service?.merchant?.action === 'renew' : !!desk?.pending?.renew || extendedNow(b, month) !== null;
  if (findings.has('expired') || (ends !== undefined && ends <= month && !(t.community && signed))) add('expired', FINDINGS.expired, { agreement, signed, ...(ends === month ? { due: true } : {}) });
  if (t.agency || t.insurer || t.titleCompany) {
    const filed = b.relicensing?.at(-1);
    if (licenseExpiry(b, month) <= month) add(filed?.granted === null ? 'licenseFiled' : 'license', 'Its license has run out.', { until: filed?.granted === null ? filed.due : null, ...(licenseExpiry(b, month) === month ? { due: true } : {}) });
  }
  // What it relies on, and what happened to it.
  const down = downFor(s, id), suppliers = (s.shocks?.suppliers ?? []).filter((row) => down.includes(row.name) && month < row.until), offices = (s.shocks?.headOffice ?? []).filter((row) => row.month < month && month < row.until);
  if (down.length) add('supplier', FINDINGS.interrupted, { companies: down, until: Math.max(...suppliers.map((row) => row.until)) });
  if (offices.length) add('office', FINDINGS.interrupted, { until: Math.max(...offices.map((row) => row.until)) });
  if (interrupted(s, id) && !stopped(s, id) && (asksRestart(b) || t.insurer || t.titleCompany)) add('incident', FINDINGS.interrupted, { until: month + 1 });
  if (partnerGone(s, b)) add('gone', 'The outside company has left it.');
  if (t.merchant && merchantBar(s, b, month) && statement?.held) add('statement', 'The card processor’s last statement is held.');
  // What its own rules found at the last close.
  for (const what of findings) if (what !== 'expired' && what !== 'interrupted') add(what, FINDINGS[what], what === 'unpaid' ? { owed: owedBefore(s, id, month), holds: moneyOf(c, s, id) } : {});
  // What bars it as it would a launch: its owner's standing, its own capital, the bank's programs.
  for (const why of new Set(lockBars(c, regional, s, b, 'restart'))) if (!TOLD.has(why)) add('other', barMet(c, s, b, why));
  return stands;
}

/** Null for a business that is not stopped. */
export function restartOf(c: Catalog, regional: RegionalModel | null, s: GameState, b: BusinessCase): Restart | null {
  if (b.status !== 'suspended') return null;
  const copy = { ...s }, refused = submitBusiness(c, regional, copy, { action: 'restart', month: s.meta.monthIndex, id: b.id });
  if (!refused && !undone(c, copy)) return { open: true, stands: [] };
  const stands = standsOf(c, regional, s, b), why = refused?.issues[0]?.reason ?? HOST_GOING;
  // The board, an order signed beside it, or whatever else none of the above names.
  return { open: false, stands: stands.length ? stands : [{ what: 'other', why, until: null, companies: [], agreement: null, signed: false, owed: 0, holds: 0 }] };
}
const HOST_GOING = 'The business it is part of has an order of its own signed this month.';
