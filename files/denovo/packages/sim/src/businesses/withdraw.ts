/**
 * Withdrawing an order signed this month and not yet played. The bank is then as if the order had never been signed: the
 * same state, to the bit, as a game in which it was not, with every other order of the month kept.
 *
 * What was signed this month is read from the state alone, by the date each order carries, so that a game saved between
 * the signing and the withdrawal and opened again gives the same answer. Nothing is added to the state for it.
 *
 * Most orders are instructions for the month, kept beside what they will change until the month is locked. Taking one
 * back is taking it out, with the board's minute of it. A few replace standing terms as they are signed. Those are put
 * back only where the last close, or the contract a new desk opened on, proves what they were; where nothing in the
 * books does, `why` says so and the order stands.
 */
import type { AllocationOrder, BusinessCase, BusinessCommand, EntityOrder, ServiceEdits, ServicePolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { DecisionPatch } from '../game/decisions';
import type { GameState } from '../game/state';
import type { Proposal } from '../governance/consent';
import { terms as licenseTerms } from './agency-license';
import { proposal } from './lifecycle';
import { startDesk, type Desk } from './service';
import { fundingProposal } from './settle';
import { serviceHanded } from './who-decides';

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
}
type Entry = SignedOrder & { /** Takes the order out of a copy of the game. */ readonly undo: ((s: GameState) => void) | null };

const LOST_TERMS = 'Signing it replaced the terms before it, and the bank’s books do not hold what they were.';
const LOST_OFFER = 'It took the place of a price asked in an earlier month, and the bank’s books no longer hold that one in full.';
const LOST_SERVICE = 'Its terms were replaced as it was signed, and the last month’s books do not prove what they were. Its price, growth and people can be set again until the month is played.';

type Books = NonNullable<GameState['entityBooks']>;
type Minute = GameState['governance']['minutes'][number];
const without = <T extends object>(o: T, ...keys: string[]): T => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))) as T;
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
/** The month a price was last asked for a business before this one, by its log: the month's own step writes it there. */
const askedBefore = (s: GameState, b: BusinessCase) => s.businesses.events.some((e) => e.id === b.id && e.month < s.meta.monthIndex && e.message.startsWith(b.terms.line + ' #' + b.id + ' sale proposed at '));

function businessOrders(c: Catalog, s: GameState): Entry[] {
  const month = s.meta.monthIndex, out: Entry[] = [], { cases } = s.businesses;
  const add = (b: BusinessCase, command: BusinessCommand, undo: Entry['undo'], why: string | null = null) =>
    out.push({ key: 'business', action: command.action, id: b.id, line: b.terms.line, patch: { business: command }, undo, why });
  for (const b of cases) {
    const { id, terms, converts } = b, made = cases.find((x) => x.converts === id && x.signed === month && x.status === 'queued');
    if (b.offer?.month === month) {
      const { share, askingCents } = b.offer, before = askedBefore(s, b);
      add(b, { action: 'offer', month, id, share, askingCents }, before ? null : (x) => editCase(x, id, (y) => without(y, 'offer')), before ? LOST_OFFER : null);
    }
    const filing = b.relicensing?.at(-1);
    if (filing?.filed === month)
      add(b, { action: 'relicense', month, id, evidence: filing.evidence }, (x) => {
        forget(x, licenseTerms(c, b, filing));
        editCase(x, id, (y) => { const rest = (y.relicensing ?? []).slice(0, -1); return rest.length ? { ...y, relicensing: rest as typeof y.relicensing } : without(y, 'relicensing'); });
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
      if (!prior) throw Error('Missing prior authority');
      add(b, { action, month, id }, (x) => {
        forget(x, now);
        editCase(x, id, (y) => ({ ...y, pending: null, consent: prior.month, vote: !!prior.proposal.shareholderVote }));
      });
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

function deskOrders(s: GameState): Entry[] {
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
        key, action: 'order', id: d.id, line: line(d.id), patch: { [key]: d.pending }, why: null,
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
type Standing = Pick<Desk, 'policy' | 'brokerage' | 'issuing' | 'digital'>;
/**
 * The terms a service desk would stand on had nothing been signed for it this month, or null where the state does not
 * prove them. They are those its last month ran on, or that it opened on, as staffing's own change of hands this month
 * leaves them. That change is itself undated: where giving staffing away and taking it back would have left something
 * behind (a desk with a mode of its own, or an exact number of people), nothing tells whether it was done. What a rule
 * made of the client terms of a brokerage or of the bank's own cards is kept, and not what the rule began from.
 */
function standingBefore(c: Catalog, s: GameState, d: Desk, b: BusinessCase): Standing | null {
  const month = s.meta.monthIndex, h = d.history.at(-1), was = s.decisions?.modes.staffing, now = s.settings.modes.staffing;
  if (!was || (h ? h.month : d.paid) !== month - 1) return null;
  const first = h ? null : startDesk(c, b, d.paid, was), ran: ServicePolicy | undefined = h?.policy ?? first?.policy;
  if (!ran || ran.mode !== was || ran.producers !== null) return null;
  const out: { -readonly [K in keyof Standing]: Standing[K] } = { policy: now === was ? { ...ran } : serviceHanded(s, { policy: ran, history: d.history }, now) };
  const byHand = h?.policy.mode === 'manual' && d.exit === undefined;
  if (d.brokerage) {
    const kept = first?.brokerage ?? (byHand ? h.wealth?.broker?.policy : undefined);
    if (!kept) return null;
    out.brokerage = kept;
  }
  if (d.issuing) {
    const kept = first?.issuing ?? (byHand ? h.issuing?.policy : undefined);
    if (!kept) return null;
    out.issuing = kept;
  }
  if (d.digital !== undefined && h) {
    // What it spent, where neither a stop nor its cash held it back. A desk that spent nothing may have been told to, or never told.
    const x = h.program?.input;
    if (!x?.digital || !(x.cash > 0)) return null;
    out.digital = x.digital;
  }
  return out;
}
function serviceOrders(c: Catalog, s: GameState): Entry[] {
  return (s.entityBooks?.services?.desks ?? []).flatMap((d): Entry[] => {
    const b = s.businesses.cases.find((x) => x.id === d.id), dated = (Object.keys(DATED) as (keyof typeof DATED)[]).filter((k) => d[k] !== undefined);
    if (!b || d.completed !== undefined) return [];
    const before = standingBefore(c, s, d, b), { policy, brokerage, issuing, digital } = d, h = d.history.at(-1);
    // Where that is not known, it is still seen whether they are other than what the last month ran on, as far as its close holds them.
    const known = before ?? { policy: { ...(h?.policy ?? policy), mode: policy.mode }, digital, ...(h?.policy.mode === 'manual' ? { brokerage: h.wealth?.broker?.policy, issuing: h.issuing?.policy } : { brokerage, issuing }) };
    const changed = !same([policy, brokerage, issuing, digital], [known.policy, known.brokerage, known.issuing, known.digital]);
    if (!dated.length && !changed) return [];
    const value = (k: keyof typeof DATED) => (k === 'delivery' ? d.delivery?.order : k === 'ownership' ? d.ownership?.existing : d[k]);
    const row = {
      id: d.id, policy, ...Object.fromEntries(dated.map((k) => [DATED[k], value(k)])),
      ...(brokerage ? { brokerage } : {}), ...(issuing ? { issuing } : {}), ...(digital !== undefined ? { digital } : {}),
    } as ServiceEdits['lines'][number];
    return [{
      key: 'service', action: 'order', id: d.id, line: b.terms.line, patch: { service: { month: s.meta.monthIndex, lines: [row] } }, why: before ? null : LOST_SERVICE,
      undo: before && ((x) => editDesk(x, d.id, (y) => ({ ...without(y, ...dated, ...(before.digital === undefined ? ['digital'] : [])), ...before }))),
    }];
  });
}

function treasuryOrders(s: GameState): Entry[] {
  const month = s.meta.monthIndex;
  const boxes = (s.entityBooks?.boxes ?? []).filter((b) => b.changed === month).map((b): Entry => ({
    key: 'treasury', action: 'boxes', id: b.terms.office, line: null, patch: { treasury: { action: 'boxes', month, terms: b.terms } }, why: opened(s, b) ? null : LOST_TERMS,
    undo: opened(s, b) ? (x) => {
      const books = x.entityBooks, left = books?.boxes?.filter((y) => y.terms.office !== b.terms.office) ?? [];
      if (!books) return;
      if (left.length) x.entityBooks = { ...books, boxes: left };
      else {
        // The first contract put the list there, and laid the books' own two lists before the rest.
        const { boxes: _, pending, children, ...rest } = books;
        x.entityBooks = { pending, children, ...rest };
      }
      settleBooks(x);
    } : null,
  }));
  const desks = (s.entityBooks?.services?.desks ?? []).filter((d) => d.changed === month).map((d): Entry => {
    const b = s.businesses.cases.find((x) => x.id === d.id), line = b?.terms.line ?? null, { transfer, release, terms } = d;
    if (!transfer) return { key: 'treasury', action: 'terms', id: d.id, line, patch: { treasury: { action: 'terms', month, id: d.id, terms: terms as NonNullable<typeof terms> } }, why: LOST_TERMS, undo: null };
    const key: HandoffKey = release ? (d.pool === 'insurance' ? 'agencyTransfer' : d.fiduciary ? 'trustTransfer' : 'wealthTransfer') : d.pool === 'cards' ? 'cardTransfer' : 'treasury';
    // A handover that came to nothing is in the log by its month. New client terms are not told apart there from what changed by itself.
    const refused = s.businesses.events.findLast((e) => e.id === d.id && e.month < month && e.message.startsWith('Transfer refused'));
    return {
      key, action: 'transfer', id: d.id, line, patch: { [key]: release ?? transfer }, why: terms ? LOST_TERMS : null,
      undo: terms ? null : (x) => editDesk(x, d.id, (y) => {
        const left = without(y, 'transfer', 'release');
        return refused ? { ...left, changed: refused.month } : without(left, 'changed');
      }),
    };
  });
  return [...boxes, ...desks];
}

/**
 * Every order signed for the month about to be played, in the order they can be signed again one after another: an order
 * for a desk before one for the business itself, which closes the desk to orders, and the group's money last.
 */
function entries(c: Catalog, s: GameState): Entry[] {
  return [...deskOrders(s), ...serviceOrders(c, s), ...treasuryOrders(s), ...businessOrders(c, s), ...entityOrders(c, s)];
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
/** What the engine lends the reckoning: how a patch is signed on a copy, and what is wrong with the month's orders as they stand together. */
export interface Signing {
  sign(s: GameState, patch: DecisionPatch): boolean;
  conflict(s: GameState): string | null;
}
const NOT_SIGNED = 'No such order is signed for the month about to be played. What has been played cannot be withdrawn.';
export const STANDS_ON_IT = 'Another order signed this month stands on it. Withdraw that one first.';

/**
 * Takes one order out of `s`, or says why not and leaves it as it was. Another order stands on it where the bank, in the
 * same month and without it, would not have taken the other, or would have made something else of it. That is not looked
 * up in a list of pairs: the month's other orders are signed again on a copy that never had them, once with this one
 * before them and once without.
 */
export function withdraw(c: Catalog, s: GameState, ref: OrderRef, { sign, conflict }: Signing): Withdrawal {
  const all = entries(c, s), it = all.find(isRef(ref));
  if (!it) return { why: NOT_SIGNED };
  if (!it.undo) return { why: it.why };
  const kept = all.filter((e) => e !== it && e.undo), shown = ({ undo: _, ...order }: Entry): SignedOrder => order;
  const left = { ...s };
  if (kept.length) {
    const bare = { ...s };
    for (const e of [...kept, it].sort((a, b) => (b.key === 'business' ? b.id : 0) - (a.key === 'business' ? a.id : 0))) e.undo?.(bare);
    const having = { ...bare }, lacking = { ...bare };
    // The money of the group goes in one batch, whichever of its orders is taken out.
    const money = kept.filter((e) => e.key === 'entityOrders'), rest = all.filter((e) => e.undo && e.key !== 'entityOrders');
    for (const e of rest) {
      const had = sign(having, e.patch);
      if (e === it) continue;
      if (sign(lacking, e.patch) !== had) return { why: STANDS_ON_IT, first: shown(e) };
      // A business proposed on terms, or under a number, that it has only from the order before it.
      const made = (x: GameState) => x.businesses.cases.find((b) => b.id === e.id);
      if (had && proposes(e) && !same(made(having), made(lacking))) return { why: STANDS_ON_IT, first: shown(e) };
    }
    const batch = (xs: readonly Entry[]) => ({ entityOrders: xs.flatMap((e) => e.patch.entityOrders ?? []) });
    if (money.length) {
      const [first] = money;
      if (first && sign(having, batch(all.filter((e) => e.key === 'entityOrders'))) && !sign(lacking, batch(money))) return { why: STANDS_ON_IT, first: shown(first) };
    }
  }
  it.undo(left);
  // What stands beside it, whoever signed it, holds together as well as it did.
  const wrong = conflict(left);
  if (wrong !== null && conflict(s) === null) {
    const first = kept.find((e) => { const less = { ...left }; e.undo?.(less); return conflict(less) === null; });
    return { why: wrong, ...(first ? { first: shown(first) } : {}) };
  }
  s.governance = left.governance;
  s.businesses = left.businesses;
  s.management = left.management;
  if (left.mortgages) s.mortgages = left.mortgages;
  if (left.entityBooks) s.entityBooks = left.entityBooks;
  else delete s.entityBooks;
  return { why: null };
}
