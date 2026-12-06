import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseAllQuotedCsv, readSodYear, sodHistoryNames } from '../src/institutions/sod';

const HEADER = ['YEAR', 'CERT', 'NAMEFULL', 'ADDRESBR', 'UNINUMBR', 'RSSDID', 'RSSDHCR', 'NAMEHCR', 'STALPHCR', 'BKMO', 'BRSERTYP', 'STCNTYBR', 'SIMS_LATITUDE', 'SIMS_LONGITUDE', 'SIMS_ESTABLISHED_DATE', 'DEPSUMBR', 'METROBR', 'MICROBR', 'MSABR', 'BKCLASS', 'REGAGNT', 'CHARTER', 'SPECGRP', 'DENOVO', 'ASSET', 'DEPSUM', 'CITY', 'STALP'];
const office = (extra: Record<string, string> = {}): Record<string, string> => ({
  YEAR: '2024', CERT: '5005', NAMEFULL: 'Oak Hollow Bank', ADDRESBR: '12 Main St', UNINUMBR: '206394', RSSDID: '590640', RSSDHCR: '1097070', NAMEHCR: 'OAK HOLLOW HOLDING COMPANY', STALPHCR: 'MS',
  BKMO: '0', BRSERTYP: '11', STCNTYBR: '28071', SIMS_LATITUDE: '34.36', SIMS_LONGITUDE: '-89.52', SIMS_ESTABLISHED_DATE: '10/05/1977', DEPSUMBR: '51737', METROBR: '0', MICROBR: '1', MSABR: '0',
  BKCLASS: 'SM', REGAGNT: 'FED', CHARTER: 'STATE', SPECGRP: '4', DENOVO: '0', ASSET: '770784', DEPSUM: '646718', CITY: 'Oxford', STALP: 'MS',
  ...extra,
});
/** A row as the FDIC's custom download writes it: every field in quotes, nothing escaped. */
const line = (row: Record<string, string>) => HEADER.map((name) => `"${row[name] ?? ''}"`).join(',');
const download = (rows: Record<string, string>[], mark = '﻿') => `${mark}${HEADER.map((name) => `"${name}"`).join(',')}\r\n${rows.map(line).join('\r\n')}\r\n`;

describe('the FDIC custom download', () => {
  it('reads a field that holds quotes of its own, which a CSV parser stops at', () => {
    const rows = parseAllQuotedCsv(download([office({ ADDRESBR: '2770 George G. Pat" Patterson Pkwy"' }), office({ UNINUMBR: '7', NAMEFULL: 'Elm, Ash and Sons Bank' })]), 'sod.csv', ['UNINUMBR', 'ADDRESBR', 'NAMEFULL', 'DEPSUMBR']);
    expect(rows).toEqual([
      { UNINUMBR: '206394', ADDRESBR: '2770 George G. Pat" Patterson Pkwy"', NAMEFULL: 'Oak Hollow Bank', DEPSUMBR: '51737' },
      { UNINUMBR: '7', ADDRESBR: '12 Main St', NAMEFULL: 'Elm, Ash and Sons Bank', DEPSUMBR: '51737' },
    ]);
  });

  it('stops for a missing column, a row that is not quoted, or a row with the wrong number of fields', () => {
    expect(() => parseAllQuotedCsv(download([office()]), 'sod.csv', ['CB'])).toThrow(/sod.csv: column CB not found/);
    expect(() => parseAllQuotedCsv(`${download([office()])}2024,5005\n`, 'sod.csv', ['CERT'])).toThrow(/sod.csv: line 3 is not a row of quoted fields/);
    // A field that itself holds quote-comma-quote splits in two: the row no longer matches the header.
    expect(() => parseAllQuotedCsv(download([office({ NAMEFULL: 'Oak","Hollow' })]), 'sod.csv', ['CERT'])).toThrow(/sod.csv: line 2 has 29 fields, the header 28/);
  });
});

describe('an earlier year of the Summary of Deposits', () => {
  const dirs: string[] = [];
  afterAll(async () => {
    for (const dir of dirs) await rm(dir, { recursive: true, force: true });
  });
  const rawWith = async (files: Record<string, string>): Promise<string> => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'denovo-sod-'));
    dirs.push(dir);
    await mkdir(path.join(dir, 'sod'));
    for (const [name, content] of Object.entries(files)) await writeFile(path.join(dir, 'sod', name), content);
    return dir;
  };

  it('is read under either name it may be supplied as, without the community bank flag', async () => {
    expect(sodHistoryNames(2024)).toEqual(['FDIC_SOD_2024_branches.csv', 'SOD_CustomDownload_2024_06_30.csv']);
    const custom = await readSodYear(await rawWith({ 'SOD_CustomDownload_2024_06_30.csv': download([office()]) }), 2024);
    expect(custom).toHaveLength(1);
    expect(custom?.[0]).toMatchObject({ cert: 5005, uninum: 206394, countyFips: '28071', deposits: 51737, micro: true, communityBank: false, established: '1977-10-05', assets: 770784 });
    // The game file's own layout: plain CSV, quoted only where a field needs it.
    const plain = `${HEADER.join(',')}\n${HEADER.map((name) => office()[name] ?? '').join(',')}\n`;
    const own = await readSodYear(await rawWith({ 'FDIC_SOD_2025_branches.csv': plain }), 2025);
    expect(own?.[0]).toMatchObject({ cert: 5005, deposits: 51737 });
  });

  it('is null when the year was not supplied', async () => {
    expect(await readSodYear(await rawWith({ 'SOD_CustomDownload_2024_06_30.csv': download([office()]) }), 2025)).toBeNull();
  });
});
