/**
 * What signing an order replaces, kept until its month is locked, so that the order can be withdrawn.
 *
 * Most orders are kept whole beside what they will change. A few replace what stands as they are signed: the terms of a
 * service desk, the terms a treasury desk's clients have, the date of a desk's last change, an office's contract for safe
 * boxes and a price asked for a business. What they replace is kept as a row of `state.changes`, the list of the month
 * just played, which every lock makes anew: the row is saved with the game, never reaches a month, and is no change of any
 * month. Whoever reads the list for what a month changed reads `monthChanges`.
 */
import { boxTerms, brokeragePolicy, businessBookSchema, issuePolicy, servicePolicy, treasuryTerms, type BusinessCase, type ControlMode } from '@denovo/config';
import { z } from 'zod';
import type { DecisionPatch } from './decisions';
import type { ChangeEntry, GameState } from './state';
import { differ, laid, pick } from '../businesses/own-terms';
import { boxTermsByHand, seenSigned, serviceHanded, signedTerms, termsByHand, unsigned } from '../businesses/who-decides';
import type { Desk } from '../businesses/service';

/** How the control of a kept row begins; the rest is what it is of, and its number. */
const KEPT = 'kept.';
const isKept = (entry: ChangeEntry) => entry.control.startsWith(KEPT);
/** What the month just played changed: the list without what is kept for the orders signed since. */
export const monthChanges = (s: Pick<GameState, 'changes'>): readonly ChangeEntry[] => (s.changes.some(isKept) ? s.changes.filter((entry) => !isKept(entry)) : s.changes);

/** What an order for a service desk may set: its terms, and the orders for its files and clients, which stand on it only until the lock. */
export const SERVICE_FIELDS = ['policy', 'brokerage', 'issuing', 'digital', 'merchant', 'order', 'ndfiOrders', 'ablOrders', 'warehouseOrders', 'instructions', 'delivery', 'recovery', 'ownership'] as const;
type Boxes = NonNullable<NonNullable<GameState['entityBooks']>['boxes']>;

/** By what was replaced. A field that was not there is left out, and so is what an office without boxes, or a business without a price, had. */
const count = z.int().nonnegative();
const SHAPES = {
  /** `said`: the terms an order of the month names at the very figure they stood at, where a rule had decided on them (`who-decides.ts`). The others are seen by what they were. */
  service: z.strictObject({ policy: servicePolicy, brokerage: brokeragePolicy.optional(), issuing: issuePolicy.optional(), digital: count.optional(), said: z.array(z.string()).min(1).optional() }),
  desk: z.strictObject({ terms: treasuryTerms.optional(), changed: count.optional(), said: z.array(z.string()).min(1).optional() }),
  /** `place`: where the contract stood in the list as the month opened. A new one goes to the end. */
  boxes: z.strictObject({ contract: z.strictObject({ terms: boxTerms, changed: count, place: count }).optional(), said: z.literal(true).optional() }),
  offer: z.strictObject({ offer: businessBookSchema.shape.cases.element.shape.offer }),
} as const;
type Kind = keyof typeof SHAPES;
interface Kept {
  readonly service: Pick<Desk, 'policy' | 'brokerage' | 'issuing' | 'digital'> & { readonly said?: readonly string[] };
  readonly desk: Pick<Desk, 'terms' | 'changed'> & { readonly said?: readonly string[] };
  readonly boxes: { readonly contract?: Pick<Boxes[number], 'terms' | 'changed'> & { readonly place: number }; readonly said?: true };
  readonly offer: Pick<BusinessCase, 'offer'>;
}
const controlOf = (kind: Kind, id: number) => `${KEPT}${kind}.${id}`;
/** What an order signed this month replaced, or undefined where none was signed, or it was signed by a build that kept nothing. */
export function keptOf<K extends Kind>(s: Pick<GameState, 'changes'>, kind: K, id: number): Kept[K] | undefined {
  const row = s.changes.find((entry) => entry.control === controlOf(kind, id));
  return row && (JSON.parse(String(row.to)) as Kept[K]);
}
export function dropKept(s: GameState, kind: Kind, id: number) {
  s.changes = s.changes.filter((entry) => entry.control !== controlOf(kind, id));
}
const fields = <T extends object, K extends keyof T>(from: T, keys: readonly K[]) => Object.fromEntries(keys.filter((k) => from[k] !== undefined).map((k) => [k, from[k]])) as Pick<T, K>;
const desksOf = (s: GameState) => s.entityBooks?.services?.desks ?? [];

/** The offices' contracts as the month opened: those signed since back in their places, or gone. */
function boxesAtOpening(s: GameState): Boxes {
  const all = s.entityBooks?.boxes ?? [], signed = all.filter((b) => b.changed === s.meta.monthIndex), list = all.filter((b) => !signed.includes(b));
  const back = signed.flatMap((b) => { const { contract } = keptOf(s, 'boxes', b.terms.office) ?? {}; return contract ? [{ ...b, terms: contract.terms, changed: contract.changed, place: contract.place }] : []; });
  for (const { place, ...b } of back.sort((a, b) => a.place - b.place)) list.splice(place, 0, b);
  return list;
}
/** An office's contract taken back: to its place in the list, before those signed this month, or away. */
export function boxesWithout(s: GameState, office: number): Boxes {
  const signed = (s.entityBooks?.boxes ?? []).filter((b) => b.changed === s.meta.monthIndex && b.terms.office !== office), left = new Set(signed.map((b) => b.terms.office));
  return [...boxesAtOpening(s).filter((b) => !left.has(b.terms.office)), ...signed];
}

/**
 * Keeps what a patch the bank has taken replaced: the first of the month alone, as it stood in `before`. Whoever comes to
 * decide on staffing by the same patch or a later one changes what is kept as he changes what stands (26 §1), as if
 * nothing had been signed. A term the order says as it was shown is not named by it, and stands as it did beside what is
 * in force.
 */
export function keep(before: GameState, after: GameState, patch: DecisionPatch) {
  const rows = [...after.changes], month = after.meta.monthIndex, opening = [...rows];
  const add = <K extends Kind>(kind: K, id: number, value: Kept[K]) => {
    if (keptOf(after, kind, id) === undefined) rows.push({ month, area: 'corporate', mode: 'manual', kind: 'action', control: controlOf(kind, id), to: JSON.stringify(value), unit: 'text' });
  };
  for (const { id } of patch.service?.lines ?? []) { const d = desksOf(before).find((x) => x.id === id); if (d) add('service', id, fields(d, ['policy', 'brokerage', 'issuing', 'digital'])); }
  if (patch.treasury?.action === 'boxes') {
    const { office } = patch.treasury.terms, list = boxesAtOpening(before), place = list.findIndex((b) => b.terms.office === office), was = list[place];
    add('boxes', office, was ? { contract: { terms: was.terms, changed: was.changed, place } } : {});
  } else {
    const order = patch.treasury ?? patch.cardTransfer ?? patch.agencyTransfer ?? patch.trustTransfer ?? patch.wealthTransfer, d = order && desksOf(before).find((x) => x.id === order.id);
    if (d) add('desk', d.id, fields(d, ['terms', 'changed']));
  }
  if (patch.business?.action === 'offer') { const { id } = patch.business, b = before.businesses.cases.find((x) => x.id === id); if (b) add('offer', id, fields(b, ['offer'])); }
  const handed = patch.style !== undefined || patch.modes?.staffing !== undefined;
  if (rows.length !== opening.length || rows.some((row, i) => row !== opening[i]) || (handed && rows.some(isKept))) after.changes = handed ? rows.map((row) => handOver(after, row)) : rows;
  const ids = new Set([...(patch.service?.lines ?? []).map((line) => line.id), ...(patch.treasury?.action === 'terms' ? [patch.treasury.id] : []), ...(handed ? desksOf(after).map((d) => d.id) : [])]);
  for (const id of ids) names(before, after, patch, id);
  if (patch.treasury?.action === 'boxes') namesRent(before, after, patch.treasury.terms);
}
/** Writes beside what was replaced which terms are named without being seen by it. */
const say = (s: GameState, control: string, said: true | readonly string[] | undefined) => {
  s.changes = s.changes.map((row) => {
    if (row.control !== control) return row;
    const kept = Object.entries(JSON.parse(String(row.to)) as object).filter(([k]) => k !== 'said');
    return { ...row, to: JSON.stringify({ ...Object.fromEntries(kept), ...(said ? { said } : {}) }) };
  });
};
/** Of what an order says, what it names: whatever differs from what it was shown. One that differs in nothing repeats all it says of its clients, and means it. */
const named = (shown: object | undefined, asked: object) => { const keys = differ(shown ?? {}, asked); return keys.length ? keys : differ({}, asked); };
/** What the orders of a service desk name, once `patch` is signed: the rest of it goes back to what the desk had, and what cannot be seen by what it was is written beside that. */
function names(before: GameState, after: GameState, patch: DecisionPatch, id: number) {
  const was = desksOf(before).find((x) => x.id === id), line = patch.service?.lines.find((x) => x.id === id), last = was?.history.at(-1);
  if (!was) return;
  const all = new Set(signedTerms(before, was)), shown = { ...was, ...termsByHand(before, was) };
  const policy = line ? differ(serviceHanded(before, was, line.policy.mode), line.policy) : [];
  for (const k of policy) all.add('policy.' + k);
  const asked = { issuing: line?.issuing, brokerage: line?.brokerage, terms: patch.treasury?.action === 'terms' && patch.treasury.id === id ? patch.treasury.terms : undefined }, back: Partial<Desk> = {};
  for (const k of ['issuing', 'brokerage', 'terms'] as const) {
    const terms = asked[k], had = was[k];
    if (!terms) continue;
    const keys = policy.length && k !== 'terms' ? differ(shown[k] ?? {}, terms) : named(shown[k], terms);
    // Without sweeps there is no share of them.
    if (k === 'terms' && asked.terms?.sweep === 'none') keys.push('fraction');
    for (const key of keys) all.add(`${k}.${key}`);
    const left = had && pick(had, Object.keys(terms).filter((key) => !keys.includes(key)));
    if (left && differ(terms, laid(terms, left)).length) Object.assign(back, { [k]: laid(terms, left) });
  }
  const books = after.entityBooks, { services } = books ?? {};
  if (books && services && Object.keys(back).length) after.entityBooks = { ...books, services: { ...services, desks: services.desks.map((d) => (d.id === id ? { ...d, ...back } : d)) } };
  const now = desksOf(after).find((x) => x.id === id);
  // What no rule had decided is the player's as it stands, named or not.
  if (!now || !last || (!was.own && last.policy.mode === 'manual')) return;
  const seen = seenSigned(after, now), said = [...all].filter((k) => !seen.includes(k));
  for (const kind of ['service', 'desk'] as const) { const own = said.filter((k) => k.startsWith('terms.') === (kind === 'desk')); say(after, controlOf(kind, id), own.length ? own : undefined); }
}
/** The same of an office's boxes, whose rent alone a rule holds. Given to a rule by their own order, they have the rent it says: their page shows no other. */
function namesRent(before: GameState, after: GameState, terms: Boxes[number]['terms']) {
  const was = before.entityBooks?.boxes?.find((b) => b.terms.office === terms.office), shown = was && boxTermsByHand(before, { ...was, terms: { ...was.terms, mode: terms.mode } }), books = after.entityBooks;
  if (!was || !shown || !books?.boxes) return;
  const keys = named({ ...shown, office: 0 }, { ...terms, office: 0 });
  if (!keys.includes('rent')) after.entityBooks = { ...books, boxes: books.boxes.map((b) => (b.terms.office === terms.office ? { ...b, terms: { ...b.terms, rent: was.terms.rent } } : b)) };
  else if (terms.rent === was.terms.rent && (was.own !== undefined || was.terms.mode !== 'manual' || shown.rent !== was.terms.rent)) say(after, controlOf('boxes', terms.office), true);
}
function handOver(s: GameState, row: ChangeEntry): ChangeEntry {
  const [, kind, id] = row.control.split('.'), mode: ControlMode = s.settings.modes.staffing, to = (value: object): ChangeEntry => ({ ...row, to: JSON.stringify(value) });
  if (!isKept(row)) return row;
  if (kind === 'service') {
    const kept = JSON.parse(String(row.to)) as Kept['service'], d = desksOf(s).find((x) => x.id === Number(id));
    return d ? to({ ...kept, policy: kept.policy.mode === mode ? kept.policy : unsigned(s, { ...d, policy: kept.policy }, mode) }) : row;
  }
  if (kind === 'boxes') {
    const kept = JSON.parse(String(row.to)) as Kept['boxes'];
    return kept.contract ? to({ ...kept, contract: { ...kept.contract, terms: { ...kept.contract.terms, mode } } }) : row;
  }
  return row;
}

/** What is wrong with the rows a save holds, or null: each once, of this month, of something the bank has, and in the shape its order would have left. */
export function keptProblem(s: GameState): string | null {
  const wrong = 'the save does not hold what its signed orders replaced', seen = new Set<string>();
  for (const row of s.changes.filter(isKept)) {
    const [, kind = '', id = ''] = row.control.split('.'), number = Number(id);
    if (!Object.hasOwn(SHAPES, kind) || seen.has(row.control) || row.control !== controlOf(kind as Kind, number) || row.month !== s.meta.monthIndex || typeof row.to !== 'string') return wrong;
    seen.add(row.control);
    let value: unknown;
    try { value = JSON.parse(row.to); } catch { return wrong; }
    if (!SHAPES[kind as Kind].safeParse(value).success) return wrong;
    const of = { service: () => desksOf(s).some((d) => d.id === number), desk: () => desksOf(s).some((d) => d.id === number && d.changed === s.meta.monthIndex), offer: () => s.businesses.cases.some((b) => b.id === number && b.offer?.month === s.meta.monthIndex), boxes: () => !!s.entityBooks?.boxes?.some((b) => b.terms.office === number && b.changed === s.meta.monthIndex) }[kind as Kind];
    if (!of()) return wrong;
  }
  return null;
}
