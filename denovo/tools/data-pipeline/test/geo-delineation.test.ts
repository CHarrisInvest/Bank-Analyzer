import { describe, expect, it } from 'vitest';
import { parseDelineationRows } from '../src/geo/delineation';

const HEADER = [
  'CBSA Code', 'Metropolitan Division Code', 'CSA Code', 'CBSA Title',
  'Metropolitan/Micropolitan Statistical Area', 'Metropolitan Division Title', 'CSA Title',
  'County/County Equivalent', 'State Name', 'FIPS State Code', 'FIPS County Code', 'Central/Outlying County',
];

describe('parseDelineationRows', () => {
  it('skips title and footnote rows and pads FIPS codes', () => {
    const rows = parseDelineationRows([
      ['Table with row headers'],
      ['List 1.'],
      HEADER,
      ['10100', null, null, 'Aberdeen, SD', 'Micropolitan Statistical Area', null, null, 'Brown County', 'South Dakota', '46', '013', 'Central'],
      ['35620', '35614', '408', 'New York-Newark-Jersey City, NY-NJ', 'Metropolitan Statistical Area', 'New York Division', 'New York CSA', 'Kings County', 'New York', 36, 47, 'Outlying'],
      ['Note: The 2020 Standards...'],
    ]);
    expect(rows).toEqual([
      { fips: '46013', cbsaCode: '10100', cbsaTitle: 'Aberdeen, SD', type: 'micro', divisionCode: null, divisionTitle: null, csaCode: null, csaTitle: null, central: true },
      { fips: '36047', cbsaCode: '35620', cbsaTitle: 'New York-Newark-Jersey City, NY-NJ', type: 'metro', divisionCode: '35614', divisionTitle: 'New York Division', csaCode: '408', csaTitle: 'New York CSA', central: false },
    ]);
  });

  it('fails loudly when the layout changes', () => {
    expect(() => parseDelineationRows([['nothing here']])).toThrow(/header row not found/);
    const reordered = [...HEADER];
    reordered[2] = 'Something Else';
    expect(() => parseDelineationRows([reordered])).toThrow(/expected column "CSA Code"/);
    expect(() =>
      parseDelineationRows([HEADER, ['10100', null, null, 'X', 'Rural Area', null, null, 'Y', 'Z', '46', '013', 'Central']]),
    ).toThrow(/unknown area type/);
  });
});
