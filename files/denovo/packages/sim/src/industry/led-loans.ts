/** Funded primary syndications (07 §§8,11,17, 9.26.2/6/35). The material
 * loan drives every slot. Slot zero is evidence of the retained piece,
 * already handled by the ordinary bank book. Only the desk takes fees. */
import { alongside, claims, divideParts, held, type AgentEvent, type Credit, type Serviced } from '../businesses/syndication-book';
import { cents, roundHalfAway } from '../core/money';
import { recoveryDue } from '../credit/delinquency';
import type { CreditModel } from '../credit/model';
import type { Claim, MatchedLoan } from './matched-loans';

export type LeadReading = Readonly<Pick<Credit, 'loan' | 'balance' | 'paying' | 'rate'>>;
export interface PrimaryOpening {
  readonly close: LeadReading;
  /** Agreed annual servicing and one-time arrangement rates, decimal. */
  readonly servicingFee: number;
  readonly agentFee: number;
}
export interface LeadMonth {
  readonly id: string;
  readonly month: number;
  /** Same observations as performingWeighted, after maturity and reset,
   * then at accrual. Use a zero nonpaying reading for a departed piece. */
  readonly begin: LeadReading;
  readonly close: LeadReading;
  readonly events: readonly AgentEvent[];
  readonly servicingFee: number;
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid primary loan');
}
function amount(n: number): number {
  check(n >= 0);
  return cents(n);
}
function sum(values: readonly number[]) {
  return values.reduce((a, b) => amount(a + amount(b)), 0);
}
function rate(n: number) {
  check(Number.isFinite(n) && n >= 0);
  return n;
}
function reading(piece: LeadReading, loan: number) {
  check(piece.loan === loan && typeof piece.paying === 'boolean' && (!piece.paying || piece.balance > 0));
  amount(piece.balance);
  rate(piece.rate);
}

// A desk view of the common record. Original slot ids survive assumption,
// even when several slots subsequently have the same owner.
function creditOf(loan: MatchedLoan): Credit {
  // The original desk close cannot service later transfers as par slots.
  check(loan.placements === undefined);
  const { listing, shares, primary, month, claims } = loan;
  const { lot, borrower, month: opened } = listing;
  const lead = shares[0];
  check(primary && lead && lead.original === 'player' && lot.owner === 'player' &&
    lot.material !== undefined && amount(lot.material) > 0 && lot.agent !== undefined && amount(lot.agent) >= 0 &&
    listing.right === 'part' && !listing.outside && !lot.whole && !!borrower &&
    loan.id === `${opened}:lot:player:loan:${lot.material}:part` && amount(month) >= amount(opened) &&
    Number.isFinite(loan.remaining) && loan.remaining > 0);
  reading(primary, lot.material);
  for (const s of shares) {
    check(s.price === 1 && s.basis === 0 && amount(s.face) > 0 && s.cost === s.face &&
      (s.owner === 'player' || s.owner === 'outside' || amount(s.owner) >= 0));
  }
  let prior = -1;
  const parts = shares.slice(1).map(({ original, face }) => {
    check(typeof original === 'number' && amount(original) > prior);
    prior = original;
    return { member: original, original: face };
  });
  const placed = sum(parts.map((p) => p.original));
  check(placed > 0 && placed === lot.partial && amount(lead.face + placed) === lot.principal &&
    primary.balance <= lead.face && (month !== opened || (primary.balance === lead.face && primary.paying && !claims.length)));
  const notes = claims.map((n) => ({ month: n.month, back: amount(Number(n.parts[0]?.face)), collected: n.collected }));
  return { primary: true, loan: lot.material, borrower, product: lot.product, tier: lot.tier, opened,
    asked: lot.principal, retained: lead.face, placed, parts, balance: primary.balance,
    paying: primary.paying, rate: primary.rate, ...(notes.length ? { notes } : {}) };
}

function positions(credit: Credit, balance: number) {
  return [balance, ...held(credit, balance)];
}
export function ledBalances(loan: MatchedLoan) {
  return checkedBalances(loan, creditOf(loan));
}
function checkedBalances(loan: MatchedLoan, credit: Credit) {
  const balances = positions(credit, credit.balance);
  check(sum(balances) === loan.balance);
  return balances;
}

function ledger(loan: MatchedLoan, credit: Credit) {
  const balances = checkedBalances(loan, credit);
  return loan.shares.map(({ owner }, slot) => {
    const principal = amount(Number(balances[slot]));
    return { slot, owner, opening: principal, principal, basis: 0, interest: 0, fee: 0,
      repaid: 0, charged: 0, loss: 0, disposed: 0, proceeds: 0, inKind: 0, gain: 0,
      noted: 0, recovered: 0, claims: 0, accretion: 0, cash: 0 };
  });
}
type Rows = ReturnType<typeof ledger>;

// Match the grid's weighted endpoints, rounding the aggregate participant
// accrual once. Attribute each endpoint's cents to actual holders there.
// Cure cash is additional, at the precise monthly rate of the material event.
function income(credit: Credit, rows: Rows, begin: LeadReading, close: LeadReading,
  servicingFee: number, cure?: AgentEvent) {
  rate(servicingFee);
  const start = begin.paying ? begin.balance : 0, end = close.paying ? close.balance : 0;
  const first = alongside(credit, start), last = alongside(credit, end);
  const average = (a: number, b: number) => amount(roundHalfAway((a * begin.rate + b * close.rate) * (1 / 24)));
  const accrual = average(first, last);
  const skim = Math.min(accrual, amount(roundHalfAway((first + last) * (1 / 24) * servicingFee)));
  const lead = rows[0];
  check(lead);
  const retainedAccrual = average(start, end);
  lead.interest = retainedAccrual;
  lead.fee = skim;
  function pay(balance: number, net: number) {
    if (!net) return;
    divideParts(held(credit, balance), net).forEach((paid, i) => {
      const row = rows[i + 1];
      check(row);
      row.interest = amount(row.interest + paid);
    });
  }
  const net = accrual - skim;
  const fromStart = net ? Math.min(net, roundHalfAway(net * ((first * begin.rate) /
    (first * begin.rate + last * close.rate)))) : 0;
  pay(start, fromStart);
  pay(end, net - fromStart);
  let catchUp = 0;
  if (cure) {
    const base = alongside(credit, cure.before);
    const months = amount(Number(cure.months)), monthly = rate(Number(cure.monthly));
    check(months > 0);
    catchUp = amount(roundHalfAway(base * monthly * months));
    const fee = Math.min(catchUp, amount(roundHalfAway(base * months / 12 * servicingFee)));
    pay(cure.before, catchUp - fee);
    lead.fee = amount(lead.fee + fee);
    lead.interest = amount(lead.interest + amount(roundHalfAway(cure.before * monthly * months)));
  }
  for (const r of rows) {
    // The bank's ordinary accrual remains receivable until next month's
    // collection. The agent remits the participants' net receipt at 11a.
    const receipt = r.slot ? r.interest : r.interest - retainedAccrual;
    r.cash = sum([receipt, r.fee, r.repaid, r.proceeds, r.recovered]);
  }
  return { accrual, catchUp, interest: amount(accrual + catchUp), skim: lead.fee };
}

function deskView(loan: MatchedLoan, rows: Rows, received: ReturnType<typeof income>, written: number, fee: number) {
  const credit = creditOf(loan);
  const participants = rows.slice(1);
  const total = (key: Exclude<keyof Rows[number], 'owner'>) => sum(participants.map((r) => r[key]));
  const row: Serviced = { loan: credit.loan, principal: total('repaid'), interest: received.interest,
    proceeds: total('proceeds'), loss: amount(total('charged') - written), forgiven: amount(written - total('noted')),
    inKind: total('inKind'), noted: total('noted'), recovered: total('recovered'), claims: total('claims'),
    skim: received.skim, outstanding: total('principal'), remitted: participants.map((r) => r.cash),
    holding: participants.map((r) => r.principal), balance: credit.balance, paying: credit.paying,
    rate: credit.rate, notes: credit.notes ?? [] };
  check(sum(row.remitted) === sum([row.principal, row.interest - row.skim, row.proceeds, row.recovered]) &&
    row.outstanding + credit.balance === loan.balance && row.claims === claims(credit));
  return { credit, row, fee, accrual: received.accrual, catchUp: received.catchUp };
}

/** Called only after C2 validates the full C6 ticket. No fee on retention. */
export function openLedLoan(issued: MatchedLoan, opening: PrimaryOpening) {
  const { close, servicingFee, agentFee } = opening;
  check(!issued.primary && issued.month === issued.listing.month && issued.shares.every((s) => s.owner === s.original));
  const loan: MatchedLoan = { ...issued, primary: { ...close } };
  const credit = creditOf(loan);
  const rows = ledger(loan, credit);
  const received = income(credit, rows, { ...close, balance: 0, paying: false }, close, servicingFee);
  const desk = deskView(loan, rows, received, 0, amount(roundHalfAway(credit.placed * rate(agentFee))));
  const accrued = rows.map(({ owner, interest, fee, cash }) => ({ owner, interest, fee, cash }));
  return { loan, desk, accrued };
}

// A note freezes the slots that lost principal at the write-off. Its
// retained share drives both the due date and the cumulative cents of
// every collection. Do not run recoveryDue on gross or pooled principal.
function collect(model: CreditModel, loan: MatchedLoan, credit: Credit, month: number, rows: Rows, pending: Claim[]) {
  const { fromMonth, toMonth } = model.config.recoveries;
  const available = loan.shares.map((s, i) => amount(s.face - Number(rows[i]?.opening)));
  return loan.claims.map((note, i) => {
    const prior = loan.claims[i - 1];
    const back = amount(Number(note.parts[0]?.face));
    const age = month - amount(note.month);
    check(note.parts.length === rows.length && note.month > credit.opened && age > 0 && age <= toMonth &&
      amount(note.event) >= 0 && (!prior || prior.month < note.month ||
        (prior.month === note.month && prior.event < note.event)) &&
      amount(note.collected) < back &&
      note.collected === Math.max(0, age - fromMonth) * recoveryDue(model, back, fromMonth));
    const due = amount(recoveryDue(model, back, age));
    const collected = amount(note.collected + due);
    check(collected <= back && (collected === back || age < toMonth));
    const parts = note.parts.slice(1).map((s) => s.face);
    const rights = sum(parts);
    check(rights === alongside(credit, back));
    const paid = (n: number) => [n, ...(rights ? divideParts(parts, alongside(credit, n)) : parts)];
    const before = paid(note.collected), after = paid(collected);
    rows.forEach((r, j) => {
      const face = Number(note.parts[j]?.face);
      available[j] = amount(Number(available[j]) - face);
      r.recovered = amount(r.recovered + amount(Number(after[j]) - Number(before[j])));
      r.claims = amount(r.claims + amount(face - Number(after[j])));
    });
    if (collected < back) pending.push({ ...note, collected });
    const participants = amount(alongside(credit, collected) - alongside(credit, note.collected));
    return { month: note.month, event: note.event, due: amount(due + participants), retained: due, participants };
  });
}

/** After the ordinary bank's credit pass. A fall before, between or
 * after events is a borrower payment (including prepayment or maturity).
 * Dispositions in the material tape are at the carrying amount of the
 * collateral after any shortfall was separately charged. */
export function serviceLedLoan(model: CreditModel, loan: MatchedLoan, receipt: LeadMonth) {
  const { id, month, begin, close, events, servicingFee } = receipt;
  const credit = creditOf(loan);
  check(id === loan.id && amount(month) === loan.month + 1 && (loan.balance > 0 || loan.claims.length > 0));
  reading(begin, credit.loan);
  reading(close, credit.loan);
  // Repricing changes the rate. Only a paying balloon may leave or
  // shrink before the credit pass (bank/material.matureMaterial).
  check(begin.paying === (credit.paying && begin.balance > 0) &&
    (credit.paying || begin.balance === credit.balance));
  const rows = ledger(loan, credit);
  const pending: Claim[] = [];
  const collections = collect(model, loan, credit, month, rows, pending);
  type Reduction = Exclude<AgentEvent['kind'], 'cured'> | 'repaid' | 'matured';
  const movements: { kind: Reduction; before: number; after: number; removed: number[] }[] = [];
  let balance = credit.balance;
  let written = 0;
  let cure: AgentEvent | undefined;

  function move(to: number, kind: Reduction, back = 0, event = 0) {
    check(amount(to) <= balance && amount(back) <= balance - to);
    if (to === balance) return;
    const next = positions(credit, to);
    const removed = rows.map((r, i) => amount(r.principal - Number(next[i])));
    movements.push({ kind, before: balance, after: to, removed });
    balance = to;
    // floor(a) - floor(b) >= floor(a - b), so the claim fits in the
    // actual write-off. Split within that cap, even at a one-cent edge.
    const claim = alongside(credit, back);
    const notes = back ? [back, ...(claim ? divideParts(removed.slice(1), claim) : removed.slice(1).map(() => 0))] : [];
    if (back) pending.push({ month, event, parts: notes.map((face) => ({ face })), collected: 0 });
    if (kind === 'forgiven') written = amount(written + sum(removed.slice(1)));
    rows.forEach((r, i) => {
      const n = Number(removed[i]);
      r.principal -= n;
      if (kind === 'repaid' || kind === 'matured') r.repaid += n;
      else if (kind === 'sold' || kind === 'taken') {
        r.disposed += n;
        if (kind === 'sold') r.proceeds += n;
        else r.inKind += n;
      } else {
        const noted = notes[i] ?? 0;
        check(noted <= n);
        r.charged += n;
        r.loss += n;
        r.noted += noted;
        r.claims = amount(r.claims + noted);
      }
    });
  }

  move(begin.balance, 'matured');
  for (const [event, e] of events.entries()) {
    check(e.loan === credit.loan && amount(e.before) > 0 && amount(e.amount) <= e.before &&
      (e.kind === 'forgiven' || e.back === undefined));
    move(e.before, 'repaid');
    if (e.kind === 'cured') {
      check(!cure && !e.amount && !begin.paying);
      cure = e;
    } else {
      check((e.kind === 'charged' || e.kind === 'sold' || e.kind === 'taken' || e.kind === 'forgiven') &&
        e.months === undefined && e.monthly === undefined);
      move(e.before - e.amount, e.kind, e.back, event);
    }
  }
  move(close.balance, 'repaid');
  const received = income(credit, rows, begin, close, servicingFee, cure);
  const next: MatchedLoan = { ...loan, month, primary: { ...close }, claims: pending,
    balance: sum(rows.map((r) => r.principal)), remaining: Math.max(1, loan.remaining - 1) };
  const desk = deskView(next, rows, received, written, 0);
  return { loan: next, rows, collections, movements, desk, closed: !next.balance && !pending.length };
}
