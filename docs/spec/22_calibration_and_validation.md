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
