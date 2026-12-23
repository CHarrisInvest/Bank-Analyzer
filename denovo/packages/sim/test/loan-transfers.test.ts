import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { instId } from '../src/core/ids';
import { NO_CYCLE, buildIndustryModel, industryCreditParts, buildMarketModel, createIndustryState,
  createMarketState, createIndustryMonth, createDepositClearing, createLoanClearing, marketFailures,
  industryFailures } from '../src/index';
import type { LeadMonth } from '../src/industry/led-loans';
import type { IndustrySettlement } from '../src/industry/matched-book';
import { participantCounties, type ParticipantPair } from '../src/markets/loan-transfers';
import { marketsFixture, OFFICES } from './markets-fixture';
import { engine, need, OFFICE } from './syndication-fixture';
import { participantIndustry } from './syndication-funding';

const c = engine.catalog, ci = c.loans.findIndex(p => p.id === 'ci_term');
const office = c.loans.findIndex(p => p.id === OFFICE);
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const industry = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  participantIndustry(), industryCreditParts(q), true);
const read = (balance: number, paying = balance > 0) => ({ loan: 7, balance, paying, rate: 0.12 });
const fee = q.sales.participations.servicingFee;
type Delivery = IndustrySettlement['deliveries'][number];

// 400 dollars retained. Local, remote and remote participants hold
// 200, 100 and 300 respectively. None has an ordinary office loan.
function delivery(product: number): Delivery {
  const lot = { owner: 'player' as const, agent: 1, material: 7, product, bucket: 0, tier: 2,
    cell: (product * c.tiers + 2) * c.credit.buckets, coupon: 0.12, remaining: 60,
    principal: 100000, whole: false, partial: 60000 };
  const listing = { lot, month: 0, borrower: 'Oak', grade: 2, right: 'part' as const, outside: false, monthlyLoss: 0 };
  const fills = (product === office ? [1, 2, 4] : [0, 1, 4]).map((b, i) => {
    const principal = [20000, 10000, 30000][i] as number;
    return { buyer: instId(b), principal, consideration: principal, price: 1 };
  });
  return { match: { listing, fills, unfilled: 0 }, stock: lot.principal, remaining: lot.remaining,
    primary: { close: read(40000), agentFee: 0.005, servicingFee: fee } };
}

function panel(product = office, county = 2, inherited = false) {
  // A zero-deposit office assumed by bank 1 from bank 5. No other
  // position in that pair. Neither bank has a local loan there.
  const assets = inherited ? marketsFixture({ offices: [...OFFICES, [5, 1, 11, 0]] }) : marketsFixture();
  const model = buildMarketModel(q.markets, q.marketDynamics, industry, assets);
  const banks = createIndustryState(industry, rates), markets = createMarketState(model, industry, banks);
  if (inherited) markets.owner[5] = 1;
  const runner = createIndustryMonth(industry);
  const loans = createLoanClearing(q.marketDynamics, model, industry);
  const deposits = createDepositClearing(q.marketDynamics, model, industry);
  const M = model.loanMarkets.length;
  const m = model.loanMarkets.findIndex(x => x.id === (product === office ? 'creOffice' : 'ci'));
  const book = need(model.loanMarkets[m]).book;
  const pair = (bank: number, where = county) => model.pairBank.findIndex((b, i) =>
    b === bank && model.pairCounty[i] === where);
  const local = (bank: number, where = county) => Number(markets.loanLocal[pair(bank, where) * M + m]);
  const remote = (where = county) => Number(markets.loanRemote[where * M + m]);
  const share = (bank: number) => Number(markets.remoteShare[bank * M + m]);
  const away = (bank: number) => share(bank) * (remote(0) + remote(1) + remote(2));
  const file = (balance: number) => balance ? [{ id: 7, county, product, agent: 1, balance }] : [];
  const growth = [0.06, 0.01, -0.02];
  let links: ParticipantPair[] = [];
  function open() {
    const month = banks.creditMonths, loan = banks.matched?.rights[0]?.loan;
    const transfers = participantCounties(c, model, industry, markets, banks, file(loan?.primary?.balance ?? 0), links);
    const depositLineFactor = deposits.clear(markets, banks, [0.05, 0.02, -0.01]);
    const left = runner.runOff(banks, { rates, cycle: NO_CYCLE });
    const sheet = banks.sheet.slice();
    const lent = transfers.clear(loans, left.repaid, left.chargedOff, growth, 0);
    expect(banks.sheet).toEqual(sheet);
    const tick = runner.open(banks, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: month % 3 === 2,
      depositLineFactor, loanOriginations: lent });
    tick.accrue(banks);
    function settle(deliveries: Delivery[], receipts: LeadMonth[], balance: number) {
      const result = tick.settle(banks, { month, catalog: c, deliveries, receipts, claims: new Map() });
      const apply = (batch = result, closing = file(balance)) => transfers.settle(batch, closing);
      function finish() {
        links = apply();
        tick.close(banks);
        expect(industryFailures(industry, banks)).toEqual([]);
        expect(marketFailures(model, industry, markets, banks)).toEqual([]);
        for (const a of [markets.loanLocal, markets.loanRemote, markets.remoteShare]) {
          expect(a.every(v => Number.isFinite(v) && v >= 0)).toBe(true);
        }
        const sum = industry.banks.reduce((total, _, b) => total + share(b), 0);
        if (remote(0) + remote(1) + remote(2) > 0) expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
        return result;
      }
      return { apply, finish, result };
    }
    function service(balance: number, paying: boolean, events: LeadMonth['events'] = [], matured = false) {
      return settle([], [{ month, id: need(loan).id, begin: matured ? read(0) : need(loan?.primary),
        close: read(balance, paying), events, servicingFee: fee }], balance);
    }
    return { lent, settle, service, issue: () => settle([delivery(product)], [], 40000) };
  }
  const reopen = (pairs: ParticipantPair[]) => participantCounties(c, model, industry, markets, banks,
    file(need(banks.matched?.rights[0]?.loan.primary).balance), pairs);
  return { open, markets, remote, local, share, away, book, file, reopen, links: () => links };
}

describe('participant principal in county markets', () => {
  it('adds only the funded parts at the borrower and removes their exact paid, charged and sold dollars', () => {
    const p = panel(ci, 1), t = p.open();
    const local = p.local(0), elsewhere = p.local(0, 0), remote = p.remote();
    const one = p.away(1), four = p.away(4);
    const issued = need(t.issue().finish().issued[0]);
    expect(p.local(0) - local).toBeCloseTo(200, 6);
    expect(p.local(0, 0)).toBe(elsewhere);
    expect(p.remote() - remote).toBeCloseTo(400, 6);
    expect(p.away(1) - one).toBeCloseTo(100, 5);
    expect(p.away(4) - four).toBeCloseTo(300, 5);
    expect((p.remote() - remote + p.local(0) - local) * 100 + issued.retained).toBeCloseTo(100000, 4);
    const run = (balance: number, events: LeadMonth['events'], part: number) => {
      const step = p.open();
      const here = p.local(0), there = p.remote();
      step.service(balance, false, events).finish();
      expect(here - p.local(0)).toBeCloseTo(part, 6);
      expect(there - p.remote()).toBeCloseTo(part * 2, 6);
    };
    run(30000, [], 50);
    run(21000, [{ kind: 'charged', before: 30000, amount: 9000, loan: 7 }], 45);
    run(0, [{ kind: 'sold', before: 21000, amount: 21000, loan: 7 }], 105);
  });

  it('leaves ordinary clearing unchanged, even with empty ordinary books and full remote extinction', () => {
    const p = panel(), twin = panel();
    p.open().issue().finish();
    twin.open().settle([], [], 0).finish();
    expect(p.local(1)).toBe(200);
    expect(p.remote()).toBe(400);
    expect([p.share(2), p.share(4)]).toEqual([0.25, 0.75]);
    for (const balance of [40000, 30000, 0]) {
      const step = p.open(), control = twin.open();
      const bp = industry.books.length + p.book;
      expect(step.lent[bp]).toBe(0);
      expect(step.lent[p.book]).toBe(control.lent[p.book]);
      const result = step.service(balance, balance > 0, [], !balance).finish();
      control.settle([], [], 0).finish();
      expect(p.remote()).toBe(balance / 100);
      expect(p.local(1)).toBe(balance / 200);
      const service = need(result.serviced[0]);
      expect(service.loan.balance).toBe(balance * 2.5);
      expect(p.local(1) + p.remote() + balance / 100).toBe(service.loan.balance / 100);
      if (!('desk' in service)) throw Error('Missing agent');
      if (!balance) expect(service.movements[0]?.kind).toBe('matured');
    }
    expect([p.share(2), p.share(4)]).toEqual([0, 0]);
  });

  it('keeps the last cents of a divided credit until the last payment', () => {
    const p = panel();
    p.open().issue().finish();
    p.open().service(1, true).finish();
    // floor(1 x 600 / 400) is one cent, on the last participant.
    expect([p.local(1), p.remote(), p.share(4)]).toEqual([0, 0.01, 1]);
    p.open().service(0, false).finish();
    expect([p.remote(), p.share(4)]).toEqual([0, 0]);
  });

  it('takes property off both local and remote loans at the foreclosure, including the final charge', () => {
    const p = panel();
    p.open().issue().finish();
    p.open().service(40000, false).finish();
    p.open().service(28000, false, [{ loan: 7, kind: 'charged', before: 40000, amount: 12000 }]).finish();
    expect([p.local(1), p.remote()]).toEqual([140, 280]);
    const result = p.open().service(0, false, [{ loan: 7, kind: 'charged', before: 28000, amount: 2000 },
      { loan: 7, kind: 'taken', before: 26000, amount: 26000 }]).finish();
    expect(result.journal.reduce((n, r) => n + r.inKind, 0)).toBe(39000);
    expect([p.local(1), p.remote()]).toEqual([0, 0]);
  });

  it('uses fixed county stock for a missing location and never puts note collections back in principal', () => {
    const p = panel(office, -1);
    p.open().issue().finish();
    expect([p.remote(0), p.remote(1), p.remote(2)]).toEqual([600, 0, 0]);
    p.open().service(40000, false).finish();
    p.open().service(30000, true, [{ loan: 7, kind: 'forgiven', before: 40000, amount: 10000, back: 3000 }]).finish();
    expect(p.remote(0)).toBe(450);
    let recovered = 0;
    for (let i = 1; i <= 6; i++) {
      const result = p.open().service(0, false).finish();
      recovered += result.journal.reduce((n, r) => n + r.nco, 0);
      expect(p.remote(0)).toBe(0);
    }
    expect(recovered).toBe(-235);
  });

  it('credits an inherited office under its present owner', () => {
    const p = panel(office, 1, true);
    p.open().issue().finish();
    expect(p.local(5)).toBe(200);
    expect(() => p.reopen([])).toThrow();
    expect(() => p.reopen(p.links().map(link => ({ ...link, pair: 0 })))).toThrow();
    expect(p.local(2)).toBe(100);
    expect(p.remote()).toBe(300);
    p.open().service(0, false).finish();
    expect([p.local(5), p.local(2), p.remote()]).toEqual([0, 0, 0]);
  });

  it('keeps remote principal remote after the subscriber acquires an office there', () => {
    const p = panel(office, 1, true);
    p.markets.owner[5] = 5;
    p.open().issue().finish();
    expect(p.remote()).toBe(500);
    p.markets.owner[5] = 1;
    p.open().service(20000, true).finish();
    expect([p.local(5), p.local(2), p.remote()]).toEqual([0, 50, 250]);
    p.open().service(0, false).finish();
    expect(p.remote()).toBe(0);
  });

  it('refuses corrupted or repeated activity before changing any county or share', () => {
    const p = panel(), issue = p.open().issue(), sale = need(issue.result.issued[0]);
    const before = structuredClone(p.markets);
    expect(() => issue.apply({ ...issue.result, issued: [sale, sale] })).toThrow();
    expect(() => issue.apply({ ...issue.result, issued: [{ ...sale, sold: sale.sold + 1 }] })).toThrow();
    expect(() => issue.apply(issue.result, p.file(39999))).toThrow();
    expect(p.markets).toEqual(before);
    issue.finish();
    expect(() => issue.apply()).toThrow();
    const next = p.open().service(20000, true), service = need(next.result.serviced[0]);
    if (!('desk' in service)) throw Error('Missing agent');
    const snapshot = structuredClone(p.markets);
    const rows = service.rows.map(r => ({ ...r }));
    need(rows.at(-1)).repaid++;
    expect(() => next.apply({ ...next.result, serviced: [{ ...service, rows }] })).toThrow();
    expect(() => next.apply({ ...next.result, serviced: [service, service] })).toThrow();
    expect(() => next.apply(next.result, [{ ...need(p.file(20000)[0]), county: 1 }])).toThrow();
    expect(p.markets).toEqual(snapshot);
    next.finish();
  });
});
