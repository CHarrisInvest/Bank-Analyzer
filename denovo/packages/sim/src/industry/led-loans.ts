/** Funded primary syndications (07 §§8,11,17, 9.26.2/6/35). The material
 * loan drives every slot. Slot zero is evidence of the retained piece,
 * already handled by the ordinary bank book. Only the desk takes fees. */
import { alongside, basisPortion, claims, divideParts, groupedParts, held, others, type AgentEvent, type Credit, type Serviced } from '../businesses/syndication-book';
import { cents, roundHalfAway } from '../core/money';
import { recoveryDue } from '../credit/delinquency';
import type { CreditModel } from '../credit/model';
import type { Claim, MatchedLoan, MatchedShare, RetainedPlacement } from './matched-loans';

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
function creditOf(loan: MatchedLoan, split = false): Credit {
  check(split === (loan.placements !== undefined));
  const { listing, shares, primary, month, claims } = loan;
  const { lot, borrower, month: opened } = listing;
  const lead = shares[0];
  check(primary && lead && lead.original === 'player' && lot.owner === 'player' &&
    lot.material !== undefined && amount(lot.material) > 0 && lot.agent !== undefined && amount(lot.agent) >= 0 &&
    listing.right === 'part' && !listing.outside && !lot.whole && !!borrower &&
    loan.id === `${opened}:lot:player:loan:${lot.material}:part` && amount(month) >= amount(opened) &&
    Number.isFinite(loan.remaining) && loan.remaining > 0);
  reading(primary, lot.material);
  const first = loan.placements?.[0]?.first ?? shares.length;
  for (const [i, s] of shares.slice(0, first).entries()) {
    // Every part is for its face. A participant may have been paid some of
    // the arrangement fee, and then stands under it until it is repaid.
    check(amount(s.face) > 0 && amount(s.cost) > 0 && s.cost <= s.face && (i || s.cost === s.face) &&
      Number.isFinite(s.price) && s.price > 0 && s.price <= 1 && s.cost === roundHalfAway(s.face * s.price) &&
      s.basis <= 0 && cents(s.basis) >= s.cost - s.face && (month !== opened || s.basis === s.cost - s.face) &&
      (s.owner === 'player' || s.owner === 'outside' || amount(s.owner) >= 0));
  }
  let prior = -1;
  const parts = shares.slice(1, first).map(({ original, face }) => {
    check(typeof original === 'number' && amount(original) > prior);
    prior = original;
    return { member: original, original: face };
  });
  const placed = sum(parts.map((p) => p.original));
  check(placed > 0 && placed === lot.partial && amount(lead.face + placed) === lot.principal &&
    primary.balance <= lead.face && (month !== opened || (primary.balance === lead.face && primary.paying && !claims.length)));
  const notes = claims.map((n) => ({ month: n.month, back: amount(Number(n.parts[0]?.face)), collected: n.collected }));
  const placements = loan.placements?.map(({ month, retained, placed, first, count }) => ({
    month, retained, placed, parts: shares.slice(first, first + count).map(({ original, face }) => {
      check(typeof original === 'number');
      return { member: original, original: face };
    }),
  }));
  return { primary: true, ...(placements ? { placements } : {}), loan: lot.material, borrower, product: lot.product, tier: lot.tier, opened,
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
  check(sum(balances) === loan.balance && loan.shares.every(({ basis }, i) => {
    const face = Number(balances[i]);
    return !basis || (face > 0 && amount(face + basis) >= 0);
  }));
  return balances;
}

export function retainedTicket(month: number, material: number) {
  return `${month}:lot:player:loan:${material}`;
}

function validateGroup(shares: readonly MatchedShare[], sale: RetainedPlacement, month: number) {
  let last = -1, sold = 0;
  for (const s of shares) {
    check(typeof s.original === 'number' && amount(s.original) > last &&
      (s.owner === 'outside' || (typeof s.owner === 'number' && amount(s.owner) >= 0)) &&
      amount(s.face) > 0 && Number.isFinite(s.price) && s.price > 0 &&
      amount(s.cost) > 0 && s.cost === roundHalfAway(s.face * s.price));
    last = s.original;
    sold = amount(sold + s.face);
    const initial = s.cost - s.face;
    check(cents(s.basis) >= Math.min(initial, 0) && s.basis <= Math.max(initial, 0) &&
      (month !== sale.month || s.basis === initial));
  }
  check(sold === sale.placed);
}

// Reconstitute what each earlier contract sees. Both the aggregate
// floor and each nested split are monotone. After adding a later part
// back to the retained face, that sum is monotone too.
function entitlements(loan: MatchedLoan, retained: number, groups: readonly RetainedPlacement[]) {
  const { shares, listing } = loan;
  const amounts = [amount(retained)];
  let gross = retained;
  for (let i = groups.length - 1; i >= 0; i--) {
    const p = groups[i];
    check(p);
    const part = others({ retained: p.retained, placed: p.placed }, gross);
    const weights = shares.slice(p.first, p.first + p.count).map(s => s.face);
    divideParts(weights, part).forEach((value, j) => { amounts[p.first + j] = value; });
    gross = amount(gross + part);
  }
  const first = loan.placements?.[0]?.first ?? shares.length;
  const placed = listing.lot.partial;
  const original = others({ placed, retained: listing.lot.principal - placed }, gross);
  divideParts(shares.slice(1, first).map(s => s.face), original)
    .forEach((value, j) => { amounts[j + 1] = value; });
  return { amounts, gross, whole: amount(gross + original) };
}

/** Read a serviced close or a subsequent reduction in retained cents.
 * A hypothetical reduction moves no basis and makes no accounting entry. */
export function retainedPositions(loan: MatchedLoan, at?: number) {
  const { placements, shares, primary, listing, month, ...rest } = loan;
  check(primary && (placements === undefined || (Array.isArray(placements) && placements.length)));
  const { lot, grade } = listing;
  check(Array.isArray(shares) && Array.isArray(loan.claims) && shares[0]?.owner === 'player' &&
    shares.slice(1).every(s => s.owner !== 'player') && typeof listing.borrower === 'string' &&
    listing.outside === false && lot.whole === false && lot.agent !== undefined && amount(lot.agent) > 0 &&
    amount(lot.product) >= 0 && amount(lot.tier) >= 0 && amount(lot.cell) >= 0 && lot.bucket === 0 &&
    grade !== undefined && amount(grade) >= 0 && rate(lot.coupon) >= 0 && rate(listing.monthlyLoss) >= 0 &&
    rate(lot.remaining) > 0 && loan.remaining === Math.max(1, lot.remaining - (month - listing.month)));
  const groups = placements ?? [];
  const first = groups[0]?.first ?? shares.length;
  const initial = shares.slice(0, first);
  let prior = listing.month, slot = amount(first), limit = amount(Number(initial[0]?.face));
  check(first > 1 && first <= shares.length);
  for (const [i, p] of groups.entries()) {
    check(p.ticket === retainedTicket(p.month, primary.loan) && amount(p.month) > prior && p.month <= month &&
      p.first === slot && amount(p.count) > 0 && p.count <= shares.length - slot &&
      amount(p.retained) > 0 && amount(p.placed) > 0 && p.retained <= limit - p.placed &&
      amount(p.whole) > 0);
    validateGroup(shares.slice(slot, slot + p.count), p, month);
    // The previous contracts must have owed precisely the recorded
    // whole just before this particular sale, even after earlier runoff.
    let before = amount(p.retained + p.placed);
    for (let j = i - 1; j >= 0; j--) {
      const earlier = groups[j];
      check(earlier);
      before = amount(before + others({ retained: earlier.retained, placed: earlier.placed }, before));
    }
    check(before + others({ retained: Number(initial[0]?.face), placed: listing.lot.partial }, before) === p.whole);
    prior = p.month;
    limit = p.retained;
    slot += p.count;
  }
  check(slot === shares.length && amount(primary.balance) <= limit && (prior !== month || primary.balance === limit));
  const current = entitlements(loan, primary.balance, groups);
  check(current.whole === amount(loan.balance));
  // Check the original par contract against its own gross retained
  // reading. Later buyers cannot change its ticket, terms or par slots.
  const source = { ...rest, shares: initial, primary: { ...primary, balance: current.gross }, listing, month };
  const original = ledBalances(source);
  check(original.every((face, i) => !i || face === current.amounts[i]));
  for (let i = first; i < shares.length; i++) {
    const face = Number(current.amounts[i]), basis = Number(shares[i]?.basis);
    amount(face + basis);
    check(face > 0 || !basis);
  }
  if (placements) {
    const credit = creditOf(loan, true);
    check(prior !== month || primary.paying);
    loan.claims.forEach((note, i) => {
      check(amount(note.month) <= month && note.event === 0 && Array.isArray(note.parts) &&
        note.parts.length === shares.length && note.parts[0] && amount(note.collected) < amount(note.parts[0].face) &&
        (note.month < month || !note.collected));
      checkReduction(credit, note, loan.claims[i - 1]);
    });
  }
  if (at === undefined || at === primary.balance) return { source, amounts: current.amounts };
  check(amount(at) < primary.balance);
  return { source, amounts: entitlements(loan, at, groups).amounts };
}

function checkReduction(credit: Credit, note: Claim, prior?: Claim) {
  const back = amount(Number(note.parts[0]?.face));
  const parts = note.parts.slice(1).map(s => amount(s.face));
  // A credit carrying a claim cannot be sold. Every group must
  // already have existed when this note was created.
  const last = credit.placements?.at(-1);
  const cut = note.reduction;
  check(last && note.month > (prior?.month ?? last.month) && cut && amount(cut.before) <= (prior?.reduction?.after ?? last.retained) &&
    amount(cut.after) >= credit.balance && back <= cut.before - cut.after);
  const afterCut = held(credit, cut.after);
  const removed = held(credit, cut.before).map((value, j) => amount(value - Number(afterCut[j])));
  const expected = groupedParts(credit, back, removed);
  check(parts.length === expected.length && parts.every((face, j) => face === expected[j] && face <= Number(removed[j])));
}

function ledger(loan: MatchedLoan, credit: Credit) {
  const balances = checkedBalances(loan, credit);
  return loan.shares.map(({ owner, basis }, slot) => {
    const principal = amount(Number(balances[slot]));
    return { slot, owner, opening: principal, principal, basis, interest: 0, fee: 0,
      repaid: 0, charged: 0, loss: 0, disposed: 0, proceeds: 0, inKind: 0, gain: 0,
      noted: 0, recovered: 0, claims: 0, accretion: 0, cash: 0 };
  });
}
type Rows = ReturnType<typeof ledger>;

// Match the grid's weighted endpoints, rounding the aggregate participant
// accrual once. Attribute each endpoint's cents to actual holders there.
// Those who took their parts as the loan was made have its rate whole: the
// borrower pays the agent's fee on what they hold on top of it. A part sold
// later was priced less that fee, which comes out of its interest.
// Cure cash is additional: the holders' share of what the material event says the piece paid.
function income(credit: Credit, rows: Rows, begin: LeadReading, close: LeadReading,
  servicingFee: number, cure?: AgentEvent) {
  rate(servicingFee);
  const start = begin.paying ? begin.balance : 0, end = close.paying ? close.balance : 0;
  const average = (a: number, b: number) => amount(roundHalfAway((a * begin.rate + b * close.rate) * (1 / 24)));
  const lead = rows[0];
  check(lead);
  const retainedAccrual = average(start, end);
  lead.interest = retainedAccrual;
  const original = credit.parts.length;
  const base = cure ? amount(cure.before) : 0, months = cure ? amount(Number(cure.months)) : 0, missed = cure ? rate(Number(cure.interest)) : 0;
  check(!cure || months > 0);
  const slots = { opening: held(credit, start), closing: held(credit, end), cured: cure ? held(credit, base) : [] };
  let accrual = 0, catchUp = 0;
  for (const later of credit.placements ? [false, true] : [false]) {
    const from = later ? original : 0, group = (all: readonly number[]) => (later ? all.slice(original) : all.slice(0, original));
    const opening = group(slots.opening), closing = group(slots.closing), cured = group(slots.cured);
    const pay = (parts: readonly number[], net: number) => {
      if (net) divideParts(parts, net).forEach((paid, i) => {
        const row = rows[from + i + 1];
        check(row);
        row.interest = amount(row.interest + paid);
      });
    };
    // What the borrower pays on a group's parts, and what of it is the agent's.
    const split = (interest: number, fee: number) => (later ? { paid: interest, fee: Math.min(interest, fee) } : { paid: amount(interest + fee), fee });
    const first = sum(opening), last = sum(closing);
    const month = split(average(first, last), amount(roundHalfAway((first + last) * (1 / 24) * servicingFee)));
    const net = month.paid - month.fee;
    const fromStart = net ? Math.min(net, roundHalfAway(net * ((first * begin.rate) /
      (first * begin.rate + last * close.rate)))) : 0;
    pay(opening, fromStart);
    pay(closing, net - fromStart);
    accrual = amount(accrual + month.paid);
    lead.fee = amount(lead.fee + month.fee);
    if (cure) {
      const theirs = sum(cured);
      const back = split(amount(roundHalfAway(theirs * (missed / base))), amount(roundHalfAway(theirs * months / 12 * servicingFee)));
      pay(cured, back.paid - back.fee);
      catchUp = amount(catchUp + back.paid);
      lead.fee = amount(lead.fee + back.fee);
    }
  }
  if (cure) lead.interest = amount(lead.interest + roundHalfAway(missed));
  for (const r of rows) {
    // The bank's ordinary accrual remains receivable until next month's
    // collection. The agent remits the participants' net receipt at 11a.
    const receipt = r.slot ? r.interest : r.interest - retainedAccrual;
    r.cash = sum([receipt, r.fee, r.repaid, r.proceeds, r.recovered]);
  }
  return { accrual, catchUp, interest: amount(accrual + catchUp), skim: lead.fee };
}

function deskView(loan: MatchedLoan, rows: Rows, received: ReturnType<typeof income>, written: number, fee: number) {
  const credit = creditOf(loan, !!loan.placements);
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
    if (credit.placements) checkReduction(credit, note, prior);
    const paid = (n: number) => [n, ...groupedParts(credit, n, parts)];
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

/** On the retained route, the caller authenticates these observations
 * against runOffLoans, separately from maturity and material actions.
 * A secure-action exit pays in full before runoff. Workouts precede
 * runoff and the credit pass follows it. All readings are slot zero. */
export interface RetainedRunoff {
  readonly loan: number;
  readonly month: number;
  readonly before: number;
  readonly afterScheduled: number;
  readonly after: number;
  readonly exited?: true;
}

/** After the ordinary bank's credit pass. A fall before, between or
 * after events is a borrower payment (including prepayment or maturity).
 * Dispositions in the material tape are at the carrying amount of the
 * collateral after any shortfall was separately charged. */
export function serviceLedLoan(model: CreditModel, loan: MatchedLoan, receipt: LeadMonth) {
  check(loan.placements === undefined);
  return closeLedMonth(model, loan, receipt);
}

/** Internal arithmetic for both routes. The retained caller supplies
 * validation before and after, including all basis and sale terms. */
function closeLedMonth(model: CreditModel, loan: MatchedLoan, receipt: LeadMonth, runoff?: RetainedRunoff) {
  const { id, month, begin, close, events, servicingFee } = receipt;
  const credit = creditOf(loan, !!runoff);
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
  type Reduction = Exclude<AgentEvent['kind'], 'cured'> | 'repaid' | 'matured' | 'scheduled' | 'prepaid';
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
    const notes = back ? [back, ...groupedParts(credit, back, removed.slice(1))] : [];
    if (back) pending.push({ month, event, parts: notes.map((face) => ({ face })), collected: 0,
      ...(runoff ? { reduction: { before: Number(removed[0]) + to, after: to } } : {}) });
    if (kind === 'forgiven') written = amount(written + sum(removed.slice(1)));
    rows.forEach((r, i) => {
      const n = Number(removed[i]);
      if (!n) {
        check(!notes[i]);
        return;
      }
      const release = kind === 'scheduled' && n < r.principal
        ? Math.min(0, r.basis + (r.principal - n)) : r.basis ? basisPortion(r.basis, n, r.principal) : 0;
      r.basis -= release;
      r.principal -= n;
      if (kind === 'repaid' || kind === 'matured' || kind === 'scheduled' || kind === 'prepaid') {
        r.repaid += n;
        r.accretion = cents(r.accretion - release);
      } else if (kind === 'sold' || kind === 'taken') {
        r.disposed += n;
        r.gain = cents(r.gain - release);
        if (kind === 'sold') r.proceeds += n;
        else r.inKind += n;
      } else {
        const noted = notes[i] ?? 0;
        check(noted <= n);
        r.charged += n;
        r.loss = amount(r.loss + amount(n + release));
        r.noted += noted;
        r.claims = amount(r.claims + noted);
      }
    });
  }

  move(begin.balance, 'matured');
  function repay() {
    if (!runoff) return;
    const { before, afterScheduled, after, exited } = runoff;
    if (exited !== undefined) {
      check(exited === true && begin.paying && !events.length && !close.balance && !before);
      move(0, 'prepaid');
    }
    check(before === balance);
    move(afterScheduled, 'scheduled');
    move(after, 'prepaid');
  }
  const workout = events[0]?.kind === 'forgiven';
  if (!workout) repay();
  for (const [event, e] of events.entries()) {
    check(e.loan === credit.loan && amount(e.before) > 0 && amount(e.amount) <= e.before &&
      (e.kind === 'forgiven' || e.back === undefined));
    if (runoff) check(balance === e.before);
    else move(e.before, 'repaid');
    if (e.kind === 'cured') {
      check(!cure && !e.amount && !begin.paying);
      cure = e;
    } else {
      check((e.kind === 'charged' || e.kind === 'sold' || e.kind === 'taken' || e.kind === 'forgiven') &&
        e.months === undefined && e.interest === undefined);
      move(e.before - e.amount, e.kind, e.back, event);
    }
  }
  if (workout) repay();
  if (runoff) check(balance === close.balance);
  else move(close.balance, 'repaid');
  const shares = loan.shares.map((s, i) => {
    const r = rows[i];
    check(r);
    // With the month's own schedule known, a discount or a premium also runs
    // off by time. Without it, by what is repaid.
    if (runoff && close.paying && r.principal && r.basis) {
      const release = basisPortion(r.basis, 1, amount(Math.ceil(loan.remaining)));
      r.basis -= release;
      r.accretion = cents(r.accretion - release);
    }
    check(amount(r.principal + r.basis) + r.repaid + r.loss + r.proceeds + r.inKind ===
      r.opening + s.basis + r.accretion + r.gain);
    return { ...s, basis: r.basis };
  });
  const received = income(credit, rows, begin, close, servicingFee, cure);
  const next: MatchedLoan = { ...loan, shares, month, primary: { ...close }, claims: pending,
    balance: sum(rows.map((r) => r.principal)), remaining: Math.max(1, loan.remaining - 1) };
  const desk = deskView(next, rows, received, written, 0);
  return { loan: next, rows, collections, movements, desk, closed: !next.balance && !pending.length };
}

/** Attach opening and closing balance checks without a runtime import
 * back into the settlement graph. No changes to the old service entry. */
export function retainedServicer<C>(balances: (context: C, loan: MatchedLoan) => readonly number[]) {
  function view(context: C, loan: MatchedLoan) {
    const actual = balances(context, loan);
    const credit = creditOf(loan, true);
    const positions = checkedBalances(loan, credit);
    check(actual.length === positions.length && actual.every((n, i) => n === positions[i]));
    return credit;
  }
  function service(context: C, model: CreditModel, loan: MatchedLoan, receipt: LeadMonth, runoff: RetainedRunoff) {
    view(context, loan);
    check(runoff && runoff.loan === receipt.begin.loan && runoff.month === receipt.month);
    const result = closeLedMonth(model, loan, receipt, runoff);
    const actual = balances(context, result.loan);
    check(actual.length === result.rows.length && actual.every((n, i) => n === result.rows[i]?.principal));
    return result;
  }
  return { view, service };
}
