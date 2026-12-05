/**
 * Branded numeric IDs (CLAUDE.md §4). A brand exists only in the type system: at run time every
 * ID is a plain number, so they index typed arrays directly.
 */
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

/** Bank: row of `institutions/seeds.bin`. */
export type InstId = Brand<number, 'InstId'>;
/** Holding company. */
export type HcId = Brand<number, 'HcId'>;
/** Credit union. */
export type CuId = Brand<number, 'CuId'>;
/** County or point market: position in `geo/geo-index.json`. */
export type CountyIdx = Brand<number, 'CountyIdx'>;
export type MsaIdx = Brand<number, 'MsaIdx'>;
export type StateIdx = Brand<number, 'StateIdx'>;
export type BranchId = Brand<number, 'BranchId'>;
/** Position of a product in the loaded product catalog. */
export type ProductId = Brand<number, 'ProductId'>;
export type BusinessId = Brand<number, 'BusinessId'>;
/** Months since the start of the game; 0 is the first month played. */
export type MonthIndex = Brand<number, 'MonthIndex'>;

function checked(kind: string, value: number): number {
  if (!Number.isInteger(value) || value < 0) throw new RangeError(`${kind} must be a non-negative integer, got ${value}`);
  return value;
}

export const instId = (n: number) => checked('InstId', n) as InstId;
export const hcId = (n: number) => checked('HcId', n) as HcId;
export const cuId = (n: number) => checked('CuId', n) as CuId;
export const countyIdx = (n: number) => checked('CountyIdx', n) as CountyIdx;
export const msaIdx = (n: number) => checked('MsaIdx', n) as MsaIdx;
export const stateIdx = (n: number) => checked('StateIdx', n) as StateIdx;
export const branchId = (n: number) => checked('BranchId', n) as BranchId;
export const productId = (n: number) => checked('ProductId', n) as ProductId;
export const businessId = (n: number) => checked('BusinessId', n) as BusinessId;
export const monthIndex = (n: number) => checked('MonthIndex', n) as MonthIndex;
