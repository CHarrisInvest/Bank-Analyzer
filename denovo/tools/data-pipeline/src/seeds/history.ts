/**
 * A bank's call reports over time (14_ai_banks_and_competition.md §2.1). Balance items are
 * period-end figures; income items are year-to-date in the filings and are turned into the flow
 * of each quarter here.
 */
import type { CallQuarter } from '../tam/call-report';

/** `2026-06-30` -> `2026Q2`. */
export function quarterLabel(asOf: string): string {
  const [year, month] = asOf.split('-');
  return `${year}Q${Math.ceil(Number(month) / 3)}`;
}

export class History {
  readonly labels: string[];
  readonly latest: number;
  private readonly firstOfYear: boolean[];

  /** `quarters` are consecutive, oldest first. */
  constructor(readonly quarters: readonly CallQuarter[]) {
    if (quarters.length === 0) throw new Error('bank seeds: no call report quarters');
    this.labels = quarters.map((quarter) => quarterLabel(quarter.asOf));
    this.latest = quarters.length - 1;
    this.firstOfYear = this.labels.map((label) => label.endsWith('Q1'));
    for (let q = 1; q < quarters.length; q += 1) {
      const [year, n] = (this.labels[q - 1] ?? '').split('Q').map(Number);
      const next = n === 4 ? `${(year ?? 0) + 1}Q1` : `${year}Q${(n ?? 0) + 1}`;
      if (this.labels[q] !== next) throw new Error(`bank seeds: call report quarters are not consecutive (${this.labels[q - 1]} then ${this.labels[q]})`);
    }
  }

  /** Position of a quarter such as `2023Q4`, or -1 when it was not read. */
  at(label: string): number {
    return this.labels.indexOf(label);
  }

  filed(rssd: number, q: number): boolean {
    return this.quarters[q]?.rows.has(rssd) ?? false;
  }

  /** The item as filed for quarter `q`: NaN when the bank did not file, 0 when the form had no such line. */
  value(rssd: number, item: string, q: number = this.latest): number {
    const quarter = this.quarters[q];
    const row = quarter?.rows.get(rssd);
    if (!quarter || !row) return Number.NaN;
    const at = quarter.index.get(item);
    if (at === undefined) {
      if (q === this.latest) throw new Error(`bank seeds: call report item ${item} was not read`);
      return 0;
    }
    return row[at] ?? 0;
  }

  /** Whether the quarter's form carried the item. */
  carries(item: string, q: number): boolean {
    const quarter = this.quarters[q];
    return quarter !== undefined && quarter.index.has(item) && !quarter.absent.has(item);
  }

  /** Whether the flow of quarter `q` can be formed: the bank filed, and filed the quarter before unless `q` opens a year. */
  hasFlow(rssd: number, q: number): boolean {
    if (!this.filed(rssd, q)) return false;
    return this.firstOfYear[q] === true || (q > 0 && this.filed(rssd, q - 1));
  }

  /** A year-to-date item's flow in quarter `q` alone; NaN when it cannot be formed. */
  flow(rssd: number, item: string, q: number): number {
    if (!this.hasFlow(rssd, q)) return Number.NaN;
    return this.firstOfYear[q] === true ? this.value(rssd, item, q) : this.value(rssd, item, q) - this.value(rssd, item, q - 1);
  }

  /** Quarters with a flow among the `count` quarters ending at `end`. */
  flowQuarters(rssd: number, count: number, end: number = this.latest): number[] {
    const out: number[] = [];
    for (let q = Math.max(0, end - count + 1); q <= end; q += 1) if (this.hasFlow(rssd, q)) out.push(q);
    return out;
  }

  /** A year-to-date item at a yearly rate over the given quarters; 0 when there are none. */
  yearly(rssd: number, item: string, quarters: readonly number[]): number {
    if (quarters.length === 0) return 0;
    let total = 0;
    for (const q of quarters) total += this.flow(rssd, item, q);
    return (total * 4) / quarters.length;
  }

  /** Mean of a balance item over the given quarters; 0 when there are none. */
  mean(rssd: number, item: string, quarters: readonly number[]): number {
    if (quarters.length === 0) return 0;
    let total = 0;
    for (const q of quarters) total += this.value(rssd, item, q);
    return total / quarters.length;
  }
}
