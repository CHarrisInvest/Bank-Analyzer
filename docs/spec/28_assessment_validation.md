# 28 — Independent validation of the De Novo assessment

**13 December 2026 · [de-novo at 5d150a91](https://github.com/CHarrisInvest/Bank-Analyzer/tree/5d150a913dc3b7ec99a34654f30ca9d7f734a358)**

The owner supplied an independent check of [the development assessment](27_development_assessment.md).
It reproduced both critical defects and confirmed the high-priority findings. No finding was reversed.
The main corrections concern which transitions lose decisions, what caused the measured loss-rate gap,
the status of two financial definitions and the margin for forecast performance.

This record summarizes that validation, which changed no project files. The assessment incorporates the
corrections. [STATUS.md](STATUS.md#next) lists the proposed planning work. Recommendations and candidate tests
remain subject to review. The existing roadmap, acceptance criteria and owner decisions still govern.

## Critical defects

### C1 — Applied decisions can be lost

The independent Chromium run reproduced the original sequence. After July closes and the August autosave
finishes, export a file. Switch deposit pricing from Policy to Manual and apply a 4.50% money market rate.
The banner still says **Saved**. Import the earlier file, then reopen the original game's August autosave.
The original game has reverted to Policy. The important comparison is with the original game after the
switch. The imported file should retain the older settings it contained when exported.

| Transition after applying a decision | Result at the reviewed revision |
|---|---|
| Import a file | The original game gets no new checkpoint before replacement, contrary to the design log. |
| Reload the page | The last applied decision can be lost. |
| Start a new game | The previous game's applied decision can be lost. |
| Load an existing save normally | The current game is saved first. A failed storage write can still leave the decision unprotected. |

Trace `submit`, `importFile`, `start` and `open` in `denovo/apps/web/src/state/game.ts`.
Draining a scheduled autosave does not ensure the latest accepted revision was written. Include separate
tests for an unapplied draft, a decision accepted after the last autosave, and a write that fails or finishes
after another revision. A successful load with working storage is a useful control.

### C2 — A closure on the final forecast month can go unreported

The independent check reproduced the 12-month boundary. The original controlled fixture and decision amounts
are in the assessment under C2.

| Changed path, surviving baseline | Decision preview | Main scenario view |
|---|---|---|
| Failure in month 11 | Warns | Warns |
| Failure in month 12 | Misses failure | Warns |

The fan also showed 0% closed for the terminal-month failure case. The forecast includes the closing month in
its list of summaries. The list can therefore be full length even when the bank closes. The scenario screen
uses the failure record directly. Compare `along` and `fan` in `denovo/packages/sim/src/game/loop.ts` with
`impactBetween` in `game/views.ts`. Keep a case where both paths fail, so a future implementation can
distinguish the fact of closure from whether a change makes it happen sooner.

## Financial findings

### H1 — Loss rates and margins

The independent check reproduced the OAK-7 fixture numbers in the assessment.

| Figure | KPI host | Diagnostic comparison |
|---|---:|---:|
| Month 12 annualized charge-offs / loans | 0.0685% | 0.0178% |
| Month 24 annualized charge-offs / loans | 0.1335% | 0.0762% |
| Month 24 net interest margin | 4.5367% | 4.4487% |

**Cause of the measured gap.** Recoveries were zero throughout the run. The host multiplies the last
month's loss by twelve. The comparison sums the trailing year. Both divide by ending loans in this
comparison. The gross amount labeled “net” is a separate reporting defect that needs a nonzero-recovery test.

**Definition to reconcile.** [The KPI dictionary](20_reports_metrics_analytics.md) §2 specifies annualized
net losses over average loans and annualized tax-equivalent net interest income over average earning assets.
The diagnostic margin uses unadjusted income and mean month-end earning balances to illustrate a ratio of
sums versus the host's mean of monthly ratios. No recorded deviation was found for these different bases.
Preserve the measured values as evidence of current behavior. Derive expected test values separately from the
agreed definitions, including the averaging period and treatment of partial years.

### H2 — Deposit repricing and volume

The player interest-checking beta was 0.53 in the rising-rate window and 0.43 in the falling-rate window.
The respective filing benchmarks were 0.11 and 0.02. These player diagnostics can diverge while the aggregate
beta checks pass. The validation confirms the figures. It does not establish how much additional volume an
individual office should attract. Measure balances, market share and retention separately before tuning.

### H3 — State apportionment and the federal base

With the current rate table, California adds six percentage points and Wyoming adds zero. At a 19.5% federal
base, the California-only rate is 25.5%. A 75% California and 25% Wyoming deposit mix gives 24.0% under the
deposit-weighted rule, a $15,000 difference on $1 million of taxable income before other adjustments.

- [Tax spec §1](17_tax.md) uses 21% and the average of each state's deposit and loan shares.
- The Phase 1 tax entry in [the design log](24_design_decisions_and_realism_notes.md) describes the owner's
  simplified table and deposit weighting. `denovo/packages/config/data/tax/rates.json` sets 19.5%.
  [OWNER_DECISIONS.md](OWNER_DECISIONS.md) has no separate row establishing that federal rate.
- `denovo/packages/sim/src/bank/tax.ts` supports weighted inputs. The call in `game/month/bank.ts` supplies
  only the home state. The example above tests only the simplified weighting rule.

Reconcile the three sources and the treatment of explicit exemptions before adopting a rate or changing
apportionment. This validation makes no tax-policy decision.

### H4 — Parent and bank sequencing

The player has no holding company, shareholder distribution or fresh capital raise. The corporate slot in
`denovo/packages/sim/src/core/tick.ts` follows closing, capital measurement and risk checks. Define which
entity pays, when a transaction settles and which close counts it before Phase 8 adds these actions.
This is a design dependency for future work.

### H5 — Profitability and credit

Five of the 30 industry years in the three-seed failure check exceeded the 1.5% return-on-assets reference.
The peak was 1.63%. These are reported diagnostics. The failure-frequency gate passed. Investigate earnings
drivers and loan performance separately before revising the model or its targets.

## Medium-priority findings

The validation retained M1–M7. For M5, exactly three of the five files exceeded 1,000 lines at the reviewed
commit. Under `denovo/packages/sim/src/` they were `game/views.ts` (1,205), `markets/clearing.ts` (1,141)
and `bank/loan-book.ts` (1,017). The other two were `game/decisions/index.ts` (215) and
`denovo/apps/web/src/engine/host.ts` (525). Look for conflicting calculations before considering a file split.
Some original citations were off by one or two lines. Locate the relevant function at the working revision.

## Verification record

The independent reviewer reran all eight calibration checks and the default ten-year game. The simulation
results matched the original assessment. Keep the following checks distinct when comparing future runs.

| Run | Reference result |
|---|---|
| Default Balanced game, seed `DE-NOVO`, 120 months | State hash `f45c599913f8170e`, assets $383.5M, leverage 9.9% |
| Industry failure calibration, three ten-year seeds | 53 failures across the three runs |

The eight layers are agents, industry, severe stress, credit, deposits, forced runs, failures and operations.
See `denovo/tools/verify.ts` for their invocation and the assessment for scope and original measurements.

### Performance

The original isolated 24-month forecast median was 105 ms. One independent run measured **159 ms against
the 150 ms budget** in `denovo/packages/config/data/game.json`. The timing miss warrants investigation even
though the economic results matched. It does not by itself establish a regression between revisions.

Repeat the strict check on comparable hardware without competing workloads. Record the revision, data,
runtime, machine and run count. Compare the median of 15 forecast measurements with the existing acceptance
budget. Keep this separate from the stage allowance, the mean time per simulated month and the browser's
end-to-end latency.

## Repository status

The independent reviewer confirmed that the pending merge notes had become stale. Pull request
[#398](https://github.com/CHarrisInvest/Bank-Analyzer/pull/398) merged into `de-novo` at `5d150a91`.
Pull request [#399](https://github.com/CHarrisInvest/Bank-Analyzer/pull/399) merged that branch into
`main` at `5873b5ec`. The accompanying status correction records both merges. It does not verify deployment.
