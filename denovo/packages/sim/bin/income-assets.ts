/**
 * What the Community Reinvestment Act reads of the counties, as the game loads it
 * (10_capital_and_regulation.md §13): the metropolitan areas, and each county's median household
 * income and households from the county features. For the tools that build an engine from the
 * data on disk.
 */
import { countyFeaturesMetaSchema, decodeColumns, geoMsasSchema } from '@denovo/data-schema';
import type { MarketAssets } from '../src/index';

export function incomeAssets(read: (file: string) => unknown, bytes: (file: string) => Uint8Array, dataVersion: string): Pick<MarketAssets, 'metros' | 'incomes'> {
  const metros = geoMsasSchema.parse(read(`${dataVersion}/geo/msas.json`));
  const meta = countyFeaturesMetaSchema.parse(read(`${dataVersion}/markets/county-features.json`));
  const table = decodeColumns(bytes(`${dataVersion}/markets/${meta.features.file}`));
  const median = table.columns.medianHouseholdIncome;
  const households = table.columns.households;
  if (!median || !households) throw new RangeError('markets/county-features has no median household income or households');
  return { metros, incomes: { median, households } };
}
