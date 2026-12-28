/** The names along the bottom of a chart once the text has grown: over several lines where that makes them fit, and only every few of them where it does not. */

export type Measure = (text: string) => number;

/** A text as it is to be measured: a chart draws every digit as wide as the widest, which the pen that measures does not. */
export const asDrawn = (text: string): string => text.replace(/\d/g, '8');

export interface AxisLabels {
  /** One name in how many is written, from `first` on. */
  readonly every: number;
  readonly first: number;
  /** Each name's lines, by its place; nothing where it is not written. */
  readonly lines: readonly (readonly string[])[];
}

/** Words set in as few lines as `room` allows; a word wider than that has a line of its own. */
export function wrap(text: string, room: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.at(-1), longer = last === undefined ? word : `${last} ${word}`;
    if (last !== undefined && measure(longer) <= room) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Lays out names that stand `step` px apart with `gap` px between two of them. No word is cut: where one does not fit, fewer names are written, the one at `keep` among them. */
export function layOut(names: readonly string[], step: number, gap: number, measure: Measure, keep = 0): AxisLabels {
  const widest = Math.max(0, ...names.flatMap((name) => name.split(' ').map(measure)));
  const every = step > 0 ? Math.max(1, Math.ceil((widest + gap) / step)) : Math.max(1, names.length), first = keep % every, room = every * step - gap;
  return { every, first, lines: names.map((name, i) => (i % every === first ? wrap(name, room, measure) : [])) };
}
