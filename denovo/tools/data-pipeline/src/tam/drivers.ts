import type { Driver } from './config';

export const sum = (values: ArrayLike<number>): number => {
  let total = 0;
  for (let i = 0; i < values.length; i += 1) total += values[i] ?? 0;
  return total;
};

const describeKey = (factors: Record<string, number>): string =>
  Object.entries(factors)
    .map(([name, power]) => (power === 1 ? name : `${name}^${power}`))
    .join(' × ');

/** A driver in words, for the validation report. */
export function describeDriver(driver: Driver): string {
  return driver.map((term) => (driver.length === 1 ? describeKey(term.factors) : `${Math.round(term.weight * 1000) / 10}% ${describeKey(term.factors)}`)).join(' + ');
}

/**
 * Each county's share of a national amount under `driver`; the shares add to 1. A county where
 * any column of a key is zero or negative gets nothing from that key.
 */
export function driverShares(driver: Driver, column: (name: string) => ArrayLike<number>, count: number, label: string): Float64Array {
  const out = new Float64Array(count);
  for (const term of driver) {
    const key = new Float64Array(count).fill(1);
    for (const [name, power] of Object.entries(term.factors)) {
      const values = column(name);
      for (let c = 0; c < count; c += 1) {
        const value = values[c] ?? Number.NaN;
        if (!Number.isFinite(value)) throw new Error(`${label}: column ${name} has no value for county index ${c}`);
        key[c] = value > 0 ? (key[c] ?? 0) * value ** power : 0;
      }
    }
    const total = sum(key);
    if (!(total > 0)) throw new Error(`${label}: ${describeKey(term.factors)} is zero in every county`);
    for (let c = 0; c < count; c += 1) out[c] = (out[c] ?? 0) + (term.weight * (key[c] ?? 0)) / total;
  }
  return out;
}

/** Divide `amount` among `members` in proportion to `basis`, evenly when the basis is zero for all of them. */
export function splitAmong(target: Float64Array, amount: number, members: readonly number[], basis: ArrayLike<number>): void {
  const total = members.reduce((running, c) => running + Math.max(0, basis[c] ?? 0), 0);
  for (const c of members) target[c] = amount * (total > 0 ? Math.max(0, basis[c] ?? 0) / total : 1 / members.length);
}
