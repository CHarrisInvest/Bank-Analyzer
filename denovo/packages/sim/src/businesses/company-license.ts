/**
 * The home state's license of an insurer or a title company as its own page shows it (Stage 35, E11): until when it runs, the
 * last filing for a new one, and whether one can be filed for now. The rule is `submitLicense`; it is asked on a copy. Reads alone.
 */
import { launchTerms, type BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { filingCents } from '../game/applications';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { licenseExpiry } from './agency';
import { submitLicense } from './agency-license';
import { profile, schedule } from './powers';
import { mostAtOnce, submitEntities } from './settle';

export interface CompanyLicense {
  readonly state: string;
  readonly expires: number;
  /** The last filing for a new one: when its answer falls due, the answer, and from when it may be filed for again after a refusal. */
  readonly filed: { readonly due: number; readonly granted: boolean | null; readonly again: number } | null;
  /** Whether a new one can be filed for now; what the order says, when it would be answered and what it costs, cents. */
  readonly open: boolean;
  readonly evidence: { readonly state: string; readonly licenses: readonly string[]; readonly expires: number };
  readonly due: number;
  readonly cost: number;
  /** Why not, where it is not open. */
  readonly why: 'valid' | 'working' | 'waiting' | 'refused' | 'busy' | 'barred' | null;
}
/** `closing`: it is winding down, taken over or through, and holds no license any more that matters. */
export function companyLicense(c: Catalog, regional: RegionalModel | null, s: GameState, b: BusinessCase, closing: boolean): CompanyLicense {
  const month = s.meta.monthIndex, last = b.relicensing?.at(-1), expires = licenseExpiry(b, month), { state: own } = c.config.titleCompany;
  const evidence = { state: b.jurisdiction, licenses: b.terms.insurer ? ['casualty'] : ['title'], expires: month + (b.terms.insurer ? launchTerms.agreementMonths : own.months + own.life) };
  const open = submitLicense(c, regional, { ...s }, { action: 'relicense', id: b.id, month, evidence: evidence as unknown as Parameters<typeof submitLicense>[3]['evidence'] });
  const again = last ? last.due + c.config.applications.reapplyMonths : 0, filing = schedule(c, profile(c, b.terms.line), b.terms, month, false).filings.find((one) => one.kind === 'license');
  const why = open ? null : closing || b.pending ? 'busy' as const : last?.granted === null ? 'waiting' as const : month < expires ? 'valid' as const : b.status !== 'suspended' ? 'working' as const : last?.granted === false && month < again ? 'refused' as const : 'barred' as const;
  return { state: b.jurisdiction, expires, filed: last ? { due: last.due, granted: last.granted, again } : null, open, evidence, due: filing?.due ?? month, cost: filingCents(c, [filing?.cost ?? 0], month)[0] ?? 0, why };
}

/** What the owner of an insurer or a title company may pay into it now, cents. */
export interface OwnerMoney {
  /** The most the board lets it pay in at once, and what it has free. */
  readonly board: number;
  readonly cash: number;
  /** What the company lacked at its last close, bills past their date or capital: while it winds down no more than that may be paid in. */
  readonly lacks: number;
  readonly winding: boolean;
  /** Orders for the group's money are signed this month already. */
  readonly busy: boolean;
  /** Why nothing may be paid in as things stand; null where something may. The game's own answer, tried on a copy. */
  readonly why: string | null;
}
export function ownerMoney(c: Catalog, regional: RegionalModel | null, s: GameState, b: BusinessCase, lacks: number): OwnerMoney {
  const { board, cash } = mostAtOnce(c, s, b), winding = b.status === 'runoff';
  const tried = submitEntities(c, regional, { ...s }, [{ action: 'capitalize', id: b.id, month: s.meta.monthIndex, amount: winding ? Math.max(1, Math.min(lacks, 100)) : 100 }]);
  return { board, cash, lacks, winding, busy: !!s.entityBooks?.pending.length, why: tried ? (tried.issues[0]?.reason ?? 'It is not open to the business as it stands.') : null };
}
