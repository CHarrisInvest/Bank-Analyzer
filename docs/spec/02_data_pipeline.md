# 02 — Data Pipeline (raw files → game assets)

All inputs are supplied by the user under `data/raw/` (inventory in `REQUIRED_DATA_FILES.md`).
The pipeline in `tools/data-pipeline` is run offline (`pnpm data:build`), writes to
`data/processed/`, emits validation reports, and copies shipped assets to
`apps/web/public/data/<dataVersion>/`. It never downloads anything.

## 1. Outputs

Both the browser and CLI pass the committed release identity to the engine.
Preserve the order of institution IDs, credit unions, county FIPS, office records
and seed columns. Equal lengths do not imply interchangeable rows. See 01 §7.

| Asset | Content | Format |
|---|---|---|
| `geo/counties.topo.json` | County polygons pre-projected to a composite Albers USA layout with insets (AK, HI, PR, GU/MP, AS, VI); two LODs | TopoJSON |
| `geo/geo-index.json` | County list: idx, FIPS, name, state, MSA/CSA, metro/micro flag, centroid (lon/lat + projected x/y), land area, adjacency list, distance-ranked neighbor list (≤ 150 miles) | JSON |
| `geo/msas.json`, `geo/states.json` | MSA/CSA/state definitions with member county indices | JSON |
| `markets/county-features.bin` | Per county: population, households, age bands, income, per-capita income, wealth proxies, business counts by size/sector, GDP by sector group, home values, homeownership, vehicles, broadband, unemployment history, HPI, permits, hazard scores, cost indices | binary SoA + JSON schema |
| `markets/tam-seed.bin` | Per county × product: TAM stock and annual flow at June 2026 (deposits by segment; loans by product; fee-business pools) | binary |
| `institutions/banks.json` | Per bank: internal InstId, fake name, charter class, regulator, HC id, HQ county, established date, flags (CB, mutual, ILC, digital), specialization | JSON |
| `institutions/holding-companies.json` | Per HC: HcId, fake name, type (BHC/FHC/SLHC), listing status, member banks, known nonbank subs (types only) | JSON |
| `institutions/branches.bin` | Per branch: BranchId, InstId, county idx, projected x/y, service type, main-office flag, established year, SOD deposits, adjusted deposits | binary |
| `institutions/seeds.bin` | Per bank: starting balance sheet, income run-rates, revealed parameters, cohort initialization (see `14_ai_banks_and_competition.md` §2) | binary |
| `institutions/credit-unions.json` | Per CU: CuId, fake name, HQ county, branch county list, shares, loans by type, members, growth | JSON |
| `macro/history.bin` | National series (monthly and quarterly) used for calibration and history charts | binary |
| `macro/initial-state.json` | June 2026 values of all macro variables + regime inference | JSON |
| `names/name-bank.json` | Word lists and rules for generating fictional names in game | JSON |
| `manifest.json` | Asset list, byte sizes, hashes, `dataVersion` | JSON |
| `reports/*.html` | Validation reports (joins, outliers, reallocation diagnostics, calibration fit) | HTML (dev only, not shipped) |

## 2. Geography

### 2.1 Counties

- Source: Census cartographic boundary file `cb_2023_us_county_500k` (3,235 county equivalents
  incl. PR, GU, MP, AS, VI). Projection: NAD83 geographic.
- Build steps: read shapefile → project with a composite Albers USA (lower 48 + inset frames for
  AK, HI, PR, and a small "Pacific & Caribbean territories" frame) → quantize → simplify to two
  LODs (desktop ≈ 1.5 MB, mobile ≈ 0.6 MB gzipped) → TopoJSON (shared arcs keep borders crisp).
- Adjacency from shared arcs; centroid via polygon area centroid (largest part for multi-part
  counties); great-circle distances between centroids for neighbor lists.

### 2.2 Join keys

- SOD `STCNTYBR` is not zero-padded (e.g., `6037`). Normalize: `String(STCNTYBR).padStart(5, '0')`.
- Join to shapefile `GEOID`.

### 2.3 Connecticut planning regions

SOD 2026 uses the 2022 CT planning regions (`09110`–`09190`) for almost all branches but still
contains two legacy codes: `09001` (Fairfield, 1 branch) and `09009` (New Haven, 1 branch).
Re-geocode those two branches from `SIMS_LATITUDE/SIMS_LONGITUDE` (populated for every SOD row)
by point-in-polygon against the shapefile. If a future SOD row lacks coordinates, require a
manual entry in `data/raw/overrides/county_remap.csv` and fail the build until it exists. Log
every remap.

General rule for all branches: if a branch's lat/lon falls in a different county than its
`STCNTYBR`, keep `STCNTYBR` (FDIC's assignment) unless the code is not a valid shapefile GEOID.

### 2.4 Territories and freely associated states

| Code(s) | Treatment |
|---|---|
| PR (78 municipios), GU, VI, MP, AS | In shapefile; full counties in game |
| `69010` (MP "Mariana Islands", 1 branch) | Not a shapefile GEOID; re-geocode by lat/lon to the containing MP municipality |
| FM (`64002`, `64005`, `64040`, `64060`), MH (`68190`), PW (`70150`) | Not in shapefile. Create "point markets" with synthetic circular polygons in the Pacific inset; flagged `freelyAssociated`. Playable but with high entry costs and disaster exposure |

Counties with no bank office (47, incl. all of AS) still exist as markets with TAM served by
digital banks, credit unions, and out-of-county banks.

### 2.5 MSAs and CSAs

Use `MSABR`/`CSABR` from SOD for consistency with the existing deposit map, verified against the
OMB 2023 delineation file (`list1_2023.xlsx`). For counties with no bank office, take the MSA
from the delineation file. Metro vs micro from the delineation file. Also store metropolitan
divisions (`DIVISIONB`) for the 11 divided MSAs.

## 3. Institutions and fake names

### 3.1 Bank and HC identity

- Bank key: `CERT` (also keep `RSSDID` for joining call reports, which use RSSD ID as `IDRSSD`).
- HC key: `RSSDHCR` (0 = no HC). Use FFIEC NIC relationships to resolve multi-tier HCs to the
  top-tier HC and to identify FHC status and nonbank subsidiaries.
- Internal IDs: `InstId` and `HcId` assigned by sorting on CERT/RSSD (stable across rebuilds).
  The crosswalk `data/processed/private/id-crosswalk.json` (CERT/RSSD ↔ internal IDs) is
  **never shipped**.

### 3.2 Fake-name crosswalk

The user supplies the existing fake-name file(s) (`data/raw/names/`). Join priority:
1. By CERT (banks) / RSSD (HCs) if present.
2. Else by normalized real name + state (`NAMEFULL`/`NAMEHCR`, uppercase, strip punctuation and
   suffixes like "NATIONAL ASSOCIATION", "N.A.", "INC.", "CORPORATION", "THE").
3. Else fuzzy match (token-set ratio ≥ 0.92) with the candidate list written to
   `reports/name-join-review.html` for manual confirmation via `data/raw/names/overrides.csv`.

Unmatched institutions get generated names (§3.3) and are listed in the report. Build fails if
any real name would be shipped (a test scans shipped assets against the set of real names).

### 3.3 Name generator

Deterministic generator (seeded by internal ID) producing plausible bank, HC, CU, and new-entrant
names from word lists: place-derived stems (fictionalized: never the exact real-name pattern of
the institution at that ID), virtue/landscape words (Granite, Prairie, Harbor, Ridgeline),
structure suffixes (Bank, Bank & Trust, Savings Bank, Bancshares, Financial Corporation,
Bancorp), CU forms (Community Credit Union, Federal Credit Union, Teachers CU, Employees CU).
Collision checks against all real names and against each other.

### 3.4 Institution attributes extracted from SOD

`BKCLASS` (N, NM, SM, SB, SL, OI), `REGAGNT`, `CHARTER`, `SPECGRP`, `CB` (community bank flag),
`HCTMULT`, `DENOVO`, `SIMS_ESTABLISHED_DATE`, `ASSET`, `DEPDOM`, `INSURED`. Mutual status comes
from FDIC institution data or NIC (`MUTUAL` / ownership type); mutual savings banks cannot be
acquired except through conversion events (see `16_mergers_and_acquisitions.md` §10).

## 4. Deposit TAM construction and reallocation

Problem: SOD books deposits at the office that "holds" the account, so internet banks, card
banks, industrial loan companies, custodial/trust banks, brokerage sweep banks, and money-center
corporate deposits pile into a handful of counties (New York County holds 10% of U.S. deposits,
Salt Lake 6.2%, Lincoln SD 3.4%, New Castle DE 2.5%, Denton TX 1.4%). The game needs a deposit
TAM per county that is proportional to the people and businesses actually there, while keeping
total deposits and each bank's total deposits unchanged.

### 4.1 Deposit potential per county

```
P_c = a1 * PersonalIncome_c
    + a2 * (InterestIncome_c + DividendIncome_c)        # IRS SOI, wealth/deposit proxy
    + a3 * BusinessPayroll_c                             # CBP annual payroll
    + a4 * Establishments_c(weighted by size class)
```

Fit `a1..a4` by robust regression (Huber) of observed county deposits on these features **using
only counties whose deposits are dominated by branch-retail institutions** (exclude any county
where >25% of deposits sit in institutions flagged in §4.2). Store P_c and the fitted model.

### 4.2 Classify each institution's deposit model

Rules (in order; each overridable in `data/raw/overrides/deposit_models.csv`):

| Class | Rule |
|---|---|
| `custodial_trust` | ≤ 5 offices and deposits ≥ $20B and SPECGRP ∈ {1, 9} or trust-bank flag from NIC |
| `brokerage_sweep` | Top-tier HC is a broker-dealer/wealth firm (NIC entity type or HC name keywords at build time) and ≤ 5 offices |
| `card_bank` | SPECGRP = 3 (credit-card specialist) |
| `ilc_or_captive` | Industrial bank or captive finance owner (NIC), typically UT/NV, ≤ 3 offices |
| `digital_national` | Deposits per office ≥ $2B and ≤ 10 offices, or ≥ 60% of offices are BRSERTYP 13 (cyber) |
| `money_center_wholesale` | Total deposits ≥ $250B (corporate and institutional balances booked at HQ) |
| `branch_retail` | Everything else |

### 4.3 Split each branch's deposits into local and relocatable

For `branch_retail`:
```
cap_b = max( Q99(deposits per non-main full-service office in counties of same size tier),
             share_b * P_c * k_local )     # share_b = branch's share of offices in county
local_b = min(deposits_b, cap_b)
reloc_b = deposits_b - local_b              # nonzero mostly at HQ/main offices
```
Size tiers by county population: <25k, 25–100k, 100–500k, 500k–2M, >2M. `k_local` default 1.5.

For `money_center_wholesale`: local portion = branch-level cap as above; relocatable remainder
is tagged `corporate_institutional`.

For `digital_national`, `card_bank`, `ilc_or_captive`, `brokerage_sweep`, `custodial_trust`:
`local_b = min(deposits_b, 0.02 * P_c)`; the remainder is relocatable and tagged by class.

### 4.4 Reallocate relocatable deposits (bank totals preserved)

| Tag | Spread over | Weight |
|---|---|---|
| Regional `branch_retail` HQ excess | The bank's own branch counties | `branches_bc * P_c` |
| `corporate_institutional` | Counties in the bank's footprint states; national if footprint ≥ 25 states | County GDP share |
| `digital_national`, `card_bank`, `ilc_or_captive` | All counties | `P_c * digital_adoption_c` (broadband %, age < 55 share, income) |
| `brokerage_sweep`, `custodial_trust` | All counties | `(Dividend + CapitalGains income)_c` (IRS SOI) |

Deposits reallocated to counties with no branch of that bank are stored as that bank's
**virtual deposits** in the county (channel = digital/corporate/custodial). They compete in the
county via digital/corporate attraction, not branch presence.

### 4.5 Credit unions

NCUA 5300 gives each CU's total shares and deposits; the NCUA branch file gives addresses.
Geocode branches to counties (by ZIP→county crosswalk, `data/raw/geo/zip_county_crosswalk.csv`).
Allocate a CU's shares across its branch counties by `branches_cu,c * P_c`; main-office county
gets a 1.5× weight. Result: county CU deposits.

### 4.6 Unbanked potential

`Unbanked_c = households_c * unbanked_rate_state * avg_potential_balance` (state rates from the
FDIC household survey; default potential $1,200). Kept as a separate small pool reachable only
by low-fee/second-chance accounts and community-development strategies.

### 4.7 County deposit TAM

```
TAM_deposits_c = Σ_bank (local + reallocated)_bank,c + CU_c + Unbanked_c
```
Split into segments (consumer transaction, consumer savings/MMDA, consumer time, small business,
commercial, public funds, high-balance wealth) using national call report RC-E proportions
adjusted by county features (business payroll share, age 65+ share for time deposits, wealth
proxies for high-balance). Store both **as-reported** (SOD) and **adjusted** views; the game uses
adjusted, the Market Share screen can show either.

### 4.8 Validation (report + build gates)

- Conservation: Σ adjusted = Σ SOD (per bank and national), tolerance $1.
- Outliers: after adjustment, deposits per capita max/median ≤ 10× except counties in an
  allow-list (very high-wealth counties); report top 50 before/after.
- Correlation of adjusted county deposits with P_c ≥ 0.95 (log-log).
- Manual review table for the 25 largest reallocations.

## 5. Loan and fee-business TAM seeds

Initial stocks and annual flows per county (methods in `05_markets_and_geography.md` §3):

| Product family | Source |
|---|---|
| Mortgage (purchase, refi, HELOC/home equity) | HMDA county aggregates (originations count, amount, by purpose and loan type) |
| Small business, small farm | FFIEC CRA aggregate data by county |
| C&I, CRE, multifamily, construction | Allocate national call report totals by county GDP by sector, CBP establishments/payroll, building permits |
| Agricultural | CRA small farm + BEA farm income |
| Auto, card, personal | Allocate national totals by households, income, vehicles per household |
| Wealth/trust/brokerage AUM pools | IRS SOI dividends, capital gains, retirement distributions; population 65+ |
| Insurance premiums pool | Households, home values, establishments |
| Treasury management, merchant acquiring | CBP establishments by size; retail & food-service establishments |

National totals come from aggregating the June 2026 call reports (all banks) plus non-bank
shares from config (`appendix_B_parameter_tables.md` §7).

## 6. AI bank seeding extraction

From call reports (RC, RC-B, RC-C, RC-E, RC-K, RC-L, RC-M, RC-N, RC-O, RC-R, RI, RI-B, RI-E) and
Y-9C (HC, HI, HC-R, HI-B) for 2021Q4–2026Q2, compute per bank and per HC the starting balance
sheet and the revealed parameters described in `14_ai_banks_and_competition.md` §2. Outputs go
to `institutions/seeds.bin`. Banks lacking history (new since 2024) use peer anchoring.

Call report field mapping lives in `tools/data-pipeline/mappings/call-report-mdrm.json` (MDRM
codes per line item; RCON vs RCFD selection rule: use RCFD when present (FFIEC 031 filers),
else RCON).

## 7. County features

Join to county index: BEA CAINC1/CAINC4 (income, population, dividends/interest/rent),
CAGDP (GDP by industry), Census population estimates (2020–2025 + components), ACS 5-year
(households, income, age, tenure, home value, vehicles, broadband), CBP (establishments,
employment, payroll by NAICS and size), BLS LAUS (unemployment history), FHFA HPI (county annual,
MSA quarterly), BPS (permits), IRS SOI (income composition), FEMA National Risk Index (hazard
scores by type), BEA regional price parities (cost index). Missing values: impute from MSA, then
state, then national, flagging imputed fields.

## 8. Build gates

The build fails if: any shipped real name; any county in SOD unmatched after remaps; deposit
conservation fails; any bank seed fails balance-sheet tie-out by > $1K; any required raw file is
missing (with a list of what is missing).
