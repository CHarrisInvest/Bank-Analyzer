/**
 * A reckoning of the group's books apart from the engine's own checks (Phase 9, Stage 36, unit B): the ledgers of the bank, its holding
 * company and every company they own are added up from their journals month by month, and the group from those. It reads what was posted
 * and what each business wrote down, and calls no total, no elimination and no invariant of the engine. Cents throughout.
 */
import type { BankConfig } from '@denovo/config';
import type { createEngine, GameState } from '../src/index';
import type { Ledger } from '../src/accounting/ledger';
import { parentCatalog } from '../src/corporate/books';

type Engine = ReturnType<typeof createEngine>;
/** Accounts between the books of one group, by their code: shares in a company, in the bank, its dividend, its advance and the other side of each. */
const [HELD, BANK, DUE, CREDIT, OWED] = ['1690', '1650', '1651', '1652', '2231'];
const CASH = ['1110', '1120'];
const [CLAIMS, RESERVES] = ['8396', '2382'];
/** What an owner takes up of the companies and the bank it owns: no result of its own. */
const TAKEN = ['entity.pickup', 'parent.equityMethod'];
const FIRST = { asset: '1', liability: '2', equity: '3' } as const;
type Kind = keyof typeof FIRST;

interface Book {
  readonly name: string;
  readonly ledger: Ledger;
}
interface Month {
  readonly name: string;
  /** Every account as it now stands, by code, debit above nothing. */
  readonly now: Map<string, number>;
  /** What the month did, by source and account, the engine's own closing entries left out. */
  readonly lines: readonly { readonly source: string; readonly code: string; readonly amount: number; readonly subsidiary: number | undefined }[];
  readonly result: number;
  /** The same without what it takes up of others. */
  readonly own: number;
}
export interface Own {
  /** The books of the month just closed, and what of them does not add up: nothing, where all is well. */
  close(s: GameState): readonly string[];
  /** The month last closed, by the name of a book. */
  readonly books: Map<string, Month>;
  readonly group: { assets: number; cash: number; equity: number; result: number };
}

const sum = <T>(xs: Iterable<T>, f: (x: T) => number) => {
  let n = 0;
  for (const x of xs) n += f(x);
  return n;
};
export const accounts = (engine: Engine) => parentCatalog(engine.catalog).chart.leaves.map((leaf) => leaf.code);

/** Follows one game from where it stands. Each later month is reckoned from the close before, which it keeps. */
export function ownBooks(engine: Engine, config: BankConfig, from: GameState): Own {
  const codes = accounts(engine);
  const books = new Map<string, Month>();
  const group = { assets: 0, cash: 0, equity: 0, result: 0 };
  /** What each owner carries a company at, by the company's number: every entry on it since it was formed. */
  const carried = new Map<number, number>();
  const lent = new Map<number, number>();
  const before = new Map<string, Map<string, number>>();
  const reserved = new Map<number, number>();
  let premises: Pick<GameState['premises'], 'assets' | 'offices'> = structuredClone({ assets: from.premises.assets, offices: from.premises.offices });

  const list = (s: GameState): Book[] => [
    { name: 'bank', ledger: s.bank.ledger },
    ...(s.organization.parent ? [{ name: 'parent', ledger: s.organization.parent.ledger }] : []),
    ...(s.entityBooks?.children ?? []).map((x) => ({ name: String(x.scope), ledger: x.ledger })),
  ];
  const stands = (ledger: Ledger) => new Map(Array.from(ledger.balances, (n, leaf) => [codes[leaf] ?? '?', n]));
  const of = (kind: Kind, now: Map<string, number>) => sum(now, ([code, n]) => (code.startsWith(FIRST[kind]) ? n : 0));
  const at = (now: Map<string, number> | undefined, code: string) => now?.get(code) ?? 0;
  /** Income, expense and other comprehensive income: whatever is no part of the balance sheet. A gain above nothing. */
  const flows = (lines: Month['lines']) => -sum(lines, (x) => ('123'.includes(x.code.charAt(0)) ? 0 : x.amount));

  function start(s: GameState) {
    for (const { name, ledger } of list(s)) before.set(name, stands(ledger));
    for (const x of s.entityBooks?.children ?? []) {
      carried.set(x.id, sum(stands(x.ledger), ([code, n]) => (code.startsWith('3') ? -n : 0)));
      lent.set(x.id, x.history.at(-1)?.order?.action === 'advance' ? Number(x.history.at(-1)?.order?.amount) : 0);
    }
    for (const d of s.entityBooks?.insurers ?? []) reserved.set(d.id, sum(d.history.at(-1)?.work?.reserves ?? [], (n) => n));
  }

  /** One book: the last close and the month's entries, account by account. */
  function reckon({ name, ledger }: Book, period: number, wrong: (text: string) => void): Month {
    const was = before.get(name) ?? new Map<string, number>();
    const lines: { source: string; code: string; amount: number; subsidiary: number | undefined }[] = [];
    const expected = new Map(was);
    // The parent opens on the shares of the bank exchanged for its own, in the month before its first.
    const opens = !before.has(name);
    for (const entry of ledger.journal) {
      if (entry.period !== period && !(opens && entry.period < period)) continue;
      let whole = 0;
      for (const line of entry.lines) {
        const code = codes[line.account] ?? '?';
        whole += line.amount;
        expected.set(code, at(expected, code) + line.amount);
        if (entry.phase !== 'close' && entry.period === period) lines.push({ source: entry.source, code, amount: line.amount, subsidiary: line.dims?.subsidiary === undefined ? undefined : Number(line.dims.subsidiary) });
      }
      if (whole) wrong(`${name}: ${entry.source} is out by ${whole}`);
    }
    const now = stands(ledger);
    for (const [code, n] of now) {
      if (n !== at(expected, code)) wrong(`${name}: account ${code} stands at ${n} and its entries come to ${at(expected, code)}`);
      if (!'123'.includes(code.charAt(0)) && n) wrong(`${name}: account ${code} is left open at ${n}`);
    }
    if (of('asset', now) + of('liability', now) + of('equity', now)) wrong(`${name}: assets, debts and equity are out by ${of('asset', now) + of('liability', now) + of('equity', now)}`);
    for (const code of CASH) if (at(now, code) < 0) wrong(`${name}: cash in ${code} is ${at(now, code)}`);
    const result = flows(lines);
    const straight = -sum(lines, (x) => (x.code.startsWith('3') ? x.amount : 0));
    const moved = -(of('equity', now) - of('equity', was));
    if (!opens && moved !== result + straight) wrong(`${name}: equity moved by ${moved}, its result and what was posted to it come to ${result + straight}`);
    before.set(name, now);
    return { name, now, lines, result, own: flows(lines.filter((x) => !TAKEN.includes(x.source))) };
  }

  /** What an owner's entries have a company standing at, against the company's own equity; and an advance that is out. */
  function owners(s: GameState, wrong: (text: string) => void) {
    for (const x of s.entityBooks?.children ?? []) {
      const owner = books.get(x.owner === 1 ? 'bank' : 'parent');
      const mine = owner?.lines.filter((line) => line.code === HELD && line.subsidiary === x.id) ?? [];
      carried.set(x.id, (carried.get(x.id) ?? 0) + sum(mine, (line) => (line.source === 'entity.advance' ? 0 : line.amount)));
      const advanced = books.get('bank')?.lines.filter((line) => line.code === HELD && line.subsidiary === x.id && line.source === 'entity.advance') ?? [];
      lent.set(x.id, (lent.get(x.id) ?? 0) + sum(advanced, (line) => line.amount));
      const equity = -of('equity', books.get(String(x.scope))?.now ?? new Map());
      if (carried.get(x.id) !== equity) wrong(`company ${x.scope}: its owner has it at ${carried.get(x.id)} and it is worth ${equity}`);
    }
    const parent = books.get('parent')?.now;
    if (!parent) return;
    const worth = -of('equity', books.get('bank')?.now ?? new Map()) + at(books.get('bank')?.now, '3130');
    if (at(parent, BANK) !== worth) wrong(`the holding company has the bank at ${at(parent, BANK)} and it is worth ${worth}`);
    if (at(parent, OWED) !== -at(books.get('bank')?.now, CREDIT)) wrong('the bank’s credit to its holding company differs on their two books');
  }

  /** The books added up, less what one of them owes or owns of another. */
  function whole(s: GameState, period: number, wrong: (text: string) => void) {
    const all = [...books.values()];
    const top = books.get('parent') ?? books.get('bank');
    const between = sum(carried.values(), (n) => n) + sum(lent.values(), (n) => n);
    // What a processor owes the bank for people lent: on one book as a claim, on the other as a debt. What an insurer owes the group's agency
    // is taken off what agents owe the insurer, so that it is in the sum of the books' assets once with each sign, and needs nothing here.
    const claims = sum(s.entityBooks?.dataServices ?? [], (d) => d.history.findLast((h) => h.month === period)?.owed ?? 0);
    const parent = books.get('parent')?.now;
    group.assets = sum(all, (x) => of('asset', x.now)) - between - claims - at(parent, BANK) - at(parent, DUE) - at(books.get('bank')?.now, CREDIT);
    group.cash = sum(all, (x) => at(x.now, '1110') + at(x.now, '1120'));
    group.equity = -of('equity', top?.now ?? new Map());
    group.result = sum(all, (x) => x.own);
    const { balance, income } = engine.statements(s, { scope: parent ? 'consolidated' : 'company', span: 'month' });
    const debts = -sum(all, (x) => of('liability', x.now)) - sum(lent.values(), (n) => n) - claims - at(parent, DUE) - at(books.get('bank')?.now, CREDIT);
    const preferred = parent ? -at(books.get('bank')?.now, '3130') : 0;
    if (Number(balance.totalAssets) !== group.assets) wrong(`the group’s assets are ${balance.totalAssets} and its books come to ${group.assets}`);
    if (Number(balance.totalEquity) !== group.equity + preferred) wrong(`the group’s equity is ${balance.totalEquity} and its owner’s book says ${group.equity + preferred}`);
    if (group.assets !== debts + group.equity + preferred) wrong(`the group’s assets less its debts are ${group.assets - debts} and its equity ${group.equity + preferred}`);
    const { netIncome, otherComprehensiveIncome } = income.totals;
    if (Number(netIncome) + Number(otherComprehensiveIncome) !== group.result) wrong(`the group’s result is ${Number(netIncome) + Number(otherComprehensiveIncome)} and its books’ own come to ${group.result}`);
    if (top && top.result !== group.result) wrong(`the owner’s result is ${top.result} and all books’ own come to ${group.result}`);
  }

  /** Each loss in one book, in one month, for one cause. */
  function losses(s: GameState, period: number, wrong: (text: string) => void) {
    const bank = books.get('bank');
    const cost = (source: string, code = '8395') => sum(bank?.lines ?? [], (x) => (x.source === source && x.code === code ? x.amount : 0));
    const { shocks, insurer, opex } = config;
    const struck = new Map<number, number>();
    for (const row of s.shocks?.struck ?? []) if (row.month === period) struck.set(row.county, Math.min(1, (struck.get(row.county) ?? 0) + row.damage));
    const level = (month: number) => (1 + opex.annualGrowth) ** (month / 12);
    const mine = (county: number | undefined) => struck.get(county ?? -1) ?? 0;
    const least = shocks.offices.closed[0]?.from ?? 1;
    const damaged = ({ assets, offices }: Pick<GameState['premises'], 'assets' | 'offices'>) => {
      const main = offices.find((x) => x.main)?.county;
      const repairs = sum(assets, (x) => {
        if ((x.kind !== 'building' && x.kind !== 'fitOut') || x.from > period) return 0;
        const damage = mine(x.owner < 0 ? main : offices.find((o) => o.id === x.owner)?.county);
        return damage ? Math.round(x.cost * (level(period) / level(x.bought)) * damage * (1 - insurer.catastrophe.insured)) : 0;
      });
      return repairs + offices.filter((x) => x.kind !== 'atm' && x.opened <= period && mine(x.county) >= least).length * Math.round(shocks.offices.cleanUp * level(period) * 100);
    };
    // The offices as the month opened and as it closed: one sold, closed or moved within it is in the first alone.
    const storms = [damaged(premises), damaged(s.premises)], paidOut = cost('operations.storms');
    if (paidOut < Math.min(...storms) - 2 || paidOut > Math.max(...storms) + 2) wrong(`repairs after storms of ${paidOut}, by hand ${storms.join(' to ')}`);
    premises = structuredClone({ assets: s.premises.assets, offices: s.premises.offices });
    if (!struck.size && cost('operations.storms')) wrong('repairs after a storm in a month without one');
    const named = sum(s.incidents.history, (x) => (x.month === period ? x.loss : 0));
    if (cost('operations.losses') !== s.incidents.base + named) wrong(`losses of ${cost('operations.losses')}, everyday ones and incidents ${s.incidents.base + named}`);
    // An outside company that failed is paid for once, and by the bank alone: nothing where only companies of its owner rely on it, which bear its silence in their own months.
    const down = (s.shocks?.suppliers ?? []).filter((x) => x.month === period).map((x) => x.name);
    const paid = s.bank.ledger.journal.filter((e) => e.period === period && e.source === 'operations.suppliers').map((e) => String(e.lines.find((x) => x.dims?.kind !== undefined)?.dims?.kind));
    if (new Set(paid).size !== paid.length || paid.some((name) => !down.includes(name))) wrong(`failed: ${down.join() || 'nobody'}; paid for: ${paid.join()}`);
    for (const d of s.entityBooks?.insurers ?? []) {
      const h = d.history.findLast((x) => x.month === period), book = books.get(String(d.id));
      const claims = sum(book?.lines ?? [], (x) => (x.code === CLAIMS && x.source === 'insurer.claims' ? x.amount : 0));
      const paid = sum(book?.lines ?? [], (x) => (x.code === RESERVES && x.source === 'insurer.settlement' ? x.amount : 0));
      const handed = sum(book?.lines ?? [], (x) => (x.code === RESERVES && x.source === 'insurer.estate' ? x.amount : 0));
      const owed = (reserved.get(d.id) ?? 0) + claims - paid - handed;
      if (-at(book?.now, RESERVES) !== owed) wrong(`insurer ${d.id} owes ${-at(book?.now, RESERVES)} on claims, by hand ${owed}`);
      if (h?.work && sum(h.work.reserves, (n) => n) !== owed) wrong(`insurer ${d.id} has written down ${sum(h.work.reserves, (n) => n)} of claims owed, by hand ${owed}`);
      reserved.set(d.id, owed);
    }
    // What is paid on to those who hold parts of a led credit is all that is taken out of their money: none of it stays behind as a fee.
    const passed = (...of: string[]) => sum(of, (code) => cost('syndications.remitted', code));
    if (passed('2377') + passed(...CASH)) wrong(`${passed('2377')} of the participants’ money passed on, ${-passed(...CASH)} of it paid`);
    // What the banks paid under face for the parts they took this month is what the agent paid them out of its fee.
    const under = sum(s.industry?.matched?.rights ?? [], ({ loan }) => (loan.primary && loan.listing.month === period ? sum(loan.shares, (x) => x.face - x.cost) : 0));
    if (cost('syndications.passed', '7187') !== under) wrong(`${cost('syndications.passed', '7187')} of the fee paid on, and ${under} paid under face`);
    // And the same rate on the piece the agent kept of each waits with the loan fees not yet earned, up to what it has left of that fee.
    let waits = 0;
    for (const d of s.entityBooks?.syndications ?? []) {
      const h = d.history.findLast((x) => x.month === period);
      let left = 0, shared = 0;
      for (const l of h?.led ?? []) {
        const title = s.industry?.matched?.rights.find(({ loan }) => loan.primary?.loan === l.loan && loan.listing.month === period)?.loan;
        const short = title ? sum(title.shares, (x) => x.face - x.cost) : 0, net = Math.round(l.placed * (h?.policy.fee ?? 0)) - short;
        left += net;
        const partner = Math.round(left * (1 - (h?.tape.share ?? 1))) - shared;
        shared += partner;
        waits += Math.min(net - partner, Number((2n * BigInt(short) * BigInt(l.retained) + BigInt(l.placed)) / (2n * BigInt(l.placed))));
      }
    }
    if (cost('syndications.putOff', '7187') !== waits || cost('syndications.putOff', '1480') !== -waits) wrong(`${cost('syndications.putOff', '7187')} of the fee put off, by hand ${waits}`);
    credits(s, wrong);
  }

  /** Credits led and guaranteed parts sold, from the first to the last cent of each. */
  function credits(s: GameState, wrong: (text: string) => void) {
    for (const d of s.entityBooks?.syndications ?? []) {
      const gone = new Map<number, number>(), last = new Map<number, { outstanding: number; claims: number }>();
      for (const h of d.history) for (const r of h.rows) {
        gone.set(r.loan, (gone.get(r.loan) ?? 0) + r.principal + r.proceeds + r.loss + r.forgiven + r.inKind + r.recovered);
        last.set(r.loan, r);
      }
      for (const credit of d.book.credits) {
        const placed = credit.placed + sum(credit.placements ?? [], (x) => x.placed);
        const open = last.get(credit.loan);
        if (open && !credit.placements?.length && placed !== (gone.get(credit.loan) ?? 0) + open.outstanding + open.claims) wrong(`credit ${credit.loan}: ${placed} placed, ${(gone.get(credit.loan) ?? 0) + open.outstanding + open.claims} accounted for`);
      }
    }
    for (const d of s.entityBooks?.sba ?? []) {
      const h = d.history.at(-1);
      if (!h || d.history.some((x) => x.portable || x.transferred)) continue;
      const all = (key: 'sold' | 'prepaid' | 'scheduled' | 'defaulted' | 'reimbursed') => sum(d.history, (x) => x[key]);
      if (all('sold') !== all('prepaid') + all('scheduled') + all('defaulted') + h.stock) wrong(`guaranteed loans: ${all('sold')} sold, ${all('prepaid') + all('scheduled') + all('defaulted') + h.stock} accounted for`);
      if (all('defaulted') !== all('reimbursed') + h.claim) wrong(`guaranteed loans: ${all('defaulted')} bought back, ${all('reimbursed') + h.claim} paid or claimed`);
    }
  }

  start(from);
  return {
    books, group,
    close(s) {
      const period = s.meta.monthIndex - 1, out: string[] = [];
      const wrong = (text: string) => { if (out.length < 12) out.push(`month ${period}: ${text}`); };
      for (const book of list(s)) books.set(book.name, reckon(book, period, wrong));
      owners(s, wrong);
      whole(s, period, wrong);
      losses(s, period, wrong);
      return out;
    },
  };
}
