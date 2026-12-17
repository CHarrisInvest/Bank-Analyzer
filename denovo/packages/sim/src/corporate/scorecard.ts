import { ratings as r } from '@denovo/config';
import { log } from '../core/dmath';

export const unit = (v: number) => Math.max(0, Math.min(1, v));
export const ratio = (n: number, d: number) => (d > 0 ? n / d : null);
export const band = (grade = 0) => {
  const row = r.scale[grade];
  if (!row) throw Error('Unknown credit rating');
  return row;
};
const index = (label: string) => r.scale.findIndex((row) => row[0] === label);
export const DEFAULT = index('D'),
  DISTRESS = index('CCC'),
  IG = index('BBB-');
export const investmentGrade = (grade: number) => grade > 0 && grade <= IG;
export const notch = (grade: number, steps: number) =>
  grade ? Math.min(DEFAULT, Math.max(1, Math.min(DISTRESS, grade + steps))) : 0;
export function indications(grade: number, parent = false, privateGrade = 0) {
  function quote(steps: number) {
    const at = grade === DEFAULT ? DEFAULT : notch(grade, steps);
    const comparable = band(notch(privateGrade, steps))[4];
    return {
      grade: band(at)[0],
      spread_bps: at >= DISTRESS || (!at && privateGrade >= DISTRESS) ? null : at ? band(at)[4] : Math.max(band()[4], comparable),
    };
  }
  return {
    issuer: band(grade)[0],
    investmentGrade: investmentGrade(grade),
    deposits: parent ? null : quote(-1),
    senior: quote(0),
    subordinated: quote(1),
    preferred: quote(2),
    line: band(grade)[2],
    overnight_bps: band(grade)[3],
  };
}

type Metric = keyof typeof r.bounds;
type Financials = Record<Exclude<Metric, 'cycle' | 'parentCashYears'>, number | null>;
export type Inputs = Financials & {
  months: number;
  profitable: number | null;
  formal: boolean;
  failed: boolean;
  cycle: number | null;
  stress: number;
  parent?: { cashYears: number; unpaid: number; overdue: boolean; supportGap: boolean; order: boolean };
};
export function gradeAt(score: number) {
  return r.scale.findIndex((row, i) => i > 0 && row[1] <= Math.max(0, Math.min(100, score)));
}
export function scorecard(input: Inputs) {
  function strength(key: Metric, value: number | null) {
    if (value === null) return r.missing;
    const [a, b] = r.bounds[key];
    return key === 'assets' ? unit(log(Math.max(a, value) / a) / log(b / a)) : unit((value - a) / (b - a));
  }
  const f = (key: keyof Financials) => strength(key, input[key]);
  const w = r.weights;
  const parent = input.parent;
  const funding = (f('ltd') + f('wholesale') + f('uninsured') + f('coverage')) / 4;
  const factors = {
    capital: (w.capital * (f('cet1') + f('leverage') + f('total') + f('allIn'))) / 4,
    credit: (w.credit * (f('npa') + f('nco') + f('concentration'))) / 3,
    earnings: (w.earnings * (f('roa') + (input.profitable ?? r.missing))) / 2,
    funding: w.funding * (parent ? (funding + strength('parentCashYears', parent.cashYears)) / 2 : funding),
    franchise: (w.franchise * (f('assets') + f('counties') + f('businesses'))) / 3,
    management: input.formal || parent?.order ? 0 : w.management,
    economy: -r.macroPoints * strength('cycle', input.cycle ?? 0),
    sector: -r.sectorPoints * unit(input.stress),
  };
  const score = Object.values(factors).reduce((a, b) => a + b, 0);
  const reasons: string[] = [];
  let target = gradeAt(score);
  if (input.months < r.shortMonths) {
    target = Math.max(target, index('BB'));
    reasons.push('Limited earnings history');
  }
  if (input.formal || parent?.order) reasons.push('Public supervisory action');
  if (parent) {
    target = notch(target, r.structuralSteps);
    reasons.push('Structural subordination');
    if (parent.cashYears < 1 || parent.supportGap) {
      target = notch(target, r.cashPenalty);
      reasons.push('Dependent on upstream cash or unable to support bank');
    }
  }
  if ((input.allIn !== null && input.allIn <= r.distressCapital) || parent?.unpaid) {
    target = DISTRESS;
    reasons.push('Impaired capital or unpaid obligations');
  }
  if (input.failed || parent?.overdue) {
    target = DEFAULT;
    reasons.push('Failure or payment default');
  }
  return { input, factors, score, target, reasons };
}
export type Card = ReturnType<typeof scorecard>;

// Watch is a large unresolved gap. Recovery always needs two successive
// favorable observations, including the first observation after an upgrade.
export function review(old: number, positive: boolean, target: number, stress: number) {
  const gap = target - old;
  const grade =
    !old || target === DEFAULT
      ? target
      : old === DEFAULT
        ? DISTRESS
        : gap > 0
          ? Math.min(target, old + (stress >= r.stress || gap >= r.watchGap || target === DISTRESS ? r.stressSteps : 1))
          : gap < 0 && positive
            ? old - 1
            : old;
  const watch = target - grade >= r.watchGap || grade >= DISTRESS;
  const outlook = target < grade && old === grade ? 'positive' : watch || target > grade ? 'negative' : 'stable';
  return { grade, watch, outlook } as const;
}
export function confidence(grade: number, shock: number, age: number, capital: number) {
  const trust = band(grade)[5];
  return Math.max(-1, (trust > 0 ? trust * unit(capital / r.distressCapital) : trust) - shock * unit(1 - age / r.shockMonths));
}
export const setback = (old: number, grade: number) => (old && grade > old ? unit((grade - old) * r.shockPerStep) : 0);
