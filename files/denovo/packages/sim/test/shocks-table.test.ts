import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { agencyDesk, marketBench, need, stormAssets } from '../bin/insurer-market';
import { insuranceClose } from '../src/businesses/agency';
import type { GameState } from '../src/index';

/**
 * Who takes what of a storm (E1): every owner's part, the postings that carry it, and nothing beside them.
 * `posts` are the sources of the journal a part shows in; a part of nothing says why.
 */
const TABLE: readonly { readonly owner: string; readonly takes: string; readonly posts: readonly string[] }[] = [
  { owner: 'depositors', takes: 'the county’s money moves: income lost, then insurers’ and federal money in and out, and what an office shut wins no more', posts: ['deposits.flows', 'deposits.feesCollected', 'deposits.feesPaid', 'deposits.interestAccrued', 'depositInsurance.accrued', 'cash.interestEarned'] },
  { owner: 'the bank’s loans', takes: '40% of what was destroyed off the collateral, and loans that fall behind: the allowance, the interest they miss, and the sale or charge-off of property already in hand', posts: ['loans.provision', 'loans.interestAccrued', 'loans.chargedOff', 'property.costs', 'property.sold'] },
  { owner: 'lending', takes: 'nothing is lent from an office that is shut, and what sells loans to others sells fewer', posts: ['loans.feesEarned', 'loans.servicingFees'] },
  { owner: 'offices', takes: '40% of what was destroyed of its own, and clearing up', posts: ['operations.storms'] },
  { owner: 'the bank’s running costs', takes: 'what its month costs by its size and its branches’ work, as in any month', posts: ['opex.paid', 'operations.paid', 'operations.losses'] },
  { owner: 'the group’s agency', takes: 'no contingent commission on what it places in a struck county that month, and the policies its shut and shaken counties do not bring', posts: ['business.insurance'] },
  { owner: 'taxes', takes: 'their share of all of it', posts: ['tax.current', 'tax.deferred'] },
  { owner: 'the parent', takes: 'its companies’ months, once, at its own equity', posts: ['entity.pickup', 'parent.equityMethod'] },
];
/** Owners who take nothing of their own, and why. Their files read of a storm only whether a line is interrupted. */
const NOTHING: Readonly<Record<string, string>> = {
  servicing: 'the loans are others’: what falls behind is advanced as in any month',
  securitization: 'the trusts’ loans are others’; what the bank keeps of a pool is loans of its own',
  equipment: 'leases fall behind through the credit cycle, which a storm moves by the county’s jobs',
  'lease-book': 'as above',
  community: 'holdings are at cost, and their projects are insured to their lenders',
  'community-book': 'as above',
  'community-funds': 'as above',
  'title-company': 'files come from closings, which stop with the office',
  'title-company-book': 'as above',
  trust: 'clients’ assets are not in the county’s buildings',
  brokerage: 'as above',
  'brokerage-books': 'as above',
  wealth: 'as above',
  swaps: 'rates alone move them',
  'swap-book': 'as above',
  mortgage: 'closings come through the counties’ markets',
  sba: 'as above; its loans are the bank’s loans',
};

const Q = bankConfig.shocks;
// The least premium a carrier pays a contingent commission on is far above a new agency's: here any will do.
const base: BankConfig = { ...bankConfig, agency: { ...bankConfig.agency, threshold: 1 }, shocks: { ...Q, suppliers: { ...Q.suppliers, drawn: false } } };
const calmConfig: BankConfig = { ...base, shocks: { ...base.shocks, storms: { ...Q.storms, drawn: false } } };
const assets = stormAssets(1.2, 0.03);
const [calm, stormy] = [marketBench(calmConfig, assets), marketBench(base, assets)];
type Ledger = GameState['bank']['ledger'];

/** The same game to the month the seed strikes the home county, then that month with the nation's storms and without. */
const { hit, twin, month } = (() => {
  const s = calm.withAgency(calm.writer());
  calm.play(s, 3);
  for (let i = 0; i < 36; i++) {
    const x = structuredClone(s);
    const at = s.meta.monthIndex;
    stormy.play(x);
    calm.play(s);
    if (x.shocks?.struck.some((row) => row.month === at && row.county === 0)) return { hit: x, twin: s, month: at };
  }
  throw new Error('no storm at home');
})();
/** What each posting of the month put on each account, by its source. */
const bySource = (ledger: Ledger, at: number) => {
  const all = new Map<string, Map<number, number>>();
  for (const entry of ledger.journal) {
    if (entry.period !== at) continue;
    const of = all.get(entry.source) ?? new Map<number, number>();
    all.set(entry.source, of);
    for (const line of entry.lines) of.set(line.account, (of.get(line.account) ?? 0) + line.amount);
  }
  return all;
};
const LEDGERS: Readonly<Record<string, (s: GameState) => Ledger>> = {
  bank: (s) => s.bank.ledger,
  insurer: (s) => need(s.entityBooks?.children[0]).ledger,
  agency: (s) => need(s.entityBooks?.children[1]).ledger,
  parent: (s) => need(s.organization.parent).ledger,
};
/** Each ledger's differences of the month, account by account, for the sources asked for. */
function differences(of: (s: GameState) => Ledger, wanted: (source: string) => boolean) {
  const [a, b] = [bySource(of(hit), month), bySource(of(twin), month)];
  const sums = new Map<number, number>();
  const moved: string[] = [];
  for (const source of new Set([...a.keys(), ...b.keys()])) {
    const accounts = new Set([...(a.get(source)?.keys() ?? []), ...(b.get(source)?.keys() ?? [])]);
    let any = false;
    for (const account of accounts) {
      const gap = (a.get(source)?.get(account) ?? 0) - (b.get(source)?.get(account) ?? 0);
      if (gap === 0) continue;
      any = true;
      if (wanted(source)) sums.set(account, (sums.get(account) ?? 0) + gap);
    }
    if (any) moved.push(source);
  }
  return { sums, moved };
}
/** Closing the month carries the income accounts into retained earnings: no owner of anything. */
const CLOSE = 'close.netIncome';
/** Whether a table accounts for every cent of difference in every ledger of the group. */
function traced(table: typeof TABLE): boolean {
  const known = new Set([CLOSE, ...table.flatMap((row) => row.posts)]);
  return Object.values(LEDGERS).every((of) => {
    const { sums } = differences(of, (source) => known.has(source));
    return of(hit).balances.every((value, i) => value - need(of(twin).balances[i]) === (sums.get(i) ?? 0));
  });
}

describe('one storm, every owner’s part once (E1)', () => {
  it('traces every cent by which the group’s books differ from the same month without it to one row of the table', () => {
    expect(traced(TABLE)).toBe(true);
    const posts = TABLE.flatMap((row) => row.posts);
    expect(new Set(posts).size).toBe(posts.length);
  });
  it.each(TABLE.map((row) => row.owner))('fails without %s', (owner) => {
    expect(traced(TABLE.filter((row) => row.owner !== owner))).toBe(false);
  });
  it('books the bank’s own repairs once, and nothing for them in any company of the group', () => {
    const storms = (of: (s: GameState) => Ledger, s: GameState) => of(s).journal.filter((entry) => entry.period === month && entry.source === 'operations.storms').length;
    expect(Object.values(LEDGERS).map((of) => storms(of, hit))).toEqual([1, 0, 0, 0]);
    expect(Object.values(LEDGERS).map((of) => storms(of, twin))).toEqual([0, 0, 0, 0]);
  });
  it('is the insurer’s from the one draw: its month is the same whether the nation’s storms are drawn or its state’s alone', () => {
    expect(differences(LEDGERS['insurer'] as (s: GameState) => Ledger, () => true).moved).toEqual([]);
    expect(need(hit.entityBooks?.insurers?.[0]?.history.at(-1)?.work).storms).toBeTruthy();
  });
  it('leaves those who take nothing of their own out of it: they read no storm', () => {
    const dir = join(import.meta.dirname, '../src/businesses');
    const reads = readdirSync(dir).filter((file) => /from '\.\.\/shocks\/(?!interrupted')/.test(readFileSync(join(dir, file), 'utf8')));
    // The agency's struck counties, the processor's platforms, and the insurer's storms (whose own model the nation's is).
    for (const name of Object.keys(NOTHING)) expect(reads, name).not.toContain(`${name}.ts`);
    expect(reads).toEqual(expect.arrayContaining(['agency-validation.ts', 'clearing.ts']));
  });
});

describe('the agency in a struck county (M10)', () => {
  it('earns no contingent commission on what it places there that month, and all else as it was', () => {
    const desk = agencyDesk(hit);
    const h = need(desk.history.at(-1));
    const close = need(h.agency);
    const terms = need(hit.businesses.cases.find((item) => item.id === desk.id)?.terms.agency);
    expect(close.inputs.struck).toEqual([0, 1, 2].filter((k) => close.inputs.counties.some((c) => c.county === k)));
    const again = (struck?: number[]) => {
      const inputs = { ...close.inputs };
      delete inputs.struck;
      return insuranceClose(base, terms, h, need(desk.history.at(-2)).agency, struck ? { ...inputs, struck } : inputs, 1);
    };
    const [none, one, all] = [again(), again([0]), again(close.inputs.struck)];
    expect(none.bonus).toBeGreaterThan(0);
    expect(all.bonus).toBe(0);
    expect(all.bonus).toBe(close.bonus);
    const placed = (k: number) => none.rows.filter((row) => row.effective === month && row.county !== k).reduce((sum, row) => sum + row.premium, 0);
    expect(Math.abs(one.bonus - placed(0) * bankConfig.agency.contingency)).toBeLessThanOrEqual(3);
    for (const x of [one, all]) expect([x.base, x.premium, x.placed, x.accounts, x.clawback]).toEqual([none.base, none.premium, none.placed, none.accounts, none.clawback]);
    // The month after nothing is struck, and it earns again.
    const later = structuredClone(hit);
    stormy.play(later);
    if (!later.shocks?.struck.some((row) => row.month === month + 1)) expect(need(agencyDesk(later).history.at(-1)?.agency).bonus).toBeGreaterThanOrEqual(0);
  });
  it('a save holds it to the record', () => {
    // With the shipped threshold no carrier owes this agency a contingent commission, so that only the record can tell.
    const shipped = marketBench({ ...base, agency: bankConfig.agency }, assets);
    const { engine } = shipped;
    const s = shipped.withAgency(shipped.writer());
    while (!agencyDesk(s).history.at(-1)?.agency?.inputs.struck) shipped.play(s);
    expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
    const cut = structuredClone(s);
    const inputs = need(agencyDesk(cut).history.at(-1)?.agency).inputs;
    delete inputs.struck;
    expect(() => engine.load(engine.save(cut))).toThrow();
  });
});
