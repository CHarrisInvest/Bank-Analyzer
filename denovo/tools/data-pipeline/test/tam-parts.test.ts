import { describe, expect, it } from 'vitest';
import { FEE_POOLS, LOAN_MARKETS, NATIONAL_LOAN_POOLS, SMALL_LOAN_MARKETS } from '@denovo/data-schema';
import { itemValue, loadCallReportMapping, parseSchedule, resolveItems, type CallCells } from '../src/tam/call-report';
import { driverSchema, loadLoanFeeTamConfig } from '../src/tam/config';
import { describeDriver, driverShares, splitAmong, sum } from '../src/tam/drivers';
import { parseCraAggregate, parseCraTransmittal, parseFarm, parseHmdaCounties, parseHmdaStates, trailingYear } from '../src/tam/sources';

describe('call report items', () => {
  const text = ['"IDRSSD"\tRCON1763\tRCON1764\tRCON1766\tRCONB538', '\tC&I US\tC&I NON-US\tC&I\tCARDS', '11\t100\t5\t\t0', '12\t\t\t40\t', '\t1\t1\t1\t1', ''].join('\r\n');
  const cells: CallCells = new Map();
  const found = parseSchedule(text, new Set(['RCON1763', 'RCON1764', 'RCON1766', 'RCONB538', 'RCON9999']), cells);

  it('reads the wanted codes and keeps blank cells apart from zeros', () => {
    expect(found.sort()).toEqual(['RCON1763', 'RCON1764', 'RCON1766', 'RCONB538']);
    expect([...cells.keys()]).toEqual([11, 12]);
    expect(cells.get(11)?.get('RCONB538')).toBe(0);
    expect(cells.get(12)?.has('RCONB538')).toBe(false);
  });

  it('uses the first way of reading an item that the bank filled in, in dollars', () => {
    const ci = [['RCON1763', 'RCON1764'], ['RCON1766']];
    expect(itemValue(cells.get(11), ci)).toBe(105_000);
    expect(itemValue(cells.get(12), ci)).toBe(40_000);
    expect(itemValue(cells.get(12), [['RCONB538']])).toBe(0);
    expect(itemValue(undefined, ci)).toBe(0);
  });

  it('resolves every item of a section for every filer', () => {
    const mapping = { schemaVersion: 1 as const, sections: { loans: { schedule: 'RCCI', title: 'Loans', items: { ci: [['RCON1763', 'RCON1764'], ['RCON1766']], card: [['RCONB538']] } } } };
    expect(resolveItems(cells, mapping, ['loans']).get(12)).toEqual({ ci: 40_000, card: 0 });
    expect(() => resolveItems(cells, mapping, ['nope'])).toThrow(/no section nope/);
  });
});

describe('config and mapping', () => {
  it('covers every market and names only items the mapping defines', async () => {
    const [config, mapping] = await Promise.all([loadLoanFeeTamConfig(), loadCallReportMapping()]);
    expect(config.loans.map((loan) => loan.id).sort()).toEqual([...LOAN_MARKETS].sort());
    expect(config.smallLoans.map((entry) => entry.id).sort()).toEqual([...SMALL_LOAN_MARKETS].sort());
    expect(config.nationalPools.map((pool) => pool.id).sort()).toEqual([...NATIONAL_LOAN_POOLS].sort());
    expect(config.fees.map((fee) => fee.id).sort()).toEqual([...FEE_POOLS].sort());
    const items = new Set(Object.values(mapping.sections).flatMap((section) => Object.keys(section.items)));
    const named = [
      ...config.loans.flatMap((loan) => loan.banks.map((part) => part.item)),
      ...config.nationalPools.flatMap((pool) => pool.banks.map((part) => part.item)),
      ...config.smallLoans.flatMap((entry) => entry.items),
      ...config.loanTotalItems,
      ...config.fees.flatMap((fee) => (fee.pool.source === 'bankHoldings' ? fee.pool.items : [])),
    ];
    expect(named.filter((item) => !items.has(item))).toEqual([]);
  });

  it('places every call report loan item and every credit union loan type exactly once', async () => {
    const [config, mapping] = await Promise.all([loadLoanFeeTamConfig(), loadCallReportMapping()]);
    const shares = new Map<string, number>();
    for (const part of [...config.loans, ...config.nationalPools].flatMap((entry) => entry.banks)) shares.set(part.item, (shares.get(part.item) ?? 0) + part.share);
    // The two parts of loans to non-bank financial companies are taken out of the total they belong to.
    const parts = ['nonbankFinancialMortgage', 'nonbankFinancialPrivateEquity'];
    for (const item of Object.keys(mapping.sections['loans']?.items ?? {})) {
      if (config.loanTotalItems.includes(item)) continue;
      expect(shares.get(item) ?? 0, item).toBeCloseTo(parts.includes(item) ? 0 : 1, 9);
    }
    const creditUnions = new Map<string, number>();
    for (const part of config.loans.flatMap((loan) => loan.creditUnions)) creditUnions.set(part.type, (creditUnions.get(part.type) ?? 0) + part.share);
    for (const type of ['auto', 'mortgage', 'card', 'otherConsumer', 'memberBusiness']) expect(creditUnions.get(type), type).toBeCloseTo(1, 9);
  });

  it('rejects a driver whose weights do not add to 1', () => {
    expect(driverSchema.safeParse([{ weight: 0.5, factors: { population: 1 } }]).success).toBe(false);
    expect(driverSchema.safeParse([{ weight: 1, factors: {} }]).success).toBe(false);
    expect(driverSchema.safeParse([{ weight: 0.25, factors: { population: 1 } }, { weight: 0.75, factors: { gdp: 1, households: 0.5 } }]).success).toBe(true);
  });
});

describe('drivers', () => {
  const columns: Record<string, number[]> = { a: [1, 3, 0, 4], b: [4, 1, 9, 0], bad: [1, Number.NaN, 1, 1], zero: [0, 0, 0, 0], negative: [-2, 2, 2, 0] };
  const column = (name: string) => columns[name] ?? [];
  const close = (actual: ArrayLike<number>, expected: number[]) => expected.forEach((value, i) => expect(actual[i], `row ${i}`).toBeCloseTo(value, 12));

  it('mixes keys that each add to 1', () => {
    const shares = driverShares([{ weight: 0.5, factors: { a: 1 } }, { weight: 0.5, factors: { a: 1, b: 0.5 } }], column, 4, 'test');
    // a × sqrt(b) = 2, 3, 0, 0
    close(shares, [0.5 * (1 / 8) + 0.5 * (2 / 5), 0.5 * (3 / 8) + 0.5 * (3 / 5), 0, 0.5 * (4 / 8)]);
    expect(sum(shares)).toBeCloseTo(1, 12);
  });

  it('gives nothing where a column is zero or negative, whatever the power', () => {
    close(driverShares([{ weight: 1, factors: { negative: 1, b: -1 } }], column, 4, 'test'), [0, 2 / (2 + 2 / 9), 2 / 9 / (2 + 2 / 9), 0]);
  });

  it('stops on a missing value or a key that is zero everywhere', () => {
    expect(() => driverShares([{ weight: 1, factors: { bad: 1 } }], column, 4, 'Cards')).toThrow(/Cards: column bad has no value for county index 1/);
    expect(() => driverShares([{ weight: 1, factors: { zero: 1 } }], column, 4, 'Cards')).toThrow(/Cards: zero is zero in every county/);
  });

  it('describes a driver', () => {
    expect(describeDriver([{ weight: 1, factors: { a: 1, b: 0.5 } }])).toBe('a × b^0.5');
    expect(describeDriver([{ weight: 0.35, factors: { a: 1 } }, { weight: 0.65, factors: { b: 1 } }])).toBe('35% a + 65% b');
  });

  it('divides an amount by a basis, evenly when there is none', () => {
    const target = new Float64Array(4);
    splitAmong(target, 100, [0, 1], [1, 3, 9, 9]);
    splitAmong(target, 10, [2, 3], [0, 0, 0, 0]);
    expect([...target]).toEqual([25, 75, 5, 5]);
  });
});

describe('HMDA files', () => {
  it('adds up amounts by county and code, padding county codes', () => {
    const csv = 'year,county_fips,loan_purpose,originations_count,originations_amount_usd\n2025,1001,1,2,300.0\n2025,01001,1,1,50\n2025,01001,31,1,20\n2025,56045,32,0,0.0\n';
    const cut = parseHmdaCounties(csv, 'test.csv', 'loan_purpose');
    expect([...(cut.get('01001') ?? [])]).toEqual([[1, 350], [31, 20]]);
    expect(cut.get('56045')?.get(32)).toBe(0);
    expect(() => parseHmdaCounties('year,county_fips,loan_purpose,originations_count,originations_amount_usd\n2025,ABCDE,1,1,5\n', 'test.csv', 'loan_purpose')).toThrow(/bad row/);
  });

  it('reads the state supplement by year and dimension', () => {
    const csv = 'year,state,dimension,value,originations_count,originations_amount_usd\n2024,CT,loan_purpose,1,5,100\n2025,CT,loan_purpose,1,5,200\n2025,CT,loan_type,2,1,30\n';
    const years = parseHmdaStates(csv, 'test.csv');
    expect(years.get(2024)?.purposes.get('CT')?.get(1)).toBe(100);
    expect(years.get(2025)?.types.get('CT')?.get(2)).toBe(30);
    expect(years.get(2024)?.types.size).toBe(0);
  });
});

describe('CRA files', () => {
  const n = (value: number) => String(value).padStart(10, '0');
  /** Table id, year, loan type, action, state, county, MSA, tract, split, population class, income group, report level, then the size bands. */
  const record = (table: string, action: string, state: string, county: string, level: string, amounts: [number, number, number]) =>
    `${table.padEnd(5)}2025${table === 'A1-1' ? '4' : '5'}${action}${state}${county}${'10180'}${' '.repeat(12)}${level}${amounts.map((amount) => n(3) + n(amount)).join('')}${n(1)}${n(2)}`;

  it('takes county totals of originations, in dollars', () => {
    const text = [
      record('A1-1', '1', '48', '059', '200', [10, 20, 30]),
      record('A1-1', '1', '48', '059', '   ', [1, 1, 1]),
      record('A1-1', '1', '48', '059', '100', [5, 5, 5]),
      record('A1-1', '6', '48', '061', '200', [9, 9, 9]),
      record('A1-1', '1', '72', '001', '200', [0, 0, 7]),
      '',
    ].join('\r\n');
    expect([...parseCraAggregate(text, 'test', 'A1-1')]).toEqual([['48059', 60_000], ['72001', 7000]]);
    expect(() => parseCraAggregate(text, 'test', 'A2-1')).toThrow(/not a CRA A2-1 record/);
    expect(() => parseCraAggregate(record('A2-1', '1', '48', '059', '100', [1, 1, 1]), 'test', 'A2-1')).toThrow(/no county totals/);
  });

  it('reads RSSD ids from the transmittal sheet', () => {
    const line = (rssd: number) => `${'0000000001'}1${'2025'}${'SOME BANK NA'.padEnd(30)}${'1 MAIN ST'.padEnd(40)}${'TOWN'.padEnd(25)}SD${'57104'.padEnd(10)}${'94-1347393'}${n(rssd)}${n(1705538)}`;
    expect([...parseCraTransmittal([line(451965), line(0), 'short', line(852218)].join('\n'))]).toEqual([451965, 852218]);
  });
});

describe('farm income and retail sales', () => {
  it('averages the latest years an area has, in dollars', () => {
    const csv = [
      'GeoFIPS,GeoName,Region,TableName,LineCode,IndustryClassification,Description,Unit,2019,2020,2021,2022',
      '"19001","Adair, IA",4,CAINC45,10,"...","Cash receipts from marketings","Thousands of dollars",9,10,20,30',
      '"19001","Adair, IA",4,CAINC45,150,"...","Production expenses","Thousands of dollars",9,(D),8,12',
      '"19001","Adair, IA",4,CAINC45,370,"...","Farm earnings","Thousands of dollars",1,1,1,1',
      '"19003","Adams, IA",4,CAINC45,10,"...","Cash receipts from marketings","Thousands of dollars",5,(NA),(NA),(NA)',
    ].join('\n');
    const farm = parseFarm(csv, 'test', 3);
    expect(farm.years).toEqual([2020, 2021, 2022]);
    expect(farm.cashReceipts.get('19001')).toBe(20_000);
    expect(farm.productionExpenses.get('19001')).toBe(10_000);
    expect(farm.cashReceipts.has('19003')).toBe(false);
  });

  it('adds up the 12 months to the data date', () => {
    const rows = Array.from({ length: 16 }, (_, k) => `${k < 6 ? 2025 : 2026}-${String(k < 6 ? k + 7 : k - 5).padStart(2, '0')}-01,${k + 1}`);
    const csv = `date,RSAFS\n2025-06-01,1000\n${rows.join('\n')}\n`;
    // July 2025 (1) to June 2026 (12).
    expect(trailingYear(csv, 'RSAFS.csv', 'RSAFS', '2026-06-30')).toBe(78e6);
    expect(() => trailingYear('date,RSAFS\n2026-05-01,1\n', 'RSAFS.csv', 'RSAFS', '2026-06-30')).toThrow(/needs the 12 months to 2026-06/);
  });
});

describe('items a bank reports on one of several lines', () => {
  it('takes common equity tier 1 from the advanced-approaches line when the usual one is blank', async () => {
    const { loadCallReportMapping: load, itemValue: value } = await import('../src/tam/call-report');
    const mapping = await load();
    const cet1 = mapping.sections.capital?.items.cet1 ?? [];
    expect(value(new Map([['RCFAP859', 500]]), cet1)).toBe(500_000);
    expect(value(new Map([['RCOAP859', 40]]), cet1)).toBe(40_000);
    // The largest banks leave RCFAP859 blank.
    expect(value(new Map([['RCFWP859', 250_000_000]]), cet1)).toBe(250_000_000_000);
    expect(value(new Map([['RCFA8274', 9]]), cet1)).toBe(0);
  });

  it('takes unused card lines from the total where a small bank gives no split', async () => {
    const { loadCallReportMapping: load, itemValue: value } = await import('../src/tam/call-report');
    const unusedCard = (await load()).sections.commitments?.items.unusedCard ?? [];
    expect(value(new Map([['RCONJ455', 30], ['RCONJ456', 12], ['RCON3815', 42]]), unusedCard)).toBe(42_000);
    expect(value(new Map([['RCON3815', 7]]), unusedCard)).toBe(7_000);
  });
});
