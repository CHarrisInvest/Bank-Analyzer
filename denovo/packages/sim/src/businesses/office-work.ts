/**
 * What the holding company's mortgage office brings (12_business_lines.md §1; STATUS item 157). The office finds the borrowers; the
 * bank makes, funds and sells the loans (9.6.2), so that its people, fees and gains are on the bank's books and in the bank's row of
 * mortgage banking, and its own row has its setup alone. Here they are told of the office itself, from its own months: beside that
 * row, never in a row or a total of their own. A read model, in cents: nothing in the month reads this file.
 */
import { mortgageLines, type MortgageDesk } from '@denovo/config';
import type { GameState } from '../game/state';

/** The bank's row of the management accounts the work of every mortgage desk stands in, the office's too (`capture` in `profit.ts`). */
export const OFFICE_ROW = 'mortgage';
export interface OfficeWork {
  /** The office by the number of its business and of its company, and its line. */
  readonly id: number;
  readonly entity: number;
  readonly line: string;
  /** The line whose row at the bank has its work. */
  readonly row: string;
  /** Of the months told, those it had anything of it in. */
  readonly months: number;
  /** Gains on the loans sold, their hedge and losses on those bought back; interest while they waited for a buyer; what its people, files and commissions cost. */
  readonly fees: number;
  readonly interest: number;
  readonly direct: number;
  /** What that leaves, before what its money costs the bank and the common costs: those are the row's, whoever's work it holds. */
  readonly left: number;
  /** The other mortgage businesses with something in that row in these months, by their numbers and lines. */
  readonly others: readonly { readonly id: number; readonly line: string }[];
}

/** A desk's own months as the bank's journal had them. */
function brought({ history }: MortgageDesk, from: number, to: number) {
  const each = history.filter((h) => h.month >= from && h.month <= to)
    .map((h) => ({ fees: h.gain - h.marked + h.tba - h.loss, interest: h.accrued, direct: h.expense + h.partner + h.commission }))
    .filter((h) => h.fees !== 0 || h.interest !== 0 || h.direct !== 0);
  const sum = (key: 'fees' | 'interest' | 'direct') => each.reduce((n, h) => n + h[key], 0);
  return { months: each.length, fees: sum('fees'), interest: sum('interest'), direct: sum('direct') };
}

/** Every such office with work in these months. */
export function officeWork(s: GameState, from: number, to: number): OfficeWork[] {
  const desks = s.mortgages ?? [], lineOf = (id: number) => s.businesses.cases.find((one) => one.id === id)?.terms.line ?? '';
  return desks.flatMap((desk): OfficeWork[] => {
    const owner = s.entityBooks?.children.find((one) => one.scope === desk.id), line = lineOf(desk.id);
    if (!owner || !mortgageLines.includes(line) || line === OFFICE_ROW) return [];
    const { months, fees, interest, direct } = brought(desk, from, to);
    // The bank's own desk pays for its opening on the bank's books, the month before the first it closes.
    const others = desks.filter((one) => one !== desk && (brought(one, from, to).months > 0 || (lineOf(one.id) === OFFICE_ROW && one.paid >= from && one.paid <= to)));
    return months > 0 ? [{ id: desk.id, entity: owner.id, line, row: OFFICE_ROW, months, fees, interest, direct, left: fees + interest - direct, others: others.map((one) => ({ id: one.id, line: lineOf(one.id) })) }] : [];
  });
}
