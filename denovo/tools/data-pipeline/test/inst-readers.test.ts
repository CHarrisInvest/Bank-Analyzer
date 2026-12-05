import { describe, expect, it } from 'vitest';
import { parseCsv, usDate } from '../src/io/csv';
import { parseFdicRows } from '../src/institutions/fdic';
import { selectAttributes, selectControlLinks } from '../src/institutions/nic';
import { parseSodRows } from '../src/institutions/sod';

describe('parseCsv', () => {
  it('keeps only requested columns, strips a leading # and handles quoted commas', () => {
    const rows = parseCsv('#A,B,C\n1,"x, y",3\n\n4,z,6\n', 'test', ['A', 'B']);
    expect(rows).toEqual([{ A: '1', B: 'x, y' }, { A: '4', B: 'z' }]);
  });
  it('fails when a requested column is absent', () => {
    expect(() => parseCsv('A,B\n1,2\n', 'file.csv', ['A', 'Z'])).toThrow(/file.csv: column Z not found/);
  });
  it('converts US dates', () => {
    expect(usDate('1/20/1910', 'x')).toBe('1910-01-20');
    expect(() => usDate('1910-01-20', 'row 7')).toThrow(/row 7: bad date/);
  });
});

const sodRow = (extra: Record<string, string> = {}): Record<string, string> => ({
  UNINUMBR: '6394', CERT: '10004', RSSDID: '599643', RSSDHCR: '1249691', NAMEFULL: 'Ergo Bank', NAMEHCR: 'FS BANCSHARES, INC.',
  STALPHCR: 'WI', BKMO: '1', BRSERTYP: '11', STCNTYBR: '6037', SIMS_LATITUDE: '43.7', SIMS_LONGITUDE: '-88.9',
  SIMS_ESTABLISHED_DATE: '01/20/1910', DEPSUMBR: '73550', METROBR: '1', MICROBR: '0', MSABR: '31080', BKCLASS: 'NM',
  REGAGNT: 'FDIC', CHARTER: 'STATE', SPECGRP: '2', CB: '1', DENOVO: '0', ASSET: '276713', DEPSUM: '226157', CITY: 'Markesan', STALP: 'WI',
  ...extra,
});

describe('parseSodRows', () => {
  it('pads the county code and converts fields', () => {
    const [b] = parseSodRows([sodRow()]);
    expect(b).toMatchObject({
      uninum: 6394, cert: 10004, hcRssd: 1249691, main: true, countyFips: '06037', established: '1910-01-20',
      deposits: 73550, metro: true, msaCode: '31080', communityBank: true, assets: 276713, totalDeposits: 226157,
    });
  });
  it('treats blank holding company, coordinates and totals as absent', () => {
    const [b] = parseSodRows([sodRow({ RSSDHCR: '', SIMS_LATITUDE: '', ASSET: '', DEPSUM: '', MSABR: '0', METROBR: '0', DENOVO: '' })]);
    expect(b).toMatchObject({ hcRssd: 0, lat: null, assets: null, totalDeposits: null, msaCode: null, metro: false, deNovo: false });
  });
  it('names the office when a required number is missing', () => {
    expect(() => parseSodRows([sodRow({ DEPSUMBR: 'n/a' })])).toThrow(/SOD office 6394: DEPSUMBR is not a number/);
  });
});

describe('NIC selection as of a date', () => {
  const row = (id: number, start: number, end: number, name: string, extra: Record<string, string> = {}) => ({
    ID_RSSD: String(id), DT_START: String(start), DT_END: String(end), NM_LGL: `${name}   `, ENTITY_TYPE: 'BHC', BHC_IND: '1',
    FHC_IND: '0', SLHC_IND: '0', DOMESTIC_IND: 'Y', CHTR_TYPE_CD: '500', SEC_RPTG_STATUS: '2', ...extra,
  });
  it('picks the attribute row in force, else the latest earlier row, else the earliest', () => {
    const entities = selectAttributes(
      [
        row(1, 20000101, 20201231, 'OLD NAME'),
        row(1, 20210101, 99991231, 'CURRENT NAME', { FHC_IND: '1', ENTITY_TYPE: 'FHD' }),
        row(2, 20000101, 20251231, 'CLOSED LAST YEAR'),
        row(2, 19900101, 19991231, 'CLOSED EARLIER'),
        row(3, 20260901, 99991231, 'OPENED LATER', { DOMESTIC_IND: 'N', SLHC_IND: '1' }),
      ],
      20260630,
    );
    expect(entities.get(1)).toMatchObject({ name: 'CURRENT NAME', fhc: true, entityType: 'FHD' });
    expect(entities.get(2)?.name).toBe('CLOSED LAST YEAR');
    expect(entities.get(3)).toMatchObject({ name: 'OPENED LATER', domestic: false, slhc: true });
  });
  it('keeps controlling links in force on the date, once each', () => {
    const link = (p: number, c: number, start: number, end: number, ctrl = '1') => ({
      ID_RSSD_PARENT: String(p), ID_RSSD_OFFSPRING: String(c), DT_START: String(start), DT_END: String(end), CTRL_IND: ctrl,
    });
    expect(
      selectControlLinks(
        [link(9, 2, 20000101, 99991231), link(9, 2, 20100101, 99991231), link(9, 3, 20000101, 20251231), link(9, 4, 20000101, 99991231, '2'), link(5, 6, 20260701, 99991231), link(1, 7, 20000101, 99991231)],
        20260630,
      ),
    ).toEqual([{ parent: 1, child: 7 }, { parent: 9, child: 2 }]);
  });
});

describe('parseFdicRows', () => {
  it('reads flags and the established date', () => {
    const map = parseFdicRows([
      { CERT: '10004', NAME: 'Ergo Bank', MUTUAL: '0', SUBCHAPS: '1', TRUST: '10', ESTYMD: '01/20/1910' },
      { CERT: '5', NAME: 'M', MUTUAL: '1', SUBCHAPS: '', TRUST: '00', ESTYMD: '' },
    ]);
    expect(map.get(10004)).toEqual({ cert: 10004, name: 'Ergo Bank', mutual: false, sCorp: true, trustPowers: true, established: '1910-01-20' });
    expect(map.get(5)).toMatchObject({ mutual: true, sCorp: false, trustPowers: false, established: null });
  });
});

describe('parseListingRows', async () => {
  const { parseListingRows } = await import('../src/institutions/listing');
  it('reads identifiers and the exchange', () => {
    expect(
      parseListingRows([
        { cik: '0000019617', rssd: '1039502', certs: '21761 628', exchange: 'NYSE', status: 'active' },
        { cik: '0000083246', rssd: '', certs: '', exchange: '' },
        { cik: '1', rssd: '7', certs: '9', exchange: 'otc', status: 'acquired' },
      ]),
    ).toEqual([
      { cik: '0000019617', rssd: 1039502, certs: [21761, 628], exchange: 'NYSE', acquired: false },
      { cik: '0000083246', rssd: null, certs: [], exchange: null, acquired: false },
      { cik: '1', rssd: 7, certs: [9], exchange: 'OTC', acquired: true },
    ]);
  });
  it('rejects an exchange it does not know', () => {
    expect(() => parseListingRows([{ cik: '5', rssd: '', certs: '', exchange: 'LSE' }])).toThrow(/unknown exchange "LSE" for CIK 5/);
  });
});
