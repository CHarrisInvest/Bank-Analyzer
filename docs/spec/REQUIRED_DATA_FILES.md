# Required Data Files

Supply these files alongside the spec. The build does **not** download anything; Claude Code
writes offline processing scripts that read these files from `data/raw/`. Keep original file
names where shown (or note renames in a `README.txt` in the same folder). Everything in
`data/raw/` should be gitignored (several files are large).

Legend: **R** = required for Phase 0–3, **R+** = required before the phase noted, **O** =
optional (improves calibration or realism; the pipeline falls back to defaults if absent).

## 1. Already supplied

| # | File | Place at | Notes |
|---|---|---|---|
| 1 | `FDIC_SOD_2026_branches.csv` (75,859 offices, June 30, 2026) | `data/raw/sod/` | Branch-level SOD; drives geography, institutions, deposits |
| 2 | `cb_2023_us_county_500k` shapefile set (`.shp .shx .dbf .prj .cpg` + XML) | `data/raw/geo/cb_2023_us_county_500k/` | 3,235 county equivalents incl. PR, GU, MP, AS, VI; CT planning regions |

## 2. Names and identity

| # | File | Source | Status | Place at | Used for |
|---|---|---|---|---|---|
| 3 | Fake-name file(s) for banks and holding companies from the existing deposit map project, plus a short README listing columns | Your project | **R** | `data/raw/names/` | Join fictional names. Ideal columns: `CERT` (banks) and/or `RSSDID`, `RSSDHCR` (HCs), real name, state, fake name. If only real names are present, the pipeline matches by normalized name + state and writes a review list |
| 4 | Any custom MSA/county mapping used by the deposit map (only if it differs from SOD `MSABR`) | Your project | O | `data/raw/geo/` | Keep MSA definitions identical to the map |
| 5 | `overrides/` CSVs (created during review: name overrides, deposit-model overrides, county remaps) | Created by you after the first pipeline run | O | `data/raw/overrides/` | Manual corrections |

## 3. Geography reference

| # | File | Source | Period | Status | Place at | Used for |
|---|---|---|---|---|---|---|
| 6 | CBSA delineation file `list1_2023.xlsx` (CBSAs, metropolitan divisions, CSAs) | U.S. Census Bureau, metropolitan and micropolitan delineation files | July 2023 | **R** | `data/raw/geo/` | Metro/micro flags; MSAs for counties without branches |
| 7 | HUD-USPS ZIP–County crosswalk (`ZIP_COUNTY_*.xlsx`) | HUD Office of Policy Development and Research | Latest 2026 quarter | **R** | `data/raw/geo/` | Geocoding credit union branches to counties |

## 4. Bank and holding company financials and structure

| # | File | Source | Period | Status | Place at | Used for |
|---|---|---|---|---|---|---|
| 8 | Call Reports bulk, all schedules, one ZIP per quarter (`FFIEC CDR Call Bulk All Schedules MMDDYYYY.zip`) | FFIEC Central Data Repository, Public Data Distribution, bulk download "Call Reports -- Single Period" (tab-delimited) | **2021Q4 → 2026Q2** (19 quarters; minimum 2024Q2 → 2026Q2) | **R** | `data/raw/call_reports/` | Seeding every AI bank, revealed parameters, deposit betas across the 2022–2025 rate cycle, calibration targets |
| 9 | FR Y-9C bulk files (`BHCF YYYYMMDD` ZIPs) | FFIEC National Information Center, Financial Data Download (holding company financial data) | Same quarters as #8 | **R** | `data/raw/y9c/` | Consolidated HC seeding, parent capital structure, nonbank income |
| 10 | FR Y-9LP / Y-9SP parent-only files | FFIEC NIC, Financial Data Download | 2025Q4 and 2026Q2 | O | `data/raw/y9c/` | Parent-only debt, double leverage, small BHCs |
| 11 | NIC structure bulk: `CSV_ATTRIBUTES_ACTIVE`, `CSV_ATTRIBUTES_CLOSED`, `CSV_RELATIONSHIPS`, `CSV_TRANSFORMATIONS` | FFIEC NIC, Bulk Data Download | Latest | **R** | `data/raw/nic/` | Top-tier HCs, FHC status, entity types, nonbank subsidiaries, historical mergers (M&A calibration) |
| 12 | UBPR ratio bulk ("UBPR Ratio -- Single Period") | FFIEC CDR | 2026Q2 (all 19 quarters preferred) | O | `data/raw/ubpr/` | Peer groups and percentiles for calibration and peer anchoring |
| 13 | FDIC BankFind institutions file (`institutions.csv`, active and inactive) | FDIC BankFind Suite, bulk data download | Latest | **R** | `data/raw/fdic/` | Mutual/stock status, charter details, established dates, ILC flags |
| 14 | FDIC failed bank list (`banklist.csv`) and failures/assistance history | FDIC | Latest | O | `data/raw/fdic/` | Failure-rate calibration |
| 15 | FDIC national rates and rate caps history (monthly national average deposit rates by product) | FDIC | Longest available | O | `data/raw/fdic/` | Deposit pricing calibration |
| 16 | Public bank market data as of June 30, 2026: HC RSSD (or CERT), ticker, exchange, share price, shares outstanding, trailing dividends | Any market data export you have access to | June 30, 2026 | O | `data/raw/market/` | Initial stock prices and valuations (otherwise imputed from P/TBV vs ROTCE) |

## 5. Credit unions

| # | File | Source | Period | Status | Place at | Used for |
|---|---|---|---|---|---|---|
| 17 | NCUA quarterly call report data ZIP (contains credit union info `FOICU`, financial account files, and "Credit Union Branch Information") | NCUA, Credit Union and Corporate Call Report Data | **June 2026** and June 2025 | **R** | `data/raw/ncua/` | CU shares, loans by type, branches, growth |

## 6. Macro (national)

| # | File | Source | Period | Status | Place at | Used for |
|---|---|---|---|---|---|---|
| 18 | 2026 stress test CSVs: Historic Domestic (final), Supervisory Baseline Domestic (final), Supervisory Severely Adverse Domestic (final), plus Domestic Data Definitions PDF | Federal Reserve Board, Dodd-Frank Act Stress Tests 2026 page | As published | **R** | `data/raw/macro/fed_stress_2026/` | Exact definitions and history of the 16 core variables (incl. equity index and VIX); severity calibration |
| 19 | FRED series CSV(s), monthly where available, from 1985 (or series start) through June 2026 | FRED | 1985–2026-06 | **R** | `data/raw/macro/fred/` | Monthly dynamics, starting state, extra drivers |
| 20 | Charge-off and delinquency rates, all loan categories, all commercial banks (seasonally adjusted), full history | Federal Reserve Board data release "Charge-Off and Delinquency Rates on Loans and Leases at Commercial Banks" (Data Download Program CSV, or the FRED equivalents such as `CORSFRMACBS`, `DRSFRMACBS`, `DRCCLACBS`) | 1985–2026Q2 | **R+** (Phase 4) | `data/raw/macro/chgdel/` | Credit model calibration |
| 21 | Senior Loan Officer Opinion Survey series (e.g., `DRTSCILM`, `DRTSCIS`, `DRTSCLCC`, `STDSAUTO`, CRE standards) | FRED / Federal Reserve | 1990–2026 | O | `data/raw/macro/fred/` | Credit standards cycle |

FRED series list for #19 (IDs as listed on FRED; if any is discontinued, substitute the closest
equivalent and note it in `data/raw/macro/README.txt`):

| Group | Series |
|---|---|
| Policy & money markets | `FEDFUNDS`, `DFEDTARU`, `DFEDTARL`, `IORB`, `SOFR`, `TB3MS` |
| Treasury curve (monthly averages) | `GS1`, `GS2`, `GS5`, `GS10`, `GS30` (plus `GS3M`, `GS6M` if available) |
| Credit & mortgage | `MORTGAGE30US`, `MORTGAGE15US`, `MPRIME`, `BAMLC0A4CBBBEY`, `BAMLC0A4CBBB` |
| Activity & income | `GDPC1`, `GDP`, `DSPIC96`, `DSPI`, `PCE`, `PSAVERT`, `PAYEMS`, `UNRATE`, `INDPRO`, `RSAFS` |
| Prices | `CPIAUCSL`, `PCEPI`, `CUSR0000SETA02` (used cars), `MCOILWTICO` (oil), `WPU01` (farm products) |
| Housing & autos | `HOUST`, `PERMIT`, `HSN1F`, `EXHOSLUSM495S`, `TOTALSA`, `CSUSHPISA`, `HPIPONM226S` |
| CRE | `COMREPUSQ159N` (commercial property prices) |
| Markets | `VIXCLS` (equity index history comes from #18) |
| Banking aggregates | `DPSACBW027SBOG` (deposits), `TOTBKCR`, `BUSLOANS`, `REALLN`, `CONSUMER`, `TOTALSL`, `M2SL`, retail money market fund assets |
| Cycle dating | `USREC` |

## 7. Regional and demographic

| # | File | Source | Period | Status | Place at | Used for |
|---|---|---|---|---|---|---|
| 22 | `CAINC1` (personal income, population, per capita by county) | BEA Regional Data | 2000–latest (2024) | **R** | `data/raw/bea/` | Deposit potential, regional factors |
| 23 | `CAINC4` (income components incl. dividends, interest, rent; employment) | BEA | 2000–latest | **R** | `data/raw/bea/` | Wealth proxies, income mix |
| 24 | `CAGDP2` (GDP by county and industry) | BEA | 2017–latest | **R** | `data/raw/bea/` | C&I/CRE TAM, sector exposures |
| 25 | `CAINC45` (farm income and expenses by county) | BEA | Latest 10 years | O | `data/raw/bea/` | Ag TAM and ag credit factor |
| 26 | Regional price parities (`SARPP` state, `MARPP` metro) | BEA | Latest | **R** | `data/raw/bea/` | Wage and CRE cost indices |
| 27 | County population estimates with components (`co-est2025-alldata.csv`) | Census Bureau, Population Estimates (Vintage 2025) | 2020–2025 | **R** | `data/raw/census/` | Population, growth, migration |
| 28 | ACS 5-year (2020–2024) county tables: B01001 (age), B11001 (households), B19013 (median household income), B25003 (tenure), B25077 (median home value), B08201 (vehicles available), B28002 (internet subscriptions) | Census Bureau (data.census.gov export, county level, all states + PR) | 2020–2024 | **R** | `data/raw/census/acs/` | Demographics for TAM, digital adoption, auto, homeowner equity |
| 29 | County Business Patterns county file (`cbp23co.zip` or latest) | Census Bureau | Latest (2023 or 2024) | **R** | `data/raw/census/` | Establishments, employment, payroll by industry and size class |
| 30 | Building permits, county annual (`co2025a.txt` or latest) | Census Bureau, Building Permits Survey | 2015–latest | **R** | `data/raw/census/bps/` | Construction TAM |
| 31 | LAUS county data (`la.data.64.County`, `la.area`) | BLS | 1990–2026-06 | **R** | `data/raw/bls/` | County unemployment history and regional betas |
| 32 | FHFA HPI: county annual (`HPI_AT_BDL_county.xlsx`), metro quarterly (`HPI_AT_metro.csv`), state (`HPI_AT_state.csv`) | FHFA | Full history | **R** | `data/raw/fhfa/` | Local house prices, LGD, HELOC demand |
| 33 | IRS SOI county income data (all AGI classes, e.g., `22incyallagi.csv`) | IRS Statistics of Income, county data | Latest tax year (2022 or 2023) | **R** | `data/raw/irs/` | Interest/dividend/capital-gains income for deposit and wealth TAM |
| 34 | National Risk Index county table (`NRI_Table_Counties.csv`) | FEMA | Latest available version | **R+** (Phase 2) | `data/raw/fema/` | Disaster hazard frequencies by type |
| 35 | Unbanked/underbanked rates by state | FDIC National Survey of Unbanked and Underbanked Households (2023) | 2023 | O | `data/raw/fdic/` | Unbanked potential pool |
| 36 | BLS OEWS metro wages (financial occupations) | BLS | Latest | O | `data/raw/bls/` | Regional wage index (else RPP) |

## 8. Lending markets

| # | File | Source | Period | Status | Place at | Used for |
|---|---|---|---|---|---|---|
| 37 | HMDA county aggregates: originated loans (action taken = 1), grouped by county × loan purpose × loan type × lien, with counts and total amounts | CFPB HMDA Data Browser export (or the national snapshot loan-level file if you prefer; the pipeline aggregates either) | 2024 and 2025 | **R** | `data/raw/hmda/` | Mortgage TAM by county, purchase vs refi split |
| 38 | CRA aggregate flat files: small business and small farm loans by county | FFIEC CRA data products | 2024 (and 2023 if available) | **R** | `data/raw/cra/` | Small business and farm TAM |

## 9. Tax and payments

| # | File | Source | Period | Status | Place at | Used for |
|---|---|---|---|---|---|---|
| 39 | State corporate income tax rates and brackets table, plus notes on states taxing banks via franchise/share taxes | Tax Foundation annual table (or state sources) | 2026 | Historical Phase 1 input | `data/raw/tax/` | Superseded for player tax on 2026-12-15 by P75.10.17 (17 §1) |
| 40 | Regulation II interchange fee data (average interchange by network, exempt vs covered) | Federal Reserve Board | 2023 report and latest network table | O | `data/raw/payments/` | Interchange calibration |

## 9a. Backtest and market-share history (added for Phase 3)

| # | File | Source | Period | Status | Place at | Used for |
|---|---|---|---|---|---|---|
| 41 | `FDIC_SOD_2024_branches.csv` and `FDIC_SOD_2025_branches.csv` (plain or zipped, same columns as #1), or the FDIC custom download as supplied: `SOD_CustomDownload_2024_06_30.csv`, `SOD_CustomDownload_2025_06_30.csv` | FDIC Summary of Deposits | June 30, 2024 and 2025 | O | `data/raw/sod/` | Each bank's offices at the start of the AI-bank backtest (`22_calibration_and_validation.md` §3); how far market shares move in a year (§1, "Market shares") |
| 17 | `call-report-data-2024-06.zip` (as #17) | NCUA | June 2024 | O | `data/raw/ncua/` | Credit unions at the start of the backtest |
| 42 | `tom_codes.csv`: columns `TOM_CODE`, `description` | NCUA field-of-membership (type of membership) codes | Current | O | `data/raw/ncua/` | Whether a credit union serves a community or select groups (`14_ai_banks_and_competition.md` §8) |

## 10. Checklist summary

Minimum to start Phase 0: #1–3, #6–9, #11, #13, #17–19, #22–24, #26–33, #37–38.
Add before Phase 1: #39. Before Phase 2: #34. Before Phase 4: #20.
Everything marked O can arrive any time; the pipeline reports which fallbacks it used.

Approximate raw size: call report and Y-9C bulk files are the bulk (several GB unzipped across
19 quarters); everything else is a few hundred MB. Processed shipped assets target ≤ 15 MB
compressed.
