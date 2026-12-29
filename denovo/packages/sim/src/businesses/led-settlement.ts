/** Primary syndications. The material file supplies the accrual endpoints,
 * the subscription supplies title, and the open industry tick supplies
 * the only amounts to post. Keep the evidence for a draw-free replay. */
import { syndicationPolicy } from '@denovo/config';
import { openPeriod } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { retainedPrimaries } from '../bank/matched-book';
import { cellOf, PAYING, type MaterialLoan } from '../bank/material';
import type { readRetainedClose, RetainedClose } from '../bank/retained-runoff';
import { cents, roundHalfAway } from '../core/money';
import type { GameState } from '../game/state';
import { serviceLedLoan, type LeadReading, type RetainedRunoff } from '../industry/led-loans';
import type { LoanMatch } from '../industry/loan-bids';
import type { subscribeLoan } from '../industry/loan-subscriptions';
import { verifyPrimary, type IndustrySettlement, type LedReceipt, type LedRight } from '../industry/matched-book';
import { issueMatchedLoans } from '../industry/matched-loans';
import type { OpenIndustryMonth } from '../industry/month';
import { placeRetainedPart, retainedBalances, serviceRetainedParts, type RetainedReceipt } from '../industry/retained-parts';
import { LATE } from '../kernels/loan-grid';
import { leadTerms, type Credit, type Left, type Serviced } from './syndication-book';
import type { Book, Plan, Tape } from './syndications';

type Settlement = ReturnType<OpenIndustryMonth['settle']>;
type Funded = Extract<ReturnType<typeof subscribeLoan>, { funded: true }>;
type Delivery = IndustrySettlement['deliveries'][number];
/** `arrears`, of a piece behind as the month opened: what it had missed, all of which it pays if it catches up. */
type Observation = { reading: LeadReading; stage: number; modified: boolean; arrears?: MaterialLoan['arrears'] };
export interface LedTitle { loan: LedRight; stage: number }
interface Sale { readonly file: MaterialLoan; readonly match: LoanMatch }
export interface LedTape {
  readonly desk: number;
  readonly subscriptions: readonly { delivery: Delivery; desk: Funded['desk'] }[];
  /** A credit of which a part was sold later is paid down as the ordinary
   * book was: `runoff` is its schedule and prepayments of the month. */
  readonly service: readonly { begin: Observation; close: Observation; workout: boolean; runoff?: RetainedRunoff }[];
  /** Parts sold out of the pieces kept: the file as it stood, and who paid what. */
  readonly sales?: readonly Sale[];
}
function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid syndicated settlement');
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** `sold` is the file as it stood before a part of it went this month: what
 * the month did to the credit is read on that, on either side of the sale. */
function observe(s: GameState, loan: number, rate: number, sold?: MaterialLoan): Observation {
  const { grid, material } = s.bank.loans;
  const file = sold ?? material.loans.find(x => x.id === loan);
  if (!file) return { reading: { loan, balance: 0, paying: false, rate }, stage: PAYING, modified: false };
  const { balance, stage, modified } = file;
  return { reading: { loan, balance, paying: stage === PAYING, rate: Number(grid.coupon[cellOf(grid, material, file)]) },
    stage, modified };
}

/** Immediately after beginLoanMonth (maturity and reset), before
 * workouts, repayment or credit. Include every claims-only mandate. */
export function readLedOpening(s: GameState, rights: readonly { loan: LedRight }[]) {
  const seen = new Set<number>();
  return rights.flatMap(({ loan }) => {
    const { primary } = loan;
    if (!primary) {
      check(loan.listing.lot.agent === undefined);
      return [];
    }
    check(!seen.has(primary.loan));
    const file = s.bank.loans.material.loans.find(x => x.id === primary.loan);
    const { lot, borrower, month } = loan.listing;
    if (file) check(file.agent === lot.agent && file.borrower === borrower && file.made === month &&
      file.product === lot.product && file.tier === lot.tier && file.lent === lot.principal - lot.partial &&
      file.participated === lot.partial && file.share === file.lent / lot.principal &&
      file.balance > 0 && file.balance <= primary.balance && !file.lead && !file.sbaSold);
    else check(primary.paying || !primary.balance);
    seen.add(primary.loan);
    return [{ loan: structuredClone(loan), begin: { ...observe(s, primary.loan, primary.rate), ...(file?.arrears && { arrears: file.arrears }) } }];
  });
}

type Opening = ReturnType<typeof readLedOpening>;
export interface LedSources {
  readonly opening: Opening;
  /** Actual, successful material restructures including zero forgiveness. */
  readonly workouts: readonly number[];
  readonly funded: readonly Funded[];
  /** Where any piece kept has had a part of it sold, or is having one now:
   * the month as the ordinary book witnessed it. */
  readonly runoff?: RetainedClose;
  readonly observed?: ReturnType<typeof readRetainedClose>;
  /** The parts sold this month, from the traced deliveries. */
  readonly sales?: readonly Delivery[];
}

function receipt(tape: Tape, title: LedTitle, i: number, month: number): LedReceipt & { runoff?: RetainedRunoff } {
  const item = tape.primary?.service[i], { loan } = title;
  check(item && loan.primary);
  const { begin, close, workout } = item;
  check(typeof workout === 'boolean' && typeof begin.modified === 'boolean' && typeof close.modified === 'boolean');
  const events = tape.events.filter(e => e.loan === loan.primary?.loan);
  check(begin.stage === (begin.reading.balance ? title.stage : PAYING) &&
    (begin.stage === LATE.liquidation) === !!loan.liquidating);
  for (const x of [begin, close]) check(x.reading.loan === loan.primary.loan &&
    Number.isInteger(x.stage) && x.stage >= PAYING && x.stage <= LATE.liquidation &&
    x.reading.paying === (x.stage === PAYING && x.reading.balance > 0) &&
    (x.reading.balance || x.stage === PAYING));
  check(same(tape.readings[i], close.reading));
  const first = events[0], last = events.at(-1);
  const waiting = begin.stage === LATE.liquidation;
  if (workout) {
    check(!waiting && begin.stage !== PAYING && (close.modified || !close.reading.balance) &&
      (!events.length || (events.length === 1 && first?.kind === 'forgiven')));
  } else if (first) {
    check(first.before === begin.reading.balance && events.length <= 2);
    if (first.kind === 'cured') {
      const least = begin.stage === LATE.missed ? 1 : begin.stage === LATE.days60 ? 2 : begin.stage === LATE.days90 ? 3 : Infinity;
      check(begin.arrears && begin.arrears.months >= least && first.months === begin.arrears.months && first.interest === begin.arrears.interest &&
        events.length === 1 && close.reading.paying);
    } else {
      check((waiting || (begin.stage === LATE.days90 && first.kind === 'charged')) &&
        (first.kind === 'charged' || first.kind === 'sold' || first.kind === 'taken') &&
        (events.length === 1 || (first.kind === 'charged' && (last?.kind === 'taken' || last?.kind === 'sold'))) &&
        (!close.reading.balance || close.stage === LATE.liquidation) &&
        close.reading.balance === begin.reading.balance - events.reduce((n, e) => n + e.amount, 0));
    }
  } else if (!begin.reading.paying) {
    check(!close.reading.paying && begin.reading.balance === close.reading.balance &&
      waiting === (close.stage === LATE.liquidation));
  } else check(close.stage !== LATE.liquidation);
  return { id: loan.id, month, begin: begin.reading, close: close.reading, events, servicingFee: tape.servicingFee,
    ...(close.stage !== PAYING && { stage: close.stage }), ...(workout && !events.length ? { restructured: true as const } : {}), ...(item.runoff && { runoff: item.runoff }) };
}

/** A borrower who had caught up in a workout and then left on a call for
 * collateral moved no cents of the book's own runoff: they paid in full
 * after what was written off (bank/retained-runoff.ts). */
function paidDown({ begin, workout, runoff }: LedTape['service'][number], input: LedReceipt) {
  check(runoff && runoff.loan === begin.reading.loan && runoff.month === input.month);
  if (!workout || !runoff.exited) return runoff;
  const paid = begin.reading.balance - (input.events[0]?.amount ?? 0);
  check(paid > 0 && !runoff.before && !runoff.afterScheduled && !runoff.after);
  return { loan: runoff.loan, month: runoff.month, before: paid, afterScheduled: paid, after: 0 };
}

/** Use the same stage, event and workout guards as the primary desk.
 * The caller supplies its authenticated earlier title and runoff separately. */
export function readLedReceipt(c: Catalog, s: GameState, title: LedTitle, begin: Observation, workout: boolean) {
  const { loan } = title, desk = loan.listing.lot.agent;
  check(loan.primary && desk !== undefined && s.bank.loans.material.agentEvents);
  const close = observe(s, loan.primary.loan, begin.reading.rate);
  const tape: Tape = { primary: { desk, subscriptions: [], service: [{ begin, close, workout }] },
    readings: [close.reading], events: s.bank.loans.material.agentEvents, opened: [],
    servicingFee: c.config.sales.participations.servicingFee, share: 1 };
  return { close, receipt: receipt(tape, title, 0, openPeriod(s.bank.ledger)) };
}

function subscription(f: Funded, p: Plan, s: GameState, servicingFee: number) {
  const { delivery, remaining, desk } = f, { listing, fills } = delivery.match;
  const { lot, borrower } = listing, id = lot.material, batch = remaining.batch;
  check(f.funded && id && batch && batch.month === p.month &&
    batch.used.includes(p.month + ':lot:player:loan:' + id) &&
    f.placed === lot.partial && f.retained === lot.principal - lot.partial &&
    remaining.exposure?.some(e => e.buyer === 'player' && e.borrower === borrower && e.principal >= f.retained));
  for (const fill of fills) check(batch.spent.some(x => x.bank === fill.buyer && x.cash >= fill.consideration) &&
    remaining.exposure?.some(x => x.buyer === fill.buyer && x.borrower === borrower && x.principal >= fill.principal));
  const close = observe(s, id, lot.coupon).reading;
  return { desk, delivery: { ...delivery, primary: { close, servicingFee, agentFee: p.policy.fee } } };
}

/** At the closing accrual. Append the returned deliveries and receipts
 * to the common batch. Do not pass a desk-only subset of tick.settle. */
export function prepareLedSettlement(c: Catalog, s: GameState, source: LedSources) {
  const { opening, workouts, funded, observed = [], sales = [] } = source;
  const material = s.bank.loans.material, month = openPeriod(s.bank.ledger);
  check(month === s.meta.monthIndex);
  const events = material.agentEvents ?? [], seen = new Set<number>();
  const servicingFee = c.config.sales.participations.servicingFee;
  const deliveries: Delivery[] = [], receipts: LedReceipt[] = [];
  const tapes = new Map<number, LedTape>();
  const policies: { desk: number; policy: Plan['policy'] }[] = [];
  const old = new Set<number>();
  const traced = new Set<string>(), sold = new Set<Delivery>();
  for (const d of s.entityBooks?.syndications ?? []) {
    const p = d.plan;
    if (!p) {
      check(!d.book.credits.length);
      continue;
    }
    check(!tapes.has(d.id) && p.month === month && material.agentEvents);
    const titles = d.book.titles ?? [];
    check(titles.length === d.book.credits.length);
    const service = titles.map(({ loan }) => {
      const file = loan.primary;
      check(file && !seen.has(file.loan));
      seen.add(file.loan);
      old.add(file.loan);
      const row = opening.find(x => x.loan.id === loan.id);
      check(row && same(row.loan, loan));
      const trace = observed.find(x => x.title.loan.id === loan.id), sale = sales.find(x => x.retained?.id === file.loan);
      check(trace ? same(trace.title.loan, loan) && !traced.has(loan.id) : !loan.placements && !sale);
      if (trace) traced.add(loan.id);
      if (sale) sold.add(sale);
      const { retained } = sale ?? {};
      check(!retained || same(retained, trace?.file));
      return { begin: row.begin, close: observe(s, file.loan, row.begin.reading.rate, retained), workout: workouts.includes(file.loan),
        ...(loan.placements && trace && { runoff: (trace.receipt as RetainedReceipt).runoff }) };
    });
    const parts = sales.flatMap(({ retained, match }) => retained?.agent === d.id ? [{ file: retained, match }] : []);
    const subscriptions = p.led.map(l => {
      const f = funded.find(x => x.delivery.match.listing.lot.material === l.loan);
      check(f && !seen.has(l.loan));
      seen.add(l.loan);
      return subscription(f, p, s, servicingFee);
    });
    const primary: LedTape = structuredClone({ desk: d.id, subscriptions, service, ...(parts.length && { sales: parts }) });
    tapes.set(d.id, primary);
    policies.push({ desk: d.id, policy: p.policy });
    deliveries.push(...primary.subscriptions.map(x => x.delivery));
    const tape = { primary, readings: service.map(x => x.close.reading), events, opened: [], servicingFee, share: 1 };
    receipts.push(...titles.map((x, i) => receipt(tape, x, i, month)));
  }
  check(deliveries.length === funded.length && receipts.length === opening.length && traced.size === observed.length && sold.size === sales.length &&
    events.every(e => old.has(e.loan)) && workouts.every(id => old.has(id)) && new Set(workouts).size === workouts.length &&
    material.loans.every(l => l.agent === undefined || seen.has(l.id)));
  // The caller can add other trades to these arrays without changing
  // the evidence of the agreed terms or material actions.
  const evidence = structuredClone({ month, policies, entries: [...tapes], receipts });
  return { deliveries: structuredClone(deliveries), receipts: structuredClone(receipts), tapes, evidence };
}

export interface LedSettlement {
  readonly source: LedSources;
  readonly evidence: ReturnType<typeof prepareLedSettlement>['evidence'];
  readonly result: Settlement;
}

export function validateLedSettlement(c: Catalog, s: GameState, actual: LedSettlement) {
  const batch = prepareLedSettlement(c, s, actual.source);
  check(same(batch.evidence, actual.evidence));
  const { issued, serviced } = retainedPrimaries(c, s.bank, openPeriod(s.bank.ledger), actual.result);
  check(issued.size === batch.deliveries.length && serviced.size === batch.receipts.length);
  // What is left of each piece is what it was, less exactly what went.
  const parts = actual.result.sales ?? [], files = new Map(s.bank.loans.material.loans.map(x => [x.id, x]));
  check(parts.length === (actual.source.sales?.length ?? 0) && parts.every(x =>
    same(files.get(x.file.id), { ...x.file, balance: x.file.balance - x.sold })));
  // Only the primary channel can distribute property in kind. Even in
  // a mixed batch the amount for each owner must match exactly.
  const property = new Map<number, number>(), spent = new Map<number, number>();
  const cash = new Map<number, number>(), interest = new Map<number, number>(), losses = new Map<number, number>();
  // What an owner paid over or under face is written off as interest while the loan is repaid. What is left of it when
  // the loan is written down to its collateral or taken as property is a gain or a loss, booked with the fees.
  const gains = new Map<number, number>();
  const primaryOnly = actual.result.issued.length === issued.size && actual.result.serviced.length === serviced.size;
  for (const issue of actual.result.issued) for (const row of issue.accrued) {
    if (typeof row.owner === 'number' && primaryOnly) {
      cash.set(row.owner, cents((cash.get(row.owner) ?? 0) + row.cash));
      interest.set(row.owner, cents((interest.get(row.owner) ?? 0) + row.interest));
    }
  }
  for (const issue of actual.result.issued) for (const loan of issue.loans) {
    for (const share of loan.shares) if (typeof share.owner === 'number' && share.owner !== loan.listing.lot.owner)
      spent.set(share.owner, cents((spent.get(share.owner) ?? 0) + share.cost));
  }
  for (const { purchases } of parts) for (const { owner, cost } of purchases) {
    spent.set(owner, cents((spent.get(owner) ?? 0) + cost));
    if (primaryOnly && !cash.has(owner)) cash.set(owner, 0);
  }
  // A bank that buys a loan the player held by title pays for it in the same month.
  for (const { buyer, cash: paid } of actual.result.moves ?? []) if (typeof buyer === 'number') spent.set(buyer, cents((spent.get(buyer) ?? 0) + paid));
  for (const service of actual.result.serviced) for (const row of service.rows) {
    if (typeof row.owner === 'number') {
      property.set(row.owner, cents((property.get(row.owner) ?? 0) + row.inKind));
      if (primaryOnly) {
        cash.set(row.owner, cents((cash.get(row.owner) ?? 0) + row.cash));
        interest.set(row.owner, cents((interest.get(row.owner) ?? 0) + cents(row.interest + row.accretion)));
        gains.set(row.owner, cents((gains.get(row.owner) ?? 0) + row.gain));
        losses.set(row.owner, cents((losses.get(row.owner) ?? 0) + row.loss - row.recovered));
      }
    }
  }
  const seen = new Set<number>();
  for (const row of actual.result.journal) {
    check(!seen.has(row.bp) && row.spent >= 0 && row.inKind >= 0);
    seen.add(row.bp);
    if (primaryOnly) {
      check(cash.has(row.bank) && !row.removed);
      gains.set(row.bank, cents((gains.get(row.bank) ?? 0) - row.fees));
      interest.set(row.bank, cents((interest.get(row.bank) ?? 0) - row.interest));
      losses.set(row.bank, cents((losses.get(row.bank) ?? 0) - row.nco));
      cash.set(row.bank, cents(Number(cash.get(row.bank)) - row.cash - row.spent));
    }
    spent.set(row.bank, cents((spent.get(row.bank) ?? 0) - row.spent));
    property.set(row.bank, cents((property.get(row.bank) ?? 0) - row.inKind));
  }
  check([...property.values(), ...spent.values()].every(x => x === 0));
  if (primaryOnly) check([...cash.values(), ...interest.values(), ...gains.values(), ...losses.values()].every(x => x === 0));
  return batch.tapes;
}

/** Rebuild each slot from the preceding title and this month's evidence.
 * During settlement require an exact match, including participant cash,
 * in-kind transfers, write-offs and claims, before using the tick's rows. */
export function executeLed(c: Catalog, p: Plan, tape: Tape, book: Book, result?: Settlement) {
  const proof = tape.primary, prior = book.titles ?? [];
  check(proof && proof.subscriptions.length === p.led.length && tape.opened.length === p.led.length &&
    proof.service.length === book.credits.length && proof.service.length === prior.length &&
    tape.readings.length === prior.length && tape.servicingFee === c.config.sales.participations.servicingFee &&
    tape.events.every(e => prior.some(x => x.loan.primary?.loan === e.loan)) &&
    syndicationPolicy.safeParse(p.policy).success);
  const credits: Credit[] = [], titles: LedTitle[] = [], rows: Serviced[] = [];
  const seen = new Set<number>(), sales = proof.sales ?? [], gone = new Set<Sale>();
  let resold = 0;
  for (const [i, title] of prior.entries()) {
    const { loan } = title, item = proof.service[i];
    if (loan.placements) retainedBalances(c, loan);
    else verifyPrimary(c, loan);
    check(item && !!item.runoff === !!loan.placements && loan.listing.lot.agent === proof.desk && loan.primary &&
      book.credits[i]?.loan === loan.primary.loan && !seen.has(loan.primary.loan));
    seen.add(loan.primary.loan);
    const input = receipt(tape, title, i, p.month);
    const property = !!c.loanProperty[loan.listing.lot.product];
    for (const e of input.events) {
      if (e.kind === 'taken') check(property && loan.liquidating && !input.close.balance);
      if (e.kind === 'sold') check(!property);
      if (e.kind === 'forgiven') check(e.amount > 0 && c.config.workouts.programs.some((program, j) =>
        c.programApplies[j]?.[loan.listing.lot.product] && program.takeUp > 0 &&
        e.amount === Math.min(e.before, roundHalfAway(e.before * program.forgiven)) &&
        (e.back ?? 0) === roundHalfAway(e.amount * program.recovered)));
    }
    const expected = item.runoff ? serviceRetainedParts(c, loan, { ...input, runoff: paidDown(item, input) }) : serviceLedLoan(c.credit, loan, input);
    const { liquidating, ...next }: LedRight = expected.loan;
    check(item.runoff || liquidating === loan.liquidating);
    const after: LedRight = item.close.stage === LATE.liquidation ? { ...next, liquidating: true } : next;
    const actual = result?.serviced.find(x => x.loan.id === loan.id);
    if (result) check(actual && 'desk' in actual && same(actual, { ...expected, loan: after }));
    const view = actual && 'desk' in actual ? actual.desk : expected.desk;
    rows.push(view.row);
    const part = sales.find(x => x.file.id === loan.primary?.loan);
    if (part) {
      // Everything of the month belongs to those who held it. The buyers have what is left.
      check(!expected.closed && item.close.stage === PAYING && !gone.has(part));
      gone.add(part);
      const sale = placeRetainedPart(c, after, part.file, part.match);
      if (result) check(same(result.sales?.find(x => x.loan.id === loan.id), { ...sale, ...part }));
      resold = cents(resold + sale.sold);
      titles.push({ loan: sale.loan, stage: PAYING });
      credits.push(sale.credit);
    } else if (!expected.closed) {
      titles.push({ loan: after, stage: item.close.stage });
      credits.push(view.credit);
    }
  }
  check(gone.size === sales.length);
  let placed = 0, fee = 0, passed = 0;
  const opened: Credit[] = [], left: Left[] = [];
  for (const [i, led] of p.led.entries()) {
    const sub = proof.subscriptions[i], file = tape.opened[i];
    check(sub && file && p.policy.lead && !p.reason && p.month < p.expires && !p.finding &&
      p.slots <= p.capacity && p.slots <= p.seats * c.config.syndications.span - prior.length &&
      p.stress >= 1 && Number.isFinite(p.stress) &&
      p.room <= Math.min(c.config.syndications.panel.members * c.config.syndications.panel.ticket,
        Math.floor(c.config.syndications.panel.monthly / p.stress)));
    const { delivery, desk } = sub, { primary, match } = delivery;
    const { listing } = match, { lot } = listing;
    check([p.slots, p.capacity, p.room, p.legal, p.house, p.seats].every(v => cents(v) >= 0));
    const terms = leadTerms(led.asked, { legal: p.legal, house: p.house, hold: p.policy.hold,
      skin: c.config.syndications.skin, slots: p.slots - i, room: p.room - placed });
    check(terms.led && terms.retained === led.retained && terms.placed === led.placed &&
      desk.id === proof.desk && desk.month === p.month && desk.legal === p.legal && desk.house === p.house &&
      desk.expires === p.expires && desk.hold === p.policy.hold && !desk.reason &&
      desk.room === p.room - placed - led.placed && desk.slots === p.slots - i - 1 &&
      primary && primary.agentFee === p.policy.fee && primary.servicingFee === tape.servicingFee &&
      !match.look && !match.shortfall && lot.agent === proof.desk && lot.material === led.loan &&
      lot.principal === led.asked && lot.partial === led.placed && file.loan === led.loan && !seen.has(led.loan) &&
      file.product === lot.product && file.tier === lot.tier && file.borrower === listing.borrower && file.rate === primary.close.rate);
    seen.add(led.loan);
    const expected = issueMatchedLoans(p.month, [delivery])[0], loan = expected?.loans[0];
    check(expected?.primary && loan && loan.shares.every(s => s.cost <= s.face) && expected.sold - expected.cash <= expected.primary.fee);
    verifyPrimary(c, loan);
    const actual = result?.issued.find(x => x.ticket === expected.ticket);
    if (result) check(actual?.primary && same(actual, expected));
    const view = actual?.primary ?? expected.primary;
    opened.push(view.credit);
    credits.push(view.credit);
    titles.push({ loan, stage: PAYING });
    rows.push(view.row);
    placed = cents(placed + view.credit.placed);
    fee = cents(fee + view.fee);
    // What the banks were short of face: paid to them out of the fee.
    const short = cents(expected.sold - expected.cash);
    passed = cents(passed + short);
    left.push({ credit: view.credit, passed: short, net: cents(view.fee - short) });
  }
  return { credits, titles, rows, placed, fee, passed, opened, left, resold };
}
