import { authority } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { payOperatingExpenses } from '../src/bank/opex';
import { refusalOf } from '../src/businesses/line-history';
import { priceLevel } from '../src/game/compliance';
import { applicationCosts, filingCents } from '../src/game/applications';
import type { GameState } from '../src/index';
import { companyBench, need } from '../bin/company-lines';

/** What it costs to file for a business: quoted, paid and told as one sum, at the prices of the month it is filed in (review 3.6). */
const b = companyBench(), { engine, c } = b, professional = need(c.config.opex.lines.find((line) => line.id === c.config.applications.line)).account;
const early = b.opening(), late = structuredClone(early);
b.play(late, 24);
const sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);
/** What the month charged to professional fees by an entry of the filing's own; and what the cost lines charge for it, by paying the month's lines with it and without. */
function charged(before: GameState, s: GameState, month: number) {
  const account = c.chart.leaves.findIndex((leaf) => leaf.code === professional);
  const own = sum(s.bank.ledger.journal.filter((entry) => entry.period === month && entry.source === 'business.powers').flatMap((entry) => entry.lines.filter((line) => line.account === account).map((line) => Number(line.amount))));
  const [bare = 0, paid = 0] = [undefined, applicationCosts(c, s, month)].map((added) => {
    const bank = structuredClone(before.bank);
    payOperatingExpenses(c, bank, month, added);
    return Number(bank.ledger.balances[account]) - Number(before.bank.ledger.balances[account]);
  });
  return { own, more: paid - bare };
}

describe.each([['early', early], ['two years later', late]] as const)('a launch %s', (_, from) => {
  const month = from.meta.monthIndex, seen = { filed: 0, own: 0 };
  it.each(authority.profiles.map((p) => [p.id, p] as const))('costs what was quoted, on the books and in every list: %s', (id, p) => {
    for (const mode of p.modes) {
      const s = structuredClone(from), drawn = engine.launchProposal(s, id, mode);
      if (!drawn) continue;
      const terms = drawn.terms, quote = engine.launchReview(s, terms), way = need(engine.businessCatalog(s).lines.find((line) => line.id === id)?.ways.find((one) => one.mode === mode));
      expect(way.reviews).toEqual(quote.reviews.map(({ odds: _odds, ...review }) => review));
      if (!quote.open) continue;
      const total = sum(quote.reviews.map((review) => review.cost));
      b.sign(s, { business: { action: 'launch', id: s.businesses.next, month, terms } });
      b.play(s);
      const filed = need(s.businesses.cases.at(-1)), { own, more } = charged(from, s, month);
      expect([filed.filed, total]).toEqual([month, Math.round(sum(filed.reviews.map((review) => review.cost)) * 100 * priceLevel(c, month))]);
      // Of its own entry to the cent. Paid with the month's other professional fees, those are rounded with it: within a cent.
      if (own) expect([own, more]).toEqual([total, 0]);
      else expect(Math.abs(more - total)).toBeLessThanOrEqual(1);
      const shown = need(engine.businesses(s).cases.find((one) => one.id === filed.id));
      expect(shown.filingCosts.reviews).toEqual(quote.reviews.map((review) => review.cost));
      expect(engine.applications(s).business.filter((row) => row.caseId === filed.id).map((row) => Math.round(row.cost * 100))).toEqual(shown.filingCosts.reviews);
      // Refused later, when prices have risen on, it cost what was paid.
      const refused = { ...filed, status: 'refused' as const, reviews: filed.reviews.map((review) => ({ ...review, granted: false })) };
      expect(refusalOf(c, { meta: { ...s.meta, monthIndex: (month + 9) as typeof s.meta.monthIndex } }, refused)?.cost).toBe(total);
      if (total) seen.filed++;
      if (own) seen.own++;
    }
  });
  it('is asked of lines that pay by an entry of their own and of lines that pay with the bank’s other fees', () => {
    expect(seen.own).toBeGreaterThan(2);
    expect(seen.filed).toBeGreaterThan(seen.own + 10);
  });
});
it('quotes the trust department of the review at $38,298.21, as it is paid', () => {
  expect(early.meta.monthIndex).toBe(14);
  const drawn = need(engine.launchProposal(early, 'trust', 'build'));
  expect(sum(engine.launchReview(early, drawn.terms).reviews.map((review) => review.cost))).toBe(3_829_821);
});
it('divides the sum over the filings without a cent lost, each within a cent of its own', () => {
  fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 5_000_000 }).map((cents) => cents / 100), { maxLength: 8 }), fc.integer({ min: 0, max: 600 }), (fees, month) => {
    const rows = filingCents(c, fees, month), prices = priceLevel(c, month);
    expect(sum(rows)).toBe(Math.round(fees.reduce((n, fee) => n + fee, 0) * 100 * prices));
    rows.forEach((row, i) => { expect(Math.abs(row - (fees[i] ?? 0) * 100 * prices)).toBeLessThanOrEqual(1.001); expect(row).toBeGreaterThanOrEqual(0); });
  }));
});
