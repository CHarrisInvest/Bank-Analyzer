/** The rows of a service desk's figures (Stage 35, E): each over the last month and the last twelve, named and explained by the family's own words. Pure, so that each is tested. */
import { formatMoney } from '@denovo/ui';
import type { FamilyFigure } from '../FamilyFigures';

export const short = (cents: number): string => formatMoney(cents / 100);
export const count = (value: number): string => (Math.abs(value) >= 10 ? Math.round(value) : Number(value.toFixed(1))).toLocaleString('en-US');

/** `figures`: the words of each; `months`: the oldest first. */
export function rowsOf<Id extends string, M>(figures: Readonly<Record<Id, { readonly name: string; readonly how: string }>>, months: readonly M[]) {
  const last = months.slice(-1), year = months.slice(-12), add = (rows: readonly M[], f: (m: M) => number) => rows.reduce((sum, m) => sum + f(m), 0);
  const row = (id: Id, text: (rows: readonly M[]) => string, from?: string, sum = false): FamilyFigure => ({ id, name: figures[id].name, how: figures[id].how, last: text(last), year: text(year), ...(from ? { from } : {}), ...(sum ? { sum } : {}) });
  return {
    row,
    money: (id: Id, f: (m: M) => number, from?: string, sum = false) => row(id, (rows) => short(add(rows, f)), from, sum),
    /** What stands at a month's end: the last one's, and the average of the year. */
    standing: (id: Id, f: (m: M) => number, write: (value: number) => string, from?: string): FamilyFigure => ({ ...row(id, () => write(add(last, f)), from), year: `${write(add(year, f) / Math.max(1, year.length))} on average` }),
    ratio: (id: Id, top: (m: M) => number, bottom: (m: M) => number, none: string, write: (value: number) => string, from?: string) => row(id, (rows) => { const under = add(rows, bottom); return under > 0 ? write(add(rows, top) / under) : none; }, from),
  };
}
