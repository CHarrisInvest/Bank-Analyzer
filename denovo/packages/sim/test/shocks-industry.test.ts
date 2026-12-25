import { bankConfig } from '@denovo/config';
import { expect, it } from 'vitest';
import { need } from '../bin/insurer-market';
import { shockBench } from '../bin/shocks';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { industryStruck } from '../src/shocks/effects';
import { buildShockModel } from '../src/shocks/disasters';
import { fixtureAssets } from './macro-fixture';

const b = shockBench();
const { engine } = b;
const [model, industry] = [need(engine.markets), need(engine.industry)];
const shocks = need(buildShockModel(bankConfig, engine.regional, model, industry, engine.catalog.macro, fixtureAssets().macro));
const B = industry.books.length;

it('the other banks’ loans fall behind by what each lends in the struck county, from its offices there or from elsewhere (B4, M8)', () => {
  const s = b.play(b.open(), 2);
  const [markets, banks] = [need(s.markets), need(s.industry)];
  const struck = need(industryStruck(shocks, { struck: [{ month: 9, county: 0, hazard: 'hail', damage: 0.02, value: 1 }] }, 9, model, industry, markets, banks));
  const M = model.loanMarkets.length;
  let real = 0;
  model.loanMarkets.forEach((market, m) => {
    const product = bankConfig.industry.books[need(industry.books[market.book]).id]?.product;
    const land = bankConfig.shocks.late.realProperty.includes(need(bankConfig.loanProducts.find((x) => x.id === product)).collateral);
    real += Number(land);
    const share = 0.02 * (land ? 3 : 1.5);
    let there = 0;
    let all = 0;
    for (let bank = 0; bank < 4; bank++) {
      const held = need(banks.sheet[bank * industry.sheet.count + need(industry.books[market.book]).line]);
      there += need(struck.share[bank * B + market.book]) * held;
      all += held;
    }
    let lent = need(markets.loanRemote[M * 0 + m]);
    for (let h = need(model.countyStart[0]); h < need(model.countyStart[1]); h++) if (need(model.holderPair[h]) >= 0) lent += need(markets.loanLocal[need(model.holderPair[h]) * M + m]);
    expect(Math.abs(there - lent * share)).toBeLessThan(1 + 1e-6 * all);
  });
  expect(real).toBeGreaterThan(3);
  expect(real).toBeLessThan(M);
  // Bank 2 has its office, and its loans, in another county.
  expect(need(struck.share[2 * B + industry.books.findIndex((x) => x.id === 'ci')])).toBeLessThan(0.001);
});

it('a tenth are in real trouble and the rest have missed a payment; nothing is charged off that month and no other draw moves', () => {
  const [hit, twin] = [b.play(b.open(), 2), b.play(b.open(), 2)];
  b.strike(hit, [0, 0.02]);
  b.play(hit); b.play(twin);
  const [x, y] = [need(hit.industry), need(twin.industry)];
  const p = industry.books.findIndex((book) => book.id === 'mortgage');
  let [struck, deep] = [0, 0];
  for (let bank = 0; bank < 4; bank++) {
    const at = (bank * B + p) * LATE_SLOTS;
    const more = (slot: number) => need(x.late[at + slot]) - need(y.late[at + slot]);
    const [missed, troubled] = [more(LATE.missed), more(LATE.troubled)];
    struck += missed + troubled;
    deep += troubled;
    if (missed + troubled > 1) expect(troubled / (missed + troubled)).toBeCloseTo(0.1, 6);
    for (const slot of [LATE.days60, LATE.days90, LATE.liquidation]) expect(more(slot)).toBeCloseTo(0, 6);
  }
  expect(struck).toBeGreaterThan(1e6);
  expect(deep / struck).toBeCloseTo(0.1, 6);
  expect(x.bookChargeOffs).toEqual(y.bookChargeOffs);
});

it('a county wholly destroyed, again and again, ties every month: other banks, shares, and the bank whose home it is', () => {
  const s = b.open('WORST');
  // Every invariant is on: a balance under nothing or a market that does not tie throws.
  for (let k = 0; k < 48 && s.status === 'active'; k++) {
    if (k === 2 || k === 14) b.strike(s, [0, 1]);
    if (k === 3) b.strike(s, [1, 1]);
    b.play(s);
    expect(b.deposits(s, 0)).toBeGreaterThan(0);
  }
  expect(s.meta.monthIndex).toBeGreaterThan(12);
}, 60_000);

it('a bank that fails in a struck county and its buyer tie, the storm’s money and loans with the buyer after', () => {
  const s = b.play(b.open('RUIN'), 1);
  const banks = need(s.industry);
  const L = industry.sheet.count;
  const equity = industry.sheet.equity.reduce((n, i) => n + need(banks.sheet[i]), 0) + 50e6;
  const owed = industry.sheet.columns.indexOf('otherLiabilities');
  banks.sheet[industry.sheet.retainedEarnings] = need(banks.sheet[industry.sheet.retainedEarnings]) - equity;
  banks.sheet[owed] = need(banks.sheet[owed]) + equity;
  expect(L).toBeGreaterThan(owed);
  b.strike(s, [0, 0.3], [1, 0.3]);
  for (let k = 0; k < 40; k++) b.play(s);
  expect(need(s.industry).closed[0]).toBeGreaterThanOrEqual(0);
  expect(need(s.markets).owner[0]).not.toBe(0);
}, 60_000);
