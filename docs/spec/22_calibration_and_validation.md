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
