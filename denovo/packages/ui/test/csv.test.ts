import { describe, expect, it } from 'vitest';
import { toCsv, toTsv } from '../src/index';

describe('table export', () => {
  it('writes CSV with quoting where needed', () => {
    expect(toCsv(['Bank', 'Assets'], [['Juniper Ridge Bank', 24123456.78], ['Cedar, Fork & "Sons"', null], ['Two\nlines', -5]])).toBe(
      'Bank,Assets\r\nJuniper Ridge Bank,24123456.78\r\n"Cedar, Fork & ""Sons""",\r\n"Two\nlines",-5\r\n',
    );
  });

  it('keeps text that looks like a formula as text', () => {
    expect(toCsv(['Name'], [['=SUM(A1:A9)'], ['@handle'], ['-dash']])).toBe("Name\r\n'=SUM(A1:A9)\r\n'@handle\r\n'-dash\r\n");
  });

  it('writes tab-separated text for the clipboard', () => {
    expect(toTsv(['Bank', 'Assets'], [['Juniper\tRidge', 12], ['Cedar', undefined]])).toBe('Bank\tAssets\nJuniper Ridge\t12\nCedar\t');
  });
});
