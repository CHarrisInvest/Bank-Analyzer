/**
 * What the Community Reinvestment Act reads of the counties, as the game loads it
 * (10_capital_and_regulation.md §13): the metropolitan areas, and each county's median household
 * income and households from the county features; and what staffing reads of them, each county's
 * business payroll and employment (13 §2.1), and what premises read, each county's price parity for
 * housing (13 §7.1). For the tools that build an engine from the data on
 * disk.
 */
import { countyFeaturesMetaSchema, decodeColumns, geoMsasSchema } from '@denovo/data-schema';
import type { MarketAssets } from '../src/index';

export function incomeAssets(read: (file: string) => unknown, bytes: (file: string) => Uint8Array, dataVersion: string): Pick<MarketAssets, 'metros' | 'incomes' | 'wages' | 'housing'> {
  const metros = geoMsasSchema.parse(read(`${dataVersion}/geo/msas.json`));
  const meta = countyFeaturesMetaSchema.parse(read(`${dataVersion}/markets/county-features.json`));
  const table = decodeColumns(bytes(`${dataVersion}/markets/${meta.features.file}`));
  const median = table.columns.medianHouseholdIncome;
  const households = table.columns.households;
  const payroll = table.columns.businessPayroll;
  const employment = table.columns.businessEmployment;
  if (!median || !households) throw new RangeError('markets/county-features has no median household income or households');
  if (!payroll || !employment) throw new RangeError('markets/county-features has no business payroll or employment');
  const housing = table.columns.priceParityHousing;
  if (!housing) throw new RangeError('markets/county-features has no price parity for housing');
  return { metros, incomes: { median, households }, wages: { payroll, employment }, housing };
}
