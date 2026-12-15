# Phase 7.5 financial integrity closeout · handoff, 15 December 2026

**Pending a fresh session.** This is a bounded follow-up to Stage 10 under P75.P1.
The ten-stage plan stands. No change to software, policy, pins or acceptance here.
The owner’s instruction to begin determines which recommendations below take effect.

## Starting evidence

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

## H3 · major accounting risk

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

## H2 · economic diagnostic and two coverage gaps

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

## Boundaries and evidence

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
