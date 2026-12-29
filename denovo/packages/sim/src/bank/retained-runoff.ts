/** One-month observer for retained sales and their later payments. Only
 * the ordinary loan book moves retained principal and draws credit. */
import { openPeriod } from '../accounting/ledger';
import { readLedOpening, readLedReceipt, type LedTitle } from '../businesses/led-settlement';
import { cents } from '../core/money';
import type { Rng } from '../core/rng';
import type { LossRates } from '../credit/losses';
import type { GameState } from '../game/state';
import type { LedReceipt } from '../industry/matched-book';
import type { RetainedRunoff } from '../industry/led-loans';
import { retainedBalances, serviceRetainedParts, type RetainedReceipt } from '../industry/retained-parts';
import { LATE_SLOTS, lateIn } from '../kernels/loan-grid';
import type { Catalog } from './catalog';
import { actOnRetainedLoans, beginLoanMonth, chargeOffLoans, runOffLoans,
  type BankLoanParams, type LoanQuotes, type WorkoutPlan } from './loan-book';
import { cellOf, cohortBalance, PAYING, type LoanAction, type MaterialLoan, type MaterialSettings } from './material';
import type { SaleMarket } from './sales';

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid retained runoff evidence');
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** A file as the credit pass left it: what it goes on missing is added after, when the month's interest accrues. */
const settled = (file: MaterialLoan | undefined) => file && { ...file, arrears: undefined };

type Observed = {
  title: LedTitle;
  priorFile?: MaterialLoan;
  stage: number;
  receipt: LedReceipt;
  file?: MaterialLoan;
  cell?: number;
  runoff?: RetainedRunoff;
};
type Reader = (catalog: Catalog, month: number, state?: Pick<GameState, 'bank'>) => Observed[];
// Only the live close holds the authority to read a credit pass. Never
// invoke a function supplied on an order or trust a copied calculation.
const readers = new WeakMap<object, Reader>();
export type RetainedClose = ReturnType<ReturnType<ReturnType<typeof openRetainedRunoff>['act']>['credit']>;
export function readRetainedClose(close: RetainedClose, catalog: Catalog, month: number, state?: Pick<GameState, 'bank'>) {
  const read = readers.get(close);
  check(read);
  return read(catalog, month, state);
}

/** Supply all existing titles before maturity. Use the returned functions
 * in place of the ordinary calls, leaving originations between actions
 * and payments, and assessment between payments and charge-offs. Keep
 * this transient witness off the saved and projected books. */
export function openRetainedRunoff(c: Catalog, s: GameState, titles: readonly LedTitle[],
  quarterStart: boolean, params: BankLoanParams, quotes?: LoanQuotes, firstSales: readonly number[] = []) {
  const { bank } = s, { loans, ledger } = bank, { grid, material } = loans;
  const month = openPeriod(ledger);
  const prior = structuredClone(titles);
  // Trace an unsplit file only on explicit request before actions, so
  // its first sale also needs a real opening and terminal reading.
  const requested = new Set(firstSales);
  const selected = prior.filter(t => t.loan.placements !== undefined ||
    (t.loan.primary && requested.delete(t.loan.primary.loan)));
  check(!requested.size && new Set(firstSales).size === firstSales.length);
  const tracked = new Set(selected.map(t => t.loan.id));
  check(selected.length && month === s.meta.monthIndex && material.agentEvents?.length === 0);
  // A missing file is a maturity only if beginLoanMonth removed it.
  const old = readLedOpening(s, prior);
  const files = new Map(material.loans.map(file => [file.id, file]));
  const originals = new Map<number, MaterialLoan>();
  const stock = new Map<number, number>();
  check(old.length === prior.length && files.size === material.loans.length);
  for (const [i, { loan, begin }] of old.entries()) {
    check(loan.month === month - 1 && loan.primary && begin.stage === prior[i]?.stage &&
      begin.reading.balance === loan.primary.balance && begin.reading.paying === loan.primary.paying);
    if (!tracked.has(loan.id)) continue;
    retainedBalances(c, loan);
    const file = files.get(begin.reading.loan);
    if (file) {
      originals.set(file.id, structuredClone(file));
      check(begin.reading.rate === loan.primary.rate && !file.lead && file.sbaSold === undefined &&
        file.sbaSeverity === undefined && grid.late);
      const cell = cellOf(grid, material, file);
      const key = cell * (LATE_SLOTS + 1) + file.stage + 1;
      const available = file.stage === PAYING ? Number(grid.balance[cell]) - lateIn(grid.late, cell)
        : Number(grid.late[cell * LATE_SLOTS + file.stage]);
      const amount = cents((stock.get(key) ?? 0) + file.balance);
      check(amount <= cents(available));
      stock.set(key, amount);
    }
  }
  beginLoanMonth(c, loans, ledger, month, quarterStart, params, quotes);
  const opening = readLedOpening(s, prior);
  type Phase = 'actions' | 'payments' | 'credit' | 'closed';
  let phase: Phase = 'actions';
  function current(expected: Phase) {
    check(phase === expected && s.bank === bank && s.bank.loans === loans && loans.grid === grid && loans.material === material &&
      s.bank.ledger === ledger && openPeriod(ledger) === month && month === s.meta.monthIndex && same(prior, titles));
  }

  function act(settings: MaterialSettings, actions: readonly LoanAction[], draws: Rng | null, market?: SaleMarket) {
    current('actions');
    check(same(opening, readLedOpening(s, prior)));
    const departures = new Map<number, number>();
    const done = actOnRetainedLoans(c, loans, ledger, month, settings, actions, draws, opening, market, departures);
    const actionEvents = structuredClone(material.agentEvents);
    const rows = selected.map(title => {
      const item = opening.find(x => x.loan.id === title.loan.id);
      check(item);
      const { begin } = item, id = begin.reading.loan;
      const workout = done.applied.find(x => x.loan === id);
      const left = begin.reading.balance - (workout?.written ?? 0);
      const exited = departures.has(id);
      if (exited) check(departures.get(id) === left && left > 0);
      const before = exited ? 0 : left;
      const file = material.loans.find(x => x.id === id);
      check((file?.balance ?? 0) === before && (!file || file.stage === (workout ? PAYING : begin.stage)));
      const runoff: RetainedRunoff = { loan: id, month, before, afterScheduled: before, after: before,
        ...(exited && { exited: true as const }) };
      return { title, begin, workout, file, snapshot: structuredClone(file), runoff };
    });
    phase = 'payments';

    function unchanged() {
      check(same(actionEvents, material.agentEvents));
      for (const { file, snapshot, runoff } of rows) {
        check(file === material.loans.find(x => x.id === runoff.loan) && same(file, snapshot));
      }
    }

    function pay(speeds?: ArrayLike<number>) {
      current('payments');
      unchanged();
      const scheduled = new Float64Array(grid.cells), prepaid = new Float64Array(grid.cells);
      const held = new Map<number, number>();
      for (const { file } of rows) {
        if (!file) continue;
        const cell = cellOf(grid, material, file);
        const key = cell * (LATE_SLOTS + 1) + file.stage + 1;
        const total = cents((held.get(key) ?? 0) + file.balance);
        held.set(key, total);
        if (file.stage !== PAYING) check(total <= Number(grid.late?.[cell * LATE_SLOTS + file.stage]));
      }
      runOffLoans(c, loans, ledger, month, params, speeds, { scheduled, prepaid, observe(before, after) {
        for (const row of rows) {
          const { file, runoff } = row;
          if (!file || file.stage !== PAYING) continue;
          const cell = cellOf(grid, material, file);
          const was = cents(Number(before[cell])), left = cents(Number(after[cell]));
          const due = cents(Number(scheduled[cell])), early = cents(Number(prepaid[cell]));
          check(was >= Number(held.get(cell * (LATE_SLOTS + 1))) && was > 0 &&
            due >= 0 && early >= 0 && left >= 0 && was - due - early === left);
          // Both floors use the original denominator, even when a
          // scheduled cent changes the later prepayment's allocation.
          const afterScheduled = cohortBalance(runoff.before, was, was - due);
          check(file.balance === cohortBalance(runoff.before, was, left));
          row.runoff = { ...runoff, afterScheduled, after: file.balance };
        }
      } });
      for (const row of rows) {
        check((row.file?.balance ?? 0) === row.runoff.after);
        if (!row.runoff.after) row.file = undefined;
        row.snapshot = structuredClone(row.file);
      }
      phase = 'credit';
    }

    function credit(rates?: LossRates, draws?: Rng | null, plan?: WorkoutPlan) {
      current('credit');
      unchanged();
      chargeOffLoans(c, loans, ledger, month, rates, draws, plan);
      phase = 'closed';
      function read(row: typeof rows[number]) {
        const { title, begin, workout, runoff } = row;
        const { close, receipt } = readLedReceipt(c, s, title, begin, !!workout);
        check((!workout || same(workout.event, receipt.events[0])) &&
          (!close.reading.balance || close.modified === (!!workout || begin.modified)));
        return { title, stage: close.stage, receipt: { ...receipt, runoff } };
      }
      const evidence = structuredClone(rows.map(read));
      const terminal = rows.map(row => structuredClone(material.loans.find(x => x.id === row.runoff.loan)));
      // Do not accept an internally plausible replacement schedule,
      // even when its start, terminal cash and product totals agree.
      function verified(title: LedTitle, receipt: RetainedReceipt) {
        current('closed');
        const index = rows.findIndex(x => x.title.loan.id === title.loan.id);
        const row = rows[index], sealed = evidence[index];
        check(row && sealed && same(settled(terminal[index]), settled(material.loans.find(x => x.id === row.runoff.loan))) &&
          same(read(row), sealed) && same(title, sealed.title) && same(receipt, sealed.receipt));
        // Keep even nested terms in the returned loan separate from the
        // private evidence in case the same close is read again.
        const { title: { loan }, receipt: observed } = sealed;
        const { workout } = row, { runoff } = observed;
        if (!workout || !runoff.exited) return { loan, observed, runoff };

        // Only the action loop can witness a late borrower returning to
        // paying and then leaving on a collateral call. No kernel cents
        // moved. For basis and cash, apply the actual departure as a full
        // prepayment after the cut, leaving the zero readings on the tape.
        const paid = departures.get(runoff.loan);
        check(actionEvents && same(actionEvents, material.agentEvents?.slice(0, actionEvents.length)) &&
          workout.loan === runoff.loan && workout.month === month && workout.stage === row.begin.stage &&
          workout.before === observed.begin.balance && workout.product === loan.listing.lot.product &&
          paid !== undefined && paid > 0 && paid === workout.before - workout.written &&
          !observed.close.balance && !runoff.before && !runoff.afterScheduled && !runoff.after);
        const payoff = { loan: runoff.loan, month, before: paid, afterScheduled: paid, after: 0 };
        return { loan, observed, runoff: payoff };
      }
      function service(title: LedTitle, receipt: RetainedReceipt) {
        const { loan, observed, runoff } = structuredClone(verified(title, receipt));
        return serviceRetainedParts(c, loan, { ...observed, runoff });
      }
      function initialReceipt({ title, stage, receipt }: typeof evidence[number]) {
        const { runoff, ...primary } = receipt;
        check(runoff);
        return { title, stage, receipt: primary };
      }
      const dated = evidence.filter(x => x.title.loan.placements !== undefined);
      const initial = evidence.filter(x => x.title.loan.placements === undefined).map(initialReceipt);
      const close = { evidence: structuredClone(dated), initial: structuredClone(initial), service };
      readers.set(close, (catalog, at, state) => {
        check((!state || state === s) && catalog === c && at === month && close.service === service &&
          same(close.evidence, dated) && same(close.initial, initial));
        return structuredClone(evidence.map((item, i) => {
          const { title, stage, receipt } = item;
          const { runoff } = verified(title, receipt);
          const file = terminal[i];
          const priorFile = originals.get(receipt.begin.loan);
          if (state && file) check(files.get(file.id) === material.loans.find(x => x.id === file.id));
          return { title, stage, ...(priorFile && { priorFile }), ...(file && { file, cell: cellOf(grid, material, file) }),
            ...(title.loan.placements ? { receipt, runoff } : { receipt: initialReceipt(item).receipt }) };
        }));
      });
      return close;
    }
    return { ...structuredClone(done), traced: new Set(rows.map(x => x.runoff.loan)), pay, credit };
  }
  return { opening: structuredClone(opening), act };
}
