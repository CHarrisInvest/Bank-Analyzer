import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bankConfig, performanceUi, performanceUiSchema } from '../src/index';

const engine = (file: string) => readFileSync(new URL(`../../sim/src/businesses/${file}`, import.meta.url), 'utf8');
/** The quoted words of a piece of the engine's code. */
const quoted = (code: string | undefined) => [...(code ?? '').matchAll(/'([^']+)'/g)].map((found) => found[1] ?? '');

describe('the words of Businesses > Performance', () => {
  it('has a sentence for everything the management accounts say they do not tell apart, and for nothing else', () => {
    const said = quoted(/unavailable: \[([\s\S]*?)\n {4}\],/.exec(engine('health.ts'))?.[1]);
    expect(said.length).toBeGreaterThan(6);
    expect(performanceUi.unavailable.map((one) => one.code).sort()).toEqual(said.sort());
  });
  it('names each pool of common costs, and each book a loan or a deposit is put with', () => {
    expect(Object.keys(performanceUi.pools).sort()).toEqual(quoted(/const drivers = \[(.*?)\]/.exec(engine('profit.ts'))?.[1]).sort());
    const code = engine('profit.ts'), deposits = quoted(/const depositLine = [\s\S]*?;\n/.exec(code)?.[0].replace(/id === '\w+'/g, ''));
    const loans = quoted(/function loanLine[\s\S]*?\n}\n/.exec(code)?.[0].replace(/(id|family) === '\w+'/g, ''));
    const kept = bankConfig.loanProducts.map((product) => product.family).filter((family) => !['residential', 'ag', 'cre'].includes(family));
    for (const line of [...deposits, ...loans, ...kept, 'legacy', 'tax', 'shared', 'parent', 'boxes', 'referrals']) expect(performanceUi.lines[line], line).toBeDefined();
    for (const { segment } of bankConfig.loanProducts) expect(performanceUi.segments[segment], segment).toBeDefined();
  });
  it('tells two parts apart by name, and refuses a file that leaves out a figure or a reason', () => {
    const names = [...Object.values(performanceUi.lines), ...Object.values(performanceUi.pools)];
    expect(new Set(names).size).toBe(names.length);
    const without = (part: 'how' | 'missing' | 'kinds', key: string) => ({ ...performanceUi, [part]: Object.fromEntries(Object.entries(performanceUi[part]).filter(([name]) => name !== key)) });
    expect(performanceUiSchema.safeParse(without('how', 'none of them')).success).toBe(true);
    for (const [part, key] of [['how', 'raroc'], ['missing', 'noCapital'], ['kinds', 'shared']] as const) expect(performanceUiSchema.safeParse(without(part, key)).success, key).toBe(false);
    expect(performanceUiSchema.safeParse({ ...performanceUi, how: { ...performanceUi.how, spread: 'Its return less the cost of equity.' } }).success).toBe(false);
  });
});
