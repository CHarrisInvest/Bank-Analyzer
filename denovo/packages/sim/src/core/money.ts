/**
 * Money for player-entity ledgers: integer cents in a `number` (CLAUDE.md §4). Exact up to
 * 2^53 cents, about $90 trillion. AI-bank arrays are Float64 dollars and do not use this module.
 */
declare const centsBrand: unique symbol;
export type Cents = number & { readonly [centsBrand]: 'Cents' };

export const ZERO = 0 as Cents;

/** Round half away from zero, so a debit and the matching credit round the same way. */
export function roundHalfAway(x: number): number {
  return x < 0 ? -Math.round(-x) : Math.round(x);
}

export function cents(n: number): Cents {
  if (!Number.isSafeInteger(n)) throw new RangeError(`Cents must be a safe integer, got ${n}`);
  // Adding zero turns -0 into 0, so a zero amount has one representation (and one hash).
  return (n + 0) as Cents;
}

export function fromDollars(dollars: number): Cents {
  return cents(roundHalfAway(dollars * 100));
}

export function toDollars(amount: Cents): number {
  return amount / 100;
}

export function add(a: Cents, b: Cents): Cents {
  return cents(a + b);
}

export function sub(a: Cents, b: Cents): Cents {
  return cents(a - b);
}

export function neg(a: Cents): Cents {
  return cents(-a);
}

export function sum(amounts: readonly Cents[]): Cents {
  let total = 0;
  for (const a of amounts) total += a;
  return cents(total);
}

/** amount × factor, rounded to the cent. For interest, fees, and rates applied to balances. */
export function scale(amount: Cents, factor: number): Cents {
  return cents(roundHalfAway(amount * factor));
}

/**
 * Split `total` in proportion to `weights` so the parts add up to `total` exactly (largest
 * remainder; ties go to the earlier position). Weights must be non-negative and not all zero.
 */
export function allocate(total: Cents, weights: readonly number[]): Cents[] {
  let weightSum = 0;
  for (const w of weights) {
    if (!(w >= 0) || !Number.isFinite(w)) throw new RangeError(`allocate weights must be finite and non-negative, got ${w}`);
    weightSum += w;
  }
  if (weights.length === 0 || weightSum === 0) throw new RangeError('allocate needs at least one positive weight');

  const sign = total < 0 ? -1 : 1;
  const magnitude = Math.abs(total);
  const parts = new Array<number>(weights.length);
  const remainders = new Array<number>(weights.length);
  let assigned = 0;
  for (let i = 0; i < weights.length; i++) {
    const exact = (magnitude * (weights[i] as number)) / weightSum;
    const whole = Math.min(Math.floor(exact), magnitude - assigned);
    parts[i] = whole;
    remainders[i] = exact - whole;
    assigned += whole;
  }
  const order = weights.map((_, i) => i).sort((a, b) => (remainders[b] as number) - (remainders[a] as number) || a - b);
  let left = magnitude - assigned;
  for (let k = 0; left > 0; k = (k + 1) % order.length) {
    const i = order[k] as number;
    if ((weights[i] as number) > 0) {
      parts[i] = (parts[i] as number) + 1;
      left--;
    }
  }
  return parts.map((p) => cents(sign * p));
}
