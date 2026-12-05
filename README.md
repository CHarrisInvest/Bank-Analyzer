# BankSift

Bank Investment Tools. Sift through the noise.

A comprehensive bank screening tool with SEC EDGAR data integration. Analyze publicly traded banks using financial metrics, value investing criteria, and custom filters.

## 🚀 Quick Start (Recommended)

**Want the simplest setup? Use GitHub Pages!**

✅ No downloads required
✅ No accounts beyond GitHub
✅ Completely free
✅ Automated daily updates
✅ Live in 5 minutes

👉 **[Follow the GitHub Pages Setup Guide](GITHUB_PAGES_SETUP.md)** 👈

---

## Features

- **Real SEC Filing Data**: Direct integration with SEC EDGAR API for official financial data
- **Automated Metrics**: Calculates Graham Number, ROE, ROTA, P/E, and more
- **Stock Pricing**: Fetches prior close prices from Marketstack API
- **Advanced Filtering**: Screen banks by multiple criteria
- **Historical Tracking**: Store and track metrics over time (backend only)
- **Daily Updates**: Automated daily data refresh via GitHub Actions

## Deposit Market Share Map

`/deposit-market-share` maps the FDIC Summary of Deposits by state, metro area
and county (territories included), ranks banks or holding companies in any
market, and shows any one institution's footprint. Its data lives in
`public/data/sod/` and is built from the FDIC's branch-level SOD download.

**Adding a year** (or refreshing one): run the build script on that year's file,
CSV or zip, then commit `public/data/sod/`:

```bash
npm run sod:data -- path/to/FDIC_SOD_2027_branches.zip
```

The year appears in the map's year menu automatically; the newest year is the
default. The same run writes a branch footprint for every holding company
matched to a BankSift filer: its offices for the bank page's map
(`public/data/sod/<year>/footprints/<CIK>.json`) and, for the newest year,
a summary of every company's figures (`public/data/sod/footprints.json`,
keyed by SEC CIK, with the page's current ticker as a column),
which the bank pages build into their code so the card shows at once. The
card's map opens the deposit map with that company selected. A filer is
matched by name, and only when its SEC deposit total agrees with the FDIC's;
when two companies share a name, the closer total wins. It also writes
`points.json`, every office's position and bank (about 200 KB gzipped), which
the national view uses to draw all branches; each office's details stay in
its state's file under `branches/`, in the same order. Branches are off when
the map opens and come on when an institution is picked (the bank pages' card
opens the map with them on, `branches=on`; a link with institutions
selected always says `branches=on` or `branches=off`, and an older link that
selects institutions without saying opens with them on, as it did when they
were on by default); the national view loads
`points.json` in the background once it has drawn, so they show at once
(not on cellular: see "What loads when").

**Classes, and deposits booked in one office.** `sod:data` also writes
each institution's charter class, asset-size class, specialization group and
de novo flag to `core.json`. The Show menu (`only=`) lists one class and
shades markets by its share; branches can be colored by class (`color=`)
(`src/utils/marketAdjust.js`). Deposits are counted where the FDIC reports
them, so an online, card, brokerage-sweep or trust bank that books deposits
gathered nationally in one office shows them all in that office's county,
metro area and state. Until November 2026 the map had a switch that left such
offices out (`excl=on`); it was removed in favor of showing the data as
reported, and older links with `excl=on` simply ignore it.

**Tools.** The panel's switcher opens two tools. The merger screen
(`tool=merger`) takes the first two institutions on the map and lists every
county, metro area and state where both have offices, with the HHI before
and after and flags against the 2023 Merger Guidelines (above 1,800, up more
than 100) and the traditional bank screen (up more than 200), shading the
map by the change (`src/utils/mergerScreen.js`). It's an indicative screen:
regulators use Federal Reserve banking markets, which the map doesn't. The
radius tool (`tool=radius&at=<state FIPS>_<lat>_<lon>&r=5|10|25`) ranks the
institutions with offices within that many miles of a clicked point; the
click becomes latitude and longitude by a linear fit to the nearest offices
(`src/utils/radius.js`), whose coordinates `sod:data` writes per state to
`offices/<ST>.json` with each office's established year (loaded only by the
tools and a profile's list of offices).

**Keyboard and phones.** The map takes keyboard focus: arrow keys move to the
nearest area in that direction (outlined, with its tooltip, and announced to
screen readers), Enter opens it, Escape goes up, plus and minus zoom.
Phone-sized maps show a state's label wherever it fits at the current zoom.
After a pick on a stacked layout, a "View profile" button over the map leads
down to the profile.

**Sharing and export.** Every setting is in the map's link, so Copy link
shares the view. Download PNG draws the map as shown (shapes, branch dots,
outlines, labels) with a title, legend and source line, at 2x
(`src/components/depositMap/exportImage.js`; the map layers come from
`MapView`'s `toImage`). Print / Save as PDF (and Ctrl/⌘+P) prints a report
of the view: the map and legend, key figures, the ranking's top 25 and
notes (`.dm-print` in `DepositMap.css`). With a tool open, both show its
results instead: the merger screen's markets as its panel lists them (level,
filter and sort), or the radius market's figures and ranking (the PNG the
first 10 rows, the printout the first 40). Wide screens show the three buttons;
narrower ones a single Share & export menu.

**County data by state.** `sod:data` also writes each state's counties on
their own (`<year>/county/<FIPS>.json`) and `sod:geo` their shapes
(`geo/counties/<FIPS>.json`). A state or county view at county level draws
from those first (a few KB instead of about 500 KB); `county.json` and
`counties.json` follow when the view needs every county (the national county
view, search, a selected institution's county list, the merger screen) or
in the background on fast connections.

**What loads when.** The pre-rendered map page carries preload hints for its
code and first data (the year list, state shapes, and the latest year's
`core.json` and `state.json`). After the first view, the page fetches the
rest in the background: `points.json` and the county and metro data and
county shapes (about 900 KB together) only off cellular and at 4G speeds,
and never with Save-Data; otherwise each loads when a view needs it
(`points.json` when branches are turned on). Safari doesn't
report its connection, so on a touch device that doesn't (iPhones, iPads)
that download starts at the first touch, scroll or key press instead of at
once (`prefetchWaitsForUse` in `src/data/depositData.js`). Rebuild the site after
`sod:data` so the bank pages pick up a new summary. Map geometry
(`public/data/sod/geo/`) only needs rebuilding if the county boundaries or the
map layout change: `npm run sod:geo`. Neither command
needs the network or the Census downloads below.

**Census sources.** Both build scripts read two small files committed in
`scripts/data/census/`, converted from official Census Bureau downloads:

| Committed file | Converted from | Official download |
| --- | --- | --- |
| `counties-2023.json` (~815 KB) | 2023 cartographic boundary file, counties, 1:500,000 | https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_500k.zip |
| `cbsa-2023.json` (~90 KB) | OMB's July 2023 core based statistical area delineations | https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/list1_2023.xlsx |

`counties-2023.json` is unprojected TopoJSON of every county and county
equivalent, Connecticut's planning regions and the territories included. The
conversion reads the shapefile with the `shapefile` package, builds the
topology so neighbouring counties share borders, then simplifies those shared
borders once (topology-preserving), weighing each point by the area it covers
on the map as drawn. `cbsa-2023.json` maps each county's FIPS code to its CBSA
code and whether that area is metropolitan or micropolitan (read with
`read-excel-file`). The deposit data uses it to place metro-area counties that
have no bank offices, and warns if the FDIC's metro coding of a county ever
disagrees with it; only metropolitan areas are markets of their own.

To regenerate them (for example after a new Census or OMB release), download
the files above and run:

```bash
npm run sod:census -- path/to/cb_2023_us_county_500k.zip path/to/list1_2023.xlsx
npm run sod:geo
npm run sod:data -- path/to/FDIC_SOD_2026_branches.zip
```

Either download can be given on its own. Don't commit the downloads themselves.

## Bank identifiers

`scripts/data/bank-ids.json` links each BankSift filer, keyed by its SEC CIK
(which never changes; the ticker is a field the daily listing check keeps
current), to the Federal Reserve's RSSD IDs and the FDIC's certificate numbers: the
filer's own RSSD (the key for FR Y-9C), the FDIC holder its deposits are
added up to on the survey date (the deposit map's holding company), the
insured banks under it (RSSD and cert, the keys for Call Reports), its LEI,
how it was linked, a deposit check, and, for a company merged away, the
acquirer and date (and the acquirer's CIK when it is a filer here).
`sod:data` links bank pages to the map by it (the map's `link` column is the
CIK); a filer it doesn't know falls back to matching names and is reported.
Bank pages read `public/data/bank-ids.json` (also by CIK) for the RSSD and
certs and the "Acquired by" part of the page's note.

To rebuild it (after a new FDIC survey, NIC download or SEC quarter):

```bash
npm run bank-ids -- CSV_ATTRIBUTES_ACTIVE.zip CSV_ATTRIBUTES_CLOSED.zip \
  CSV_RELATIONSHIPS.zip CSV_TRANSFORMATIONS.zip FDIC_SOD_2026_branches.zip \
  2026q3.zip 2026q2.zip 2026q1.zip 2025q4.zip
npm run sod:data -- FDIC_SOD_2026_branches.zip
```

The NIC files are the FFIEC National Information Center's bulk data
(attributes of active and closed institutions, relationships,
transformations); the quarterly zips are the SEC financial statement data
sets on the `sec-data` release, read for each filer's EIN. A filer is linked
by its EIN, else by its NIC legal name checked against its deposits;
`scripts/data/bank-ids-overrides.json` takes a hand-checked answer
(`{ "0000012345": { "holder": "h1234567", "note": "…" } }`, by CIK), or
confirms an automatic link after review (`{ "0000012345": { "reviewed": "…" } }`),
which keeps the link and stops listing it. The run lists what needs review
(deposit totals that disagree, a different EIN in NIC); review the diff of
`bank-ids.json` before committing. Don't commit the downloads.

## SEC listing status

Every day the **Update SEC Data** workflow checks which filers SEC still
lists (`scripts/update-sec-status.cjs`; the rules are in
`scripts/lib/sec-tickers.cjs`). It downloads SEC's ticker list
(`company_tickers.json`) and the same list with exchanges
(`company_tickers_exchange.json`), two requests, and for each filer newly off
the list one `data.sec.gov/submissions` request for its Form 25 (delisting)
or Form 15 (deregistration). The record is `public/data/sec-status.json`,
keyed by CIK and kept from run to run:

| Field | Meaning |
| --- | --- |
| `ticker`, `formerTickers` | The ticker SEC lists for the CIK (kept while SEC still lists it, otherwise SEC's common-stock ticker), and the ones it had before |
| `exchange` | Its exchange, from SEC's list |
| `listed` | On SEC's ticker list at the last check |
| `firstSeen`, `firstMissing` | When it was first tracked; when a check first found it missing |
| `lastSeen` | For a filer off the list, the last recorded check that had it (the file is only rewritten when something changes, so this can be some days before `firstMissing`) |
| `form25`, `form15` | The filing dates, when found (filed up to a year before it left the list) |
| `retired`, `retiredReason` | When its page was retired: `delisted` (grace period over) or `no-filings` (it left banks.json) |

The rules:

- **Off the list:** the filer leaves the screener and search the next day.
  Its page stays, with one note that also carries any acquisition from the
  crosswalk: "Acquired by … on …. No longer listed on NASDAQ since … (Form 25
  filed …)."
- **Grace period:** 90 days after `firstMissing` the page is retired: the
  filer leaves `banks.json` (and its statement file goes), and its address
  becomes a small `noindex` page saying what became of it, with a link to the
  acquirer's page when the acquirer is on BankSift. It is not in the sitemap.
  Back on the list within the 90 days, the note goes.
- **Backstop:** a filer whose latest 10-Q or 10-K is more than 240 days old
  still drops out of the quarterly rebuild (`activeFilerThresholdDays` in
  `fetch-sec-fs-datasets.cjs`); the check then retires it at once
  (`no-filings`), with the same kind of page.
- **Exchanges** come from SEC's exchange file, for the ticker the filer is
  addressed by (unchanged when the file is unavailable or lacks it). This
  replaced `update-exchanges.cjs`, which asked `data.sec.gov` for each
  bank's exchange (about 340 requests a day); on the first comparison the
  two agreed for 328 of 329 listed filers, the other a move to TXSE.
- **Ticker changes** carry through to `banks.json` (`formerTickers` too), the
  crosswalk's ticker field and the footprint summary. The old URL redirects
  to the new one (a pre-rendered redirect, and in the app), search finds the
  old ticker, and a watchlist entry moves over. `bank-keywords.json` stays
  keyed by the ticker it was written for; pages look it up by former tickers
  too. A ticker SEC gives to another company goes to that company.
- **Fail-safe:** if the list doesn't download or parse, has fewer than 5,000
  companies, or one run would delist, drop or re-ticker more than 5% of the
  tracked filers (at least 3 are always allowed), nothing is written, the
  step fails and the run goes red (`report-listing`), while other fresh data
  still deploys. If the changes are real (the first run, a wave of mergers
  closing together), re-run the workflow with **accept_status_changes**.
- To see what a run would do without changing anything, run the **Probe SEC
  Access** workflow: its `listing-dry-run` job runs the check with
  `--dry-run` against SEC's real lists, including the exchange changes it
  would make.

## Content pages

The FAQs, metric guides, valuation methods and insights are written in
`src/data/content/*.js`, which `scripts/prerender.mjs` reads for the
pre-rendered pages. `npm run build` and `npm run dev` first run
`scripts/split-content.mjs`, which splits them into one small file per
article plus a light index of names and slugs (`src/data/content/split/`,
generated, not committed), so a page downloads only the article it shows.
Edit the source modules as before; the split follows on the next build.

## Ads

Automatic ads (AdSense Auto ads and Infolinks) are switched off site-wide by
one constant, `AUTO_ADS_ENABLED` in `src/ads/adsense.js`. While it's `false`,
the ad tags in `index.html` (between the `ads:start` / `ads:end` markers) are
stripped from the build, the dev server and every pre-rendered page, and the
app never injects them, so moving between pages never reloads to shed ad
code. To turn them back on, set it to `true` and rebuild: every page except
the bank pages (`isAdFreePath`) then ships with them again. The BankCEO play
page's own banner unit doesn't follow the switch. Consent handling is
unchanged either way.

## Deployment Options

Choose the setup that fits your needs:

### Option 1: GitHub Pages (Recommended ⭐)

**Perfect for:** Simple deployment, no maintenance, zero cost

| Feature | Details |
|---------|---------|
| **Setup Time** | 5 minutes |
| **Cost** | $0/month |
| **Requirements** | GitHub account only |
| **Updates** | Automated daily via GitHub Actions |
| **Hosting** | GitHub Pages (free) |
| **Historical Data** | Limited to file commits |

📖 **[GitHub Pages Setup Guide →](GITHUB_PAGES_SETUP.md)**

### Option 2: Full Backend (Advanced)

**Perfect for:** Historical data analysis, custom features, on-demand updates

| Feature | Details |
|---------|---------|
| **Setup Time** | 1-2 hours |
| **Cost** | $5-12/month |
| **Requirements** | Node.js, PostgreSQL, hosting |
| **Updates** | Daily cron + on-demand API |
| **Hosting** | Heroku, Railway, VPS, etc. |
| **Historical Data** | Full database tracking |

📖 **[Backend Setup Guide →](SETUP_GUIDE.md)** | **[Deployment Guide →](DEPLOYMENT.md)**

---

## Architecture

### GitHub Pages Approach (Simplified)
```
GitHub Actions → Fetch SEC Data → Save JSON → Deploy to Pages
```

### Full Backend Approach (Advanced)
```
SEC EDGAR API → Backend Service → PostgreSQL → REST API → React Frontend
```

---

## Quick Start - Full Backend

> **Note:** For GitHub Pages setup, see [GITHUB_PAGES_SETUP.md](GITHUB_PAGES_SETUP.md)

### Prerequisites
- Node.js 16+
- PostgreSQL 12+
- npm or yarn

### 1. Backend Setup

```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your database credentials and EDGAR User-Agent

# Create database
createdb banksift

# Initialize database schema
npm run db:init

# Start the backend server
npm run dev
```

The backend will start on http://localhost:3001

See `backend/README.md` for detailed backend documentation.

### 2. Frontend Setup

```bash
# Install frontend dependencies
npm install

# Create .env file
cp .env.example .env

# Edit .env to point to your backend
# VITE_API_URL=http://localhost:3001
```

### 3. Start Development Servers

**Terminal 1 - Backend:**
```bash
cd backend
npm run dev
```

**Terminal 2 - Frontend:**
```bash
npm run dev
```

### 4. Initial Data Load

Trigger the initial data refresh:
```bash
curl -X POST http://localhost:3001/api/banks/refresh
```

Wait a few minutes for the data to populate (SEC EDGAR API can be slow).

## Checks

```bash
npm run check          # unit tests + statement invariants
npm test               # unit tests only
```

`npm run check` is what CI runs (`.github/workflows/checks.yml`), and the
update-sec-data workflow runs the invariant half against freshly generated data
before committing it.

Every workflow runs on the Node version in `.nvmrc` (24, supported until
April 2028); change it there to move them all, and use the same version
locally. Dependabot (`.github/dependabot.yml`) opens a monthly pull request
when the GitHub Actions the workflows use (checkout, setup-node, the Pages
actions) have new releases; the Checks workflow runs on it, so merging is the
whole job.

The invariants are properties that are wrong at any count, whatever the
quarter: a blank or mangled row label, a row whose own cells change unit
partway across, a duplicated or out-of-order period column, a subtotal shown
negative over positive components, a balance sheet that does not foot. They are
deliberately not snapshot comparisons — the data changes every quarter, and a
check that fails on ordinary change gets ignored.

For a fuller picture of what the statement tables look like, the same scripts
report without asserting, and can diff against a committed snapshot:

```bash
npm run audit:labels                                       # what every row is called
npm run audit:cells                                        # what every figure reads as
npm run audit:presentation                                 # how the tables hold together
node scripts/audit-labels.mjs --compare tests/label-snapshot.json
node scripts/audit-cells.mjs --compare tests/cell-snapshot.json
```

The compare modes are the ones to use when changing the rules. The label diff
separates labels that got better from labels that got worse, and flags any that
lost a descriptive word. The cell diff reads each formatted figure back to a
number, so a format change that quietly rounds a figure away is separated from
one that only changes how it is punctuated — a distinction comparing the text
cannot make, since every cell's text changes when the format does.

All three replay the same code the tables do, through the same row selection,
so what CI checks is what a reader sees.

## Project Structure

```
Bank-Analyzer/
├── backend/                  # Backend service (Node.js/Express)
│   ├── src/
│   │   ├── api/             # REST API routes & controllers
│   │   ├── services/        # SEC EDGAR client & calculator
│   │   ├── db/              # Database connection & schema
│   │   ├── jobs/            # Cron jobs for data refresh
│   │   └── config/          # Configuration
│   ├── server.js
│   └── package.json
│
├── src/                     # Frontend source code
│   ├── components/          # React components
│   ├── data/
│   │   └── sheets.js        # API client (now calls backend)
│   └── utils/
└── ...
```

## Tech Stack

### Backend
- **Node.js + Express** - REST API server
- **PostgreSQL** - Relational database for financial data
- **SEC EDGAR API** - Official SEC data source
- **node-cron** - Scheduled data refresh
- **axios** - HTTP client for API calls

### Frontend
- React 18
- Vite
- Modern CSS

## Quick Start

### 1. Backend Setup

```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# Set up environment
cp .env.example .env
# Edit .env with your database credentials and contact info

# Create database
createdb banksift

# Initialize database schema
npm run db:init

# Start backend server
npm run dev
```

Backend will start on `http://localhost:3001`

### 2. Frontend Setup

```bash
# In the root directory
npm install

# Copy environment file
cp .env.example .env

# Edit .env to set VITE_API_URL if needed (defaults to http://localhost:3001)

# Start frontend
npm run dev
```

Frontend will start on `http://localhost:5173`

## Initial Data Setup

After starting the backend, trigger an initial data refresh:

```bash
curl -X POST http://localhost:3001/api/banks/refresh
```

This will fetch data from SEC EDGAR for all configured banks. The first run may take 5-10 minutes depending on the number of banks.

## Architecture

### System Architecture
```
┌────────────────┐         ┌──────────────────┐
│   Frontend     │────────▶│  Backend API     │
│   (React/Vite) │         │  (Express.js)    │
└────────────────┘         └────────┬─────────┘
                                     │
                                     ▼
                          ┌──────────────────┐
                          │   PostgreSQL     │
                          │    Database      │
                          └────────┬─────────┘
                                   ▲
                                   │
                          ┌────────┴─────────┐
                          │                  │
                     ┌────▼────┐      ┌─────▼────────┐
                     │  Cron   │      │  Manual API  │
                     │  Job    │      │   Trigger    │
                     └─────────┘      └──────────────┘
```

## Quick Start

### Option 1: Run with Backend (Recommended for Production)

1. **Start PostgreSQL**:
```bash
# Ensure PostgreSQL is running
pg_isready
```

2. **Set up backend**:
```bash
cd backend
cp .env.example .env
# Edit .env with your database credentials
npm install
npm run db:init
npm start
```

3. **Set up frontend environment**:
```bash
cp .env.example .env
# Edit .env and set VITE_API_URL=http://localhost:3001
```

4. **Install and run frontend**:
```bash
npm install
npm run dev
```

5. **Trigger initial data load**:
```bash
curl -X POST http://localhost:3001/api/banks/refresh
```

Wait 2-5 minutes for data to populate from SEC EDGAR.

### Option 2: Google Sheets (Legacy)

If you want to continue using Google Sheets:
1. Keep the old data fetching code
2. Comment out the backend API configuration

## Data Sources & Bank Discovery

### Bank List Generation (SEC EDGAR + SIC)

The bank list is **automatically generated** from SEC EDGAR using SIC (Standard Industrial Classification) codes. This replaces any hardcoded ticker lists.

**SIC Codes for Banks:**
| SIC Code | Description |
|----------|-------------|
| 6021 | National Commercial Banks |
| 6022 | State Commercial Banks |
| 6035 | Savings Institutions, Federally Chartered |
| 6036 | Savings Institutions, Not Federally Chartered |
| 6712 | Bank Holding Companies |

**How it works:**
1. `scripts/discover-banks.cjs` queries SEC EDGAR for all companies with bank SIC codes
2. For each company, it resolves ticker symbols via SEC's ticker-to-CIK mapping
3. Exchange information is determined by checking:
   - NASDAQ Symbol Directory (includes NYSE, NASDAQ, AMEX)
   - OTC Markets Directory (OTCQX, OTCQB, Pink Sheets)
4. Results are saved to `public/data/bank-list.json` and `public/data/bank-list.csv`

**Exchange Assignment Rules:**
1. If ticker is found in NASDAQ directory → use directory's exchange (NYSE/NASDAQ)
2. Else if found in OTC Markets → assign OTC with tier info
3. Else → assign "N/A" (may be delisted or private)

**Running the Discovery:**
```bash
npm run discover-banks  # Generate bank list from SEC EDGAR
npm run fetch-data      # Fetch financial data for discovered banks
npm run refresh-all     # Run both in sequence
```

### Financial Data: SEC EDGAR API
- **Source**: Official SEC EDGAR XBRL API
- **Frequency**: Daily automatic refresh (2 AM UTC)
- **Data**: Balance sheet, income statement, shares outstanding
- **Metrics**: TTM (Trailing Twelve Months) calculations for income-based metrics

### Stock Prices: Marketstack API
- Requires `MARKETSTACK_API_KEY` environment variable
- Fetches prior close prices for Graham Number calculations

### Why Some Banks Show Exchange = "N/A"

Some banks identified via SIC codes may show `Exchange = "N/A"` because:
- The company is **delisted** (no longer publicly traded)
- The ticker is **not found** in exchange directories (data lag)
- The company trades on an **unlisted exchange** not covered by our directories
- The company is **private** (files with SEC but has no public shares)

These entries are included for completeness but may have limited trading data.

## Project Structure

```
Bank-Analyzer/
├── src/                      # Frontend source code
│   ├── components/          # React components
│   ├── data/
│   │   └── sheets.js        # API client (formerly Google Sheets)
│   └── utils/
│       └── csv.js           # Utility functions
├── backend/                 # Backend API (NEW)
│   ├── server.js
│   ├── src/
│   │   ├── api/             # REST API endpoints
│   │   ├── services/        # SEC EDGAR client & calculator
│   │   ├── db/              # Database layer
│   │   ├── jobs/            # Cron jobs
│   │   └── config/          # Configuration
│   └── package.json
├── package.json
└── .env
```

## Quick Start

### Option 1: Backend + Frontend (Recommended for Production)

1. **Set up PostgreSQL database:**
```bash
createdb banksift
```

2. **Backend setup:**
```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your database credentials
npm run db:init  # Initialize database
npm run dev      # Start backend server on port 3001
```

3. **Frontend setup:**
```bash
# In root directory
npm install
cp .env.example .env
# Edit .env to set VITE_API_URL=http://localhost:3001
npm run dev      # Start frontend on port 5173
```

### Option 2: Frontend Only (Legacy Google Sheets Mode)

If you don't want to run the backend:

1. Comment out the backend API call in `src/data/sheets.js`
2. Use the Google Sheets integration (requires published Google Sheet)

## Features

### Current Features
- **Real-time SEC EDGAR Data**: Fetches actual financial data from SEC filings
- **Automated Calculations**: Computes Graham Number, ROE, ROTA, and other metrics
- **Multi-criteria Screening**: Filter by ROE, P/NI, P/TBV, Market Cap, Graham MoS, Exchange
- **Sortable Results**: Click column headers to sort
- **Persistent Storage**: PostgreSQL database with historical data
- **Daily Updates**: Automated cron job refreshes data at 2 AM
- **Professional UI**: Clean, finance-focused interface

### Metrics Calculated
- **Price to Net Income (P/NI)**: Valuation ratio
- **Price to Tangible Book Value (P/TBV)**: Asset-based valuation
- **Return on Equity (ROE)**: Profitability metric
- **Return on Total Assets (ROTA)**: Asset efficiency
- **Graham Number**: Benjamin Graham's intrinsic value formula
- **Graham Margin of Safety**: Difference between intrinsic and market value

## API Endpoints

### GET /api/banks
Returns all banks with latest metrics

### GET /api/banks/:ticker
Returns specific bank data

### GET /api/banks/:ticker/history
Returns historical metrics

### POST /api/banks/refresh
Manually trigger data refresh

## Architecture

```
┌─────────────────┐
│  SEC EDGAR API  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Backend API    │
│  (Node.js)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  PostgreSQL DB  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  React Frontend │
└─────────────────┘
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT

## Support

For issues and questions:
- Backend documentation: See `backend/README.md`
- Open an issue on GitHub
