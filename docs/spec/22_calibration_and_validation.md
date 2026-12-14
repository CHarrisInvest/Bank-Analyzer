# 22 — Calibration and Validation

Realism is measured, not asserted. Calibration runs headless (`pnpm sim:calibrate`) and
produces an HTML report with pass/fail against targets.

## 1. Calibration layers

| Layer | What is tuned | Targets / data |
|---|---|---|
| Macro | Regime transitions, shock frequencies/severities, variable dynamics | Post-1985 moments: recession frequency and duration, unemployment peak changes, inflation persistence, curve slope distribution, equity drawdowns, HPI/CRE drawdown distribution; severe scenario shape vs the Fed's 2026 severely adverse (UR → ~10%, HPI −30%, CRE −39%) |
| Regional | County betas and sector exposures | County unemployment, income, HPI history (LAUS, BEA, FHFA) |
| Credit | PD/LGD intercepts and sensitivities by product and tier | FRED charge-off and delinquency rates by loan type (all banks, 1990–2026), peak-cycle loss rates, tier multipliers from consumer credit studies; seasoning curves |
| Deposits | Betas, mix shift, attrition | 2022–2023 hike cycle and 2024–2025 cut cycle (call report cost of deposits vs fed funds); FDIC national deposit rates history |
| Market shares | Logit coefficients, partial adjustment | Year-over-year SOD share changes distribution (stability), branch-share vs deposit-share relationship |
| Fees | Interchange, service charges, mortgage banking, fiduciary | Call report RI/RI-E ratios by size class; Fed interchange report |
| Costs | Efficiency by size, staffing ratios | Call report noninterest expense components by size class; FTE/assets |
| AI agents | Continuation behavior, reaction speeds | Backtest (§3) |
| Industry outcomes | Failure rates, M&A rates, de novo rates | 2024–2026 actuals (2, 2, 6 failures), historical crisis peaks, ~150+ deals/year, de novo counts |
| Valuation | Multiples, betas | Bank index history; P/TBV vs ROTCE regression from seeded public banks (if market data supplied) |

## 2. Industry targets at start (sanity checks after initialization)

| Metric | Target (Q2 2026 actual) | Tolerance |
|---|---|---|
| Number of insured institutions | 4,238 (QBP) / 4,249 (SOD file) | Exact to data |
| Industry NIM | 3.32% | ±10 bps |
| Community bank NIM | 3.81% | ±15 bps |
| Industry ROA (annualized) | 1.37% | ±10 bps (core) |
| Problem banks (composite 4–5) | 47 | ±15 |
| Credit union shares & deposits | $2.13T | ±1% |

## 3. AI backtest

1. Initialize all banks from 2024Q2 data.
2. Drive the macro with actual 2024Q3–2026Q2 history (test harness override; never in the game).
   The harness has no counties' economies for 2024, so every county market grows at the
   nation's pace over those months: deposits as banks' deposits grew, lending as disposable
   income did.
3. Run with continuation priors, no player. A prior that the filings as of 2024Q2 cannot show
   (how far a bank follows rate cuts) is derived from one they can, not left at zero.
4. Compare to reported 2026Q2 per bank: core NIM ±15 bps, efficiency ±4 pts, loan growth ±4 pts,
   deposit growth ±4 pts, NCO rate ±15 bps, leverage ±50 bps.
   The replay uses the simulated book basis of 14 §2.1. The filed side estimates
   average earning assets as reported average assets × closing earning assets /
   closing assets. It weights reported product loss rates by ending loan balances.
   The final book's run-rate yield diagnostic is separate from realized annual NIM.
   The operations comparison uses 13 §8. See 20 §2.1 for the player's management basis.
5. Pass (restated by the owner on 2026-12-05; it was ≥ 80% of banks by count and ≥ 90% by assets
   in band): on every figure of step 4 the median bank's gap is inside the band, and at least as
   many banks are inside it as a no-change forecast would put there (each bank's ratios as they
   were in 2024Q2, every bank growing at the median bank's actual pace), a share within one
   percentage point of the yardstick's counting as level with it (the owner, 2026-12-06: the
   rule cannot tell a smaller difference from chance); and the aggregates
   (assets, loans, deposits, equity, net interest income) are within ±5% of actual. Banks moved
   by more than the bands in two years, so the share in band is judged against that yardstick,
   not against a fixed share. Banks that took over another institution in between, or did not
   file in both quarters, are left out.
6. Iterate normalization/peer anchoring for failures; widen tolerance for proxy-flagged
   parameters.

### 3.1 The beta backtest (Phase 5)

As built (Phase 5 stage 3; the owner's rule of 2026-12-07): the banks as the game starts with
them are played through the rates as they went from January 2022 to December 2025, the rest
of the economy held still. It passes when the middle bank's beta on interest-bearing deposits
is within 0.05 of the filings' middle bank's, in the increases (2022Q1 to 2023Q4) and in the
cuts (2024Q3 to 2025Q4); each kind of account within 0.10; checking that pays nothing loses 3%
to 6% of its share of deposits for each point the policy rate rose; and a bank of the player's
that prices at its market comes out within 0.10 of the middle bank on all its interest-bearing
deposits. `pnpm sim:calibrate --layer deposits --markets`; the bands are
`industry/deposit-backtest.json`. See `24_design_decisions_and_realism_notes.md`, "Phase 5 stage 3".

### 3.2 Deposit volume (P75.5)

Keep §3.1 and the historical agents replay as independent gates. The additional
quote, installed-book and accrued-cost changes use actual quarterly mix and
are diagnostics. Compare the same field at fixed presence and supply, then
pair seeds H2-A and H2-B on invented rural, suburban and dense footprints.
Check −50, 0, +25, +50, +100 bp and a +225 stress, two years at the offset and
one at the median. Report both gross and net changes, tenure and channels,
repricing, runoff, cost, deployment, capital and survival. Enforce increasing
acquisition at fixed supply, diminishing distribution returns at high demand,
ledger and county ties, and funding consequences. Growth controls may flatten
or reverse the stock ranking. Dollar results are evidence, not target bands.
See the simulation command in `denovo/README.md` and the stage log.

#### H2 paired experiment, 2026-12-14

Run `pnpm --filter @denovo/sim exec tsx bin/deposit-volume.ts` from `denovo/`.
The bank starts at $30M before $1.5M of pre-opening costs. Freeze hiring
after the opening team, set marketing to zero, hold technology and fees
manual, and use one full branch. Within each seed and county all offers face
the same initial rivals and market stocks. Rural Larch, suburban Fir and
dense Maple replicate each type-11 bank office 1, 4 and 10 times respectively,
splitting its original balances. The other offices, two credit unions and
national pools stay in place. The labels describe invented footprints. The
markets differ in size, mix and competitor identities, so compare offsets
**within** each market. H2-A and H2-B are paired illustrations, not a fit.

First use the same month-one field for a fully perceived offer relative to
the local household certificate rate, with no starting balances or other
advantages. Mean new money in thousands of dollars, Stage 4 → Stage 5. One step
above the policy middle is a percentile choice, distinct from these gaps.

| County | −50 bp | Market | +25 | +50 | +100 | +225 |
|---|---:|---:|---:|---:|---:|---:|
| Rural | 91 | 326 | 595 | 1,031 → 1,005 | 2,392 → 1,569 | 4,396 → 2,333 |
| Suburban | 224 | 810 | 1,488 | 2,612 → 2,173 | 6,317 → 3,033 | 12,382 → 4,493 |
| Dense | 102 | 378 | 715 | 1,319 → 1,076 | 3,850 → 1,563 | 11,395 → 2,486 |

The controlled standing test has ten competing office equivalents, $150M
of branch certificates in $1.5B, a 75 bp dispersion floor and a single
counter. A new entrant has $13.64M of standing and $15M of CD allowance.
At three dispersions, e⁶ (403.43) becomes an effective 8.59 times standing.
For established balances of $50M and $100M the extra pull at +100 bp was
$669.60M and $1,339.19M. It becomes $71.98M and $82.38M. Pull is a weight
divided by all competing weights before any dollars are won.

Next vary the Policy offset to the previous provider median for two years.
Keep term adjustments, survey lags, ordinary growth controls and endogenous
feedback. Widen the player funding band to 0–200% in these fixtures. The
24-month average checking quote in Fir spans 99 to 199 bp at 0 to +100.
Return every bank to zero offset for year three. The same harness on
`275ae0b6` repeated the original 36 paired paths. To isolate conversion, also
run on Stage 5 with just the positive price transformation omitted.

Means in $M except bp and percentages. The first three balances are Stage 4,
settlement and eligibility corrections alone, and full Stage 5 at month 24.
Share covers only funds in county clearing. Brokered funding is outside
this denominator and the local segment totals. The rural H2-A +225 reset
ends with $2,000 brokered ($1,000 in Stage 4), included in the book. CDs are the time product group. Wins and net
interest expense on deposits are cumulative. Cost uses 20 §2.2. No case
closed or released an allowance in 36 months. First two years’ tax was zero,
so pretax equals NI. The last two columns show month 36 and year-three gross
withdrawals plus nonrenewals. Broken principal is reported separately since
some is redeposited.

| County | bp | Old | Fixes | New | Share % | CDs | Wins | Expense | Cost % | Cash | Securities | Loans | NI | Leverage % | Reset | Runoff |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Rural | -50 | 11.32 | 11.32 | 11.32 | 0.79 | 0.13 | 13.69 | 0.08 | 0.69 | 0.34 | 25.27 | 18.04 | -3.04 | 57.94 | 20.20 | 2.11 |
| Rural | 0 | 16.89 | 16.90 | 16.90 | 1.19 | 0.38 | 19.28 | 0.20 | 1.12 | 0.51 | 25.33 | 18.43 | -2.97 | 57.48 | 25.37 | 3.06 |
| Rural | 25 | 20.41 | 20.42 | 20.42 | 1.43 | 0.69 | 23.43 | 0.29 | 1.36 | 1.20 | 25.37 | 18.72 | -2.95 | 56.45 | 28.26 | 3.99 |
| Rural | 50 | 24.88 | 24.89 | 24.89 | 1.75 | 1.27 | 28.85 | 0.41 | 1.62 | 3.74 | 27.18 | 18.87 | -2.96 | 51.56 | 31.72 | 5.29 |
| Rural | 100 | 38.60 | 38.64 | 38.26 | 2.68 | 4.44 | 45.31 | 0.85 | 2.18 | 5.10 | 38.78 | 19.12 | -3.01 | 40.93 | 40.78 | 10.31 |
| Rural | 225 | 63.46 | 63.43 | 63.41 | 4.44 | 24.57 | 72.06 | 2.67 | 3.56 | 5.95 | 61.20 | 19.99 | -3.76 | 28.04 | 52.12 | 27.73 |
| Suburban | -50 | 23.15 | 23.16 | 23.16 | 0.57 | 2.19 | 28.85 | 0.24 | 0.94 | 0.70 | 25.67 | 27.77 | -2.66 | 48.71 | 44.16 | 5.03 |
| Suburban | 0 | 41.70 | 41.75 | 41.75 | 1.03 | 8.92 | 48.62 | 0.73 | 1.67 | 5.33 | 33.67 | 28.08 | -2.59 | 39.15 | 60.39 | 9.26 |
| Suburban | 25 | 59.01 | 59.17 | 59.17 | 1.46 | 18.82 | 67.26 | 1.28 | 2.11 | 6.80 | 48.77 | 28.74 | -2.63 | 31.28 | 72.89 | 15.16 |
| Suburban | 50 | 79.14 | 79.13 | 79.13 | 1.95 | 33.09 | 89.35 | 2.20 | 2.57 | 6.03 | 68.30 | 29.61 | -2.85 | 24.61 | 85.87 | 24.21 |
| Suburban | 100 | 79.98 | 79.95 | 79.64 | 1.96 | 36.31 | 88.51 | 3.02 | 3.15 | 5.39 | 68.43 | 30.14 | -3.33 | 23.97 | 85.85 | 27.97 |
| Suburban | 225 | 79.78 | 79.78 | 80.55 | 1.98 | 39.55 | 89.77 | 4.26 | 4.22 | 5.31 | 67.53 | 30.93 | -4.41 | 22.95 | 89.23 | 30.78 |
| Dense | -50 | 22.99 | 22.99 | 22.99 | 0.58 | 0.15 | 28.46 | 0.19 | 0.74 | 0.69 | 25.79 | 27.83 | -2.61 | 48.65 | 39.56 | 4.49 |
| Dense | 0 | 35.28 | 35.28 | 35.28 | 0.89 | 0.35 | 40.39 | 0.41 | 1.11 | 4.26 | 28.43 | 28.09 | -2.43 | 43.38 | 48.44 | 6.35 |
| Dense | 25 | 42.44 | 42.45 | 42.45 | 1.07 | 0.57 | 48.88 | 0.58 | 1.30 | 5.30 | 34.47 | 28.17 | -2.39 | 38.97 | 54.57 | 8.11 |
| Dense | 50 | 51.15 | 51.17 | 51.17 | 1.29 | 0.95 | 59.49 | 0.81 | 1.50 | 6.18 | 42.12 | 28.33 | -2.37 | 34.67 | 61.84 | 10.37 |
| Dense | 100 | 75.60 | 75.63 | 72.33 | 1.82 | 2.74 | 85.68 | 1.45 | 1.92 | 7.54 | 60.56 | 29.55 | -2.38 | 27.30 | 80.06 | 16.71 |
| Dense | 225 | 76.91 | 76.91 | 77.10 | 1.94 | 19.46 | 90.60 | 3.02 | 3.15 | 5.06 | 65.81 | 30.56 | -3.32 | 24.57 | 76.08 | 28.87 |

In Fir the growth hold bound for 4 and 7 months at +50, 17 each at +100
and 20 at +225. Rate caps never bound. At +100 the time product fell from
$44.55M to $36.31M ($43.62M with settlement changes alone). The household
time **segment** ended at $34.18M. Other segments also own CDs. The $37.89M
of additional total deposits over market supported $2.06M more loans and
$34.76M more securities. At +225 a smaller rate-driven pull can leave room
for more term deposits when different segments compete for the same growth
room. The $0.77M increase over the settlement-only path is intentional feedback.

At +100 all $36.28M due in the first two years in Fir renewed. After repricing,
$19.36M of $38.02M renewed. Rate money fell from $37.05M to $19.55M, while
$33.42M of gross inflow helped maintain a $25.46M advantage over the paired
month-36 median case. The analogous residuals were $15.41M rural and $31.62M
dense. These are balance differences after new sales, maturities and
migration into relationships. Individual depositor cohorts are unobserved.

Vary one intervention in Fir from +50. Retain normal approval, hiring,
service and cost feedback. Manual holds the opening rates. Delegated uses
the house rule. Their realized offers differ from Policy.

| Intervention | Staff at 24 | Mean interest checking quote, bp | Deposits $M, old → new | NI $M, new |
|---|---:|---:|---:|---:|
| Control | 9.88 | 149 | 79.14 → 79.13 | −2.85 |
| Lean branch | 9.58 | 149 | 87.51 → 86.33 | −2.76 |
| Lift hiring freeze | 12.43 | 149 | 89.73 → 88.48 | −3.07 |
| Premium digital | 9.43 | 149 | 91.94 → 90.63 | −3.29 |
| $2,000 monthly checking search | 9.88 | 149 | 90.90 → 89.66 | −2.84 |
| Second full branch | 9.88 | 149 | 104.58 → 104.52 | −3.21 |
| Manual | 9.88 | 100 | 49.23 → 49.28 | −2.69 |
| Delegated | 9.88 | 61 | 26.14 → 26.16 | −2.64 |

Lean reduced household satisfaction from 59.5 to 58.1 yet avoided the
control’s growth holds. This is a policy comparison with feedback, insufficient
to fit a conversion rate per employee. In a separate simultaneous clearing,
only the channel rival raised its premium 50 bp. That raised switching
from $15.70M to $16.85M. The player won $3.14M instead of $2.95M despite
its share of mobile funds falling from 18.81% to 18.63%. Keep the existing
pool and service rules. Validate elasticities later with observed flows.

## 4. Forward stability tests (no player, game macro)

- 30 seeds × 20 years. Distribution checks: industry NIM range plausible (2.5–4.2%), ROA
  (−0.5% in crises to 1.5%), failure counts by regime, consolidation rate (institution count
  declines ~3–4%/yr in normal times, offset partly by de novos), market concentration drifts
  gradually, no runaway deposit wars (rate dispersion bounded), credit cycles visible and
  correlated across products and regions.
- Severe-scenario test: force a severe recession at year 3; check peak NCO rates by product
  are within historical crisis ranges, failures concentrate in high-CRE/high-uninsured/
  high-duration banks, and the 2023-style archetype (long-duration securities + uninsured
  deposits + rate shock) can fail.

### 4.1 Profitability panel, 2026-12-14 (P75.6)

Reproduce with the failures layer in the workspace README, with markets,
three seeds and 20 years. Same FAILURES-1 through -3, inert player, every
bank, invariant and existing gate on both versions. First decade is the
usual 30 observations. The original 7.8.8 observations are historical.
The pre-change replication here is at `7d42b02a`. Compare July–June
operating years, each a ratio of sums. Average annual ratios only to
describe a set of years. Dollar components use 20 §3.1. Sizes here follow
the opening group, so migration does not change membership. The peer
quartiles of individual banks instead follow current size.

| Seed | First decade ROA | Second decade ROA before → after | Second decade NIM | Years above 1.5% after |
|---|---:|---:|---:|---|
| 1 | 1.415% | 1.53 → 1.528% | 3.851% | 3, 6, 9, 10, 11, 14, 16–20 |
| 2 | 1.332% | 1.25 → 1.244% | 3.220% | None |
| 3 | 1.310% | 1.45 → 1.438% | 3.407% | 5, 14, 17–20 |

Before figures average the printed annual percentages. The earlier 1.41%
second-decade mean reproduces to two decimals before the correction and
becomes 1.40%. Both first decades have five high years (peak 1.63%) and
53 failures. The second has twelve high years in each version and 24 → 25
failures. Closures shifted in years 12–13 and 16–17 on seed 2 and 17–19 on
seed 3. Across all 60 corrected years margin spans 2.87–3.91%, ROA
0.76–1.68%. No industry margin misses. All 17 high years are outside a
current recession, including aftermath. Quiet years average 1.3 failures
across 31 observations. The frequency and size-efficiency gates pass.
These diagnostics do not substitute for Stage 10's 30 seeds.

| Years | NIM | NII/assets | RI 5/assets | Costs/assets | Provision/assets | Tax/assets | ROA |
|---|---:|---:|---:|---:|---:|---:|---:|
| High (17) | 3.740% | 3.614% | 1.428% | 2.717% | 0.307% | 0.431% | 1.587% |
| Remaining (43) | 3.408% | 3.244% | 1.416% | 2.589% | 0.422% | 0.353% | 1.295% |
| Recession (14) | 3.479% | 3.317% | 1.408% | 2.648% | 0.584% | 0.319% | 1.174% |
| Other (46) | 3.509% | 3.358% | 1.423% | 2.618% | 0.330% | 0.392% | 1.440% |

The first split shows 37 bp more NII/assets and 11.5 bp less provision,
partly offset by **higher** costs and taxes. The second shows why high
margin alone cannot diagnose the cycle. Run credit attribution separately.
In seed 1 year 6 the opening groups under $100M, $300M–$1B and $250B+
earn 4.24/1.41%, 4.43/1.86% and 3.53/1.53% NIM/ROA respectively, up
from 3.79/0.98%, 3.93/1.40% and 3.02/1.28%. Group results are informative,
not the national band test. Aggregate leverage ends years 20 at 10.55%,
10.32% and 10.61%. Seed 1 year 9 retains $305.85B of $645.31B after
dividends. Payout and growth reactions depend on each bank's capital plan.
Closures and acquired balances also change the population.

**Seed 1 versus its first year.** Policy averages 3.78%, 3.36% and 2.13%
in years 1, 6 and 9. Security yield moves 3.37 → 4.35 → 4.14% on
23.0 → 27.4 → 32.1% of earning assets. Maturities of $0.84T, $0.84T
and $1.18T on mean securities of $5.77T, $8.49T and $12.16T leave old
coupons in place. Purchases follow the seeded maturity mix at Treasury
yields plus spread. Loan cohorts reset and turn over separately. Borrowing
falls from 6.14% to 3.18% of earning assets by year 9. Deposit cost falls
from 1.74% to 0.91% as offers adjust and term balances roll.

- Year 6 gains 48.9 bp of margin, 0.3 from mix and 48.6 from rates,
  including 26.6 from securities. Efficiency is 53.70% vs 54.71%.
- Year 9 gains 38.0 bp, −4.3 mix and +42.2 rates. Loan, security, cash
  and other yield effects are −36.0, +24.7, −16.1 and −6.0 bp. Time,
  other paying deposits and borrowings add 19.5, 52.2 and 3.9 bp.
  Yield on all earning assets falls from 5.125 to 4.646%, while expense
  on that base falls from 1.771 to 0.912%. Provision/assets falls from
  0.341 to 0.193%. Efficiency is 54.27%.
- Year 16 still gains 49.8 bp, 4.6 mix and 45.2 rates. A high spread
  persists beyond a single repricing interval. The 14 §4.1 floor defect
  explains little of it. No evidence here justifies targeting median
  earnings, raising operating costs or fitting a new deposit beta.

**Bases for the comparison.** The seeded industry reports 3.23% NIM.
The historical “3.0% as filed” is an approximate reference, not year
one of the forward game or the 3.32% published target. The startup
report flags community NIM 3.66% vs 3.81% and core ROA 1.27% vs 1.37%
at full precision. The held first simulated quarter with unchanged
rates gives 3.26% overall, 3.74% community and 1.28% ROA, all in band.
The forced severe calibration closes 9/79/101/24 banks by year. Worst
year 2.38%, peak annualized quarterly net charge-offs 3.16%. These
are separate from the stochastic years above.

**Independent check on the explanation.** The agents replay compares
3,973 banks. Annual book NIM 3.33% vs 3.17% filed reflects income 5.15%
vs 5.31% and expense 1.82% vs 2.14% of earning assets. Community median
gaps are −14/−27 bp, larger banks −17/−18. Ending run-rate margin is
3.48% vs 3.14%, with deposits costing 1.67% vs 1.81% and borrowed money
5.4% vs 6.9% of earning assets at 4.33% vs 4.81%. Further validation
should distinguish funding volumes from their prices. The replay fixes
cost rates, excludes takeovers, has different growth controls and lacks
the full history of local economies. Its NIM coverage 31.6% vs unchanged
15.8% and leverage 37.8% vs 38.6% pass §3, the latter by the one-point
rule. Neither demonstrates precision for valuing an individual bank.

## 5. Player-path tests (scripted strategies)

Scripted bots play standard strategies for 10 years over multiple seeds and must land in
plausible ranges (and be distinguishable):
- Conservative consumer de novo → profitable by month 18–36, ROA 0.6–1.1% by year 5.
- Aggressive rate-buyer commercial → faster growth, higher failure probability in downturns.
- Mortgage banker without staffing discipline → losses in rate spikes.
- Serial acquirer → TBV dilution and integration risk visible; outperforms only with good
  execution.
- Failed-bank buyer in a crisis → bargain gains and franchise growth.
Results also guard against dominant strategies (no strategy should beat all others across
all macro paths).

### 5.1 Matched earnings, P75.6

Run the operations strategies command in the workspace README on the
committed data. Same DE-NOVO seed, Balanced, San Benito, $30M capital,
$1.5M opening costs. Consumer is the control. Conservative changes only
lending appetite. Growth orders the 7.11.4 offices after months 36 and 60.
Commercial changes founding model. Above and Manual repeat the P75.5
policies. Follow actual regulation and the endogenous county responses.
Operating year five is months 49–60, not the December observation half
a year earlier. Six scenarios, no changes to coefficients or bands.

| Path | First positive quarter ending month | NI at 34–36 | Y5 ROA | Y10 NIM / ROA / ROE | Y10 book efficiency |
|---|---:|---:|---:|---|---:|
| Consumer | 21 | $85,998 | 1.203% | 3.399 / 0.795 / 7.74% | 64.88% |
| Conservative | 21 | $40,389 | 1.173% | 3.219 / 0.779 / 6.70% | 67.90% |
| Growth | 21 | $85,998 | 0.705% | 3.201 / 0.619 / 11.40% | 65.82% |
| Commercial | 27 | −$164,350 | 1.556% | 3.216 / 0.777 / 6.87% | 65.87% |
| Above | 21 | $79,380 | 0.869% | 2.391 / 0.336 / 7.82% | 74.78% |
| Manual | 21 | $101,823 | 0.475% | 1.753 / −0.268 / −7.68% | 107.78% |

Only positive **default** NI in the quarter to 36 is held. Its first
profit was intermittent (−$60,320 at 33). That quarter at 36 made
$93,341.69 pretax before any release. Year four NI $1,734,987 includes
$912,679.66 at 45, leaving $822,307 excluding the switch. Commercial's
$1,029,422 release at 60 lifts fifth-year ROA from 0.678%. Above releases
$930,538 at 45. Manual releases $971,682 at 42 and restores $3,528,189
at 93. Its ten-year current tax is $1.370M, net deferred expense zero.
Compare pretax across these paths, retaining intervening tax expense
and separate OCI and capital treatment in the books.

| Path | Assets | Deposits | Loans | Cash | Securities | CET1 | Leverage | CET1 / total risk ratios | Months held |
|---|---:|---:|---:|---:|---:|---:|---:|---|---:|
| Consumer | 386.10 | 346.38 | 209.29 | 30.90 | 145.64 | 38.78 | 10.10% | 21.26 / 22.51% | 0 |
| Conservative | 340.02 | 300.47 | 173.16 | 27.21 | 138.85 | 38.75 | 11.44% | 26.62 / 27.87% | 0 |
| Growth | 843.94 | 798.43 | 422.05 | 67.54 | 353.40 | 43.91 | 5.24% | 12.58 / 13.83% | 0 |
| Commercial | 318.08 | 282.92 | 196.21 | 25.47 | 96.30 | 34.43 | 10.90% | 15.89 / 17.14% | 0 |
| Above | 852.86 | 814.32 | 340.44 | 68.25 | 444.25 | 35.46 | 4.17% | 12.19 / 13.44% | 5 |
| Manual | 597.62 | 576.13 | 223.13 | 47.82 | 330.85 | 20.12 | 3.37% | 10.88 / 12.13% | 25 |

Stocks in $M at month 120. Held counts monthly growth restrictions
(`enforcement.held`). All survive. Growth earns higher ROE on thinner
capital. Buying rate-sensitive deposits can exhaust leverage headroom
even with adequate risk ratios. Survival is not an assurance of safety.
A separate 2023-style rate shock drives all-in
equity to −2.0% of assets at the vulnerable bank. It loses $115.8M in
the run and closes for liquidity. The ordinary control remains open.
Capital exhaustion in the fixture ends attribution on the loss itself.

| Ten years, $M | NII | RI 5 | Provision | RI 7 | Pretax | Recurring pretax | Tax | NI |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Consumer | 71.814 | 6.516 | 13.918 | 52.214 | 12.207 | 12.327 | 1.400 | 10.807 |
| Conservative | 63.350 | 6.301 | 8.583 | 48.740 | 12.334 | 12.455 | 1.513 | 10.821 |
| Growth | 117.495 | 10.361 | 22.520 | 87.019 | 18.325 | 18.454 | 1.827 | 16.498 |
| Commercial | 55.483 | 2.917 | 8.954 | 42.528 | 6.921 | 7.038 | 0.732 | 6.189 |
| Above | 93.867 | 8.127 | 19.930 | 74.315 | 7.756 | 7.894 | −1.224 | 8.979 |
| Manual | 74.641 | 7.891 | 18.019 | 71.520 | −7.005 | −6.457 | 1.370 | −8.376 |

Pretax also includes $2,503–8,487 RI 6. Recurring uses 20 §3.1. Tail
incidents cost $121K–147K and Manual incurred $405K of penalties.
Above's $4.353M deferred benefit exceeds $3.129M current expense.
For Consumer the $55.412M loan, $24.849M securities, $2.448M cash and
$0.089M other interest plus $0.696M net hedge settlements less $11.602M
deposits and $0.077M borrowing explain NII. Debit interchange contributes
$5.950M of RI 5 and account service charges $0.504M. The rest includes
loan sales +$75K and OREO −$13K. The bank retains all NI. Opening costs
and accumulated OCI explain why equity differs from $30M plus earnings.

| NII change from Consumer, $M, sum of annual walks | Volume | Mix | Realized rate | Unbased | Hedges | ΔNII |
|---|---:|---:|---:|---:|---:|---:|
| Conservative | −5.899 | 0.013 | −2.913 | 0 | 0.335 | −8.464 |
| Growth | 51.107 | −2.694 | −3.113 | −0.008 | 0.389 | 45.681 |
| Commercial | −14.865 | 3.317 | −5.548 | −0.097 | 0.862 | −16.332 |
| Above | 53.553 | −19.607 | −11.395 | −0.017 | −0.481 | 22.053 |
| Manual | 47.574 | −16.672 | −26.721 | −0.614 | −0.740 | 2.826 |

- Consumer and Conservative exceed the year-five reference by 10.3 and
  7.3 bp without allowance releases that year. Consumer earns 5.337%
  on earning assets, pays 0.878% on deposits (0.701% funding drag) and
  receives $39,498 of net hedge income. Margin 4.661% vs peer median
  4.157%, efficiency 63.14% vs 63.90%, ROA 1.203% vs 1.393%. Provision
  is $488K on $153.87M mean assets. By year seven provision is $4.047M,
  margin 3.847%, pretax −$313K. At ten the bank earns 3.638% before
  hedges, including 5.298% on loans and 2.202% on securities. Book NIM
  and ROA trail peer medians 3.590% and 1.204%. This is a period-specific
  advantage, sensitive to deployment, credit costs and funding.
- Conservative saves $5.336M provision and $3.474M operating costs. The
  gain over Consumer is just $14K net. Growth adds $34.805M costs, of
  which $16.430M compensation, $4.248M occupancy, $4.364M processing and
  $2.193M marketing. Consumer spends $25.182M, $4.881M, $7.289M and
  $3.112M on these. All-in acquisition costs in opening dollars in years
  2–10 are $331–418 checking, $201–267 savings, $1,567–1,870 mortgages
  and $533–879 small business. The filed efficiency and cost gates hold
  7/7 for Consumer. The cost check uses calendar closes and its own sample.
- Above and Manual pay $32.952M and $44.273M on deposits. Year ten
  noninterest/time shares are 21/40% and 23/37% against Consumer's
  37/23%. Time costs 1.58%, 2.48% and 1.28% respectively. Expense over
  earning assets is 0.761%, 1.376% and 0.323%. More securities at low
  replacement yields dilute the return on extra volume. Manual earns
  $2.826M more NII but incurs $19.306M extra RI 7 and $4.101M more
  provision. The Stage 5 fixed-field and reset experiment remains separate.

#### Matched fixtures

`bin/profitability.ts` uses H2's invented Fir footprint and $30M setup,
ordinary staffing and marketing. Same six strategies except Growth applies
for a Larch branch at 37, plus a commercial Above buyer. Two seeds H5-A/B
times seven strategies times seven paths. Run stochastic games for 120
months. For controlled comparisons run 60 months (consensus horizon),
holding the entire initial macro row flat or using the same consensus,
up, down, adverse and severely adverse scenario APIs for each strategy.
Driven games allow failures, omit runs and drawn incidents, and use replay
rules for AI costs and growth. Compare within path. The four competitors
are synthetic, not a national calibration. All 98 paths survived.

| H5-A year five | Consumer NIM / ROA | Industry NIM / ROA | Manual ROA |
|---|---|---|---:|
| Game | 3.83 / 1.40% | 4.18 / 0.86% | −0.46% |
| Flat | 4.39 / 1.67% | 4.73 / 1.53% | 1.05% |
| Consensus | 4.28 / 1.69% | 4.71 / 1.53% | 0.56% |
| Rates up | 6.08 / 2.02% | 5.93 / 2.51% | 2.06% |
| Rates down | 2.51 / −0.99% | 3.45 / 0.55% | −2.02% |
| Adverse | 3.37 / −0.03% | 3.95 / 0.98% | −1.12% |
| Severely adverse | 2.28 / −1.33% | 2.93 / 0.34% | −2.55% |

Consumer's asset yields up/down are 7.12/3.20%, funding drag 1.04/0.70%
and CD cost 4.45/2.31%. Game, flat and consensus year five include
$1.01M, $1.18M and $1.02M allowance releases. Compare book figures with
the pretax series before attributing differences to strategy. Incumbents
start with seasoned assets, fee and cost franchises, effective tax rates
and payout targets. They have neither this founding burn nor the player's
explicit tax recognition schedule.

On A/B in the stochastic games, Consumer earns $2.62M/$12.48M over ten
years, Growth $0.69M/$14.11M and Manual −$16.42M/+$14.36M (ending
leverage 3.48/12.96%, 60/0 months held). Growth on A loses $1.25M
pretax despite positive NI. Conservative year-five ROA is 1.34/0.79%.
The commercial buyer ends with $67.01M/$82.13M deposits vs commercial
$57.65M/$85.53M. On B the buyer is held 23 months. Rate bidding need
not raise constrained balances. No universal winner or reliable estimate
of failure probabilities follows from this sample. Stage 7 should revisit
the year-seven provision spike and the low year-five severe-path charge
after tracing vintages. Retain the earnings panel for Stage 10.

## 6. Accounting and invariant tests

Per `CLAUDE.md` §5 plus: call report schedule cross-foots (RC totals tie to RC-C/RC-E/etc.),
RI ties to RC equity roll-forward, consolidation eliminations net to zero, CECL roll-forward ties
(begin + provision − NCO = end), tax provision ties to effective-rate walk, FTP nets to zero
across segments including Treasury.

**Tax regression (P75.4).** Reconcile signed current and deferred expense
to ledger activity and to changes in net tax assets, with cash settlements
and OCI accounted for separately. Check county entry and runoff, changing
weights, the initial stub, reversals, year boundaries, projected vs observed
profits and capital deductions. For the default seed sum closed NI for
months 34–36 (indices 33–35), including tax benefits, and disclose the
portion from releasing the reserve. Keep the positive quarter gate.

## 7. Tuning workflow

- All parameters in config with comments on source/target.
- `pnpm sim:calibrate --layer credit` runs targeted calibrations and writes suggested
  parameter updates with fit statistics; humans approve changes (no auto-commit).
  As built (Phase 4 stage 3): a book of every loan product is run through the economy as it
  went from 1985 and through the forecast's severely adverse scenario; each product is held to
  appendix B's two figures and each kind of loan to the Federal Reserve's charge-off rates,
  within the bands of `credit/calibration.json`; the fit of each product's `credit.cycle` is
  printed beside the config, and written to a file with `--out`. See
  `24_design_decisions_and_realism_notes.md`, "Phase 4 stage 3".
- Golden-run hashes updated deliberately with a changelog note.
