import { bankConfig as q } from '@denovo/config';
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { zlibSync } from 'fflate';
import type { Catalog } from '../src/bank/catalog';
import { saleMarket } from '../src/bank/sales';
import { instId } from '../src/core/ids';
import { clearLoanBids, loanQuote } from '../src/industry/loan-bids';
import { loanListings, pooledBorrower } from '../src/industry/loan-listings';
import { industryLots, quarterlyLoanMarket } from '../src/industry/loan-market';
import { createMatchedCredit } from '../src/industry/matched-credit';
import { issueMatchedLoans, type MatchedLoan } from '../src/industry/matched-loans';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState } from '../src/industry/state';
import { encodeTree } from '../src/save/codec';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const base = engine.catalog, month = 3;
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.05] };
const out = process.env['DENOVO_PROBE'];
const note = (row: readonly unknown[]) => { if (out) appendFileSync(out, row.join('\t') + '\n'); };
const bounded = (smallestCents: number, mostListings: number): Catalog =>
  ({ ...base, config: { ...base.config, loanMarket: { ...base.config.loanMarket, smallestCents, mostListings } } });

/** Four like banks: the first and third outgrow one book of loans at the others' expense. */
function market(up = 'ci', down = 'mortgage', factor = 1.5) {
  const banks = ['Alder', 'Elm', 'Hazel', 'Willow'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths, industryFixture({ banks }), industryCreditParts(q), true);
  const s = createIndustryState(model, rates);
  const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const book = (id: string) => model.books.findIndex(b => b.id === id);
  for (const b of [0, 2]) {
    const line = (id: string) => b * model.sheet.count + need(model.books[book(id)]).line;
    const more = Number(s.sheet[line(up)]) * (factor - 1), other = Number(s.sheet[line(down)]);
    for (const [id, times] of [[up, factor], [down, 1 - more / other]] as const) {
      s.sheet[line(id)] = Number(s.sheet[line(id)]) * times;
      const from = (b * model.books.length + book(id)) * model.buckets;
      for (let i = from; i < from + model.buckets; i++) s.loans.balance[i] = Number(s.loans.balance[i]) * times;
    }
  }
  const plans = quarterlyLoanMarket(base, model, s, runs, month, 'game', 1);
  const estimate = createMatchedCredit(base, model, null).estimate(s);
  const tape = (c = base, p = plans) => loanListings(c, model, s, p, month, new Map(), estimate);
  return { model, s, runs, plans, estimate, tape, book };
}

describe("the month's tape of the banks' loans", () => {
  it('lists real slices, largest first, unchanged from the order they fill', () => {
    const { model, s, plans, tape, estimate, book } = market();
    const before = structuredClone(s), rows = tape();
    expect(rows.length).toBeGreaterThan(1);
    expect(new Set(rows.map(r => r.lot.owner))).toEqual(new Set([0, 2]));
    for (const [i, r] of rows.entries()) {
      const plan = need(plans.find(p => p.bank === r.lot.owner));
      const lots = plan.orders.flatMap(o => industryLots(base, model, s, plan, o.book, month, new Map()));
      expect(lots).toContainEqual(r.lot);
      expect(r).toMatchObject({ month, right: 'part', outside: false, borrower: `pool:${r.lot.owner}:ci`, monthlyLoss: estimate(r.lot) });
      expect(r.lot.principal).toBeLessThanOrEqual(need(rows[i - 1] ?? r).lot.principal);
      expect(r.lot.principal).toBeGreaterThanOrEqual(q.loanMarket.smallestCents);
    }
    expect(pooledBorrower(model, { owner: instId(2) }, book('mortgage'))).toBe('pool:2:mortgage');
    expect(s).toEqual(before);
    expect(tape()).toEqual(rows);
    expect(tape(base, [...plans].reverse())).toEqual(rows);
  });

  it('keeps to both bounds, dropping the smallest first', () => {
    const x = market();
    // The whole of both books on order, to have many slices.
    const plans = x.plans.map(p => ({ ...p, saleRoom: 1e13, orders: p.orders.map(o => o.sell ? { ...o, sell: 1e13 } : o) }));
    const tape = (c: Catalog) => x.tape(c, plans), all = tape(bounded(1, 1000));
    expect(all.length).toBeGreaterThan(4);
    expect(tape(bounded(1, 3))).toEqual(all.slice(0, 3));
    const cut = need(all[2]).lot.principal;
    expect(tape(bounded(cut, 1000))).toEqual(all.filter(r => r.lot.principal >= cut));
    expect(tape(bounded(cut + 1, 1000))).toEqual(all.filter(r => r.lot.principal > cut));
    expect(tape(bounded(Number.MAX_SAFE_INTEGER, 1000))).toEqual([]);
  });

  it('sells homes whole to anyone, property in part while there is room and whole once there is none', () => {
    const homes = market('mortgage', 'ci', 1.2).tape(bounded(1, 1000));
    expect(homes.length).toBeGreaterThan(0);
    for (const r of homes) expect(r).toMatchObject({ right: 'whole', outside: true });
    const x = market('creOffice', 'mortgage', 1.5), tape = (creRoom: number) => x.tape(bounded(1, 1000), x.plans.map(p => ({ ...p, creRoom })));
    expect(tape(1).length).toBeGreaterThan(0);
    for (const r of tape(1)) expect(r).toMatchObject({ right: 'part', outside: false });
    for (const r of tape(0)) expect(r).toMatchObject({ right: 'whole', outside: true });
  });

  it('expects of an average seller in ordinary times what the quote does, and more of a worse one', () => {
    const { s, model, book, tape, plans } = market();
    s.creditMonths = 1;
    s.record.fill(1);
    s.peerRecord.fill(1);
    const read = () => createMatchedCredit(base, model, null).estimate(s)(need(tape()[0]).lot);
    const usual = read(), { ordinary } = loanQuote(base, model, need(tape()[0]), rates, saleMarket(base, 0, 0));
    note(['estimate over quote', usual / ordinary]);
    expect(Math.abs(usual / ordinary - 1)).toBeLessThan(0.05);
    s.record[book('ci')] = 2;
    s.record[2 * model.books.length + book('ci')] = 2;
    expect(read()).toBeCloseTo(usual * 2, 10);
    expect(plans.length).toBeGreaterThan(0);
  });

  it('clears against real bids, and holds a buyer to one limit for all of one book', () => {
    const { model, s, runs, plans, tape } = market();
    const listings = tape(bounded(1, 1000));
    const room = { plans: plans.map(p => ({ ...p, perBorrower: 1000 })) };
    const { matches } = clearLoanBids(base, model, s, runs, { month, rates, market: saleMarket(base, 0, 0), claims: new Map(), room, listings });
    const taken = new Map<string, number>();
    for (const m of matches) for (const f of m.fills) {
      const key = `${f.buyer}:${m.listing.borrower}`;
      taken.set(key, (taken.get(key) ?? 0) + f.principal);
    }
    expect(taken.size).toBeGreaterThan(1);
    for (const n of taken.values()) expect(n).toBeLessThanOrEqual(1000);
  });

  it('keeps fifty years of titles well inside what a save has left', () => {
    const { model, s, tape } = market(), one = need(tape()[0]), pass = createMatchedCredit(base, model, null);
    for (const [years, term] of out ? [[10, 360], [50, 360], [10, 84], [50, 84]] as const : [[50, 84]] as const) {
      const loans: MatchedLoan[] = [], months = years * 12;
      for (let sold = Math.max(0, months - term); sold < months; sold++) for (let i = 0; i < q.loanMarket.mostListings; i++) {
        const cell = i * 97, principal = 1e8 + (i * 7919 + sold * 104729) % 9e8;
        const lot = { ...one.lot, cell, bucket: i % 5, tier: i % 4, principal, partial: principal, coupon: 0.05 + ((i * 31 + sold * 17) % 1000) / 31337, remaining: term + 0.37 };
        const price = 0.95 + ((i * 13 + sold) % 100) / 1013;
        const loan = need(need(issueMatchedLoans(sold, [{ stock: principal * 3, remaining: term - 0.63, match: { unfilled: 0, listing: { ...one, month: sold, lot },
          fills: [{ buyer: instId(1), principal, price, consideration: Math.round(principal * price) }] } }])[0]).loans[0]);
        loans.push({ ...loan, month: months - 1, remaining: Math.max(1, loan.remaining - (months - 1 - sold)) });
      }
      const { json } = encodeTree(loans);
      s.creditMonths = months;
      const rights = loans.map(loan => ({ book: 5, loan }));
      const at = performance.now();
      const { receipts } = pass.open({ ...s, matched: { rights, positions: [] } as unknown as NonNullable<typeof s.matched> },
        { month: months, daysInMonth: 30, past: { months: 240, at: () => rates } });
      expect(receipts).toHaveLength(loans.length);
      // If every one of them ran thirty years: 360 months of the tape.
      const each = zlibSync(new TextEncoder().encode(json)).length / loans.length;
      expect(each * 360 * q.loanMarket.mostListings).toBeLessThan((q.game.budgets.saveBytes - 25.4e6) / 2);
      note(['titles', years, 'years', term, 'months', loans.length, 'raw', json.length, 'packed', zlibSync(new TextEncoder().encode(json)).length, 'ms', performance.now() - at, receipts.length]);
    }
  });
});
