/** Primary syndications. The material file supplies the accrual endpoints,
 * the subscription supplies title, and the open industry tick supplies
 * the only amounts to post. Keep the evidence for a draw-free replay. */
import { syndicationPolicy } from '@denovo/config';
import { openPeriod } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { retainedPrimaries } from '../bank/matched-book';
import { cellOf, PAYING } from '../bank/material';
import { cents, roundHalfAway } from '../core/money';
import type { GameState } from '../game/state';
import { serviceLedLoan, type LeadReading } from '../industry/led-loans';
import type { subscribeLoan } from '../industry/loan-subscriptions';
import { verifyPrimary, type IndustrySettlement, type LedReceipt, type LedRight } from '../industry/matched-book';
import { issueMatchedLoans } from '../industry/matched-loans';
import type { OpenIndustryMonth } from '../industry/month';
import { LATE } from '../kernels/loan-grid';
import { leadTerms, type Credit, type Serviced } from './syndication-book';
import type { Book, Plan, Tape } from './syndications';

type Settlement = ReturnType<OpenIndustryMonth['settle']>;
type Funded = Extract<ReturnType<typeof subscribeLoan>, { funded: true }>;
type Delivery = IndustrySettlement['deliveries'][number];
type Observation = { reading: LeadReading; stage: number; modified: boolean };
export interface LedTitle { loan: LedRight; stage: number }
export interface LedTape {
  readonly desk: number;
  readonly subscriptions: readonly { delivery: Delivery; desk: Funded['desk'] }[];
  readonly service: readonly { begin: Observation; close: Observation; workout: boolean }[];
}
function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid syndicated settlement');
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function observe(s: GameState, loan: number, rate: number): Observation {
  const { grid, material } = s.bank.loans;
  const file = material.loans.find(x => x.id === loan);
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
    return [{ loan: structuredClone(loan), begin: observe(s, primary.loan, primary.rate) }];
  });
}

type Opening = ReturnType<typeof readLedOpening>;
export interface LedSources {
  readonly opening: Opening;
  /** Actual, successful material restructures including zero forgiveness. */
  readonly workouts: readonly number[];
  readonly funded: readonly Funded[];
}

function receipt(tape: Tape, title: LedTitle, i: number, month: number): LedReceipt {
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
      const missed = begin.stage === LATE.missed ? 1 : begin.stage === LATE.days60 ? 2 : begin.stage === LATE.days90 ? 3 : 0;
      check(missed && first.months === missed && first.monthly === close.reading.rate / 12 &&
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
    ...(workout && !events.length ? { restructured: true as const } : {}) };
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
  for (const fill of fills) check(batch.spent.some(x => x.bank === fill.buyer && x.cash >= fill.principal) &&
    remaining.exposure?.some(x => x.buyer === fill.buyer && x.borrower === borrower && x.principal >= fill.principal));
  const close = observe(s, id, lot.coupon).reading;
  return { desk, delivery: { ...delivery, primary: { close, servicingFee, agentFee: p.policy.fee } } };
}

/** At the closing accrual. Append the returned deliveries and receipts
 * to the common batch. Do not pass a desk-only subset of tick.settle. */
export function prepareLedSettlement(c: Catalog, s: GameState, source: LedSources) {
  const { opening, workouts, funded } = source;
  const material = s.bank.loans.material, month = openPeriod(s.bank.ledger);
  check(month === s.meta.monthIndex);
  const events = material.agentEvents ?? [], seen = new Set<number>();
  const servicingFee = c.config.sales.participations.servicingFee;
  const deliveries: Delivery[] = [], receipts: LedReceipt[] = [];
  const tapes = new Map<number, LedTape>();
  const policies: { desk: number; policy: Plan['policy'] }[] = [];
  const old = new Set<number>();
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
      return { begin: row.begin, close: observe(s, file.loan, row.begin.reading.rate), workout: workouts.includes(file.loan) };
    });
    const subscriptions = p.led.map(l => {
      const f = funded.find(x => x.delivery.match.listing.lot.material === l.loan);
      check(f && !seen.has(l.loan));
      seen.add(l.loan);
      return subscription(f, p, s, servicingFee);
    });
    const primary = structuredClone({ desk: d.id, subscriptions, service });
    tapes.set(d.id, primary);
    policies.push({ desk: d.id, policy: p.policy });
    deliveries.push(...primary.subscriptions.map(x => x.delivery));
    const tape = { primary, readings: service.map(x => x.close.reading), events, opened: [], servicingFee, share: 1 };
    receipts.push(...titles.map((x, i) => receipt(tape, x, i, month)));
  }
  check(deliveries.length === funded.length && receipts.length === opening.length &&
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
  // Only the primary channel can distribute property in kind. Even in
  // a mixed batch the amount for each owner must match exactly.
  const property = new Map<number, number>(), spent = new Map<number, number>();
  const cash = new Map<number, number>(), interest = new Map<number, number>(), losses = new Map<number, number>();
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
  for (const service of actual.result.serviced) for (const row of service.rows) {
    if (typeof row.owner === 'number') {
      property.set(row.owner, cents((property.get(row.owner) ?? 0) + row.inKind));
      if (primaryOnly) {
        cash.set(row.owner, cents((cash.get(row.owner) ?? 0) + row.cash));
        interest.set(row.owner, cents((interest.get(row.owner) ?? 0) + row.interest));
        losses.set(row.owner, cents((losses.get(row.owner) ?? 0) + row.loss - row.recovered));
      }
    }
  }
  const seen = new Set<number>();
  for (const row of actual.result.journal) {
    check(!seen.has(row.bp) && row.spent >= 0 && row.inKind >= 0);
    seen.add(row.bp);
    if (primaryOnly) {
      check(cash.has(row.bank) && !row.fees && !row.removed);
      interest.set(row.bank, cents((interest.get(row.bank) ?? 0) - row.interest));
      losses.set(row.bank, cents((losses.get(row.bank) ?? 0) - row.nco));
      cash.set(row.bank, cents(Number(cash.get(row.bank)) - row.cash - row.spent));
    }
    spent.set(row.bank, cents((spent.get(row.bank) ?? 0) - row.spent));
    property.set(row.bank, cents((property.get(row.bank) ?? 0) - row.inKind));
  }
  check([...property.values(), ...spent.values()].every(x => x === 0));
  if (primaryOnly) check([...cash.values(), ...interest.values(), ...losses.values()].every(x => x === 0));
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
  const seen = new Set<number>();
  for (const [i, title] of prior.entries()) {
    const { loan } = title, item = proof.service[i];
    verifyPrimary(c, loan);
    check(item && loan.listing.lot.agent === proof.desk && loan.primary &&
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
    const expected = serviceLedLoan(c.credit, loan, input);
    const { liquidating, ...next }: LedRight = expected.loan;
    check(liquidating === loan.liquidating);
    const after: LedRight = item.close.stage === LATE.liquidation ? { ...next, liquidating: true } : next;
    const actual = result?.serviced.find(x => x.loan.id === loan.id);
    if (result) check(actual && 'desk' in actual && same(actual, { ...expected, loan: after }));
    const view = actual && 'desk' in actual ? actual.desk : expected.desk;
    rows.push(view.row);
    if (!expected.closed) {
      titles.push({ loan: after, stage: item.close.stage });
      credits.push(view.credit);
    }
  }
  let placed = 0, fee = 0;
  const opened: Credit[] = [];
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
    check(expected?.primary && loan);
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
  }
  return { credits, titles, rows, placed, fee, opened };
}
