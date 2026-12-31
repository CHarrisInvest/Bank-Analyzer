# Where the build stands

The one page a new session reads to pick the work up. It is updated in every stage's commit
(`CLAUDE.md` §8). The record of what was built and why is
`24_design_decisions_and_realism_notes.md` §7; the order of phases is `23_roadmap.md`.

**29 December 2026.** Phase 9 is built and [assessed](phase_9_acceptance.md); its exceptions are listed there, and Windows is Phase 12's. Three of its findings are mended since ([items 155 to 157](#open-items)). Its final strict chain failed on the time of a forecast, and the owner accepted that as a listed exception ([9.36.42](#waiting-on-the-owner)). Phase 8 Stage 15 has [conditional software acceptance](phase_8_acceptance.md).
Under 8.15.11 the outstanding Windows Edge and accelerated Chrome checks
move to Phase 12 before release-candidate sign-off and launch. The
owner confirmed [Phase 9](#next) and separately authorized Stages 1–25 and the Stage 8, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 24 and 25 corrective passes.

**For whoever runs Stage 35.** [Stage 35, prepared](STAGE_35_PREPARATION.md) says how it is run in a fresh session, one unit at a time, with the message that starts it; [the inventory](STAGE_35_INVENTORY.md) is a draft of its lines, screens and questions. Prepared at the owner's request, 26 December 2026. **Begun the same day**: parts A to D are built ([handoff](#stage-35-handoff)); part E and then F to H followed on 27 December: Stage 35 is done.

**For whoever runs Phase 10.** [Running a phase with several sessions and GitHub](RUNNING_A_PHASE.md) says how Stages 28 to 34 were run, with [the tools](RUNNING_A_PHASE_TOOLS.md) and [the lessons](LESSONS_FOR_BUILDERS.md). The owner's rules in it were given for Phase 9 and are confirmed again with the plan of Phase 10, which also needs a runner and a recovery branch of its own.

**Phase 9 in Codex.** The Stage 25 stop is historical. The [run table and Stage 26 handoff](#phase-9-run-stages-2636) replace it.
The owner requested completion through Stage 26 only and a merge to `de-novo` after verification.
**Stage 27 is done** ([handoff](#stage-27-handoff), [correction](#stage-27-correction)) and is on `phase-9`,
not on `de-novo`. **Stage 28, capital markets, is done** on `phase-9` ([handoff](#stage-28-handoff)). **Stage 29,
underwriting, is built** ([handoff](#stage-29-handoff)), reviewed, committed and passed on GitHub. **Stage 30,
community development, is built** ([handoff](#stage-30-handoff)), reviewed, committed and passed on GitHub. **Stage 31,
title, is built** ([handoff](#stage-31-handoff)), reviewed, committed and passed on GitHub. **Stage 32,
processing, is built** ([handoff](#stage-32-handoff)), reviewed, committed and passed on GitHub. **Stage 33,
shared shocks, is built** ([handoff](#stage-33-handoff)), reviewed, committed and passed on GitHub. **Stage 34,
industry and group reconciliation, is built** in two commits, [four repairs of losses and capital](#stage-34-part-1-handoff) and
[the other banks' businesses and the group](#stage-34-the-rest-handoff), each reviewed. **Stage 35,
dedicated screens, is built** by the owner's word of 26 December 2026, in three commits: parts A to D, part E, a page for each business, and parts F to H, the other screens ([handoff](#stage-35-handoff)), each reviewed.
**Stage 36, first part, is built** ([handoff](#stage-36-first-part-handoff)): renewing and starting again, accessibility and older items.
**Stage 36, the acceptance, is written** ([record](phase_9_acceptance.md), [handoff](#stage-36-handoff)): what holds, what does not, and what is owed. The owner has answered four questions; the fourth accepts, as a listed exception, that [the final strict chain missed the budget of a forecast](#waiting-on-the-owner). Three of its findings were mended after it, on the owner's word of 29 December.
With it the run of Phase 9 ends. **All of Phase 9 was merged into `de-novo` on 29 December 2026** (`450774fa`), and an independent review of it was mended there the next day ([Next](#next)). Phase 10 starts from there. Nothing of Phase 10 is begun, and it needs the owner's word. Use the [Codex mobile runbook](CODEX_PHASE_9.md) on `phase-9`. Check the live recovery receipt before interpreting a PENDING row.

**As of 2026-12-15, Phases 0–7 are complete.** Phase 7 stage 11 passed its acceptance checks and merged into
`de-novo` in [#398](https://github.com/CHarrisInvest/Bank-Analyzer/pull/398) (`5d150a91`). The owner merged
`de-novo` into `main` in [#399](https://github.com/CHarrisInvest/Bank-Analyzer/pull/399) (`5873b5ec`).
The deployment workflow includes the unlisted game at `/game/de-novo/` under W14. Launch is a separate decision.

**Phase 7.5 is authorized (P75.P1).** The [ten-stage plan](24_design_decisions_and_realism_notes.md#2026-12-13--phase-75-plan--stabilization-and-financial-integrity)
governs. Maintenance A passed [GitHub verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49183112697) at `a965364f`.
Stage 1 passed locally and on [GitHub](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49177624848) at `d2817ceb`.
Stage 2 passed [GitHub verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49190261316)
at `1c146da8`. Stage 3 passed [GitHub verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49195570811)
at `0a8ae7c4`. Stage 4 passed [GitHub verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49203396744)
at `275ae0b6`. Stage 5 passed [GitHub verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49210207560)
at `7d42b02a`. Stage 6 passed [GitHub verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49214890481)
at `6fcc76a1`. Stage 7 passed [GitHub verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49222650175/job/151428621823)
at `0d2944c8`. Stage 8 passed [GitHub verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49304969702/job/151708933359)
at `cff63af4`. Stage 9 passed [GitHub verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49331177199/job/151802716606)
at `1dc4ed7d`. Stage 10 passed the [consolidated GitHub check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49349444413/job/151868852675)
at `3460dc1e` with all 1,805 Vitest and 72 Playwright cases passing exactly once.
The [reference follow-up](phase_75_stage_10.md#reference-follow-up-14-december-2026)
at `a17f400d` passed the [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49381078136/job/151981630308)
with 1,806 Vitest and 72 Playwright cases passing exactly once.
The [independent validation](phase_75_independent_validation.md) at `6b0d144a`
passed the [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49438890364/job/152184439906)
with all 1,808 Vitest and 72 Playwright cases passing exactly once.
The [financial closeout](phase_75_financial_closeout.md) supersedes the earlier
tax rules and replay pins. See [Next](#next) for the conditional recommendation.

**How the work is run changed on 2026-12-07** (`CLAUDE.md` §6 and §8; the log, "How the work
is run: seven changes"): a fresh session for each stage; a stage's decisions taken as it
recommends; short records; figures set once; no save migrations before the beta; screens in
one pass for each phase.

## Done

| Phase | State |
|---|---|
| 0 Foundations and data pipeline | Complete |
| 1 Engine core and a single bank | Complete |
| 2 Macro, outlook and forecasting | Complete (acceptance record in the log) |
| 3 Markets, AI banks, credit unions | Complete (acceptance record in the log; the backtest of the other banks passes since Phase 4 stage 1) |
| 4 Lending and credit depth | Complete (acceptance record in the log) |
| 5 Deposits, liquidity, asset and liability management | Complete (acceptance record in the log, "Phase 5 stage 12") |
| 6 Regulation | Complete (acceptance record in the log, "Phase 6 stage 12", closed by "Phase 6 stage 13") |
| 7 Customers, marketing, operations | Complete (acceptance record in the log, "Phase 7 stage 11"; all eleven stages merged, #388 to #398) |

**Phase 7.5 stage 1 (C1, M2).** Applied changes autosave by game and revision. A failed
checkpoint blocks replacement. Settings offers retry, export and explicit discard. IndexedDB
version 2 adds a metadata index. Engine saves stay at 55. See P75.1.1–P75.1.4 and the stage log.
Linux `pnpm verify` passed all 12 steps with 1,667 unit tests, 52 browser tests and all eight
calibrations. The ten-year hash is unchanged (`f45c599913f8170e`).

**Phase 7.5 Maintenance A (P75.MA.1–4, 2026-12-14).** Separate verification work after
stage 1. Linux `pnpm verify` passed in 10 min 44 s. Its 14 steps report lint, typecheck and
Vitest separately. All 1,667 unit tests, 54 browser tests and eight calibration layers
passed. The ten-year hash remains `f45c599913f8170e`, save version 55. GitHub's `check`
requires all five jobs and verifies the combined test inventory. See the Maintenance A log
and `denovo/README.md` for measurements and diagnostics. No new owner-machine work.

**Phase 7.5 stage 2 (C2, part of M3, 2026-12-14).** Forecasts keep the closing month
and report when and why the bank closed. Previews distinguish both outcomes, compare
common months and reject stale answers. Fan ranges use only open banks. See 03 §5.5,
P75.2.1–5 and the stage log. Linux `pnpm verify` passed 14/14 in 10 min 37 s with 1,687
unit and property tests, 56 browser tests and eight calibrations. W13 passed. The
ten-year hash stays `f45c599913f8170e`, save version 55. W12 is listed below.

**Phase 7.5 stage 3 (H1, M5 and M6 inputs, 2026-12-14).** Management, exam and peer
figures use explicit periods and accounting bases. KPIs show gross, recovered and net
losses, average balances and the TE adjustment. Forecast comparisons carry signed
book changes separately. See 20 §§2.1, 3, P75.3.1–7 and the stage log. Linux
`pnpm verify` passed 14/14 in 10 min 10 s with 1,699 unit and property tests in 135
files, 57 browser tests and all eight calibrations. W13 passed. Ten-year hash
`f45c599913f8170e`, $0.07M profit in the quarter to month 36, save version 55,
24.9 MB. W12 remains listed below.

**Phase 7.5 stage 4 (H3, 2026-12-14, revised by P75.10.17–19).** At that stage actuals and forecasts apportioned the
state rate across closing deposits and held loans. Separate tax bases, losses,
cash settlements and a forward test for releasing the allowance follow 17 and
P75.4.1–8. See the stage log for the ledger bridge. The default bank earns
$71,211.75 in the quarter to month 36, up $1,532.34 before any allowance release.
Linux `pnpm verify` passed 14/14 in 9 min 57 s with 1,722 unit and property tests
in 136 files, 57 browser tests and all eight calibrations. W13 passed. Ten-year
hash `f5e8fd0f372c3cf9`, save version 56, 24.9 MB. W9 excludes migrations.
The Windows Edge reference update remains under W12 below.

**Phase 7.5 stage 5 (H2, 2026-12-14).** Office reach now limits incremental
rate attraction with diminishing returns. Unavailable offers and locked CDs no
longer create false flows. See 05 §5.1, 08 §3.4, the paired evidence in 22
§3.2, P75.5.1–7 and the stage log. Keep checking betas separate from volume.
The default quarter to month 36 earns $85,998.40. The month-45 benefit is
$912,679.50. Ten-year NI is $10,806,743.83. Linux `pnpm verify` passed 14/14 in
10 min 16 s with 1,743 unit and property tests in 137 files, 57 browser tests,
both replays and all eight calibration layers. W13 passed. Ten-year hash
`7e7204955976e6be`, save version 56, 24.9 MB. W12 remains below.

**Phase 7.5 stage 6 (H5 earnings, 2026-12-14).** Corrected path-dependent
AI borrowing costs and other earning-asset yields after policy reversals.
See 14 §4.1, 20 §3.1, 22 §§4.1 and 5.1, P75.6.1–6 and the stage log.
The default earns $85,998.21 in months 34–36 and 1.203% ROA in year five.
Five high industry returns in 30 years persist. Linux `pnpm verify` passed
14/14 in 592.664 s with 1,757 unit and property tests in 138 files, 57
browser tests and eight calibrations. W13 passed. Hash `29b541b5073754b9`,
save version 56, 24.9 MB. W12 remains below.

**Phase 7.5 stage 7 (H5 credit, 2026-12-14).** Aligned the other banks'
opening credit records and missed-payment base, cleared arrears and
excess allowances on runoff, and corrected the player's individual
B-note recovery calendar. See 07 §17, 14 §4.6, 20 §3.1, 22 §5.2 and
P75.7.1–6 for the matched vintages and provision bridges. The default
earns $86,073.42 in the quarter to month 36 and $10,807,537.90 over
ten years. Keep 4.11.2 and 6.13.6. Linux `pnpm verify` passed 14/14
in 641.108 s with 1,770 unit and property tests in 139 files, 57 browser
tests, both replays and all eight calibration layers. W13 passed. Ten-year hash
`5ab1509f217e512c`, save version 56, 24.9 MB. W12 remains below.

**Phase 7.5 stage 8 (M1–M5 and M7, 2026-12-14).** Version 57 checks
configuration, rule revision and ordered shipped inputs. W9 refuses v56 and
keeps export. Compression runs separately, interrupted calls settle and
forecast transport retains required lookbacks. See P75.8.1–8, 01 §§6–9,
22 §6.1 and the [measurements](phase_75_stage_8.md). No economic change.
Linux `pnpm verify` passed 14/14 in 710.250 s after correcting a v56
test assertion. All 1,791 unit and property tests in 142 files and 60
browser tests ran exactly once. Both replays and all eight layers passed.
W13 passed. Ten-year hash `5ab1509f217e512c`, save 24.9 MB. Confirm the
60 fps target on accelerated hardware at acceptance. W12 remains below.

**Phase 7.5 stage 9 (W11, M6, 2026-12-14).** Guidance reconciles book
earnings through the common operating period, including offsets, service
charges and deferred tax. Early ratios, modes in force, proposals and
projection limits are explained. Dense tables retain their columns and
row identifiers. See P75.9.1–7 and the log for regressions and W13.
Linux `pnpm verify` passed 14/14 in 774.281 s. All 1,802 unit and property
tests in 143 files, 71 browser tests in 10 files and eight calibration
layers passed. Same 24- and 120-month hashes `00f3fbbcb76053f3` and
`5ab1509f217e512c`, same financial checkpoints, save v57, 24.9 MB.
Windows Edge references remain due under W12 below.

**Phase 7.5 stage 10 (2026-12-14).** Linux `pnpm verify --acceptance` passed
14/14 in 759.225 s. All 1,805 unit and property tests in 144 files and
72 browser tests in 10 files ran once. Both historical replays, all eight
layers and both shipped pins passed. Same v57 save, 24,901,852 bytes.
Mean month 284.10 ms, slowest quarter-end 460 ms, strict forecast and
preview medians 119 and 133 ms. Both supplied-data tours passed. The
30 × 20 run closed 1,558 banks. Quiet years averaged 1.354. All held
bands passed on the prescribed panel. See [the record](phase_75_stage_10.md)
for the July reporting fix, 199 high-ROA years, 7 high margins, stressed
single-seed efficiency misses, outliers and P75.10.1–6. Keep Phase 7.5
open for W12 and laptop verification. Linux software panning reached
34.0–41.9 fps against 60.

**Reference follow-up (2026-12-14).** A 152 ms isolated forecast failed
the strict budget. After removing redundant loan cohort work,
`pnpm verify --acceptance` passed 14/14 in 717.141 s. All 1,806 unit
and property cases and 72 browser cases passed exactly once. Mean month
268.13 ms, maximum quarter-end 489 ms, forecast and preview both 103 ms.
Same hashes, financial checkpoints, save size and calibration diagnostics.
Corrected the position of the dense modifications captures. See
[P75.10.7–10 and measurements](phase_75_stage_10.md#reference-follow-up-14-december-2026).
Both owner-machine checks remain open.

**Independent validation (2026-12-15).** [Report and reproductions](phase_75_independent_validation.md).
The original decision-loss and forecast-closure cases stayed fixed.
P75.10.11–15 tighten load checks and correct the closure date, list wrapping,
keyboard focus and long names at 200% text. Final Linux `pnpm verify --acceptance`
passed 14/14 in 591.558 s with 1,808 unit cases and 72 browser cases each
passing once. No changes to replay or economics. Keep both owner-machine
checks open.

**Financial closeout (2026-12-15).** [Reconciliation and verification](phase_75_financial_closeout.md).
Uniform player tax and recognition limited by each return's taxable capacity.
Strict 14/14 in 773.301 s. All 1,814 Vitest and 72 Playwright cases passed once.
The default bank earned $83,938.79 in the quarter to month 36 and $9,094,267.93
over ten years. W9 v58, 24,902,469 bytes, hashes `c861990965a601ea` and
`1303d0aa0ab7cfdd`. Preserve Stage 5 and the economic diagnostics below.

Phase 4's stages and its acceptance are in the log ("Phase 4 plan" to "Phase 4 stage 11", and
"The cleanup stage before Phase 5"). Phase 5 followed the plan in the log, "Phase 5 plan"
(2026-12-07), as the owner approved it; each stage has its own log entry.

| Stage | What | Commit |
|---|---|---|
| 1 | The deposit catalog and the book by segment; insured and uninsured | `403d173d` (pull request #365) |
| 2 | Pricing and behaviour: tiers, specials, money that came for the rate, attrition, the shift between kinds of account, betas | `17db3bdd` (pull request #365) |
| 3 | The other banks' deposits, and the beta backtest | `876a258a` (pull request #365) |
| 4 | Wholesale deposits, fees and interchange | `24f60b26` (pull request #366) |
| 5 | Wholesale funding and the contingency plan | `78bc3416` (pull request #367) |
| 6 | Securities in depth, and all-in capital | `de23282c` (pull request #368) |
| 7 | Interest-rate risk; the loan terms Phase 4 left | `e4a3195b` (pull request #369) |
| 8 | Hedges | `0f2a9390`, `9d603bd1` (pull request #370, mended by #371) |
| 9 | Runs and contagion | `3d63e5f4` (pull request #372) |
| 10 | Policy and Delegated modes | `08dbde8b` (pull request #373) |
| 11 | Screens | `4028bd0c` (pull request #374) |
| 12 | Acceptance: costs fitted to banks of like size, the owner's check of a profit by month 36 in the chain, four alerts | `6dc48583` (pull request #376) |
| 13 | The other banks' deposit rates tied to the level of the policy rate; forecasts follow them so (added by the owner, 5.12.6) | `e88865af` (pull request #376) |

The checks on GitHub passed for the commits of stages 1 to 11, each on its pull request ("De Novo
checks" and "Checks"); stage 8's first commit failed on a test's time limit, mended by #371.
They passed for stage 12's commit (`6dc48583`) too, on pull request #376: "De Novo checks" and
"Checks". And for stage 13's (`e88865af`), on the same pull request.

Phase 6 follows the plan in the log, "Phase 6 plan" (2026-12-08), as the owner approved it.

| Stage | What | Commit |
|---|---|---|
| 1 | Capital in full: risk-weighted assets past due and off the balance sheet, the conservation buffer, the community bank leverage ratio in full, the bank's own capital targets, the other banks' capital on all four ratios and their dividends held to the buffer | `f1094ad6` (pull request #377) |
| 2 | CAMELS and examinations: one rating model for every bank, the player's exam cycle, letter, cost and report, the other banks' ratings from their filings (50 problem banks) and their exams | `3fdace24`, `f663591f` (pull request #377) |
| 3 | Compliance programs, concentrations and findings: five programs costed by size and complexity, examiners' findings with conditions and deadlines, civil money penalties, the allowance's build, a hedge outgrown taken out of hedge accounting | `d2207d8` (pull request #378) |
| 4 | Enforcement, prompt corrective action and the de novo period: the ladder from a report or a finding past due to a consent order, its penalty and capital directive, the problem bank list; each capital category's limits; a hard hold on growth; the de novo business plan from the projection of the bank as it opens, its bands and what it covers; the other banks under public actions turning around | `8c77cd1` (pull request #379) |
| 5 | CRA: low- and moderate-income geographies on county figures, the assessment area, the record month by month, the tests and ratings by size, the cycle, outreach and community development; the other banks' ratings, public, from their filings at the start and on their cycle | `920ed6e` (pull request #380, merged as `d1cf695`) |
| 6 | Applications and charters: one engine for every application, with its months, cost and odds from capital, the composite, the CRA rating and a memorandum; branches, guaranteed lending (and an approval withdrawn), Home Loan Bank membership, the brokered deposit waiver, an amended de novo plan, a charter conversion and a host state's notice; the discount window's primary and secondary credit; reciprocal deposits read the rating; the charter's assessments and Reserve Bank stock | `26856ec` (pull request #381, merged as `16307a8`) |
| 7 | Assessments, the fund, thresholds and step costs: deposit insurance priced for every bank (newly insured by risk category, the established small bank's scorecard, the large bank's), brokered deposits in it, a problem bank's higher rate; the Deposit Insurance Fund and its reserve ratio choosing the schedule; the size thresholds with their one-time and yearly costs, the act's sizes among them; the other banks slowing under $10 billion and above | `f458dca` (pull request #382, merged as `4f28082`) |
| 8 | Failure and resolution: the other banks closed for capital or liquidity, marketed, bid for by the banks in or beside their counties and resolved the least costly way (the whole bank, every deposit, the insured deposits, a payoff; loss share in a crisis); one bank taking over another's books and offices; the fund's losses; the systemic risk exception and its special assessment; the other banks' window and brokered deposits reading their ratings; turnaround cutting costs; the player's post-mortem; the failure check (`--layer failures`) | `d3eb470`, `5432802` (pull request #383, merged with #384 as `dce7f90`) |
| 9 | The tail of the other banks' losses in a downturn (added by the owner, 6.8.10A): what a downturn adds spread by a bank's standing against its peers (up to ten times) and its concentration in construction and commercial real estate past the guidance (up to five times), the industry's book taking what the model adds; a bad record fading slowly in a severe recession; the severe recession's failure check held | `e4283fc` (pull request #384, merged as `dce7f90`) |
| 10 | Policy and Delegated modes: compliance a tenth decision area with its rule (programs under the standard restored, third-party risk covering partners); the growth gate on automated lending (the cap on construction and commercial real estate, the risk-based capital targets) and the leverage target on automated deposit pricing; answers to regulators the player's own in every mode | `8db2af6` (pull request #384, merged as `dce7f90`) |
| 11 | Screens: a Risk section of seven tabs (regulatory status, exams and findings, limits and risk appetite, concentrations, CRA, compliance programs with its modes and rule, applications), Bank > Capital with the targets and the leverage framework's election, Industry > Failures and Supervision, the plan and the post-mortem on Home, branches' approvals on Network, the cap on commercial real estate in the lending policy, the charters compared and the plan by quarter in the new game, words for a refused change; four browser tests | `74529af` (pull request #385, merged as `70459e7`) |
| 12 | Acceptance: the failure check measures what the banks earned and sums the years by the economy and by the year of the game; a year counts once; a recession that is not severe closes no more than 50 in its worst year, held; a report lifts no enforcement action while a finding stands past due; acceptance's 30 seeds of 20 years measured; stage 13 recommended | `a90f67e` (pull request #386, merged as `4878d60`) |
| 13 | The other banks' capital over a long game (added by the owner, 6.12.6): each bank's payout and then its growth held as its leverage falls under a target of its own; a buyer of a failed bank well capitalized after the deal, its premium out of its capital; the other banks' allowance reading the credit model's outlook as no more than 30 times the start's; the failure check's leverage and recession types; acceptance's 30 seeds of 20 years in the bands | `db95e41` (pull request #387, merged as `f47da31`) |

The checks on GitHub passed for stage 1's commit (`f1094ad6`) on pull request #377: "De Novo checks" and "Checks". For stage 2 they failed on its first commit (`3fdace24`, the forecast's speed test at 170 ms against 150) and passed on the second (`f663591f`), which made the forecast faster. They passed for stage 3's commit (`d2207d8`) on pull request #378: "De Novo checks" and "Checks". They passed for stage 4's commit (`8c77cd1`) on pull request #379: "De Novo checks" and "Checks". They passed for stage 5's commit (`920ed6e`) on pull request #380: "De Novo checks" and "Checks"; it was merged into `de-novo` as `d1cf695`, whose checks passed too. They passed for stage 6's commit (`26856ec`) on pull request #381: "De Novo checks" and "Checks"; it was merged into `de-novo` as `16307a8`. They passed for stage 7's commit (`f458dca`) on pull request #382: "De Novo checks" and "Checks"; "De Novo checks" then failed on the next (`6cd414c`, which changed `STATUS.md` alone) on a property test of the funding waterfall that drew a case it had never met: selling all that no pledge held, just after an advance took the last of its room, left the pledge a cent short. The waterfall was mended in the commit after, and the edge given a test of its own; pull request #382 was merged into `de-novo` as `4f28082`, whose "De Novo checks" passed. They passed for stage 8's commit (`5432802`) on pull request #383: "De Novo checks" and "Checks". They passed for stage 9's commit (`e4283fc`) on pull request #384: "De Novo checks" and "Checks". They passed for stage 10's commit (`8db2af6`) on the same pull request: "De Novo checks" and "Checks". They passed for stage 11's commit (`74529af`) on pull request #385: "De Novo checks" and "Checks". They passed for stage 12's commit (`a90f67e`) on pull request #386: "De Novo checks" and "Checks"; it was merged into `de-novo` as `4878d60`, whose "De Novo checks" passed too. They passed for stage 13's commit (`db95e41`) on pull request #387: "De Novo checks" and "Checks".

Phase 7 follows the plan in the log, "Phase 7 plan" (2026-12-10), as the owner answered it.

| Stage | What | Commit |
|---|---|---|
| 1 | Staff: roles and pay by size, place and year; each function's people from the bank's size and books, hired with lags, left to turnover, cut with severance; postures, a hiring freeze and lenders held; salaries and benefits built from staff; what lenders close bounds what closes (4.P4, 4.5.1); a loan officer's commission on every first mortgage closed (4.9.2) | `7fb7149` (pull request #388, merged as `e0f93f4`) |
| 2 | Premises, vendors and back office: every line but marketing built from what the bank runs on; each office's space at its county's price, the head office's seats leased with its people and crowding; the core, digital and loan origination platforms by account, user and application; five back-office functions bought or run in-house, with their quality; the board, insurance and what each person and account costs; the compliance programs and the thresholds part people, part vendors (6.P4, 6.7.6) | `cdda030` (pull request #389, merged as `e1d2a7a`) |
| 3 | Customers: households and businesses counted from the bank's balances, with what each kind holds, products each and the primary share; won, lost and sold to by the bank's bankers and lenders; what they are sold, and a business borrower's checking money under a deposit relationship (5.7.13), drawn through the bank's pull; relationships slowing attrition and softening a rate gap; a customer's value; 4.11.3 kept | `0d62787`, `35284ee` (pull request #390, merged as `9d528a3`) |
| 4 | Satisfaction, fees and features: retail and commercial scores moving toward targets from nine drivers at 11 §2's pace, shocks, the thresholds told; what a score does to attrition, a rate gap, the pull on deposits and loans, cross-sell, loans refinanced elsewhere, a run's severity and complaints; fee schedules with presets in place of levels, ATM fees reimbursed, opening bonuses and five digital features; primary customers' checking balances (7.3.4); the other banks' satisfaction as a change from the start | `8202344` (pull request #391, merged as `ecb468d`) |
| 5 | Marketing and brand: thirteen channels aimed at nine targets, each month's working spend bought at its media market's price, which rises with every bank's spend there, and answered by a Hill that saturates with the households in reach; the customers won drawn through the bank's pull; brand by county, media market and nation; simple and advanced settings; the other banks' budgets from their filings, moved by funding, earnings, actions and capital; lead quality, retention, the compliance overlay; the cost to win a customer, true, by last touch and at the margin, with payback; the marketing line retired; outreach and community development costed in full (6.5.5 reconsidered) | `2846464`, `40bee8a`, `b242c58` (pull request #392, merged as `94bbeb2`) |
| 6 | Technology, operational losses and incidents: the platforms' tiers as choices, with what each does to the people's and lenders' work, the loans that close, cross-sell, satisfaction and the odds of an outage or a cyber incident; conversions, refreshes and platforms that age; four upgrades, the data warehouse giving marketing its true incremental view; base operational losses on what each business runs on, expected in a forecast; appendix B §13's incidents drawn in the game with their costs, shocks to satisfaction and the odds of a finding; examiners reading a function held short for long and the back office | `e4906c5`, `b6aa85a` (pull request #393, merged as `808cc5c`) |
| 7 | Branches and facilities: offices one by one, five kinds leased, bought or built at the county's costs; fit-outs, buildings, land and software capitalized and depreciated; closing on notice, selling a branch with its deposits to another bank for a premium, moving, remodelling, a loan production office converted; a branch's economics after transfer pricing, its break-even and build, buy and lease compared; the head office the player's and crowding's turnover cost; the first branch leased, bought or built as the new game chooses | `74bc7fc` (pull request #394, merged as `8c0d9ef`) |
| 8 | The other banks' costs: salaries, premises and the rest built from what each filed, moving with its size in dollars of the start at the seeds' own powers, pay raised each January and the rest with prices, marketing a line of its own; a spending posture that follows each bank's own efficiency, its budget tied to its earnings; a turning bank aiming at its peers' median; a buyer taking over a failed bank's costs; replays as filed; the failure check holding each size's efficiency from $100 million to $10 billion within 5 points of its median as filed | `1e0b9bd` (pull request #395, merged as `9e7d729`) |
| 9 | Policy and Delegated modes: marketing, staffing, fees and features, the branch network, technology and the back office as decision areas, Balanced running marketing and fees by policy and the rest by department heads; staffing lean while the bank loses money past its de novo years, reviewed each quarter; fees cut a preset while customers stand under a floor, a department head keeping the house's preset and flagging; marketing's budget held to a ceiling on payback at the margin, a department head weighing targets by worth for cost and refreshing creative; offices remodelled as they wear and branches that contribute too little flagged; refreshes, sourcing, and a department head's tiers and upgrades as the bank grows; what always asks the player's in every mode | `0c71a9e` (pull request #396, merged as `f0de0d2`) |
| 10 | Screens: Customers (Satisfaction, Segments and households, Cross-sell, Fees and features), Marketing (Overview, Budget planner, Campaigns, Brand, Results and attribution), Operations (Staffing, Technology and systems, Back office and outsourcing, Vendors, Incidents), Network's four tabs (each office's economics and actions, the planner with every kind and tenure, Facilities and HQ, ATMs), Bank > KPIs, the other banks' costs by size, the new game's opening setup; the five areas' modes, policies, guidance and previews, Delegation's rows leading to them | `cd3da4f` (pull request #397, merged as `ca3d2df`) |
| 11 | Acceptance: Phase 7's check in the chain (`--layer operations`): the default bank's cost to win each kind of customer, all in and in dollars of the start, within appendix B §8's anchors each year (savings, mortgages and small businesses tuned to them), its efficiency and costs over assets between its size's quartiles as filed from $100 million and its fifth year, a bank scripted to grow between them in the middle of its years, a leased branch breaking even at $45 million to $49 million in a county at the median price of space | `4319555` (pull request #398, merged as `5d150a91`) |

The checks on GitHub passed for stage 1's commit (`7fb7149`) on pull request #388: "De Novo checks" and "Checks". They passed for
stage 2's commit (`cdda030`) on pull request #389: "De Novo checks" and "Checks". For stage 3 "De Novo checks" failed on its first
commit (`0d62787`): a test set the engine's power beside the platform's exactly, which differ in the last bit between machines; it
compares them to twelve places since, and the checks passed for `35284ee` on pull request #390: "De Novo checks" and "Checks". They passed
for stage 4's commit (`8202344`) on pull request #391: "De Novo checks" and "Checks"; it was merged into `de-novo` as `ecb468d`. For stage 5
"De Novo checks" failed on its first two commits (`2846464`, `40bee8a`) on the forecast's speed test, at 226 and 177 ms against 150, on
runners slower than the day's earlier ones; here the forecast was no slower than the commit before's, alone or beside the whole suite on two
workers. The two commits after the stage's made a forecast cheaper, bit for bit the same (a schedule's annuity reckoned once in a loan's
average life; the arrays new loans' returns are read in made once), and the checks passed for `b242c58` on pull request #392: "De Novo
checks" and "Checks"; it was merged into `de-novo` as `94bbeb2`. For stage 6 "Checks" passed and "De Novo checks" failed on the forecast's
speed test alone, twice (168.7 ms on `e4906c5`, 186.7 ms on `b6aa85a`, against 150), on runners slower than the one that passed the base an
hour before; every other test passed. Here a forecast cost 2% to 3% more at `e4906c5` than the commit before's, and after `b6aa85a`, which
made it cheaper bit for bit, 4% to 5% less, on Node 22 and on GitHub's Node 24 alike. The checks passed for `908e99c` (the same engine with
these records) on pull request #393: "De Novo checks" and "Checks"; it was merged into `de-novo` as `808cc5c`. They passed for stage 7 on
`a42dbf4` (the stage's commit `74bc7fc` with its records) on pull request #394: "De Novo checks" and "Checks"; it was merged into `de-novo` as
`8c0d9ef`, whose "De Novo checks" passed too. They passed for stage 8 on `5bf02fe` (the stage's commit `1e0b9bd` with its records; the runs
on `1e0b9bd` were cancelled as it was pushed) on pull request #395: "De Novo checks" and "Checks"; it was merged into `de-novo` as `9e7d729`. They passed for
stage 9 on `80e57fc` (the stage's commit `0c71a9e` with its records; the runs on `0c71a9e` were cancelled as it was pushed) on pull request #396:
"De Novo checks" and "Checks". They passed for stage 10 on `1e27f65` (the stage's commit `cd3da4f` with the number of its pull request) on pull request #397: "De Novo
checks" and "Checks". They passed for stage 11 on `e8d053c` (the stage's commit `4319555` with the number of its pull request) on pull request #398:
"De Novo checks" and "Checks".

Phase 7 stage 11 as last verified (cloud session on Linux, the committed data, `pnpm verify --acceptance`): 12 of 12 steps on its first run, 1,659 unit
tests, 45 browser tests; Phase 7's check (`--layer operations`) passes: the default bank's cost to win checking $331 to $420, savings $201 to $269,
a mortgage $1,567 to $1,870 and a small business $533 to $877 a year in dollars of the start, its efficiency and costs inside its size's quartiles as
filed in 7 of 7 years from its fifth, a leased branch breaking even at $44.8M to $48.7M in a county at the median price of space; every other
calibration as before; the ten-year game a new game (`f45c599913f8170e`), $0.07M in the quarter to June 2029 and $383.5M at ten years, held to the
budgets themselves over 15 runs (a month 253 ms, a forecast 115 ms, a preview 124 ms, a save of 24.9 MB); the tour of the supplied data in both themes,
95 screens over 15 months each, no error in the console. Saves are version 55, unchanged.

Phase 7 stage 10 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps on its first run, 1,657 unit tests, 45
browser tests (five more: the five areas' controls and their change list, the new sections walked by keyboard, the opening setup and the Network with
the county markets, and two of screenshots, not compared); every calibration and the ten-year game stage 9's (`30e8fb137b23a5ef`, a month 225 ms, a
forecast 97 ms, a preview 111 ms, a save of 24.9 MB); the game on the supplied data played 15 months with every screen visited and no error in the
console. Saves are version 55, unchanged.

Phase 7 stage 9 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps on its last run (earlier runs failed the
pinned hashes, a browser test's words and the forecast's speed test beside the calibrations, 171 and 197 ms, where alone it takes what the commit
before's does: median 108 ms against 127), 1,654 unit tests, 40 browser tests; every calibration the commit before's; the ten-year game a new game
(`30e8fb137b23a5ef`), $0.04M in the quarter to June 2029 as before, the same through December 2030 and $382.7M of assets at ten years (it was
$379.9M), at 269 and 286 ms a month against the commit before's 263 and 268 turn about, a forecast in 120 and 110 ms against 120 and 126, and a
save of 24.9 MB. Games run by hand are the commit before's in every figure. Saves are version 55.

Phase 7 stage 8 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps on the second run (the first
failed the forecast's speed twice, at 219 and 155 ms, on a machine whose pace wandered; a forecast carries no other banks, and alone it took
what the commit before's did), 1,635 unit tests, 40 browser tests; the backtest, the severe recession, the beta backtest and the industry at
the start the commit before's line for line but their times; the failure check's quiet years 2.2 failures (3.3 before) and each size's
efficiency from $100 million to $10 billion within 3 points of its median as filed through ten years, now held; the ten-year game a new game
(`c6dba20ae4ff4152`), $0.04M in the quarter to June 2029 as before, $379.9M of assets at ten years (it was $382.0M), its other banks earning
1.32% (1.36%) at 55.7% efficiency (54.8%) with 21 closed (37), at 278 and 279 ms a month against the commit before's 266 and 269 turn about
(the costs' own step 1.6 ms), a forecast in 126 and 129 ms against 118 and 131, and a save of 24.9 MB. Saves are version 54.

Phase 7 stage 7 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,624 unit tests, 40
browser tests; every calibration as before (the forced runs' bank built to the pattern of 2023 closed for liquidity in May 2032, as before); the
ten-year game a new game (`47033aaff1165367`), $0.04M in the quarter to June 2029 (it was $0.09M: the first branch's fit-out is bought beside the
pre-opening costs), $382.0M of assets at ten years (it was $386.7M), at 207 and 206 ms a month against the commit before's 222 and 212 turn
about, a forecast in 94 and 86 ms against 111 and 96, and a save of 24.8 MB. Saves are version 53.

Phase 7 stage 6 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,612 unit tests, 40
browser tests; every calibration as before (the forced runs' bank built to the pattern of 2023 closed for liquidity in May 2032, as before); the ten-year game a new game
(`2c6375e02726a272`), $0.09M in the quarter to June 2029 (it was $0.12M), $386.7M of assets at ten years (it was $395.9M), its base operational
losses $167,000 a year at ten years (0.04% of assets), a fraud and a lawsuit met, its platforms 9.9 years old, at 264 and 249 ms a month
against the commit before's 269 and 254 turn about, a forecast in 129 and 122 ms against 132 and 124, and a save of 24.8 MB. Saves are
version 52.

Phase 7 stage 5 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,586 unit tests, 40
browser tests; every calibration as before (the forced runs' bank built to the pattern of 2023 closed for liquidity in May 2032, as before);
the ten-year game a new game (`25721d37fa0bded4`), $0.12M in the quarter to June 2029 (it was $0.11M), $395.9M of assets at ten years (it
was $227.0M: marketing at 0.15% of assets compounds with size; with no budget the bank grows as before), at 245 and 235 ms a month against
the commit before's 235 and 236 turn about, a forecast in 128 and 119 ms against 117 and 113, and a save of 24.8 MB. Saves are version 51.

Phase 7 stage 4 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,568 unit tests, 40
browser tests; every calibration as before (the forced runs' bank built to the pattern of 2023 closed for liquidity in May 2032, as before);
the ten-year game a new game (`99a0bc96a1a0d72b`), $0.11M in the quarter to June 2029 (it was $0.12M: a consumer bank now opens at Low
fees), its satisfaction 64 to 65 every year, at 267 and 244 ms a month against the commit before's 256 and 281 turn about, a forecast
alone in 124 ms against 126 and a save of 24.7 MB. Saves are version 50.

Phase 7 stage 3 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,549 unit tests, 40
browser tests; every calibration as before (the forced runs' bank built to the pattern of 2023 still closed for liquidity); the
ten-year game a new game (`5d8b2ea4dae4e329`), $0.12M in the quarter to June 2029, at 271 and 277 ms a month against the commit
before's 285 and 285 turn about, a forecast alone in 118 ms against 113 (the customers' step nothing measurable) and a save of 24.7
MB. Saves are version 49.

Phase 7 stage 2 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,537 unit tests, 40
browser tests; every calibration as before (the forced runs' bank built to the pattern of 2023 still closed for liquidity); the
ten-year game a new game (`3928ddd54b3f0d98`), $0.11M in the quarter to June 2029 (it was $0.13M), at 249 and 247 ms a month against
the commit before's 249 and 254 turn about, a forecast in 99 to 115 ms (before 112 to 115) and a save of 24.7 MB. Saves are version 48.

Phase 7 stage 1 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,522 unit tests, 40
browser tests; every calibration as before (the forced runs' bank built to the pattern of 2023 still closed for liquidity); the
ten-year game a new game (`471feef0a0daea21`), $0.13M in the quarter to June 2029 (it was $0.55M), at 229 and 244 ms a month against
the commit before's 235 and 240 turn about, a forecast in 92 ms and a save of 24.7 MB. Saves are version 47.

Stage 13 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 10 of 11 steps, and the unit tests run again once a
test of runs was mended (it set a bank $60M short of capital beside its calm twin, and the short one now holds its growth; it decides as a replay), 1,506
unit tests, 40 browser tests; both backtests (the other banks' leverage 37.8% in band; the middle bank's betas 0.39 rising and 0.24
falling), the severe recession (2.38% of the banks in its worst year), the credit model, the stress test of runs and the industry at
the start as before; the failure check's 13 years clear of a recession average 3.5 failures and its five recessions that are not
severe close 2 to 7 in their worst year; the ten-year game a new game (`fcb30fc7267d42d2`), $0.55M in the quarter to June 2029 as
before, at 230 and 232 ms a month on that machine against the commit before's 221 and 226 turn about, a forecast in 95 ms, a preview
in 96 ms and a save of 24.7 MB; acceptance's 30 seeds of 20 years: 2,535 failures, every band met in both decades (the log, "Phase 6
stage 13"). Saves are version 46, unchanged.

Stage 12 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,499 unit tests, 40 browser tests; both backtests, the severe recession (2.38% of the banks in its worst year), the credit model, the stress test of runs and the industry at the start pass; the failure check's 13 years clear of a recession average 3.2 failures and its five recessions that are not severe close 3 to 9 in their worst year, now held (50 at most); the ten-year game the same game (`561924c026180dcb`) at 220 ms a month on that machine, with a forecast in 85 ms, a preview in 88 ms and a save of 24.7 MB, the commit before's pace turn about; acceptance's 30 seeds of 20 years: 4,432 failures, the first decade in the bands and the second far past them (the log, "Phase 6 stage 12: acceptance"); the game on the supplied data played 15 months with every screen visited and no error in the console. Saves are version 46, unchanged.

Stage 11 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,499 unit tests, 40 browser tests (eight more: four of the Risk screens, Bank > Capital, Industry's record and the post-mortem, and four of screenshots, not compared); every calibration as at stage 10; the ten-year game the same game (`561924c026180dcb`) at 181 ms a month on that machine, with a forecast in 82 ms, a preview in 88 ms and a save of 24.7 MB; the game on the supplied data played 15 months with every screen visited and no error in the console. Saves are version 46, unchanged.

Stage 10 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,498 unit tests; every calibration as at stage 9; the two pinned games, the ten-year game and a commercial lender the commit before's in every figure (re-pinned for the new settings); the default game earns $0.55M in the quarter to June 2029 as before; a ten-year game holds every invariant at 245 ms a month on that machine, with a forecast in 106 ms, a preview in 107 ms and a save of 24.7 MB; 32 browser tests, screenshots not compared. Saves are version 46.

Stage 9 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, 1,486 unit tests; the severe recession closes 2.38% of the banks in its worst year, held (6.P7: 2% to 4%), those closed above the industry in commercial real estate (35.3% against 25.1%), uninsured deposits (27.2% against 26.5%) and how long their securities run (8.15 years against 7.88, of the banks that hold any); the failure check's 21 years without a recession average 3.2 failures, its recessions that are not severe shown (6.9.4); both backtests (the other banks' leverage 37.8% in band, as before), the credit model, the stress test of runs and the industry at the start pass; the default game earns $0.55M in the quarter to June 2029 as before, and 54 other banks close over its ten years (42 before); a ten-year game holds every invariant at 218 ms a month on that machine, with a forecast in 105 ms, a preview in 113 ms and a save of 24.7 MB; 32 browser tests, screenshots not compared. Saves are version 45, unchanged.


Stage 8 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 11 of 11 steps, the failure check (`--layer failures`) a new one, 1,483 unit tests; both backtests (the other banks' leverage 37.8% in band, as before), the severe recession (60 banks closed, 25 in its worst year: shown, not held, 6.8.10), the credit model, the stress test of runs and the industry at the start pass; the failure check's 21 years without a recession average 3.1 failures; the default game earns $0.55M in the quarter to June 2029 as before, and 42 other banks close over its ten years; a ten-year game holds every invariant at 198 ms a month on that machine, with a forecast in 90 ms, a preview in 105 ms and a save of 24.7 MB; 32 browser tests, screenshots not compared.
Saves are version 45.

Stage 7 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 10 of 10 steps, 1,472 unit tests; both backtests (the other banks' leverage 37.8% in band, as before), the severe recession, the credit model, the stress test of runs and the industry at the start (with a year of every bank's assessments as filed, $13.07B, in its band) pass; the default game earns $0.55M in the quarter to June 2029 as before, its yearly figures within $0.1M of stage 6's; a ten-year game holds every invariant at 281 ms a month on that machine, with a forecast in 138 ms, a preview in 129 ms and a save of 24.7 MB; 32 browser tests, screenshots not compared.

Stage 6 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 10 of 10 steps, 1,449 unit tests; both backtests, the severe recession, the credit model, the stress test of runs and the industry at the start pass; the default game earns $0.55M in the quarter to June 2029 as before, joining the Home Loan Bank in January 2027 on an application of November 2026; a ten-year game holds every invariant at 221 ms a month on that machine, with a forecast in 101 ms, a preview in 112 ms and a save of 24.6 MB; 32 browser tests, screenshots not compared.
Data version `2026-06-30-ba8e91da0b`, unchanged.

Stage 5 as last verified (cloud session on Linux, the committed data, `pnpm verify`): 10 of 10 steps, 1,440 unit tests; both backtests, the severe recession, the credit model, the stress test of runs and the industry at the start (the problem banks, and the other banks' CRA ratings: 9.4% outstanding, 2.7% needs to improve) pass; the default game earns $0.55M in the quarter to June 2029, the same to the cent as before, and is rated satisfactory under the act in 2028 and 2032; a ten-year game holds every invariant at 236 ms a month on that machine, with a forecast in 109 ms, a preview in 117 ms and a save of 24.6 MB; 32 browser tests, screenshots not compared.

## Next

**The independent review of Phase 9 is done** (the owner, 29 and 30 December 2026). Its 22 findings are mended in three stages by the approved [plan](PHASE_9_REVIEW_PLAN.md): *1* orders and saves, *2* recovery and reports, *3* funding rules. **All three are merged into `de-novo`**, pull requests #403, #404 and #405 ([stage 1](24_design_decisions_and_realism_notes.md#2026-12-30--phase-9-the-independent-review--stage-1-orders-and-saves), [stage 2](24_design_decisions_and_realism_notes.md#2026-12-30--phase-9-the-independent-review--stage-2-recovery-and-reports), [stage 3](24_design_decisions_and_realism_notes.md#2026-12-30--phase-9-the-independent-review--stage-3-funding-rules)). The older faults they met are open items 165 to 175. 165, 166, 167 and 169 are mended since ([log](24_design_decisions_and_realism_notes.md#2026-12-30--after-the-independent-review--four-older-faults)); the others wait.

**Regenerate screenshots** of the trade ticket (`treasury-trade`, `treasury-trade-sale`), Treasury > Securities and Funding, Bank > Capital and the saves page (`comfortable-saves`) with those of Phase 12.

**Phase 10, M&A, comes next, on the owner's word alone.** What it needs first is at the end of the [Stage 36 handoff](#stage-36-handoff). What follows is the record of how Phase 9 was run.

**Phase 9 — Business Lines.** [9.P1 in 24 §7](24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-proposed-plan--business-lines-9p1) confirmed including [all six recommendations](OWNER_DECISIONS.md#phase-9-plan-and-stage-1--catalog-and-timing).
[Both batches](23_roadmap.md#phase-9--business-lines-xl-two-batches) remain. Estimates are 16 engine stages in A, 18 in B, one screens stage and acceptance.
[Stage 2 authority and lifecycle](24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-stage-2--authority-and-lifecycle) implemented under separate authority. [Trace and engine commands](../../denovo/README.md#phase-9-stage-2-business-authority).
All six [Stage 2 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50330775684) succeeded on [1b7b246f](https://github.com/CHarrisInvest/Bank-Analyzer/commit/1b7b246f2ed9767537d58656593f48ddd9927b98). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50330775684/job/155259686167) matched 2,167 Vitest and 88 Playwright passes once each.
[Stage 3 entity books](24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-stage-3--entity-books) implemented under separate authority. [Trace and engine commands](../../denovo/README.md#phase-9-stage-3-entity-books).
All six [Stage 3 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50343903977) succeeded at [9e388f0b](https://github.com/CHarrisInvest/Bank-Analyzer/commit/9e388f0be63d5a68bccb66ec32a532d3fbf6724c). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50343903977/job/155305875169) confirmed 2,182 Vitest and 88 Playwright passes once each.
[Stage 4 demand and operations](24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-stage-4--demand-and-operations) implemented under separate authority. [Trace and engine commands](../../denovo/README.md#phase-9-stage-4-demand-and-operations).
All six [Stage 4 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50382143098) passed on [afe1a214](https://github.com/CHarrisInvest/Bank-Analyzer/commit/afe1a2147b22ad894139c2fb7773132cc48ddec1). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50382143098/job/155439774286) confirmed exactly one pass per discovered case, 2,210 Vitest and 88 Playwright.
[Stage 5 profitability and exits](24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-stage-5--profitability-and-exits) implemented under separate authority. [Examples and engine commands](../../denovo/README.md#phase-9-stage-5-profitability-and-exits).
All six [Stage 5 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50397153294) passed on [c3aa76b9](https://github.com/CHarrisInvest/Bank-Analyzer/commit/c3aa76b959886bf1c95b77d1bc392df1560673ce). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50397153294/job/155492126268) matched 2,226 Vitest and 88 Playwright passes once each.
[Stage 6 mortgage banking](24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-stage-6--mortgage-banking) implemented under separate authority. [Examples and engine commands](../../denovo/README.md#phase-9-stage-6-mortgage-banking).
All six [Stage 6 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50404671451) passed on [59ef83a8](https://github.com/CHarrisInvest/Bank-Analyzer/commit/59ef83a845f0e1ab1021e0d987e9ade400526215). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50404671451/job/155517659198) matched 2,245 Vitest and 88 Playwright passes once each.
[Stage 7 mortgage servicing](24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-stage-7--mortgage-servicing) implemented under separate authority. [Example and commands](../../denovo/README.md#phase-9-stage-7-mortgage-servicing).
All six [Stage 7 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50411343584) passed on [b19e79df](https://github.com/CHarrisInvest/Bank-Analyzer/commit/b19e79df5bb6518b97c48163a79659ca24effcb2). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50411343584/job/155539938656) matched 2,262 Vitest and 88 Playwright passes once each. Outlook fan 10.85 s.
[Stage 8 SBA desk](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-8--sba-desk) implemented under separate authority. [Example and commands](../../denovo/README.md#phase-9-stage-8-sba-desk).
All six [Stage 8 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50420846374) passed on [6a67ee80](https://github.com/CHarrisInvest/Bank-Analyzer/commit/6a67ee80c4649ffdf949cf0c21b6f3719867121e). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50420846374/job/155571942701) matched 2,293 Vitest and 88 Playwright passes once each. Outlook fan 9.83 s.
[Stage 8 SBA corrective pass](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-8--sba-corrective-pass) authorized in the same session. [Evidence and assumptions](../../denovo/README.md#independent-7a-cash-checks).
All six [corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50425461602) passed on [1ce6d63a](https://github.com/CHarrisInvest/Bank-Analyzer/commit/1ce6d63a86dfdd11456d19d82ea5bd1116064b0f). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50425461602/job/155587206889) matched 2,306 Vitest and 88 Playwright passes once each. Outlook fan 10.55 s.
[Stage 9 treasury management](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-9--treasury-management) implemented after 5 and 7. [Commands, cash checks and scale study](../../denovo/README.md#phase-9-stage-9-treasury-management).
All six [Stage 9 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50432104999) passed on [6d94112f](https://github.com/CHarrisInvest/Bank-Analyzer/commit/6d94112f7ad5fed6cd26a0cb4da4fb207a58264b). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50432104999/job/155609486780) matched 2,324 Vitest and 88 Playwright passes once each. Outlook fan 11.13 s.
[Stage 9 treasury corrective pass](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-9--treasury-corrective-pass) authorized separately for all four findings. [CLI checks and cash limits](../../denovo/README.md#treasury-corrective-cases).
All six [Stage 9 corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50435856368) succeeded on [5dff74ab](https://github.com/CHarrisInvest/Bank-Analyzer/commit/5dff74ab53f7a543d3cf8ad48980d4111640364c). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50435856368/job/155621724301) matched 2,334 Vitest in 166 files and 88 Playwright in 11 exactly once. Outlook fan 15.563 s.
[Stage 10 agent cards](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-10--agent-cards) completed under separate authority after 9. See [commands and hand examples](../../denovo/README.md#phase-9-stage-10--agent-cards).
All six [Stage 10 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50440846221) succeeded at [f6e7843e](https://github.com/CHarrisInvest/Bank-Analyzer/commit/f6e7843e932aaa9172683ed136df0f6645a6a121). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50440846221/job/155637828192) reconciled 2,346 Vitest in 167 files and 88 Playwright in 11, once each.
[Stage 11 own cards](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-11--own-cards) implemented under separate authority. [Command and calculations](../../denovo/README.md#phase-9-stage-11--own-cards).
All six [Stage 11 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50445272027) succeeded at [0750ce61](https://github.com/CHarrisInvest/Bank-Analyzer/commit/0750ce613450e8ea5adad2a899ef2ba8afe3b4e4). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50445272027/job/155652106124) matched 2,359 Vitest in 168 files and 88 Playwright in 11 exactly once.
[Stage 11 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-11--own-cards-corrective-pass) separately authorized for the three findings. [Evidence and calculations](../../denovo/README.md#issuing-corrective-cases).
All six [Stage 11 corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50478586685) succeeded at [a57b7857](https://github.com/CHarrisInvest/Bank-Analyzer/commit/a57b7857c3d55b339aa29eb5822c2c86f673afb8). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50478586685/job/155756473533) matched 2,366 Vitest in 168 files and 88 Playwright in 11, exactly once.
[Stage 12 Trust](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-12--trust) implemented under separate authority after Stage 7. [Command and calculations](../../denovo/README.md#trust-example).
All six [Stage 12 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50485761554) succeeded at [1d9e0777](https://github.com/CHarrisInvest/Bank-Analyzer/commit/1d9e0777c6febe31da110c0cd99efcf8f279c999). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50485761554/job/155778715272) matched 2,379 Vitest in 169 files and 88 Playwright in 11 exactly once.
[Stage 12 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-12--trust-corrective-pass) separately authorized for all three findings. [Hand calculations](../../denovo/README.md#trust-corrections).
All six [Trust corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50499882825) passed at [addcf582](https://github.com/CHarrisInvest/Bank-Analyzer/commit/addcf582e715d78912ff505ca4da1e9865aa975a). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50499882825/job/155822084923) counted 2,383 Vitest across 169 files and 88 Playwright across 11 exactly once.
[Stage 13 Wealth](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-13--wealth) implemented under separate authority after Stage 12. [Command and calculations](../../denovo/README.md#wealth-example).
All six [Stage 13 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50507092888) passed at [33dfcc4a](https://github.com/CHarrisInvest/Bank-Analyzer/commit/33dfcc4ae809242ce11f6e107ec4edf0c7e9b65c). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50507092888/job/155844341537) matched 2,398 Vitest across 170 files and 88 Playwright across 11 exactly once.
[Stage 13 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-13--wealth-corrective-pass) separately authorized for the three findings and integration coverage. [Worked examples](../../denovo/README.md#wealth-corrections).
All six [Stage 13 corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50520360965) succeeded at [63d00e67](https://github.com/CHarrisInvest/Bank-Analyzer/commit/63d00e67d63bc6c78800e412875cd4eb48a91d4e). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50520360965/job/155885733554) confirmed 2,409 Vitest in 171 files and 88 Playwright in 11 exactly once.
[Stage 14 Brokerage](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-14--brokerage) implemented after 13 under separate authority. [Command and hand checks](../../denovo/README.md#brokerage-example).
All six [Stage 14 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50531989004) passed at [642e9fc0](https://github.com/CHarrisInvest/Bank-Analyzer/commit/642e9fc09410ed27fb3d88308f7f147ae402c2bb). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50531989004/job/155921561595) confirmed 2,425 Vitest in 172 files and 88 Playwright in 11 exactly once.
[Stage 14 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-14--brokerage-corrective-pass) independently authorized for all three findings and three checks. [Worked examples](../../denovo/README.md#brokerage-corrections).
All six [Brokerage corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50544018310) succeeded at [04718726](https://github.com/CHarrisInvest/Bank-Analyzer/commit/047187264f405d5a1e6c52316298a2db7c90095d). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50544018310/job/155959566168) matched 2,435 Vitest in 173 files and 88 Playwright in 11 once each.
[Stage 15 Agency](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-15--agency) implemented after 13–14. [Worked examples](../../denovo/README.md#agency-example).
All six [Stage 15 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50549987997) succeeded at [6edec9aa](https://github.com/CHarrisInvest/Bank-Analyzer/commit/6edec9aa468d8c5697291eda17d50f2d6f669fe6). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50549987997/job/155978232736) confirmed 2,455 Vitest in 174 files and 88 Playwright in 11 once each.
[Stage 15 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-15--agency-corrective-pass) separately authorized for all four findings and the additional checks. [Worked examples](../../denovo/README.md#agency-corrections).
All six [Agency corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50555399779) passed at [8406feea](https://github.com/CHarrisInvest/Bank-Analyzer/commit/8406feeaa3d983193881511cba4ecd2b796a3795). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50555399779/job/155995062547) matched 2,464 Vitest in 174 files and 88 Playwright in 11 exactly once. Outlook fan 16.487 s.
[Stage 16 Equipment Leasing](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-16--equipment-leasing) implemented after 7 and 15. [Worked examples and Batch A](../../denovo/README.md#equipment-leasing).
All six [Stage 16 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50564094786) passed on `24377143`. The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50564094786/job/156022618362) verified 2,478 Vitest and 88 Playwright once each.
[Stage 16 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-16--equipment-leasing-corrective-pass) covers all nine findings.
All six [corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50570152840) succeeded at [f0e6c075](https://github.com/CHarrisInvest/Bank-Analyzer/commit/f0e6c0751413e86d215a93f0575dac327bf2ad26). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50570152840/job/156043061091) matched 2,488 Vitest in 176 files and 88 Playwright in 11 once each. Batch A timed out at 22.341 s and passed on failed-job retry at 19.005 s under the unchanged 20 s limit. Local Batch A took 17.513 s.
[Stage 17 Broker-dealer subsidiary](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-17--broker-dealer-subsidiary) begins Batch B after 14 and 16 on the common engine. [Dealer CLI and worked reconciliation](../../denovo/README.md#broker-dealer-subsidiary).
All six [Stage 17 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50576146457) passed at [d2f26908](https://github.com/CHarrisInvest/Bank-Analyzer/commit/d2f269085a506fa9e3e8895004c5332b8100170a). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50576146457/job/156059985212) confirmed 2,501 Vitest in 177 files and 88 Playwright in 11 once each. Batch A 16.626 s and outlook fan 13.694 s. No retry.
[Stage 17 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-17--broker-dealer-corrective-pass) covers delivery marks, exit proceeds and funded payback. [Worked comparisons](../../denovo/README.md#broker-dealer-corrections).
All six [Stage 17 corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50583176391) succeeded at [afb174bb](https://github.com/CHarrisInvest/Bank-Analyzer/commit/afb174bbc27985955ea9c53c0fdd0ec2398b97b6). The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50583176391/job/156089059605) matched 2,509 Vitest in 178 files and 88 Playwright in 11 once each. Batch A timed out at 24.059, 21.373, 24.770 and 24.218 s. Fourth failed-job retry passed at 17.838 s under the same 20 s limit. Outlook fan 15.263 s.
[Stage 18 Correspondent banking](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-18--correspondent-banking) follows Stage 16 and the common engine. [Worked book, study and timings](../../denovo/README.md#correspondent-banking).
Original Stage 18 at [504ad2e2](https://github.com/CHarrisInvest/Bank-Analyzer/commit/504ad2e2fac340a2a1eacaaceaa485fd47484522) passed all six [jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50618721338) after two failed-job retries. [Consolidation](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50618721338/job/156196582384) confirmed 2,524 Vitest and 88 Playwright cases once each.
[Stage 18 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-18--correspondent-banking-corrective-pass) covers accepted obligations, estate settlement, credit status, placements, independent reconciliation, funded economics and the inherited Batch A timing risk.
All six [Stage 18 corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50639512045) passed at [35f7ea60](https://github.com/CHarrisInvest/Bank-Analyzer/commit/35f7ea601ed624304297aebd46e54aa6b7a03190), parent 504ad2e2. The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50639512045/job/156257776612) confirmed 1,308 + 1,240 Vitest in 180 files and 44 + 44 Playwright in 11 once each. No retries observed. Batch A 17.293 s, outlook fan 10.650 s and national plan 7.8 s.
[Stage 19 Mortgage warehouse lending](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-19--mortgage-warehouse-lending) follows 6 and corrected 18 on the common engine. [Worked book, study and timings](../../denovo/README.md#mortgage-warehouse-lending).
The [Stage 19 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-19--warehouse-corrective-pass) passed [six GitHub jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50659264313) at `57b12d4d` with [one pass per case](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50659264313/job/156322237893). Batch A took 12.391 s locally, 11.335 s independently, [21.788 s against 20 s](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50659264313/job/156318147920) on unit2 and [18.499 s on retry](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50659264313/job/156320438909). No implementation, timeout or coverage change.
[Stage 20 Asset-based lending](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-20--asset-based-lending) follows corrected 19 on the common engine. [Worked evidence and verification](../../denovo/README.md#asset-based-lending).
Stage 20 passed all six [GitHub jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50668791900) at [d5942ac9](https://github.com/CHarrisInvest/Bank-Analyzer/commit/d5942ac9f03440e8ae03eeb1f7079bde11d4f0fe) over 57b12d4d. [Exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50668791900/job/156351640047) for 1,334 + 1,270 Vitest and 44 + 44 Playwright. Batch A took 12.286 s locally, [21.529 s against 20 s](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50668791900/job/156347870816), 10.906 s independently and [13.651 s on retry](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50668791900/job/156350196701). No code, coverage or timeout change for that retry.
[Stage 20 ABL corrective pass](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-20--abl-corrective-pass) covers interrupted settlement and precision only. [Worked examples](../../denovo/README.md#abl-corrective-pass).
All six [corrective jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50676389433) passed at 6e89cb68 on attempt one. The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50676389433/job/156373318510) confirmed 1,334 + 1,289 Vitest cases and 44 + 44 Playwright cases exactly once. Batch A 14.755 s, outlook fan 11.124 s, national plan 10.2 s.
[Stage 21 NDFI](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-21--ndfi) follows corrected 19–20. [Reconciliation, economics and timings](../../denovo/README.md#fund-finance-and-specialty-lending).
All [six Stage 21 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50682300056) passed at d9eee42b over 6e89cb68 on attempt two. [Exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50682300056/job/156394391779) for 1,358 + 1,289 Vitest, 44 + 44 Playwright. Batch A took 11.476 s locally, 22.005 s against 20 s on GitHub, 11.413 s independently and 16.988 s on failed-job retry. Fan 8.601 / 16.992 s, national plan 9.6 / 8.0 s, forecast 117.10 ms and preview 148.96 ms. No corrective commit, timeout or coverage change.
[Stage 22 BaaS and custody](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-22--baas-and-custody) follows the common engine, 10–11 and corrected 18. [Worked cases and measurements](../../denovo/README.md#baas-and-custody).
[Stage 22 passed on GitHub](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50689347927) on attempt one. [All six jobs and exactly-once reconciliation](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50689347927/job/156414201874) at 7abc48b2. Batch A 14.631 s, fan 14.261 s, national plan 11.2 s. Retain the Stage 21 timeout at 22.005 s and retry at 16.988 s.
[Stage 23 Merchant](24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-23--merchant) follows the common engine, corrected cards and Stage 22. [Worked cases and measurements](../../denovo/README.md#merchant-services).
Stage 23 [passed all six GitHub jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50694801779) at 82b12053 over 7abc48b2. [Exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50694801779/job/156433772447) for 1,394 + 1,294 Vitest and 44 + 44 Playwright. Batch A [timed out at 21.054 s](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50694801779/job/156430053591) and [passed at 16.266 s](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50694801779/job/156432273069) on the failed-job retry at the unchanged 20 s limit. Fan 11.647 s, national plan 8.4 s. No corrective commit.
[Stage 24 Securitization](24_design_decisions_and_realism_notes.md#2026-12-21--phase-9-stage-24--securitization) follows common 1–5, corrected mortgages, servicing, own cards and equipment. [Worked examples and measurements](../../denovo/README.md#securitization).
Stage 24 [passed all six GitHub jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50701444423) at a5278538 over 82b12053. [Batch A](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50701444423/job/156451016336) timed out at 20.924 s. [Failed-job retry](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50701444423/job/156453786843) passed at 15.927 s without code or timeout changes. Fan 17.700 s, national 8.1 s. [Consolidation](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50701444423/job/156455556575) confirmed 1,394 + 1,316 Vitest in 188 files and 44 + 44 Playwright in 11 exactly once.
[Stage 24 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-21--phase-9-stage-24--securitization-corrective-pass) supersedes pricing, servicing discharge and economic results. [Reconciliation and timings](../../denovo/README.md#securitization-corrective-pass).
The Stage 24 correction at bec3e12c over a5278538 [passed all six GitHub jobs on attempt one](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50708670651). [Consolidation](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50708670651/job/156475727458) proved Vitest 1,394 + 1,320 in 188 files and Playwright 44 + 44 in 11 exactly once. Batch A 17.443 s, outlook fan 12.698 s and national capital plan 9.1 s.
[Stage 25 Customer derivatives](24_design_decisions_and_realism_notes.md#2026-12-21--phase-9-stage-25--customer-derivatives) follows common 1–5, corrected Correspondent and ABL. [Worked examples, controls and verification](../../denovo/README.md#customer-derivatives).
Original Stage 25 at c43a3dc6 over bec3e12c [passed all six GitHub jobs on attempt one](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50717287750). [Exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50717287750/job/156502997176) 1,399 + 1,331 Vitest in 189 files and 44 + 44 Playwright in 11. Batch A 16.641 s, fan 12.084 s and national 9.0 s.
[Stage 25 corrective pass](24_design_decisions_and_realism_notes.md#2026-12-21--phase-9-stage-25--customer-derivatives-corrective-pass) updates participations, customer exposure, dealer repair and conditional pricing. [Reconciliation and timings](../../denovo/README.md#customer-derivatives-corrective-pass).
The Stage 25 correction at `49f92e1d` [passed all six jobs on attempt two](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50723807991) after the Batch A timeout. [Consolidation](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50723807991/job/156526489612) counted 2,740 Vitest and 88 Playwright cases once each. The [Phase 9 run](#phase-9-run-stages-2636) supersedes that stop.

Planning baseline on `de-novo` matched live [17c766aa](https://github.com/CHarrisInvest/Bank-Analyzer/commit/17c766aa850a01d7f6a4f4bd7dbf2fd1f41675f2) after switching from the clean environment checkout of #399.
All six [jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50296183581) passed. The [check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50296183581/job/155140614806) confirmed 2,096 Vitest and 88 Playwright cases once each.
Stage 1 started clean at [8f9def16](https://github.com/CHarrisInvest/Bank-Analyzer/commit/8f9def1660004890505469ec01775d3b7f80806d), matching the remote. Planning checks covered scope, references and a docs-only diff. The planning push was path-filtered and had no CI result.
Stage 1 added the isolated catalog and mortgage trace. Local `pnpm verify` passed 13/14 steps. The outlook fan exceeded 20 seconds, then passed in 16.48 seconds in the full two-worker rerun. After the step-cost schema correction, fresh discovery matched 2,136 Vitest and 88 Playwright passes once each. All eight layers, the financial checkpoints and both ordered hashes matched. Verified live `fea0b347` and [all six jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50312897707) at Stage 2 start. [Consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50312897707/job/155197778608) confirmed each of the same cases once. Mortgage example reproduced $500/$520 pretax.
Stage 1 W13 forecast +5.49%, preview +16.00%. Both relative comparisons passed. All six strict invocations failed on forecast, including all controls. Retain the samples and the separate profile finding in the Stage 1 record. Recheck on the accelerated laptop with the outstanding variability investigation.

**Stage 2.** Local verification 14/14. Fresh inventories reconciled 2,167 Vitest and 88 Playwright passes once each. W13 forecast −3.25%, preview +0.53%. Five strict forecast misses including all candidates. Retain the absolute issue for reference testing. Save v71, rule 14, same data, Consumer hashes `4de8276a083df04e` / `ba5c60f9675f12b6`. Removing the idle register recovers both v70 hashes below. No economic change in the control. Wider strategy and stability figures below remain inherited observations.
Stage 3 uses the signed authority and grants above. Use actual commitments to avoid charging the quote again. No pooling or implicit financing.

**Stage 3.** Local 14/14, 2,182 Vitest and 88 Playwright exactly once. Save v72, rule 15. No change to either Stage 2 idle hash, data or financial checkpoint. Initial W13 forecast failed +24.46% and preview rose 18.41%. After indexing account membership, the final comparison passed +12.05% / +10.67%, all six within strict limits. Keep earlier misses and variability in the reference investigation. No new policy choice pending.

**Stage 4.** Explicitly funded service teams compete for four fee pools. Carry forward actual product stocks, signed commitments, operating history, service queues and separate entity charges. Family stages must replace their service proxies once. Keep FTP, allocation, break-even and exits in Stage 5, live mortgage economics in 6–7 and wider AI reconciliation in 34. Buy remains a proposal through this stage. No new screens.
9.P1e found 463 positive fiduciary income records ($328,276,000) without a positive balance. The earlier estimate of about 500 December-only reporters and 0.35% of wealth remains unverified. Keep the missing balances unknown pending owner-machine paired filing checks and a coordinated data rebuild. No seed changes.
Local 14/14 with two Vitest workers. Fresh discovery matched 2,210 Vitest and 88 Playwright passes once each. Save v73, rule 16, unchanged data, Stage 2–3 idle hashes, financial checkpoints and severe plan shortfall. All six strict runs passed. W13 forecast +0.82%, preview +12.67%. The five-sample stage forecast took 175 ms, within the stage allowance. Keep the reference investigation open.

**Stage 5.** Closed postings and cost components feed line, product, segment and entity results. Use the elected allocation or compare both bases. Retain the independent branch hurdle, explicit unassigned amounts, separate tax returns and dated peer limits. Runoff preserves work and claims. A referral conversion requires its own review and commitment. A sale indication or Buy sensitivity never creates cash or a book. Actual transactions and closing remain Phase 10.
Save v74, rule 17, same data. DE-NOVO 24/120 hashes `bee5eca34a2ea3ad` / `6d9843a18f2b7f88`. Removing only the management archive reproduces both Stage 4 hashes and the financial checkpoints match.
Local verification passed 14/14 in 15.7 minutes. Fresh runtime discovery confirmed 2,226 Vitest and 88 Playwright passes once each. Both planning paths survived, with the severe target shortfall unchanged. All eight calibration layers passed with the inherited observations in the record.
Initial W13 forecast +21.74% failed, preview +14.00%. After sharing closing positions with valuation, forecast +8.39% and preview −4.76% passed. Keep the last 156.33 ms strict forecast miss and the 178 ms five-sample stage forecast in the reference investigation.
**Stage 6.** Save v75, rule 18. Optional mortgage desk, one signed product and channel at a time. Government lending uses the pooled HUD/VA product and separate USDA housing review. Home-state nonbank sourcing leaves loans in the bank. Issuer requirements and buyouts are modeled proxies. Existing HFI and released sales remain in place outside a mandate.
A $100k lock, $85k close and full forward leave $510 after both trades and one LO commission, before carry and desk costs. At 16 files, $11,687.50 all-in per loan. Base 100 bp misses, 250 bp crosses at 13 and pays back in month 16. The $250M and $500M figures remain advice.
Both Stage 5 hashes, data, checkpoints, mortgage gains, trailing results and the severe plan gap matched. All eight calibration layers passed with inherited exceptions. Mean 273.90 ms, worst quarter 556 ms, forecast 189 ms, preview 230 ms, save 25,372,493 bytes. The five-sample forecast exceeded strict.
One local verify recorded 12/13 in 11.4 minutes. Inline type imports failed lint and blocked units. Corrected the imports, passed full lint and ran the omitted two-worker suite independently. Typechecking and build passed. Outlook fan 10.69 s. Fresh discovery matched 2,245 Vitest and 88 Playwright passes exactly once.
W13 forecast 157.04 → 139.03 ms (−11.47%), preview 166.27 → 154.15 ms (−7.29%). Retain strict forecast misses of 157.04 and 159.44 for Stage 5 and 162.80 for Stage 6. The relative gates passed. Keep earlier results and Phase 12 reference work.
**Stage 7.** Save v76, rule 19. Separate servicing review, bank rights, BHC subservicing and external custody. Release by default. Owner keeps advances and issuer exposure. Surrender brings no proceeds. Preserve the 5,000-loan advisory and W8 prices. Conventional 25 bp crosses at 1,237 files, 4,000 recover the illustrative outlay in month 6. Actual affiliate transfers and marketplace pricing remain outside this engine.
[Stage 7 evidence](24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-stage-7--mortgage-servicing) follows $3,766,811.03 through discharge including $1,092.77 advanced, $54.64 written off and $45,786.63 of rights fully expensed. Company net −$4,336,389.37 ties across 28 closes.
One local verify passed 14/14 in 14.9 minutes. Fresh discovery matched 2,262 Vitest and 88 Playwright passes exactly once. Outlook fan 9.83 s. Both backtests and eight layers passed with inherited diagnostics and build warnings.
Unchanged data `2026-06-30-ba8e91da0b`, 24/120 hashes `bee5eca34a2ea3ad` / `6d9843a18f2b7f88`, checkpoints, sales, trailing results and severe plan gap. Both paths survived. No re-pin.
Mean 263.59 ms, worst quarter 794 ms, forecast 170 ms, preview 175 ms, save 25,372,493 bytes. Stage forecast above strict 150 ms. Keep 15-sample acceptance medians and all budgets unchanged.
W13 forecast +10.24% and preview +2.07%. All six strict passes reproduced the prior 120-month hash. Retain every earlier miss and 8.15.11.
**Stage 8 before correction.** Save v77, rule 20. Programs retains the lender approval. The desk earns PLP and sells only eligible new 7(a) guarantees by instruction. Keep uninsured credit, annual lender cost and servicing duties through runoff. Preserve 504 first liens and USDA approval. The SBA fee and spread sources still await owner verification.
The invented 39-file book delivers $3,654,532.95, recognizes $201,985.43 of gain and runs through index 209. Lifetime allocated line pretax −$560,588.80. Company net $13,803,353.33 reconciled over 210 closes. Annual base crossing 21 files, full-capacity payback month 6. Twenty remains advice. Preserve the frozen assumptions, pooled timing limits and Phase 10 transaction boundary.
One local verify passed 14/14 in 13.5 minutes. Fresh discovery matched 2,293 Vitest in 165 files and 88 Playwright in 11 exactly once. Outlook fan 9.66 s. Both historical backtests and all nine portable requirements passed. Keep diagnostic flags and build warnings.
Data 2026-06-30-ba8e91da0b, 24/120 hashes bee5eca34a2ea3ad / 6d9843a18f2b7f88, checkpoints, trailing metrics, mortgage sales and severe plan gap unchanged. Both paths survived. No re-pin.
Mean 245.15 ms, worst quarter 574 ms, forecast 124 ms, preview 158 ms, save 25,372,493 bytes. Six strict W13 passes, forecast +2.62%, preview +4.33%. Last forecast median 149.74 ms. Preserve timing variability, all earlier misses, strict acceptance limits and 8.15.11.
**Stage 8 corrective pass.** Save v78, rule 21. No migration. Per-position discount schedules, prior forecast volume and costs, identified guarantee receipts and a second transfer eligibility check at settlement. Only actual files qualify or restore PLP. Preserve residual duties on a refused transfer.
All four cases failed independently on 6a67ee80. The same 39-file fixture now earns $59,794.63 of discount and applies $1,611.14 against default losses. No change to delivery cash or gain. Across 210 closes, allocated SBA pretax −$560,462.87 and company NI $13,803,481.46. Pooled allocations, prepayment estimates, pricing judgments and source checks remain open as documented.
Local 14/14 in 12.7 minutes. Fresh discovery confirmed 2,306 Vitest and 88 Playwright passes once each. Outlook fan 9.83 s. All eight calibrations and the shipped replay passed. Unchanged data, ordered hashes and financial checkpoints.
Ten-year run 240.10 ms mean month, 457 ms slowest quarter-end, 131 ms forecast, 145 ms preview, 25,372,493 compressed bytes.
W13 six strict passes. Forecast 118.38 → 118.33 ms (−0.04%), preview 139.58 → 138.70 ms (−0.63%). Retain earlier timing misses, diagnostics and reference-machine obligations.

**Stage 9.** Save v79, rule 22. No migration. The eight treasury modules use paid commercial checking relationships, one analysis credit, existing service capacity and the bank ledger. Customer repos share the collateral pool. Fund sweeps leave the bank. Full branches can rent boxes separately.
The invented desk clears 21.309 mandates, attaches 1.149 equivalents and collects $124.56 at 19. $534,888.25 repo, $595,837.15 outside fund and both returns reconcile. Discharge at 24. Trailing line −$11,501.37 or −$8,725.67, company net −$1,043,609.55 either way. At zero rates with repo the base crossings are 24 Partner and 88 Build. Across 216 cases, 52 cannot break even.
Retain segment averages, modeled collected funds, monthly rolls, portfolio haircuts, fixed-mix sensitivities, small capital denominators and office-space estimates as limitations. Earlier W8 judgments, Stage 8 limitations, timing misses, source checks, calibration differences and 8.15.11 remain open.
One local chain 13/14 in 13.6 minutes. Of 2,324 Vitest cases one still required v78. Corrected it to v79, preserved the original failure. Separate probes caught a bill skipped during partial restart and box costs incorrectly scaling with deposits at branch break-even. Both fixed. Sim typecheck, focused lint and 48 cases passed again. Full unit rerun and fresh discovery matched 2,324 Vitest in 166 files and 88 Playwright in 11 exactly once. Fan 9.30 s, rerun 10.24 s.
All eight layers plus shipped replay passed. Same data, ordered hashes, financial checkpoints, mortgage sales and inherited stress findings. No re-pin. Mean month 232.72 ms, worst quarter 699 ms, forecast 168 ms (above strict 150, inside stage 225), preview 187 ms and 25,372,493 compressed bytes.
Initial W13 six passes. Forecast 113.50 → 119.63 ms (+5.40%), preview 136.34 → 135.86 ms (−0.35%). Repeated on the corrected revision to investigate timing. Forecast 111.68 → 118.59 ms (+6.19%), preview 137.20 → 132.40 ms (−3.50%). All three corrected runs passed. Third unchanged baseline forecast missed strict at 156.53 ms. See 24 §7 for every sample.

**Stage 9 corrective pass.** Save v80, rule 23. No migration. All four starting failures reproduced. Preserve service workload without billing new switches. Weight relationship benefits by actual use. Stop blocked capture and foreign items even during runoff. Reserve all continuing teams and signed costs before optional transfers. No new decision pending.
Revised invented path at 19 keeps $124.56 receipts, $534,888.25 repo and $1,962.97 interest. At 20 the new relationship effect gives $586,279.75 in external funds. Return at 21, runoff at 22, transfer at 23, discharge at 24. Trailing line −$11,414.92 or −$8,697.64. Consolidated −$1,043,127.81 either way. The separate exit example accepts $976,626.13 and rejects one cent more.
One local verification 14/14 in 12.9 minutes. Discovery matched 2,334 Vitest in 166 files and 88 Playwright in 11 once each. Outlook fan 9.35 s. Eight layers and shipped replay passed. No change to data, pins, inactive economics or inherited findings. Ordered 24/120 hashes bee5eca34a2ea3ad / 6d9843a18f2b7f88. Mean month 241.35 ms, maximum quarter 540 ms, forecast 132 ms, preview 152 ms and 25,372,493 compressed bytes.
W13 six strict passes. Forecast 116.07 → 122.12 ms (+5.21%), preview 136.68 → 151.72 ms (+11.00%). All samples in 24 §7. Preserve prior timing misses and outstanding Stage 9 modeling, calibration and source limitations.

**Stage 10.** Save v81, rule 24. [9.10.1–12](OWNER_DECISIONS.md#phase-9-stage-10--agent-cards). Issuer owns all credit. New distribution channels, household holding, activation bounty and eligible spend share. The only bank asset is unsettled compensation.
Year two 521.35 wins, 417.08 activations. $431.32 CAC above B on 79.35 incremental wins. Organic break-even 990 vs initial 700–850 after dormancy and reviews. No live crossing in six cases. Retain all misses. Pretax −$64,375.27 revenue / −$60,087.88 RWA. Runoff at 24, refused transfer 25, clean transfer 26, discharge 27.
Data 2026-06-30-ba8e91da0b unchanged. Ordered 24/120 hashes 2695f9b2009f2386 / c58c467d841d4490. Removing appended slots alone restored bee5eca34a2ea3ad / 6d9843a18f2b7f88. No migration or economic change to the inactive control.
Preserve expected-count limitations, unidentified peer fee mix, modeled customer fit, wallet use, immediate activation or dormancy, incident proxy and frozen issuer judgments. Own issuing and payables follow in Stage 11. No dedicated screens. Linux Chromium themes reviewed for Marketing and Customers. Include affected Windows references in the existing screenshot work.
All six W13 strict passes. Forecast 126.55 → 130.44 ms (+3.07%), preview 154.80 → 143.21 ms (−7.49%). See 24 §7 for samples and prior variability.
One local verification 14/14 in 13.3 minutes. Fresh discovery matched 2,346 Vitest in 167 files and 88 Playwright in 11 once each. Outlook fan 11.001 s. Both backtests, all eight layers and shipped replay passed. Mean month 238.33 ms, maximum quarter 411 ms, forecast 127 ms, preview 175 ms and 25,372,585 compressed bytes. The four Phase 8 corrections passed. The nine earlier CLI examples matched 5dff74ab byte for byte. Keep the prior financial checkpoints, calibration differences, build warnings, source verification and acceptance work.

**Stage 11.** Save v82, rule 25. [9.11.1–12](OWNER_DECISIONS.md#phase-9-stage-11--own-cards).
Any-scale processor, tier assignments, reviews, consumer and business purchase credit, fees, rewards, collections, funded CECL and cancellable lines. 150 agent relationships switched at 24 with no incoming principal. New purchases stop at 48, duties discharged at 114. Integrated payables bills delivered items only with active commercial cards.
Year four $525.94 opening CAC above B. $2,300,301.44 funded and $5,538,565.88 unused. Pretax −$251,335.20 / −$239,649.54 under the two overhead allocations. Keep the independent 1,100–1,600 miss at 3,944 and all six unattainable live curves. Expected counts, pooled income and credit, immediate activation or dormancy, modeled wallet, incident proxy and unidentified income remain. No real processor feed or marketplace closing.
Local 14/14 in 793.816 s. Fresh inventories matched 2,359 Vitest in 168 files and 88 Playwright in 11 exactly once. Outlook fan 9.006 s. All eight calibration layers and the pinned replay passed. Same data 2026-06-30-ba8e91da0b and 24/120 hashes `2695f9b2009f2386` / `c58c467d841d4490`. Checkpoints unchanged. Mean 252.40 ms, max quarter 535 ms, forecast 140 ms, preview 158 ms, save 25,372,585 bytes. Six strict W13 passes. Forecast −9.15%, preview −4.02%. Keep previous timing misses and reference investigation. [Record and samples](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-11--own-cards).

**Stage 11 corrective pass.** Save v83, rule 26. [9.11.13–15](OWNER_DECISIONS.md#phase-9-stage-11--own-cards-corrective-pass). End renewal charges when privileges stop, preserve prior settlements, limit payables attachment and credit to eligible clients and retain delivered ACH. Reconstruct grace, pricing, refunds and underwriting evidence on load. Expiry and runoff remove $2,186.94 and $827.13 of fees. Payables-only basis $1,733,738.48. Mutated grace rejected. No new economic assumptions.
Local 14/14 in 836.65 s. Fresh inventories matched 2,366 Vitest in 168 files and 88 Playwright in 11 exactly once. Eight layers, ordered hashes and checkpoints unchanged. Mean 279.01 ms, maximum quarter 515 ms, forecast 164 ms, preview 177 ms, save 25,372,585 bytes. Six isolated strict passes. W13 forecast −7.96%, preview +5.52%. Retain the five-sample forecast above 150 ms in the reference investigation. [Record and samples](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-11--own-cards-corrective-pass).

**Stage 12 Trust.** Save v84, rule 27. [9.12.1–9](OWNER_DECISIONS.md#phase-9-stage-12--trust).
Bank powers and qualified staffing precede billable work. Reuse the wealth contest and preserve the national replacement and unknown balances under 9.4.2. Trust owns its mandates, sponsor relationships and internal funds. Stage 13 must exclude them from duplicate acquisition, pricing and returns. No RIA, networking, advisory model, separate wealth score or screens here.
The $250k personal study missed both bands at 240 accounts. Preserve the $3,825 monthly shortfall and the actual trailing overhead sensitivity. W13 forecast +4.84%, preview +1.50%. All six strict forecasts exceeded 150 ms on this Xeon including the baseline. Keep strict acceptance and 8.15.11 work outstanding.
The one local verification chain stopped at step 12 after 11 passes in 866.25 s. Forecast 265 ms over 225 ms, identical isolated replay passed at 215 ms. Both backtests, all eight layers, nine portable requirements and the four Phase 8 corrections passed. Same hashes `2695f9b2009f2386` / `c58c467d841d4490`, save 25,372,585 bytes.
Standalone build passed. Three-worker Chromium timed out on national capital planning. Full two-worker suite passed without timeout changes. Fresh discovery matched 2,379 Vitest in 169 files and 88 Playwright in 11 exactly once. Keep the local chain miss and [all W13 measurements](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-12--trust).

**Stage 12 Trust corrective pass.** Save v85, rule 28. [9.12.10–12](OWNER_DECISIONS.md#phase-9-stage-12--trust-corrective-pass).
Track internal holdings through interruption and runoff. Month 51 retains $13,065,376.01 inside managed assets, with no new fee. Check returns against the economy and retained close evidence. Rebuild capacity from the actual team, technology and ramp. Live curves use 146.036916 mandates at month 50, with −$117,792.59 current pretax. All six capacity curves still miss. The independent study and trailing reports are unchanged.
Keep the expected cohorts, age and duration proxies, pooled attrition, fixed allocation assumptions, calibration and 8.15.11 work. Owner-machine filing verification remains outstanding for 463 unpaired filings totaling $328,276,000. Stage 13 must preserve Trust ownership through unbilled periods.
W13 forecast 179.67 → 162.29 ms (−9.67%), preview 207.20 → 194.34 ms (−6.21%). All six strict forecasts exceeded 150 ms. Keep the reference-machine investigation and strict limits.
Local verification passed 14/14 in 1,252.321 s. Fresh inventories matched 2,383 Vitest in 169 files and 88 Playwright in 11 exactly once. Outlook fan 16.027 s. Same data, ordered hashes, financial checkpoints and 25,372,585 compressed bytes. Mean 298.04 ms, maximum quarter 631 ms, forecast 171 ms and preview 198 ms. Both historical backtests, all eight calibration layers and nine portable requirements passed. Keep the existing diagnostics and build warning.

**Stage 13 Wealth.** Save v86, rule 29. [9.13.1–11](OWNER_DECISIONS.md#phase-9-stage-13--wealth).
Keep provider accounts out of managed AUM. Preserve the separate Trust and Wealth books and the unresolved $328,276,000. Only a licensed external broker under signed networking terms earns the outside gross. No brokerage product tree or internal dealer authority. Registration, funding and actual qualified service remain separate. In the three invented examples at 25 the 35% introduction route earned $1,790.01 pretax, bank advice lost $107,574.79 and the holding-company RIA lost $46,842.40. Keep high claim-based returns, frozen band misses and underfunded exit risk. Stage 14 must preserve single ownership, returns, fees and relationship attribution.
W13 forecast 178.67 → 182.67 ms (+2.24%), preview 198.65 → 190.67 (−4.02%). All six stricter forecasts missed 150 ms. Keep earlier misses and 8.15.11 open before release-candidate sign-off and launch.
Local chain 13/14 in 1,228.225 s. Treasury policy expected save 85. After correcting that assertion, the full unit retry passed in 611.75 s. Fresh discovery matched 2,398 Vitest across 170 files and 88 Playwright across 11 exactly once. Outlook fan 16.216 s and 13.646 s. Both backtests, all eight layers and nine portable requirements passed. Same checkpoints, trailing profitability, capital paths and ordered hashes `2695f9b2009f2386` / `c58c467d841d4490`. No re-pin. Mean 291.60 ms, maximum quarter 586 ms, forecast 179 ms, preview 198 ms and 25,372,585 compressed bytes. Keep all 12 marked observations and the build warning. [Record and W13 samples](24_design_decisions_and_realism_notes.md#2026-12-19--phase-9-stage-13--wealth).

**Stage 13 Wealth corrections.** Save v87, rule 30. [9.13.12–15](OWNER_DECISIONS.md#phase-9-stage-13--wealth-corrective-pass).
Count household introductions before conversion to finite county units. Gate incremental fund revenue by commissioning and limit payback to known authority. A signed provider asset review can terminate networking early. Preserve outside ownership, reversals, claims and continuing service costs. At 25 the private loss increases $5.66 to $107,580.45 with the corrected relationship attribution. Keep the unchanged AUM, fee and independent study results.
W13 forecast 159.15 → 159.85 ms (+0.44%), preview 180.44 → 183.13 ms (+1.49%). All six strict runs exceeded 150 ms on forecast. Keep the previous results and Phase 12 investigation.
Local verification passed 14/14 in 1,230.725 s. Fresh discovery matched 2,409 Vitest across 171 files and 88 Playwright across 11 exactly once. Outlook fan 17.235 s. Both backtests, all eight layers and nine portable requirements passed. Same data, hashes, financial checkpoints, capital paths, diagnostics and 25,372,585 compressed bytes. Mean 296.71 ms, maximum quarter 598 ms, forecast 212 ms and preview 215 ms. Keep the earlier strict misses, build warning, grouped household assumptions, unresolved filing work and 8.15.11.

**Stage 14 Brokerage.** Save v88, rule 31. [9.14.1–13](OWNER_DECISIONS.md#phase-9-stage-14--brokerage).
Signed networking elections retain partner custody, margin and crypto. Bank books take brokered sweeps and controlled securities-based lines. ID 28 covers the licensed annuity desk only. At month 25 the staffed example loses $117,954.65 pretax. Keep the lean comparison separate, grouped ownership and fixed-allocation limitations, contractual review, calibration misses and unresolved 463 filings / $328,276,000. Preserve the Agency boundary, own dealer in 17 and actual transactions in Phase 10.
W13 forecast 125.78 → 132.87 ms (+5.64%), preview 148.00 → 154.25 ms (+4.22%). First candidate forecast missed 150 ms. Retain prior misses, local and browser failure history and reference work for Phase 12.
Local verify 13/14 in 919.637 s. Fixed the stale save 87 assertion. The full unit rerun passed in 464.74 s. Fresh discovery confirmed 2,425 Vitest in 172 files and 88 Playwright in 11 exactly once. Both backtests, eight layers and nine portable requirements passed. Unchanged hashes, financial checkpoints and 25,372,585 bytes. Mean 274.37 ms, maximum quarter 440 ms, forecast 151 ms, preview 157 ms.

**Stage 14 Brokerage corrective pass.** Save v89, rule 32. [9.14.14–19](OWNER_DECISIONS.md#phase-9-stage-14--brokerage-corrective-pass). Keep called deficiencies in arrears, limit sales to surviving pledged stock, refresh linked ownership evidence and bill partial new robo principal. Preserve signed prices and quote added service separately. Full-robo trading stops at commissioning. Study 778 crossings, 1,010 unattainable and 622 sustained recoveries. Live pretax −$117,954.67 and −$116,611.43. All six strict W13 runs passed. Forecast 121.12 → 121.20 ms (+0.07%). Preview 142.09 → 153.08 ms (+7.73%).
Local verification passed 14/14 in 848.252 s. Fresh discovery matched 2,435 Vitest in 173 files and 88 Playwright in 11 exactly once. Outlook fan 9.296 s. Both backtests, eight calibration layers and nine portable requirements passed. Same data, pins, financial checkpoints and 25,372,585 bytes. Mean 246.00 ms, slowest quarter 403 ms, forecast 140 ms, preview 171 ms. Keep build warning, timing history, 463 unresolved filings and 8.15.11.

**Stage 15 Agency.** Save v90, rule 33. [9.15.1–10](OWNER_DECISIONS.md#phase-9-stage-15--agency).
Local verify 14/14 in 1,201.495 s. Fresh discovery matched 2,455 Vitest in 174 files and 88 Playwright in 11 once each. Unchanged ordered hashes. Ordinary replay 307.83 ms mean, 501 ms maximum quarter, 203/258 ms forecast/preview, 25,372,585 bytes. Keep the timing misses and the two recovered browser timeouts.
Home licenses and signed appointments, credit and debt protection on retained files, one ID 28 channel, annual policies and carrier settlements. Keep the $3M advisory, all six live misses, grouped relationships and unpaid exits. All six strict forecast misses on both revisions remain recorded. W13 +1.78% forecast and +3.12% preview. Preserve source and timing follow-up, 8.15.11 and 9.P1. Stage 16 needs 7 and 15, including simultaneous Batch A replay. Keep own dealer in 17, underwriting in 29, industry in 34, screens in 35 and acceptance in 36.

**Stage 15 Agency corrective pass.** Save v91, rule 34. [9.15.11–15](OWNER_DECISIONS.md#phase-9-stage-15--agency-corrective-pass).
Convert paid acquisitions by product and channel. Recheck credit eligibility at renewal, attribute direct annuities to signed carriers and require reviewed replacement licenses, explicit restart and separate mandates after discharge. The $207.29 acquisition expense reconciles. The six fixed-team curves still miss. Keep the unchanged −$8,154.55 month-40 close and the 432-path study. W13 +1.45% forecast and −15.48% preview. Two strict forecast misses on each revision.
Local verification passed 14/14 in 1,020.290 s. Fresh discovery matched 2,464 Vitest in 174 files and 88 Playwright in 11 once each. Outlook fan 13.955 s. Both backtests, eight layers and nine portable requirements passed. Unchanged hashes, financial checkpoints and 25,372,585 bytes. Mean month 257.97 ms, slowest quarter 492 ms, forecast 135 ms, preview 153 ms. Preserve diagnostic and build warnings, unresolved evidence and Phase 12 timing work under 8.15.11.

**Stage 16 Equipment Leasing.** Save v92, rule 35. [9.16.1–12](OWNER_DECISIONS.md#phase-9-stage-16--equipment-leasing).
Use one funded intake, the bank or a permitted operating or BHC subsidiary, with title and separate tax timing. Preserve $500M advisory, fixed vintages, vendor limits, pooled material review, workout and utilization proxies. Keep residual proceeds distinct from delayed collateral recoveries and servicing transfer distinct from divestiture.
Month 23 investment $1,454,978.30, revenue/RWA pretax −$68,965.08 / −$72,804.64. All six live curves miss both ways. Independent study 317 crossings, 2,314 misses, 317 sustained recoveries. Discharge 63. The separate eleven-scope replay nets −$174,251.56 at 62, interrupts intake at 63 and continues servicing at 67. At 150 equipment and service balances are zero while SBA still holds $262,243.05.
The single two-worker verify passed 13/14 in 1,178.367 s. I changed the Partner oversight check during verification. Vitest loaded the new test with the previous module and failed one of 2,478 cases. Rechecked 38 affected cases, lint and simulator types. A clean full Vitest rerun took 560.75 s. Fresh discovery matched 2,478 Vitest in 175 files and 88 Playwright in 11 once each. Outlook fan 13.830 s under the unchanged 20 s limit. Both historical checks, eight layers and nine portable requirements passed. Ordered hashes and inactive economics unchanged. 276.47 ms mean, 553 ms max quarter, 194/200 ms forecast/preview, 25,372,585 bytes.
W13 before the Partner oversight change passed the relative gate (+4.36%, −2.64%). One strict forecast miss per revision. Preserve prior failures and recoveries, two opening, six failure and four operations marks, checking differences, the large chunk warning, 463 unresolved filings ($328,276,000), owner FDIC/SBA verification and 8.15.11. Stage 17 requires separate authorization.

**Stage 16 corrective pass.** Save 93, rule 36. [9.16.13–21](OWNER_DECISIONS.md#phase-9-stage-16--equipment-leasing-corrective-pass).
Keep signed rights through workouts, reconstruct recoveries on load and classify lease investment and provision separately. One twelve-program limit. Reject expired contracts, release empty mandates and fund arrears only through fresh authorized equity. Performing FTP $5,460.90 and pretax −$69,169.96 / −$73,007.01 at 23. Both live sensitivities miss. Independent fully allocated studies give 45 / 46 crossings and 23 / 20 sustained paybacks.
Batch A net −$179,763.42 at 62 after common staffing and space. At 150 Agency owes $251,762.31 and SBA holds $262,248.82. Agency discharges at 152 after funding. SBA clears at 270.
Unchanged implementation across W13 and local verify. Compared with 24377143 forecast +2.71% and preview +3.93%, with 8406feea −3.62% and +0.96%. Strict forecast misses 2/3 corrected, 2/3 Stage 16, 3/3 Stage 15. Keep timing variability and targeted national capital-plan timeout, recovered in isolation and full verification.
14/14 passed in 1,102.510 s. Fresh discovery matched 2,488 Vitest in 176 files and 88 Playwright in 11 once each. Fan 13.952 s. Both histories, eight layers and nine portable requirements passed. Mean 283.84 ms, quarter 545 ms, forecast 162 ms, preview 184 ms. Same hashes, inactive checkpoints and save size. Retain all prior diagnostics and owner checks.

**Stage 17 Broker-dealer subsidiary.** Save 94, rule 37. [9.17.1–12](OWNER_DECISIONS.md#phase-9-stage-17--broker-dealer-subsidiary). FINRA, paid capital, segregated custody, dealer debits, a single sweep product and consented delivery. At 39 the two sides transfer $1,252,708.43. At 36 the separate Build loses $113,567.79 or $112,078.16 fully allocated. Both live sensitivities and all 2,016 comparison paths miss. Keep the $500M recommendation advisory.
W13 forecast 129.35 ms (+9.76%) and preview 145.47 ms (+1.30%) against f0e6c075. All three strict candidate runs passed. The first control missed forecast. Preserve the rise in median quarter maximum (498 → 647 ms) and variability. [All samples](../../denovo/README.md#stage-17-w13).
Local verify 14/14 in 937.949 s on the W13 implementation. Fresh discovery matched 2,501 Vitest in 177 files and 88 Playwright in 11 exactly once. Batch A 13.971 s, outlook fan 15.765 s. Both historical backtests, eight layers and nine portable requirements passed. Unchanged ordered hashes and inactive checkpoints. Mean 245.81 ms, quarter 464 ms, forecast 133 ms, preview 155 ms, save 25,372,585 bytes.

**Stage 17 corrective pass.** Save 95, rule 38, same data. [9.17.13–20](OWNER_DECISIONS.md#phase-9-stage-17--broker-dealer-corrective-pass). In-kind opening delivery $1,253,381.68. Preserve signed elections, current sweep files and all market exposure. At −100% zero proceeds and $799,032.85 provision. Reserve dealer commitments before lending. Unaided cash exhausted at 41, suspended by 49. Month 36 fully loaded −$113,598.44 / −$112,107.69.
All 2,016 comparisons still miss. Display required support separately. Six additional invented controls cross at 1,443–1,471 units and recover at 20 at capacity. Both W8 misses stand.
[W13](../../denovo/README.md#stage-17-corrective-w13) initially failed forecast (+20.87%, one strict miss). Stopped that early chain. After eliminating repeated work in profitability and FTP all six strict runs passed. Forecast 110.90 ms (−5.66%), preview 140.78 ms (−4.07%) vs d2f26908. Median maximum quarter 427 → 476 ms.
Corrective verify 14/14 in 869.383 s. Fresh discovery matched 2,509 Vitest in 178 files and 88 Playwright in 11 exactly once. Batch A 14.347 s, outlook fan 9.567 s. Both backtests, eight layers, nine portable checks. Same ordered hashes and checkpoints. Replay 241.47 ms mean, 537 ms maximum quarter, forecast 141 ms, preview 162 ms, save 25,372,585 bytes.
Preserve the 7,200-close panel, all prior diagnostics and timing misses, 463 unresolved filings ($328,276,000), owner FDIC/SBA and paired source checks. Under 8.15.11, Phase 12 still owes 306 Windows Edge references, production tours, accelerated Chrome laptop checks and the reference forecast investigation before release-candidate sign-off and launch.

**Stage 18 Correspondent banking.** Save 96, rule 39, unchanged data. [9.18.1–14](OWNER_DECISIONS.md#phase-9-stage-18--correspondent-banking). $5B advisory. External domestic banks, bank-only obligations and processing partners. At 23, 16 relationships, $4M due-to, $800k due-from, $720k drawn and $1.08M undrawn. Reserve gross withdrawals and draws. At 25 collect $700k, lose $50k placements and charge $40k loans. Service transfer at 27, discharge at 36.
Fully allocated −$85,180.29 / −$79,137.59. Both live W8 comparisons miss. 56 crossings, 1,096 unattainable curves and 19 sustained paybacks. Conditional replacement funding. Retain file, insurance, operating and market proxies. Ordered DE-NOVO hashes at 24 and 120 are `8632f71f0c34a778` and `bd36ea912616414e`. Removing only the two new zero accounts restores both prior hashes.
Keep the failed initial W13 comparison (+20.75% forecast, +7.49% preview) and both strict forecast misses. After reusing security marks and closing credit totals, all six strict W13 runs passed against afb174bb. Forecast 115.51 → 113.76 ms (−1.52%) and preview 142.69 → 139.64 (−2.14%).
Final chain 14/14 in 933.234 s. Fresh discovery matched 2,524 Vitest in 179 files and 88 Playwright in 11 exactly once. Batch A 14.567 s, fan 10.703 s, national plan 11.9 s. All eight layers and nine portable checks. Replay 238.64 ms mean, maximum quarter 422 ms, forecast 140 ms, preview 165 ms and 25,372,384 compressed bytes. Keep all earlier diagnostics, timing recoveries and owner checks.

**Stage 18 corrective pass, 20 December 2026.** Save 97, rule 40, correspondent schema 2, unchanged data and ordered hashes. [9.18.15–23](OWNER_DECISIONS.md#phase-9-stage-18--correspondent-banking-corrective-pass) and [worked evidence](../../denovo/README.md#correspondent-banking-corrective-evidence).
Pending draws stay within unused commitments. Reserve frozen tenders in full. Protect deposit principal and arrears during interruption, including estate claims. Separate operations, review, delinquency, nonaccrual and settlement. Independently reconcile outside tickets to the journal. At 25 defer $250k of withdrawals to 26, still discharge at 36. Of the 56 conditional crossings and 19 recoveries none were attainable on the tested agreement. Both W8 misses remain.
All six final W13 runs passed after the additional reserve review. Forecast −3.72%, preview −9.05%. Local 14/14 in 916.771 s. Runtime discovery matched 2,548 Vitest in 180 files and 88 Playwright in 11 once each. Batch A 12.838 s, fan 10.361 s, national 9.590 s. Preserve all prior timeouts and runner risk. No new decision pending.
Keep the 463 unresolved filings ($328,276,000), outstanding FDIC/SBA and paired owner-machine checks. Phase 12 still owes the 306 Windows Edge references, production tours, accelerated Chrome laptop checks and reference forecast investigation under 8.15.11.

**Stage 19 Mortgage warehouse lending, 20 December 2026.** [Defaults 9.19.1–17](OWNER_DECISIONS.md#phase-9-stage-19--mortgage-warehouse-lending). Save 98, rule 41, warehouse schema 1, data `2026-06-30-ba8e91da0b`, same ordered hashes. No migration. Run `pnpm sim:run --warehouse-example`. Catalog 13, $1B advice, ordinary bank credit to independent lenders. Reserve the full limit before discretionary growth. Use one-year commitments, three-month outer maturity and floating 15–25 day turns. Keep external files outside HFS and servicing. 1473 at RC-C / HC-C 9.a, yield in shared 4140.
At 21, $6,724,311.23 drawn plus $6,275,688.77 unused. Delay, blocked tender and delinquency diverge at 22. Charge $605,957.56 at 23, realize $545,361.80 and release the separate $394,042.44 tender at 24. Handoff retains $12M, discharge at 32. Both W8 methods miss. No crossing in 72 comparisons, no funded or conditional recovery in 216 ramps. Keep these frozen-cost results distinct from the live book. No assumed capital support or FTP cash.
W13 passed all six strict runs. Median forecast +0.32%, preview +5.60%. First local 13/14 in 901.373 s on the obsolete save assertion. After updating that assertion, 14/14 in 900.342 s. Runtime discovery matched 2,569 Vitest across 181 files and 88 Playwright across 11 once each. Batch A 13.172 s, fan 9.878 s, national 10.044 s. Both five-sample forecasts exceeded 150 ms but passed the stage gate. Save 25,372,384 bytes. Preserve the prior comparisons, build warnings, calibration misses, source checks and Phase 8 conditions above. Stop here. Stage 20 needs a new session and explicit owner authorization.

**Stage 19 corrective pass, 20 December 2026.** [Defaults 9.19.18–24](OWNER_DECISIONS.md#phase-9-stage-19--warehouse-corrective-pass), [evidence and timing history](../../denovo/README.md#warehouse-corrective-pass). Save 99, rule 42, warehouse schema 2, unchanged data and pins. Reject conflicting renewal and exit. Preserve dated discharges through interruption. Age and revalue pending tenders, verify withdrawals and rebuild saved cash and capital limits.
Run `pnpm sim:run --warehouse-corrections`. Four live installations reach 13, zero, 12 and 12 lenders. No crossing or funded recovery under either allocation. Keep both W8 misses. Strict W13 forecast −11.46%, preview −5.61%. Local 14/14 in 893.511 s. Fresh discovery 2,580 Vitest in 182 files and 88 Playwright in 11 exactly once. Batch A 12.391 s, fan 10.707 s, national 10.430 s. Save 25,372,384 bytes. Keep prior failed comparisons, limitations and Phase 8 conditions. Stop after verification.

**Stage 20 Asset-based lending, 20 December 2026.** [Defaults 9.20.1–16](OWNER_DECISIONS.md#phase-9-stage-20--asset-based-lending), [worked evidence](../../denovo/README.md#asset-based-lending). Save 100, rule 43, ABL schema 1, warehouse 2, data `2026-06-30-ba8e91da0b` and unchanged ordered pins. Run `pnpm sim:run --abl-example`. One finite C&I funnel, first liens on receivables and inventory, three-year bank commitments, 50% conversion of unused including pending, revaluation before funding, verified discharges. $2B is advisory. No crossing or sustained payback in 36 curves, 108 ramps or three paid installations. Keep both W8 misses and the $2,069,362.22 automatic cash-floor gap.

One 160.93 ms strict forecast miss. Complete unchanged repeat passed all six, forecast −4.56% and preview −4.18%. First local chain 13/14 in 952.218 s on an obsolete version assertion. Final 14/14 in 946.233 s. Fresh runtime discovery and exactly one pass for 2,604 Vitest cases in 183 files and 88 Playwright in 11. Batch A 12.286 s, fan 11.246 s, national 9.960 s. Save 25,372,385 bytes. Prior timing history, calibration misses, unresolved filings, warnings, source checks and conditional acceptance stand. Stop here.

**Stage 20 ABL corrective pass, 20 December 2026.** [Defaults 9.20.17–22](OWNER_DECISIONS.md#phase-9-stage-20--abl-corrective-pass), [evidence and timings](../../denovo/README.md#abl-corrective-pass). Save 101, rule 44, ABL schema 2, warehouse 2. Unchanged data and both ordered hashes. Run `pnpm sim:run --abl-corrections`. Retain dated evidence and claims across holds. Clear the lien by field review before a single $569,711.04 recovery. At a 0.5000006 mark, availability is $267,720.32 and recovery $469,200.56. No change to the earlier W8 misses.

W13 passed all six strict runs. Forecast +2.64%, preview −0.66%. Local 14/14 in 905.571 s. Exactly one pass per discovered case, 2,623 Vitest in 184 files and 88 Playwright in 11. Batch A 12.516 s, fan 10.363 s, national 10.367 s. Compressed save 25,372,385 bytes. Preserve prior timing history, diagnostics, owner-machine checks and conditional Phase 8 acceptance. Stop after the corrective pass.

**Stage 21 NDFI, 20 December 2026.** [Defaults 9.21.1–16](OWNER_DECISIONS.md#phase-9-stage-21--ndfi). Run `pnpm sim:run --ndfi-example`. Save 102, rule 45, NDFI schema 1. ABL and warehouse remain at 2. Data 2026-06-30-ba8e91da0b and ordered hashes unchanged. Fund and finance-company books compete separately. Retain both W8 misses. Across 72 curves and 216 ramps there are 11 conditional crossings and nine conditional sustained recoveries, none attainable or funded. Four actual installations peak at 8/3/8/8. Automatic cash gap $712,516.04.

Local 14/14 in 909.258 s. Fresh discovery matched 2,647 Vitest in 185 files and 88 Playwright in 11 exactly once. Batch A 11.476 s, fan 8.601 s, national 9.6 s. W13 six strict passes, forecast +0.68%, preview +1.66%. Keep the prior timing history, all 12 marked observations, 463 unresolved fiduciary filings, large-chunk warning and conditional Phase 8 obligations. Stop after Stage 21.

**Stage 22 BaaS and custody, 20 December 2026.** [Defaults 9.22.1–17](OWNER_DECISIONS.md#phase-9-stage-22--baas-and-custody). Run `pnpm sim:run --baas-example`. Save 103, rule 46 and BaaS schema 1. Keep NDFI 1, warehouse and ABL 2, data, 24/120 ordered hashes and 25,372,385 bytes unchanged. All 31 inherited examples matched. Carry forward disjoint owner intervals, real county principal, funding restrictions and direct versus brokered status. A processor failure retains claims and held interest through exit until independently reconciled. Separate sponsorship and standalone issuance share one transaction product. HSA is an employer savings add-on. No automatic funding.

Individual peaks 26,521 / 26,521 / 13,272 and 13,262 automatic. Automatic gap $105,127.01. Two-desk run $392,550 inside bank-wide flight. At each of indices 43 (operating) and 47 (suspended), preserve the W8 misses over 72 curves and 216 ramps plus 36/108 automatic. No crossing or sustained recovery. Retain Stages 18–21 including every correction, historical proxy distinctions, prior timings and 463 unresolved fiduciary-income filings totaling $328,276,000.

Local 14/14 in 955.926 s. Fresh discovery found 2,667 Vitest in 186 files and 88 Playwright in 11, each passed exactly once. Batch A 12.966 s, fan 10.955 s, national plan 10.0 s. Both W13 series passed all six strict runs. Final forecast −3.59%, preview +6.99%. Keep the 12 diagnostic lines, checking-beta differences, warnings and conditional owner checks. Stop after Stage 22.

**Stage 23 Merchant, 20 December 2026.** [Defaults 9.23.1–17](OWNER_DECISIONS.md#phase-9-stage-23--merchant). Run `pnpm sim:run --merchant-example`. Save 104, rule 47, merchant schema 1. No migration or pin change. Prior schemas, data, ordered hashes, compressed bytes, Consumer results and 32 historical CLI examples unchanged. Preserve separated settlements, commercial links and retained obligations. The $152,602.17 loss is followed by one $30,520.43 recovery. The separate $3,222,708.61 processor hold requires reconciliation and restart.

All 132 curves and 396 ramps missed recovery. Preserve shared allocations, limited capacity, automatic $68,206.73 cash floor gap and uncapped returns. Local 14/14 in 929.774 s. Fresh discovery matched 2,688 Vitest in 187 files and 88 Playwright in 11 exactly once. W13 six strict passes, forecast +6.70%, preview +4.31%. Preserve all prior diagnostics, timings, build warnings and conditional owner-machine obligations. Stop after Stage 23.

**Stage 24 Securitization, 21 December 2026.** [Defaults 9.24.1–18](OWNER_DECISIONS.md#phase-9-stage-24--securitization). Run `pnpm sim:run --securitization-example`. Save 105, rule 48, securitization schema 1. Data 2026-06-30-ba8e91da0b. Month 24 / 120 ordered hashes 7452c2fef6fe42fe / db257385cb492268. Removing three unused balances and corresponding history columns restores both Stage 23 identities. No migration. Of 33 inherited CLI comparisons 29 matched byte for byte, four differed only by zero statement and schedule rows.
Original pass, superseded below. Keep the historical $117,508.93 proceeds, $6,184.70 retained, −$2,026.73 gain before costs and the separate $134,081.39 secured liability. $697,024.38 automatic equipment cash shortfall. No funded sustained payback in 432 ramps. Preserve all 16 sign changes across both methods, 22 conditional recoveries later than the band and uncapped returns. Six strict W13 passes, forecast −3.12%, preview +1.04%. Local chain 14/14 in 913.476 s. Fresh discovery confirmed exactly one pass for 2,710 Vitest cases in 188 files and 88 Playwright cases in 11. Batch A 11.498 s, fan 8.630 s, national plan 10.3 s. Compressed save 25,372,717 bytes. Inactive Consumer, trailing, severe plan and survival figures unchanged. Preserve the twelve diagnostic lines and build warnings. Stop after Stage 24.

**Stage 24 corrective pass, 21 December 2026.** [Defaults 9.24.19–25](OWNER_DECISIONS.md#phase-9-stage-24--securitization-corrective-pass). Save 106, rule 49, securitization schema 2. Data 2026-06-30-ba8e91da0b, 24 / 120 hashes 7452c2fef6fe42fe / db257385cb492268 and 25,372,717 compressed bytes unchanged. No migration. Replayed all 33 inherited CLI examples byte for byte.
Use monthly waterfall cash for bids and marks. The $90M stressed auto issue now fails coverage. The live sale produces $114,741.16 cash, $6,039.08 retained and −$4,940.12 gain. Separate $134,081.39 debt. Retain private servicing through transfer at 41, advances at 42 and verified host discharge at 43. No crossings on 72 curves or sustained recovery across 432 default plus 36 fixed-target comparison ramps. Preserve the frozen miss and $697,024.38 equipment funding gap.
Six strict W13 passes, forecast +2.31% and preview +1.74%. Local 14/14 in 921.168 s. Discovery confirmed one pass per case for 2,714 Vitest in 188 files and 88 Playwright in 11. Batch A 12.821 s, fan 10.248 s and national plan 10.8 s. Preserve complete timing history and runner risk. Inactive checkpoints, health and both capital plans unchanged. Keep the twelve marked lines, warnings and all existing owner-machine obligations. Stop after this correction.

**Stage 25 Customer derivatives, 21 December 2026.** [Defaults 9.25.1–17](OWNER_DECISIONS.md#phase-9-stage-25--customer-derivatives), [worked evidence](../../denovo/README.md#customer-derivatives). Run `pnpm sim:run --customer-derivatives-example`. Save 107, rule 50, swap schema 1. Prior business schemas and data 2026-06-30-ba8e91da0b held. Ordered 24 / 120 e43cf81c3f408aa1 / 16f33bb978fb6977, 25,372,781 bytes (+64). Four verified-zero accounts explain both pin changes. Of 34 inherited examples 30 matched byte for byte and four added empty rows only.

Commercial prime swaps with separate bank, borrower and dealer duties, margin and trading reports. The $1B recommendation is advisory. **Registration source check outstanding.** Owner authorized a provisional conservative group screen. No relief assumed. Three contracts signed $1,437,132.77. Down 400 bp adds $49,089.95 to margin. The separate dealer default lost $24,624.11 and recovered $9,849.64 once. No crossing or sustained recovery in 972 curves. All three funded comparisons lost $724,482.94 directly. Preserve both W8 misses.

First local 14/14 in 1,028.315 s. Independent review found a dealer expiry invariant at consent renewal. Corrected and tested before commit. Final local 14/14 in 1,008.941 s and exactly one pass per discovered case, 2,730 Vitest in 189 files and 88 Playwright in 11. Batch A 16.196 s, fan 13.148 s, national 10.8 s. Both alternating W13 series passed all six, final forecast +3.79% and preview +1.92%. Keep earlier timings, inactive results, 12 diagnostic lines, 463 unresolved fiduciary-income filings totaling $328,276,000, warnings and the outstanding owner-machine checks. Stop after Stage 25.

**Stage 25 corrective pass, 21 December 2026.** [Defaults 9.25.18–24](OWNER_DECISIONS.md#phase-9-stage-25--customer-derivatives-corrective-pass), [worked evidence](../../denovo/README.md#customer-derivatives-corrective-pass). Run `pnpm sim:run --customer-derivatives-corrections` plus the original example. Save 108, rule 51, swaps 2. No migration. Same data, ordered hashes, compressed bytes and inactive economics.

Three participations preserve $687,285.98 on each leg. Joint credit admits $1,549,547.70 and rejects one cent below. Borrower default after sale loses $802.80. Joint failure loses $13,136.31 with two recoveries totaling $5,254.52 once. Signed monthly replacement can restore an offset during suspension or runoff, including conversion. Intake stays closed. Provisional registration screen unchanged. Source verification outstanding.

The matched dealer ask passes through the fixed coupons. Monthly VM, carry, CVA and capital replace the duplicate fee in the study. Best achievable annual loss $518,912.52. No crossing or sustained payback in 972 cases. Three funded results and both W8 misses stand. First W13 C1 exceeded 150 ms at 152.74. All six repeat runs passed unchanged, forecast +1.66% and preview −0.01%. All repeat samples and the failed samples preserved. Some first-series samples lost to an archive collision.

Local 14/14 in 1,048.320 s. Runtime discovery confirmed exactly one pass per case, 2,740 Vitest in 190 files and 88 Playwright in 11. Batch A 17.336 s, fan 13.058 s, national plan 10.5 s. All 34 examples through Stage 24 identical. Stage 25 adds evidence and corrects the conditional study. Keep prior timing history, diagnostics, warnings and owner-machine obligations. Stop after the correction.

**Stage 26 Syndications, 21 December 2026.** Built under the owner's approval of the Phase 9 run. The approval, the run table, the open items and the Stage 26 handoff are under [Phase 9 run, Stages 26–36](#phase-9-run-stages-2636).

Keep Batch A before B. Leave industry reconciliation in 34, screens in 35, acceptance in 36, marketplace transactions in Phase 10, wider automation and reporting in Phase 11 and general calibration in Phase 12.

Keep W1–W14, P75.P1, Maintenance A, decisions through P75.10.22 as amended, 8.P1 and 8.1.1–8.15.11. Monthly turns, July 1, 2026 powers, H4, separate bank and parent books, eliminations, financing restrictions and explicit strategic authority stand.
Retest all four corrections (certificate dates through parent splits, duplicate live specials, shared growth room and split-adjusted consensus precision). Preserve 5.9.14, [Stage 8 limits](phase_8_acceptance.md#independent-cross-checks-and-failures-found) and outstanding source checks including 6.7.1.

Use [strict replay](phase_8_acceptance.md#strict-replay-and-financial-checks) for the unchanged control. The Phase 8 Stage 15 run passed 14/14, both backtests, eight layers, nine portable requirements. Save v70, rule 13, data `2026-06-30-ba8e91da0b`, DE-NOVO hashes at 24 then 120 months `f50678049cc7117f` and `ee91dc36d1171c53`.
Consumer quarter through month 36 $83,967.34, month 45 release $418,219.50, cumulative NI $9,100,942.66, assets $383,329,667.81 and CET1 $37,600,942.66. Keep the [severe plan gap](phase_8_acceptance.md#persistence-worker-boundary-and-capital-stress) of $23,097,682.30 distinct from failure.
[All six strategies survived](phase_8_acceptance.md#six-supplied-strategies-and-matched-experiments). Manual lost $8.488M and ended at 3.295% leverage. Retain [7,200 closes](phase_8_acceptance.md#full-forward-stability-and-concentration), 1,387 closures, high returns, large liquidity failures, checking betas, calibration differences and build warnings.
Compare Stage 34 with FAILURES-4 year 20, opening $1–3B cohort. Five banks earned 82.94% of fees in 7.5 and 83.032% in 8. Include both and explain volume, cost and residual changes. General fitting stays in Phase 12.
Keep 122.80/131.71 ms strict medians alongside the [157.94 ms miss and isolated failures](phase_8_acceptance.md#w13-and-strict-verification). The [306 Windows Edge references at Stage 15, both production tours, accelerated Chrome laptop checks and forecast investigation](#owed-on-the-owners-machine) remain open for Phase 12 before release-candidate sign-off and launch under 8.15.11. Conditional software acceptance permits progression. Normal reviews, W13 and strict acceptance continue.

### Phase 9 run, Stages 26–36

**Owner approval, 21 December 2026.** The owner approved the runner `.claude/commands/run-phase.md` and its recommended operating exceptions for the remainder of Phase 9 only, with the instruction to split riskier and larger stages to limit agent workload and timeouts, and then approved its fail-safes, the separate recovery branch and the utility under `.claude/phase-9/`. Work starts only on the owner's explicit `/run-phase 9` or an equivalent instruction in a new session. The approval covers:

- Stages 26–36 in sequence, each authorized only after the stage before it passes.
- One coordinator with fresh, isolated builders and reviewers in place of separate top-level sessions.
- One official commit and push for each stage on `phase-9`, with manual dispatch of the De Novo checks (since 23 December the push starts them, 9.27.35) and a retry of failed jobs only after the failure is investigated.
- Recovery commits on the separate branch `phase-9-checkpoints` only. That history is never merged into the implementation, counted as stage work, dispatched for checks, overwritten or deleted without the owner's approval.
- The unambiguous written exit tests of 9.P1 and the specs it names, used as predefined requirements even where their executable coverage is still to be written.
- Sequential internal work units with fresh agents and independent reviews, followed by a final review and verification of each whole official stage.

It resolves only the conflicting branch, separate-authority and session procedures in W1, W5, CLAUDE §§8.1–4, 8.10 and 9.6, 9.P1 and this page, for this run. The Stage 25 stop remains the historical handoff. Every other owner decision, every verification obligation and the approved stage boundaries stand. The two runner installations 8dc0fb92 and da1398c5 over the Stage 25 correction 49f92e1d changed only the runner's own files and are exempt from stage checks. No pull request, deployment, release or launch. Never start Phase 10.

**Owner instructions, 21 December 2026.** Finish Stage 26 after the interruption and stop. The owner authorized merging the verified Stage 26 result from `phase-9` into `de-novo` once. Keep both phase branches and the sub-agent process. Only a new explicit invocation in a new session authorizes further implementation. See the [Codex mobile runbook](CODEX_PHASE_9.md).

**Owner instructions, 23 December 2026.** To shorten the run, from Stage 28:

- The next unit of a stage may be built in a separate copy of the repository while the last one is reviewed. A unit built on one not yet reviewed is tested and reviewed again on the corrected tree.
- Stages 31 and 32 are one unit each instead of two, and Stage 30 is two instead of three.
- Stages that do not need one another may be built side by side, starting with Stage 29. By 9.P1's dependencies, 32 can be built beside 29 once 28 is done, and 30 and 31 beside each other once 29 is.

Nothing else changes: one coordinator and one lease; a fresh builder and a different fresh reviewer for each unit; two correction rounds a stage; for each stage a whole-stage review, W13, one chain, one commit and checks of that commit, committed and accepted in the order of the table. No stage's work reaches `phase-9` before the stage before it is done, and timed runs and the chain have the machine to themselves. `run-phase.md` and the recovery tool are as they were (9.28.38).

The same day the owner answered three questions. A nonbank municipal dealer needs municipal registration alone (9.28.4). Two are for Stage 29, which records them as its own decisions: the insurer's required minimum capital is deducted from the group's capital and shown on a line of its own; and the small holding company exemption stays a test of size alone, under $3 billion, so that owning an insurer does not end it. For both of Stage 29's the reading of the actual rule stays with the owner.

**Owner instruction, 24 December 2026.** “Proceed with round three”: a third correction round for Stage 28, beyond the two a stage has. On the inherited faults of open items 30, 35 and 36: “Add addressing those older faults to the beginning of stage 29 unless stage 28 requires an additional correction round (in which case, can be included with correction round)”. They were on customer swaps, on syndications, and in entity orders while a trust's servicing rights are kept. The trust desk's lost renewals and the merchant desk's faults were added by the coordinator's order to look for the same faults elsewhere.

**Owner instructions, 24 December 2026, for the run from Stage 29** (9.29.61). “Once stage 28 is done, proceed with stage 29”, and five changes to how a stage is checked:

- *Rechecks.* After a fix only the fix, what it touches and the tests are checked. The full review is repeated if a fix changes how money or capital is reckoned or what is saved. When a failed review needs only a small, contained fix, a fresh reviewer rechecks it and gives a fresh verdict on the whole stage (“Handle open questions as recommended.”).
- *Records* leave the review's gate. A script checks links, decision rows, blanks and figures. An error is corrected before the commit and fails nothing, but a result the spec asks for, such as a study, stays part of the review.
- *Full suites* run on GitHub, once for each version handed on, on a temporary branch that only runs checks and is never merged. Builders and reviewers run the related tests and use that result. The one chain of a stage stays on the coordinator's machine, since it also measures speed (“I approve all three, with those limits, and the temporary branch”).
- *One full review for each stage*, once it is all built, with an early review only for a unit that sets how money, capital or saves work (“I approve this change, proceed as recommended”). That review has two correction rounds of its own, and early ones at most two for the stage (“I approve the separate correction rounds, proceed as recommended”).
- *Corrections* are made by the builder who wrote the unit, all of a review's findings at once, with the related tests while mending and the full suite once at the end: “Aim for corrections under 30 minutes. If one goes past 45, tell me what's taking the time.” Reviewers stay fresh.

W13, the one chain, one commit a stage and the checks of that commit are as they were.

Two more answers the same day (9.29.64):

- *A third round for Stage 29*, the last: “Yes, proceed with the third correction round as recommended”. Then another full review by fresh reviewers; if that fails, the run stops and comes back to the owner.
- *A second session builds Stage 31*, once Stage 29 is committed: “Yes, set up the second session for Stage 31”. It only builds, and saves to a temporary branch of its own that is never merged directly. This session keeps the full reviews, the merging and the commits, in stage order, is the only one that writes to `phase-9`, and builds Stage 30 at the same time. It amends the one coordinator and the one temporary branch for Stage 31 alone.

**Owner instruction, 25 December 2026, from Stage 32** (9.32.41). “Yes to all as recommended. Use additional sessions and github where appropriate to assist with checks and machine usage to be as efficient as possible while retaining quality and integrity.” The final chain of a stage therefore runs on GitHub, its fourteen steps on several machines by the same commands and the same judgment. The timed ten-year game and W13 stay on the coordinator's machine, each by itself, since GitHub's machines measure no speed. One chain a stage, as before. The rest of that answer is Stage 34's.

**Owner instructions, 25 December 2026, for Stage 33** (9.33.1–8, 48). “Address the open items/questions as recommended”: storms and failing suppliers are part of every game, the standard one included; its reference results are set again once, with before and after shown; if bad luck makes the standard bank miss a fixed target, the work stops and the owner is shown; and the stage is built in three units, two of them beside Stages 31 and 32. “Yes, set up a new session for Stage 33”: it builds, on a temporary branch never merged directly, and the main session keeps all reviewing, merging and committing. Two changes to every game were approved the same day and come first in Stage 34: a reserve on loans one payment behind (“Handle as recommended. Can this be added in a later stage or is now better?”) and all missed interest paid on catching up (“Yes, proceed as recommended”). And the older tests with exact figures that a failed supplier moves are set again once, 17 files with the old figures beside the new and no check weakened, together with the asset-based lending bench, one syndication scene and what the corrections still move (“Handle as recommended”). “Yes to both as recommended”: a change of tests or records alone, after the chain has passed, does not run it again (9.33.48).

**Owner instructions, 25 and 26 December 2026, for Stage 34** (9.34.1–10). “Yes to all as recommended”: the four repairs of losses and capital are a step and a commit of their own, before the rest, and the capital repair takes in the leverage ratio. “Handle as recommended”: older tests that the repairs move are set again, each with its old figure and its cause; and the 86 recorded results of the two reference test files too. “Yes, proceed as recommended with the two commits”: this part is pushed first and the rest second, each with its six checks. “Stop at the conclusion of stage 34 committed to phase-9. Do not begin stage 35.” This replaces the earlier end of the run after Stage 36. The rest of the stage, from the same first answer: the other banks have a working business only where their own reports show one, the standard game's results are set a second time for it, and more long games than six may be played. “Handle as recommended”: clients choose among the other banks by standing, and three kinds of desk collect all missed interest. “Yes, fix both in the second part of Stage 34”: the tangible equity ratio and the companies' allowance in Tier 2. “Yes to both as recommended”: a promised payment may be met from the credit lines. “Yes as recommended. Also answered there”: the last tests, one group under every shock and a 20-year game (9.34.24–32).

The stage commit precedes CI. Its PENDING row is resolved by the verified DONE receipt on `phase-9-checkpoints`. Restore and verify that receipt before planning the next stage. Carry the STATUS update into the following stage commit. Never merge checkpoint history.

| Stage | State | Commit | CI |
|---|---|---|---|
| 26 Syndications | DONE. Independent review and 14/14 steps passed after two correction rounds. [Evidence](../../denovo/README.md#stage-26-final-verification) | [c5c44b2d](https://github.com/CHarrisInvest/Bank-Analyzer/commit/c5c44b2dd960b032f30c1cddab0eb51599da1766) | [6/6, attempt 1](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50871374251) · [2,935 Vitest and 88 Playwright exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50871374251/job/157022682903) |
| 27 Loan market | DONE, with a [correction](#stage-27-correction). Independent reviews of both sides passed after eleven correction rounds, the last six each approved by the owner. The chain passed 14 of 14 steps on its second run, after the owner approved the default game’s two ordered pins. [Evidence](../../denovo/README.md#stage-27-verification) | [94f8b437](https://github.com/CHarrisInvest/Bank-Analyzer/commit/94f8b4371481060c7e9ce55c1f3bba931d5c1e33) | [6/6, attempt 2](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51372215182), on the pull request at `942a4854`, the same tree · [3,529 Vitest and 88 Playwright exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51372215182/job/158738837972) |
| 28 Capital markets | DONE. Reviews passed after three correction rounds and a last repair, the third and the repair approved by the owner. The chain passed 14 of 14 steps on its first run. [Evidence](../../denovo/README.md#stage-28-verification) | [cff85516](https://github.com/CHarrisInvest/Bank-Analyzer/commit/cff85516bb486de277ca68ca6dad3b2e50778869) | [6/6, attempt 1](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51549347413) · [3,776 Vitest and 88 Playwright exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51549347413/job/159321430733) |
| 29 Underwriting | DONE. The full review passed after three correction rounds, the third approved by the owner. The chain passed 14 of 14 steps on its first run. [Evidence](../../denovo/README.md#stage-29-verification) | [204a2564](https://github.com/CHarrisInvest/Bank-Analyzer/commit/204a2564c110d888860d9625e2e600e80d657f30) | [6/6, attempt 1](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51698617337) |
| 30 Community development | DONE. The whole stage passed by both reviewers after three correction rounds, the third allowed by the owner. The chain passed 14 of 14 steps on its first run. [Evidence](../../denovo/README.md#stage-30-verification) | [7bb1b891](https://github.com/CHarrisInvest/Bank-Analyzer/commit/7bb1b891d864332a275548a263a5be87ad85fd09) | [6/6, attempt 1](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51802644062) |
| 31 Title | DONE. The whole stage passed by a fresh third reviewer after two correction rounds. The chain passed 14 of 14 steps. [Evidence](../../denovo/README.md#stage-31-verification) | [06e7a26c](https://github.com/CHarrisInvest/Bank-Analyzer/commit/06e7a26c436538de65400e2eaa087b21d2746f0b) | [6/6, attempt 1](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51833087952) |
| 32 Processing | DONE. The whole stage passed by a fresh third reviewer after one correction round. The chain passed 14 of 14 steps, on GitHub. [Evidence](../../denovo/README.md#stage-32-verification) | [41129b21](https://github.com/CHarrisInvest/Bank-Analyzer/commit/41129b21476af8cee75165e01edf85c3249983b5) | [6/6, attempt 1](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51851446076) |
| 33 Shared shocks | DONE. Corrected in two rounds, the second of tests alone; the whole stage passed by a fresh reviewer. The chain passed 14 of 14 steps, on GitHub. The standard game is set again once, on the owner's word. [Evidence](../../denovo/README.md#stage-33-verification) | [ff190407](https://github.com/CHarrisInvest/Bank-Analyzer/commit/ff19040720e0e5f45a95ecc6f028a99a3c8effe5) | [6/6, attempt 1](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51868419524) |
| 34 Industry and group reconciliation | DONE, in two commits on the owner's word (9.34.8). Part 1, four repairs of losses and capital: passed by an independent reviewer, the chain 14 of 14 steps. [Evidence](../../denovo/README.md#stage-34-part-1-verification). The rest, the other banks' businesses and the group: one full review by two sessions, a fresh last review of the whole, and three correction rounds, the third by the owner's word; passed, the chain 14 of 14 steps. The standard game is set again twice, on the owner's word. [Evidence](../../denovo/README.md#stage-34-verification) | Part 1: [a77b7adb](https://github.com/CHarrisInvest/Bank-Analyzer/commit/a77b7adb9724a82793cd47c0957351e07e879dc3). The rest: [a6495dfd](https://github.com/CHarrisInvest/Bank-Analyzer/commit/a6495dfd7da819d6c1111b7294f601475a7d0639) | Part 1: [6/6, attempt 1](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51899972443). The rest: [6/6](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51902992672) |
| 35 Dedicated screens | DONE, in three commits on the owner's word (9.35.7). Parts A to D, the Businesses section: reviewed, the chain 14 of 14 steps. [Evidence](../../denovo/README.md#stage-35-parts-a-to-d-verification). Part E, a page for each business: one full review by three fresh reviewers, two correction rounds (9.35.36) and a fresh last word, one form left to part F. [Evidence](../../denovo/README.md#stage-35-part-e-verification). Parts F to H, the other screens, that form mended first: one full review by three fresh reviewers, two correction rounds and a small one on the owner's word (9.35.72, 77), a fresh last review: passed, the chain 14 of 14 steps. The standard game did not move. [Evidence](../../denovo/README.md#stage-35-parts-f-to-h-verification) | Parts A to D: [ee5d2130](https://github.com/CHarrisInvest/Bank-Analyzer/commit/ee5d21300c7d468210b0f7e24fd8757e2674c3f3). Part E: [bd74c75c](https://github.com/CHarrisInvest/Bank-Analyzer/commit/bd74c75ce73b691a4ef1c84c2e0d93489bd9b17b). Parts F to H: this commit | Parts A to D: [51996083961](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/51996083961), all six jobs on attempt 1, 9,190 Vitest and 148 Playwright, all exactly once. Part E: [52038836994](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52038836994), all six jobs, 10,127 Vitest and 224 Playwright, all exactly once. Parts F to H: the run of this commit, in the receipt on `phase-9-checkpoints` |
| 36 Acceptance | DONE, in four commits. **The fee for the piece a syndications desk keeps is earned over its life**, also on the owner’s word (9.36.55). **Three repairs before that, of 29 December** (9.36.43–54): a syndications desk places loans, hosted accounts weigh nothing in the bank’s costs, and the mortgage office’s result is shown. [Evidence](../../denovo/README.md#stage-36-repairs-verification). **The acceptance, units A to F**: [record](phase_9_acceptance.md), [evidence](../../denovo/README.md#stage-36-verification). One fault of the engine mended (9.36.38), no config changed; the standard game did not move. Its exceptions and the owner's four answers (9.36.24–26, 42) are listed there. **The final strict chain failed on the time of a forecast, 163 ms where 150 are allowed, and the owner accepted it as a listed exception (9.36.42).** **First part done**, before the acceptance, on the owner’s word (9.36.1 to 9.36.3): renewing and starting again, accessibility, and older items. Reviewed piece by piece, the chain 14 of 14 steps. The standard game did not move. [Evidence](../../denovo/README.md#stage-36-first-part-verification) | First part: [a1ee7088](https://github.com/CHarrisInvest/Bank-Analyzer/commit/a1ee70886a06f92788ca44a8d407ffa0b2c9f844). The acceptance: [7782041e](https://github.com/CHarrisInvest/Bank-Analyzer/commit/7782041ef40649039ff8a4e642c9342f5a3fc818). The repairs: [1bb31c15](https://github.com/CHarrisInvest/Bank-Analyzer/commit/1bb31c1595eed144b0dd23e172ebb5882edd9861). The fee: the commit after it | First part: [52327446330](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52327446330), all six jobs. The acceptance: [52413580170](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52413580170), all six jobs, 11,355 Vitest and 412 Playwright once each. The repairs: [52450645816](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52450645816), all six jobs, 11,396 Vitest and 413 Playwright once each. The fee: the checks of its own commit. The recovery record ended with the acceptance (9.36.54) |

#### Open items

Each is carried until verified closed where it lands, and says why carrying it is safe, where it lands and how its closure is checked. Carried into Stage 26:

1. Closed in Stage 27. The other banks sell loans to one another and to the player on real books, and stand behind syndications (9.27.1–2). Checked by `loan-market-closing.test.ts`, `loan-trades-live.test.ts` and `loan-player-live.test.ts`. The invented panel and sellers remain only in a game with no other banks and in a forecast.
2. The swap registration source check (9.25.3). Safe: the owner authorized the provisional conservative screen in force, and no relief is assumed. The owner's. Closed by the owner's reading of the 1 July 2026 text, recorded against 9.25.3.
3. 463 fiduciary-income filings totaling $328,276,000 unresolved. Safe: the missing balances are kept unknown, no seed was changed, and syndications reads no fiduciary filing. The owner's machine, with the raw data. Closed by a rebuilt data set under `pnpm verify --data`.
4. Closed in Stage 34. Both five-bank fee concentrations, 82.94% (Phase 7.5) and 83.032% (Phase 8), and 82.319% on this stage's base, were one fault: a fee income that was a share of assets fed its own growth. With businesses that earn on volumes of their own the five hold 32.520% there, and 20% to 33% on four seeds where they had held 75% to 82%. More banks earn over 3% than before, counted and not tuned. The [record](../../denovo/README.md#the-other-banks-businesses) sets volume, cost and what is left beside both figures. *Stage 36:* holds on 30 seeds. The five hold 18.6% to 34.6% in year 20. One bank of the $3B to $10B group grows by what looks like the same cause; see item 115.
5. Windows Edge references, accelerated Chrome and the forecast investigation. Safe: 8.15.11 moves them to Phase 12 with conditional software acceptance, and Stage 26 adds no screen. Phase 12, before release-candidate sign-off. Closed when the references are regenerated and compared on Windows Edge and the laptop checks and the investigation are in the Phase 12 record, as [Owed on the owner's machine](#owed-on-the-owners-machine) lists them. *Stage 36:* Phase 9's own images go to Phase 12 with them, on the owner's word (9.36.26). The visual tests now ask for 462 images, 356 of them new, and a tour takes 116.
6. The strict-forecast timing history and the 20-second limit on a test on the checks' machine. Safe: no timeout or budget is changed, and a timeout fails its job in plain sight and is investigated before any retry. Since the Stage 27 correction Batch A is three cases of about 5 s alone, where one of about 12 s had timed out in 12 attempts over 9 runs. The outlook fan (`outlook.test.ts`) is now the slowest on that machine, 15.8 and 17.7 s in Stage 27's two attempts. Every stage's W13 and checks. Checked in each stage's record by the W13 medians and the slowest cases' times on GitHub; retired only by Stage 36's strict acceptance run. Stage 28: see its [measurements](../../denovo/README.md#stage-28-verification). Two inherited tests take over 10 s alone on a cloud session's machine, `outlook.test.ts` 11.5 s and `economy-game.test.ts` 12.0 s; Stage 28's base takes 11.7 and 12.0 s there, so the stage did not slow them. Stage 29: see its [measurements](../../denovo/README.md#stage-29-verification). Stage 30: see its [measurements](../../denovo/README.md#stage-30-verification). Stage 31: see its [measurements](../../denovo/README.md#stage-31-verification). Stage 32: see its [measurements](../../denovo/README.md#stage-32-verification). On that day's cloud machine both commits, before the stage and after, were over the 150 ms the acceptance stage holds a forecast to, in all six runs (medians 159 and 168 ms): Stage 36 must make the forecast faster or measure it on the machine its budget is set for. Stage 33: see its [measurements](../../denovo/README.md#stage-33-verification). Stage 34: see its [first](../../denovo/README.md#stage-34-part-1-verification) and [second](../../denovo/README.md#stage-34-verification) measurements. *Stage 36:* **not closed: the final strict chain failed on it.** The forecast took 163 ms there, on a machine of GitHub, where 150 are allowed. That day's session machine took 165 to 210 in seven runs, and four other machines 116 to 146 with the same results ([table](phase_9_acceptance.md#speed)). The stage made nothing slower. A faster engine was tried and gave nothing beyond the noise (9.36.32). No unit test timed out in that chain. Accepted by the owner as a listed exception on 29 December 2026 (9.36.42), the budget unchanged. Phase 12, with the laptop check. Closed when a strict chain passes there.
7. FDIC, SBA and paired source checks, 6.7.1 among them. Safe: each figure they concern is named under [Owed on the owner's machine](#owed-on-the-owners-machine) and is replaced in its own config file alone; Stage 26 changes none of them. The owner's. Closed by the owner's source reading, recorded against each decision.
8. The four Phase 8 corrections (certificate dates through parent splits, duplicate live specials, shared growth room, split-adjusted consensus precision) stay green. Safe: their tests are in the chain and fail it. Every stage's chain. Checked by the chain's unit step and the exactly-once count of its cases. Stage 28: see its [measurements](../../denovo/README.md#stage-28-verification). Stage 29: see its [measurements](../../denovo/README.md#stage-29-verification). Stage 30: see its [measurements](../../denovo/README.md#stage-30-verification). Stage 31: see its [measurements](../../denovo/README.md#stage-31-verification). Stage 32: see its [measurements](../../denovo/README.md#stage-32-verification). Stage 33: see its [measurements](../../denovo/README.md#stage-33-verification). Stage 34: see its [first](../../denovo/README.md#stage-34-part-1-verification) and [second](../../denovo/README.md#stage-34-verification) measurements. *Stage 36:* their tests passed in the unit step of the final chain, 11,355 tests each exactly once (run 52392527989). That chain failed on the time of a forecast alone, which is item 6. Closes with Phase 9.

Added by Stage 26:

9. The syndications study's misses against its frozen bands. Fully allocated, 54 (revenue) and 42 (risk weight) of 102 break-evens at the house's hold are above $120M a year, and the smallest bank's base case recovers nothing in 120 months. On the desk's own costs every break-even is within the band, which is close to a restatement of the band's premise, and 78 of 101 paybacks are sooner than two years. More than half the base case's unit revenue is servicing the old overline already earns with no desk, and one seat is a light floor beside 12 §4.6. Safe: W8 forbids tuning in the stage, the misses are kept as measured, the advice is no profit target (12 §1), and row 26's exit tests are of mechanism. Stage 36 reads the allocated result against a band set for it and sets the desk beside the old overline; the figures are Phase 12's to change. Closed when the acceptance record carries both. *Stage 36:* read. No new band was set, since one set after the result tests nothing (9.36.28). Of the $179,317 a year one $25M credit brings, $99,317 is servicing the bank earns with no desk. Item 155 came first and is mended: other banks now take parts of a loan at the market's rate, as the study takes it. Its fee is the most the desk can keep of one, since a loan under the day's rate costs it part of the fee. The bands and the misses stand as they were. Phase 12.
10. *Closed, Stage 36.* Three desks on the supplied data were at work 372 months and led nothing ([record](phase_9_acceptance.md#findings-on-businesses)). A long game at the dearest prices led five, $13.4M in twenty years. The cause was not size; see item 155. *As it stood:* Credit sizes do not grow with the bank. At the house's hold the desk would lead at most 0.53% of a product's credits at the advised $3B and 0.002% at $10B (29.4% and 2.0% at the least hold); the three invented installations led nothing unprompted in two years; no supplied-data game has yet opened a desk. The line as built favours small banks, the reverse of 12's advice of $3B and above, and the study's paces are conditional offers. Safe: an explained miss and no exit test of row 26; the mechanism leads unprompted at the fixture's own size. Stage 36 measures volumes and plays the six strategies; `credit/material.json` and the hold are Phase 12's. Closed when a supplied-data game with a desk reports its led credits in one of those records.
11. Closed in corrective round 1. 9.26.18 as first built let the rule in force refuse the player's own signed purchase under Policy and Delegated. The review failed it against 4.10.1 and 9.P1d, and the rule now advises only. Checked by the test that a bank with a desk, in each mode and standing, buys exactly what a bank with no desk buys (`syndication-purchases.test.ts`). The rule exists only while a desk stands; with none the marketplace is as Phase 4 left it. The stricter course is the owner's to ask for ([Waiting on the owner](#waiting-on-the-owner)).
12. Closed in Stage 27. Participants are banks that pay from their own cash and may fail to; a piece kept can be sold down; and one borrower’s debt is added up over files, led credits and titles at the lock. The game still names each new borrower afresh, so the last is tested by naming two credits alike. Checked by `loan-market-closing.test.ts`.
13. *Closed, Stage 35 part E.* The page of the syndications desk and Lending > Participations show the rule, what it proposes, signed orders and the limit each lies outside, room and cash, and a stopped desk as stopped; the capital markets guidance reads its figures from the config. Checked by `syndications.spec.ts` and the families' tests.
14. A purchase of a desk and a sale's closing (9.P1a). Safe: both are read models that move no cash. Phase 10. Closed by its transaction tests.

Added by Stage 26's corrective round:

15. A desk's history grows by a whole close each month (its plan, tape, rows and book), and a load runs every close again. Safe: correctness does not depend on it, a tick checks the last two closes only, and the chain holds the save and the month to their budgets at every stage. Stage 36's long histories, then Phase 12. Closed when a twenty-year game with a desk is measured against the save and load budgets in the acceptance record. *Stage 36:* measured on the supplied data with a syndications desk for twenty years. The save is 35.3 MB of 40 and opens in 2.5 seconds; a month takes 8.2 seconds at year 20 where 1.5 are allowed. So the save is within its budget and the month is not (item 161). It stays open for the month's time, with items 26 and 120. *29 December 2026:* listed for Phase 12 by the owner's word (9.36.53).
16. Closed in Stage 34. A desk or company closed before its first hire leaves without a fee, on every line (9.34.83). Checked by `exits-all-lines.test.ts`.
17. Closed in Stage 27. A look the bank cannot pay for is not charged, and an order larger than the cash to hand buys what the cash pays for to the last cent (9.27.13). Checked by `loan-market-closing.test.ts`. Stage 35 still owns the cash shown beside a proposal.
18. Closed in Stage 27. Both books accrue half a month at the opening, half for a missed payment and all that was missed at the cure. Checked by `loan-market-closing.test.ts`.
19. Closed in Stage 36, first part. The months of pay owed as a desk ends are one figure, `leavingMonths` in `profit.json`, read by the swaps, syndications, securitization and leasing desks and by the checks of a save. Checked by `leaving-pay.test.ts`.
20. Closed in Stage 27, by the `playAlong` test of a led property loan awaiting its foreclosure in `loan-market-closing.test.ts`.
21. *Closed, Stage 36.* `syndication-held.test.ts` plays the seed `TERM-16134`, whose led piece misses a payment by its own draw, since Stage 27. In the long games of Stage 36 another 42 payments were missed by their own draws, five on the supplied data, and each month the shares, title and custody tied to the cent. *As it stood:* The held-piece tests place the "missed payment" standing by hand (the stage and the cohort's slot together); the other five standings are reached by playing. Safe: every invariant is checked on the state so made, and the path a missed payment takes with no draw is to stay as it is. Stage 36's long histories. Closed when a seeded game whose led piece misses a payment by its own draw runs the same test.
22. Closed in Stage 27. Two notes of one product in one month are collected apart, through their final installments, on both books. Checked by `loan-market-closing.test.ts` and `led-recoveries.test.ts`.
23. In a forecast or a replay a led credit that is behind is held, not projected: no cure and no loss is shown for it (9.26.34). The books stay exact and ordinary months resume identically, but the re-review measured the projection against the same loan not led (the invented bank, a piece of about 7.5% of capital): a piece that has missed a payment is held unpaid for the whole horizon (24-month net interest income 5.5% lower); 60 days late, net charge-offs are lower by 21–23% of the piece; 90 days late, by 45–48% of the piece, and because the piece stays nonperforming the limit on late loans holds the bank's gated lending for the whole projection in a thinly lent bank (loans at 12 months half the twin's). Three gaps follow: every product that can be led has a certain roll from 90 days, so the forecast shows an outcome the game cannot have; lending can be held for the horizon; and a paying piece takes no credit stress in a forced replay or scenario. Safe: a recorded default; only projections and replay tools are affected and the standing lasts a month or two for each default; the allowance is still built on the whole cohort, the piece included, and the guidance says so under test. For the owner to reconsider with 9.26.34 (a narrow improvement: let a roll whose odds are 1 happen without a draw). Stage 27 works in the same lines, Stage 35 says it on the screen and Stage 36's combined shocks on forced paths read it knowingly. Closed by a twin test, led against not led at each late standing, or by the owner's confirmation with the three gaps written in, and by Stage 35's browser test of that guidance. Stage 27 added the twin test at each late standing and left the treatment as it is: over 24 months net interest income is 4.9% lower at a missed payment, 3.5% at 60 days and 22.7% at 90 days, and net charge-offs fall short by 1.9%, 31% and 62% of the piece. Still open for Stage 35’s screen, Stage 36 and the owner. *Stage 35 part E:* the desk's page says so, with these figures. The treatment itself is unchanged and the owner's. *Stage 36:* nothing new was measured. It stays for the owner with 9.26.34.

Added by Stage 27:

24. Closed in the Stage 27 correction. A discharged correspondent desk keeps its quoted rates in step with the policy rate and posts nothing. Checked by the test in `correspondent.test.ts` that runs a desk off and plays through a fall and a rise in the rate.
25. *Closed, Stage 35 part E.* A bought loan is kept or sold on under Lending > Participations, and what became of each order stands there with its reason. Checked by `syndications.spec.ts`.
26. The month is slower with about 4,250 banks trading. Safe: within its budget; the figures are in the [measurements](../../denovo/README.md#stage-27-verification). Later stages have less room. Every stage's W13; Stage 36. Stage 28: see its [measurements](../../denovo/README.md#stage-28-verification). Stage 29: see its [measurements](../../denovo/README.md#stage-29-verification). Stage 30: see its [measurements](../../denovo/README.md#stage-30-verification). Stage 31: see its [measurements](../../denovo/README.md#stage-31-verification). Stage 32: see its [measurements](../../denovo/README.md#stage-32-verification). Stage 33: see its [measurements](../../denovo/README.md#stage-33-verification). The nation's table of storms is worked out once for each calendar month, 36 to 79 ms on the supplied data in each month of a game's first year, and about a second for the first save opened. Stage 34: see its [first](../../denovo/README.md#stage-34-part-1-verification) and [second](../../denovo/README.md#stage-34-verification) measurements. *Stage 36:* at month 120 of the standard game a month takes 662 to 905 ms on three machines of GitHub and 1,209 on the session's, within 1,500. In long games with businesses it is over: 2.2 to 2.7 seconds at year 10 and 4.4 to 8.2 at year 20. The other banks hold 99,300 parts of one another's loans by then. Stays open with items 120 and 161. *29 December 2026:* listed for Phase 12 by the owner's word (9.36.53).
27. The other banks' loan market, measured in Stage 34 beside the filings (`bin/loan-market-filings.ts`; [figures](../../denovo/README.md#the-other-banks-businesses)). Over ten years of one seed they sold $56.2B a year at 3.08% under face, gained $311.7M and lost $2,043.9M a year; home loans went at 4.52% under face and those under 4% at 8.64%. The volume grows from $0.5B in the first year to $181B in the tenth, nearly all car and consumer loans. The gains are nowhere near the $14,731.2M of mortgage banking income filed, which is of the whole business of making, selling and servicing loans. What is recovered later on a sold title still goes to its buyer and is not priced (9.27.22). Safe: every cent has one owner and the price is the buyer's own valuation. The measurement is closed; the price rule and the volume are Phase 12's. Closed when Phase 12 has kept or changed both.
28. A save altered consistently in every place it records a title, or whose title has lost its late standing with no file at the player's bank to compare, is accepted. Safe: such a save plays on with its books tying. Phase 12. Closed by a decision whether saves need more. Stage 28 adds the seeded draws of a capital markets desk (item 34), accepted on the same ground.
29. Closed in Stage 36, first part. A forecast after months of a given economy starts from where the economy stands, and touches no state. Checked by `outlook.test.ts`.

Added by Stage 28:

30. Closed in Stage 28's correction round 3, on the owner's word. A save or a forecast made after a customer swaps or a syndications desk was given its own order and then a runoff, a conversion or a restart in the same month loads, and a conversion files the agreement with the date the desk renewed it to (`acceptable` in `swaps.ts` and `syndications.ts`; `agreedUntil` in `lifecycle.ts`). The trust desk lost its renewals too and the merchant desk had the first fault: both are mended. A processor's renewal and a conversion or an upgrade of the same desk can no longer be signed in one month (9.28.41), and a save that holds such a renewal beside a runoff is refused. So is one whose partner's application carries an agreement's first date where the desk had renewed it, on every line whose desk renews one. A renewal signed in the conversion's own month ends with the desk's other orders, so once that month is played a save no longer proves its date. Checked by `desk-orders.test.ts`.
31. Closed in Stage 34. What is left in a company that has wound down goes home to the last cent, on all 21 kinds (9.34.79). Checked by `exits-all-lines.test.ts`.
32. The capital markets study misses its bands, and with shared costs neither base case breaks even. The accounts charge a municipal department its share of the bank's common costs. They charge the investment bank and the municipal company nothing, by this stage's own choice (9.28.39), so the investment bank's shares here are what it would carry if it were weighed as catalog 27's broker-dealer is. Both lines' shares are the example's, from invented banks of $61M and $97M of deposits, and the same sums at every size studied. On own costs, shared by revenue and shared by risk weight, the municipal base case needs 39, 62 and 61 issues where one team closes 36, and is $80,000, $927,000 and $904,000 a year short. The investment bank's needs 9, 14 and 13 mandates where nine come: it earns $163,000 a year, which does not repay its ramp in ten years, or is $1,146,000 and $1,077,000 short. Of 486 cases a line, 246, 189 and 192 municipal ones and every one of the investment bank's break even within what the team could close; 77, 56 and 56 and 108, 72 and 72 are paid back in ten years; there is money for 34, 24 and 24 and for 36, 24 and 24, none of the latter at the advised $10B. The study is before tax; the [README](../../denovo/README.md#capital-markets-break-even-study) gives the causes. Safe: W8 forbids tuning in the stage, the advised sizes lock nothing (12 §1), and row 28 asks for the contrast of markets and not for a profit. Stage 36 reads the study beside a supplied-data game with a desk; the figures are Phase 12's. Closed when the acceptance record carries the study and the game, and Phase 12 has kept or changed the figures. *Since Stage 34* the accounts charge every company of the group its share of common costs by one rule (9.34.49), so that the figures by revenue and by risk weight are what it is charged. *Stage 36:* read beside three supplied-data games, which agree. Neither line pays for itself over a game. Phase 12.
33. Net capital of both broker-dealers counts a tax receivable and deferred tax, which the actual rule deducts, and under the shipped figures the house limits stop a signature before net capital does. Safe: the amounts seen are small ($9,202.68 against $30M of equity), and net capital still suspends a desk after losses. Phase 12, for both dealers together. Closed by a decision with a test at the cent.
34. In a save of a capital markets desk, what chance drew (which clients asked, how investors' orders fell, whether an issuer failed), the bank's exact cash at the lock and the reason a run, a hold or a failed check stopped a month are held to what was possible and not proved, and a rate or a flag that changed nothing that month is not checked. The desks also draw issuer failures from one generator in turn (`clearUnderwriting`), so what one desk holds moves another's draws in the same month, though clients and orders are kept apart. Safe: every deal, price, fee and balance built on them is worked again at each load, as for the other desks, and the same seed and decisions give the same game. Stage 29 adds two of the insurer's: the month a team is hired in before it comes, which a hiring freeze may have put off and no save keeps, and a cent on a storm's first estimate, which is lost in rounding on the books. Accepted; closed with item 28.
35. Closed in the same round. The trial of an entity order takes the month's desks as they will close (`awaiting` in `settle.ts`), before and after the trusts have closed, and an order that funds the swaps office that owes goes through. Checked by `capital-markets-together.test.ts`.
36. Closed in the same round. Treasury's row of the management accounts may fall under zero by what the bank's subsidiaries owe above what they have, and no other row's may (9.28.40), until Stage 34, part 1, mended the ratio (9.34.4). Checked by `desk-orders.test.ts`, which leaves an office unpaid for ten years and loads each month.
37. Closed in Stage 34. A trust mandate renewed after its first date is refused by the arranger and the game goes on; a renewal in a save is by the same trustee, to a later date (`trust-renewal.test.ts`). The guards that had no test have one (`untested-guards.test.ts`); the seventh, Treasury's row under zero, went with repair 4.

Added by Stage 29:

38. The insurer's source checks. Read from memory, with nothing fetched: that the group deducts an insurer's required minimum, half from each tier, and of which level (12 CFR 217.22(b)(3) as recalled; the rule's own explanation may mean 200% of the authorized control level, twice what is deducted); that the deduction comes before the thresholds for servicing rights and timing tax assets, where the game takes it after (9.29.4); that a small holding company with an insurer keeps its exemption (9.29.54); the 70% of a state's takeover (9.29.38); bonds at cost in statutory surplus (9.29.33); and premium tax beside a state income tax (9.29.18). Safe: the owner decided the deduction, the exemption and the takeover knowing that the source was unread, the guidance says how each works here, and each stands in one place. The owner's. Closed by the owner's reading, recorded against each decision.
39. The underwriting study's misses, and what the accounts charge. On its own costs, which are all the accounts charge an insurer (9.29.47), the base case breaks even at $11.0M of premium and is earned back in 47 months. With the bank's common costs it would need $19.3M by risk weight, cannot break even with two teams by revenue, and is earned back in ten years by neither. On own costs, by revenue and by risk weight, of 486 cases 297, 126 and 153 break even, 204, 66 and 81 are earned back, and 261, 108 and 135 fall in the premium band, whose author had made a rough sum first (9.29.49). The first figures for the two shared bases came from an example company that had been suspended, and were corrected in review. No game on the supplied data has opened an insurer. Safe: W8 forbids tuning in the stage, the advice of 12 §3 locks nothing, and row 29's exit test is of mechanism. Stage 36 reads the study beside a supplied-data game with an insurer, and the figures of `insurer.json` are Phase 12's. Closed when each has kept or changed them. *Since Stage 34* the accounts charge every company of the group its share of common costs by one rule (9.34.49), so that the figures by revenue and by risk weight are what it is charged. *Stage 36:* read beside two supplied-data games. They agree on own costs near $9.8M of premium for one team; with common costs their three best years lose $0.7M to $1.4M. Phase 12.
40. In a save of an insurer what chance drew (a month's claims, the error of an estimate, a storm of a past close, a reinsurer's failure) is held to what was possible and not proved; the last close's average and storm of a hundred years are worked again. While a company is closed to new policies nothing proves the premium pool of a county where no agency was cleared, and while it is open only the state's total is proved, unless no regional economy moves the counties. What a company its state ended held at the last is proved: its last record keeps a year's premium by county of the policies handed over, which must add up and give the storm of a hundred years it last had to bear, and one that winds down and covers nobody records no such storm. A past finding in months already closed to policies, and the storm share a company's very first close opened with, are not proved either, and decide nothing there. Eleven inherited fields of a subsidiary's own monthly record, on unpaid and supported tax, reserves, carry and the agency's payments, load when changed, as tried on the insurer's company. Safe: the engine writes none of these states, and all that is built on them is worked again at each load. Phase 12. Closed with item 28.
41. Closed in Stage 33. The nation's storms are drawn once a month, and each owner takes its own part once: the bank's collateral, deposits, premises and loans, the agency's contingent commission and the insurer's claims (9.33.9–19). Checked by `shocks-table.test.ts` and `shocks-once.test.ts`.
42. Closed in Stage 34: kept (9.34.82). In every month between the takeover and the hand-over the group's common equity differs by exactly what the insurer lacks. Checked by `seized-insurer-group.test.ts` and `insurer-stress.test.ts`.
43. Kinder and harsher than life by choice: cover has no yearly limit and no charge to reinstate it, a failed reinsurer pays nothing back, the formula counts one worst storm and not a year of them, a reinsurer's price does not weigh two storms in a year, one price stands for both lines, and cash earns nothing (9.29.17, 9.29.28, 9.29.29, 9.29.32, 9.29.43). Safe: each is said in its row, and none makes or loses a cent. Phase 12's calibration. Closed when it has kept or changed each.
44. *Closed, Stage 35 part E.* The insurer's page, with its guidance from the config, one order a month, and words of its own while it closes or is taken over. Checked by `family-insurer.test.ts`, `insurer.test.tsx` and `insurer.spec.ts`.
45. *Closed, Stage 36.* In a game of 300 months at the shipped times (`long-play.ts insurers-1`) the first company wound down in month 72 and was over in 120 with nothing owed; the second opened in 139, covered, and paid claims from 143. The game refuses two at work at once (9.36.39). *As it stood:* Two companies at once are tested only with a license of one month, since under the shipped times the first one's policies have ended before a second can write. Safe: the code for both is under test. Stage 36's long histories. Closed by a twenty-year game in which one insurer follows another.
46. Closed in Stage 35. What the screens ask of a study again is kept beside the config by the facts it reads, and the view until the game changes (`businesses/kept.ts`): 87 → 37 ms with one insurer, 104 → 53 ms with nine lines. Checked by `insurer-outlook.test.ts` and `kept-studies.test.ts`.
47. Storms that take less than a quarter of a percent of the value of a county's buildings are never drawn, for an insurer as for the shipped law. In the states' shipped figures they come to a median 8.2 points of property premium a year, up to 17, against 5.1 for the storms that are drawn. Safe: they are meant to be in the 58% of property premium that usual claims take, and `insurer.json` says so. Stage 33 draws them for nobody else either (9.33.22). Phase 12's calibration, with item 43. Closed when the 58% has been set beside the filings with these storms counted once.
48. Closed in Stage 34. Every company pays tax only from its cash, federal first, and the rest as cash comes (9.34.75). Checked on all 21 kinds by `subsidiary-tax-cash.test.ts`.
49. Closed in Stage 34: the rule is kept, and the ceiling is nothing while it holds, with the reason and what waits (9.34.80). Checked by `exits-all-lines.test.ts`. The screen is Stage 35's (item 119).
50. Some working fields of a subsidiary's tax return and timing (`ytdTaxableIncome`, `nolAtYearStart`, `federalCurrent` and like) load when altered in a save. Inherited, the same for every subsidiary. Safe: no game writes them wrongly, only a tampered save. Phase 12, with items 28, 34, 40, 53, 77 and 116: no game writes them. Closed by proving them from the return's own months, or by a reason why each cannot be.

Added by Stage 30:

51. The source checks of community development. The rules of tax credits first, all read from memory (`tax/credits.json`, 9.30.4): that credits pay at most three quarters of the year's federal tax (the first $25,000 spared by the law is left out), and are carried 20 years; ten equal years and 15 watched for housing funds, and what a failure takes back of them; 5, 5, 5, 6, 6, 6 and 6% over seven years for new markets funds, all of it taken back; when an allocation lapses, and the median income of 80%. Then what “capital and surplus” is, whether loans and deposits count to the 15% at all, and the lower limit that needs a supervisor's approval, which is not modeled (9.30.5–7); the report line of a write-off (9.30.28); and the change of owners' limit on credits (9.30.32). Safe: every rule stands in one file, nothing in a game that holds no fund reads it, and the limit is the owner's own 15%. The owner's. Closed by the owner's reading, recorded against each decision.
52. The community development study's misses. New markets funds yield 4.90% at the middle price, under the 5% band; 72 of 108 cases are under, half by the dearest price alone and half by failures, for the most part what they take back. On its own costs the base case breaks even at $20.85M paid into funds and is earned back in month 89 ($21.9M and month 94 before Stage 34, which charges a fund nothing for a right to repay early, 9.34.53), inside bands whose author had made a rough sum first (9.30.41); in bad times it needs $29.8M where its tax lets it hold $27.4M. With common costs every case is above the band, and the base case needs $65.75M by revenue or $69.54M by risk weight where it can hold $54.8M. Of 108 cases 77, 25 and 23 break even on own costs, by revenue and by risk weight. At middle prices no amount of loans alone covers a desk. The first figures left out the half point the accounts charge for funding, and took common costs from months of a desk winding down. No game on the supplied data has opened a desk. Safe: W8 forbids tuning in the stage, 12 §3 locks nothing by size, and row 30's exit test is of mechanism. Stage 36 reads the study beside a supplied-data game with a desk, and the figures of `community.json` are Phase 12's. Closed when each has kept or changed them. *Stage 36:* read beside three supplied-data games. They agree where the bank has tax to pay. With none the desk loses most of what it pays in, and the study does not say so. Phase 12.
53. In a save of a community development desk what chance drew, the cash and the room recorded beside a close, two dates on the paper of an offer not taken, the cash that made an installment wait and the outlook behind the support of credits are held to what was possible and not proved. Of the changed fields the stage's second review tried, 8 of 371 of the desks' closes still loaded, all cash or room as recorded, and none of the figures beside a close, the credits by desk, the table of credits or the bank's published book. An unknown field is refused since, and so is a corporation's unpaid tax or refund that differs from its last return. Safe: a figure on which a payment turned is refused, and every credit, balance and tax is worked again at each load. Phase 12. Closed with item 28.
54. Closed in Stage 33, by decision: a community development holding takes nothing of a storm, since it is in no county and its own odds of failure stand for every cause (9.33.18). Checked by the row that names it in `shocks-table.test.ts`.
55. Closed in Stage 34, by its reason: no filed column shows such investments, and the other banks hold none of their own (9.34.36). Checked by `industry-catalog.test.ts`.
56. *Closed, Stage 35 part E.* Community loans have a row of their own, and the table adds up to its total. Checked by `credit-funds-row.test.ts`.
57. *Closed, Stage 35 parts F to H.* The guidance reads its figures from the config, the act's screen sets the level beside what is booked, the returns grid of Reports adds up to income tax, and every risk-weighted item has a name. Checked by `reports.test.ts` and `risk-lines.test.tsx`.
58. Kinder and harsher than life by choice: installments are not on the balance sheet, no interest is charged on credits taken back, a write-off is not discounted, credits lost to a late installment are gone, three quarters of tax is flat, deposits have no allowance, and one write-off lowers the outlook for a year, as every one-time cost does (9.30.16, 9.30.21–30). Safe: each is said in its row, and none makes or loses a cent. Phase 12's calibration. Closed when it has kept or changed each.
59. Closed in Stage 34. Income tax that waits for cash is played on every kind of company with its cash spent (`subsidiary-tax-cash.test.ts`). The 10% line on dealings with one affiliate is still not reached by play, by its reason: the board refuses so large a payment first, and the inherited rule is tested on other lines.
60. *Closed, Stage 36.* The bounded packet gives the forecast of the whole game to the last bit with 17 credit years open at year 20, 21 at year 30 and 21 at year 50 (`long-play.ts packets-1` and `kept-1`). *As it stood:* The bounded packet of a forecast was tested with four open credit years, and not at the twelve or more a long carry gives; a game of 222 months was played whole, and saved and loaded the same. Safe: the packet carries the whole table by year, however long. Stage 36's long histories. Closed by a forecast from a twenty-year game that still carries its first credits.
61. Closed in Stage 34. One rule: every company of the group at work weighs the bank's pools by its own people and work, and its line's row at the bank carries the share (9.34.49). Checked by `common-costs.test.ts`.
62. Closed in Stage 34. The treasury's rule keeps back what is promised for the next quarter (9.34.57), and a promised payment may be met from the credit lines, before new loans (9.34.30, 9.34.58). Checked by `treasury-promised.test.ts` and `promised-lines.test.ts`.
63. Closed in Stage 34. An order naming a policy, signed in the month staffing is taken by hand, is the hand's on every line (9.34.73). Checked by `desk-policy-by-hand.test.ts`.
64. Closed in Stage 34. An order for a company's money is judged as it is signed, by playing the coming month on a copy (9.34.68). Checked by `orders-one-purse.test.ts` and `orders-bank-purse.test.ts`. News of the month may still undo it (item 117).
65. Closed in Stage 34. The right to repay early is charged on a community desk's loans alone (9.34.53).
66. Closed in Stage 34, part 1. What a company the bank itself owns owes, and the allowance on its loans, are in the assets of the bank's risk-based and leverage ratios on all five lines, and no row of the management accounts may stand below nothing (9.34.4). The group's figures do not move. Checked by `owned-company-capital.test.ts`. The tangible equity ratio and the companies' allowance in Tier 2 come with the rest of the stage (9.34.9).
67. Closed in Stage 34. The four desks' late loans are in the examiners' classified loans and the insurance assessment. Checked by `community-totals.test.ts` and `group-totals.test.ts`.
68. Closed in Stage 34. Leases, and loans behind a securitization kept on the books, are in every total (`held-apart.ts`). Checked against the ledger by `group-totals.test.ts`.
69. Closed in Stage 34. Only dealers, underwriters and swaps had been let take their owner's money while suspended. Any company that owes a bill or late tax may (9.34.77). Checked on 21 kinds by `office-cured.test.ts`.
70. Three changes by hand to tax in a save still load, for this line's corporations: a December return's claim moved by a cent where a refund is due, which stops the game in April; the same cents moved from state to federal in both the record and the last return; and an old close's unpaid tax. The first is so of an insurer too, and of a title company, which uses the same check. A processor's return is held to its last one in every figure but its rate and, in a closed month, its support (item 90). Safe: the game writes none of them. Phase 12, with item 50. Closed by setting both claims against the return's receivable at a year's end, and each return against the one before.
71. Closed in Stage 34. Both orders are refused as they are signed, the room shown is right in the month after an advance, and the rules without a test have one. Checked by `community-orders.test.ts`.
72. Closed in Stage 34: the board's rule is kept, and the view and the guidance at the launch say what a company lacks and the most the board allows at once (9.34.81).
73. Closed in Stage 34. The totals' test has loans to other banks (`group-totals.test.ts`).

Added by Stage 31:

74. The source check of title. Read from memory, with nothing fetched: that a holding company without financial standing may offer settlement (closing) services and may not sell title insurance (12 CFR 225.28(b)(2) as recalled, 9.31.1), and that borrowers may choose another provider and no fee is paid for sending them (9.31.6). Safe: the owner decided the first, knowing it was unread; it is the narrower reading for insurance and stands in one place, `authority.json`; and the second is a limit of the design and no gate. The owner's. Closed by the owner's reading, recorded against 9.31.1 and 9.31.6.
75. The title study's misses, and its common costs. On its own costs, which are all the accounts charge it (9.31.16), the base case of 25 files a month breaks even at 8 files with policies and is earned back in month 7; closings alone need 40 and are never earned back. With what it would carry of the bank's common costs it needs 25 files by revenue and 24 by risk weight, and closings alone 148 and 146. Then none of the 72 cases is inside its band of files, and 5 and 6 are earned back in ten years, for 35 on own costs. The share is held fixed as closers are added, and is that of a small invented bank's company with 13 to 15 files a month, so sizes far over 25 files look better than they would be; and the curve ends at 200 files, where closings alone on the share of three closers need 313 by revenue and 299 by risk weight. On the supplied data the last review played one for 32 months, far under its size: 34 files opened, and $714,540 lost. Safe: W8 forbids tuning in the stage, 12 §3 locks nothing by size, and row 31's exit tests are of mechanism. Stage 36 reads the study beside a supplied-data game with a company at work, and the figures of `title-company.json` are Phase 12's. Closed when each has kept or changed them. *Since Stage 34* the accounts charge every company of the group its share of common costs by one rule (9.34.49), so that the figures by revenue and by risk weight are what it is charged. *Stage 36:* read beside three supplied-data games, which agree. None closed more than 0.5 files a month, where the study asks for 8. Phase 12.
76. Closed in Stage 34. A batch draws on one purse in the order it settles in, and is refused as it is signed if it would not settle whole (9.34.68). Checked by `orders-one-purse.test.ts`.
77. In a save of a title company what chance drew, the odds a license was judged on, whether hiring was frozen in a month before the last, and its cash beside a month in which no mistake was due are held to what was possible and not proved. The months before the last are proved against the mortgage desk's record and the company's ledger; without such a desk nothing else in a save holds what the bank's loans did in them. Safe: nothing is paid or owed on any of these, and an altered freeze must fit that month's closers. Phase 12. Closed with item 28.
78. Closed in Stage 34. No line misreads the five Pacific territories: a group with an insurer, an agency, a title company and an office there plays the same game in each, and a bank of Guam with offices in all five played 16 months on the supplied data. Checked by `pacific-places.test.ts`.
79. *Closed, Stage 35 part E.* The title companies' page, with guidance from the config; a signed order that new terms would undo is named. Checked by `family-title.test.ts` and `insurer.spec.ts`.
80. Closed in Stage 34, by its reason: title income has no filed column, and what a bank earned of it stays in its other income (9.34.36).
81. Kinder and harsher than life by choice: every file is of one size, no cancellation fee is charged, a file over capacity is lost, a mistake costs nothing but its amount, mistakes are deducted before they are paid, and money for closings is on nobody's books (9.31.3, 9.31.5, 9.31.8, 9.31.10–11, 9.31.17). Safe: each is said in its row, and none makes or loses a cent. Phase 12's calibration. Closed when it has kept or changed each.
82. Closed in Stage 34, part 1. A home construction loan kept one by one is recorded at what is lent, beside its commitment (9.34.3, 9.34.14). On the supplied data a California bank that offers them plays its 36 months where it had stopped in month 19. Without the checks the wrong record had put $1,251,342.59 too much among loans behind in one invented game of 36 months. Checked by `construction-draws.test.ts`. What is left is item 109.
83. An altered save of a title company that has closed may name a place its bank has no county in, and loads (`elsewhere` skips a closed company). A working one's is refused in every field. Safe: the game writes no such save, and a closed company takes no order and works nowhere. Phase 12, with items 70 and 77. Closed by asking that a closed company's places be among the states of the bank's counties.

Added by Stage 32:

84. Closed in Stage 34. Taken back by hand, a desk keeps all that was in force at its last close, on every line (9.34.72–73). Checked by `desk-policy-by-hand.test.ts`. The bank's service desks are item 118.
85. Closed in Stage 34: kept for every company (9.34.81). The view of a stopped one says that only the player closes it.
86. Closed in Stage 34. A restart asks for no opening already paid, on every line (9.34.76). Checked on 21 kinds by `office-cured.test.ts`.
87. Closed in Stage 34, by its reason: no filed evidence says who sells processing or who buys it (9.34.36). Phase 12 may find some (item 115).
88. Closed in Stage 33. When the provider of the bank's core or digital platform fails, that month is the processor's outage in place of its own draw, never two; its licensor's failure stops it; a storm that shuts the head office stops it too (9.33.36, 9.33.42). The bank's own incidents still stop nothing of it (item 104). Checked by `shocks-suppliers.test.ts`.
89. The processing study's misses. On its own costs the base case breaks even at 129,321 accounts, inside its band of 75,000 to 250,000, and is earned back in month 75, after a hole of $10.31M; 7 of 18 cases never recover in ten years, one of them in ordinary times. With the bank's common costs, which the accounts charge it by its own people and work since Stage 34 (9.34.49), it needs 251,877 by revenue, **1,877 over the band at the base case itself** (1,854 since Stage 33, where a supplier fails in the game its costs are measured in, and 1,837 since Stage 34, part 1), and 238,417 by risk weight. Since the rest of Stage 34 it is 238,396 by risk weight, and of 54 cases on three bases 18 are over the band and 31 never recover. The first figures counted some shared costs twice and set the opening month's charge beside a year at work. One game on the supplied data has run a processor for ten years, in the final review, with 340,642 accounts at its end; its costs were not set beside the study. Safe: W8 forbids tuning in the stage, 12 §3's $10B is advice and locks nothing, and row 32's exit tests are of mechanism. Stage 36 reads the study beside a supplied-data game, and the figures of `data-services.json` are Phase 12's. Closed when each has kept or changed them. *Stage 36:* read beside two supplied-data games. Put right: the command gives 129,318 accounts on own costs and 251,837 by revenue, 1,837 over the band. The games agree on own costs, some years later than the study; with common costs its figures are of one small bank (item 156). Phase 12. *29 December 2026:* with item 156 mended the base case needs 197,853 accounts by revenue and 188,254 by risk weight, inside the band; of 54 cases 12 are over it and 29 never recover. Phase 12.
90. In a save of a processor what chance drew, the hiring freeze, how deep a downturn was, the hours lent inside their bounds, a policy's mode and pay in months with nobody on it are held to what was possible and not proved; nor is a subsidiary's record of an agency's flows, on any line. An agreement signed over 20 years ago can no longer be judged by its price. The support figures of a closed month's tax, which loaded before the correction, are proved for every month kept. Safe: the reviews altered them and played on, and no money, tax, capital or order followed. Phase 12. Closed with item 28.
91. *Closed, Stage 35 parts F to H.* Plan > Forecast shows each line's part of the result, each closed company's only in the months it is of, and with everything else they are the statement's net income. A contract that a closing drops is told. Checked by `lines-beyond.test.tsx`.
92. Closed in Stage 34: the rule is kept, and the ceiling is nothing while the parent is in default, with the reason and what waits (9.34.80).
93. Kinder and harsher than life by choice: conversions and setup are expenses at once, clients get nothing when the processor closes, the bank's own work is no slower while its people are lent, one account not worked in a month is cause to leave, the seasons of card use are left out, and an unpaid charge may stand for years at full value while each month's new bills cover it (9.32.6–7, 9.32.9, 9.32.15, 9.32.18, 9.32.28). Safe: each is said in its row, and none makes or loses a cent. Phase 12's calibration. Closed when it has kept or changed each.
94. *Closed, Stage 36.* Three processors played 300 months had a year's profit for 182, 191 and 224 months on end, and released the reserve on their tax asset. One stood beside offices in four counties in both coast games. *As it stood:* Not reached by play: a processor that recognizes a tax asset and releases its reserve; a healthy life of over ten years, since most random games end stopped or closed; and a bank with offices in more than two counties beside it. Safe: the first is the shared return, tested on other entities, and the others change nothing this line reads. Stage 36's long histories. Closed by a twenty-year game of a processor that pays its way.
95. A bank of the size the advice names, $10B, pays $8,535 a month for an operations person and $12,709 for a technology one, together over two at the $9,000 market quote, so that the signed price may cap the charge under the bank's own cost from the first month. The player may sign up to twice the quote. Safe: it moves money inside the group alone, and the bank never bills more in all than it pays those people. The other way, an agreement of the first years is billed 22% to 29% over the market's price around year 20 (9.32.35). Stage 34 did not touch the price. Phase 12, with item 89. The guidance now gives the least and the most of today. Closed by a quote that knows the kind of person, or by guidance that shows the bank's own cost beside the least price.
96. Closed in Stage 35. Businesses > Performance shows what a processor's clients pay and the bank's charge apart, with the price of each transaction. Checked by `performance.test.ts` and `performance.spec.ts`.
97. Closed in Stage 34. By a rule a company lets go only as many people as its own cash covers (9.34.78). Checked by `layoffs-and-cash.test.ts`.

Added by Stage 33:

98. Storms take nothing from the other banks' offices and collateral, and no supplier of theirs fails (9.33.17). Their deposits, rebuilding loans and late loans do move. Safe: they have no collateral by county, so nothing is counted twice, and every bank's books tie with a county wholly destroyed. It is kinder to them than to the player. Phase 12. Closed by a cost for them, or by a measured reason for none. Long games with shocks together are item 106.
99. Closed in Stage 34, part 1. Loans one payment behind are reserved like paying ones, and a borrower who catches up pays all the interest missed (9.34.2–3). Each is shown apart in the [figures](../../denovo/README.md#each-repair-apart). Checked by `reserve-missed.test.ts`, `interest-owed.test.ts` and `interest-holders.test.ts`. Three kinds of desk with books of their own still lose missed interest and are mended in the rest of the stage (9.34.9).
100. *Closed, Stage 35 parts F to H.* Economy > Disasters shows the counties struck with money and loans to come, the offices shut and until when, what is to be started again and when, and who is relied on. Checked by `risk-lines.test.tsx` and `risk-lines.spec.ts`.
101. Three gaps in what a save proves of shocks, each only for a save altered by hand. Where an earlier draw may still have had a company down, a missing failure is let pass, since no good save may be refused. A company of a line closed since is not asked about. And a month may be marked falsely as played on a given economy, with its storms or failures dropped, where the bank's journal shows no cost of them (9.33.24). So a save may also say that a month was both failed and spared, where the failure cost nothing; the line stays stopped. By reading, a good save could be refused where a month was spared on a given economy and a new insurer is then named after that company: only the tools give an economy. Safe: the game writes no such save, every other month is proved by drawing it again, and it harms that player's game alone. Phase 12, with item 28. Closed by something else in a save that proves the month, or by a reason for none.
102. Loans kept one by one in more than one county are struck by an approximation (9.33.11, 9.33.34). How far their collateral is from their cohort's is fixed on the day of the storm and drifts with prices. Their odds of default follow the cohort: 3% to 8% too high in an untouched county at 20% destroyed. And they are placed by the number of the bank's offices, while the pool follows the county's share of the market. Safe: the cohort's total is right, and it takes 5% or more destroyed, 7 of 299 county strikes a year, at a bank of several counties. Phase 12. Closed by an own figure for each loan, or by a measured bound.
103. Kinder and harsher than life by choice: house prices do not rise, small storms are drawn for nobody, leases and the lines with books of their own take nothing, loans made in the month are not struck, a successor takes over on the same terms, and nobody lends for rebuilding where a loan market has no lender (2 to 8 counties by market); two counties with no deposits get no aid (9.33.15, 9.33.20, 9.33.22, 9.33.31). The odds of default and the base operational losses were fitted to years with storms in them, so that a little of the average storm is counted in them. Safe: each is said, and none makes or loses a cent. Phase 12's calibration. Closed when it has kept or changed each.
104. Closed in Stage 36, first part. One rule: the bank’s own incidents stop mortgage banking, servicing, guaranteed lending and processing too, for the month after (9.36.15). It moves the worked examples of Batch A and of the owned broker-dealer, and nothing else recorded: with the rule off both are as before. Checked by the desks’ tests and those examples.
105. The insurer's example of one shore no longer shows a takeover: the nation's draw centers the same two storms in the county over the border, and they cost it $634,748.42 and $1,744,904.44 without cover, where they had cost $2,458,322.36 and $5,753,889.62. Safe: takeovers have tests of their own, and the odds of each county are unchanged. Not changed in Stage 34. Phase 12. Closed by a harder shore in the example.
106. *Closed, Stage 36.* Led, titled and guaranteed loans, an insurer, a title company and an agency are played through every shock in one month and the year after (`parted-loans-all-shocks.test.ts`), and through shocks at random on four seeds. On the supplied data up to nine lines met storms at work for eight to ten years. Two insurers at once are refused by the game (9.36.39). *As it stood:* Not reached by play: a storm with a run, a fraud, a recession or a consent order at a group with a led, titled or SBA loan; two insurers in one group; and on the supplied data a bank with several business lines through storms and failing suppliers. Nor were three things singled out: a storm in the month another bank fails, one in the month a branch is sold, and led, titled and guaranteed loans followed through a storm by a reviewer's own ledger. The first four are played at a bank alone (`shocks-together.test.ts`), and the led and titled ones by the stage's own tests (`shocks-parts.test.ts`). Safe: each part ties by itself. Since Stage 34 one group is played through seven shocks, alone and all in one month (`group-shocks.test.ts`): an insurer, a title company, a processor, an agency and a community corporation, with swaps and leasing at the bank, a bank failure and a branch sale in a storm's month among them. Four games of 20 years on the supplied data, a bank that opens nine lines, played all 240 months with none bad ([table](../../denovo/README.md#stage-34-verification)). They do not show nine lines at work for twenty years: all nine work about years 5 to 6, then insurer and agency are suspended nearly always and in some years every line, by the rules. Stage 36's long games. Closed by them.
107. A judgment figure for every effect, none of them measured against a storm of the past (`shocks.json`). Safe: W8 forbids tuning in the stage, and each has its reason beside it. Phase 12, with items 43 and 47. Closed when each has been kept or changed.
108. Closed in Stage 34. A customer swap desk's dealer fails once, by the desk's own draw (9.34.31). Checked by `shocks-dealer.test.ts`.

Added by Stage 34, part 1:

109. Two of every three home construction loans never reach their whole commitment (82 of 120 in the reviewer's games). Those made in the second or third month of a quarter come due with their quarter, a draw or two short (9.34.22). Safe: inherited; the books, the limits and the record of what is lent are right, and it lends a little less than was agreed. Phase 12. Closed by a term counted by the month, or by a reason to keep it.
110. In a save altered by hand the months a loan kept one by one has been behind (`arrears.months`) may be raised by one, and it loads (9.34.21). Safe: no game writes it, the interest the loan owes is held to the cent, and all it can move is the servicing fee taken from holders of a part when the loan catches up. Phase 12, with items 28 and 101. Closed by a proof that refuses no good save, or by a reason for none.
111. The allowance over 1.25% of risk-weighted assets, which Tier 2 may not count, is not taken off those assets, at the bank or in the group. 10 §2 does not say whether it should be. Read from memory, the rule takes it off. Safe: inherited, and on the strict side: in one scene $191,394.83 of it leaves the total ratio at 108.75% where it would be 109.70%. The owner's source check, Phase 12. Closed by the reading of the rule and, if it says so, by one change at both levels.

Added by Stage 34, the rest:

112. Hardly any bank closes a business by the frozen rule. On one seed none did in ten years; on others two wind-downs began by year 9, and the first in year 19. A filed business earns a third or more over its own costs and its people follow its income down, so it loses money only when its income halves and then falls by about a third again, two years running. So businesses grow in number, by about 1% a year. Safe: the rule works by hand and in random play, and W8 forbids tuning in the stage (9.34.47). Phase 12, which should know that the test itself may have to change and not only its years, and which wants evidence of how many banks leave these lines a year. Closed when it has kept or changed the rule.
113. Trading books stand still. The trading income of 95 banks, some $75B a year and a fifth of all fees, stays flat in dollars, since nothing in the game moves such a book (9.34.40), so the largest banks' returns fall a little over twenty years. And the sale of a failed bank's deposits alone moves its trading book to the buyer and ends the income (`resolution.ts`, 9.34.48), in well under one game in a hundred. Safe: every bank's books tie. Phase 12. Closed by a rule for trading books, or by a reason for none.
114. A desk of the bank with systems of its own (underwriting, community, trusts, swaps, SBA) weighs the platform the desks share at its cost in cents, beside others that weigh one each, and so takes nearly all of it. Inherited; a company counts as one user (9.34.50). Safe: the pool's rows add up and no book moves. Phase 12, or a word from the owner. Closed by one measure for all its users.
115. "Other" income stays a share of a bank's assets, and what 29 of the 42 lines earn at the other banks cannot be told apart in it: it was 43.7% of the opening $1B to $3B group's fees. So it still grows with a bank's own profits. 463 trust filings without balances keep their filed yield (item 3). Banks are not clients of a processor (9.32.5), and no storm or supplier costs them an office (item 98). Safe: shown apart, and no line is guessed (9.34.36). Phase 12. Closed by evidence for a family of its own, or by keeping it. *Stage 36:* on 30 seeds bank 2801 of the opening $3B to $10B group goes from 9.7% of its group's fees to 21.6% in twenty years, and the five largest from 22.9% to 37.2%. All its filed fees but $1M are “other” income. That this is the cause is inferred.
116. What a save altered by hand may still say and load: how many clients each other bank won, the outside providers' totals and the level of people (9.34.88); the months missed of a loan serviced for others, within what each stage allows; the room a bank's lines had in a month a promise was paid, raised beyond what it was. Safe: no game writes them, and none moves the bank's money beyond a servicing fee inside its bounds. Phase 12, with items 28, 50, 70, 83, 101 and 110. Closed by a proof that refuses no good save, or by a reason for each.
117. Money is not set aside as an order is signed. An order for a company's money may fail at settlement because customers drew the bank's cash, and a payment promised to a community investment may wait a month because an order took the cash, which the last review met. A bank under the board's floor on liquid assets at its last close is refused even a small opening, in 15 of the 17 months of one older test, though in one of them it would have settled. Safe: it is refused or told, no money is lost, and the payment is made the month after. So an order near the floor may still fail by the month's own news. A firm promise, with the money put aside as it is signed, would be a new rule and the owner's. Phase 12, unless the owner says so sooner. Closed by the owner's answer.
118. Closed in Stage 36, first part. With staffing taken by hand a service desk, a title company and an insurer go on with what was in force, and the player’s own figure of each term waits beside it until they sign that term, a rule decides again or the desk closes (9.36.14). Checked by `terms-by-hand.test.ts`, `rule-and-back.test.ts` and `one-term.test.ts`. The other lines of 9.34.72 are item 150.
119. *Closed, Stage 35 parts F to H.* What bars a company's money, what waits and what supports it stand under Corporate > Structure, the other banks' businesses under Industry > Businesses, and the reason of a refused order on its page. Checked by `group-money.test.tsx` and `lines-beyond.test.tsx`. That banks compete harder with a wealth desk where there are many offices is an older rule, for Phase 12.
120. A bank with nine lines at work passes the budgets of speed. On the supplied data at month 60 a forecast of 24 months takes 485 ms and a month 1,822 ms, where a stage allows 225 and 2,250 and the budgets are 150 and 1,500, held on the standard bank, which opens no line. Stage 34 is not the cause: part 1 took 475 and 1,831, and Stage 33 took 313 at month 30 with four to six lines where the stage takes 297. The save is 28.0 MB of 40. **It grows with the years:** in four games of 20 years a month at year 20 takes 3.7 to 5.3 seconds on GitHub's machine in three and 1.6 in the fourth, where it took 1.0 to 2.1 at year 10, and the save is up to 38.6 MB of 40. A forecast does not grow (269 to 412 ms at year 20, 296 to 415 at year 10). By where the time goes, Stage 34 is not the cause: settling the loans the other banks sell one another (`industry/loan-funding.ts`, `matched-book.ts`), which the stage hardly touched, takes 45% of a month there and 21% at month 48, as their volume grows (item 27). Part 1 cannot be timed beside it so late: it stops in month 109 of the same game, by the agency's fault mended since. Safe: the owner accepts it unless it can be made faster with the game the same to the last bit (9.34.94), and no budget is changed. Stage 36. Closed by the owner's answer there whether `game.json` or the acceptance check should say so, or by a faster engine. *Stage 36:* put to the owner again. Two games of 240 months, with nine and seven lines at work at their fullest, take 5.5 and 4.4 seconds a month at year 20 on GitHub's machines, and 222 and 235 ms a forecast, where 150 are allowed (276 and 288 at year 10). Part of the month's time is item 161, since both had a syndications desk. *29 December 2026:* listed for Phase 12 by the owner's word (9.36.53).
121. Two rules for the owner, later. The last money of a company that has wound down waits while its parent is restricted or its bank short of capital (9.34.80): in one game $65,291 of an agency's waited some 43 months, until the bank failed, though money going up would help the parent. And a group of nine lines loses its financial holding company standing after some six years, by month 84 on three seeds played to year 10 and by month 120 in all four games of 20 years, which suspends its insurer and its agency. Safe: the money stays on the group's books, the screens will say why, and each rule is as written. Phase 12, unless the owner says so sooner. *Stage 36, first part:* the first rule is changed on the owner’s word (9.36.3): the last money of a company that is over goes up to its owner past a restriction, a default or a bank short of capital. Checked by `exits-all-lines.test.ts`. The second, the standing lost with nine lines, is unchanged. Corporate > Structure names each reason a standing is lost for and the companies it stops. Closed by the owner's answer to the second. *Stage 36:* standing was lost again in three of six supplied-data games, for 97 and 94 months of an insurer's life. The second rule stays the owner's.
122. Closed in Stage 36, first part. A renewal of an add-on’s approval and an order that ends the business it is part of refuse each other in the same month, whichever is signed first, up and down the chain, each with its reason. No add-on has an agreement of its own. Checked by `agreement-renewals.test.ts`.

Added by Stage 35, parts A to D:

123. Closed in Stage 36, first part. Cards, trust, wealth and the broker-dealer have an order that makes their agreement longer (9.36.4), and every line can be had again once nothing is left of the business before (9.36.7). Checked by `agreement-renewals.test.ts`, `starting-again.test.ts`, `two-lives.test.ts` and `starting-again.spec.ts`; 24 random games of up to 200 months with up to five lives of one line.
124. Rural home loans. `mortgage.rural` files a review and charges its cost, and no loan, price or demand reads it. Safe: no screen offers it (9.35.22). It stays, since 07 §13 and 12 §3 ask for such loans (9.36.17). Phase 12. Closed when the rule is built.
125. Holders of the bank's own cards hardly answer to price: a yearly fee of $1,000 loses 2 of 711 customers over 54 months, and interest 30 points over prime none. Clients of advisers bear all of their assets in the bank's own funds alike. Safe at the launch, whose form holds both card terms at the usual (9.35.19); a running desk may still be ordered any. Part E2 for its form, Phase 12 for the rule. With no reward, own cards leave $91,738 more equity in 30 months, with as many customers.
126. A kept row of an open month whose old figure was altered by hand in a save file is held to its shape and not to its value. Safe: no player has such a save, and the row ends with the month. Phase 12, with the other altered saves (116).
127. *Closed, Stage 35 parts F to H.* Corporate > Structure signs money for several businesses at once, and terms that would undo one of them are refused by its name. Checked by `group-money.spec.ts` and `journeys.spec.ts`.
128. *Closed, Stage 35 parts F to H.* Delegation names the area that decides for each of the four, with a link. A mode of their own would be a rule of the game (9.35.5). Checked by `home-delegation.spec.ts`.
129. *Closed, Stage 35 parts F to H.* The board's minutes, dividends, ratings and orders are told in sentences on Home and in the change list. Checked by `home-words.test.tsx`.
130. Loans on offer from other banks are almost never had. On the supplied data 0 of 56 orders were filled in 36 months: 53 outbid, 3 withdrawn, since the player pays the price shown and never more (9.27.8). Safe: the page says how seldom. Phase 12. Closed when a bank that bids the usual price buys now and then, or by the owner's word.
131. Contracts to service others' loans have no price and no bound but the desk's people: $109,060 in 24 months (9.35.45). Safe: small beside a bank. Phase 12. Closed when the game sets a price or a bound.
132. Lines whose end costs more than their work. A closed securitization desk pays $12,000 a month until its last loan is repaid, a syndications desk $25,150 against $2,000 of fees, and an insurer keeps four people at $136,000 a month to its last claim, by which one was seized while it closed. Safe: each closing says so. Phase 12.
133. Closed in Stage 36, first part. A swap desk whose dealer has failed is closed and started again with a dealer in business, which the proposal names; a launch or handover on one that has failed is refused (9.36.16). Mortgage banking, like every line, can be had again. Checked by `starting-again.test.ts`, which plays from the failure to a new swap.
134. Lines that no size of theirs pays for: community lending at the usual rates, mortgage banking at the usual price, an agency of one person, model portfolios (nothing earned, $3,500 a month). Middle-market customers of treasury management bring $159,000 more in 30 months on the worked example and cost only room. Safe: the studies say so before a launch. Phase 12. *Stage 36:* the [table](phase_9_acceptance.md#a2-break-even-against-the-ranges) names every line that does not break even at a size its team can carry. The owner accepts it as a listed exception, the figures to Phase 12 (9.36.25).
135. *Closed, Stage 35 parts F to H.* Corporate > Structure gives the sum past its date, the sum that clears it with a year of bills, and each way to it with the month the bar is gone. Checked by `group-money.spec.ts`, which follows it.
136. *Closed, Stage 35 parts F to H.* Checked by `looks.spec.ts`.
137. *Closed, Stage 35 parts F to H.* One rule says each month what to do now, and an end is named only where playing it on came to one (9.35.60). A dealer too small to sign an issue is led to more capital and what it carries is proposed. Checked by `closing-clients.test.ts` and `group-money.spec.ts`.
138. Closed in Stage 36, first part. The months of a proposed capital path have a chart with its table, before signing and on the ticket. Checked by `corporate.spec.ts` and a test beside Plan > Capital plan.
139. Closed in Stage 36, first part. An approval that can still be renewed waits for the player on Home in its last month, and the optional stop comes then. Checked by `answer-stop.test.ts` and `home-words.test.tsx`.
140. Closed in Stage 36, first part: no heading level is skipped, the names under a chart wrap or are thinned at 200% text, every alert names the page of its line, and every sentence of the engine that Corporate can show has plain words. Checked by `every-screen.spec.ts`, `alert-names.test.ts`, `corporate-words.test.ts` and `word-lists.test.ts`.
141. Closed in Stage 36, first part. A table grows with the text and shows as many rows at 200% as at 100%, on every screen, and no heading of Corporate’s tables is cut. Checked by `every-screen.spec.ts`, and looked at in both themes.
142. Closed in Stage 36, first part. After a change is applied or discarded the focus is on the line that says so, on all 36 screens that decide, and the page stays where the player reads. Checked by `focus-kept.spec.ts`.
143. Closed in Stage 36, first part, each of the six. Left as told: “It took nothing new, and its own records do not say why” where the engine keeps no reason for such a month. Checked by `business-words.test.ts` and `corporate-words.test.ts`.
144. A desk's limits are those the last month opened with (9.35.75), so an order just inside may be refused, about one month in twenty near the limit. Safe: the page says when they are of, and the refusal says why. The owner, or Phase 12.
145. Closed in Stage 36, first part, by tests: `record-tables.test.ts` (the unit of every column of 54 tables, by hand) and `held-choices.test.tsx`.
146. *Closed, Stage 36.* On a machine of GitHub Structure is whole in 0.12 to 0.34 seconds at the median, 0.59 at the slowest, and Home in 0.44 at a month's first visit and 0.04 after it ([table](phase_9_acceptance.md#c4-companies-in-debt-item-146)). Longer times return only on a loaded machine. *As it stood:* Corporate > Structure takes 0.8 to 1.9 seconds on the supplied data to follow a holding company in debt, and Home up to 2 seconds to judge several companies whose bills wait. Safe: drawn at once and filled in after, other screens open meanwhile, and no month or forecast asks for it. Stage 36 measures it.
147. Closed in Stage 36, first part. At a low confidence the handover, the page and Structure say in one sentence that the board agrees to no sum, and no word of the engine’s is shown. Checked by `starting-again.test.ts`, `exits-all-lines.test.ts` and `business-words.test.ts`.
148. Corporate > Structure follows a sale of shares at today's projection, so "no cash comes of it" may be said of a sale months off whose price comes back (14 of 293 pages played), and a loan payment missed before signed cash comes is not foretold where bills are unpaid already. Safe: each sentence begins "As things stand" and is drawn anew each month. The owner, or Phase 12.
149. Closed in Stage 36, first part, by tests of the three choices: `held-choices.test.tsx`.

Added by Stage 36, first part:

150. The other lines of 9.34.72 (swaps, syndications, community development, dealers, processing, trusts) still make what a rule had in force the player’s own when staffing is taken by hand, where the service desks, title companies and insurers now keep the player’s figure beside it (9.36.14). By reading; none was found to creep, as the title company’s price did. Safe: each page shows what is in force. Phase 12. Closed by the same rule for all, or by a reason why these differ.
151. A trust service closed by itself is over only with its department, so it cannot be had again while the department works (9.36.9). Safe: its page and the closing form say so. The owner, or Phase 12.
152. Small and older, seen in the reviews. Rows of the change list whose two figures read alike (“0.23% to 0.23%”), since the engine lists a change too small to show. A policy that eases prices back before loans have reached their band, told as “below the band”. Marketing handed over and taken back in the same month starts a little differently on Overview, the Budget planner and Delegation, each page showing what it sets. A closed and an open broker-dealer stand under one name in Structure’s chart. Time-series charts keep their 12 px text at 200%. At 1024 px and the touch size some pages run over the window at 200%. Safe: none misleads about money. Phase 12. *Stage 36:* one more. In Lending > Products at the touch size the heading “Offer” is a little wider than its cell; `all-screens.spec.ts` lists it as known.
153. *Closed, Stage 36.* Kept, with its reason. In 48 presses at 200% text the line is in full view wherever the button is whole in the window or cut at its foot. Only with two fifths of the button left at the top edge does it stand 24 to 67 px above. It has the focus and is announced. *As it stood:* The line that says a change is applied may stand outside a low window at 200% text where the button was pressed at its very edge. Safe: the focus is on it, and the next Tab goes on from there; the page is left alone on purpose, since moving it pulled readers away. Stage 36’s check of accessibility.
154. *Closed, Stage 36.* Once no change on the screen waits, the open question says so and names what Continue plays; it claims nothing of what the bank has taken (`on-its-way.spec.ts`), and the three cases no test held are held by `after-signing.spec.ts`. The other small cases are as they were. *As it stood:* Seen by the last review, rare. Continue pressed within a tenth of a second of Apply or Sign, before the engine has the order, asks rightly, but the question stays open once the order is taken and still says “without them” (older, every decision screen; way out: `Shell.tsx` lets Continue wait for an order on its way). An insurer’s cover form is not cleared by signing, so after a withdrawal the cover drawn up still stands as not yet in force, which is true. A bank short of liquid assets and crowded by large depositors at once joins the network with the reason of the first. Not held by a test: an insurer’s form cleared, a figure out of bounds typed after signing, a refused launch. Safe: the month is played with what was signed, and no money is wrong. Phase 12, or Stage 36’s check of recovery.

Added by Stage 36, acceptance:

155. *Closed, 29 December 2026.* *As it stood:* A syndications desk places nothing at the market's rate. Other banks must pay face for a piece (9.27.2) and value it at 96% to 97.5% of face, for the resale discount and the agent's 0.25%; the most a player may charge over the market, 0.42 points, is under the 0.49 to 1.26 it takes. And the desk's own piece is held to what closed, where a whole loan is brought forward at half. Three desks on the supplied data led nothing in 372 months. A fourth, at the dearest price for every property loan and with cash kept for it, led 5 of 20 requests in 240 months, and its bank held $16.4M of such loans at month 120 where the market's price brought $73.7M. Came with Stage 27. Safe: no cent is wrong, the bank makes the loan alone, and the line only costs what the page shows. The owner chooses among three ways out ([finding 1](phase_9_acceptance.md#findings-on-businesses); A is recommended), else Phase 12, before `syndications.json` is touched (item 9). Closed when a supplied-data game at ordinary prices reports led credits, or when the study and the launch say that it cannot. *29 December 2026, on the owner's word:* way A is built (9.36.43 to 9.36.48). A part taken as the loan is made is valued without the discount for resale and without the agent's 0.25%, which the borrower pays on top. What is still short of face is paid to the bank out of the arrangement fee, never beyond it. The kept piece needs half of it closed, as any loan. Checked by `led-at-market.test.ts` and `loan-subscriptions.test.ts`. Game 2 of the record, played again on the supplied data at the same orders, led 19 of the 23 requests over what the desk keeps where it had led none: $76.8M, of it $39.9M placed, for $199,358 of fees, $6,084 passed on (run [52442580775](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52442580775)). The other four, $20.0M, the bank made alone. The desk still loses: $2.84M on its own costs in the 144 months, after $0.57M of fees and servicing.
156. *Closed, 29 December 2026.* *As it stood:* A processor is charged for the accounts it hosts as if they were the bank's (9.34.49): about 70% to 95% of the bank's account costs, deposit insurance among them, and as much of its transactions. $13.0M a year at a bank of $2.4B and $24.9M at $8.8B, against $2.2M in the study, so its break-even with common costs is of a small bank alone. Came with Stage 34. Safe: a share in the management accounts; no company's books, cash, tax or capital move, and the page reckons its break-even on the share in force. The owner, else Phase 12, with item 89. Closed when hosted accounts and transactions weigh nothing in the bank's pools, or by the owner's word to keep them, said on the page. *29 December 2026, on the owner's word:* accounts and transactions hosted for other banks weigh nothing (9.36.49, 9.36.50). The company's people, their space and overhead weigh as before. In the example the base case breaks even at 197,853 accounts by revenue and 188,254 by risk weight, both inside the band, where it took 251,837 and 238,396. No decision, book or save reads the share. In the twelfth year of game 5, played again, the processor is charged $8.8M where it was $13.0M, and its page names a break-even, 528,047 accounts, where it named none (run [52444431483](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52444431483)). What is left is mostly people. Checked by `hosted-accounts.test.ts` and `data-services-study.test.ts`.
157. *Closed, 29 December 2026.* *As it stood:* The mortgage office of a holding company has no running result of its own: after its setup its people, fees and gains are all in the bank's row, though 12 §1 asks for a result of each business. By 9.6.2 the bank underwrites, funds and delivers. Came with Stage 6. Safe: nothing is counted twice or lost. The owner, else Phase 12. Closed when the office is paid for its work and bears its people, or its page says where they are. *29 December 2026, on the owner's word:* the office's page, Performance and Business health show what its work earned and cost, equal to the bank's row to the cent, and say whose books it is in (9.36.51). No money and no total moves. Checked by `office-work.test.ts`, `office-work.test.tsx` and `office-work.spec.ts`.
158. The engine's worker was sampled at 597 MB on Linux, where 600 are allowed and Phase 8 had 307, 508 of them buffers that fell to 237 as the next month was played. A sample is no peak, so the limit may be passed. Safe: no fault was seen, and most of it seems to wait to be let go. Phase 12's memory trace on the laptop, or sooner. Closed when the trace names what holds the buffers and the peak is under 600 MB.
159. What 22 §5 asks of the strategies and does not get. The conservative consumer bank earns 1.231% on assets in year five, over the 0.6% to 1.1% named (10.7 basis points over in Phase 8, 13.1 now). The rate buyer fails no more often in downturns, since no bank fails in 98 paths. The mortgage banker without staffing discipline has no scripted player, though its business is built. What held Growth's growth for 17 months is not proved. Safe: observations and no gates. Phase 12's scripted strategies. Closed when they are played on more seeds, and one Growth game prints its exams.
160. Banks merge far less than 22 §4 asks: 0.055% a year close on average, where it names 3% to 4%, since failures are the only exit and nobody enters. Safe: mergers are Phase 10's by 23. Phase 10. Closed by the same panel with mergers in it.
161. With a syndications desk a month is played about four times over, 12 at the most. Where a trade among the other banks cannot be paid for, the whole game is copied and the month played again from its start, once for each round of refusals (`loan-attempt.ts`), in every month a desk exists (`hasLoanDesk`, `game/month/loans.ts`), though the desk led in four of 240. On the supplied data a month takes 8.2 seconds at year 20. Came with Stage 27. Safe: no figure is wrong, only time is lost. The owner with item 120, else Phase 12. Closed when a month in which nothing is led, open or ordered is played once and shown the same to the last bit, or by the owner's word on the budget. *29 December 2026:* listed for Phase 12 by the owner's word (9.36.53).
162. What is changed on a deciding screen after Apply and before the engine's answer is dropped by the answer (`onApply`, `state/use-decision.ts`), and the screen says only “No changes to apply”. Older than Phase 9's screens. Safe: rare, and nothing false is said. Phase 12. Closed when a draft that is no longer the one sent is kept, as the business forms do.
163. A syndications desk loses money, and by the sizes of loans a larger bank would not help it. One game has measured it, up to $2.0B of assets with the least hold; what follows on larger banks is reckoned, not played. In game 2 it lost $2.84M on its own costs in 144 months, leading 19 loans, at a bank that grew to $2.0B. The desk costs some $300,000 a year before common costs, while the sizes borrowers ask for (`credit/material.json`) are the same at any bank, and what the bank may keep grows with its capital. Reckoned from those sizes, with capital of 11% of assets: keeping the least, a tenth of the legal limit, about one loan in 3 is over the hold at $1B, one in 13 at $3B and one in 200 at $10B; keeping half the limit, one in 35, one in 800 and hardly any. At $10B with the least hold a third of the dollars placed at $3B are left, for a bank lending the same share of its assets. 12 §3 advises the desk from $3B, and there the study earns only because it takes $75M loans as given: two years at $3B bring $3.8M on own costs, and the $10B bank, with no loan over its hold, loses $0.64M. The likely cure is that a larger bank is asked for larger loans, which also moves its concentrations, losses and lending limits, so it belongs to the calibration of all layers. Raised by the owner, 29 December 2026 (9.36.56). Safe: no cent is wrong, and the study and the page say what a desk needs. Phase 12, with item 9. Closed when a supplied-data game at a bank of $3B or more reports a desk that covers its own costs, or when 12's advice and the launch say that none does.
164. A borrower who leaves when asked for more collateral is not counted among the loans gone (`goneFrom`, `bank/loan-book.ts`), so the closing fees still waiting on that loan are spread over the product's other loans and not earned at once. Older than Phase 9's desks, and it holds for every closing fee. Safe: no cent is lost, income only comes later. Shown on a loan of $3.58M in a pool of $16.1M with $78,304 of fees waiting: $2,572 was earned that month where about $17,000 was due. The house's policy can ask for collateral too, and a loan sold one by one (`done.sold`) looks to be left out the same way. Mending it moves games with no desk, so it was left. Phase 12, with the calibration. Closed when such a loan is counted as gone and the pins are renewed for that cause.
165. *Closed, 30 December 2026.* One walk and one rule for every sale (9.R.27, 9.R.28). *As it stood:* An order can sell securities that a lender's loan rests on. Pledges are reckoned at the average lendable share of all securities, so a sale of the class a lender takes can leave its loan on nothing. Shown: $3,191,510 owed to the Home Loan Bank, all $8.0M of notes sold, corporate bonds left, which it does not take. Older than the review. Safe: no cent is lost, and the next month's borrowing is held to what is left. The owner. Closed when what may be sold is reckoned lender by lender.
166. *Closed, 30 December 2026.* One rule on every line (9.R.29). *As it stood:* Companies at work are refused capital in the last month of their agreement or license on nine lines (merchant, both leasing, broker-dealer, the four advice and agency lines). And a swap company or a municipal company can still be formed on an agreement that has ended, as securitization's could. One rule for all would close both: `permitted`, `businesses/settle.ts`. Older. Safe: the money comes home when the business is closed. The owner. Closed by the test of `capital-at-work.test.ts` over every line.
167. *Closed, 30 December 2026.* What is signed is paid; what is left is item 176. *As it stood:* A contribution or an answer within about two months of the holding company's own bills (some $8,300 in the example) of all its free cash is signed and then refused, since the bills are paid first. Older. Safe: the player is told that the cash was short. The owner. Closed when the most that may be signed leaves the bills out.
168. A save altered by hand to withdraw the consent of an answer waiting with the Federal Reserve opens, and stops the game in the month it is due. Older. Safe: no order of the player's reaches it. Phase 12. Closed when a load checks that consent as it does a charter's.
169. *Closed, 30 December 2026.* The fee follows prices. *As it stood:* The license of a title company in another state costs a flat sum at any date, where every other fee follows prices. Older. Safe: quoted and paid alike. The owner. Closed by a fee at the month's prices, or a reason.
170. Three kinds of cash stand as operating in the statement of cash flows and are investing by nature: the sale of the guaranteed parts of small business loans (`sba.delivery`, $22,920 to $105,419 a month in the example), government-insured home loans bought back and collected (`mortgage.buyout`, `.shortfall`, `.collection`, some $16,000 each way, and the like inside `servicing.N`, $14,775 to $19,219 a month), and what a bank lends its parent (`affiliate.advance`, `.collect`; no game orders it). Older. Safe: total cash ties, and `corporate/cash-sources.ts` names each as misplaced. The owner. Closed when each is moved, with its test.
171. A sale's residual with its last cent of par is held whole by the bank, so it is given that month's whole residual. Older. Safe: rare, a month's interest at most. Phase 12. Closed by the share of ownership in that month.
172. The leverage framework's grace counters in a save are not checked against its closes, and the alert of grace always says four quarters, also where fewer are left in the window. Older. Safe: only a save altered by hand carries false counters. Phase 12. Closed by the check and the words.
173. The order of the month near a limit. Loans are made before the month's repayments come in, and room is set aside for a whole large loan as it is approved, though it closes in a later month. Older than the review; it shows now that limits hold. Five example banks were refused $0.40M to $0.65M in one or two months and would have ended inside; the asset-based bank ends most months near 20% on a floor of 15%. Safe: cautious, never outside a limit. The owner. Closed when only what the month will pay is set aside, in the forming of loans.
174. Three gaps of the funding rules beside the walk: where no limit holds, what a bank could lend does not net the Home Loan Bank's stock (up to $0.8M of certificates or the window, in 3 of 900 banks); the player's own queued advances and certificates are not taken from the rule's allowance; and Funding's "What the bank could lend this month" leaves the board's limits out. Older. Safe: the alert tells of a limit passed. Phase 12. Closed by the same walk behind all three.
175. An order for municipal bonds can take a bank under its floor, since half of what is bought stops being liquid (22 of 46 months at the most, with an order for all the free cash each month). Older. Safe: the player's own order, and the alert tells. The owner. Closed when the ticket says what an order does to the floor.
176. The holding company's purse, what is left of item 167. Capital for one of its companies signed after a contribution for all the cash is accepted, and the contribution is then refused. A listing of its shares signed first lapses after a contribution for the most, since its consent is asked again with what was already paid. And a signed dividend that is later refused was still taken off the most, so that month's most is too low; so is an answer's beside a signed loan repayment, which lapses while the request is open. Older, but for the last. Safe: no cent is lost, and the player is told. Phase 12. Closed by one purse asked by every order that spends from it.
177. Three small points of the follow-up's review. What a bank may lend does not count the stock the Home Loan Bank gives back as old overnight advances are repaid (up to $1.1M more, in 287 of 7,710 random banks). No test holds the excise tax on shares bought back in the most that may be signed. And the tests of withdrawn orders would pass a refusal where another order of signing would have been taken. Safe: the first is cautious, and the other two are tests. Phase 12. Closed by the stock in the walk, and two tests.

#### Stage 35 handoff

**Stage 35, parts A to D, 26 December 2026.** The section Businesses: a catalog of all 60 lines, a launch in five steps, a page and orders for each business, one change for several, add-ons, partnerships, performance and health; and any order signed this month can be taken back until Continue. [Decisions 9.35.1–34](OWNER_DECISIONS.md#phase-9-stage-35--dedicated-screens), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-26--phase-9-stage-35-parts-a-to-d--dedicated-screens-the-businesses-section), the [evidence](../../denovo/README.md#stage-35-parts-a-to-d-verification).

Preserve:

- No screen reckons what the engine can say. What is open is tried on a copy (`ordersOpen`, `changeTerms`, the add-ons), and its reason is the engine's.
- `proposedTerms` is the one source of terms, for the catalog, the launch, the add-ons and the studies. `fieldsOf` and `beyondUsual` are the one place that bounds a draft: a family's own form uses both.
- Whoever wants what a month changed reads `monthChanges(state)`, never `state.changes`. An order that replaces something as it is signed is kept by `keep()` (`game/kept.ts`), called once in `submitDecisions`.
- A withdrawal is accepted only if the player could have reached that game without the order and a save of it would open.
- What a bank's past does to a line is told by `line-history.ts`, and what stands against a restart by `restart.ts`: one sentence for each cause.
- Every cut of `engine.performance` equals the income statement of the same books and months, or shows no figure.
- A new sentence or control of the engine needs its words: `business-words.test.ts` reads the code and fails without an example.

Found the hard way (for `CLAUDE.md` §8.7 when the owner next edits it):

- A reason with three causes in one sentence is false for two of them. Tests did not see it; a player did.
- Two copies that both fail to reproduce a month prove nothing by agreeing.
- A term equal to what is *set* may differ from what is *in force*: compare with the second.
- A button that is off while something loads loses the press. Let the next step say that it waits.
- A test that types into a list waits for the option before it presses Enter.
- Tests made by `it.each` need names of their own: GitHub counts each name once.
- A sum a player is told to pay must be proved by paying it: played forward, once, and the thing done. A debt is not what a company lacks.
- Whatever a correction adds is new and needs its own look: the worst fault of round 2 was in what round 1 had added.
- A version sent to GitHub while a builder is at work may hold half an edit.

**Stage 35, part E, 27 December 2026.** Each line has a page of its own: launch terms, orders with what the month would make of them, figures against the books, and its end. [Decisions 9.35.35–56](OWNER_DECISIONS.md#phase-9-stage-35--dedicated-screens). A new family is a view in `packages/sim/src/businesses/` named in `family-views.ts`, words in `config/data/ui/families/`, a screen named in `families.ts`, and a game in `business-games.ts`.

Preserve:

- Why a business takes nothing new comes from `holds.ts`, line by line, and from nowhere else; `holds.test.ts` holds each cause.
- A page's result row is set against the line's own accounts by a test, at work and while it closes (`family-accounts`, `desk-accounts`).
- What a closing company needs is played to its end on copies (`pay-in.ts`, `hand-on.ts`) before a sum is named.
- An order the twelve-month projection cannot show is foretold by `monthAhead`.

Found the hard way:

- "Yet", "next month" and "it goes on" are true of a business at work. Read each page in every state: `BUSINESS_GAMES` told to close, month by month.
- What a form proposes must work: play it as proposed, not only as the test's fixture has it.
- A bar that looks at what is set up misses what is signed, proposed or approved.
- A test that names something as missing ("no team", "no such line") fails when another part adds it.
- A test that sets a run says whether it goes on.
- Two sessions that build the same shape at one time need the shared piece named before they begin, and a message waits until the other has finished its piece.

**Stage 35, parts F to H, 27 December 2026.** The screens there were tell the businesses too: Corporate > Structure, Risk, Capital, Disasters, Plan > Forecast, Industry > Businesses, Reports, Home, the change list and Delegation; and the journeys and the last look. [Decisions 9.35.57–78](OWNER_DECISIONS.md#phase-9-stage-35--dedicated-screens).

Preserve:

- What a closing company is to do comes from `stepOf` (`businesses/closing.ts`), in the monthly advice and in what is foretold; no later payment or month is named where no end was found.
- Home names no sum to pay for a closing company: its page alone does.
- A desk's figures stop at its last month (`asLeft`), and a projected row of a business that is over says `over`.
- The engine's worker loads words and never a component: `@denovo/ui/format`, held by `worker-imports.test.ts`.

Found the hard way:

- A page that is drawn anew after every order loses what it has just said, and the focus: keep the last answer until the next is read (`useKept`).
- `?with=1` is read as a number: a link by number needs a reader that takes one.
- A cost kept in dollars beside others in cents is shown a hundred times too small, and a score out of 100 a hundred times too large as a share.
- A new table names its own width at 200% text (`TableScroll`), and a figure keeps its sign (`Whole`); `looksRight` in `e2e/looks.ts` finds what does not.

#### Stage 36 handoff

**28 December 2026.** The acceptance of Phase 9: the [record](phase_9_acceptance.md), the [decisions 9.36.24 on](OWNER_DECISIONS.md#phase-9-stage-36--acceptance), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-28--phase-9-stage-36--acceptance), the [evidence](../../denovo/README.md#stage-36-verification). The run of Phase 9 ends here and waits for the owner.

Preserve:

- `acceptance-lines.test.ts` holds the list of 12 by hand. A line added or taken out changes the list there, on purpose.
- `all-screens.spec.ts` opens every page in five settings and names what is wrong. A new page joins it through `sections.ts`; its list of known faults has one entry and is not a place for new ones.
- A table that runs past its panel uses `TableScroll`, which takes the panel's title as its name and says that it goes on.
- The question that Continue leaves open says whether changes wait on the screen and what Continue plays. It never says that a change is in force: a draft may have gone by the browser's Back or been dropped.
- A figure of the panel or the strategies is reckoned again from the raw rows, not copied from the printed table.
- `own-books.ts` reckons from the journals and calls no total of the engine. If it differs, find out which of the two is wrong before changing either.
- A bank's total capital can be under nothing while the bank is still open. The limits that fund finance, asset-based and warehouse lending save are then nothing. Correspondent banking saves the figure as it is, and its page tells nothing: a floor in what it saves would make older saves play on otherwise.

- A part taken as a led loan is made is valued by `loanQuote` in a reading of its own (9.36.43). A part sold later is priced as any loan bought. Only `subscribeLoan` asks for the first.
- What the mortgage office's work brings is a read model beside the rows (`office-work.ts`). It joins no total.

Found the hard way:

- A study's word that a customer or a bank will say yes is an assumption. The syndications study had an invented panel say yes; the game had not done so since Stage 27, and nobody had played the desk on the supplied data.
- A forecast's time depends on the machine more than on most changes to the engine. Three machines that met the budget did not mean that the fourth would: the final chain got another and failed. Time it on more than one before calling it slower or faster, and give each run a machine of its own.
- An engine that is a tenth faster in single functions may be no faster as a whole. Three rounds turn about on an idle machine showed it.
- A game played to see a line at work needs a plan first: cash, prices and standing decide more than the line does. A trial that changes the plan is counted and told.
- A visual test that takes its picture while the page says “Calculating” differs from run to run.
- A test that names a line in a list does not hold it. Take the line away and see the test fail.
- “No draft on the screen” does not mean that the engine has it. A sentence that says what happened needs to know that it did.
- A state no test plays may be refused only when the player opens the save: the checks that stop a month are off in the player's build.

**What Phase 10 needs first.**

- The owner's word, a plan of its own confirmed by the owner (`CLAUDE.md` §8.2), a runner and a recovery branch of its own: [Running a phase](RUNNING_A_PHASE.md).
- Items 155 to 157 are mended. A bank that is bought may bring such desks with it: a syndications desk leads loans now, and pays part of its fee on to the banks that join.
- Item 14: the purchase of a business and the closing of a sale are read models today and move no cash. `line-catalog.test.ts` and `acceptance-lines.test.ts` hold a purchase to a proposal, and both change on purpose then.
- Item 160: the panel of 30 seeds is the measure of mergers. Its rows without them are in run 52336872793.
- Room in time and memory: items 26, 120 and 158 say how little is left in long games. A bank that buys others will hold more loans and more lines.
- A last step in its plan, on the owner's word of 29 December (9.36.58): archive and clear the phase's working branches, and decide what becomes of the three of Phase 9: [Closing a phase](RUNNING_A_PHASE.md#closing-a-phase-the-branches).

#### Stage 36, first part, handoff

**28 December 2026.** Built before the acceptance, in the session that closed Stage 35. [Decisions 9.36.1–23](OWNER_DECISIONS.md#phase-9-stage-36-first-part--before-the-acceptance), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-28--phase-9-stage-36-first-part--before-the-acceptance), the [evidence](../../denovo/README.md#stage-36-first-part-verification).

**For whoever runs the acceptance, in a new session, on the owner’s word.** *Done since: see the [Stage 36 handoff](#stage-36-handoff).* Units A to F of row 36 were all to do then. The recovery record is at `PENDING_CI` for this commit and can save nothing once a second commit is on `phase-9`: until then keep safe copies on the session’s own branch. The acceptance’s commit is titled `Phase 9, Stage 36 correction: ...`, and `reconcile` then closes the stage, as it did for Stage 35. Correction rounds were counted for each piece here; the acceptance has its own.

Preserve:

- When an agreement ends is asked of `endsIn` (`businesses/agreement.ts`) and of nothing else. The signed terms never change; a renewal is a dated entry beside them.
- Whether nothing is left of a business is asked of `discharged` (`companies.ts`), and whose a service is, of `line-history.ts`. The bank’s last card business and whose clients’ sweep the books hold are asked of `card-desks.ts` and `custodian`, never of the first desk of a kind.
- What a rule holds back never becomes the figure the next rule starts from: `own-terms.ts` keeps the player’s own beside it, term by term.
- A table’s height is given to `DataTable`, never to a box round it. After Apply the page is never moved under someone who has scrolled, pressed or typed.
- A figure a person typed is kept with every decimal; what a rule reckoned is shown to the hundredth and stays exact in force.

Found the hard way:

- In most rounds the next fault was in what the round before had added. The mends that held were the smallest, and took something away.
- A sentence that gives two figures is judged by the figures as they are shown.
- A key pressed while a row is still being drawn must say which cell it wants, or a late effect of the row before takes the wish.
- A page’s `scroll` event comes before the size observer in the same frame, also for the browser’s own scroll.
- A browser test that fails once in hundreds is a race somewhere: two of three here were faults a player could meet.

#### Stage 34, the rest handoff

**Stage 34, the rest, 26 December 2026.** The other banks earn fees on businesses with clients, people, starts and ends; the group has one rule for common costs, orders, restarts, tax, exits and who decides; its totals hold every late loan; and its owned companies stand in capital and rate risk. [Decisions 9.34.24–97](OWNER_DECISIONS.md#phase-9-stage-34-the-rest--industry-and-group-reconciliation), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-26--phase-9-stage-34-the-rest--industry-and-group-reconciliation) and the [worked figures and measurements](../../denovo/README.md#industry-and-group-reconciliation). Run `pnpm sim:run --industry-lines-example`. Save 118, rule 61, industry businesses schema 1, no migration, no new account. The standard game's two pins are set a second time in the stage, on the owner's word (9.34.24). Nothing was merged into `de-novo` or `main`, or deployed. Items 112–122 are new, so the next stage's start at 123. **The run ends here (9.34.10): Stage 35 is not begun without a new word from the owner.**

Preserve:

- Every filed fee dollar stands in one place: a family or the rest with its reason (`industry/businesses.ts`; invariant `industry.businesses-tie`). A family's income replaces the filed yield and is never added to it.
- What the player's desks win comes off the other banks and the outside providers once, and comes back the same way.
- Off in config (`on: false`), and in every replay and forced economy, the other banks earn as filed. The first month of a game is the filed one to the last bit.
- `allocate` is the one place where common costs are shared. A company's own row takes nothing.
- An order for a company's money is judged by `settles`, which plays the coming month by the same steps that will settle it. A new use of a company's cash joins those steps, never a formula beside them.
- `handedTo` (`who-decides.ts`), `openingPaid`, `wouldStop` and `homeward` are one rule for every line. A new line joins their tests' lists of 21.
- Whatever adds up the bank's loans reads `heldApart` too. A line a company of the bank may run that earns a rate joins `owned-rates.ts`.
- `companyDebts.owed` is debts alone and the allowance stands beside it. The risk-weighted assets take both; the leverage and tangible ratios take the debts.
- `moneyToLend` is one room: what is promised first, then new loans.
- `agents` from entity 1,000,000 is taken by the banks' starts.

Found the hard way in Stage 34 (for `CLAUDE.md` §8.7 when the owner next edits it):

- A game's industry that earns a share of its own size compounds. Fees need a volume that somebody else can win.
- A rule that draws by what each holds now turns small lasting differences into large ones over twenty years; drawing by standing does not.
- Two parts that each pass may refuse a good save together: the join of a failed dealer with a check that draws failures again did. Read every check of a save after a join.
- A question asked as an order is signed and again at the lock must be the same function, or what is signed is stopped the same month.
- A bank's earnings of a year may not be added to a buyer whose own year does not count yet.
- An examiners' report may take a line's standing away after the month is locked. Whatever of the line is reckoned before the report and after it must be reckoned alike: `every-line.ts` opens all 41 lines for a test that asks it of each.
- Long games of a whole group find what tests of one line do not: the stop came in month 73.
- An import that closes a loop of files can hide the stand-in a test puts in one of them, and the test then runs without it. A small file of its own breaks the loop.

**For Stage 35 (screens), when the owner gives the word.** Items 13, 25, 44, 46, 57, 79, 91, 96, 100 and 119, and the second half of 56.

**For Stage 36 (acceptance).** Item 120. The studies of items 32, 39, 52, 75 and 89 read beside supplied-data games, item 10, and the long histories.

**For Phase 12.** Items 112–118 and 122; the shared rows of altered saves (28, 34, 40, 50, 53, 70, 77, 83, 90, 101, 110, 116); the figures of `businesses.json`; and the source checks the owner owes.

#### Stage 34, part 1 handoff

**Stage 34, part 1, 26 December 2026.** Four repairs of losses and capital, before the other banks' businesses and the group: the reserve on loans one payment behind, all missed interest paid on catching up, home construction loans recorded at what is lent, and the debts of companies the bank owns in its capital ratios. [Decisions 9.34.1–23](OWNER_DECISIONS.md#phase-9-stage-34-part-1--four-repairs-of-losses-and-capital), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-26--phase-9-stage-34-part-1--four-repairs-of-losses-and-capital) and the [figures and measurements](../../denovo/README.md#four-repairs-of-losses-and-capital). Save 117, rule 60, no migration, no new account, no figure of config. The standard game's two pins and the 86 hashes of the two reference files are set again, on the owner's word. Nothing was merged into `de-novo` or `main`, or deployed. Items 66, 82 and 99 are closed; 109–111 are new, so the rest of the stage starts at 112.

Preserve:

- Whatever moves loans between stages (`LoanGrid.late`) moves their missed interest with them (`LoanGrid.arrears`). Owed as the month opened, missed, paid and given up tie by product every month.
- Whatever changes the balance of a home construction cohort runs between `openDraws` and `closeDraws` (`bank/commitments.ts`). A record's `balance` is what is lent and `committed` the commitment; `committedOf` answers for any loan.
- What a company the bank owns owes is read from that company's ledger (`companyDebts` in `businesses/books.ts`), an advance of the bank's own left out. The group takes off what the bank adds.
- No row of the management accounts stands below nothing.
- The other banks' own books are untouched, so that the replays are too.

Found the hard way (for `CLAUDE.md` §8.7 when the owner next edits it):

- A check of a save that reckons the past from a rate or a balance of today refuses a good save as soon as that rate has moved. Hold such a figure to what was recorded, or say that it is not proved.
- A repair of one rule has to be looked for in every kind of holding: the investors in SBA loans had a line of their own that still paid one month.

**For the rest of Stage 34.** It mends what 9.34.9 names, and the servicing fee on home loans collected for others for the months missed. The figures to compare with are this part's.

#### Stage 33 handoff

**Stage 33 Shared shocks, 25 December 2026.** The nation's storms once a month for everybody, aid and rebuilding by county, what they do to the bank's loans, property and offices and to the other banks' late loans; outside companies that fail, once for all who rely on them; and one table of who takes what. [Decisions 9.33.1–48](OWNER_DECISIONS.md#phase-9-stage-33--shared-shocks), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-25--phase-9-stage-33--shared-shocks) and the [worked examples and measurements](../../denovo/README.md#shared-shocks). Run `pnpm sim:run --shocks-example`. Save 116, rule 59, shocks schema 1, no migration, no new account. The standard game's two pins and one of `save.test.ts` are set again, on the owner's word (9.33.2). Nothing was merged into `de-novo` or `main`, or deployed. Open items 98–108 are new, so Stage 34's start at 109; 41, 54 and 88 are closed; 26, 47, 82, 89 are widened; 6 and 8 point to the measurements.

Preserve:

- One draw a month for the nation, on `disasters` 0, before the county economy. Every reader takes `work.storms` or `state.shocks.struck`; `damageIn(shocks, month)` is the one place to ask what struck a county.
- Switched off in config (`storms.drawn`, `suppliers.drawn`), every game is Stage 32's to the last bit. It is for proof, never a choice of the player's.
- Three causes reach the bank's loans, each once: collateral, late payers, jobs. No overlay on the allowance and no fourth add-on to the odds.
- The insured share stands once (`insurer.json`, `ownersShare`); owners bear the rest.
- Effects are worked out from the record and never kept: aid, rebuilding, shut offices, the dip.
- `interrupted(state, id)` is the one question whether a line is stopped. A new line reads it, and has a place in `companies.ts`, or a test fails.
- A company's draw hangs on its name (`events`, from 2^31 up). `credit` 25 is taken.
- A forecast and a given economy draw nothing, and go on with what has struck.
- The figures of `shocks.json`, frozen.

Found the hard way in Stage 33 (for `CLAUDE.md` §8.7 when the owner next edits it):

- The usual seed of the older tests has a supplier fail in its first month. To tell a moved figure from a fault, set `suppliers.drawn` to false and run the test again.
- A test that places a storm by hand puts a row in `state.shocks` for the month about to be played (`strike` in `bin/shocks.ts`). Such a game can be played and not loaded: its record is not what the seed drew.
- "Interest missed is paid" was a requirement nobody had checked against the inherited rule, and a wide band in the test hid it. Work the whole amount, not the first month's.
- A rule carried into thirty lines by one function needs one test for each line: taking it out of any of 13 lines failed nothing.
- A case is `effective` from its approval, before the bank has paid a cent for it: what a line costs or loses is asked once its opening is paid (`openedIn`).
- What costs the bank nothing leaves no entry in its journal, so nothing but its own draw proves it in a save. Such a proof judges by the odds in force: a test that raises them saves only once the months they reach back over were played at them.
- An invented company's name is its draw. A bench whose company fails half way takes another name; its expected figures are not rewritten.
- Reviews that sample find rules without a test for as long as they look. Take out every line the stage changed, one at a time, before the last review: it found ten that three reviews had not.
- A question asked at the close is of the month to come, and the same question early in the month is of the month under way.

**For Stage 34 (reconciliation).** First the owner's two changes (item 99) and the construction loans (item 82), then items 104 to 106 and 108 and what older stages sent it. The next long games with several shocks at once are its own. `register` lists who relies on whom; an affiliate's interruption costs it its month and the bank nothing (9.33.39). The standard game's figures to compare with are this stage's.

**For Stage 35 (screens).** `engine.shocks(state)` serves the tracker, the offices and the suppliers; the alerts are `disasterStruck`, `officesStruck` and `supplierFailed`. Item 100.

#### Stage 32 handoff

**Stage 32 Processing, 25 December 2026.** Catalog 40: a company of the holding company that runs other banks' accounts, with contracts, conversions, steps of capacity, outages and a charge from the bank for what it lends. [Decisions 9.32.1–43](OWNER_DECISIONS.md#phase-9-stage-32--processing), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-25--phase-9-stage-32--processing) and the [worked examples and measurements](../../denovo/README.md#processing). Run `pnpm sim:run --processing-example`. Save 115, rule 58, data services schema 1, no migration. No account is new and no golden hash moved. Built in a side copy beside Stage 29 and joined onto Stage 31. Nothing was merged into `de-novo` or `main`, or deployed. Open items 84–97 are new, so Stage 33's start at 98; 31, 48, 61, 64, 70 and 76 are widened; 6, 8 and 26 point to the measurements.

Preserve:

- With no agreement signed the `processing` line is what it was, to the cent. No legal gate was added: contract, control and size minimums are soft.
- No client is a bank of the game, and none of its accounts becomes a deposit, a customer or a loan of the player's. The bank's core tier, conversions, incidents and staff know nothing of the line.
- The charge recovers two named costs of the bank and no more. What is neither paid nor covered comes off both books in the same month, so the bank's capital never rests on a bill its affiliate cannot pay.
- Clients' deposits pay no bill, no tax and no dividend, and go back whole.
- Its cash goes to deposits given back, then outside suppliers, then the bank's charge at 11a before any entity order, then tax as cash comes.
- `settleDataServices` stays before the first trial of the group in the corporate phase.
- `servicesConflict` runs after every change that touches entity orders, the desk, staffing or modes. A new use of a processor's cash belongs in the desk's `work`, or a dividend will overrun it.
- The player signs every contract; a policy hires and rents inside bounds.
- The study's bands and the figures of `data-services.json`, frozen. `events` 8 to 12 are taken.

Found the hard way in Stage 32 (for `CLAUDE.md` §8.7 when the owner next edits it):

- What a subsidiary owes its bank is income of the bank's: bound it by what the bank has and pays, and by what covers it, or an affiliate that cannot pay lifts the bank's capital.
- A price in config that somebody signs later than 2026 follows the price level, as every other price does.
- Shares of a cost pool are read from one split. A row of one split added to a row of another counts part of the pool twice.
- A message that tells the player to pay before a restart is a promise: play the cure to the restart, with a small parent as well as a large one.
- A setting that is a bound under a policy and a number by hand needs a rule for the change from one to the other (26 §1), and the check of a save must use the same one.
- A config schema knows no price level: a bound on a price that is signed in the game is judged in the game, and again on load at the price level of the month it was signed.
- The time limit of a test on a busy machine hides a fault, or looks like one caught: run what the clock stopped again by itself.

**For Stage 33 (shared shocks).** `clearDataServices` draws the month from `events` 8 to 12: requests, conversion slips, outages, what clients do, and who pays late. An outage of the platform is one draw and its hours; a shared event can pass its own hours there, and credits, repair, notices and stranded people follow. A client's failure is a draw of its own on the same terms as a downturn's. The bank's incidents stay apart (9.32.11).

**For Stage 34 (reconciliation).** Items 84 to 87, 89, 92, 95 and 97 land here. The bank's row `affiliate.<id>` bears common costs by the people lent (9.32.27), and the charge is among the eliminations. A company that has wound down sends home all it has left. Buying a processor is Phase 10's, with item 14.

#### Stage 31 handoff

**Stage 31 Title, 25 December 2026.** Catalog 38: a company of the holding company that closes the bank's own first-lien home loans (`settlement`), and one of a financial holding company that sells an outside title insurer's policies beside it (`title`). [Decisions 9.31.1–30](OWNER_DECISIONS.md#phase-9-stage-31--title), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-25--phase-9-stage-31--title) and the [worked examples and measurements](../../denovo/README.md#title). Run `pnpm sim:run --title-example`. Save 114, rule 57, title company schema 1, no migration. No account is new and no golden hash moved: `save.test.ts` and `economy-game.test.ts` pin what Stage 30 left. Built in a second session and joined onto Stage 30. Nothing was merged into `de-novo` or `main`, or deployed. Open items 74–83 are new, so Stage 32's start at 84; 31, 48, 61, 64 and 70 are widened; 6, 8 and 26 point to the measurements.

Preserve:

- Closings alone without financial standing, policies only with it (the owner, 9.31.1). No other gate was added.
- In code it is `titleCompany`: `title` already means a loan bought from another bank.
- Its files are read from the bank's books by one selector, `flowOf`. Neither `mortgage.ts` nor the lending step knows of it, and the bank's ledger, loans and staff are the same to the cent with files and without.
- The title insurer's part of the premium is never spent: not on bills, mistakes, tax or a dividend, and never as security for an advance (`insurersMoney`, `keptFor`).
- Its cash goes to mistakes, then bills, then tax. What it cannot pay waits, stops new files, and bars a restart.
- What is accepted as it is signed is what settlement does (9.31.23). `dividendCeiling` is one function for the view, the signature and the settlement.
- A place is where the bank has an office, a territory included. No list of states in config says what is one.
- The study's bands and the figures of `title-company.json`, frozen. Its common costs are measured by the rule of `MEASURED`.
- `events` 13 to 15 are taken: 13 which closings went wrong, 14 what each cost, 15 other states' answers.

Found the hard way in Stage 31 (for `CLAUDE.md` §8.7 when the owner next edits it):

- A hire already on its way meets a hiring freeze: a change planned for a month must be carried out, held or dropped in it, or the month's check finds it overdue and stops the game.
- An order on the people of a stopped business must be carried out or refused, or they are paid for as long as it stands still.
- `states.foreclosure` is not the list of all states and territories. Read a place from the counties.
- A study's common costs are measured on the line's own example at work, by both methods, with the number of people said: a flat figure without a source passed one full review.
- The player's build runs without the monthly checks, so a fault they would catch shows only when the save is opened again.
- A stage built beside another is joined line by line in the shared chains, and then asked the questions the other's reviews asked: three orders of this one failed them.

**For Stage 33 (shared shocks).** Mistakes are drawn once a month from `events` 13 and 14, and nothing joins them to a storm, a fall in house prices or an operational incident of the bank's. An incident at the bank stops new files. A shock to rates or home lending reaches the company by itself, through the bank's applications and closings.

**For Stage 34 (reconciliation).** The company is charged no common cost (item 75) and nothing passes between it and the bank but an advance and its fee. One that has wound down sends home all it has left. Item 82 comes first: a bank that offers home construction loans stops the game, or plays on with a wrong record. Items 75, 76, 78, 80 and 83 land here too. Buying a title company is Phase 10's, with item 14.

#### Stage 30 handoff

**Stage 30 Community development, 25 December 2026.** Catalog 37: a desk of the bank, a corporation of the bank and one of the holding company, with loans to community development funds, deposits at community development banks and, at the bank alone, shares of housing and new markets tax credit funds. [Decisions 9.30.1–50](OWNER_DECISIONS.md#phase-9-stage-30--community-development), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-25--phase-9-stage-30--community-development) and the [worked examples and measurements](../../denovo/README.md#community-development). Run `pnpm sim:run --community-example`. Save 113, rule 56, community and tax credit schemas 1, no migration. `save.test.ts` now pins 845a033c7f1eeedd / 4feb01eb8ba3b910 and `economy-game.test.ts` 885125328318501d / 9a2acb4835fd29df, each re-pinned once with the old pin proved first. `beforeCommunity` in `test/previous-books.ts` removes the seven empty accounts, and the default game prints the result as "Without community development accounts". Three candidates failed their reviews; the owner allowed a third round, and both reviewers then passed the whole stage (9.30.49). The owner has left the capital ratio of a bank with companies of its own to Stage 34 (9.30.50). Nothing was merged into `de-novo` or `main`, or deployed. Open items 51–73 are new, so Stage 31's start at 74; 31 and 48 are widened; 6, 8 and 26 point to the measurements.

Preserve:

- Credits are earned, used and taken back on the bank's own return alone (the owner, 9.30.1). `accrueReturns` takes them as an optional input: a return without them takes no new branch, writes no field and comes out the same to the cent.
- A credit is once in one place: used, carried, lost or lapsed, by the year it was earned. Use is worked again each month from the year's start. The month's order is losses, taken back, earned, used, December's end, and only then the asset, its support and its reserve.
- The 15% covers the bank and its own corporations (the owner, 9.30.2). `welfareCount` is the one figure of what counts, asked for at signature and at settlement. No other hard limit was added.
- One figure, `developmentHeld`, feeds the act's level and the community's view of the bank. What is held counts before the level the player pays for (the owner, 9.30.3). With nothing held both are as they were to the last bit.
- Only the player signs a launch, a fund, capital, a renewal and an exit. A policy signs loans and deposits inside bounds that open at zero.
- A payment is made whole or waits. With an installment overdue a month's credits are lost.
- Each desk of the bank bears the credits of its own funds, whatever desks there are beside it (`shareCredits`, `tax.credits.desks`), and the shares add up to the return's figure to the cent.
- A suspended corporation may be brought any sum, one winding down what it was lacking at the last close, and what only pays bills, tax and promised draws is outside the 15% (9.30.14), but in a month in which the bank or its corporations take on anything new (the owner, 9.30.48). The signature and the settlement read the same close, and the view's `distributionCeiling` says what the engine allows. `community-owner.test.ts` plays every state with every sum.
- Every place that reads loans, late loans, losses, the allowance, promises or deposits at banks, at the bank and in the group, now holds this line or leaves it out for a stated reason (9.30.47; the tables are `evidence/s30-fw2a-handoff.md` and `evidence/s30-fw2b-handoff-2.md` on `phase-9-checkpoints`). A new reader of loans takes this line in, or says why not, and a new total on a screen joins `community-totals.test.ts`.
- The study's bands and the figures of `community.json` and `tax/credits.json`, frozen.
- The seven accounts stand just before the insurer's eleven. `credit` 23 and 24 are taken; Stage 31 has `events` 13 to 15.

Found the hard way in Stage 30 (for `CLAUDE.md` §8.7 when the owner next edits it):

- An inherited test holds the insurer's eleven accounts next to 1350: a new account goes before 1660.
- What lapses in a December must be gone before anything is measured that night, or the asset does not tie to the table saved at the same close.
- A limit set by a change of owners must fall with what is later taken back of its year, or it holds credits earned afterwards.
- A forecast that spreads failures over the months never brings an investment under its cost, so it shows no write-off unless the expected one is taken.
- A figure measured for a study over twelve months must be read from twelve working months, by a rule written before it is run: this study's was first read after two of winding down, as Stage 29's was from a suspended company.
- A conversion leaves the bank with two desks of one line. Whatever belongs to a desk is found by the desk that holds it, never by the last one.
- A sum checked at the signature and again at settlement must be read from the same close, or the month's own receipts refuse what was accepted: play the month in the test, and not the order alone. Four faults were of this kind until every state was set against every sum in one table and one test.
- A new kind of loan is left out by some reader each time one is sought by memory: list every reader first, by the ledger's roles and the books' own functions, and the sums the screens make for themselves. The list made in round 2 still missed a screen; one test of every total against the ledger found the rest.
- What a study leaves out of the accounts' charges is found by playing a month and reading the desk's own row.
- A test whose name says a figure moves must hold the figure: one that only asked that two states differ passed with the join taken out.

**For Stage 33 (shared shocks).** `clearCommunity` draws one figure for each holding on `credit` 24, and `service` in `community-book.ts` fails it where the figure is under the month's odds. For a fund `fundMonth` (`community-funds.ts`) takes the share of it that is lost, today a tenth of a housing fund and the whole of a new markets one: a disaster can pass a share of its own there, and the write-off, the credits taken back and the tax follow. No holding has a county yet (item 54). A partner of the Partner route does not fail.

**For Stage 34 (reconciliation).** `holdingsOf` is the one register by kind and holder. A desk of the bank carries its share of common costs and a corporation none (item 61). Credits and amortization are on the desk's own row, moved from the bank's tax row, and the group adds up. A corporation that has wound down sends home all it has left. Items 55, 56, 59 and 61 to 73 land here, and 54 in Stage 33. Item 66 is the owner's own order: mend the ratio for five lines, then return the check to its plain form.

#### Stage 29 handoff

**Stage 29 Underwriting, 24 December 2026.** Catalog 31: an insurer of a financial holding company, with its license, statutory capital, policies, claims, cover, bonds, storms and ends. [Decisions 9.29.1–64](OWNER_DECISIONS.md#phase-9-stage-29--underwriting), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-24--phase-9-stage-29--underwriting) and the [worked examples and measurements](../../denovo/README.md#underwriting). Run `pnpm sim:run --insurer-example`. Save 112, rule 55, insurer schema 1, no migration. `save.test.ts` now pins a1724084f4318e47 / 5d95e3c5b3f433b7 and `economy-game.test.ts` bbf081638fd178b7 / c26b748352bd86fb, each re-pinned once with the old pin proved first. `beforeInsurance` in `test/previous-books.ts` removes the eleven empty accounts, and the default game prints the result as "Without insurance accounts". Nothing was merged into `de-novo` or `main`, or deployed. Open items 38–50 are new; 31 and 34 are widened; 6, 8 and 26 point to the measurements.

Preserve:

- One hard floor, the greater of the authorized control level and $5M; the levels over it warn. Another hard limit is the owner's to add (CLAUDE §2.9), so three times surplus binds only a policy and a department head (9.29.51).
- Statutory capital is reckoned from the company's own ledger and close, never kept (`insurer-capital.ts`). The bank's capital, liquidity and rate risk read nothing of the insurer.
- The premium pool stays one: agencies' customers, the company's own and everybody else's add up to it in each county, and the commission between the company and the group's agency is computed once and eliminated.
- A claim is gross and stays whole. What a reinsurer owes is an asset beside it (1662), and frees no cash before it is paid.
- No automation signs a launch, capital, a dividend, cover, an appointment or an exit. The player's price is a floor in every mode.
- After a takeover no order and no money, in or out. Without the holding company's standing, only what brings the insurer to its minimum, and nothing while the bank is under a consent order or undercapitalized or worse, or the parent is restricted (the owner, 9.29.41). `restrictionsOf` names one bar only, and one may hide another: let through the bar you mean, never all but one. The bank's capital is asked for as the order is signed and again as the money moves.
- Without cover, a company that cannot pay a bill owes more than it has and is its state's at that close: money must come before it. With cover it may be short of cash for months with surplus to spare, since a reinsurer pays from the third month on; it goes on, and in a runoff its parent may pay in what is due: bills, claims and late tax (`shortfall`).
- Each month its cash goes to claims, then tax, then people and old bills. What it cannot pay waits and is told; no close has cash under nothing (9.29.63). A new payment out of its cash says what happens with none, in the engine and in the check of a save.
- What a forecast sees of open claims is the company's own reserve (`asReported`); no view shows what a claim will come to.
- The eleven accounts stand just before 1350. `disasters` 0 and `events` 3 to 7 are taken; Stage 32 has 8 to 12.
- The frozen figures of `insurer.json`, `study` and `bands` among them.

Found the hard way in Stage 29 (for `CLAUDE.md` §8.7 when the owner next edits it):

- A check of past closes that reads something of the desk's which a later order deletes refuses the engine's own save once that order is given (`followers` in `insurer-policies.ts`). Read it from the closes.
- Capital signed in time is judged before the month's bills and settled after them: do not refuse it at 11a for what the bills alone have done.
- Test an end signed in the first, second and third month of a company's life, by every route, and an end, an unpaid bill and a takeover in every order.
- A month written in the engine and again in a check of the save must say the same whatever came first: a right close was refused, and the game stopped, because the check left out the takeover's own month.
- Each of three candidates failed on an insurer short of cash, among other things: list every payment a new company makes and play each with none, the quarter's tax and the parent's money among them.

**For Stage 33 (shared shocks).** `insurer-storms.ts`: `strikesOf(config, regional, counties, near, month)` for every county gives the nation's strikes, and `eventsOf(strikes, rng)` a month's `Event[]`, each `{hazard, damage: [county, share of the value of its buildings][]}`. Draw them once a month on `disasters` 0 and give them to `stormsOf` (`insurer-catastrophe.ts`) in place of its own draw, which today is for the home state's counties only: a game with an insurer will then see other storms. `lossOf(config, event, property)` is what insurers pay. The insured share is `catastrophe.insured` in `insurer.json`, the one figure for it: what owners bear is the rest. `catastrophe.reach` is the footprint. Whatever Stage 33 adds leaves insured property claims to this line. `forsaken` and `failureOdds` hold a reinsurer's failure, for its partner failures.

**For Stage 34 (reconciliation).** An insurer is charged no common cost (9.29.47; items 32 and 39), its capital in the management accounts is its required minimum, and its commission to the group's agency is among the eliminations. Its exit sends all it has left home; item 42 is what a takeover leaves.

#### Stage 28 handoff

**Stage 28 Capital markets, 24 December 2026.** Catalog 32 and 33: a municipal department, a municipal company and an investment bank on one desk engine. [Decisions 9.28.1–41](OWNER_DECISIONS.md#phase-9-stage-28--capital-markets), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-24--phase-9-stage-28--capital-markets) and the [worked examples and measurements](../../denovo/README.md#capital-markets). Run `pnpm sim:run --capital-markets-example`. Save 111, rule 54, capital markets and investment bank schemas 1, no migration. `save.test.ts` now pins c62f3c57eb6ef05e / a6519f3edd973694 and `economy-game.test.ts` babd537e526ea01c / 53a984cba11f6664, each re-pinned once with the old pin proved first. `beforeUnderwriting` in `test/previous-books.ts` removes the five empty accounts, and the default game prints the result as "Without underwriting accounts". Nothing was merged into `de-novo` or `main`, or deployed. Open items 30–37 are new; 30, 35 and 36 are closed again; 6, 8 and 26 were checked.

Preserve:

- A position arises only in the purchase of a client issue signed for. No order buys for the desk, and none moves securities between entities (10 §14, Regulation W).
- What was signed is settled whatever becomes of the authority after. Only the player restarts a suspended desk, and the bounds open at zero.
- At 11a a subsidiary's desk settles before the month's entity orders, and the bank's after them and after the loan trades.
- Its closing is tested on the group's capital at once, so a desk that settles later in the step stands in that test with what it held at the last close and what it owes since (`awaiting` in `settle.ts`). A new desk with a balance between the bank and a subsidiary, or a bill that can go unpaid, joins it.
- A conversion carries the agreement as renewed (`agreedUntil` in `lifecycle.ts`) on every line whose desk renews one: this stage's three, swaps, syndications and trusts.
- One series of client numbers for all desks in a month, and a generator of the credit stream for each use: 18 to 22 are taken.
- The five accounts stand just before 2377 and 7187, which stay the chart's last. A new account goes before them too.
- `isDealer` holds catalog 27 and 32 to net capital: no advance and no distribution while they work. A municipal company is not one (9.28.4).
- The financial holding company's standing is read after the regulatory calendar's reports (`standingSteps`).
- The frozen `study`, `bands`, `failure` and flow figures of both config files.

Found the hard way in Stage 28 (for `CLAUDE.md` §8.7 when the owner next edits it; the recovery tool does not carry that file):

- A new account goes in `accounting/coa.json` just before the last two (2377 and 7187): an inherited test holds those as the chart's last. Whatever reads accounts by place then moves, and the pins of `save.test.ts` and `economy-game.test.ts` with it. Prove the old ones first with a `before...` of `test/previous-books.ts`, innermost in every chain.
- A desk's saved order is checked again at each load as it was when given. Leave out an instruction (a runoff, a conversion, a restart) signed for the same business after it, or a save made that month does not load (`acceptable` in `capital-markets.ts`). Test every order beside every other the business can take in the month.
- A test that puts its own clients before a capital markets desk gives them sizes and spreads the flow could draw at that month's credit spread, and numbers no other desk has used: the month refuses any others (`bin/capital-markets-group.ts` opens all three desks).

**For Stage 29 (underwriting of insurance; needs 15, 22 and 23).** The owner's two answers are under [Owner instructions, 23 December](#phase-9-run-stages-2636) above. A holding company line that must keep capital of its own can follow `bankerStanding` and `bankerBars` in `businesses/capital-markets.ts`; money left after a runoff is open item 31.

#### Stage 27 handoff

**Stage 27 Loan market, 23 December 2026.** Built and reviewed on `claude/sleepy-hawking-yyss2c`, which holds the stage as several commits over `c5c44b2d`. The two ordered pins of the default game in `denovo/tools/verification/pins.ts` moved because the other banks trade (24 months to `e5b95f701d1799dd`, 120 to `d4e85be4d48a7fac`); the owner approved both, and a second run of the chain, on 23 December. It was published to `phase-9` as `94f8b437` through [#401](https://github.com/CHarrisInvest/Bank-Analyzer/pull/401), with the owner's approval. Nothing was merged into `de-novo` or `main`, or deployed. Stage 28 waits for the owner's word. [Decisions 9.27.1–32](OWNER_DECISIONS.md#phase-9-stage-27--loan-market), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-23--phase-9-stage-27--loan-market) and [measurements](../../denovo/README.md#stage-27-verification). Save 110, rule 53, no migration. Items 1, 12, 17, 18, 20 and 22 above are closed; 24–29 were new; the correction closed 24.

Preserve: one record for each title (`industry.matched.rights`), each cent with one owner; settlement at 11a before funding, tax and capital; a month that may be played over until every trade in it is paid for; nothing traded in a forecast or on a given economy; the bank's ledger never replaced within a month (`adoptLedger` in `corporate/books.ts`).

#### Stage 27 correction

**23 December 2026, on the owner's word.** Three small matters before Stage 28, in one commit over `94f8b437` ([log](24_design_decisions_and_realism_notes.md#2026-12-23--phase-9-stage-27--correction), [decisions 9.27.33–35](OWNER_DECISIONS.md#phase-9-stage-27--loan-market)): the closed correspondent desk no longer stops the game (item 24); Batch A is checked in three consecutive cases (item 6); and the runner can record a stage published by pull request, with checks that start on a push to `phase-9`. No saved state, rule, pin or budget changed.

The row above holds Stage 27's receipt, so no receipt is pending for the next stage's commit. This commit's own checks are in the DONE record on `phase-9-checkpoints`.

**To start Stage 28**, open a new session on the branch `phase-9` (the command is not on `main`) and give `/run-phase 9`. It continues through Stage 36 unless told to stop.

**For Stage 28 (capital markets).** Whatever buys or sells loans in a month goes through the locked plans of `game/loan-mandates.ts` and the attempt of `game/loan-attempt.ts`, not beside them. The month's budget has about 700 ms left on this machine for the stages to come.

#### Stage 26 handoff

**Stage 26 Syndications, 21 December 2026.** The first stage of the run, built under the owner's approval of 21 December 2026, whose scope is set out at the head of this section. [Defaults 9.26.1–41](OWNER_DECISIONS.md#phase-9-stage-26--syndications), [worked evidence](../../denovo/README.md#syndications). Run `pnpm sim:run --syndications-example`. Save 109, rule 52, syndications schema 1, no migration. Data 2026-06-30-ba8e91da0b. Ordered 24 / 120 hashes 5d1e9fd025c5efcc / 1eaf2d0de9a80fc6; removing the two empty accounts 2377 and 7187 restores e43cf81c3f408aa1 / 16f33bb978fb6977 (`beforeSyndications`, printed as "Without syndication accounts"). `save.test.ts` now pins 0276bf8ed27ce625 / 577a22e89655d60d and `economy-game.test.ts` fc170f0174f421b5 / cd4a03b81043b99f, each re-pinned once with the old pin proved first. The one version assertion edited is in `treasury-policies.test.ts`. Compressed save 25,372,829 bytes (+48).

**Review and correction.** The independent whole-stage review, in three portions, failed the first candidate. A led piece that was behind broke the books in a month that draws nothing (`engine.playAlong`) and left a game its own save refused. An A/B-note workout left the participants' share of the second note collected by no one. The purchase rule could refuse the player's own signed purchase, against 4.10.1 and 9.P1d. And these records said more than the code and the saved snapshots bore out. Corrective round 1 of at most 2 corrected the three in the engine, each with tests (9.26.34; 9.26.6 with 9.26.35–36; 9.26.18), and rewrote the records. No save or rule version, config figure, pin or inherited test moved in the round. A failed whole-stage review is followed by another of the whole stage.

Two portions of the re-review passed. The third failed on a new defect, independently confirmed by another reviewer. An open bank can report negative total regulatory capital. With an effective, suspended or runoff desk the next month failed the tick invariant (`Invalid syndication close`). With invariants off, every later save failed to load because it contained the affected close. A forecast packet failed while it retained that close. The same bank without a desk played and reloaded.

**Corrective round 2 of 2** changed the validation of the purchase record (9.26.40). It keeps reported capital in signed cents and requires zero legal and house limits at or below zero capital. All 17 new tests in `syndication-capital.test.ts` failed with the original invariant on the round 1 candidate. The fixtures exercise −$5,000,000, −$0.01, $0 and $0.01, a bank without a desk, signed orders, recovery, forecasts, packets, reloads, leading and `engine.playAlong`. Under shipped rules the stressed bank suspends its effective desk. The effective-desk fixture moves `restrictedFrom` and `prevailingRatesFrom` to `criticallyUndercapitalized`. A separate lending test sets reported capital directly. The round clarified the incident condition (9.26.10), the absence of an appendix B range (9.26.29), the precaution on leading in every mode (9.26.41) and two wording issues in open item 13. It changed no config figure, save or rule version, pin or inherited test.

**Interruptions.** The first reviewer and the corrective round's records fixer were each cut off by the account's usage limit and replaced by fresh agents; the fixer's partial edits were reviewed by its replacement before the records were finished. The recovery lease expired during the second interruption and was taken over by the same coordinator after confirming that no process survived. A later interruption cut off the second correction before handoff. Codex acquired the expired lease and verified all 56 paths from checkpoint 108 against candidate tree `0c1ab2c3`. A fresh fixer continued that round with the original checklist and findings. No correction, chain or re-pin allowance was reset. After a further interruption in round 2, a fresh builder checked the restored implementation and continued the same round.

The bank leads a credit larger than it will hold: it keeps the lesser of its house limit and its hold out of the legal limit, at least a tenth of the credit, and an invented panel takes the rest at closing. The agent fee is earned once on what is placed (7187, RI/HI 5.l). The participants' parts are a function of the piece kept and are serviced through custody account 2377, which closes at nothing every month. Losses are shared in the proportion the credit closed at, a workout's included: of what an A/B note writes off the participants' parts, their share of what is still to be collected is a claim, collected for them as the bank's own share comes due. The purchase rule (4.10.1, 9.P1d) proposes terms inside its bounds for amount, grade, diligence and concentration and says where a signed order lies outside them. It advises: nothing is bought without the player's order of the month in any mode, and the player's order is never refused, cut or altered by the rule, whatever the mode or the desk's standing. Worked example: $15,751,458.31 asked, $1,968,932.28 kept, $13,782,526.03 placed in three parts, fee $68,912.63; a piece of exactly the legal limit is accepted and a cent more is not led; a default lost the participants $6,064,784.49, their exact share of the bank's $866,397.78; an A/B note on a led office loan took $3,368,406.17 off their parts, of which $1,010,521.82 was collected for them in nineteen months and $2,357,884.35 was lost, their share of the bank's $336,840.62 to a cent of rounding.

The study agrees with an independent worksheet in all 2,916 cases. Fully allocated, which is the result to read, it misses the frozen annual band: at the house's hold 54 (by revenue) and 42 (by risk weight) of 102 break-evens are above $120M a year. On the desk's own costs, a basis added to the example after those first results, all 108 are inside $30–120M, which is close to a restatement of the band's premise, and 78 of 101 paybacks are sooner than the frozen two years. Funded invented banks: 12 credits of $25M led at $120M of capital earned $846,591.76 on the desk's own costs in two years and −$143,419.71 / −$30,928.90 fully allocated; 12 of $75M at $360M of capital earned $3,805,428.65 and $2,157,351.81 / $2,420,287.88; at $1.2B of capital nothing of the study's sizes exceeds the hold and the desk lost $637,000.00. None of the three led a credit unprompted in two years, and the line as built favours small banks. Misses kept as measured and never tuned here (open items 9 and 10; 9.26.28–29 tell how the reading came about).

After round 1 all 36 inherited examples ran again. 32 are byte for byte the base's, among them `--business-profit`, `--business-demand`, `--entity-books` and `--business-authority`, and four (`abl`, `ndfi`, `warehouse` and `correspondent` examples) differ only by 88 empty statement rows for the two new accounts. The default game with `--industry --planning --profitability --span trailing --checkpoints` kept every checkpoint: $83,967.34, $418,219.50, $9,100,942.66, $383,329,667.81 and $37,600,942.66; trailing NI $3,420,425.50 and RAROC 20.94% against 10.90%; the severe planning gap $23,097,682.30 at 141 with both paths surviving. These two runs of the same supplied opening game were before round 1, first with `--checkpoints` alone and then with the flags above. Both pinned fixture games passed after round 1. The final verification chain includes another run of the default game.

After round 1 the focused batch passed 1,090 tests in 86 files, including 178 tests in ten syndication files. The ten Corporate browser cases, lint on all 48 changed TypeScript files and four typechecks passed. Two runs of the example matched at 2,864,041 bytes.

Round 2 adds 17 tests for 195 in eleven syndication files. The expanded focused batch covers 1,107 cases in 87 files (805 in 40 simulation files, 133 in 29 config files and 169 in 18 other files). Lint passed on all 49 changed TypeScript files. The expanded batch was interrupted for CPU contention after 56 passes in two files. The fresh independent reviewer passed the software and reproduced all 2,916 study cases. On the Codex host the unchanged capital file hit the 20 s timeout in three runs (16, 14 and 14 passes of 17, no assertion failures). The owner approved an isolated verification branch because of host contention. Its first setup stopped on unavailable root cgroup files before any tests ran. Only the resource reporting changed.

**Final verification.** [Hosted verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50865867083/job/156999639672) checked the exact reviewed tree `fc534b21` over `da1398c5`. All 195 syndication tests including the 17 capital tests and all ten Corporate browser cases passed unchanged. The 36 inherited comparisons, default game and severe path matched the results above. W13 passed all six runs, forecast +2.19%, preview +5.56%. The one full chain passed 14/14 in 839.530 s. Fresh discovery counted 2,935 Vitest cases in 201 files and 88 Playwright cases exactly once. All eight calibration layers and the ordered replay passed. Keep the two industry diagnostics, six failure-panel rows, four operations rows and the bundle warning with the [measurements](../../denovo/README.md#stage-26-final-verification). The hosted check replaces the local prepublication run for this interruption only. The temporary workflow stays out of both implementation branches. The phase-9 dispatch passed on its first attempt. Unit shards passed 1,495 and 1,440 cases in 101 and 100 files. Browser shards passed 44 each. Batch A took 15.902 s and the outlook fan took 16.730 s against the unchanged 20 s limit. See the run table for the commit and consolidation. The Stage 26 session stops here.

Preserve: the piece kept as an ordinary loan; no fee on it; 2377 at zero at every close; the signature for every purchase, and no refusal of a signed one by the rule; the frozen `bands`, `study`, `purchase` and panel figures in `businesses/syndications.json`; one funnel and no second demand. A forecast leads nothing and buys only what is already signed. In a month that draws nothing (a forecast, a preview, a replay) the piece kept of a led credit stays on record, apart from its cohort: while it pays it is repaid with its cohort, and where it is behind it is held, with no cure and no loss projected: only what needs no draw happens to it (thirty days in trouble becomes sixty, and collateral already awaiting sale is sold; 9.26.34). A credit stays on the desk's book until a workout's note is collected. During a run on the bank's deposits, or while the bank is not well capitalized, the desk leads nothing in any mode, by hand too, and goes on servicing (9.26.33, 9.26.41). Keep total capital as reported. At or below zero capital the desk's legal, house, per-part and concentration limits are zero (9.26.40).

**For Stage 27 (loan market; needs 8, 19, 24 and 26).** The panel is invented and always funds: its room is set in `clearSyndications`, its parts by `allocate`, and each `Credit` holds its parts by member number. The sellers of parts bought are still Phase 4's invented leads (`game/programs.ts`). Stage 27 owns real counterparties, bids, partial fills and settlement on both books; keep `leadTerms`, the exact pro-rata arithmetic of `syndication-book.ts` (a workout's note with it), the rule's advice beside signed orders and the custody journal, and replace who stands behind them. `sell` and `participate` are refused on a led credit until a sell-down is built. Open items 1, 12, 17, 18, 20 and 22 land there.

### Phase 8 handoff

The [financial integrity closeout](phase_75_financial_closeout.md) followed
`b9786ca1` ([check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49612782689/job/152788590879)).
Its [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49630654769/job/152853217457)
passed at `ed56385e` with all 1,814 Vitest and 72 Playwright cases exactly
once. Conditional Phase 7.5 recommendation stands. W12 Edge references
and accelerated laptop acceptance remain [owed below](#owed-on-the-owners-machine)
in Phase 12 under 8.15.11, which updates the deadline in P75.10.22.

**H4 resolved at the accounting boundary.** The [Phase 8 plan](24_design_decisions_and_realism_notes.md#2026-12-15--phase-8-plan--corporate-structure-and-capital-markets)
and [Stage 1 record](24_design_decisions_and_realism_notes.md#2026-12-16--phase-8-stage-1--accounting-and-transaction-foundations)
cover settlement before funding, separate legal books, eliminations,
payout and failure limits and tax agency. Reproduce the invented schedule
with `pnpm sim:run --group-example`. See 03 §2.1, 06 §4.1, 10 §4.4 and
17 §7. Stage 1 passed the [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49681794759/job/153034356965)
at `203c86b4` with 1,832 Vitest and 72 Playwright cases.

**Stage 2.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-16--phase-8-stage-2--organization-and-holding-company-formation)
and 06 §4.2, 10 §7.1. Private bank by default. Player-only Fed filings,
one-for-one exchange, separate parent books, eligibility monitoring,
projection and v59 saves. Both old standalone hashes reproduce without
the new register. No screen added. Local stage verification passed
14/14 with 1,847 unit and 72 browser cases exactly once. The
[Stage 2 push](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49693305801)
and [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49693305801/job/153073766775)
passed at `9a91d2fad518da7a14f617b38916ef89878bbbf3`.

**Stage 3.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-16--phase-8-stage-3--group-close-and-consolidated-reporting)
and 06 §4.3, 17 §8, 20 §2.3. Bank, parent, consolidated and continuing
company reports include cash flows, tax returns and historical schedules.
The parent accrues mandatory costs with no opening cash. Optional
support stops on default. Keep arrears visible until an authorized
source can pay them. No bank sweep, implicit funding or loss pooling.
W9 v60, rule 3. Standalone economics unchanged. See denovo/README for
replay pins, headless reports and the history profile. The stage chain
passed 14/14, including all eight layers and both portable replay pins.
Independent discovery matched 1,855 unit and 72 browser cases exactly
once. Confirmed at `a8c30feb` on the [Stage 3 push](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49707615970)
and [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49707615970/job/153121523185).
Both inventories passed exactly once on GitHub too.

**Stage 4.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-16--phase-8-stage-4--capital-and-supervision),
06 §4.4, 10 §§4.6, 7.2 and 9.1. W9 v61 and rule 4 retain both
standalone pins. HC-R uses eliminated economic balances. The bank owns
its PCA, leverage election, cash waterfall and resolution deadline.
See `--organization` and `--statements consolidated` for the separate
parent plan, independent cash capacity, arrears and affiliate limits.
The unfunded parent can report inability. No live financing, automatic
sweep or cross-return loss use. Respect the order and source-of-strength
record in subsequent work. Local verification passed 14/14 with
1,875 unit and 72 browser cases each passing once. Both W13 medians
improved. The three-CPU stage run took 185 ms for a forecast, within
the stage allowance. Keep the strict target for acceptance.
Stage 4 [verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49811579311)
and the [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49811579311/job/153471808280)
passed at `14e51d7a465669c6764a03a9536ce0493eef1f4c` with 1,875 Vitest
and 72 Playwright cases each passing once.

**Stage 5.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-16--phase-8-stage-5--governance)
and 18 §6.4. Use `--governance` for directors, plans, quarter packages,
minutes, votes and pay. Require player authority and validate live
mandates at execution. Keep orders, bank closure and CEO removal
distinct. W9 v62 and rule 5 include board history. Consumer replay
`62d403411094969e` / `725811effdb5b416` has unchanged legal books.
Local verification passed 14/14. Discovery confirmed all 1,901 Vitest
and 74 Chromium cases passed once. Both W13 comparisons passed.
Stage 5 [verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49893154515)
and [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49893154515/job/153761506675)
passed at `97f08b04151fe3567142cf899e9277e3456b84d0`. The Linux dismissal
captures leave the Windows and accelerated hardware obligations open.

**Stage 6.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-16--phase-8-stage-6--distributions)
and 03 §2.1, 06 §4.6, 10 §§4.7 and 7.3, 15 §4.1 and 20 §2.5.
Use `--distributions` for capacity, history and deliveries. No default
dividend or automatic parent funding. Respect commitments across the
exchange, arrears, independent board and regulatory review, incentive
usage and final bank and CEO outcomes. W9 v63, rule 6. The new Consumer
hashes are `6317d0c0549d1b2f` and `5e4c208a7cb54668`. Both earlier
bodies reproduce without the distribution schedule. Full local verification
passed 14/14, with 1,929 Vitest and 74 Chromium cases each once.
Both W13 comparisons passed. Stage 6 [verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49917704211)
passed all six jobs at `33918e357634ce641c9b63f7892669aa6c515da5`.
The [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49917704211/job/153849828020)
confirmed 1,929 Vitest and 74 Playwright passes exactly once.

**Stage 7.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-17--phase-8-stage-7--credit-ratings)
and 15 §7, 08 §8.1 and 14 §1. Use `--ratings` for the bank,
parent and industry. Coverage is optional and separately authorized.
Observe the filing lag, parent cash limits and independent restrictions.
Public credit and recent changes replace the 5.9.3 backing assumption.
Preserve 5.9.14. W9 v64, rule 7. Consumer hashes `86e5718bb9f92da1`
and `740d7a509a03c120`. Changed competition moves ten-year net income
by $2,084.81 without player coverage. Both W13 comparisons and all
14 local steps passed. Discovery matched 1,955 Vitest and 74 Playwright
cases exactly once. All six [Stage 7 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49941081467)
passed at `f9690f4bcf70d29f93473a0e908f1766a2fe7b5a`. The
[consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49941081467/job/153930662949)
confirmed those inventories exactly once.

**Stage 8.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-17--phase-8-stage-8--debt-and-preferred-instruments),
15 §6.1, 06 §4.7, 09 §2, 10 §§4 and 8 and the [runner](../../denovo/README.md#phase-8-stage-8-debt-and-preferred-instruments).
Retain explicit mandates and independent liquidity. A loan can fund
the parent. Only settled support or bank issuance reaches the bank.
Keep preferred separate from common returns and distinguish note
principal, adjustment and regulatory eligibility. Use the public or
private comparisons with their original observation dates. Other-bank
notes use filed supply and modeled terms. W9 v65 and rule 8, unchanged
data. Structural hashes `7a688b0ff1a5124d` and `c630c095e0ca05df`
reproduce both Stage 7 bodies after removing empty additions. Retain
the financial findings, calibration observations and P75.10.22.
Local verification passed all 14 steps and both W13 comparisons.
Discovery confirmed 1,985 Vitest and 74 Playwright passes exactly once.
All six [Stage 8 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49959771118)
passed at `361372557cd2bf86be64e6fea083818f211e4313`. The
[consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49959771118/job/153993424447)
confirmed the same counts exactly once.

**Stage 9.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-17--phase-8-stage-9--valuation),
15 §8, 20 §2.7 and [runner](../../denovo/README.md#phase-8-stage-9-valuation).
Use the common issuer, current earnings bridge, dated filing proxies
and the last private appraisal separately. Retain unavailable amounts
and the P/E and leading-fee sensitivities. No transaction price existed at Stage 9.
Keep 5.9.14, financial closeout and P75.10.22. W9 v66 and rule 9,
unchanged data. Removing only valuation reproduces both Stage 8 bodies.
Consumer hashes `deda513f28043129` and `bfce4b6490abc3e4`. W13 medians
rose 11.63% and 10.07% respectively for forecasts and previews. One
strict run reached 154 ms. The stage forecast took 158 ms against
225 ms allowed. Preserve the 150 ms strict target at acceptance.
Local verification passed all 14 steps. Independent discovery confirmed
1,996 Vitest and 74 Playwright passes exactly once. All six Stage 9
[GitHub jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50072030089)
passed at `f381a00b9d8522b1952ba31c7b3cf5f3ea06c0ce`. The
[consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50072030089/job/154372258478)
confirmed the same inventory exactly once.

**Stage 10.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-17--phase-8-stage-10--private-capital),
15 §§1–3, 17 §4, 20 §2 and [runner](../../denovo/README.md#phase-8-stage-10-private-capital).
Keep the beneficial register, issuer and separate bank and parent loss limits.
Use actual fills, current indications and dated shares. Growth recovered
above 5% leverage but diluted common per share. No guaranteed recovery.
W9 v67 and rule 10, unchanged data. Removing only common reproduces both
Stage 9 bodies. Consumer hashes `799940aece84a1fa` and `c39e140dbfca4917`.
W13 forecast +3.60%, preview −11.45%. Keep the strict 150 ms target.
Full chain forecast 206 ms against 225 ms stage allowance. Repeat on
the prescribed hardware at acceptance. Compressed save 25,167,142 bytes.
Local verification passed all 14 steps, both historical backtests and
all nine portable checks. Independent discovery confirmed 2,019 Vitest
and 74 Playwright passes exactly once. Stage 10 at `4e5a46e8` passed
[all six jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50086781381).
The [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50086781381/job/154424754637)
confirmed both counts exactly once.

**Stage 11.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-17--phase-8-stage-11--public-access-and-listings),
15 §§1–2 and [runner](../../denovo/README.md#phase-8-stage-11-public-access).
W9 v68 and rule 11. Unchanged data, replay `76716bd964791f24` and
`a6b74fb989b842ff`. Removing only access recovers both Stage 10 bodies.
Keep dated venue, registered issuer and filer evidence separate. Stage 11 used
the dated fundamental proxy until 8.12.2. No observed AI prices.
Local verification passed 14/14 with both historical checks and all
nine portable requirements. Forecast 145 ms, preview 188 ms and save
25,167,129 bytes. W13 medians +11.94% and +7.95%. Two isolated forecasts
exceeded 150 ms. Keep the strict budgets and stage allowances.
Independent discovery confirmed 2,034 Vitest and 74 Playwright passes
exactly once. Verified the remote Stage 11 commit
`63c09e208bf20f3027dd9130b70b515ce6187f7e`, all six
[GitHub jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50114500097)
and the [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50114500097/job/154522673391)
with the same exact counts. The Stage 11 isolated runs preceded the
last public-only refinements. The third forecast rounded to 150 ms
but exceeded the target. Stage 12 uses the final verified commit.

**Stage 12.** See the [record](24_design_decisions_and_realism_notes.md#2026-12-17--phase-8-stage-12--trading-and-expectations),
15 §§4, 7, 8 and 10, 18 §6 and the [runner](../../denovo/README.md#phase-8-stage-12-trading-and-expectations).
W9 v69 and rule 12. Same shipped data, `c2faae664e472de0` and
`5c532650ce4975a3`. Omitting only trading restores both v68 bodies.
Market float uses effective independent shares and the immediately
preceding trade month. Unmeasured periods preserve reporting obligations.
Keep gross turnover separate from actual register changes, conditional
indications separate from observed trading and annual votes separate
from strategic authority. The default Consumer remains below OTC.
The financial checkpoints and 4,229 surviving banks match Stage 11.
The ten-year game averaged 258.50 ms per month, slowest quarter 483 ms,
forecast 129 ms, preview 158 ms and save 25,167,147 bytes. All six
isolated W13 runs passed, with median changes of +2.59% and +7.97%
for forecasts and previews. Both 50-year continuation exercises passed.
Local verification passed 14/14 including both historical backtests
and all nine portable requirements. Independent discovery confirmed
2,054 Vitest and 74 Playwright passes exactly once. Remote `5c3d84d07341df2132eabdadfa32623c8963ec9d`
passed [all six jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50143829650)
and [consolidated verification](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50143829650/job/154625295171)
with these inventories exactly once.
Recheck outstanding obligations below, including P75.10.22.

**Stage 13.** [Capital management](24_design_decisions_and_realism_notes.md#2026-12-17--phase-8-stage-13--capital-management)
and [runner](../../denovo/README.md#phase-8-stage-13-capital-management).
Use 15 §§2–3 and 9, 14 §4 and 17. Explicit authorization and independent
11a checks. Keep corporate fills outside gross turnover. Show conditional
previews separately from committed instructions. Use the projection
worker's capitalPlanning, with a severe path only when there is a macro
economy. See the log for indicative economics, tax approximations and
funding limits. No screens. W9 v70, rules 13. Same shipped data,
`f50678049cc7117f` at 24 and `ee91dc36d1171c53` at 120. The no-placement
control restored both Stage 12 bodies. 243 of 320 AI books funded.
4,230 survivors, $9,100,942.66 player income, $36,888,127.07 equity.
The $418,219.50 month-45 benefit remains nonrecurring.

Local checks passed 14/14, including eight layers, two historical
backtests and nine portable requirements. Discovery confirmed 2,078
Vitest and 74 Playwright passes exactly once. On Linux, 267.56 ms
mean month, 717 ms slowest quarter-end, 139 ms forecast, 176 ms
preview and 25,183,666 bytes compressed. W13 medians for forecast
and preview fell 4.62% and 11.18%. All three candidate runs met
strict budgets. The second prior-revision forecast took 151 ms,
1 ms over strict. Retained all measurements. Verified `66809019e1149b996cc1b0a4024b1e0f237284d5`
on de-novo. All six [Stage 13 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50193305118)
passed. The [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50193305118/job/154797618966)
matched 2,078 Vitest and 74 Playwright passes exactly once.

**Stage 14.** [Dedicated Corporate screens](24_design_decisions_and_realism_notes.md#2026-12-18--phase-8-stage-14--dedicated-corporate-screens)
connect all eight tabs, capital planning and historical reporting to
the engine. Read 8.14.1–9 and the [workspace guide](../../denovo/README.md#phase-8-stage-14-corporate-screens).
Layout 70, rule 13, data, hashes and frozen assumptions carry forward.
Local `pnpm verify` passed 14/14, including eight calibration layers,
both historical backtests and nine portable replay requirements.
Independent discovery confirmed 2,085 Vitest cases in 157 files and
87 Playwright cases in 11 files passed exactly once. All six isolated
strict W13 runs passed. The full chain forecast took 177 ms, above
150 ms strict and within the 225 ms stage allowance. Both 106-image
production tours exited cleanly. See the stage log for timings.

Keep both P75.10.22 exercises below on the revised schedule (8.15.11).
Neither is cleared by Linux.

All six [Stage 14 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50204652918)
passed on `987b87159f0b8631363f881539daddb037dddd63`. The
[consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50204652918/job/154835795984)
confirmed 2,085 Vitest and 87 Playwright passes exactly once.

**Stage 15.** See the [log entry](24_design_decisions_and_realism_notes.md#2026-12-18--phase-8-stage-15--final-acceptance),
[acceptance record](phase_8_acceptance.md) and
[reproduction guide](../../denovo/README.md#phase-8-stage-15-acceptance).
Retain separate issuer claims after splits, one live special per exact
instruction, shared 11a capacity and split-adjusted analyst precision.
Strict verification passed 14/14 with 2,096 Vitest and 88 Playwright
cases each once. Replays unchanged at v70, rule 13. All 7,200 monthly
closes passed. The 30 economies recorded 1,387 closures. Keep the large
liquidity failures and five-bank fee outlier visible. The last isolated
W13 comparison passed both relative thresholds, but all three candidate
and two control forecast medians missed 150 ms. The final strict chain
measured 115.39 ms forecast and 144.66 ms preview after corrections.
Recheck variability on the reference machine. Keep the full owner-machine
inventory below. Linux review cannot close it.

All six [Stage 15 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50219185397)
passed at `3a1d60ff2940a5e01468c8e1a10d1be9f765a0e5`. The
[consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50219185397/job/154883806329)
confirmed all 2,096 Vitest and 88 Playwright cases passed once each.
The [reference closeout](phase_8_acceptance.md#reference-environment-closeout)
retains conditional acceptance. Neither specified machine was available.
Repeat W13 on the laptop even though all six cloud repeats passed.

All six [reference closeout jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50247496024)
passed at `351eb4f1023a08aa744c138329912c53d3bb865c`. The
[consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50247496024/job/154976424000)
confirmed the same counts exactly once. Strict repeat 14/14, forecast
122.80 ms, preview 131.71 ms. Retain the earlier forecast misses.
Automation extensions stay in Phase 11 and general fitting in Phase 12.

**Phase 8 context.** The growth case in 7.11.4 reaches $845M of assets on $30M of starting capital at 5.1%
leverage, before private capital was available. The Phase 7 default game ended ten years at $383.5M of assets.
With P75.4 taxes it ends at $383.2M and after P75.5 and P75.6 at $386.1M.
The P75.7 rerun ends at $386.96M for Consumer, $846.30M and 5.23% leverage for Growth. The financial closeout gives $383.19M for Consumer and $842.37M at 4.95% for Growth. Above has $744M of deposits against $327M of loans at 4.20% leverage. See the items marked Phase 8 below and `CLAUDE.md` §8.7.

### Left for later phases

Phase 7.5 stages 5–7 examined the earlier deposit, profitability and credit
observations below. See 22 §§3.2, 4.1, 5.1–2. Phase 12 still owns final calibration.

- **Business modeling and Phase 12.** On FAILURES-4 in year 20 five banks
  generate 82.94% of noninterest income in the opening $1B–3B cohort.
  A fixed filing yield on growing assets compounds even when loans grow
  slowly. See the [Stage 10 sensitivity](phase_75_stage_10.md#persistent-fee-outlier).
  Revisit volume, costs and distributions before relying on outliers for
  valuation. Keep the original observations in stability results.

- Phase 11: department heads' recommendations of what always asks, through the inbox (6.10.5).
- Phase 11: a department head's recommendations of what always asks through the inbox (a branch that falls short, a core outgrown), a single
  function, channel or office taken over from its rule by hand (7.9.11).
- Phase 12: the other banks' margin, which rises over a long game (3.0% as filed, 3.8% on the first seed's second decade) and takes their
  return over `22` §4's 1.5% in its years of a high margin (7.8.8). See 22 §4.1
  for the measured effects of repricing, mix, turnover and provisions after P75.6. Later phases: the other
  banks opening and closing branches and their hiring plans (14 §4.2), incentive pay against a plan (Phase 8) (7.8.10).
- Phase 10: a branch sold with its loans, a branch bought from another bank, an office moved to another county (7.7.12).
- Phase 9 and Phase 11: a vendor's and a partner's failure, disasters in the bank's counties, beside the rumour that starts a run
  (7.6.13).
- Phase 9: a credit card's cost to win against appendix B §8's anchor once cards are a target of their own, with the card businesses (7.11.7).
- Phase 8 and Phase 12: a bank scripted to grow outruns its capital (7.11.4: two branches more take the default bank to $845M at 5.1%
  leverage): capital raised is Phase 8's, empirical fitting after P75.5 belongs to Phase 12.
- Phase 9: card rewards, wealth features and safe deposit boxes with their businesses, and per-business scores of satisfaction for
  wealth and insurance (7.P6, 7.4.9).
- 8.13.7 adds constrained AI raises. A large bank counting securities marks can still fail in a sharp rate rise (6.13.8).
- Phase 10: resolving the largest banks through a bridge bank, where no bank is twice the size of the one failing (6.13.8).
- 8.9.4–5 close the fundamental market treatment of all-in capital (5.6.10–11). The 5.9.1 and 5.9.3 rating dependency closed in 8.7.7. Player assessments and named bank notes close 6.7.4 and the sub debt part of 5.6.1 in 8.8.6.
- Phase 9: swaps sold to customers (5.P2); balances at other banks (5.6.1); servicing kept, sales of guaranteed parts, securitization, desks; **the other
  banks selling and buying loans** (4.9.7); a rule for buying parts of loans (4.10.1).
- Phase 11: a rumour that starts a run (appendix B §13); standing orders, advisors' suggestions and the delegation scorecard (`26` §3,
  §5, §7).
- Phase 12: the credit model's sharpness on loans to governments and financial firms (3.2, fitted to losses of 0.01% a year), which
  takes their expected loss to hundreds of times the start's in a mild recession (6.13.6: the other banks' allowance reads no more
  than 30 times); a balloon's date and the years a rate is fixed, by cohort, and a rate type for
  household loans (5.7.9); a delinquency target for small banks (loans 30 to 89 days late run four to five
  times a community bank's, 4.11.2); modified loans set beside the record, which needs them in
  the seeds (4.11.5); the two delegation checks of `26` §11 that need real costs and a
  scripted expert (4.11.8); five wide tables that scroll sideways (at 1,280 pixels Pricing and
  standards, Workouts, the deposit accounts under a policy, the repricing gap; at 1,440 Industry > Failures' closures);
  the player's charge-offs set against the industry's by kind of loan, not its whole book (6.12.4); a rate survey
  county by county and the mix of depositors over time (5.11.5, 5.11.6); the peer range of
  `19` §6 on every control; a new bank's return on assets by its fifth year (`22` §5: 0.6% to
  1.1%; the default bank earns 1.6%, its equity a quarter of its assets) with the scripted
  strategies; the figures Phase 5 set aside for its acceptance, which stand as written
  (5.12.7; the log, "Phase 5 stage 12", names them); empirical price sensitivity
  and distribution capacity against observed flows (5.13.4, P75.5). The office
  rule is in place. High local concentrations remain possible.

## Waiting on the owner

**Stage 36, the acceptance.** Defaults 9.36.27–41 are open to reconsideration.

*Answered on 28 December* ("Handle questions as recommended"), three questions and nothing else: the final strict chain runs whole on one machine of GitHub, with the miss of this session's machine recorded beside it (9.36.24); 23's sentence on break-even curves does not hold for the phase as a whole and is accepted as a listed exception, its figures going to Phase 12 (9.36.25); and the Windows Edge images of Phase 9's screens go to Phase 12 with the older ones (9.36.26).

*Answered on 29 December* ("Handle as recommended (option 1)"): the miss of the final strict chain, a forecast of 163 ms where 150 are allowed, is accepted as a listed exception and the stage is committed with it. The forecast's speed goes to the laptop check of Phase 12, and the budget stays at 150 ms (9.36.42).

*Answered on 29 December* ("Handle 1-3 as recommended. Note 4 as an open item for phase 12"): items [155, 156 and 157](#open-items) are mended (9.36.43 to 9.36.52), and the time of long games with businesses, items [15, 26, 120 and 161](#open-items), is noted for Phase 12 with nothing built (9.36.53). For 156 and 157 the record named two courses each and recommended none. The ones taken are the coordinator's choice: hosted accounts weigh nothing, and the office's result is shown where it stands, without money moving between companies.

*Answered on 29 December* ("Spread it, also note the unprofitability of the syndication desk as something to note for phase 12"): the part of a syndications fee that belongs to the piece the bank keeps is earned over that piece's life (9.36.55), and the desk's losses are [item 163](#open-items), for Phase 12 (9.36.56).

Still for you besides, none of it answered yet, and none of it holds anything up:

- **More supplied-data games were played than the six W8 allows**: 13, and 24 trials before them (9.36.31). No figure was tuned on them.
- **[Item 115](#open-items)**: one large bank's fees grow to a fifth of its group's. Phase 12, unless you say so sooner.

**Phase 9.** 9.P1 and its recommendations were accepted as written. Defaults 9.1.1–2, 9.2.1–5, 9.3.1–7, 9.4.1–6, 9.5.1–8, 9.6.1–8, 9.7.1–8, 9.8.1–12, 9.9.1–12, 9.10.1–12, 9.11.1–15, 9.12.1–12, 9.13.1–15, 9.14.1–19, 9.15.1–15, 9.16.1–21, 9.17.1–20, 9.18.1–23, 9.19.1–24, 9.20.1–22, 9.21.1–16, 9.22.1–17, 9.23.1–17, 9.24.1–25, 9.25.1–24 and 9.26.1–41 remain open to reconsideration. No new decision pending. Four defaults merit attention.

- **9.26.18** keeps purchases with the player. A rule that could reject signed orders failed review against 4.10.1 and 9.P1d. The replacement only advises. A player can still order purchases when the bank falls below well capitalized, subject to existing marketplace limits.
- **9.26.34** is open for reconsideration. A forecast or replay holds a delinquent led credit without projecting its cure or loss. [Open item 23](#open-items) quantifies the gaps and suggests allowing transitions that are certain.
- **9.26.40** keeps negative reported capital in the monthly record. The alternative was to record zero.
- **9.26.41** pauses new leads in every mode when a bank falls below well capitalized. This precaution goes beyond the legal requirements and follows the customer derivatives and securitization desks. The alternative would allow the player to lead manually.

**Stage 29 Underwriting.** Defaults 9.29.1–63 not marked as the owner's are open to reconsideration.

*Answered on 24 December.* While the holding company's standing is lost the parent may bring its insurer to its legal minimum, but not while the bank is under a consent order, while the bank is undercapitalized or worse, or while a supervisor has restricted the parent (9.29.41). A bank only slipped to adequately capitalized does not stop it.

*For the owner to know.* One case is a default: a new bank whose leverage falls under its first years' 8% but which is still well capitalized keeps the standing, so the ordinary rules hold and the payment is refused, though it would pass if the bank slipped to adequately capitalized. And the parent may now help its insurer while the Federal Reserve is asking it to help its bank. After a takeover the group's capital may drop for some months until the state winds the company up ([open item 42](#open-items)), which the owner has kept for now.

The first defaults to read:

- **9.29.1**: the one hard floor is the greater of the authorized control level and a $5M minimum surplus, wider than the level alone that the owner was told of.
- **9.29.7**: no group with under $55.0M of equity ($51.0M with a partner) can form an insurer, since the first payment is one sum and the board allows a tenth of equity. The other course is to pay it in by instalments.
- **9.29.27 and 9.29.49**: the premium a cover is priced on was changed after a first print-out, which made cover cheaper for a growing company, and the study's bands were written after a rough sum.
- **9.29.38–40**: the 70% is taken of the formula's level alone, what is left after a takeover, a tax refund due included, goes to the state (the refund by the owner's word), and the hand-over is neither taxed nor deducted.
- **9.29.47**: the accounts charge an insurer none of the bank's common costs. With them it would need $19.3M of premium by risk weight and could not break even with two teams by revenue, and it would not be earned back in ten years.
- **9.29.50**: an agency of the bank itself may not place policies with the group's insurer.

Owed by the owner: the source checks of [open item 38](#open-items).

**Stage 30 Community development.** Defaults 9.30.4–47 are open to reconsideration.

*Answered on 24 December.* The bank itself holds tax credit investments and nothing moves between tax returns (9.30.1); the 15% limit covers the bank and its own subsidiaries (9.30.2); and what is really held counts first against the community development level the bank pays for (9.30.3, amending 7.5.10).

*Answered on 25 December.* In a month in which anything new is taken on, money for a corporation's bills counts to the 15% (9.30.48); and the stage had a third correction round, rechecked by the same two reviewers (9.30.49). What a company the bank itself owns owes, and its allowance, make the bank's capital ratio slightly too high: the check of a save is mended now, and the ratio in Stage 34 for all five kinds of company (9.30.50, [open item 66](#open-items)).

The first defaults to read:

- **9.30.4 and 9.30.21–23**: the rules of tax credits, which are from memory.
- **9.30.6 and 9.30.7**: loans and deposits count to the 15% beside funds, and no approval is asked for under it.
- **9.30.13**: a corporation's income tax waits for cash, as you let an insurer's do. No game has reached it.
- **9.30.24**: a fund with a bad paper can be bought, and then brings no credits.
- **9.30.39–41**: the study's misses, and its band written after a rough sum. With common costs no desk at a $3 billion bank covers itself at middle prices.
- **9.30.14**: what an owner may bring a corporation short of cash, and that what pays its bills and draws is outside the 15% in a month with nothing new.
- **9.30.3**: a level that holdings already pay for lifts the act's service test at no cost.

Owed by the owner: the source checks of [open item 51](#open-items), the tax credit rules first.

**Stage 31 Title.** Defaults 9.31.2–29 are open to reconsideration.

*Answered on 24 December.* A holding company without financial standing may offer settlement services only; selling title insurance needs full standing (9.31.1).

The first defaults to read:

- **9.31.18**: while that standing is lost you may put no money into a company that sells policies, not even for mistakes it owes its customers, as you allow for an insurer up to its legal minimum. The other course is to let what is due and unpaid be paid in.
- **9.31.16 and 9.31.27**: the accounts charge it none of the bank's common costs. On its own costs it pays from 8 files a month with policies and 40 without; with a share of the bank's costs it needs three times as many or more.
- **9.31.4**: it closes the bank's own loans and nobody else's.
- **9.31.22**: a territory is licensed and worked in like a state.

Owed by the owner: the source check of [open item 74](#open-items).

**Stage 32 Processing.** Defaults 9.32.1–39, 42 and 43 are open to reconsideration.

*Answered on 25 December.* From this stage the final chain runs on GitHub, on several machines, and the timed ten-year game by itself here (9.32.41).

The first defaults to read, the first three told to you as defaults:

- **9.32.13**: a processor short of cash pays its outside suppliers before the bank, which can lose at most one month's charge.
- **9.32.14**: the bank lends it nothing while it holds a client's deposit. The holding company can send capital instead.
- **9.32.31**: its restart asks for no cash for an opening already paid. Every other line still asks; whether it should go for all is open ([item 86](#open-items)).
- **9.32.18**: clients are paid nothing when the processor closes during their term, but get their whole notice.
- **9.32.38**: a processor nobody rescues or closes goes on for ever with its debts growing.
- **9.32.37**: the study's base case misses its own band, by 1,877 accounts, if the company's own people and work bear the bank's common costs by revenue.

**Stage 33 Shared shocks.** Defaults 9.33.9–46 are open to reconsideration.

*Answered on 25 December.* Storms and failing suppliers in every game, the standard game's results set again once, three units, a session of its own, the reserve and the missed interest first in Stage 34, and the older tests set again (9.33.1–8).

The first defaults to read:

- **9.33.37**: thirteen kinds of business line must be told to start again after a failed supplier is replaced; the others start by themselves.
- **9.33.44**: an agency with two carriers stops whole when either fails.
- **9.33.17**: storms cost the other banks deposits and late loans, and neither offices nor collateral, which is kinder to them than to you.
- **9.33.40**: what a failed supplier costs, and $10,000 where one fails in the first month.
- **9.33.13 and 9.33.32**: how many loans fall behind, and when an office shuts.

**The word to begin Stage 35** (dedicated screens). The run stopped after Stage 34, as you ordered (9.34.10). Nothing of Stage 35 is planned, briefed or opened.

**Stage 34, the rest.** Defaults 9.34.34–90, 95 and 96 are open to reconsideration.

*Answered on 25 and 26 December.* The other banks' businesses in every game and only where their reports show one; how clients choose among them; the desks' missed interest; tangible equity and Tier 2; promised payments on the credit lines; a swap dealer that fails once (9.34.24–32).

The first defaults to read:

- **9.34.49**: every company of your group is now charged its share of the bank's common costs in the accounts by line. No company's own result, tax or capital moves, and several lines look worse than they did.
- **9.34.47**: hardly any other bank ever closes a business by the frozen rule ([item 112](#open-items)).
- **9.34.78**: a company with no cash keeps its people, by a rule, and you may let them go.
- **9.34.81**: no creditor ends a company of yours, however long it owes.
- **9.34.69**: an order may still fail for news of its month. Setting the money aside as you sign would be a new rule, and yours ([item 117](#open-items)).

For you, later: how long a closed company's last money should wait, and a large group that loses its standing ([item 121](#open-items)); and in Stage 36, whether the budgets of speed should say what you decided for large groups ([item 120](#open-items)).

**Stage 34, part 1.** Defaults 9.34.11–22 are open to reconsideration.

*Answered on 25 and 26 December.* The four repairs first, in a commit of their own, the leverage ratio among them; the older tests and the reference results set again; two commits; and the end of the run after Stage 34 (9.34.1–10).

The first defaults to read:

- **9.34.15**: the sale of a late loan gives up the interest it had missed.
- **9.34.18**: the bank sets aside cash for a construction loan's whole commitment as it makes the loan.
- **9.34.22**: two of every three home construction loans come due a draw or two short of their commitment.

Owed by the owner: the source check of [open item 111](#open-items), in Phase 12.

The conservative swap registration screen needs source verification. Stage 26 Syndications awaited separate authorization and a fresh session until the owner's approval of 21 December 2026 for the [Phase 9 run](#phase-9-run-stages-2636) gave it. Keep §2.9, W6 exceptions, entity-loss pooling and material changes with the owner.

**Phase 7.5.** The owner authorized the tax simplification, allowance
correction and scheduling change on 15 December 2026. Decisions through
P75.10.22 remain available for reconsideration.

**Phase 8.** Owner confirmed 8.P1 and authorized through Stage 15.
Defaults 8.1.1–5, 8.2.1–5, 8.3.1–5, 8.4.1–7, 8.5.1–7, 8.6.1–8, 8.7.1–9, 8.8.1–7, 8.9.1–7, 8.10.1–8, 8.11.1–8, 8.12.1–8, 8.13.1–9, 8.14.1–9 and 8.15.1–10 are available for reconsideration.
8.15.11 moves the outstanding reference checks to Phase 12 at the owner's request.
Later stages await separate authorization.

**Launch.** W14 keeps De Novo unlisted and `noindex` alongside BankCEO at `/game`. Launch would require linking
the game and removing the tag and its test (`denovo/apps/web/index.html`, `denovo/apps/web/test/page.test.ts`).
The pre-beta save policy (W9) still applies. A release that changes the save version rejects incompatible saves.

The Phase 7 plan's ten decisions were answered by the owner, each as recommended (2026-12-10; `OWNER_DECISIONS.md` 7.P1 to 7.P10).
**Phase 7 stage 11** (merged as `5d150a91`) took seven decisions as it recommended (`OWNER_DECISIONS.md` 7.11.1
to 7.11.7), which are the owner's to read and to overturn. The first to read:

- **7.11.1: the cost to win a customer is judged all in and in dollars of the start**, each year of the default game from its second, against
  appendix B §8's anchors for checking, savings (digital savings'), a mortgage and a small business's account; the rest are shown.
- **7.11.2: three targets' costs at the margin tuned to the anchors** (savings 0.8 to 0.62, a mortgage application 5 to 5.75, a small business's
  account 2.2 to 1.35): every game in the county markets moves a little; the default bank earns $0.07M in the quarter to June 2029 ($0.04M) and
  ends ten years at $383.5M ($382.7M).
- **7.11.4: a bank scripted to grow is held in the middle of its years**, between its size's quartiles in five of seven, over as its second
  branch opens and in a recession; it outgrows its capital, which Phase 8 and Phase 12 take up.

The others: 7.11.3 the player's efficiency held between its size's quartiles as filed from $100 million and its fifth year; 7.11.5 a branch's
break-even checked on the supplied data; 7.11.6 the check a step of the chain; 7.11.7 what is left.

Phase 7 stage 10 (merged as `ca3d2df`) took ten decisions as it recommended (`OWNER_DECISIONS.md` 7.10.1 to 7.10.10), none of which changes a game,
all about where a screen shows something and where a control sits, which are the owner's to read and to overturn. The first to read:

- **7.10.1: fees and features are set on Customers > Fees and features**, the area's page (mode, floor, presets, schedules control by control,
  features); Deposits > Fees shows what they earn and points there.
- **7.10.2: the rail follows 19 §2's order**, Network, Marketing, Customers and Operations before Risk, so Alt+1 to Alt+9 reach Home to Customers
  and Risk and Economy (Alt+9 before) are reached by Tab.
- **7.10.4: marketing's screens show what the bank measures**: customers by last touch and the cost as measured, the true incremental view once
  the data warehouse is live.

The others: 7.10.3 one mode badge a section (Operations staffing's); 7.10.5 the new game's opening setup a step after the business model; 7.10.6
Network's four tabs, an office's action previewed on the game with its markets; 7.10.7 Bank > KPIs and the other banks' costs by size; 7.10.8 the
read models added; 7.10.9 tests changed; 7.10.10 what is left.

Phase 7 stage 9 (merged as `f0de0d2`) took eleven decisions as it recommended (`OWNER_DECISIONS.md`
7.9.1 to 7.9.11), which are the owner's to read and to overturn. The first to read:

- **7.9.2: a bank losing money past its de novo years is run lean** by a department head of staffing (or a policy, by default): every function
  but lending at lean while the last twelve months lost money, reviewed each quarter. The default game runs lean from April to October 2033; the
  pinned games outside the county markets from their 37th month; a commercial bank three times.
- **7.9.4 and 7.9.5: marketing's ceiling is on payback at the margin, five years in the house's figure**: Policy holds the budget back while a
  customer won at the margin takes longer than that to pay back what it cost. At three years, first set, the default commercial bank was held to
  45% of its budget; at five it spends it all until late in its first decade. A department head also moves spend toward the targets worth most
  for their cost (the Chair's default game ends with certificates at four times the emphasis's weight and mortgages at a quarter).
- **7.9.9: what the games now do**: the default game is the commit before's through 2030 and ends ten years at $382.7M ($379.9M); the Chair's at
  $369.8M with 15% fewer loans ($381.7M); a game run by hand is unchanged.

The others: 7.9.1 the areas and what always asks; 7.9.3 fees' floor and the house's preset; 7.9.6 the marketing rule held in forecasts and outside
the county markets; 7.9.7 the branch network's remodels and flags; 7.9.8 technology's refreshes, sourcing and a department head's tiers and
upgrades by size; 7.9.10 tests changed; 7.9.11 what is left.

Phase 7 stage 8 (merged as `9e7d729`) took ten decisions as it recommended (`OWNER_DECISIONS.md` 7.8.1 to
7.8.10), which are the owner's to read and to overturn. The first to read:

- **7.8.2: each other bank's spending follows its own efficiency**, its budget tied to its earnings (14 §4.4): a spending posture closes 1/18
  of the gap a month between its costs over the last year and what its own efficiency ratio (its peers' median at its size, and where it
  stood against them at the start, within 15 points) calls for on its revenue. Built from size and prices alone, a rising margin was all
  profit: each size's efficiency fell 5 to 8 points under its median as filed within ten years.
- **7.8.7: the failure check holds each size's efficiency from $100 million to $10 billion within 5 points of its median as filed** through
  its three seeds of ten years (they stay within 3), acceptance's measure (7.P10); the smallest and the largest banks are shown.
- **7.8.8: the second decade's return is shown, not held**: over three seeds of 20 years it falls from 1.61% to 1.41% (1.54%, 1.25%, 1.45%),
  years of a high margin still over 1.5% (the first seed's margin 3.8% against 3.0% as filed), which is the margin's, left to Phase 12.

The others: 7.8.1 the costs built from what each bank filed at the seeds' own powers; 7.8.3 replays as filed; 7.8.4 a turning bank aiming at
its peers' median; 7.8.5 a failed bank's costs taken over by its buyer, its offices and wage index not read again; 7.8.6 their technology
read through their costs (7.6.13 answered); 7.8.9 tests changed; 7.8.10 what is left.

Phase 7 stage 7 (merged as `8c0d9ef`) took twelve decisions as it recommended (`OWNER_DECISIONS.md`
7.7.1 to 7.7.12), which are the owner's to read and to overturn. The first to read:

- **7.7.4: the first branch's premises are bought beside the pre-opening costs**, not out of them: the default bank opens with $1.25 million
  of fit-out at San Benito's cost, capitalized and depreciated over its ten-year lease, and $1.25 million less cash; its quarter to June 2029
  earns $0.04M (it was $0.09M) and it ends ten years at $382.0M (it was $386.7M). A first branch bought costs $4.0 million, one built $6.7
  million and a year in a modular building.
- **7.7.8: a branch's economics** credit its deposits at a transfer price by kind and charge no corporate overhead; at the mid-cycle margins
  set for it a leased branch at the nation's price of space breaks even at about $50 million (13 §7.2's $40 to $70 million, held by a test).
- **7.7.9: the head office is the player's**, growing by lease as its people fill it, as the house did, unless the player holds it; held, the
  default bank's head office is 61% over its seats in five years and its crowding costs $109,000 a year in people replaced.

The others: 7.7.1 offices one by one and their kinds; 7.7.2 what they cost once; 7.7.3 what is bought capitalized, software among it; 7.7.5
closing; 7.7.6 selling a branch; 7.7.7 moving, remodelling and converting, and an office's appeal as it ages; 7.7.10 the settings; 7.7.11
tests changed; 7.7.12 what is left.

Phase 7 stage 6 (merged as `808cc5c`) took thirteen decisions as it recommended (`OWNER_DECISIONS.md` 7.6.1 to 7.6.13), which are the
owner's to read and to overturn.
Stage 6's first to read:

- **7.6.5: the base operational losses are a rate on what each business runs on** ($4 a year a deposit account and a rate on each kind
  of loan, about 1% of a community bank's revenue), not 13 §9's basis points of each business's revenue, which needs transfer pricing;
  expected in a forecast, drawn around it in the game, on a new account (8395). The default game expects $167,000 a year at ten years.
- **7.6.6: the tail is drawn in the game alone**, at appendix B §13's odds scaled by size and by what each kind turns on, each incident a
  drawn cost and a shock to satisfaction; the default game meets a fraud ($46,000) and a lawsuit ($84,000) in ten years, and ends them
  $9.2M smaller ($386.7M) with its quarter to June 2029 at $0.09M (it was $0.12M).
- **7.6.8: examiners read a function held lean for long and the back office**, two metrics of management for the player's bank alone:
  every function lean reads about 2.9, every back-office function run in-house by a small bank about 3.6.

The others: 7.6.1 the tiers and what they do; 7.6.2 conversions, refreshes and the tiers chosen before opening; 7.6.3 platforms that age;
7.6.4 the upgrades and the data warehouse's incremental view; 7.6.7 an incident's odds of a finding; 7.6.9 a game that follows a given
economy draws none; 7.6.10 a producer team leaving; 7.6.11 the settings the player's own; 7.6.12 tests changed; 7.6.13 what is left.

Phase 7 stage 5 (merged as `94bbeb2`) took thirteen decisions as it recommended
(`OWNER_DECISIONS.md` 7.5.1 to 7.5.13), which are the owner's to read and to overturn. The first to read:

- **7.5.4: a bank opens spending 0.15% of its assets a year on marketing** (a commercial bank 0.1%, on loans; the peers' median is about
  0.05%), and the budget is a share of assets, so it grows with the bank: the default game ends ten years at $395.9M where it ended at
  $227.0M, its leverage 10.1% and its return on assets 0.72% at five years (22 §5: 0.6% to 1.1%). With no budget it grows as before.
- **7.5.3: brand draws to the bank only as far as it is built beyond what its offices alone make known**, so a bank that does not market
  is as it was; brand built by presence spend and satisfaction reaches 28% of the default bank's county at ten years, its offices 12%.
- **7.5.10: outreach and community development cost their level's share of the standard in full** (6.5.5 reconsidered): the fitted
  lines that held the standard are gone, and a bank under the standard saved nothing.

The others: 7.5.1 the channels, targets and response; 7.5.2 media markets and prices; 7.5.5 the other banks' budgets, scaled to spend what
they filed together; 7.5.6 lead quality; 7.5.7 retention; 7.5.8 what the bank sees; 7.5.9 the compliance overlay; 7.5.11 the line retired;
7.5.12 tests changed; 7.5.13 what is left to later stages.

Phase 7 stage 4 (merged as `ecb468d`) took eleven decisions as it recommended
(`OWNER_DECISIONS.md` 7.4.1 to 7.4.11), which are the owner's to read and to overturn. The first to read:

- **7.4.4: a consumer bank opens at Low fees** (11 §3, 7.P6), and fees are schedules: the default game earns $0.37M of service charges
  over ten years where it earned $1.01M at Medium, and its quarter to June 2029 is $0.11M (it was $0.12M). High fees cost the default bank
  a fifth of its deposits by its fifth year, its customers' satisfaction falling to 52 and 48.
- **7.4.6: fees are the player's own in every mode until stage 9** (7.P9): a delegated deposit area no longer sets the house's level.
- **7.4.8: the other banks' satisfaction moves only with a public action and a run**, as a change from the start; their rates are left
  out (they move money in the clearing already, and would move both backtests).

The others: 7.4.1 the drivers; 7.4.2 what a score does; 7.4.3 the shocks and thresholds; 7.4.5 what fees, ATM reimbursements, bonuses and
features do; 7.4.7 primary customers' checking balances (7.3.4 answered); 7.4.9 what is left to later stages; 7.4.10 two tests changed;
7.4.11 two terms changed when the forced runs check first failed (satisfaction draws only money that comes for the bank; rates over the
market please less readily than rates under it displease).

Phase 7 stage 3 (merged as `9d528a3`) took nine decisions as it recommended (`OWNER_DECISIONS.md`
7.3.1 to 7.3.9), which are the owner's to read and to overturn. The first to read:

- **7.3.7: 4.11.3 is kept.** A bank's products of a loan market are still asked for the whole market's loans; customers reward a fuller
  line through cross-sell instead. Each product taking its own share by channel would ask the default bank for 55% fewer auto loans.
- **7.3.3: what customers bring is drawn through the bank's pull** in its counties, at the market's price, so the markets still tie;
  the default game ends ten years 13% larger ($227.5M against $201.6M), its quarter to June 2029 at $0.12M.
- **7.3.6: a deposit relationship on business loans** (5.7.13 answered): an operating account or a compensating balance trades
  applications for checking money; a commercial bank requiring compensating balances lends a fifth less over five years and earns more.

The others: 7.3.1 counts customers; 7.3.2 the pace of cross-sell and the capacity to sell; 7.3.4 what relationships do; 7.3.5 a
customer's value; 7.3.8 the other banks' customers; 7.3.9 two figures changed after the first games, and a test's threshold.

Phase 7 stage 2 took twelve decisions as it recommended
(`OWNER_DECISIONS.md` 7.2.1 to 7.2.12), which are the owner's to read and to overturn. The first to read:

- **7.2.6: the compliance programs are staffed** (6.3.1 reconsidered): a program's staff share is people of risk and compliance,
  hired as staff are, and the rest is bought; the standard is no longer taken to sit inside the lines, which hold nothing now.
- **7.2.12: the margin is not restored.** The default game's quarter to June 2029 is $0.11M (it was $0.13M; $0.55M before stage 1):
  its bank opens in the county whose space is the dearest in the data, where costs built from what it runs on come to a little more
  than the fitted lines in its first years; at $120M to $200M they are what they were, near the peers' median, and in a county at
  the nation's price or under they come to less.
- **7.2.4: the platforms' fixed fees are about half appendix B's**, which would put a $200M bank's data processing at 0.4% of its
  assets against the peers' quarter point.

The others: 7.2.1 builds the lines and prices them as the other added costs; 7.2.2 the price of space; 7.2.3 the head office leased by
the house and crowding; 7.2.5 the back office; 7.2.7 the thresholds staffed; 7.2.8 every office's running costs, fit-out still spent;
7.2.9 the board; 7.2.10 the other running costs; 7.2.11 the tests' costly bank.

Phase 7 stage 1 took ten decisions as it recommended (`OWNER_DECISIONS.md`
7.1.1 to 7.1.10), which are the owner's to read and to overturn. The first to read:

- **7.1.6: what lenders can close bounds what closes, not what borrowers ask** (4.5.1 reconsidered). The cap of the bank's pull in
  each county at its lenders' capacity held a new bank's loans a quarter lower through its first three years once lenders were staff,
  since what is asked is about twice what closes; it is removed, and what lenders cannot close waits and goes elsewhere as before.
- **7.1.10: the default game's quarter to June 2029 falls from $0.55M to $0.13M** (a commercial bank's from $0.46M to $0.07M): a new
  bank's staff cost more than the fitted line did, and stage 2 refits every cost. The browser test of a new game now holds the plan's
  verdict at $15M and $60M only: its commercial bank, which reaches $406M in three years in its invented market, ends the plan at
  7.67% leverage at the default $30M (8.06% before).

The others: 7.1.1 sets pay by size and place; 7.1.2 the functions; 7.1.3 the January raise; 7.1.4 hiring, turnover and cuts; 7.1.5
lenders and what one closes; 7.1.7 the commission on every first mortgage closed (4.9.2 answered); 7.1.8 the settings, the player's own
until stage 9; 7.1.9 what is left to later stages.

Phase 6 stage 13 took eight decisions as it recommended (`OWNER_DECISIONS.md` 6.13.1 to 6.13.8), which are the owner's to
read and to overturn. Two depart from what 6.12.6 set and are the first to read:

- **6.13.6: the other banks' allowance reads the credit model's outlook as no more than 30 times the start's.** Acceptance's bursts of
  failures in recessions that are not severe (67 banks closed in one month of a mild recession) were not thin capital: banks heavy in
  loans to governments and financial firms built their allowances by a tenth of their assets in three months, as the model took those
  loans' expected loss from a third of the start's to 215 times it (their sharpness, 3.2, fitted to losses of 0.01% a year). With the
  cap no recession that is not severe closes more than 43 in its worst year; the stress layer's severe recession, which reaches 26
  times on its worst book, does not move. The other course: read the rise in dollars, as lifetime losses, which moves every allowance
  and the held severe recession, or revisit those products' sharpness (left to Phase 12).
- **6.13.7: the game's own severe recessions are shown by type, not held to 2% to 4%** as 6.12.6 named: over 30 seeds of 20 years
  they close 0.1% (a pandemic), 1.7% (inflation), 2.6% (commercial real estate), 2.9% and 6.9% (two housing crises) of the banks in
  their worst year. The stress layer's severe recession stays held (2.38%).

The others: 6.13.1 sets each bank's target at its leverage as filed, within 6% and 10%; 6.13.2 holds its payout first, to nothing
half a point under, then its growth, to none a point under; 6.13.3 runs the plan in a game only; 6.13.4 has a buyer of a failed bank
stay well capitalized on every ratio with its premium out of its capital; 6.13.5 adds the banks' leverage and each recession's type
to the failure check and counts the banks the plan holds on Industry > Supervision; 6.13.8 leaves to Phases 8 and 10 a bank whose
capital counts its securities' marks closed by a sharp rise in rates and paid off for want of a buyer (one in 600 years, $3.8
trillion), and shows the other banks' return on assets over `22` §4's 1.5% in a game's second decade.

Phase 6 stage 12 took six decisions as it recommended (`OWNER_DECISIONS.md` 6.12.1 to 6.12.6), which are the owner's to read and to
overturn. Three change what the plan's 6.P7 set:

- **6.12.1: a recession that is not severe closes no more than 50 banks in its worst year, held**, in place of 6.P7's "tens"
  (and `14` §5's), which no setting reached (6.9.4). The game's mild recessions close a median 5 in their worst year and its
  moderate ones 9; history at today's count, about 3 (2020), 5 (2001), 12 to 23 (the early 1980s) and 48 (1990, with half
  today's capital).
- **6.12.5: a year counts once**, in a recession's window (it and the two years after) or among the quiet years: the years
  after a recession counted as quiet too, and took acceptance's quiet years to 7.2 against the band's 6 where the years clear of
  one average 3.7.
- **6.12.6: a stage 13 for the other banks' capital over a long game**, which the owner began on 2026-12-10 and is done.

The others: 6.12.2 has a report lift no enforcement action while a finding stands past due (6.4.1 reconsidered), which keeps the
bank left to price by hand open through ten years under its orders (it failed in January 2035) and moves one pinned game from
its 97th month; 6.12.3 has the failure check show what the banks earned beside 22 §4's ranges; 6.12.4 leaves the player's
charge-offs judged against every bank's year, which rates the default bank 3 two years after the recession of 2032 and 2033,
to Phase 12.

Phase 6 stage 11 took eleven decisions as it recommended (`OWNER_DECISIONS.md` 6.11.1 to 6.11.11),
none of which changes a game, all about where a screen shows something and where a control sits, which are the owner's
to read and to overturn: 6.11.1 builds Bank > Capital and moves the leverage framework's election there from Funding;
6.11.2 has Limits and risk appetite read and set nothing; 6.11.5 splits `19` §3's "Deals & failures" into Failures and
Supervision; 6.11.6 puts a closed bank's post-mortem on Home; 6.11.11 puts Risk after Network in the rail, so Economy
is Alt+9. Phase 6 stage 10 took six decisions as it recommended (`OWNER_DECISIONS.md` 6.10.1 to 6.10.6),
which are the owner's to read and to overturn: 6.10.1 makes compliance a tenth area, a department head's in the
Balanced style; 6.10.2 sets its rule (a program under the standard run at 1.25 until it stands there, third-party
risk at what partners call for, nothing over 1.5); 6.10.3 holds automated lending to a cap of the guidance on
construction and commercial real estate (the house's at the guidance) and to the room the risk-based targets leave;
6.10.4 has the leverage target hold what automated deposit pricing pays for growth, not lending. None changes a
game played so far: the pinned games, the ten-year game and a commercial lender are the commit before's in every
figure (the log, "Phase 6 stage 10").

The owner asked on 2026-12-09 that stage 9's decisions be handled as recommended, and they
were; one of them departs from what the owner expected of the stage and is the first to read:

- **6.9.4: a recession that is not severe is still shown, not held.** 6.8.10A expected all three of 6.P7's failure
  checks held after stage 9. The severe recession now closes 2.38% of the banks in its worst year (history's 2010:
  2.05%; the band 2% to 4%), those closed above the industry in commercial real estate, uninsured deposits and
  duration, and is held with the years without a recession. No setting of the tail brought a mild or moderate
  recession to tens: the check's five stay at 3 to 9 in their worst year, and the forecast's adverse scenario forced
  on every bank closes no more than a quiet year, the industry still earning 0.9% to 1.1% on its assets. History
  agrees for today's banks (2001 and 2002: 4 and 11 failures of about 8,000 banks; the tens of 1990 and 1991 came
  with half today's capital). Recommended and taken: acceptance's 30 seeds of 20 years measure these recessions
  beside history and the owner sets their band from it. The other courses: hold them to tens now (the chain then
  fails), set a band from history now, or thin the banks' capital or earnings (the start checks and the backtest
  hold them).

Phase 6 stage 9 took four decisions more as it recommended (`OWNER_DECISIONS.md` 6.9.1 to 6.9.3, 6.9.5), which are
the owner's to read and to overturn: 6.9.1 lets what a downturn adds reach ten times a bank's share by its standing
against its peers (it was twice) and has a bad record fade at 5% a year in a severe recession; 6.9.2 multiplies it on
construction and commercial real estate by 1 + 3 for each multiple of the guidance past it, to five times, on the
measure examiners read; 6.9.3 scales the weights so that the industry's book takes what the model adds, which raises
the severe recession's worst quarter on commercial property (apartments 1.85 of appendix B's figure, from 1.46), every
book inside its band; 6.9.5 compares how long securities run among the banks that hold any.
The owner answered stage 8's 6.8.10 on 2026-12-09 as recommended (`OWNER_DECISIONS.md` 6.8.10A), adding stage 9.

Phase 6 stage 8 took eleven decisions more as it recommended (`OWNER_DECISIONS.md` 6.8.1 to 6.8.9, 6.8.11,
6.8.12), which are the owner's to read and to overturn, and answered 5.P4, 5.9.10's guarantee, 5.9.11, 6.6.12
and 6.P3's machinery: 6.8.1 closes a bank owing emergency borrowing at once, where 5.P4 kept it open; 6.8.4
sets the bids and the receiver's values (the fund loses 0.5% of the failed banks' assets, where history's
losses were 10% to 25%: the banks that fail are mostly those whose costs outran their income); 6.8.6 has a
payoff's depositors take their money to their counties' other holders in the next clearing, the player's bank
among them; 6.8.7 sets the systemic risk exception ($100 billion failing in a panic, three in four, a year) and
its special assessment; 6.8.9 has a bank turning around cut its costs toward its peers', without which years
without a recession averaged 7.6 failures against 6. Phase 6 stage 7 took nine decisions as it recommended (`OWNER_DECISIONS.md` 6.7.1 to 6.7.9),
which are the owner's to read and to overturn, and answered 5.4.4's part on assessments and 6.4.10: 6.7.1
prices deposit insurance on figures recalled from the rule, the loan mix index on the game's own scale;
6.7.3 moves the other banks' filed costs only by their rate's change since the start; 6.7.5 opens the fund
at 1.40% and has the FDIC raise every rate two points while it is under 1.35%; 6.7.6 sets the thresholds'
costs, appendix B's from $1 billion and judgment figures under it; 6.7.8 has the other banks within 10%
under $10 billion hold their growth to 2% a year, which piles them up under it (19 to 37 banks over the
ten-year game, 16 to 24 without) and holds seven back from crossing; and 6.7.3 has a replay of the banks'
past (the backtests, the severe recession) leave their costs as filed, for with them the backtest of 2024
to 2026 fell under its line on leverage by about ten banks of 3,973 (the log, "Phase 6 stage 7").
Phase 6 stage 6 took twelve decisions as it recommended (`OWNER_DECISIONS.md` 6.6.1 to
6.6.12), which are the owner's to read and to overturn, and answered 4.9.6, 4.P7, 5.P5, 5.4.4, 5.6.1 and
stage 4's gate on the plan (6.4.6): 6.6.1 sets the odds (a sound bank approved 95% to 98% of the time, one
rated 4 a fifth or less), drawn in the game; 6.6.3 has a branch's fit-out spent once it is approved;
6.6.5 makes membership of the Home Loan Bank an application of two months, which moves the default game a
little (it joins two months later); 6.6.6 opens secondary credit at the window to a bank short of capital,
two months of any four; 6.6.10 has a national bank pay the OCC's assessments over a state's, from judgment
schedules. Phase 6 stage 5 took nine decisions as it recommended (`OWNER_DECISIONS.md` 6.5.1 to
6.5.9), which are the owner's to read and to overturn, and answered 6.P6: 6.5.2 places low- and
moderate-income geographies on county figures by a curve of each county's income against its area's;
6.5.4 counts consumer loans where they are most of what a bank lends, which judges a bank lending
through partners on them; 6.5.5 makes outreach and community development two levels whose standard
the operating cost lines hold; 6.5.8 rates the other banks from their filings and a lean drawn once,
the same in every game, fitted to one bank in ten outstanding. Phase 6 stage 4 took ten decisions as it recommended (`OWNER_DECISIONS.md` 6.4.1 to
6.4.10), which are the owner's to read and to overturn: 6.4.2 sets an action's terms (a formal
agreement's 5% a year, a consent order's capital levels and penalty); 6.4.4 holds growth as a hard
gate on what the bank does to grow; 6.4.5 builds the plan from the projection of the bank as it opens,
projected again as settings change before the first month; 6.4.6 says what needs non-objection (a
kind of lending, a partner, assets 25% over plan, wholesale funding 10 points of assets over it) and
holds it as a gate until stage 6 builds asking; 6.4.8 turns the other banks around under a formal
agreement or a consent order. Phase 6 stage 3 took twelve decisions as it recommended (`OWNER_DECISIONS.md` 6.3.1 to
6.3.12), which are the owner's to read and to overturn, and answered 4.8.4, 4.9.1, 4.11.4 and 5.8.5:
6.3.1 counts what a program costs at the standard as already in the operating cost lines; 6.3.4
draws civil money penalties from weak programs now, before enforcement; 6.3.8 has each partner
program cost $180,000 a year across the programs, which takes the bank that accepts every partner
to a problem bank; 6.3.9 builds the allowance while examiners' finding on it stands (07 §9); 6.3.11
takes the part of a hedge that has outgrown what it hedges out of hedge accounting. Phase 6 stage 2 took eight decisions as it recommended (`OWNER_DECISIONS.md` 6.2.1 to
6.2.8), which are the owner's to read and to overturn: 6.2.1 has capital rule the composite beside
asset quality and management; 6.2.2 judges charge-offs against peers in the same economy; 6.2.5
fits the bands to give the problem banks of June 2026 (50); 6.2.6 sets the cycle and an exam's cost.
The stage found, for acceptance, that the other banks' balance sheets outgrow their capital over a
game, so that exams rate more large banks as problems by its tenth year (the log, "Phase 6 stage
2"). Phase 6 stage 1 took eight decisions as it recommended (`OWNER_DECISIONS.md` 6.1.1
to 6.1.8), which are the owner's to read and to overturn: 6.1.1 leaves the stress capital buffer and
the surcharge of the largest banks to Phase 8's holding companies; 6.1.5 has a bank on the community
bank leverage ratio save $20,000 a year of reporting; 6.1.6 opens every bank with targets of 9%
leverage, 10.5% common equity tier 1 and 12% total capital; 6.1.7 has lenders read the other banks'
capital on all four ratios; 6.1.8 holds the other banks' dividends to their buffer. The owner
answered the Phase 6 plan's seven decisions on 2026-12-08, each as recommended
(`OWNER_DECISIONS.md` 6.P1 to 6.P7). The owner approved acceptance's recommendation of a stage 13 (5.12.6) on 2026-12-08.
Stage 13 took four decisions as it recommended (`OWNER_DECISIONS.md` 5.13.1 to 5.13.4), which are
the owner's to read and to overturn: 5.13.2 sets how fast a cut's lag unwinds (4% a month, the
fastest the beta backtest leaves room for), and 5.13.4 is revisited in P75.5. Phase 12 retains empirical fitting.

Stage 12 took six decisions as it recommended (`OWNER_DECISIONS.md` 5.12.1 to 5.12.5 and 5.12.7),
which are the owner's to read and to overturn: 5.12.1 fits operating costs to the seeds with a new
bank's overhead it grows into (a profit from 2028, $0.55M in the quarter to June 2029); 5.12.2 makes
the owner's check a standing step of the chain; 5.12.4 adds four alerts; 5.12.5 leaves the bank
that never moves its rates to fail, told years before. The Phase 5 plan's seven were answered on 2026-12-07. Stage 11 took ten decisions
as it recommended (`OWNER_DECISIONS.md` 5.11.1 to 5.11.10), all about what a screen shows and
where a control sits, none of which changes a game: they are the owner's to read and to overturn.
Stage 10 took thirteen
decisions as it recommended (`OWNER_DECISIONS.md` 5.10.1 to 5.10.13), which are the owner's to
read and to overturn: 5.10.2 has a new bank price its deposits at the middle bank of its market,
which leaves it a quarter smaller with the same equity; 5.10.4 has a bank whose funding is not
run by hand turn borrowers away to keep the board's limits on liquid assets and wholesale
funding; 5.10.5 has a department head join the Home Loan Bank; 5.10.9 leaves the review of
interest-rate risk out of forecasts, a departure from `26` §10; and 5.10.11 has a bank open
selling its mortgages forward. Stage 1 of Phase 5 took seven
decisions as it recommended (`OWNER_DECISIONS.md` 5.1.1 to 5.1.7) stage 2 eight (5.2.1 to
5.2.8), stage 3 six (5.3.1 to 5.3.6), stage 4 ten (5.4.1 to 5.4.10), stage 5 twelve (5.5.1 to
5.5.12), stage 6 fourteen (5.6.1 to 5.6.14), stage 7 fourteen (5.7.1 to 5.7.14) and stage 8
thirteen (5.8.1 to 5.8.13) and stage 9 eighteen (5.9.1 to 5.9.18), which are the owner's to read and to overturn; 5.9.2 and 5.9.3
depart from `08` §8's sum for the run score (the marks count only as far as deposits are uninsured, and two things steady depositors
that it does not name), 5.9.4 has depositors read a bank's capital when it reports each quarter, 5.9.6 has what a run takes leave its
county, 5.9.7 has the discount window lend a quarter of what collateral would secure in the month a run begins, and 5.9.13 makes the
stress scenario of the survival horizon a run; 5.8.3 has a hedge's
accounting follow its instrument, 5.8.5 has a hedge written only against something to hedge,
5.8.6 lets any bank hedge on its capital alone, and 5.8.10 sells mortgages forward from the
closing, not the rate lock; 5.7.4 has the board's limits on interest-rate risk judged
each month on the balance sheet held as it is, and tell without binding; 5.7.8 has the banks of
a forecast follow the policy rate, which changes forecasts and no game; 5.7.9 makes one lever
of a loan's term and its amortization and leaves a balloon's date its product's; 5.7.13 leaves
the loan term that requires a deposit relationship to Phase 7;
5.6.4 has no security default or lose its rating, P75.4 revises 5.6.9 for explicit exemptions
and statutory federal tax, and 5.6.11 keeps the other
banks' marks out of their equity; 5.5.1 opens a bank outside the Federal
Home Loan Bank, 5.5.4 says what funds lending, and 5.5.5 cuts other banks' lines in stressed
markets; 5.1.1 changes what a new bank opens with, 5.3.1 and 5.3.2 refit three
figures to the beta backtest, and 5.4.1 has a new bank bid for no public funds, so that it no
longer holds local governments' money. The cleanup stage took seven decisions as it recommended (`OWNER_DECISIONS.md`
C.1 to C.7), none of which changes a game, and stage 11 its eight (4.11.1 to 4.11.8; the log
has the figures behind each): they are the owner's to read and to overturn. The owner approved every decision of stages 6 to 9 on 2026-12-06 and of stage 10 on
2026-12-07. All decisions made so far, with the other course for each and where it lives, are
kept in `OWNER_DECISIONS.md` so that any of them can be reconsidered.

Six checks are the owner's to make when convenient, and hold nothing up. Whether eight
states are marked with the foreclosure process lenders mostly use in
`denovo/packages/config/data/regulation/states.json` (`OWNER_DECISIONS.md` 4.8.6): HI, OK, NM
and SD are marked judicial; DC, MA, MD and NE non-judicial. And the SBA's figures in
`denovo/packages/config/data/credit/programs.json` under `guarantees` (4.9.3): the
upfront fee by size of loan, the yearly fee and the most a loan may charge over prime. A
correction changes that file alone. And the Call Report lines and codes of the fourteen
accounts stage 1 of Phase 5 added to `denovo/packages/config/data/accounting/coa.json` (5.1.7),
and of the two stage 4 added (8375 and 8380: 5.4.10), the two Phase 6 stage 6 added (1632, Federal Reserve Bank
stock, and 4245, its dividends; 1630 is now named for the Home Loan Bank's stock alone), the five stage 5 added (2217, 5217,
2225, 5225 and 4240: 5.5.11), the six stage 6 added (1315, 4222, 4224, 4226, 7520 and 9515:
5.6.13) and the eight stage 8 added (1487, 1640, 1642, 2360, 4160, 4250, 5230 and 9517: 5.8.12),
and the two Phase 6 stage 3 added (7170, gains and losses on hedges no longer accounted for as hedges,
and 8385, civil money penalties), and the one Phase 7 stage 6 added (8395, operational losses: fraud, errors, incidents and litigation, on
RI 7.d and RI-E 2), and the three Phase 7 stage 7 added (1530 and 1540, software capitalized and its amortization, on RC 6 with premises and
equipment; 7180, gains and losses on sales of premises and branches, a deposit premium among them, on RI 5.k). And the size lines of the Community Reinvestment Act in
`denovo/packages/config/data/regulation/cra.json` (`sizes`, 6.5.1): they are the agencies' of 2025
($402 million and $1.609 billion); the lines in force on July 1, 2026 replace them, in that file alone. And the
assessment schedules of `denovo/packages/config/data/regulation/charters.json` (6.6.10), judgment figures shaped
like the OCC's: the OCC's and a typical state's published schedules replace them, in that file alone. And the
FDIC's pricing in `denovo/packages/config/data/regulation/assessments.json` (6.7.1, 6.7.5), recalled from
12 CFR 327 and not read here: the established small bank's uniform amount, multipliers and cutoffs, the bounds
by composite, the newly insured bank's rates, the lower schedules from 2% and 2.5%, the brokered and unsecured
debt adjustments; the large bank's scorecard is the game's own (6.7.4); and the fund's reserve ratio on June 30,
2026 (1.40%, from the Quarterly Banking Profile). The figures of the rule replace them, in that file alone, and
the hand examples of `packages/sim/test/assessments.test.ts` with them.
Include the 8.8.6 DIDA rate, deductible and maturity convention against
12 CFR 327.16 in this review (`corporate/instruments.json`, game/assessments,
test/instruments). These source checks remain outstanding.

A stage takes its decisions as it recommends and records them in `OWNER_DECISIONS.md` in its
own commit (`CLAUDE.md` §8.8). Only what must have the owner's own answer is listed here: a
phase plan's decisions, what `CLAUDE.md` §2.9 names, and a choice a stage could not recommend
on.

## Owed on the owner's machine

A cloud session has the built data and runs every check of a stage. It cannot rebuild the
data (the raw files are not committed) and cannot regenerate the committed screenshots, which
are taken with Edge on Windows (`CLAUDE.md` §9). Whatever a session leaves undone for those
reasons, or because a step could not run, is listed here until it is done.

### Scheduled for Phase 12 under 8.15.11

Complete the following backlog before release-candidate sign-off and launch.
It is exempt from the next-session priority in §9.8 until Phase 12.
Use the current build and reconcile the Stage 15 inventory with subsequent
screen changes. Keep normal reviews of new screens and all W13 checks.

- **Accelerated hardware (01 §8).** Use Chrome on the
  specified mid-range laptop with hardware acceleration. Record hardware,
  OS, browser and renderer. Repeat the [production checks](../../denovo/README.md#accelerated-laptop-evidence-01-8)
  with the same shipped data and a fresh current export (v70 at Stage 15).
  Include Corporate previews, recovery and separate Network, compositor
  and memory captures. Keep every sample and exit of the isolated
  [W13 comparison](../../denovo/README.md#reproducing-the-stage-8-and-acceptance-measurements)
  using `3a1d60ff` for the historical Stage 15 comparison. Also apply W13
  against the relevant preceding revision for current changes. Verify 60 fps during drag and zoom separately,
  county picking within 16 ms and a responsive first screen within 4 seconds.
  Check compressed transfer, the 75k-row grid and worker memory against §8.
  Keep actual hardware evidence separate from Linux SwiftShader and sampled
  memory. Resolve misses and record the results before clearing this item.
- **Phase 9 references (W12), counted in Stage 36.** The visual tests now ask for **462** images, 231 a theme; 106 are committed and still asked for, and **356 are new**. A tour takes **116** pictures. The owner put Phase 9's own to Phase 12 with the older ones on 28 December (9.36.26): one refresh for all. Before Windows takes them, let the tests of `business-approval-ran-out` and `corporate-parent` wait for the engine's answer: both were taken while the page said “Calculating”. No image of Phase 9 was compared on Edge. Include the Stage 10 Marketing and Customers labels for both themes in the Windows Edge refresh after the screens stage.
- **Phase 8 references (W12).** Include the Stage 5 removal status, read-only
  settings, saved-game label, stopped forecasts and board alerts in the
  existing shell. Review both themes with the procedure below. Preserve
  the separate statutory failure display. Include the Stage 7 liquidity
  confidence and contingency line labels. The two Linux themes were
  inspected separately. Include all eight Corporate tabs, the parent,
  facility, upstream, counter and review states, both capital plan paths,
  all nine reporting captures, affected sections and their links. Check
  changes, automation boundaries, legal entity switches, exports and
  interrupted decisions.
- **Stage 36, first part.** Nearly all of the committed images differ, since the bar at the top writes the month whole (“December 2026”): regenerate all once, with W12 below. Look besides at the renewal panel of a business’s page, `business-own-cards`, the capital path on Corporate’s order ticket, and tables at 200% text.
- **Phase 7.5 screenshots (W12).** On the owner's Windows machine,
  from `denovo/`, with Edge as the browser and `DENOVO_LOOK` unset, run
  `pnpm install --frozen-lockfile` then remove
  the old files in `apps/web/e2e/snapshots/`, run
  `pnpm --filter @denovo/web e2e:update`, inspect every image, correct any
  defects, run `pnpm e2e` with comparisons enabled and commit the reviewed
  references and removals. Include both themes, the outstanding Phases
  5–7 below and all of 7.5. Stage 9 changes guidance, mode labels, staffing,
  Home, KPIs, Plan, dialogs and tables. Check the new comfortable captures
  `home-first-close`, `earnings-bridge` (Stage 10), `earnings-detail`, `closure-cost-1280` and
  `closure-cost-1440`, and compact and touch `modifications`,
  `loan-pricing-wide` and `gap-wide`. Use 19 §§1.7, 10–11, repeat capture
  after corrections and run outside CI. Follow the [W12 commands and inventory](../../denovo/README.md#windows-edge-reference-refresh-w12).
  Include the uniform rate in founding, Treasury taxation, Plan, earnings,
  capital and interrupted-turn recovery (P75.10.17–21).
  All 106 existing names recurred in the 306 images expected at Phase 8 (462 since
  Stage 36, as said above). Repeat both production tours (116 images each), verify Edge in each
  launch log and inspect errors and exit codes. Linux review left Edge files untouched.
- **Independent validation changes in that refresh.** Check `closed`,
  `post-mortem`, `post-mortem-record`, `saves` and the title. With Doomed
  Bank verify February 2027 throughout, including the list action names,
  default name and current download. Exercise compatibility text beside
  long names on the title and in Settings at both normal and double text size.
  Tab through Load, Export and Delete and verify the complete focus outline.
  Check that long Continue and Return actions fit the title screen.
- **Earlier Phase 7.5 changes to inspect in that refresh.** Stage 1 changes save status, lists, recovery
  messages and the route back to saves from the title or founding flow. Stage 2 affects Plan,
  decision guidance, Network, dynamic interest-rate risk and founding projections. Stage 3
  changes Home, KPIs, income statements, Credit Quality, Exams, Industry, Plan and decision
  previews. Stage 4 changes founding tax, Securities, statements and tax-sensitive
  projections, KPIs, capital and results. Stage 5 changes county deposit flows, survey
  coverage and resulting balances and forecasts. Stage 6 changes simulation
  figures in markets after policy moves, with no layout change. Stage 7 changes credit
  and financial figures and the timing of individual B-note recoveries. Stage 8 affects the
  title, save rows, worker error and retry states, Plan, decision guidance,
  software map, grid behavior and the closed-bank test fixture. Linux inspection
  cannot refresh Windows Edge references.
- **Regenerate screenshots by the same deadline, Phase 7 being complete, and Phase 6's and Phase 5's before it** (the owner,
  2026-12-07; `OWNER_DECISIONS.md` W12). The reference images in
  `denovo/apps/web/e2e/snapshots/` were taken with Edge on Windows and are compared only there,
  so a cloud session cannot retake them. Delete the files there, run
  `pnpm --filter @denovo/web e2e:update` and look at the new images. **Stage 35, parts A to D, changed every screen in a game**: the rail has the section Businesses after Treasury, with its
  badge. Lending > Products and Deposits > Products and rates have links to the catalog, the Changes dialog a sentence more, and the last month under a line
  chart is whole (`vault-` and `ledger-comfortable-plan-forecast.png`). **Parts F to H** list every image to take (Edge, on the owner's machine): each picture inside a game changes, for the rail and the links under the tabs, 90 of the 106 committed; and `visual.spec.ts` asks for 78 new names, two images each. **Part E changed** Lending > Products, Credit quality and Participations, Deposits > Products and rates, Customers > Segments and Cross-sell, Network (a tab Safe boxes, and Facilities) and Risk > CRA. Phase 7 stage 11 changed no screen: the figures of every game in the county
  markets move a little (three targets of marketing cost less or more to win). Phase 7 stage 10 changed every screen in a game: the rail has three sections
  more (Marketing, Customers, Operations, each with its mode's badge), Network and Bank a tab more each. It added 17 images in each theme (the test
  "customers, marketing, operations and the network's facilities": Facilities and HQ, ATMs, five of Marketing, four of Customers, five of
  Operations, Bank > KPIs), and one of the new game's opening setup (`new-4-opening-setup`) and one of the Expansion planner (`network-planner`);
  `network` is now Branches and offices, `deposits-fees` shows fees and sets none, the new game has a step more (its steps' numbers move), and
  Delegation's rows link to the new screens. Phase 7 stage 9 changed two screens a little: Delegation has five more
  rows and the Balanced style's note names marketing, fees, compliance, staffing, technology and the branch network; Deposits > Fees says who
  sets fees in the mode in force, and Products and rates under a department head that fees are an area of their own. The change list has words
  for the new lines (office actions among them, told under the branch network), Home for two more alerts, and the figures of every game in the
  Balanced or the Chair's style move from 2031 (the Chair's from its first months). Phase 7 stage 8 changed no screen: a game in the county markets differs
  in the other banks' figures (their costs follow their size and earnings, and fewer of them fail), and the default game's a little ($379.9M
  at ten years, against $382.0M). Phase 7 stage 7 changed no screen but two words: Network's planner says
  an office's fit-out is paid at once and depreciated; Home's opening cash is less by the first branch's fit-out, capitalized; the
  balance sheet has its premises, and the figures of every game move. Phase 7 stage 6 changed no screen: Home has the words for three more
  alerts (a platform's conversion or an upgrade live, a platform grown old, an operational incident), the change list for technology's
  lines, Risk > Exams the names of two more metrics (staffing, controls), and the figures of every game move (operational losses, the
  platforms' age). Phase 7 stage 5 changed no screen: Home has the words for one more
  alert (lending marketing that avoids low- and moderate-income counties) and the change list for marketing's lines, and the figures of
  every game move (marketing at 0.15% of assets in place of the fitted line; outreach costed in full). Phase 7 stage 4 changed Deposits > Fees (presets in place of
  levels, a schedule set by hand shown as such, what each does to satisfaction and new customers, the note under the table), one
  sentence each on Delegation (deposit pricing's cover) and Products and rates under a department head (fees stay as set), and the figures
  of every game (a consumer bank opens at Low; satisfaction moves customers); Home has the words for three more alerts. Phase 7 stage 3 added a term to the term sheet of business
  loans on Lending > Pricing and standards (a deposit relationship) and changed the figures of every game. Phase 7 stage 2 changed one sentence (Network, what the offices
  cost to run, every office's space and upkeep now) and the figures of every game, whose costs are built from what the bank runs on
  (an office's yearly cost in the planner is its space, upkeep and other running costs). Phase 7 stage 1 changed three sentences (Lending > Loan sales on
  the loan officer's commission, Pipeline and Programs on what lenders close) and the figures of every game, whose costs are now built
  from staff; a new game's plan shows a commercial bank's leverage lower. Phase 6 stage 13 added two figures to Industry > Supervision's
  "Problem banks and capital" (the banks paying out less under their capital target, and those growing more slowly further under
  it), and a game in the county markets differs in its figures as the other banks hold their dividends. Phase 6 stage 12 changed one sentence: Risk > Regulatory
  status's note under enforcement says a report lifts no action while a finding stands past its deadline. Phase 6 stage 11 changed every screen in a game: the
  rail has a Risk section, with a count of findings to meet. It added 16 images in each theme (the test "risk and capital":
  Bank > Capital twice, Risk's seven tabs and its thresholds; Industry > Failures and Supervision; the business plan by
  quarter; a closed bank's dialog and its post-mortem twice) and changed others: the new game's name and charter step (the charters compared) and business plan,
  Home (the bank against its plan), Treasury > Funding (no election), Lending > Pricing and standards under a policy (the
  cap on commercial real estate) and Network (each branch's approval). Phase 6 stage 10 changed no screen but Delegation, which has a row more (Compliance,
  its modes and what it covers), and Home has the words for one more alert (new loans held by the growth gate).
  Phase 6 stage 9 changed no screen: a game in the
  county markets closes a few more other banks in its downturns (54 against 42 over the default ten-year game), so
  Home's alert of banks closed comes in more months. Phase 6 stage 8 changed no screen: Home
  has the words for three more alerts (banks closed, the systemic risk exception, a special assessment); the
  list of competitors leaves out the banks closed and a county's holders name the bank that took over a failed
  bank's offices; and a game in the county markets differs in its figures as other banks fail and banks under
  an action cut their costs (the default game's quarter to June 2029 is the same). Phase 6 stage 7 changed no screen:
  Home has the words for two more alerts (deposit insurance priced differently, a threshold crossed), and a
  game in the county markets differs a little in its figures from its first year (the other banks under $10
  billion slow), the default game's yearly figures within $0.1M of what they were. Phase 6 stage 6 changed no
  screen: Home has the words for one more alert (an approval withdrawn or a waiver lapsed) and new words
  for an application granted or refused (any kind, not only guaranteed lending); the change list names
  applications; and the default game's figures move a little from its fifth month (it joins the Home Loan
  Bank two months later). Phase 6 stage 5 changed no
  screen and no figure of a game: Home has the words for one more alert (the CRA report, in a game's
  27th month), and the change list names the two new settings. Phase 6 stage 4 changed no
  screen: Home has the words for seven more alerts (an action issued or eased, the problem bank list,
  a capital restoration plan, growth held, a departure from the plan), Branches and offices the words
  for an office refused under an action, and a new game's projection before its first month now shows
  the bank's growth (it was flat). Phase 6 stage 3 changed no
  screen; Home has the words for six more alerts (findings in a report, met and past due, a civil
  money penalty, property past the limit, hedges taken out of hedge accounting), and the default game
  pays for remediating its findings from its fourteenth month. Phase 6 stage 2 changed no
  screen; the default game pays for its exams from its twelfth month, and Home has the words for
  two more alerts (the examiners' first-day letter, their report). Phase 6 stage 1 changed no
  screen and no figure of the default game: Home has the words for three more alerts (capital
  under the bank's own target, the leverage framework's grace begun, the framework left), and a
  game in the county markets differs a little in the other banks' figures. Stage 13 changed no screen,
  but the figures of every game in the county markets (the other banks' deposit rates, and the
  surveys that show them). Stage 12 changed the figures
  of every game (operating costs were fitted to banks of like size, so a bank spends about a third
  of what it did), Home's alerts (four new kinds; money leaving for money market funds is told
  in the default game's second month) and the ALCO summary's list of alerts. Stage 11 rebuilt three
  screens (Deposits > Products and rates, Treasury > Securities and Funding), added a control to
  Lending > Loan sales, changed two rows of Delegation, and added 23 new images in each theme
  (the test "deposits, treasury and liquidity", and one more of the rate survey and of Industry >
  Deposit runs in the test with the county markets); every screen's row of tabs under Deposits,
  Treasury, Bank and Industry is longer. The log's entry for the stage says what each new screen
  shows. What had changed before that, since
  they were last taken: every screen under Lending (Phase 4 stages 8 to 10: five new screens,
  the row of tabs, the controls for who decides; the log entries of those stages say what each
  shows), three alerts' sentences on Home (stage 11), the business model step of a new game and
  a household lender's Deposits screen (Phase 5 stage 1), and the figures of any screen whose
  game is played in the county markets (Phase 5 stages 1 and 2), and of every game since Phase 5
  stage 4 (fees and interchange are in every bank's income, and the income statement has their lines).
  Phase 5 stage 5 added lines to the balance sheet and the income statement (the Home Loan Bank's
  advances and stock, the bank's own repurchase agreements, borrowings from the Federal Reserve)
  and changed no figure of a game that never borrows there. Phase 5 stage 6 changed no screen
  and no figure of a game: the Securities screen's list of classes is longer, and the statements
  have lines for the new accounts once a bank uses them. Phase 5 stage 7 changed one screen:
  the term sheet on Lending > Pricing and standards lists up to four more terms for a loan type
  (the repayment period, the rate type, a rate floor, a prepayment penalty), each with what it
  does to the loan, and the guidance beside them; no figure of a game changed, but a game has
  alerts it had not (a limit on interest-rate risk passed, an assumption about deposits off),
  which Home lists. Phase 5 stage 8 changed no screen and no figure of a game: the statements
  have lines for the eight new accounts once a bank hedges, and Home has the words for two more
  alerts. Phase 5 stage 9 changed no screen and no figure of a game: Home has the words for five
  more alerts, and Bank > Liquidity, once built, shows fewer days of survival than stage 5's
  scenario gave. Phase 5 stage 10 changed two screens a little (Control modes lists a ninth
  area, interest-rate risk, and says more of what four areas cover) and the figures of every
  game in the Balanced or the Chair's style: deposits are priced at the middle bank of the
  market, the bank joins the Home Loan Bank, and its change list has the rules' lines. The cleanup stage changed how
  no screen looks: a decision screen that differs from what its stage describes is its fault.

## Starting a session

- For Phase 9 read the [run table](#phase-9-run-stages-2636) and [Codex startup and recovery instructions](CODEX_PHASE_9.md).
  Use `phase-9` and wait for explicit authorization. The entries below describe other sessions.
- On the owner's machine: check out `de-novo` and run `pnpm install` in `denovo/`. Run
  the checks currently due first. The 8.15.11 backlog is scheduled for Phase 12.
- In a cloud session (claude.ai/code or the mobile app): choose the repository and the
  `de-novo` branch. The session prepares itself and says what it can check (`CLAUDE.md` §9).
- Then say which stage to start. The session reads `CLAUDE.md`, this page, the stage's lines
  in the plan and the spec sections they name.
