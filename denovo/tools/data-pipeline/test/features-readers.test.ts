import { describe, expect, it } from 'vitest';
import { beaValue, parseBeaCsv } from '../src/features/bea';
import { combineAcs, createCbpReader, fillSizeClasses, parseAcsTable, parsePermits, parsePopulationEstimates } from '../src/features/census';
import { annualChange, parseCountyHpi, parseQuarterlyHpi, quarterKey, yearOverYear } from '../src/features/fhfa';
import { createLausReader, interpolateGaps, monthsEnding } from '../src/features/laus';
import { aggregateSoi, parseNri } from '../src/features/soi-nri';

describe('parseBeaCsv', () => {
  const text = [
    'GeoFIPS,GeoName,Region,TableName,LineCode,IndustryClassification,Description,Unit,2023,2024,2025',
    ' "00000","United States", ,CAGDP2,1,"...","All industry total ","Thousands of dollars",100,110,120',
    ' "10001","Kent, DE",2,CAGDP2,1,"...","All industry total ","Thousands of dollars",10,11,12',
    ' "10001","Kent, DE",2,CAGDP2,3,"11","  Agriculture, forestry, fishing and hunting ","Thousands of dollars",(D),(L),2',
    ' "10001","Kent, DE",2,CAGDP2,6,"21","  Mining ","Thousands of dollars",1,1,(NA)',
    '"Note: See the included footnote file."',
    '"CAGDP2: Gross domestic product (GDP) by county and metropolitan area "',
  ].join('\n');

  it('keeps the requested lines and years and reads the withheld marks', () => {
    const table = parseBeaCsv(text, 'test', [1, 3], 2024);
    expect(table.years).toEqual([2024, 2025]);
    expect(beaValue(table, '10001', 1, 2025)).toBe(12);
    expect(beaValue(table, '10001', 3, 2024)).toBe(0); // (L): under $50,000
    expect(table.areas.get('10001')?.has(6)).toBe(false);
    expect(beaValue(table, '10001', 1, 2023)).toBeNaN();
    expect(beaValue(table, '99999', 1, 2025)).toBeNaN();
  });

  it('reads (D) and (NA) as missing', () => {
    const table = parseBeaCsv(text, 'test', [3, 6]);
    expect(beaValue(table, '10001', 3, 2023)).toBeNaN();
    expect(beaValue(table, '10001', 6, 2025)).toBeNaN();
  });

  it('rejects a file that is not a BEA table', () => {
    expect(() => parseBeaCsv('a,b\n1,2', 'test', [1])).toThrow(/not a BEA regional table/);
  });
});

describe('Census readers', () => {
  it('reads county rows of the population estimates', () => {
    const text = [
      'SUMLEV,STATE,COUNTY,POPESTIMATE2024,POPESTIMATE2025,NATURALCHG2024,NATURALCHG2025,NETMIG2024,NETMIG2025',
      '040,01,000,500,510,1,2,3,4',
      '050,01,001,100,104,-1,1,5,3',
    ].join('\n');
    const estimates = parsePopulationEstimates(text, 'test');
    expect(estimates.years).toEqual([2024, 2025]);
    expect([...estimates.rows.keys()]).toEqual(['01001']);
    expect(estimates.rows.get('01001')).toEqual({ population: [100, 104], naturalChange: [-1, 1], netMigration: [5, 3] });
  });

  it('reads ACS estimates and treats the "no estimate" codes as missing', () => {
    const table = parseAcsTable('GEO_ID|B19013_E001|B19013_M001\n0500000US01001|72481|5640\n0500000US48301|-666666666|-222222222\n0400000US01|1|1\n', 'B19013');
    expect(table.get('01001')?.[1]).toBe(72481);
    expect(table.get('48301')?.[1]).toBeNaN();
    expect(table.size).toBe(2);
  });

  it('adds male and female cells into age bands', () => {
    const cells = new Float64Array(50);
    cells[1] = 1000;
    for (let c = 3; c <= 25; c += 1) {
      cells[c] = c; // male
      cells[c + 24] = 100; // female
    }
    const one = (value: number) => new Map([['01001', Float64Array.from([0, value, value / 2, 0, value / 4, 0, 0, 0, 0, 0, 0, 0, 0, value / 10])]]);
    const county = combineAcs({ B01001: new Map([['01001', cells]]), B11001: one(400), B19013: one(50000), B25003: one(400), B25077: one(200000), B08201: new Map([['01001', Float64Array.from([0, 400, 40, 160, 150, 40, 10])]]), B28002: one(400) }).get('01001');
    expect(county?.ageBands).toEqual([3 + 4 + 5 + 6 + 400, 7 + 8 + 9 + 10 + 400, 11 + 12 + 200, 13 + 14 + 200, 15 + 16 + 200, 17 + 18 + 19 + 300, 20 + 21 + 22 + 300, 23 + 24 + 25 + 300]);
    expect(county).toMatchObject({ population: 1000, households: 400, ownerOccupied: 200, vehicles: [40, 160, 150, 40, 10], broadband: 100, noInternet: 40 });
  });

  it('fills withheld establishment size classes from the unexplained remainder', () => {
    const NA = Number.NaN;
    expect(fillSizeClasses(10, [6, 2, NA, NA, NA])).toEqual([6, 2, 2, 0, 0]);
    expect(fillSizeClasses(13, [6, 2, NA, NA, NA])).toEqual([6, 2, 2, 2, 1]);
    expect(fillSizeClasses(20, [6, 2, NA, NA])).toEqual([6, 2, 10, 2]); // more left than two each: the rest goes to the smallest withheld class
    expect(fillSizeClasses(8, [6, 2, NA])).toEqual([6, 2, 0]);
    expect(fillSizeClasses(9, [6, 2])).toEqual([7, 2]);
  });

  it('reads the all-industry and sector rows of County Business Patterns', () => {
    const reader = createCbpReader();
    [
      '"fipstate","fipscty","naics","emp_nf","emp","qp1_nf","qp1","ap_nf","ap","est","n<5","n5_9","n10_19","n20_49","n50_99","n100_249","n250_499","n500_999","n1000","n1000_1"',
      '"01","001","------","G",12749,"G",125014,"G",527009,968,471,210,144,94,34,11,3,"N","N","N"',
      '"01","001","44----","G",2000,"G",1,"G",2,189,90,50,30,15,4,"N","N","N","N","N"',
      '"01","001","441///","G",2000,"G",1,"G",2,40,20,10,5,5,"N","N","N","N","N","N"',
      '"01","999","------","G",5,"G",1,"G",2,3,3,"N","N","N","N","N","N","N","N","N"',
    ].forEach((line) => reader.line(line));
    const rows = reader.result();
    expect([...rows.keys()]).toEqual(['01001']);
    const county = rows.get('01001');
    expect(county).toMatchObject({ establishments: 968, employment: 12749, payroll: 527009 });
    expect(county?.sizes).toEqual([471, 210, 144, 94, 34, 11, 3, 1]);
    expect(county?.sectors[6]).toBe(189);
    expect(county?.sectors.reduce((a, b) => a + b, 0)).toBe(189);
  });

  it('reads annual building permits, with a comma in the county name', () => {
    const head = 'Survey,FIPS,FIPS,Region,Division,County,,1-unit,,,2-units\nDate,State,County,Code,Code,Name,Bldgs,Units,Value\n \n';
    const row = (name: string) => `2025,01,003,3,6,${name},2517,2517,848168534,6,12,1754655,1,4,388350,13,132,19301135,${Array(12).fill(0).join(',')}`;
    expect(parsePermits(head + row('Baldwin County                '), 'test').get('01003')).toEqual({ unitsSingle: 2517, unitsMulti: 148, value: 848168534 + 1754655 + 388350 + 19301135 });
    expect(parsePermits(head + row('Baldwin, County'), 'test').get('01003')?.unitsSingle).toBe(2517);
    expect(() => parsePermits(head, 'test')).toThrow(/no county rows/);
  });
});

describe('LAUS reader', () => {
  it('lists the months ending at the snapshot', () => {
    expect(monthsEnding('2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('collects rates and snapshot levels and ignores later months', () => {
    const reader = createLausReader({ asOf: '2026-02', monthlyMonths: 3, annualFromYear: 2024 });
    const line = (measure: string, year: number, period: string, value: string) => `LAUCN01001000000000${measure}          \t${year}\t${period}\t${value.padStart(12)}\t`;
    [
      'series_id\tyear\tperiod\tvalue\tfootnote_codes',
      line('3', 2024, 'M13', '3.1'),
      line('3', 2025, 'M13', '2.4'),
      line('3', 2025, 'M12', '2.0'),
      line('3', 2026, 'M01', '-'),
      line('3', 2026, 'M02', '2.9'),
      line('3', 2026, 'M03', '9.9'),
      line('6', 2026, 'M02', '28630'),
      line('5', 2026, 'M02', '27800'),
      line('6', 2026, 'M03', '1'),
      line('3', 2023, 'M13', '5.0'),
    ].forEach((text) => reader.line(text));
    const data = reader.result();
    expect(data.annualYears).toEqual([2024, 2025]);
    const county = data.rows.get('01001');
    expect([...(county?.annualRate ?? [])]).toEqual([3.1, 2.4]);
    expect([...(county?.monthlyRate ?? [])]).toEqual([2.0, Number.NaN, 2.9]);
    expect(county).toMatchObject({ laborForce: 28630, employed: 27800 });
  });

  it('interpolates gaps inside a series only', () => {
    const NA = Number.NaN;
    const values = Float64Array.from([NA, 2, NA, NA, 5, NA]);
    interpolateGaps(values);
    expect([...values]).toEqual([NA, 2, 3, 4, 5, NA]);
  });
});

describe('FHFA readers', () => {
  it('reads the county workbook below its title rows', () => {
    const rows = [['HPI for Counties'], [null], ['State', 'County', 'FIPS code', 'Year', 'Annual Change (%)', 'HPI', 'HPI with 1990 base', 'HPI with 2000 base'], ['AL', 'Autauga', '01001', 2024, null, 100, null, null], ['AL', 'Autauga', '01001', 2025, 4, 104, null, null], ['WY', 'Weston', 56045, 2025, '.', '.', null, null]];
    const county = parseCountyHpi(rows, 'test');
    expect([...(county.get('01001') ?? [])]).toEqual([[2024, 100], [2025, 104]]);
    expect(county.has('56045')).toBe(false);
    expect(() => parseCountyHpi([['nothing']], 'test')).toThrow(/header row/);
  });

  it('reads quarterly files and derives annual and four-quarter changes', () => {
    const metro = parseQuarterlyHpi('"Abilene, TX",10180,2024,1,-,-\n"Abilene, TX",10180,2024,2,100,( 1.0)\n', 1);
    expect([...(metro.get('10180') ?? [])]).toEqual([[quarterKey(2024, 2), 100]]);
    const lines: string[] = [];
    for (const [year, level] of [[2024, 100], [2025, 110]] as const) for (let q = 1; q <= 4; q += 1) lines.push(`AK,${year},${q},${level + q}`);
    const state = parseQuarterlyHpi(lines.join('\n'), 0).get('AK');
    expect(annualChange(state, 2025)).toBeCloseTo(112.5 / 102.5 - 1);
    expect(annualChange(state, 2024)).toBeNaN();
    expect(yearOverYear(state, 2025, 2)).toBeCloseTo(112 / 102 - 1);
    expect(yearOverYear(undefined, 2025, 2)).toBeNaN();
  });
});

describe('IRS and FEMA readers', () => {
  it('sums income classes per county and converts thousands to dollars', () => {
    const base = { STATEFIPS: '1', A00600: '1', A01000: '-2', A01400: '0', A01700: '3' };
    const rows = [
      { ...base, COUNTYFIPS: '0', agi_stub: '1', N1: '99', A00100: '9', A00300: '9' },
      { ...base, COUNTYFIPS: '1', agi_stub: '7', N1: '100.0000', A00100: '5000', A00300: '10' },
      { ...base, COUNTYFIPS: '1', agi_stub: '8', N1: '20.0000', A00100: '9000', A00300: '40' },
    ];
    expect(aggregateSoi(rows, 8)).toEqual(
      new Map([['01001', { returns: 120, agi: 14_000_000, taxableInterest: 50_000, ordinaryDividends: 2000, netCapitalGains: -4000, iraDistributions: 0, pensionsAnnuities: 6000, returnsHigh: 20, agiHigh: 9_000_000 }]]),
    );
  });

  it('keeps blanks in the risk index as missing', () => {
    const row = { STCOFIPS: '66010', POPULATION: '153310', BUILDVALUE: '100', RISK_SCORE: '', SOVI_SCORE: '', RESL_SCORE: '', EAL_VALT: '7', HRCN_EALT: '5', HRCN_AFREQ: '0.3', WNTW_EALT: '' };
    const county = parseNri([row]).get('66010');
    expect(county).toMatchObject({ population: 153310, buildingValue: 100, expectedAnnualLoss: 7 });
    expect(county?.riskScore).toBeNaN();
    expect(county?.hazardLoss[0]).toBe(5);
    expect(county?.hazardFrequency[0]).toBe(0.3);
    expect(county?.hazardLoss.at(-1)).toBeNaN();
  });
});
