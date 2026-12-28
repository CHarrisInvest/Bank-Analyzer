/**
 * Withdrawing an order signed this month and not yet played. The bank is then as if the order had never been signed: the
 * same state, to the bit, as a game in which it was not, with every other order of the month kept.
 *
 * What was signed this month is read from the state alone, by the date each order carries, so that a game saved between
 * the signing and the withdrawal and opened again gives the same answer.
 *
 * Most orders are instructions for the month, kept beside what they will change until the month is locked. Taking one
 * back is taking it out, with the board's minute of it. A few replace what stands as they are signed: that is kept until
 * the lock (`game/kept.ts`) and put back. An order of a game saved by a build that kept nothing stands, and `why` says so.
 */
import type { AllocationOrder, BusinessCase, BusinessCommand, ControlMode, EntityOrder, ServiceEdits } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { DecisionPatch } from '../game/decisions';
import { boxesWithout, dropKept, keptOf, SERVICE_FIELDS } from '../game/kept';
import type { GameState } from '../game/state';
import type { Proposal } from '../governance/consent';
import { agreedWith, extendedNow } from './agreement';
import { terms as licenseTerms } from './agency-license';
import { proposal } from './lifecycle';
import type { Desk } from './service';
import { fundingProposal } from './settle';
import { boxTermsByHand, handed, LINES, termsByHand, unsigned } from './who-decides';

/** The desks that keep a month's order whole, in `pending`, until the month is locked: by the order's key, where they are. */
const BOOKS = {
  syndications: 'syndications', underwriting: 'underwriters', insurer: 'insurers', community: 'communities', titleCompany: 'titleCompanies',
  dataServices: 'dataServices', swaps: 'swaps', securitization: 'trusts', lease: 'leases', sba: 'sba', servicing: 'servicing',
} as const;
type DeskKey = keyof typeof BOOKS;
type HandoffKey = 'treasury' | 'cardTransfer' | 'agencyTransfer' | 'trustTransfer' | 'wealthTransfer';

/** Names one signed order: the key it was signed under, what it does, and whose it is (a business's number, an office's for its boxes, 0 for the whole group). */
export interface OrderRef {
  readonly key: DeskKey | HandoffKey | 'mortgage' | 'allocation' | 'service' | 'entityOrders' | 'business';
  readonly action: string;
  readonly id: number;
}
export interface SignedOrder extends OrderRef {
  /** The line of business it is of; null for the group's way of sharing overhead and an office's boxes. */
  readonly line: string | null;
  /** The order as it was signed: for the service desks, with the terms as they stand now. */
  readonly patch: DecisionPatch;
  /** Why it cannot be withdrawn, whatever stands beside it; null where it can. */
  readonly why: string | null;
  /** For a desk with a mode of its own: who decides on it with the order, where that changes, and whether any other of its terms does. */
  readonly terms?: { readonly mode: ControlMode | null; readonly changed: boolean };
}
type Entry = SignedOrder & { /** Takes the order out of a copy of the game. */ readonly undo: ((s: GameState) => void) | null };

const LOST_RECORD = 'The bank’s record of what came before it is not complete, so it cannot be put back.';

type Books = NonNullable<GameState['entityBooks']>;
type Minute = GameState['governance']['minutes'][number];
const without = <T extends object>(o: T, ...keys: string[]): T => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))) as T;
/** A record with these fields as they were kept: in their places, and gone where there was none. */
const put = <T extends object>(o: T, kept: object, keys: readonly string[]): T => ({ ...without(o, ...keys.filter((k) => !(k in kept))), ...kept });
const desksOf = (s: GameState) => s.entityBooks?.services?.desks ?? [];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isEntity = (m: Minute) => ['business', 'fhcActivity', 'acquisition'].includes(m.proposal.kind) && m.proposal.terms.includes('"entityOrder":');

/** Takes the board's minute of an order of this month out of the record. */
function forget(s: GameState, p: Proposal) {
  const at = s.governance.minutes.findLastIndex((m) => m.month === s.meta.monthIndex && m.accepted && !m.withdrawn && m.effective === null && same(m.proposal, p));
  if (at < 0) throw Error('Missing board minute of a signed order');
  s.governance = { ...s.governance, minutes: s.governance.minutes.filter((_, i) => i !== at) };
}
const editCase = (s: GameState, id: number, f: (b: BusinessCase) => BusinessCase) => {
  s.businesses = { ...s.businesses, cases: s.businesses.cases.map((b) => (b.id === id ? f(b) : b)) };
};
const editDesk = (s: GameState, id: number, f: (d: Desk) => Desk) => {
  const books = s.entityBooks, services = books?.services;
  if (services) s.entityBooks = { ...books, services: { ...services, desks: services.desks.map((d) => (d.id === id ? f(d) : d)) } };
};
function businessOrders(c: Catalog, s: GameState): Entry[] {
  const month = s.meta.monthIndex, out: Entry[] = [], { cases } = s.businesses;
  const add = (b: BusinessCase, command: BusinessCommand, undo: Entry['undo'], why: string | null = null) =>
    out.push({ key: 'business', action: command.action, id: b.id, line: b.terms.line, patch: { business: command }, undo, why });
  for (const b of cases) {
    const { id, terms, converts } = b, made = cases.find((x) => x.converts === id && x.signed === month && x.status === 'queued');
    if (b.offer?.month === month) {
      const { share, askingCents } = b.offer, kept = keptOf(s, 'offer', id);
      add(b, { action: 'offer', month, id, share, askingCents }, kept ? (x) => {
        editCase(x, id, (y) => put(y, kept, ['offer']));
        dropKept(x, 'offer', id);
      } : null, kept ? null : LOST_RECORD);
    }
    const filing = b.relicensing?.at(-1);
    if (filing?.filed === month)
      add(b, { action: 'relicense', month, id, evidence: filing.evidence }, (x) => {
        forget(x, licenseTerms(c, b, filing));
        editCase(x, id, (y) => { const rest = (y.relicensing ?? []).slice(0, -1); return rest.length ? { ...y, relicensing: rest as typeof y.relicensing } : without(y, 'relicensing'); });
      });
    const longer = extendedNow(b, month);
    if (longer !== null)
      add(b, { action: 'extend', month, id, company: agreedWith(b), expires: longer, accepted: true }, (x) => {
        editCase(x, id, (y) => { const rest = (y.renewals ?? []).slice(0, -1); return rest.length ? { ...y, renewals: rest as typeof y.renewals } : without(y, 'renewals'); });
      });
    if (b.status === 'queued' && b.signed === month) {
      const undo = (x: GameState) => {
        forget(x, proposal(c, b));
        const book = x.businesses;
        x.businesses = { ...book, next: book.next - 1, cases: book.cases.filter((y) => y.id !== id).map((y) => (y.id === converts ? { ...y, pending: null } : y)) };
      };
      const { route } = terms;
      if (converts !== undefined && !terms.merchant?.upgradeFrom && route.mode === 'partner')
        add(b, {
          action: 'convert', month, id: converts, counterparty: route.counterparty, bankShare: route.bankShare, setupCents: route.setupCents,
          ...(terms.merchant ? { merchant: terms.merchant } : {}), ...(terms.lease?.vendor ? { vendor: terms.lease.vendor } : {}), ...(terms.wealth ? { wealth: terms.wealth } : {}),
        }, undo);
      else add(b, { action: 'launch', month, id, terms }, undo);
    }
    // The close of a desk that is handed to a partner, or raised to the next step, is part of that order.
    if (!b.pending || (made && b.pending === 'runoff')) continue;
    const action = b.pending;
    if (action === 'cancel' || action === 'runoff') add(b, { action, month, id }, (x) => editCase(x, id, (y) => ({ ...y, pending: null })));
    else {
      const now = proposal(c, b), prior = s.governance.minutes.findLast((m) => m.month < month && m.accepted && !m.withdrawn && m.proposal.kind === now.kind && m.proposal.terms === now.terms);
      add(b, { action, month, id }, prior ? (x) => {
        forget(x, now);
        editCase(x, id, (y) => ({ ...y, pending: null, consent: prior.month, vote: !!prior.proposal.shareholderVote }));
      } : null, prior ? null : LOST_RECORD);
    }
  }
  return out;
}

/** A box contract opened this month for an office that had none. */
const opened = (s: GameState, b: NonNullable<Books['boxes']>[number]) => b.changed === s.meta.monthIndex && !b.history.length;
/** The group's books with orders taken out: gone again where only this month's orders made them, and laid out as they were. */
function settleBooks(s: GameState) {
  const books = s.entityBooks;
  if (!books) return;
  const { boxes, pending, children, ...rest } = books, month = s.meta.monthIndex;
  const born = !children.length && !Object.keys(rest).length && !boxes?.some((b) => !opened(s, b)) && !s.governance.minutes.some((m) => m.month < month && m.accepted && isEntity(m));
  if (!born || boxes?.length) return;
  if (pending.length) s.entityBooks = { pending, children };
  else delete s.entityBooks;
}
function entityOrders(c: Catalog, s: GameState): Entry[] {
  return (s.entityBooks?.pending ?? []).map((o: EntityOrder) => {
    const b = s.businesses.cases.find((x) => x.id === o.id);
    if (!b) throw Error('Missing business of a signed order');
    return {
      key: 'entityOrders', action: o.action, id: o.id, line: b.terms.line, patch: { entityOrders: [o] }, why: null,
      undo: (x) => {
        forget(x, fundingProposal(c, b, o));
        if (x.entityBooks) x.entityBooks = { ...x.entityBooks, pending: x.entityBooks.pending.filter((y) => y.id !== o.id) };
        settleBooks(x);
      },
    };
  });
}

/** The same of a company's desk, whose order may name a policy or not. */
function ownTerms(c: Catalog, s: GameState, book: string, d: object): Pick<SignedOrder, 'terms'> {
  const kind = LINES.find((line) => line === book), desk = d as Parameters<typeof handed>[3], asked = desk.pending?.policy;
  return kind && asked ? { terms: termsAsked(desk.policy, asked, (mode) => handed(c, s, kind, desk, mode)) } : {};
}
type Policy = { readonly mode: ControlMode };
const plainOf = (policy: object) => JSON.stringify(Object.fromEntries(Object.entries(policy).filter(([, value]) => value !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))));
/** What an order changes in a desk's terms. Given to another to decide, it goes on with what is in force (26 §1): that is no other change. */
function termsAsked(prior: Policy, asked: Policy, handedOver: (mode: ControlMode) => Policy): NonNullable<SignedOrder['terms']> {
  const mode = asked.mode === prior.mode ? null : asked.mode, now = plainOf(asked);
  return { mode, changed: mode === null ? now !== plainOf(prior) : now !== plainOf({ ...prior, mode }) && now !== plainOf(handedOver(mode)) };
}
function deskOrders(c: Catalog, s: GameState): Entry[] {
  const month = s.meta.monthIndex, line = (id: number) => s.businesses.cases.find((b) => b.id === id)?.terms.line ?? null;
  type Row = { id: number; pending?: { month: number } | undefined };
  const drop = <T extends Row>(rows: readonly T[], id: number) => rows.map((d) => (d.id === id ? without(d, 'pending') : d));
  const found = (rows: readonly Row[] | undefined) => (rows ?? []).filter((d) => d.pending?.month === month);
  return [
    ...found(s.mortgages).map((d): Entry => ({
      key: 'mortgage', action: 'order', id: d.id, line: line(d.id), patch: { mortgage: d.pending } as DecisionPatch, why: null,
      undo: (x) => { if (x.mortgages) x.mortgages = drop(x.mortgages, d.id); },
    })),
    ...(Object.keys(BOOKS) as DeskKey[]).flatMap((key) =>
      found(s.entityBooks?.[BOOKS[key]]).map((d): Entry => ({
        key, action: 'order', id: d.id, line: line(d.id), patch: { [key]: d.pending }, why: null, ...ownTerms(c, s, BOOKS[key], d),
        undo: (x) => { const at = BOOKS[key], rows = x.entityBooks?.[at]; if (x.entityBooks && rows) x.entityBooks = { ...x.entityBooks, [at]: drop(rows as readonly Row[], d.id) }; },
      })),
    ),
    ...(s.management.pending ? [{
      key: 'allocation', action: 'order', id: 0, line: null, patch: { allocation: s.management.pending as AllocationOrder }, why: null,
      undo: (x: GameState) => { x.management = { ...x.management, pending: null }; },
    } satisfies Entry] : []),
  ];
}

/** Orders for the files and clients of a service desk: each stands on it from the signing to the lock, and never longer. */
const DATED = { merchant: 'merchant', order: 'program', ndfiOrders: 'ndfi', ablOrders: 'abl', warehouseOrders: 'warehouse', instructions: 'interbank', delivery: 'delivery', recovery: 'receipt', ownership: 'linkedDeposits' } as const;
function serviceOrders(s: GameState): Entry[] {
  return desksOf(s).flatMap((d): Entry[] => {
    const kept = keptOf(s, 'service', d.id), dated = (Object.keys(DATED) as (keyof typeof DATED)[]).filter((k) => d[k] !== undefined);
    if (!kept && !dated.length) return [];
    // Taken back by hand this month, it has the terms that were in force where the order says no others.
    const { policy, brokerage, issuing, digital } = { ...d, ...termsByHand(s, d) }, value = (k: keyof typeof DATED) => (k === 'delivery' ? d.delivery?.order : k === 'ownership' ? d.ownership?.existing : d[k]);
    const row = {
      id: d.id, policy, ...Object.fromEntries(dated.map((k) => [DATED[k], value(k)])),
      ...(brokerage ? { brokerage } : {}), ...(issuing ? { issuing } : {}), ...(digital !== undefined ? { digital } : {}),
    } as ServiceEdits['lines'][number];
    return [{
      key: 'service', action: 'order', id: d.id, line: s.businesses.cases.find((b) => b.id === d.id)?.terms.line ?? null, patch: { service: { month: s.meta.monthIndex, lines: [row] } }, why: kept ? null : LOST_RECORD,
      ...(kept ? { terms: termsAsked(kept.policy, policy, (mode) => unsigned(s, { ...d, policy: kept.policy }, mode)) } : {}),
      undo: kept ? (x) => {
        editDesk(x, d.id, (y) => put(y, without(kept, 'said'), SERVICE_FIELDS));
        dropKept(x, 'service', d.id);
      } : null,
    }];
  });
}

function treasuryOrders(s: GameState): Entry[] {
  const month = s.meta.monthIndex;
  const boxes = (s.entityBooks?.boxes ?? []).filter((b) => b.changed === month).map((b): Entry => {
    const terms = boxTermsByHand(s, b);
    const kept = keptOf(s, 'boxes', terms.office);
    return {
      key: 'treasury', action: 'boxes', id: terms.office, line: null, patch: { treasury: { action: 'boxes', month, terms } }, why: kept ? null : LOST_RECORD,
      undo: kept ? (x) => {
        const books = x.entityBooks, left = boxesWithout(x, terms.office);
        if (!books) return;
        dropKept(x, 'boxes', terms.office);
        // The first contract put the list there, and laid the books' own two lists before the rest.
        x.entityBooks = left.length ? { ...books, boxes: left } : Object.assign({ pending: books.pending, children: books.children }, without(books, 'boxes', 'pending', 'children'));
        settleBooks(x);
      } : null,
    };
  });
  const desks = desksOf(s).filter((d) => d.changed === month).map((d): Entry => {
    const line = s.businesses.cases.find((x) => x.id === d.id)?.terms.line ?? null, { transfer, release, terms } = { ...d, ...termsByHand(s, d) }, kept = keptOf(s, 'desk', d.id);
    const key: HandoffKey = release ? (d.pool === 'insurance' ? 'agencyTransfer' : d.fiduciary ? 'trustTransfer' : 'wealthTransfer') : d.pool === 'cards' ? 'cardTransfer' : 'treasury';
    return {
      key, action: transfer ? 'transfer' : 'terms', id: d.id, line, why: kept ? null : LOST_RECORD,
      patch: { [key]: release ?? transfer ?? { action: 'terms', month, id: d.id, terms } },
      undo: kept ? (x) => {
        editDesk(x, d.id, (y) => put(y, without(kept, 'said'), ['terms', 'changed', 'transfer', 'release']));
        dropKept(x, 'desk', d.id);
      } : null,
    };
  });
  return [...boxes, ...desks];
}

/** Every order signed for the month about to be played, by the desk, the business or the company it is for. The state does not hold the order they were signed in. */
function entries(c: Catalog, s: GameState): Entry[] {
  return [...deskOrders(c, s), ...serviceOrders(s), ...treasuryOrders(s), ...businessOrders(c, s), ...entityOrders(c, s)];
}
const proposes = (e: OrderRef) => e.key === 'business' && (e.action === 'launch' || e.action === 'convert');
const isRef = (a: OrderRef) => (b: OrderRef) => a.key === b.key && a.action === b.action && a.id === b.id;
/** What is shown of an order: its reference, its line, what was signed, and why it cannot be withdrawn if it cannot. */
export const signedOrders = (c: Catalog, s: GameState): SignedOrder[] => entries(c, s).map(({ undo: _, ...order }) => order);

export interface Withdrawal {
  /** Why it was refused; null where the order was taken back. */
  readonly why: string | null;
  /** The order that stands on it, to be withdrawn first, where one does. */
  readonly first?: SignedOrder;
}
/** What the engine lends the reckoning: how a patch is signed on a copy, whether the month's orders hold together as they stand, and whether the game is whole. */
export interface Signing {
  sign(s: GameState, patch: DecisionPatch): boolean;
  holds(s: GameState): boolean;
  /** Whether a save of the game would be opened: its own checks, without the file. */
  opens(s: GameState): boolean;
}
const NOT_SIGNED = 'No such order is signed for the month about to be played. What has been played cannot be withdrawn.';
const STANDS_ON_IT = 'Another order signed this month stands on it. Withdraw that one first.';
/** Told without a name: that something stands on it is not shown, nor that nothing does. */
const NOT_SHOWN = 'It cannot be shown that the other orders of the month would stand without it, so it stands too.';

/** An order that closes a desk (one that hands it on or raises it does), or withdraws a proposal, closes the way to others and opens it to none: they are signed last. The group's money goes in one batch, just before them. */
const closes = ({ patch: { business: b } }: Entry) => !!b && (['runoff', 'cancel', 'convert'].includes(b.action) || (b.action === 'launch' && b.terms.merchant?.upgradeFrom !== undefined));
const rank = (e: Entry) => (e.key === 'entityOrders' ? 1 : closes(e) ? 2 : 0);
/**
 * Whether the bank, with none of the month's orders signed, would take these in some order of signing and come to stand as
 * in `target`; else the one it would not take, or would make something else of. The state does not hold the order they were
 * signed in, so the bank is asked: each time the first of those left that it takes is signed, those that close the way to
 * others last. Where that does not end as `target`, nothing is shown.
 */
function reach(bare: GameState, orders: readonly Entry[], target: GameState, sign: Signing['sign']): Entry | null {
  const money = orders.filter((e) => e.key === 'entityOrders'), [batch] = money, s = { ...bare };
  const line = [...orders.filter((e) => e.key !== 'entityOrders'), ...(batch ? [{ ...batch, patch: { entityOrders: money.flatMap((e) => e.patch.entityOrders ?? []) } }] : [])].sort((a, b) => rank(a) - rank(b));
  let left = line;
  for (let next = left[0]; next; ) {
    next = left.find((e) => sign(s, e.patch));
    left = left.filter((e) => e !== next);
  }
  if (left[0]) return left[0];
  // A business proposed on terms, or under a number, that it has only from another order.
  const made = (x: GameState, id: number) => x.businesses.cases.find((b) => b.id === id);
  const other = line.find((e) => proposes(e) && !same(made(s, e.id), made(target, e.id)));
  return other ?? (same(s.businesses.cases, target.businesses.cases) && s.businesses.next === target.businesses.next ? null : (line[0] ?? null));
}

/**
 * Takes one order out of `s`, or says why not and leaves it as it was. The game it leaves is one the player could have come
 * to without the order: the bank takes the month's other orders, on a copy that has none, in some order of signing, and they
 * make of it what is left. Where it does not, but does with this one among them, the one it would not take stands on it.
 * That is not looked up in a list of pairs. Where neither is shown the order stands. Whatever the copies say, a proposal
 * waits for those of the month with a later number, and nothing is left that a save of the game would be refused for.
 */
export function withdraw(c: Catalog, s: GameState, ref: OrderRef, { sign, holds, opens }: Signing): Withdrawal {
  const all = entries(c, s), it = all.find(isRef(ref)), shown = ({ undo: _, ...order }: Entry): SignedOrder => order;
  if (!it) return { why: NOT_SIGNED };
  if (!it.undo) return { why: it.why };
  const later = all.findLast((e) => proposes(e) && proposes(it) && e.id > it.id);
  if (later) return { why: STANDS_ON_IT, first: shown(later) };
  const kept = all.filter((e) => e !== it && e.undo), left = { ...s };
  it.undo(left);
  if (kept.length) {
    const bare = { ...left };
    for (const e of kept.toSorted((a, b) => (proposes(b) ? b.id : 0) - (proposes(a) ? a.id : 0))) e.undo?.(bare);
    const stuck = reach(bare, kept, left, sign);
    if (stuck) return reach(bare, all.filter((e) => e.undo), s, sign) ? { why: NOT_SHOWN } : { why: STANDS_ON_IT, first: shown(stuck) };
  }
  // What was signed beside them and is no business's, and the game as a whole.
  if (!holds(left) && holds(s)) {
    const first = kept.find((e) => { const less = { ...left }; e.undo?.(less); return holds(less); });
    return first ? { why: STANDS_ON_IT, first: shown(first) } : { why: NOT_SHOWN };
  }
  if (!opens(left)) return { why: NOT_SHOWN };
  s.governance = left.governance;
  s.businesses = left.businesses;
  s.management = left.management;
  s.changes = left.changes;
  if (left.mortgages) s.mortgages = left.mortgages;
  if (left.entityBooks) s.entityBooks = left.entityBooks;
  else delete s.entityBooks;
  return { why: null };
}
