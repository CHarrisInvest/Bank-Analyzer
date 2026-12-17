import type { ValuationRules } from '@denovo/config';
import { log } from '../core/dmath';
import { MONTHS_PER_YEAR as YEAR } from '../core/time';
import type { GameState } from '../game/state';
import type { IndustryModel } from '../industry/model';
import { bankAssets, bankSecurities } from '../industry/selectors';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS } from '../industry/state';
import { ratio } from './scorecard';

export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return ((sorted[mid] as number) + (sorted[sorted.length - 1 - mid] as number)) / 2;
}

// Dollar aggregates. Never synthesize a cap table, parent or traded observation.
type Observation = {
  bank: number;
  distance: number;
  assets: number;
  averageAssets: number;
  equity: number;
  economic: number;
  income: number;
  fees: number;
  afterTaxFees: number;
};

export function compare(rows: Observation[], r: ValuationRules, through: number) {
  const ranked = rows.slice().sort((a, b) => b.fees - a.fees || a.bank - b.bank);
  const top = ranked.slice(0, 5);
  const sum = (f: (x: Observation) => number) => rows.reduce((a, b) => a + f(b), 0);
  const average = sum((x) => x.averageAssets);
  const net = sum((x) => x.income);
  const fees = sum((x) => x.fees);
  const selected = rows
    .slice()
    .sort((a, b) => a.distance - b.distance || a.bank - b.bank)
    .slice(0, r.peerCount);
  const usable = selected.filter((x) => x.equity > r.thin * x.assets && x.economic > r.thin * x.assets);
  function center(without: boolean) {
    if (usable.length < r.minimumPeers) return null;
    return median(usable.map((x) => (x.income - (without && top.includes(x) ? x.afterTaxFees : 0)) / x.equity));
  }
  return {
    through,
    published: through + 1,
    count: rows.length,
    selected,
    usable: usable.length,
    rotce: center(false),
    withoutTop: center(true),
    medianRoa: median(rows.map((x) => x.income / x.averageAssets)),
    aggregateRoa: ratio(net, average),
    fees,
    top: top.map((x) => ({ bank: x.bank, fees: x.fees })),
    topShare: ratio(
      top.reduce((a, b) => a + b.fees, 0),
      fees,
    ),
    stressedRoa: ratio(net - top.reduce((a, b) => a + b.afterTaxFees, 0), average),
    markGap: median(usable.map((x) => (x.equity - x.economic) / x.equity)),
  };
}
export type Comparison = ReturnType<typeof compare>;

/** At the opening of the filing month, before the industry runs again.
 * Rank within the operating bank's current asset band. Include losses and
 * fee-heavy filers in the cohort and in the nearest ten. */
export function filings(model: IndustryModel, s: GameState, through: number, r: ValuationRules) {
  const industry = s.industry,
    last = s.summaries.at(-1);
  if (!industry || !last || last.month !== through) return null;
  const target = last.totalAssets / 100;
  const band = (a: number) => model.peerGroups.findLastIndex((g) => a >= g.minAssets);
  const group = band(target);
  const rows: Observation[] = [];
  for (let bank = 0; bank < model.count; bank++) {
    if (!model.filed[bank] || !model.established[bank] || Number(industry.closed[bank]) >= 0) continue;
    const assets = bankAssets(model, industry, bank);
    if (!(assets > 0 && target > 0) || band(assets) !== group) continue;
    const at = bank * model.sheet.count;
    const line = (i: number) => Number(industry.sheet[at + i]);
    const loans = model.books.reduce((n, b) => n + line(b.line), 0);
    const deposits = model.sheet.deposits.reduce((n, d) => n + line(d.line), 0);
    const mix =
      Math.abs(loans / assets - last.loans / last.totalAssets) +
      Math.abs(deposits / assets - last.deposits / last.totalAssets);
    const distance = Math.abs(log(assets / target)) + r.mixWeight * mix;
    let income = 0,
      fees = 0,
      averageAssets = 0;
    for (let j = 0; j < RESULT_MONTHS; j++) {
      const i = (j * model.count + bank) * RESULT_LINES.length;
      income += Number(industry.results[i + RESULT_AT.netIncome]);
      fees += Number(industry.results[i + RESULT_AT.noninterestIncome]);
      averageAssets += Number(industry.results[i + RESULT_AT.assets]) / RESULT_MONTHS;
    }
    if (averageAssets <= 0) continue;
    const marks = bankSecurities(model, industry, bank);
    fees *= YEAR / RESULT_MONTHS;
    rows.push({
      bank,
      distance,
      assets,
      averageAssets,
      equity: marks.equity,
      economic: marks.equityAllIn,
      income: (income * YEAR) / RESULT_MONTHS,
      fees,
      afterTaxFees: fees * (1 - Number(model.rates.tax[bank])),
    });
  }
  return compare(rows, r, through);
}
