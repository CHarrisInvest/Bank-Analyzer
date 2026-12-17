import { ENFORCEMENT_ACTIONS, ratings as r } from '@denovo/config';
import { band, confidence, DEFAULT, investmentGrade, ratio, review, scorecard, setback } from '../corporate/scorecard';
import type { IndustryModel } from './model';
import type { IndustryCapital } from './capital';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS, type IndustryState } from './state';

export function newCoverage(n: number) {
  return {
    grade: new Uint8Array(n),
    target: new Uint8Array(n),
    signal: new Uint8Array(n),
    shock: new Float32Array(n),
    age: new Uint8Array(n),
    lost: new Uint8Array(n),
    history: [] as { month: number; grade: Uint8Array; signal: Uint8Array }[],
    stress: 0,
  };
}
export type IndustryCoverage = ReturnType<typeof newCoverage>;
type Economy = { stress: number; cycle: number | null };

// Only game states opt in. The standalone filing backtests never acquire
// invented engagements, pricing changes or municipal preferences.
export function measureIndustry(model: IndustryModel, state: IndustryState, capital: IndustryCapital, economy: Economy) {
  const files = state.agency;
  if (!files) return;
  files.stress = economy.stress;
  const { sheet, books, count } = model;
  for (let b = 0; b < count; b++) {
    if ((state.closed[b] as number) >= 0 || !model.filed[b]) continue;
    const at = b * sheet.count;
    const line = (i: number) => state.sheet[at + i] as number;
    const cap = capital.measure(state, b);
    if (!files.grade[b] && cap.totalAssets < r.industryMinimum) continue;
    let income = 0,
      assets = 0,
      positive = 0,
      losses = 0;
    for (let j = 0; j < RESULT_MONTHS; j++) {
      const base = (j * count + b) * RESULT_LINES.length;
      const net = state.results[base + RESULT_AT.netIncome] as number;
      income += net;
      if (net > 0) positive++;
      assets += state.results[base + RESULT_AT.assets] as number;
      losses += state.results[base + RESULT_AT.chargeOffs] as number;
    }
    let loans = 0,
      biggest = 0,
      businesses = 0;
    for (const book of books) {
      const held = Math.max(0, line(book.line));
      loans += held;
      biggest = Math.max(biggest, held);
      if (held) businesses++;
    }
    const deposits = sheet.deposits.reduce((v, d) => v + line(d.line), 0);
    const wholesale = sheet.borrowings.reduce((v, i) => v + line(i), 0) + deposits * (model.depositFacts.brokered[b] as number);
    const securities = sheet.debtSecurities.reduce((v, i) => v + line(i), 0) + (state.securitiesGain[b] as number);
    const cash = line(sheet.cash) + Math.max(0, securities) * (1 - r.liquidHaircut);
    files.target[b] = scorecard({
      ...economy,
      assets: cap.totalAssets,
      leverage: cap.leverageRatio,
      allIn: cap.tangibleEquityAllInRatio,
      cet1: cap.riskWeightedAssets ? cap.cet1Ratio : null,
      total: cap.riskWeightedAssets ? cap.totalRatio : null,
      npa: ratio(cap.pastDue, loans),
      nco: ratio(losses, loans),
      concentration: ratio(biggest, loans),
      roa: ratio(RESULT_MONTHS * income, assets),
      months: RESULT_MONTHS,
      profitable: positive / RESULT_MONTHS,
      ltd: ratio(loans, deposits),
      wholesale: ratio(wholesale, cap.totalAssets),
      uninsured: ratio(state.uninsured[b] as number, deposits),
      coverage: ratio(cash, r.outflow * deposits),
      counties: null,
      businesses,
      formal: (state.enforcement[b] as number) >= ENFORCEMENT_ACTIONS.indexOf('formal'),
      failed: false,
    }).target;
  }
}
export function publishIndustry(s: IndustryState, month: number) {
  const files = s.agency;
  if (!files) return;
  const { grade, signal, shock, age, history, target, lost } = files;
  for (let b = 0; b < grade.length; b++) {
    if (!target[b]) continue;
    const old = grade[b] as number;
    const next = review(old, signal[b] === 1, (s.closed[b] as number) >= 0 ? DEFAULT : (target[b] as number), files.stress);
    grade[b] = next.grade;
    signal[b] = next.watch ? 3 : next.outlook === 'negative' ? 2 : next.outlook === 'positive' ? 1 : 0;
    const hit = setback(old, next.grade);
    if (hit) {
      shock[b] = Math.max(hit, (shock[b] as number) * Math.max(0, 1 - (age[b] as number) / r.shockMonths));
      age[b] = 0;
    }
    if (investmentGrade(old) && !investmentGrade(next.grade)) lost[b] = 1;
  }
  history.push({ month, grade: grade.slice(), signal: signal.slice() });
}
export function industryConfidence(files: IndustryCoverage, b: number, capital: number) {
  return confidence(files.grade[b] as number, files.shock[b] as number, files.age[b] as number, capital);
}
export function industrySummary(s: IndustryState) {
  const f = s.agency;
  if (!f) return null;
  const counts: Record<string, number> = {};
  let exposed = 0,
    peak = -Infinity,
    watch = 0;
  for (let b = 0; b < f.grade.length; b++) {
    if ((s.closed[b] as number) >= 0) continue;
    const symbol = band(f.grade[b])[0];
    counts[symbol] = (counts[symbol] ?? 0) + 1;
    if (f.signal[b] === 3) watch++;
    if ((s.runScore[b] as number) > 0) exposed++;
    peak = Math.max(peak, s.runScore[b] as number);
  }
  return { counts, watch, exposed, peak, reviews: f.history.length, historyBytes: f.history.length * f.grade.byteLength * 2 };
}

/** Publish only effective opinions. In particular never expose the staged
 * quarter, enforcement codes or CAMELS arrays to a competing institution. */
export function publishedRatings(s: IndustryState, bank: number) {
  if (!s.agency || !Number.isInteger(bank) || bank < 0 || bank >= s.closed.length) return null;
  return s.agency.history.map((h) => {
    const signal = h.signal[bank];
    return {
      month: h.month,
      grade: band(h.grade[bank])[0],
      watch: signal === 3,
      outlook: signal === 1 ? 'positive' : signal === 2 || signal === 3 ? 'negative' : 'stable',
    };
  });
}
