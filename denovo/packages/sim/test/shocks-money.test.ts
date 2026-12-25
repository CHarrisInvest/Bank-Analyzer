import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need } from '../bin/insurer-market';
import { shockBench } from '../bin/shocks';
import { aidIn, aidOf, damageIn, depositAid, destroyed, fallBehind, hitsOf, incomeSwings, leavingSwings, rebuilding, rebuildingIn } from '../src/shocks/effects';
import { createDepositClearing, createLoanClearing, DM, LMK, LOAN_MARKET, projectGuest, type Struck } from '../src/index';

const at = (month: number, county: number, damage: number, value = 5_000_000_000): Struck => ({ month, county, hazard: 'hail', damage, value });
const sum = (xs: Iterable<number>) => [...xs].reduce((a, b) => a + b, 0);
const b = shockBench();
const model = need(b.engine.markets);
const clears = createDepositClearing(bankConfig.marketDynamics, model, need(b.engine.industry), bankConfig.satisfaction, bankConfig.marketing);

describe('money after a storm (B1)', () => {
  const storm = need(hitsOf({ struck: [at(5, 0, 0.1)] })[0]);
  const flows = Array.from({ length: 60 }, (_, m) => aidIn(bankConfig, storm, m));
  it('comes in nine equal parts and leaves in twenty-seven, to nothing', () => {
    // A tenth of $5,000 million; half of the 60% insurers pay, and the 10% of federal aid.
    expect(destroyed(storm)).toBe(500_000_000);
    expect(aidOf(bankConfig, storm)).toBeCloseTo(200_000_000, 4);
    expect(flows.slice(0, 6).every((x) => x === 0)).toBe(true);
    for (let m = 6; m <= 14; m++) expect(flows[m]).toBeCloseTo(200_000_000 / 9, 4);
    for (let m = 15; m <= 41; m++) expect(flows[m]).toBeCloseTo(-200_000_000 / 27, 4);
    expect(flows.slice(42).every((x) => x === 0)).toBe(true);
    expect(Math.abs(sum(flows))).toBeLessThan(1);
    expect(sum(flows.filter((x) => x > 0))).toBeCloseTo(200_000_000, 2);
  });
  it('adds up over storms that overlap, and two of one month destroy no more than all there is', () => {
    const s = b.open();
    const segments = need(s.markets);
    const dollars = (struck: Struck[], month: number) => sum(depositAid(bankConfig, { struck }, month, model, segments)?.slice(0, b.segments) ?? []);
    const [one, two] = [at(5, 0, 0.01), at(12, 0, 0.02)];
    for (let m = 5; m < 60; m++) expect(dollars([one, two], m)).toBeCloseTo(dollars([one], m) + dollars([two], m), 3);
    expect(damageIn({ struck: [at(5, 0, 0.8), at(5, 0, 0.7), at(4, 0, 0.1), at(5, 2, 0.2)] }, 5)).toEqual(new Map([[0, 1], [2, 0.2]]));
  });
  it('goes to the kinds of depositor named, by what each holds, in the struck county alone, and takes no more than they hold', () => {
    const s = b.open();
    const markets = need(s.markets);
    const aid = need(depositAid(bankConfig, { struck: [at(5, 0, 0.1)] }, 6, model, markets));
    const held = model.segments.map((_, k) => need(markets.segments[k]));
    const among = model.segments.map((id) => bankConfig.shocks.aid.segments.includes(id));
    const total = sum(held.filter((_, k) => among[k]));
    model.segments.forEach((_, k) => expect(aid[k]).toBeCloseTo(among[k] ? (200_000_000 / 9) * (need(held[k]) / total) : 0, 4));
    expect(aid.slice(b.segments).every((x) => x === 0)).toBe(true);
    const drained = need(depositAid(bankConfig, { struck: [at(5, 0, 1, 1e13)] }, 20, model, markets));
    model.segments.forEach((_, k) => expect(-need(drained[k])).toBeCloseTo(among[k] ? need(held[k]) : 0, 4));
  });
});

describe('what is borrowed to rebuild (B3)', () => {
  it('is a quarter of the damage, in thirty-four equal parts from the third month, once, in the markets named', () => {
    const storm = need(hitsOf({ struck: [at(5, 0, 0.1)] })[0]);
    const months = Array.from({ length: 60 }, (_, m) => rebuildingIn(bankConfig, storm, m));
    expect(sum(months)).toBeCloseTo(125_000_000, 2);
    expect(months.map((x, m) => (x ? m : -1)).filter((m) => m >= 0)).toEqual(Array.from({ length: 34 }, (_, k) => k + 8));
    const ids = model.loanMarkets.map((x) => x.id);
    const asked = need(rebuilding(bankConfig, { struck: [at(5, 1, 0.1)] }, 8, ids, 3));
    ids.forEach((id, m) => {
      expect(asked[1 * ids.length + m]).toBeCloseTo((125_000_000 / 34) * (bankConfig.shocks.rebuilding.markets[id] ?? 0), 5);
      expect(asked[m]).toBe(0);
    });
    // Every market the config names is one the data has.
    for (const id of Object.keys(bankConfig.shocks.rebuilding.markets)) expect(ids).toContain(id);
  });
});

describe('loans that fall behind', () => {
  it('are three for each hundredth destroyed on real property, half that on others, and a quarter at the most', () => {
    const { shocks } = bankConfig;
    expect(fallBehind(shocks, 0.01, true)).toBeCloseTo(0.03, 12);
    expect(fallBehind(shocks, 0.01, false)).toBeCloseTo(0.015, 12);
    expect(fallBehind(shocks, 0.5, true)).toBe(0.25);
    expect(fallBehind(shocks, 1, false)).toBe(0.25);
  });
});

describe('the county markets with a storm in them (B2, B3)', () => {
  it('take the money in and let it go again: the county’s deposits stand higher by it, and the bank has its cleared share', () => {
    const [hit, twin, away] = [b.play(b.open(), 2), b.play(b.open(), 2), b.play(b.open(), 2)];
    // Just under what shuts an office: the bank wins customers as ever.
    b.strike(hit, [0, 0.019]);
    b.strike(away, [2, 0.019]);
    const peak = { county: 0, bank: 0 };
    let last = 0;
    for (let k = 0; k <= 37; k++) {
      for (const s of [hit, twin, away]) b.play(s);
      const more = b.deposits(hit, 0) - b.deposits(twin, 0);
      const own = (need(hit.summaries.at(-1)).deposits - need(twin.summaries.at(-1)).deposits) / 100;
      if (k === 9) { peak.county = more; peak.bank = own; }
      last = more;
    }
    const all = 0.019 * 80e6 * 0.45 * 140 * 0.4;
    // People who left take a little with them; what the aid grew by with the county stays.
    expect(peak.county / all).toBeGreaterThan(0.85);
    expect(peak.county / all).toBeLessThan(1.05);
    expect(peak.bank).toBeGreaterThan(0);
    expect(peak.bank).toBeLessThan(peak.county / 2);
    expect(Math.abs(last) / all).toBeLessThan(0.25);
    // With no office in the struck county the bank gets none of it: it moves by hundredths of a percent, as people move about the nation.
    expect(Math.abs(need(away.summaries.at(-1)).deposits / need(twin.summaries.at(-1)).deposits - 1)).toBeLessThan(0.01);
  }, 60_000);
  it('pass on what a bank held in its growth may not take', () => {
    const clearing = need(b.engine.markets);
    const run = (room: number | undefined, struck: boolean) => {
      const s = b.play(b.open(), 3);
      if (struck) { s.shocks = { struck: [at(1, 0, 0.1)] }; }
      const counties = need(s.franchise).deposits.reduce((x, y) => x + y, 0);
      // The markets are cleared alone, as the month clears them.
      const aid = depositAid(bankConfig, s.shocks, 3, clearing, need(s.markets));
      clears.clear(need(s.markets), need(s.industry), null, { guest: need(s.franchise), rates: new Float64Array(b.segments).fill(0.02), ...(room === undefined ? {} : { room }) }, undefined, undefined, aid);
      return { gained: sum(need(s.franchise).depositGained), county: b.deposits(s, 0), counties };
    };
    const [open, held, none] = [run(undefined, true), run(1000, true), run(undefined, false)];
    expect(open.gained).toBeGreaterThan(none.gained);
    expect(held.gained).toBeCloseTo(1000, 6);
    // The county has the money whoever took it.
    expect(held.county).toBeCloseTo(open.county, 2);
    expect(open.county - none.county).toBeCloseTo((0.1 * 5_000_000_000 * 0.4) / 9, 0);
  });
  it('lose what is drawn down though it is more than what moves in a month: every holder alike, in a county of the bank’s and in one that is not', () => {
    for (const county of [0, 2]) {
      const s = b.play(b.open(), 3);
      const markets = need(s.markets);
      const before = markets.segments.slice(county * b.segments, (county + 1) * b.segments);
      const run = (aid: Float64Array | null) => {
        const x = structuredClone(s);
        clears.clear(need(x.markets), need(x.industry), null, { guest: need(x.franchise), rates: new Float64Array(b.segments).fill(0.02) }, undefined, undefined, aid);
        return need(x.markets).segments.slice(county * b.segments, (county + 1) * b.segments);
      };
      const aid = new Float64Array(3 * b.segments);
      for (let k = 0; k < b.segments; k++) aid[county * b.segments + k] = -0.3 * need(before[k]);
      const [kept, plain] = [run(aid), run(null)];
      for (let k = 0; k < b.segments; k++) if (need(before[k]) > 0) expect(need(kept[k]) - need(plain[k])).toBeCloseTo(-0.3 * need(before[k]), 0);
    }
  });
  it('take the same into a projection: what does not come to the bank is the other holders’, and is no growth', () => {
    const s = b.play(b.open(), 3);
    const guest = structuredClone(need(s.franchise));
    const plain = structuredClone(guest);
    const [S, M] = [b.segments, b.loanMarkets];
    const aid = new Float64Array(S);
    const rebuilt = new Float64Array(M);
    aid[0] = 5e6;
    rebuilt[model.loanMarkets.findIndex((x) => x.id === 'ci')] = 2e6;
    const postures = new Array<number>(M).fill(0);
    projectGuest(bankConfig.marketDynamics, model.segments, M, guest, new Float64Array(S).fill(0.02), postures, undefined, undefined, undefined, undefined, undefined, undefined, aid, rebuilt);
    projectGuest(bankConfig.marketDynamics, model.segments, M, plain, new Float64Array(S).fill(0.02), postures);
    const more = (of: (g: typeof guest) => number) => of(guest) - of(plain);
    const [bank, others] = [more((g) => need(g.depositGained[0])), more((g) => need(g.depositMarket[DM.total]))];
    expect(bank).toBeGreaterThan(0);
    expect(others).toBeGreaterThan(0);
    expect(bank + others).toBeCloseTo(5e6, 0);
    const m = model.loanMarkets.findIndex((x) => x.id === 'ci');
    expect(more((g) => need(g.lending[m])) + more((g) => need(g.loanMarket[m * LOAN_MARKET.length + LMK.stock]))).toBeCloseTo(2e6, 0);
    expect(guest.depositMarket[DM.growth]).toBe(plain.depositMarket[DM.growth]);
    // What its marketing brings it is as much more as in a month without a storm's money and loans in it.
    const usual = structuredClone(need(s.franchise));
    const brought = structuredClone(need(s.franchise));
    const marketing = { deposits: new Float64Array(S), loans: new Float64Array(M), pull: new Float64Array(1).fill(1) };
    marketing.deposits[0] = 20_000;
    marketing.loans[m] = 10_000;
    projectGuest(bankConfig.marketDynamics, model.segments, M, brought, new Float64Array(S).fill(0.02), postures, undefined, undefined, undefined, undefined, marketing, undefined, aid, rebuilt);
    projectGuest(bankConfig.marketDynamics, model.segments, M, usual, new Float64Array(S).fill(0.02), postures, undefined, undefined, undefined, undefined, marketing);
    expect(need(usual.depositGained[0]) - need(plain.depositGained[0])).toBeGreaterThan(20_000);
    expect(need(brought.depositGained[0]) - need(guest.depositGained[0])).toBeCloseTo(need(usual.depositGained[0]) - need(plain.depositGained[0]), 2);
    expect(need(brought.lending[m]) - need(guest.lending[m])).toBeCloseTo(10_000, 2);
  });
  it('take from the bank in a projection its part of what is drawn down, though it is more than what moves in a month', () => {
    const s = b.play(b.open(), 3);
    const guest = structuredClone(need(s.franchise));
    // Three tenths of all there is, and nothing grows.
    const all = need(guest.depositMarket[DM.total]) + need(guest.deposits[0]);
    guest.depositMarket[DM.growth] = 0;
    const [lost, moving] = [structuredClone(guest), need(guest.depositMarket[DM.moving])];
    const aid = new Float64Array(b.segments);
    aid[0] = -0.3 * all;
    const run = (g: typeof guest, money: Float64Array | null) => projectGuest(bankConfig.marketDynamics, model.segments, b.loanMarkets, g, new Float64Array(b.segments).fill(0.02), new Array<number>(b.loanMarkets).fill(0), undefined, undefined, undefined, undefined, undefined, undefined, money);
    run(guest, aid);
    run(lost, null);
    expect(guest.depositGained[0]).toBe(0);
    // Everything in motion goes first; the rest is taken alike from all that stood still, the bank's with the others'.
    const left = need(lost.depositLost[0]);
    const rest = (0.3 * all - moving - left) / (all - moving - left);
    expect(rest).toBeGreaterThan(0.2);
    expect(need(guest.depositLost[0])).toBeCloseTo(left + rest * (need(guest.deposits[0]) - left), 2);
  });
  it('lend what is rebuilt on top of the rest, once: a market not named is as it was, and one with no lender lends none', () => {
    const industry = need(b.engine.industry);
    const lending = createLoanClearing(bankConfig.marketDynamics, model, industry, bankConfig.satisfaction, bankConfig.marketing);
    const none = new Float64Array(industry.count * industry.books.length);
    const ids = model.loanMarkets.map((x) => x.id);
    const start = b.play(b.open(), 3);
    const county = { deposits: new Float64Array(b.segments), loans: new Float64Array(ids.length), pull: new Float64Array(1).fill(1) };
    county.loans[ids.indexOf('ci')] = 10_000;
    const lentBy = (asked: Float64Array | null, marketed: boolean) => {
      const s = structuredClone(start);
      lending.clear(need(s.markets), need(s.industry), none, none, null, 0, { guest: need(s.franchise), postures: ids.map(() => 0), ...(marketed ? { county } : {}) }, asked);
      return { s, own: need(s.franchise).lending };
    };
    const run = (asked: Float64Array | null) => {
      const { s, own } = lentBy(asked, false);
      return ids.map((id, m) => [0, 1, 2].map((county) => b.loans(s, county, id) + (county === 0 ? need(own[m]) : 0)));
    };
    const [before, after] = [run(null), run(rebuilding(bankConfig, { struck: [at(1, 0, 0.1)] }, 4, ids, 3))];
    ids.forEach((id, m) => {
      const lent = need(need(before[m])[0]) > 0 ? (125_000_000 / 34) * (bankConfig.shocks.rebuilding.markets[id] ?? 0) : 0;
      expect(need(need(after[m])[0]) - need(need(before[m])[0])).toBeCloseTo(lent, 2);
      for (const county of [1, 2]) expect(need(after[m])[county]).toBeCloseTo(need(need(before[m])[county]), 2);
    });
    expect(need(need(before[ids.indexOf('ci')])[0])).toBeGreaterThan(0);
    // The bank's marketing brings it as much as it asks for, of a month with these loans in it too.
    const asked = rebuilding(bankConfig, { struck: [at(1, 0, 0.1)] }, 4, ids, 3);
    const m = ids.indexOf('ci');
    for (const extra of [null, asked]) expect(need(lentBy(extra, true).own[m]) - need(lentBy(extra, false).own[m])).toBeCloseTo(10_000, 2);
  });
  it('see neither the dip in income nor the way back from it', () => {
    const regional = need(b.engine.regional);
    const hit = b.play(b.strike(b.open(), [0, 0.06]), 1);
    const twin = b.play(b.open(), 1);
    for (let k = 0; k < 30; k++) {
      const month = hit.meta.monthIndex - 1;
      const swing = need(incomeSwings(bankConfig.shocks, regional, hit.shocks, month).get(0));
      expect(b.growth(hit, 0, 'income') - swing).toBeCloseTo(b.growth(twin, 0, 'income'), 10);
      if (k === 0) expect(swing).toBeCloseTo(12 * Math.log(0.94), 10);
      else expect(swing).toBeGreaterThan(0);
      const gone = need(leavingSwings(bankConfig.shocks, regional, hit.shocks, month).get(0));
      expect(gone).toBeLessThan(0);
      expect(b.growth(hit, 0, 'population') - b.growth(twin, 0, 'population')).toBeCloseTo(gone / bankConfig.regional.deposits.populationElasticity, 10);
      b.play(hit); b.play(twin);
    }
  }, 60_000);
});
