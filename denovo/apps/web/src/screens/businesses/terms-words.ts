/** The terms a business works on, and its orders, in words (`ui/business-orders.json`). */
import { businessesUi, businessOrdersUi, type ControlMode } from '@denovo/config';
import type { ChangedTerm, DeskControl, DeskTerms } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import type { SelectOption } from '@denovo/ui';
import { AREA_NAMES } from '../../labels';
import { ownerOf, type Business, type BusinessesView } from './words';

const words = businessOrdersUi;
/** Months in a sentence, as the figures of the config are written in one. */
const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
export const MODE_NAMES: Record<ControlMode, string> = { manual: 'Manual', policy: 'Policy', delegated: 'Delegated' };
const options = <T extends string>(names: Partial<Record<T, string>>): SelectOption<T>[] => (Object.entries(names) as [T, string][]).map(([value, label]) => ({ value, label }));
export const MODE_OPTIONS = options(MODE_NAMES);
export const PRICE_OPTIONS = options(words.pricing);
export const POSTURE_OPTIONS = options(words.posture);

/** A term as it is read: "Policy", "Usual price", "25", "Lean". */
export function termText(what: DeskControl, value: string | number): string {
  if (what === 'growth') return Number(value).toLocaleString('en-US');
  return (what === 'mode' ? MODE_NAMES[value as ControlMode] : what === 'pricing' ? words.pricing[value as 'standard'] : words.posture[value as 'standard']) ?? '';
}
/** Who keeps a term closer than it is set: only a rule ever does. */
export const ruleText = (mode: ControlMode | null): string => (mode === 'delegated' ? 'its head' : 'a policy');
/** What a term becomes, told by what the coming month runs on: where a rule keeps another in force than the player sets, both are named. `mode`: who decides once the change is made. */
export function changeText({ what, from, to }: ChangedTerm, mode: ControlMode | null): string {
  const said = (value: string | number) => termText(what, value), name = words.terms[what];
  if (to.set !== to.runs) return `${name}: set to ${said(to.set)}. ${said(to.runs)} ${from.runs === to.runs ? 'stays' : 'is'} in force while ${ruleText(mode)} decides${from.runs === to.runs ? '' : `, in place of ${said(from.runs)}`}`;
  // Taken by hand, what was in force is the player's own from then on.
  if (from.runs === to.runs) return `${name}: ${said(to.set)} stays, and is now what you set, in place of ${said(from.set)}`;
  return `${name}: ${said(to.set)}, in place of ${said(from.runs)}`;
}
/** A term asked for that is set so already, and that a rule keeps from running so. */
export const keptText = ({ what, to }: ChangedTerm, mode: ControlMode | null): string => `${words.terms[what]}: ${termText(what, to.set)} is set already. ${termText(what, to.runs)} stays in force while ${ruleText(mode)} decides`;

/** Who decides on a business, for a list; empty where it has no terms of its own yet. */
export const decidedBy = (row: DeskTerms | undefined): string => (!row ? '' : row.mode ? MODE_NAMES[row.mode] : row.follows ? `As ${AREA_NAMES[row.follows].toLowerCase()}` : '');
/** A term in force, with what the player set beside it where a rule keeps the business closer than that. */
export function forceText(what: 'pricing' | 'growth' | 'posture', row: DeskTerms | undefined): string {
  const now = row?.inForce[what] ?? null, set = row?.set[what] ?? null;
  if (now === null) return '';
  return set === null || set === now ? termText(what, now) : `${termText(what, now)} (set: ${termText(what, set)})`;
}

const familyOf = (line: string) => businessesUi.families.find((family) => family.lines.includes(line))?.id ?? '';
const OWNERS: Record<ReturnType<typeof ownerOf>, string> = { bank: 'the bank', bank_sub: 'the bank', financial_sub: 'the bank', bhc_sub: 'the holding company', fhc_sub: 'the holding company' };
/** What follows once a business is told to close: who is still served, what its people are paid, and where its money goes. */
export function closingTexts(view: BusinessesView, business: Business): string[] {
  const { closing } = words, { line, route } = business.terms, { standing } = business, owner = ownerOf(view, line);
  const money = owner === 'bank' ? closing.money.bank : closing.money.company.replace('{owner}', OWNERS[owner]);
  // Whether the line may ever be started again is the game's own rule, and told before the order is signed.
  const parts = view.profiles.some((profile) => profile.addonOf === line), last = standing.again ? closing.again : parts ? closing.onceWith : closing.once;
  if (!standing.opened) return ['It was never set up, so nobody is served and nobody is paid off.', ...(business.entity ? [money] : []), last];
  const family = closing.families[familyOf(line)], host = view.cases.find((other) => other.id === standing.host);
  if (host) return [closing.starts, closing.part[familyOf(host.terms.line) as 'treasury'] ?? family?.serves ?? '', last];
  const people = standing.close?.people ?? 0;
  const paid = people === 0 ? (route.mode === 'partner' ? closing.people.outside : null) : closing.people[family?.people ?? 'stay'].replace('{after}', `${SMALL[standing.severance] ?? String(standing.severance)} ${standing.severance === 1 ? 'month' : 'months'}`);
  return [closing.starts, family?.serves ?? '', ...(paid ? [paid] : []), money, last].filter(Boolean);
}

/** What the engine indicates a business might fetch, wherever its family’s figures keep it: likely, and in a downturn. Cents. */
export function worthOf(business: Business): { readonly likely: number; readonly weak: number } | null {
  const look = (value: unknown, depth: number): { likely: number; weak: number } | null => {
    if (value === null || typeof value !== 'object' || Array.isArray(value) || depth > 3) return null;
    // The service desks call the likely one normal, and leasing goes by what its leases are worth.
    const { indication, normal, value: book, adverse } = value as Record<string, unknown>;
    const likely = indication ?? normal ?? book;
    if (typeof likely === 'number' && typeof adverse === 'number') return { likely, weak: adverse };
    for (const part of Object.values(value)) {
      const found = look(part, depth + 1);
      if (found) return found;
    }
    return null;
  };
  return look(business, 0);
}
export function worthText(business: Business): string {
  const worth = worthOf(business);
  return worth && worth.likely > 0 ? words.sale.worth.replace('{likely}', formatMoney(worth.likely / 100)).replace('{weak}', formatMoney(worth.weak / 100)) : words.sale.unknown;
}
