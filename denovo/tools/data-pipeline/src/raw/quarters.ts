/** A calendar quarter end, e.g. 2026Q2 -> 2026-06-30. */
export interface QuarterEnd {
  label: string;
  yyyy: string;
  mm: string;
  dd: string;
}

const QUARTER_END = [
  ['03', '31'],
  ['06', '30'],
  ['09', '30'],
  ['12', '31'],
] as const;

function parse(label: string): { year: number; quarter: number } {
  const match = /^(\d{4})Q([1-4])$/.exec(label);
  if (!match) throw new Error(`Bad quarter label: ${label}`);
  return { year: Number(match[1]), quarter: Number(match[2]) };
}

/** Inclusive list of quarter ends from `first` to `last` (labels like "2021Q4"). */
export function quarterEnds(first: string, last: string): QuarterEnd[] {
  const start = parse(first);
  const end = parse(last);
  const out: QuarterEnd[] = [];
  for (let y = start.year, q = start.quarter; y < end.year || (y === end.year && q <= end.quarter); ) {
    const [mm, dd] = QUARTER_END[q - 1] ?? QUARTER_END[0];
    out.push({ label: `${y}Q${q}`, yyyy: String(y), mm, dd });
    if (q === 4) {
      q = 1;
      y += 1;
    } else {
      q += 1;
    }
  }
  return out;
}
