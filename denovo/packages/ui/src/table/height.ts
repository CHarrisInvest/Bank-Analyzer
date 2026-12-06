import { DENSITY, type Density } from '../tokens/tokens';

/** The height a table needs to show `rows` rows without scrolling, with its toolbar and header, at a density. */
export function tableHeight(rows: number, density: Density, toolbar = true): number {
  const { rowHeight, controlHeight } = DENSITY[density];
  return rows * rowHeight + rowHeight + 4 + (toolbar ? controlHeight + 26 : 0) + 2;
}
