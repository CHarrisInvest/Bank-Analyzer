import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import * as processing from '../bin/data-services';
import { agencyDesk, marketBench, need, stormAssets } from '../bin/insurer-market';
import { leafOf } from '../src/accounting/coa';
import { PAYING } from '../src/bank/material';
import { insuranceClose } from '../src/businesses/agency';
import type { GameState } from '../src/index';
import { LATE } from '../src/kernels/loan-grid';
import { landlord } from './loan-live-fixture';
import { propertyConfig } from './syndication-fixture';

/**
 * Who takes what of a storm (E1): every owner's part, and what shows it. `posts` are the sources of the journal it
 * shows in, in one of the games below; `test` names the test that holds a part no journal of these games shows; a
 * part of nothing says why.
 */
interface Row {
  readonly owner: string;
  readonly takes: string;
  readonly posts?: readonly string[];
  readonly test?: readonly [file: string, title: string];
}
const TABLE: readonly Row[] = [
  { owner: 'depositors', takes: 'the county’s money moves: income lost, then insurers’ and federal money in and out, and what an office shut wins no more', posts: ['deposits.flows', 'deposits.movedBetweenAccounts', 'deposits.feesCollected', 'deposits.feesPaid', 'deposits.interestAccrued', 'depositInsurance.accrued', 'cash.interestEarned'] },
  { owner: 'the bank’s loans in the pool', takes: '40% of what was destroyed off the collateral, and loans that fall behind: the allowance, and the interest they miss', posts: ['loans.provision', 'loans.interestAccrued', 'loans.chargedOff'] },
  { owner: 'loans kept one by one', takes: 'the same, each by its own county and its own draw, and out of the pool’s part', test: ['shocks-credit', 'are struck in their own county and nowhere else, each by its own draw, out of the pool’s part'] },
  { owner: 'foreclosed property', takes: '40% of what was destroyed off what stands behind it or was taken for it, written down once', posts: ['property.costs', 'property.sold', 'property.writtenDown', 'loans.foreclosed'] },
  { owner: 'credits led with others', takes: 'the payment the borrower misses is theirs to miss too, and after it their share of every cent of the loss; the bank its own piece alone', posts: ['syndications.collected', 'syndications.remitted', 'syndications.servicing'], test: ['shocks-parts', 'is struck with its county, and its participants bear their share of every cent of it, once'] },
  { owner: 'buyers of a part by title', takes: 'their exact share of the bank’s file, every month to its end', test: ['shocks-parts', 'is struck once with the bank’s own file, and holds its exact share of it every month to the end'] },
  { owner: 'investors in guaranteed parts', takes: 'nothing on a default: it is bought back once, and the guarantor pays', test: ['shocks-parts', 'are struck by the whole file, the investors’ part and the bank’s: what defaults of theirs is bought back once'] },
  { owner: 'lending', takes: 'nothing is lent from an office that is shut, so less is made, paid off and sold', posts: ['loans.feesEarned', 'loans.servicingFees', 'loans.originated', 'loans.principalRepaid'] },
  { owner: 'rebuilding loans', takes: 'a quarter of the damage is borrowed in the county over thirty-four months, once, from whoever lends there', test: ['shocks-money', 'lend what is rebuilt on top of the rest, once: a market not named is as it was, and one with no lender lends none'] },
  { owner: 'offices', takes: '40% of what was destroyed of its own, and clearing up', posts: ['operations.storms'] },
  { owner: 'satisfaction', takes: 'one shock, by the struck counties’ part of the bank’s deposits, where offices shut', test: ['shocks-offices', 'cost satisfaction once, by the struck counties’ part of the bank’s deposits'] },
  { owner: 'the bank’s running costs', takes: 'what its month costs by its size and its branches’ work, as in any month', posts: ['opex.paid', 'operations.paid', 'operations.losses'] },
  { owner: 'other banks', takes: 'their loans in the county fall behind, by what each lends there; their deposits and lending move with the county', test: ['shocks-industry', 'the other banks’ loans fall behind by what each lends in the struck county, from its offices there or from elsewhere (B4, M8)'] },
  { owner: 'the group’s insurer', takes: 'its policyholders’ insured losses, from the one draw', posts: ['insurer.claims', 'insurer.settlement'] },
  { owner: 'the reinsurer', takes: 'what a storm costs the insurer over what it keeps, to the limit of the cover', posts: ['insurer.borne'] },
  { owner: 'the group’s agency', takes: 'no contingent commission on what it places in a struck county that month, and the policies its shut and shaken counties do not bring', posts: ['business.insurance'] },
  { owner: 'taxes', takes: 'their share of all of it', posts: ['tax.current', 'tax.deferred'] },
  { owner: 'the parent', takes: 'its companies’ months, once, at its own equity', posts: ['entity.pickup', 'parent.equityMethod'] },
];
/** Owners who take nothing of their own, by the desk's file, and why. Their files read of a storm only whether a line is interrupted. */
const NOTHING: Readonly<Record<string, string>> = {
  servicing: 'the loans are others’: what falls behind is advanced as in any month',
  securitization: 'the trusts’ loans are others’; what the bank keeps of a pool is loans of its own',
  equipment: 'leases fall behind through the credit cycle, which a storm moves by the county’s jobs',
  'lease-book': 'as above',
  warehouse: 'its borrowers are lenders elsewhere, and what they pledge is theirs to insure',
  abl: 'its borrowers’ receivables and stock are no buildings, and are counted anew each month',
  ndfi: 'its borrowers are funds and lenders, secured on their own books',
  correspondent: 'its customers are banks of other places',
  community: 'holdings are at cost, and their projects are insured to their lenders',
  'community-book': 'as above',
  'community-funds': 'as above',
  'title-company': 'files come from closings, which stop with the office',
  'title-company-book': 'as above',
  'data-services-book': 'its clients are banks of other places; no storm is an outage of its platform',
  trust: 'clients’ assets are not in the county’s buildings',
  brokerage: 'as above',
  'brokerage-books': 'as above',
  wealth: 'as above',
  dealer: 'as above',
  'capital-markets': 'issuers’ securities are priced by the markets, not by a county',
  'capital-markets-book': 'as above',
  swaps: 'rates alone move them',
  'swap-book': 'as above',
  mortgage: 'closings come through the counties’ markets',
  sba: 'as above; its loans are the bank’s loans',
  treasury: 'customers and their balances come through the counties’ markets',
  cards: 'as above',
  issuing: 'as above; its loans are the bank’s loans, and on no property',
  merchant: 'its merchants come through the counties’ markets',
  baas: 'programs are not of a county',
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
type Of = (s: GameState) => Ledger;
/** One month with a storm in it beside the same month without. */
interface Scene {
  readonly hit: GameState;
  readonly twin: GameState;
  readonly month: number;
  readonly ledgers: Readonly<Record<string, Of>>;
}
/** A ledger's differences of the month, account by account, for the sources asked for. */
function differences({ hit, twin, month }: Scene, of: Of, wanted: (source: string) => boolean = () => true) {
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
/** Whether a table accounts for every cent of difference in every ledger of a scene. */
function traced(table: readonly Row[], scene: Scene): boolean {
  const known = new Set([CLOSE, ...table.flatMap((row) => row.posts ?? [])]);
  return Object.values(scene.ledgers).every((of) => {
    const { sums } = differences(scene, of, (source) => known.has(source));
    return of(scene.hit).balances.every((value, i) => value - need(of(scene.twin).balances[i]) === (sums.get(i) ?? 0));
  });
}
const child = (i: number): Of => (s) => need(s.entityBooks?.children[i]).ledger;
const bank: Of = (s) => s.bank.ledger;
const parent: Of = (s) => need(s.organization.parent).ledger;
const group: Scene = { hit, twin, month, ledgers: { bank, insurer: child(0), agency: child(1), parent } };

/** An insurer whose reinsurer bears something, beside the same company on a coast without storms. */
const reinsured: Scene = (() => {
  const [coast, still] = [marketBench(base, stormAssets(0.6, 0.05)), marketBench(base, stormAssets(0, 0.05))];
  const s = coast.writer(undefined, 700_000_000);
  const book = () => need(s.entityBooks?.insurers?.[0]);
  for (let i = 0; i < 30; i++) {
    s.compliance.strength.fill(0.95);
    const offer = book().cover ? undefined : coast.engine.insurerCover(s, 1, { retention: 50_000_000, limit: 800_000_000 })[1];
    if (offer) coast.engine.submitDecisions(s, { insurer: { id: 1, month: s.meta.monthIndex, cover: offer } });
    const calmly = structuredClone(s);
    coast.play(s);
    if (!book().history.at(-1)?.work?.cession?.borne) continue;
    still.play(calmly);
    return { hit: s, twin: calmly, month: s.meta.monthIndex - 1, ledgers: { bank, insurer: child(0), parent } };
  }
  throw new Error('no storm the reinsurer bore a part of');
})();
/** A processor for other banks at work, in a month a storm strikes. */
const served: Scene = (() => {
  const [still, coast] = [calmConfig, base].map((config) => processing.bench({ ...config, dataServices: processing.QUIET.dataServices }, true, assets)) as [ReturnType<typeof processing.bench>, ReturnType<typeof processing.bench>];
  const s = still.working();
  still.send(s, { signs: processing.ask(s, { accounts: 5300 }, { accounts: 2000 }).map(processing.paper) });
  still.play(s, 6);
  for (let i = 0; i < 24; i++) {
    const at = s.meta.monthIndex;
    const x = structuredClone(s);
    coast.play(x);
    still.play(s);
    if (x.shocks?.struck.some((row) => row.month === at)) return { hit: x, twin: s, month: at, ledgers: { bank, processor: child(0), parent } };
  }
  throw new Error('no storm');
})();
/** A credit the bank leads on an office building, by itself and with a part sold on by title: struck in its own county. */
const shared = (sold: boolean): Scene & { readonly parts: (s: GameState) => { mine: number; theirs: number; stage: number } } => {
  const x = landlord({ ...propertyConfig, shocks: { ...base.shocks, late: { ...Q.late, property: 10, other: 10, most: 1, troubled: 1 } } });
  if (sold) {
    x.selldown();
    x.submit({ loanActions: [] });
  }
  const right = need(sold ? x.led().find((entry) => entry.loan.placements?.length) : x.led()[0]);
  const id = need(right.loan.primary).loan;
  const file = (s: GameState) => need(s.bank.loans.material.loans.find((loan) => loan.id === id));
  const { s } = x;
  const at = s.meta.monthIndex;
  const calmly = structuredClone(s);
  s.shocks = { struck: [{ month: at, county: file(s).county, hazard: 'hurricane', damage: 0.3, value: 5e9 }] };
  x.go();
  x.go(1, calmly);
  const parts = (g: GameState) => ({ mine: file(g).balance, theirs: need(x.led(g).find((entry) => entry.loan.id === right.loan.id)).loan.balance - file(g).balance, stage: file(g).stage });
  return { hit: s, twin: calmly, month: at, ledgers: { bank }, parts };
};
const [led, titled] = [shared(false), shared(true)];
const SCENES: Readonly<Record<string, Scene>> = { 'an insurer, an agency and a parent': group, 'a reinsurer that bears a part': reinsured, 'a processor at work': served, 'a credit led with others': led, 'and a part of it sold by title': titled };

describe('one storm, every owner’s part once (E1)', () => {
  it.each(Object.keys(SCENES))('traces every cent by which the books differ from the same month without it to one row: %s', (name) => {
    const scene = need(SCENES[name]);
    const known = new Set([CLOSE, ...TABLE.flatMap((row) => row.posts ?? [])]);
    expect(Object.values(scene.ledgers).flatMap((of) => differences(scene, of).moved.filter((source) => !known.has(source)))).toEqual([]);
    expect(traced(TABLE, scene)).toBe(true);
  });
  it('gives each posting to one owner, and says of each owner what it posts or which test holds its part', () => {
    const posts = TABLE.flatMap((row) => row.posts ?? []);
    expect(new Set(posts).size).toBe(posts.length);
    for (const row of TABLE) expect(!!row.posts || !!row.test, row.owner).toBe(true);
    const dir = import.meta.dirname;
    for (const { owner, test } of TABLE) if (test) expect(readFileSync(join(dir, `${test[0]}.test.ts`), 'utf8').includes(`it('${test[1]}'`), owner).toBe(true);
  });
  it.each(TABLE.flatMap((row) => (row.posts ? [row.owner] : [])))('fails without %s', (owner) => {
    const less = TABLE.filter((row) => row.owner !== owner);
    expect(Object.values(SCENES).every((scene) => traced(less, scene))).toBe(false);
  });
  it('books the bank’s own repairs once, and nothing for them in any company of the group', () => {
    const storms = (of: Of, s: GameState) => of(s).journal.filter((entry) => entry.period === month && entry.source === 'operations.storms').length;
    expect(Object.values(group.ledgers).map((of) => storms(of, hit))).toEqual([1, 0, 0, 0]);
    expect(Object.values(group.ledgers).map((of) => storms(of, twin))).toEqual([0, 0, 0, 0]);
  });
  it('is the insurer’s from the one draw: its month is the same whether the nation’s storms are drawn or its state’s alone', () => {
    expect(differences(group, child(0)).moved).toEqual([]);
    expect(need(hit.entityBooks?.insurers?.[0]?.history.at(-1)?.work).storms).toBeTruthy();
  });
  it('leaves the insurer what it keeps of a storm and the reinsurer the rest, once', () => {
    const { chart } = stormy.engine.catalog;
    const work = (s: GameState) => need(s.entityBooks?.insurers?.[0]?.history.at(-1)?.work);
    const borne = need(work(reinsured.hit).cession).borne;
    expect(borne).toBeGreaterThan(0);
    const { sums } = differences(reinsured, child(0), (source) => source !== CLOSE);
    const claims = need(sums.get(leafOf(chart, '8396')));
    expect(sums.get(leafOf(chart, '8397'))).toBe(-borne);
    expect(claims - borne).toBe(need(need(reinsured.hit.entityBooks?.insurers?.[0]).cover).retention);
    expect(need(work(reinsured.twin).cession).borne).toBe(0);
  });
  it('is no outage of the processor: its month, its clients’ and its bills are the same', () => {
    const last = (s: GameState) => processing.last(s);
    expect(last(served.hit).accounts).toBeGreaterThan(0);
    expect(last(served.hit)).toEqual(last(served.twin));
    expect(last(served.hit).hours).toBe(0);
  });
  it('moves no cent between the bank and those who hold parts of a credit in the month it strikes: the file falls behind whole', () => {
    for (const scene of [led, titled]) {
      const [a, b] = [scene.parts(scene.hit), scene.parts(scene.twin)];
      expect([a.mine, a.theirs]).toEqual([b.mine, b.theirs]);
      expect(a.theirs).toBeGreaterThan(a.mine);
      expect([a.stage, b.stage]).toEqual([LATE.troubled, PAYING]);
    }
  });
  it('leaves those who take nothing of their own out of it: they read no storm', () => {
    const dir = join(import.meta.dirname, '../src/businesses');
    const reads = readdirSync(dir).filter((file) => /from '\.\.\/shocks\/(?!interrupted')/.test(readFileSync(join(dir, file), 'utf8')));
    for (const name of Object.keys(NOTHING)) expect(readdirSync(dir), name).toContain(`${name}.ts`);
    for (const name of Object.keys(NOTHING)) expect(reads, name).not.toContain(`${name}.ts`);
    // The agency's struck counties alone, and the insurer's storms, whose own model the nation's is.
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
