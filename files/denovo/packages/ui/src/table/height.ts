import { DENSITY, type Density } from '../tokens/tokens';

/** What the toolbar takes of a table's height with text at its usual size. */
const toolbarHeight = (density: Density, toolbar: boolean): number => (toolbar ? DENSITY[density].controlHeight + 26 : 0);

/** The height a table needs to show `rows` rows without scrolling, with its toolbar and header, at a density and with text at its usual size: `DataTable` makes it larger as the text grows. */
export function tableHeight(rows: number, density: Density, toolbar = true): number {
  const { rowHeight } = DENSITY[density];
  return rows * rowHeight + rowHeight + 4 + toolbarHeight(density, toolbar) + 2;
}

/** Room for the bar that scrolls sideways, which a table wider than its panel has once its columns have grown. */
const SIDEWAYS = 17;
/**
 * The height of a table's header and rows once the text has grown `scale` times: what they have at the usual size, as many times over, so that
 * as many rows are seen before it scrolls. The toolbar wraps as it must and takes nothing of it. Null at the usual size, and where the table is as tall as
 * its rows (`auto`), or as its container (`100%`) and nothing says what that is.
 */
export function grownHeight(height: number | string | undefined, scale: number, density: Density, toolbar: boolean, usual?: string): string | null {
  if (height === '100%' && usual !== undefined) return grownHeight(usual, scale, density, toolbar);
  if (scale <= 1 || height === undefined || height === 'auto' || height === '100%') return null;
  return `calc((${typeof height === 'number' ? `${String(height)}px` : height} - ${String(toolbarHeight(density, toolbar))}px) * ${String(scale)} + ${String(SIDEWAYS)}px)`;
}
