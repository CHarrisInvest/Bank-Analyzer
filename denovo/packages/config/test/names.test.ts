import { describe, expect, it } from 'vitest';
import { generateName, nameBank, type NameBank } from '../src/index';

describe('generateName', () => {
  it('is deterministic per seed and kind', () => {
    const none = () => false;
    expect(generateName('bank', 42, nameBank, none)).toBe(generateName('bank', 42, nameBank, none));
    expect(generateName('holdingCompany', 42, nameBank, none)).toMatch(/Bancshares|Bancorp|Financial Corporation|Holdings/);
    expect(generateName('creditUnion', 42, nameBank, none)).toMatch(/Credit Union/);
  });

  it('fills every placeholder', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      for (const kind of ['bank', 'savingsBank', 'holdingCompany', 'creditUnion'] as const) {
        expect(generateName(kind, seed, nameBank, () => false)).not.toMatch(/[{}]/);
      }
    }
  });

  it('produces thousands of distinct names when earlier ones are taken', () => {
    const taken = new Set<string>();
    for (let seed = 0; seed < 5000; seed += 1) {
      const name = generateName('bank', seed, nameBank, (n) => taken.has(n));
      expect(taken.has(name)).toBe(false);
      taken.add(name);
    }
    expect(taken.size).toBe(5000);
  });

  it('skips taken names and gives up when none are left', () => {
    const tiny: NameBank = { schemaVersion: 1, stems: ['Alder'], qualifiers: ['Granite'], forms: { bank: ['{stem} Bank'], savingsBank: ['{stem} Savings Bank'], holdingCompany: ['{stem} Bancorp'], creditUnion: ['{stem} Credit Union'] } };
    expect(generateName('bank', 1, tiny, () => false)).toBe('Alder Bank');
    expect(() => generateName('bank', 1, tiny, () => true, 20)).toThrow(/No free bank name/);
  });
});
