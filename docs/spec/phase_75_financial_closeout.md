# Phase 7.5 financial integrity closeout

**15 December 2026 · de-novo · P75.10.17–22.** Recommend conditional acceptance
subject to the consolidated push check and both outstanding reference exercises.
W12 Windows Edge and 01 §8 accelerated laptop evidence remain mandatory by
Phase 8 acceptance at the latest and before launch. [Procedures and H4](STATUS.md#next)
remain open. No Phase 8 authorization.

## H3 findings and correction

Started clean at `b9786ca1f14911abefa1ad466872c84c1583d453`, matching the
remote and [successful consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49612782689/job/152788590879).
The prior software was `6b0d144a`. Tax was unchanged since `a17f400d`.
Replayed the same six shipped DE-NOVO strategies on each revision. Consumer
recognized $527,587.52 against $8,793,125.29 in state losses. Above recognized
$2,014,490.59 despite eleven negative state periods out of eleven. Its $7,733,285.38
operating pretax becomes $6,233,285.38 after opening. Commercial tax was −$236,880.50.

The external municipal book was unavailable. An invented profitable book earning
$300k exempt less $200k costs monthly for 36 months reproduced $7.2M of federal
operating losses plus $1.5M opening. The old code released everything. Two tests
failed before correction, one requiring a $1,827,000 federal allowance despite
state recovery and one limiting $396,900 of recognition to $21,600 on a $100k outlook.

- **Policy.** The owner retained the default 21% plus 6% net modeled state rate
  for all locations and included Treasury interest in both bases. This is a game
  convention. Federal municipal relief, carry disallowance, geography in the
  franchise and costs, AI filing rates and separate calendar settlements remain.
- **Defect.** Book profit could free both returns' entire assets. [17 §4](17_tax.md#4-losses-nols-and-dtas)
  now requires positive book and return evidence over 36 months and a static
  12-month outlook at every quarter end. Deduct exempt interest federally.
  Support timing deductions first and losses up to 80% of remaining capacity.
  Consume support with interim reductions. No second use of current income,
  assumed future growth, recursive forecast or floor on benefits.

## Consumer reconciliation

Amounts in dollars, benefits shown as negative expense. Ten operating years
exclude opening costs. Net tax paid includes refunds.

| Measure | Handoff | Closeout |
|---|---:|---:|
| Month 24 gross operating DTA, fully reserved | 936,749.62 | 819,285.02 |
| Months 34–36 pretax / current tax | 93,428.11 / 7,354.69 | 93,392.91 / 9,454.12 |
| Quarter through month 36 net, no release | 86,073.42 | **83,938.79** |
| Month 45 deferred expense | −912,450.62 | −418,141.45 |
| Year five net / ROA | 1,849,174.70 / 1.201% | 1,947,401.55 / 1.267% |
| Year seven provision / net | 4,066,119.70 / −46,320.03 | 4,057,424.72 / −1,564,216.98 |
| Net charge-offs / provisions | 8,482,248.44 / 13,990,657.36 | 8,454,937.14 / 13,897,897.62 |
| Closing loan / unfunded reserves | 5,134,508.06 / 373,900.86 | 5,072,434.34 / 370,526.14 |
| Pretax | 12,209,160.12 | 12,418,244.86 |
| Current / deferred expense | 3,416,480.15 / −2,014,857.93 | 4,417,525.41 / −1,093,548.48 |
| Tax / net income | 1,401,622.22 / 10,807,537.90 | 3,323,976.93 / **9,094,267.93** |
| Net tax paid / payable, neither has a closing claim | 3,254,704.57 / 161,775.58 | 4,207,448.60 / 210,076.81 |
| Gross DTA including OCI / allowance | 2,279,073.62 / 0 | 1,733,197.80 / 376,050.85 |
| Net DTA / DTL | 2,279,073.62 / 0 | 1,357,146.95 / 0 |
| Pretax OCI mark / OCI asset | −978,576.63 / 264,215.69 | −976,290.64 / 263,598.47 |
| AOCI / retained earnings | −714,360.94 / 9,307,537.90 | −712,692.17 / 7,594,267.93 |
| Equity / CET1 | 38,593,176.96 / 38,779,950.38 | 36,881,575.76 / 37,594,267.93 |
| Cash / assets | 30,973,159.49 / 386,959,298.99 | 30,639,201.85 / 383,194,839.37 |

- Month 45 has $326,223.78 trailing book and $1,609,755.27 forward.
  Support $352,171.55 timing and $65,969.90 loss, reserve $245,749.68.
  Year five deferred expense swings from $152,013.33 to −$38,228.45 as
  support catches up. Year seven reverses $589,094.69 of recognition instead
  of adding $870,082.29. At month 81 the −$21,477.69 outlook leaves the entire
  $1,426,847.83 reserved. Month 87 earns a new $368,563.90 credit.
- Recompute calendar liabilities on the old books including Treasury coupons
  at 6%, hold the old release decision and federal return fixed. Tax rises
  $1,489,851.02 including removal of the $527,587.52 loss asset. The closing
  support limit adds $376,050.85 and changed balances another $56,452.84.
  Net interest fell $247,753.92 and fees $24,219.38. Lower expenses ($388,298.30)
  and provisions ($92,759.74) lift pretax $209,084.74. Net falls $1,713,269.97.
- Assets fell $3,764,459.62. Loans fell $3,011,713.47, cash $333,957.64,
  net DTA $921,926.67 and capitalized software cost $237,228.64. Securities
  rose $668,578.65, the smaller ACL added $62,073.72 and other changes
  added $9,714.43. Deposits fell $2,095,064.67 and equity $1,711,601.20.
- Net income less opening equals retained earnings. Add $30M paid in and
  AOCI for equity. Remove AOCI and deduct recognized loss DTA ($527,587.52
  then zero) for CET1. Neither path crossed the timing deduction threshold.
  Independent cent checks on all 1,440 closes rebuilt bases, loss use,
  current tax, settlements, reserves, deferred movements, OCI and capital.
  A separate byte-plane decode of v58 tied all 121 ledgers including opening
  and $1,603,513.98 net cash payments in the final 24 journal months.

## H2 and profitability

Use the [workspace commands](../../denovo/README.md#verification-and-diagnostics)
for operations with `--markets --strategies`, deposit-volume and profitability.
Same DE-NOVO controls as [Stage 10](phase_75_stage_10.md), $M, old → new.
Policy is the tax increase holding old books and release status fixed.
Residual includes changed recognition and subsequent operating feedback.

| Path | Pretax change | Policy | Residual | Tax | Net | Deposits | Loans |
|---|---:|---:|---:|---:|---:|---:|---:|
| Consumer | +0.209 | +1.490 | +0.433 | 1.402 → 3.324 | 10.808 → 9.094 | 347 → 345 | 210 → 207 |
| Growth | +0.198 | +2.715 | +1.013 | 1.831 → 5.559 | 16.506 → 12.976 | 801 → 800 | 424 → 422 |
| Commercial | −0.038 | +0.745 | +0.167 | −0.237 → 0.675 | 3.619 → 2.670 | 274 → 275 | 190 → 193 |
| Conservative | +0.244 | +1.412 | +0.066 | 1.517 → 2.995 | 10.832 → 9.599 | 301 → 296 | 174 → 170 |
| Above | −0.491 | +2.911 | +1.414 | −1.228 → 3.097 | 8.961 → 4.145 | 815 → 744 | 342 → 327 |
| Manual | +0.492 | +0.393 | +0.037 | 1.376 → 1.807 | −8.550 → −8.489 | 574 → 586 | 221 → 222 |

Closeout stocks at month 120. Share is peak household CD share across served
counties. Renewal is principal renewed over matured. Cost is cumulative deposit
interest and its annualized rate on monthly ending deposits.

| Path | Peak share | Renewal | Cost $M / rate | Cash / securities $M | Holds, months | Leverage | Y5 ROA |
|---|---:|---:|---:|---:|---:|---:|---:|
| Consumer | 20.42% | 59.35% | 11.69 / 0.787% | 30.64 / 146.15 | 0 | 9.856% | 1.267% |
| Growth | 6.21% | 62.37% | 22.15 / 0.767% | 67.41 / 354.17 | 0 | 4.953% | 0.771% |
| Commercial | 26.62% | 73.43% | 11.48 / 1.048% | 24.55 / 88.47 | 0 | 10.235% | 0.930% |
| Conservative | 15.44% | 56.28% | 9.33 / 0.704% | 26.70 / 137.35 | 0 | 11.436% | 1.207% |
| Above | 65.19% | 91.96% | 32.74 / 1.137% | 62.20 / 392.36 | 9 | 4.204% | 0.854% |
| Manual | 51.19% | 90.20% | 44.20 / 1.604% | 48.59 / 340.52 | 24 | 3.297% | 0.555% |

All six stayed open. Above reproduced the reported post-Stage 5 $815M
versus the review's earlier $774M, with 69.28% peak share and 4.165% leverage.
After tax it had two negative state periods and no closing losses. Holds rose
from five months to nine and leverage dipped to 3.876%. Relative to Consumer
it retained $399M more deposits but lent only $120M more. Cash and securities
absorbed $278M more. An extra $21.05M in deposit interest still left $20.85M
higher net interest income, outweighed by $21.77M higher operating cost
and $5.74M more provision even after higher fees. Pretax fell $5.18M.
Manual incurred losses with even higher funding costs and thin protection.

The 58 invented H2 records separate acquisition from restrictions. At +50,
+100 and +225 bp the same suburban one-round CD gains were $2.17M, $3.03M
and $4.49M. Incremental gain per bp fell from $17.2k to $11.7k. Live H2-A
month-24 balances were $79.32M, $79.90M and $80.76M with 4, 17 and 20
months held. Cost rose from 2.56% to 4.20% and losses from $2.98M to $4.49M.
After reset, respective renewal rates were 55.4%, 51.1% and 48.9%.
H2-B also had 17 and 20 held months at the two highest prices.

No material acquisition exploit established. Preserve P75.5. Omitting live
availability in a temporary mutation won $90,503.66 instead of $45,251.83.
Removing maturity exits reported zero against $647.17 paid in one segment.
Both new tests failed on the corresponding fault and passed on unchanged
production clearing, including refusals, renewals, locked principal and market totals.

On invented H5-A/B all 560 annual income and provision bridges across 98
paths tied (6,720 monthly credit records). Under stochastic conditions
Consumer still led A ($1.457M) and Manual B ($12.512M after losing $16.358M
on A). Strategy ranking depends on the path.

## Maintenance and replay

A terminated worker could trigger an impossible recovery attempt and clear
the last committed ID. Preserve that ID, explain the interrupted action and
keep the warning for a genuinely unprotected position. The browser test
checks Saved, unload and the recovered revision. Move the version constant
to data-schema. A gate message, agency name and marketing unit label once
changed identity. Wording now round-trips while rules, gate values, costs,
catalogs and assets remain checked. A simulated Node 22 session warned as
intended. Inspected temporary Linux views in both themes covering founding,
securities, earnings, capital, Plan and recovery. No Edge references changed.

**W9.** The two evidence histories, outlooks and supported amounts require
v58. Refuse older files without migration and preserve original export.
All three 24-month paths have changed gross operating DTAs against matching allowances
and unchanged net income. Later earnings reflect tax, settlements,
capital and subsequent balance-sheet decisions. No change to the tick order,
independent random streams or shipped data `2026-06-30-ba8e91da0b`.

| Replay | 24 months, before → after | 120 months, before → after |
|---|---|---|
| Shipped | `00f3fbbcb76053f3` → `c861990965a601ea` | `5ab1509f217e512c` → `1303d0aa0ab7cfdd` |
| Fixed rates | `2c39d993b8aa18bb` → `d030e302c0d4d34c` | `73eb836eddf6fd01` → `85336a890ab000fb` |
| Economy fixture | `6e0c0c5f29c52a29` → `ee05e50148507a99` | `8521a2c8bb9ff526` → `9db34d538795c85d` |

Over **all** 120 ledger periods, fixed-rate pretax improves $44,924.88,
current tax rises $24,027.16 and deferred benefit falls from $4,459,657.69
to $165,792.46. Only timing is supported at close. Net moves from −$214,752.39
to −$4,487,719.90. Economy pretax improves $89,728.50, current tax rises
$11,559.26 and net deferred is zero on both paths. Net moves from
−$7,209,759.66 to −$7,131,590.42. Use the full ledger for these totals,
since summaries retain only the latest 24 months.

## Verification

Linux x64, AMD EPYC 9V74, four available CPUs, 16 GiB, Node 24.22.3,
pnpm 12.26.0. No raw data. Isolated W13 alternated `b9786ca1` and the new
engine three times, `pnpm sim:run --months 120 --budgets --strict`.
All passed. Before and after in ms, fifteen samples per invocation.

| Measure | Handoff runs | Closeout runs | Median change |
|---|---|---|---:|
| Mean month | 249 / 257 / 249 | 242 / 278 / 243 | −2.4% |
| Maximum quarter-end | 537 / 429 / 548 | 459 / 497 / 495 | −7.8% |
| Forecast | 94 / 93 / 106 | 110 / 134 / 107 | +17.0% |
| Preview | 99 / 106 / 112 | 108 / 123 / 111 | +4.7% |

The first strict run caught a missing foreclosure coverage check after removal
of the tax table and a stale Arkansas 23.5% assertion. Restored the check at
catalog construction across all 54 locations, independent of tax, and verified
27.0% in the browser. Neither changes the timed simulation or replay.

Final `pnpm verify --acceptance` passed 14/14 in 773.301 s. Compared
runtime discovery to the JSON results with `node tools/partitions.ts --local`.
All 1,814 Vitest cases (144 files) and 72 Playwright cases (10 files)
passed exactly once. Checked the summary, individual logs and pinned
checkpoints. The strict command exercises the portable replay pins and
layers. No release workflow requested. For the push result use **De Novo
checks → check** on the commit introducing P75.10.17–22.

| Strict budget | Independent validation | Closeout | Limit |
|---|---:|---:|---:|
| Mean month, ms | 232.70 | 274.54 | 1,500 |
| Slowest quarter-end, ms | 545 | 420 | 3,000 |
| Forecast, 15 samples, ms | 89 | 113 | 150 |
| Preview, 15 samples, ms | 87 | 116 | 300 |
| Compressed bytes | 24,901,852 | 24,902,469 | 40,000,000 |

All eight calibration layers passed, including July 2024–June 2026 agents
and 2022–25 deposit repricing. Severe stress closed 216 banks, standard
paths 53. The forced liquidity fixture failed as intended. Preserve the
two opening misses, five high-ROA flags, 78.6% small-bank efficiency and
four marked operations rows. Player checking betas remain 0.53/0.42 vs
0.11/0.02 filed. Keep early arrears, loss amplification from low bases,
persistent profitability, concentrated noninterest income and stressed-seed
efficiency misses for Phase 12. The [Stage 10 stability panel](phase_75_stage_10.md)
stands because AI tax and the industry model did not change. No repeat of
the 30 × 20 experiment. The production build retains its chunk-size warning.

## Original handoff · 15 December 2026 (historical)

**Pending a fresh session.** This is a bounded follow-up to Stage 10 under P75.P1.
The ten-stage plan stands. No change to software, policy, pins or acceptance here.
The owner’s instruction to begin determines which recommendations below take effect.

### Starting evidence

- Verified software on `de-novo` at [6b0d144a2522ee110ae868881165a3f42dbc107e](https://github.com/CHarrisInvest/Bank-Analyzer/commit/6b0d144a2522ee110ae868881165a3f42dbc107e).
  [Consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49438890364/job/152184439906)
  passed 979 + 829 Vitest and 36 + 36 Playwright cases exactly once.
  [Independent validation](phase_75_independent_validation.md) records 14/14 strict,
  eight layers, both historical windows and the ledger reconciliation. Verify the
  actual handoff HEAD, remote, clean tree, intervening diff and its GitHub run first.
- DE-NOVO Consumer, shipped `2026-06-30-ba8e91da0b`, v57, 24,901,852 bytes.
  Hashes at 24/120 months were `00f3fbbcb76053f3` / `5ab1509f217e512c`.
  Quarter through month 36 earned $86,073.42. The $912,450.62 deferred benefit
  came in month 45. Keep opening costs of $1.5M separate from 120-month earnings.
- The owner supplied a second-machine review of **a17f400d**, the parent of the
  verified software. Its probes were external. Reproduce material claims before
  changing behavior. The later fixes concerned save validation and presentation.
  That review used Node 22 and reported 9/9 for local release replay. Use pinned
  Node 24. A local replay does not demonstrate a GitHub release workflow run.

### H3 · major accounting risk

Book pretax can satisfy the bank-wide allowance test while a particular return
has persistent taxable losses. A balanced ledger and a CET1 deduction do not prove
the bank can use a recognized asset. Negative tax expense alone proves no defect.

| Review observation, ten years | Question to reproduce |
|---|---|
| Consumer recognized $527,588 of state loss assets. | Which future state taxable income supports it? |
| Above-market had 11 negative state periods out of 11, a $2,014,491 recognized state loss asset, $6,233,285 pretax including opening and −$1,227,961 tax. | Separate permanent relief, timing, cash, loss use and recognition. Compare with $8.96M operating-period net income on the same basis. |
| Commercial tax was about −$0.24M. Municipal holdings built a $7.2M federal loss despite allowance release. | Test both returns independently, including a profitable book with no usable taxable base. |

**Recommended policy for the next instruction.** Standardize player tax at 21%
federal plus a uniform 6% net modeled state component, 27% before adjustments.
Remove HQ, branch and portfolio location from tax alone. Keep market geography,
franchise reconciliation and AI filing rates. Include Treasury interest in both
bases. Retain qualifying federal municipal relief and carry rules. This is a
game assumption. The review did not establish a universal state tax law.

Keep distinct returns, 80% loss limits, settlement, refunds, timing differences,
OCI and capital rules. Retain quarter-end, 36-month history and 12-month outlook
discipline. Require support from each return's own taxable capacity, cap releases
at usable amounts without double counting, and restore allowances when support
falls away. No recursive forecasts, extra draws or blanket floor on tax expense.
Test losses, recovery, reversal, year boundaries, payments, exemptions, location
neutrality, projection parity and reload. Bridge current and deferred expense,
cash, OCI, tax assets, equity and CET1 in cents. Separate policy effects from fixes.
Reconcile the affected parts of P75.4.1–8 and 17 §§1–4 when implementing.

### H2 · economic diagnostic and two coverage gaps

The review reports above-market deposits of $815M versus $774M before Stage 5,
$342M lent, 4.2% leverage and peak household time-deposit share of 69%. Compare
unchanged strategies after tax. Separate fixed-field demand from growth holds,
pricing, mix, retention, marginal funding cost, idle assets, profitability and
failure. Preserve checking-beta, early arrears, low-base loss amplification,
concentrated fees, high returns and stressed-seed misses as diagnostics.

Exercise partial product availability in live clearing (`available`) and maturing
certificates in franchise exits (`exiting`). Prove focused tests catch each
omission and preserve renewal, locked balances, refusals and cent conservation.
These are reported test gaps. Retain P75.5 and both historical gates.

### Boundaries and evidence

- Check the interrupted-worker reload warning, main-thread `SAVE_VERSION` import,
  prose-only compatibility and Node version warning. Fix confirmed issues only
  where small and safe. Preserve committed slots and all gameplay identity checks.
  Confirm pure wording edits separately from rule, configuration and asset changes.
- Use the six existing shipped strategies and invented fixtures for other paths.
  Keep the [Stage 10 panel](phase_75_stage_10.md) unless materially affected.
  Follow [verification and profiling](../../denovo/README.md#verification-and-diagnostics),
  W8–W9, W12–W13 and 22 §§3–6. Explain every changed checkpoint before any re-pin.
  Run isolated W13 pairs and the full strict chain. Reconcile discovery with passes.
  Record choices from P75.10.17 in the implementation commit and check GitHub.
- Keep both [reference obligations](STATUS.md#owed-on-the-owners-machine) open.
  Recommended carry-forward deadline if authorized is Phase 8 acceptance at latest,
  before launch. Report software readiness separately. H4 still gates dependent
  work, including entity tax payments, loss use and eliminations. Stop under §8.10.
