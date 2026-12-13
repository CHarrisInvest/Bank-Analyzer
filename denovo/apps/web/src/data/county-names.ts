import { useMemo } from 'react';
import { useGameData } from './use-game-data';

/** A county's name with its state ("Fir, CA"), by its position in the data; while the data is being read, or where it has no such county, "County 12". */
export function useCountyNames(): (county: number) => string {
  const data = useGameData();
  const names = useMemo(() => (data.status === 'ready' ? new Map(data.data.counties.map((c) => [c.idx, `${c.name}, ${c.state}`])) : null), [data]);
  return (county: number) => names?.get(county) ?? `County ${String(county + 1)}`;
}
