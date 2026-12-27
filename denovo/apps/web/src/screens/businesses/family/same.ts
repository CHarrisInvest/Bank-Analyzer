/** Whether two sets of terms are the same, in whatever order each names them: a form nobody touched has nothing to sign. */
export function same(a: unknown, b: unknown): boolean {
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return Object.is(a, b);
  const own = (value: object) => Object.entries(value).filter(([, one]) => one !== undefined), left = own(a), right = new Map(own(b));
  return Array.isArray(a) === Array.isArray(b) && left.length === right.size && left.every(([key, value]) => right.has(key) && same(value, right.get(key)));
}
