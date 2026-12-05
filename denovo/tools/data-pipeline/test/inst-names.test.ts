import { describe, expect, it } from 'vitest';
import { nameBank } from '@denovo/config';
import { assignNames, findRealNames, normalizeName, parseFakeNameRows, type NameRequest } from '../src/institutions/names';

describe('normalizeName', () => {
  it('ignores case, punctuation, a leading THE and legal suffixes', () => {
    expect(normalizeName('The First National Bank of Paris, N.A.')).toBe('FIRST NATIONAL BANK OF PARIS');
    expect(normalizeName('Regent Bank, National Association')).toBe(normalizeName('REGENT BANK'));
    expect(normalizeName('Farmers & Merchants Bank')).toBe('FARMERS AND MERCHANTS BANK');
    expect(normalizeName('FS BANCSHARES, INC.')).toBe('FS BANCSHARES');
    expect(normalizeName('Alpha Trust Company')).toBe('ALPHA TRUST');
  });

  it('never reduces a name to nothing', () => {
    expect(normalizeName('Inc.')).toBe('INC');
    expect(normalizeName('The Company')).toBe('COMPANY');
  });
});

describe('parseFakeNameRows', () => {
  it('reads bank and holding company rows and skips grouping rows', () => {
    const rows = parseFakeNameRows([
      ['Fake Bank Names'],
      ['Type', 'Ref ID', 'Name', 'State', 'City', 'Total Assets ($000)', 'Total Deposits ($000)', 'Fake Bank Name'],
      ['BHC', '1039502', 'BIG CO', null, null, 1, 1, 'Big HoldCo'],
      ['Bank', 628, '↳ BIG BANK NA', 'OH', 'COLUMBUS', 1, 1, ' Big Bank '],
      ['BHC', null, '— NO BHC —', null, null, 1, 1, null],
      ['Bank', '700', '↳ UNNAMED', 'OH', 'X', 1, 1, null],
    ]);
    expect(rows).toEqual([
      { kind: 'hc', refId: 1039502, fakeName: 'Big HoldCo' },
      { kind: 'bank', refId: 628, fakeName: 'Big Bank' },
    ]);
  });

  it('fails when the layout is not the expected one', () => {
    expect(() => parseFakeNameRows([['a', 'b']])).toThrow(/header row/);
    expect(() => parseFakeNameRows([['Type', 'Ref ID', 'Name']])).toThrow(/Fake Bank Name/);
    expect(() => parseFakeNameRows([['Type', 'Ref ID', 'Fake Bank Name'], ['Thrift', 5, 'X']])).toThrow(/unknown Type/);
  });
});

describe('assignNames', () => {
  const real = new Set(['REAL BANK', 'OLD TOWN BANK'].map(normalizeName));
  const bank = (id: number, size: number, extra: Partial<NameRequest> = {}): NameRequest => ({
    kind: 'bank', id, refId: 100 + id, size, places: ['Ohio', 'Dayton, OH'], ...extra,
  });
  const hc = (id: number, size: number, extra: Partial<NameRequest> = {}): NameRequest => ({
    kind: 'hc', id, refId: 9000 + id, size, places: [], ...extra,
  });
  const run = (requests: NameRequest[], supplied: [string, number, string][], overrides: [string, number, string][] = []) => {
    const rows = (list: [string, number, string][]) => list.map(([kind, refId, fakeName]) => ({ kind: kind as 'bank' | 'hc', refId, fakeName }));
    return assignNames(requests, rows(supplied), rows(overrides), real, nameBank);
  };

  it('uses supplied names and returns results in id order, banks first', () => {
    const out = run([hc(0, 5), bank(1, 1), bank(0, 9)], [['bank', 100, 'Zed Bank'], ['bank', 101, 'Yak Bank'], ['hc', 9000, 'Zed HoldCo']]);
    expect(out.map((o) => [o.kind, o.id, o.name, o.source])).toEqual([
      ['bank', 0, 'Zed Bank', 'supplied'],
      ['bank', 1, 'Yak Bank', 'supplied'],
      ['hc', 0, 'Zed HoldCo', 'supplied'],
    ]);
  });

  it('keeps a shared name for the largest bank and adds a place for the others', () => {
    const out = run(
      [bank(0, 1), bank(1, 50), bank(2, 2, { places: ['Ohio', 'Akron, OH'] })],
      [['bank', 100, 'Twin Bank'], ['bank', 101, 'Twin Bank'], ['bank', 102, 'Twin Bank']],
    );
    expect(out.map((o) => o.name)).toEqual(['Twin Bank of Dayton, OH', 'Twin Bank', 'Twin Bank of Ohio']);
    expect(out[0]).toMatchObject({ source: 'supplied+place', supplied: 'Twin Bank' });
  });

  it('never ships a real name, whichever institution it belongs to', () => {
    const out = run([bank(0, 1), bank(1, 1)], [['bank', 100, 'Real Bank, N.A.'], ['bank', 101, 'The Old Town Bank']]);
    for (const o of out) {
      expect(o.source).toBe('generated (supplied name is a real name)');
      expect(real.has(normalizeName(o.name))).toBe(false);
    }
    expect(out[0]?.supplied).toBe('Real Bank, N.A.');
  });

  it('generates savings-style names for savings institutions with no supplied name', () => {
    const out = run([bank(0, 1, { savings: true }), bank(1, 1)], []);
    expect(out[0]?.name).toMatch(/Savings/);
    expect(out[1]?.name).not.toMatch(/Savings/);
    expect(out.map((o) => o.source)).toEqual(['generated', 'generated']);
  });

  it('names a holding company after its lead bank when it has no supplied name', () => {
    const out = run([bank(0, 1), hc(0, 1, { leadBankId: 0 })], [['bank', 100, 'Kips Bay Bank & Trust']]);
    expect(out[1]).toMatchObject({ name: 'Kips Bay Bancshares', source: 'from-bank' });
  });

  it('names a bank after its holding company when the file gives both the same name', () => {
    const out = run(
      [bank(0, 1, { hcRefId: 9000 }), hc(0, 1)],
      [['bank', 100, 'Water Under Bridge HoldCo'], ['hc', 9000, 'Water Under Bridge HoldCo']],
    );
    expect(out[0]).toMatchObject({ name: 'Water Under Bridge Bank', source: 'from-holding-company', supplied: 'Water Under Bridge HoldCo' });
    expect(out[1]).toMatchObject({ name: 'Water Under Bridge HoldCo', source: 'supplied' });
  });

  it('applies overrides and rejects an override that is a real or duplicate name', () => {
    expect(run([bank(0, 1)], [['bank', 100, 'Zed Bank']], [['bank', 100, 'Chosen Bank']])[0]).toMatchObject({ name: 'Chosen Bank', source: 'override' });
    expect(() => run([bank(0, 1)], [], [['bank', 100, 'Real Bank']])).toThrow(/real name or already in use/);
  });

  it('gives every institution a distinct name and is deterministic', () => {
    const requests = [...Array.from({ length: 300 }, (_, i) => bank(i, i)), ...Array.from({ length: 100 }, (_, i) => hc(i, i))];
    const a = run(requests, []);
    const b = run([...requests].reverse(), []);
    expect(new Set(a.map((o) => normalizeName(o.name))).size).toBe(400);
    expect(b).toEqual(a);
  });
});

describe('findRealNames', () => {
  const real = new Set([normalizeName('Real Bank'), 'FNC']);
  it('finds real names at any depth and skips code fields', () => {
    const data = { banks: [{ name: 'REAL BANK, N.A.', type: 'FNC' }, { name: 'Fine Bank', notes: ['fnc'] }] };
    expect(findRealNames(data, real)).toEqual(['REAL BANK, N.A.', 'FNC', 'fnc']);
    expect(findRealNames(data, real, new Set(['type']))).toEqual(['REAL BANK, N.A.', 'fnc']);
  });
});
