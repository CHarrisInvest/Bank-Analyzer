/**
 * The raw-file inventory: every item in docs/spec/REQUIRED_DATA_FILES.md, mapped to where the
 * file actually sits under data/raw/ and what it is actually called.
 *
 * Item numbers are the spec's (#1-#42), not the numbering of the data-pull manifest. Where a
 * supplied file is named or shaped differently from the spec, the pattern here is the supplied
 * name and the difference is recorded in docs/spec/24_design_decisions_and_realism_notes.md §7.
 */
import { quarterEnds } from './quarters';

/** R = required for Phase 0-3; R+ = required before `neededByPhase`; O = optional. */
export type ItemStatus = 'R' | 'R+' | 'O';

/** `required` files gate the build; `preferred` files only produce a warning when absent. */
export type RuleLevel = 'required' | 'preferred';

export interface Location {
  /** Folder relative to data/raw. */
  dir: string;
  /** Matched against file names in `dir`. */
  pattern: RegExp;
  /** For a zip: every pattern must match at least one entry name. */
  zipEntries?: readonly RegExp[];
}

export interface FileRule {
  label: string;
  level: RuleLevel;
  /** The rule is satisfied when any one location has a matching file. */
  anyOf: readonly Location[];
}

export interface RawItem {
  id: number;
  title: string;
  status: ItemStatus;
  /** Phase whose build first needs the item (R = 0). Undefined for optional items. */
  neededByPhase?: number;
  rules: readonly FileRule[];
  note?: string;
}

const req = (label: string, dir: string, pattern: RegExp, zipEntries?: readonly RegExp[]): FileRule => ({
  label,
  level: 'required',
  anyOf: [zipEntries ? { dir, pattern, zipEntries } : { dir, pattern }],
});

const pref = (label: string, dir: string, pattern: RegExp): FileRule => ({
  label,
  level: 'preferred',
  anyOf: [{ dir, pattern }],
});

const escape = (text: string): RegExp => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

/** The spec's minimum history is 2024Q2-2026Q2; the full 19 quarters are preferred. */
const ALL_QUARTERS = quarterEnds('2021Q4', '2026Q2');
const MINIMUM_QUARTERS = new Set(quarterEnds('2024Q2', '2026Q2').map((q) => q.label));
const quarterLevel = (label: string): RuleLevel => (MINIMUM_QUARTERS.has(label) ? 'required' : 'preferred');

/** FRED series for #19, grouped as in the spec. WRMFNS is "retail money market fund assets". */
export const FRED_SERIES = [
  'FEDFUNDS', 'DFEDTARU', 'DFEDTARL', 'IORB', 'SOFR', 'TB3MS',
  'GS1', 'GS2', 'GS5', 'GS10', 'GS30',
  'MORTGAGE30US', 'MORTGAGE15US', 'MPRIME', 'BAMLC0A4CBBBEY', 'BAMLC0A4CBBB',
  'GDPC1', 'GDP', 'DSPIC96', 'DSPI', 'PCE', 'PSAVERT', 'PAYEMS', 'UNRATE', 'INDPRO', 'RSAFS',
  'CPIAUCSL', 'PCEPI', 'CUSR0000SETA02', 'MCOILWTICO', 'WPU01',
  'HOUST', 'PERMIT', 'HSN1F', 'EXHOSLUSM495S', 'TOTALSA', 'CSUSHPISA', 'HPIPONM226S',
  'COMREPUSQ159N',
  'VIXCLS',
  'DPSACBW027SBOG', 'TOTBKCR', 'BUSLOANS', 'REALLN', 'CONSUMER', 'TOTALSL', 'M2SL', 'WRMFNS',
  'USREC',
] as const;

/**
 * "Plus if available" in the spec, and SP500: the stress test history (#18) stops at 2025Q4 and
 * this carries the equity index on to the data date (otherwise the baseline scenario stands in).
 */
export const FRED_SERIES_PREFERRED = ['GS3M', 'GS6M', 'SP500'] as const;

/** ACS 5-year county tables named in #28. */
export const ACS_TABLES = ['B01001', 'B11001', 'B19013', 'B25003', 'B25077', 'B08201', 'B28002'] as const;

/** Annual county building-permit files supplied (#30). The spec asks for 2015 on; see deviations. */
export const BPS_YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025] as const;

export const RAW_INVENTORY: readonly RawItem[] = [
  {
    id: 1,
    title: 'FDIC Summary of Deposits, branch level, June 30 2026',
    status: 'R',
    neededByPhase: 0,
    rules: [
      {
        label: 'FDIC_SOD_2026_branches.csv (plain or zipped)',
        level: 'required',
        anyOf: [
          { dir: 'sod', pattern: /^FDIC_SOD_2026_branches\.csv$/i },
          { dir: 'sod', pattern: /^FDIC_SOD_2026_branches\.zip$/i, zipEntries: [/(^|\/)FDIC_SOD_2026_branches\.csv$/i] },
        ],
      },
    ],
  },
  {
    id: 2,
    title: 'Census county boundaries cb_2023_us_county_500k',
    status: 'R',
    neededByPhase: 0,
    rules: [
      {
        label: 'cb_2023_us_county_500k shapefile set (folder or zip)',
        level: 'required',
        anyOf: [
          {
            dir: 'geo',
            pattern: /^cb_2023_us_county_500k\.zip$/i,
            zipEntries: [/\.shp$/i, /\.shx$/i, /\.dbf$/i, /\.prj$/i],
          },
          { dir: 'geo/cb_2023_us_county_500k', pattern: /^cb_2023_us_county_500k\.shp$/i },
        ],
      },
    ],
  },
  {
    id: 3,
    title: 'Fake names for banks and holding companies',
    status: 'R',
    neededByPhase: 0,
    rules: [req('fake-bank-names.xlsx', 'names', /^fake-bank-names\.xlsx$/i)],
    note: 'Copy of the website download. Columns: Type, Ref ID (RSSD for BHC rows, CERT for Bank rows), Name, State, City, Total Assets, Total Deposits, Fake Bank Name.',
  },
  {
    id: 4,
    title: 'Custom MSA/county mapping from the deposit map',
    status: 'O',
    rules: [pref('custom MSA mapping', 'geo', /msa.*(map|crosswalk).*\.(csv|json)$/i)],
    note: 'Only needed if it differs from SOD MSABR.',
  },
  {
    id: 5,
    title: 'Manual override CSVs',
    status: 'O',
    rules: [pref('override CSVs', 'overrides', /\.csv$/i)],
    note: 'Created during review after the first pipeline run.',
  },
  {
    id: 6,
    title: 'CBSA delineation file, July 2023',
    status: 'R',
    neededByPhase: 0,
    rules: [req('list1_2023.xlsx', 'geo', /^list1_2023\.xlsx$/i)],
  },
  {
    id: 7,
    title: 'HUD-USPS ZIP to county crosswalk',
    status: 'R',
    neededByPhase: 0,
    rules: [
      {
        label: 'HUD_ZIP_COUNTY_<quarter>.csv or ZIP_COUNTY_*.xlsx',
        level: 'required',
        anyOf: [
          { dir: 'geo', pattern: /^HUD_ZIP_COUNTY_\d{4}Q[1-4]\.csv$/i },
          { dir: 'geo', pattern: /^ZIP_COUNTY_.*\.xlsx$/i },
        ],
      },
    ],
    note: 'Supplied as CSV from the HUD API rather than the xlsx named in the spec.',
  },
  {
    id: 8,
    title: 'FFIEC Call Reports bulk, all schedules, one zip per quarter',
    status: 'R',
    neededByPhase: 0,
    rules: ALL_QUARTERS.map((q) => ({
      label: `Call Reports ${q.label}`,
      level: quarterLevel(q.label),
      anyOf: [{ dir: 'call_reports', pattern: escape(`FFIEC CDR Call Bulk All Schedules ${q.mm}${q.dd}${q.yyyy}.zip`) }],
    })),
  },
  {
    id: 9,
    title: 'FR Y-9C bulk (BHCF) files, one zip per quarter',
    status: 'R',
    neededByPhase: 0,
    rules: ALL_QUARTERS.map((q) => ({
      label: `BHCF ${q.label}`,
      level: quarterLevel(q.label),
      anyOf: [{ dir: 'y9c', pattern: escape(`BHCF${q.yyyy}${q.mm}${q.dd}.ZIP`) }],
    })),
  },
  {
    id: 10,
    title: 'FR Y-9LP / Y-9SP parent-only data',
    status: 'O',
    rules: [
      pref('BHCF 2025Q4 (carries BHCP/BHSP columns)', 'y9c', /^BHCF20251231\.ZIP$/i),
      pref('BHCF 2026Q2 (carries BHCP/BHSP columns)', 'y9c', /^BHCF20260630\.ZIP$/i),
    ],
    note: 'Not separate files: the BHCF files in #9 carry the Y-9LP (BHCP) and Y-9SP (BHSP) columns.',
  },
  {
    id: 11,
    title: 'NIC structure bulk files',
    status: 'R',
    neededByPhase: 0,
    rules: ['CSV_ATTRIBUTES_ACTIVE', 'CSV_ATTRIBUTES_CLOSED', 'CSV_RELATIONSHIPS', 'CSV_TRANSFORMATIONS'].map((name) =>
      req(`${name}.zip`, 'nic', escape(`${name}.zip`)),
    ),
  },
  {
    id: 12,
    title: 'UBPR ratio bulk',
    status: 'O',
    rules: [pref('UBPR bundle covering 2026Q2', 'ubpr', /^28_UBPR_part3_2025Q4-2026Q2\.zip$/i)],
    note: 'Supplied as three bundles of quarterly "UBPR Bulk XBRL" zips (2024Q2-2026Q2), not the tab-delimited ratio files.',
  },
  {
    id: 13,
    title: 'FDIC BankFind institutions, active and inactive',
    status: 'R',
    neededByPhase: 0,
    rules: [
      {
        label: 'fdic_institutions_all_asof_<date>.csv or institutions.csv',
        level: 'required',
        anyOf: [
          { dir: 'fdic', pattern: /^fdic_institutions_all_asof_\d{8}\.csv$/i },
          { dir: 'fdic', pattern: /^institutions\.csv$/i },
        ],
      },
    ],
  },
  {
    id: 14,
    title: 'FDIC failed bank history',
    status: 'O',
    rules: [pref('fdic_failures_all.csv or banklist.csv', 'fdic', /^(fdic_failures_all|banklist)\.csv$/i)],
  },
  {
    id: 15,
    title: 'FDIC national deposit rates and rate caps',
    status: 'O',
    rules: [pref('fdic_national_rates_and_caps_*.csv', 'fdic', /^fdic_national_rates_and_caps_.*\.csv$/i)],
  },
  {
    id: 16,
    title: 'Public bank listing and exchange',
    status: 'O',
    rules: [pref('public_banks_listing.csv', 'market', /^public_banks_listing\.csv$/i)],
    note: 'Snapshot of the BankSift screener (pnpm data:snapshot-listing): listing and exchange only. No June 30 prices, so starting valuations are imputed.',
  },
  {
    id: 17,
    title: 'NCUA quarterly call report data',
    status: 'R',
    neededByPhase: 0,
    rules: [
      req('call-report-data-2026-06.zip', 'ncua', /^call-report-data-2026-06\.zip$/i),
      req('call-report-data-2025-06.zip', 'ncua', /^call-report-data-2025-06\.zip$/i),
      pref('call-report-data-2024-06.zip (credit unions at the start of the AI-bank backtest)', 'ncua', /^call-report-data-2024-06\.zip$/i),
    ],
  },
  {
    id: 18,
    title: 'Federal Reserve 2026 stress test scenarios',
    status: 'R',
    neededByPhase: 0,
    rules: [
      req('Historic Domestic CSV', 'macro/fed_stress_2026', /^2026_Final_Historic_Domestic\.csv$/i),
      req('Supervisory Baseline Domestic CSV', 'macro/fed_stress_2026', /^2026_Final_Supervisory_Baseline_Domestic\.csv$/i),
      req(
        'Supervisory Severely Adverse Domestic CSV',
        'macro/fed_stress_2026',
        /^2026_Final_Supervisory_Severely_Adverse_Domestic\.csv$/i,
      ),
      pref('Scenario narrative PDF', 'macro/fed_stress_2026', /^2026-final-supervisory-stress-test-scenarios-.*\.pdf$/i),
    ],
  },
  {
    id: 19,
    title: 'FRED macro series, one CSV per series',
    status: 'R',
    neededByPhase: 0,
    rules: [
      ...FRED_SERIES.map((id) => req(`${id}.csv`, 'macro/fred', escape(`${id}.csv`))),
      ...FRED_SERIES_PREFERRED.map((id) => pref(`${id}.csv`, 'macro/fred', escape(`${id}.csv`))),
    ],
  },
  {
    id: 20,
    title: 'Charge-off and delinquency rates, all commercial banks',
    status: 'R+',
    neededByPhase: 4,
    rules: [
      req('chgdel_all_series_long.csv', 'macro/chgdel', /^chgdel_all_series_long\.csv$/i),
      req('chgdel_series_list.csv', 'macro/chgdel', /^chgdel_series_list\.csv$/i),
    ],
  },
  {
    id: 21,
    title: 'Senior Loan Officer Opinion Survey series',
    status: 'O',
    rules: ['DRTSCILM', 'DRTSCIS', 'DRTSCLCC', 'STDSAUTO'].map((id) => pref(`${id}.csv`, 'macro/fred', escape(`${id}.csv`))),
  },
  {
    id: 22,
    title: 'BEA CAINC1 county personal income',
    status: 'R',
    neededByPhase: 0,
    rules: [req('CAINC1.zip', 'bea', /^CAINC1\.zip$/i)],
  },
  {
    id: 23,
    title: 'BEA CAINC4 county income components',
    status: 'R',
    neededByPhase: 0,
    rules: [req('CAINC4.zip', 'bea', /^CAINC4\.zip$/i)],
  },
  {
    id: 24,
    title: 'BEA CAGDP2 county GDP by industry',
    status: 'R',
    neededByPhase: 0,
    rules: [req('CAGDP2.zip', 'bea', /^CAGDP2\.zip$/i)],
  },
  {
    id: 25,
    title: 'BEA CAINC45 farm income and expenses',
    status: 'O',
    rules: [pref('CAINC45.zip', 'bea', /^CAINC45\.zip$/i)],
  },
  {
    id: 26,
    title: 'BEA regional price parities',
    status: 'R',
    neededByPhase: 0,
    rules: [req('SARPP.zip', 'bea', /^SARPP\.zip$/i), req('MARPP.zip', 'bea', /^MARPP\.zip$/i)],
  },
  {
    id: 27,
    title: 'Census county population estimates, Vintage 2025',
    status: 'R',
    neededByPhase: 0,
    rules: [req('co-est2025-alldata.csv', 'census', /^co-est2025-alldata\.csv$/i)],
  },
  {
    id: 28,
    title: 'ACS 5-year (2020-2024) county tables',
    status: 'R',
    neededByPhase: 0,
    rules: ACS_TABLES.map((table) =>
      req(`${table}`, 'census/acs', new RegExp(`^acs5y2024_county_${table}\\.txt$`, 'i')),
    ),
  },
  {
    id: 29,
    title: 'County Business Patterns county file',
    status: 'R',
    neededByPhase: 0,
    rules: [req('cbp<yy>co.zip', 'census', /^cbp\d{2}co\.zip$/i)],
  },
  {
    id: 30,
    title: 'Building permits, county annual',
    status: 'R',
    neededByPhase: 0,
    rules: BPS_YEARS.map((year) => req(`co${year}a.txt`, 'census/bps', escape(`co${year}a.txt`))),
    note: 'Spec asks for 2015 onward; 2019-2025 supplied.',
  },
  {
    id: 31,
    title: 'BLS LAUS county data',
    status: 'R',
    neededByPhase: 0,
    rules: [
      req('la.data.64.County (plain or .gz)', 'bls', /^la\.data\.64\.County(\.gz)?$/i),
      req('la.area', 'bls', /^la\.area$/i),
    ],
  },
  {
    id: 32,
    title: 'FHFA house price indexes',
    status: 'R',
    neededByPhase: 0,
    rules: [
      req('County annual (hpi_at_county.xlsx)', 'fhfa', /^hpi_at_(bdl_)?county\.xlsx$/i),
      req('Metro quarterly (hpi_at_metro.csv)', 'fhfa', /^hpi_at_metro\.csv$/i),
      req('State (hpi_at_state.csv)', 'fhfa', /^hpi_at_state\.csv$/i),
    ],
  },
  {
    id: 33,
    title: 'IRS SOI county income, all AGI classes',
    status: 'R',
    neededByPhase: 0,
    rules: [req('<yy>incyallagi.csv', 'irs', /^\d{2}incyallagi\.csv$/i)],
  },
  {
    id: 34,
    title: 'FEMA National Risk Index county table',
    status: 'R+',
    neededByPhase: 2,
    rules: [req('NRI_Table_Counties*.csv', 'fema', /^NRI_Table_Counties.*\.csv$/i)],
  },
  {
    id: 35,
    title: 'Unbanked rates by state',
    status: 'O',
    rules: [pref('fdic_unbanked_rate_by_state_*.csv', 'fdic', /^fdic_unbanked_rate_by_state_.*\.csv$/i)],
  },
  {
    id: 36,
    title: 'BLS OEWS metro wages',
    status: 'O',
    rules: [pref('oesm<yy>ma.zip', 'bls', /^oesm\d{2}ma\.zip$/i)],
  },
  {
    id: 37,
    title: 'HMDA county originations, 2024 and 2025',
    status: 'R',
    neededByPhase: 0,
    rules: [2024, 2025].flatMap((year) =>
      ['loan_purposes', 'loan_types'].map((cut) =>
        req(`${year} by ${cut}`, 'hmda', escape(`hmda_${year}_county_originations_by_${cut}.csv`)),
      ),
    ).concat([pref('CT/AK state-level supplement', 'hmda', /^hmda_state_totals_CT_AK_supplement\.csv$/i)]),
    note: 'Purpose and loan type are separate cuts with no lien dimension; CT and two AK areas are state level only.',
  },
  {
    id: 38,
    title: 'CRA aggregate small business and small farm files',
    status: 'R',
    neededByPhase: 0,
    rules: [
      req('2024 aggregate', 'cra', /^cra2024_Aggr_.*\.zip$/i),
      pref('2023 aggregate', 'cra', /^cra2023_Aggr_.*\.zip$/i),
      pref('2025 aggregate', 'cra', /^cra2025_Aggr_.*\.zip$/i),
    ],
  },
  {
    id: 39,
    title: 'State bank tax rates, 2026',
    status: 'R+',
    neededByPhase: 1,
    rules: [req('bank_tax_rates_2026_final.csv', 'tax', /^bank_tax_rates_2026.*\.csv$/i)],
  },
  {
    id: 40,
    title: 'Regulation II interchange fee data',
    status: 'O',
    rules: [pref('Avg_IF_by_PCN.csv', 'payments', /^Avg_IF_by_PCN\.csv$/i)],
  },
  {
    id: 41,
    title: 'FDIC Summary of Deposits, branch level, June 30 2024 and 2025',
    status: 'O',
    rules: [2024, 2025].map((year) => ({
      label: `FDIC_SOD_${year}_branches.csv (plain or zipped), or the FDIC custom download SOD_CustomDownload_${year}_06_30.csv`,
      level: 'preferred' as const,
      anyOf: [
        { dir: 'sod', pattern: escape(`FDIC_SOD_${year}_branches.csv`) },
        { dir: 'sod', pattern: escape(`SOD_CustomDownload_${year}_06_30.csv`) },
        { dir: 'sod', pattern: escape(`FDIC_SOD_${year}_branches.zip`), zipEntries: [new RegExp(`(^|/)FDIC_SOD_${year}_branches[.]csv$`, 'i')] },
      ],
    })),
    note: 'Supplied as the FDIC custom download: the columns of the 2026 file without the community bank flag. 2024 gives each bank its offices at the start of the AI-bank backtest; the three years together show how far market shares move in a year.',
  },
  {
    id: 42,
    title: 'NCUA field-of-membership (TOM) code table',
    status: 'O',
    rules: [pref('tom_codes.csv', 'ncua', /^tom_codes\.csv$/i)],
    note: 'Columns TOM_CODE, description. Without it a credit union competes only in the counties of its offices.',
  },
];
