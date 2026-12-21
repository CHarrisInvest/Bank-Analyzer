# Phase 9 Stage 26 — Syndications (catalog ID 20) — frozen checklist

Frozen 2026-12-21 before implementation. Stage base `da1398c5356eace3a687fb0c27b8114978eab139`
(phase-9; runner installations 8dc0fb92 and da1398c5 over Stage 25 correction 49f92e1d, which
passed run 50723807991 attempt 2, consolidation job 156526489612: 2,740 Vitest, 88 Playwright once each).
Authority: owner approval of 21 December 2026 in `.claude/commands/run-phase.md` (stages 26–36 in
sequence on `phase-9`, one coordinator with fresh builders and reviewers, one commit and push per stage,
manual CI dispatch, recovery branch `phase-9-checkpoints`). It resolves only the branch, separate-authority
and session procedures of W1, W5, CLAUDE §§8.1–4, 8.10, 9.6, 9.P1 and STATUS. Everything else stands.

Sources: 24 §7 "Phase 9 proposed plan (9.P1)" common contract, row 26 and "Evidence required";
12 §§1–7 (ID 20: entity B, no legal gate, advice ≥ $3B assets, revenue 5.l fees; §4.6; §5 tree
"Customer derivatives → Syndications agent"); 07 §§10, 11, 15 and 7.4; 26 §§1–2, 4–6, 8, 10; appendix A–B;
OWNER_DECISIONS 4.9.7, 4.10.1, 9.P1a–f, W1–W14, 5.9.14, 8.15.11; CLAUDE §§2, 4–6, 8–9.

Units and tolerances (inherited, not new): player ledger integer cents, exact; AI bank |diff| < $1;
shares ±1e-9; replay bit-identical; rates decimal annual in engine; W13 either median of medians ≥ 20%
slower fails; stage timing allowance 1.5× of 1,500 ms mean month, 3,000 ms quarter-end, 150 ms forecast,
300 ms preview; save ≤ 40,000,000 compressed bytes. Where 12 and appendix B are silent on a range, a
justified W8 band is frozen in config before results are observed; a miss is preserved, never tuned.

## A. Row 26 exit tests

| ID | Requirement | Source | Evidence |
|---|---|---|---|
| R1 | Extend material overlines: a loan above what the bank may or will hold is led and the excess sold down | 9.P1 row 26; 07 §§10–11; `bank/material.ts`, `game/programs.ts` | Unit and integration tests, hand example |
| R2 | Extend participation servicing: the lead services sold parts; cash, fees and losses pass through pro rata once | row 26; 07 §11 | Journal reconciliation to the cent through payoff and default |
| R3 | Agent fee tested: earned once, in fee income (RI 5.l), on the parts placed, never on the retained piece | row 26; 12 §3 ID 20, §4.6 | Hand-computed fee vs postings |
| R4 | Retained piece tested: stays on the bank's book with its own ACL, RWA and legal-limit use | row 26 | Balance, ACL and RWA tie |
| R5 | Legal lending limit tested: accept at the limit, reject one cent above, for the retained piece; sold parts do not count | row 26; 10 | Boundary test at the cent |
| R6 | Adverse selection tested: purchased credits carry the `u_channel` uplift unless the relationship with the lead is strong | row 26; 07 §15 | Test of uplift with and without relationship |
| R7 | Diligence tested: diligence spend lowers hidden-risk probability and is paid once | row 26; 07 §15 | Test over diligence levels, cost in postings |
| R8 | Purchase rule for amount, grade, diligence and concentration; it proposes terms and the player authorizes each purchase | row 26; 4.10.1; 9.P1d | Rule tests on each bound |
| R9 | Bounded recommendations and rejection of unsigned buys in every mode (Manual, Policy, Delegated) | row 26; 26 §4; 4.10.1 | Tests per mode: recommendation inside bounds, no purchase without the player's signature |

## B. Common contract (each applies to ID 20)

| ID | Requirement | Evidence |
|---|---|---|
| C1 | Versioned JSON and strict Zod in `packages/config`; registered family logic, state, decisions, events, selectors, projections, `pnpm sim:run` evidence; focused unit, formula property and integration tests. No screens (35). Committed inputs and invented fixtures only; no fetches, real names or network. Stable IDs, seeded streams, deterministic order, integer-cent books, per-tick invariants | Config tests, CLI example, tests |
| C2 | Month order: lock on prior information, clear before booking, credit before fees, accruals and expenses at 9–11, approved transactions settle at 11a on open books before funding, tax, close, capital and failure. No posting on late news; no implicit transfers, issues, draws or waivers. Pre-action and funded pro formas both validated | Order tests, refused late instruction |
| C3 | Keep Consumer and Commercial starts; no duplicate origination, payroll, incident loss, deposit, fee or reward through launch or runoff; one C&I/CRE demand funnel, no second demand or collateral | Duplicate checks, inactive equivalence |
| C4 | Route declares entity, powers, approvals, license cost and delay, dependencies, economics, KPIs, alternatives and exit basis. Test every applicable Partner, Build, Lift-out and Buy (9.P1a boundary: terms and valuation now, deals in Phase 10); explain unavailable combinations | Route tests |
| C5 | Only legal requirements lock eligibility; $3B is advice with break-even shown below it. Six monthly turns for a new business, three for partners or add-ons, plus reviews. Last blocked and first effective turn, refusal, cancellation, expiry, suspension, restart; separate funding, capacity and readiness constraints | Timing tests |
| C6 | No activity, normal, overload, adverse and exit. Wind-down stops intake, costs severance and termination, loses customers, services obligations to zero. Sale and partner conversion compared; residual claims, cash, releases and referral income reconciled once; no buyer and no early proceeds tested | Lifecycle tests |
| C7 | Closed monthly, quarterly, YTD and trailing line and entity views reconcile to statements, cash, OCI, equity, tax, RC/RI and HC/HI with Treasury, shared operations, parent, unassigned items and eliminations explicit; no plug. Volumes, prices, direct costs, payout, provision, FTP, allocations, capital, pretax, net, ROE, RAROC vs cost of equity, trends | Reconciliation tests to the cent |
| C8 | Independent bracket of fully allocated contribution at low/base/high prices, volumes and stress; sweep fixed, per-unit and step costs to capacity; all crossings, distance, ramp payback or no attainable break-even; compare hand examples to 12 and B; freeze W8 bands before results; recommendations never profit targets; unexplained miss fails | Independent study in CLI and README |
| C9 | 26 §§1–2, 4–6, 8, 10 at decision lock: Manual retains values, Policy follows bounds, Delegated shares AI rules on known information; per-line switching, style and set-all drafts, binding limits, applied action, cause and effect in digest, log and change list. Automation grants no authority for launches, exits, add-ons, partner commitments, applications, financing or other reserved acts | Mode tests |
| C10 | Projection through the same engine; applied vs draft on common months; six earnings effects and capital paths; frozen rivals, omitted reviews, conditional approvals disclosed; 5.9.14 runs; active runs, final-month failure, survivor bands, dismissal, worker parity without mutation or invented authority | Forecast tests |
| C11 | W9 and appendix A §3: fingerprint gameplay and ordered assets, bump layout for state and rules for incompatible semantics; reject stale, corrupt and projection imports without migration; interrupted instructions, duplicate replay, current export, reload, identical continuation, full vs bounded forecast packets, long histories | Save tests |

## C. Integrity and inherited protections

| ID | Requirement |
|---|---|
| I1 | CLAUDE §5 invariants every tick; balance sheet exact in cents; cohorts and ACL sum by product; shares; deposit TAM; ratios; consolidation; determinism |
| I2 | Inactive equivalence: with no syndication activity the default game keeps data `2026-06-30-ba8e91da0b`, Consumer checkpoints ($83,967.34 quarter to month 36, $418,219.50 month-45 release, $9,100,942.66 NI, $383,329,667.81 assets, $37,600,942.66 CET1), trailing NI $3,420,425.50 and the severe plan gap $23,097,682.30. Ordered 24/120 hashes e43cf81c3f408aa1 / 16f33bb978fb6977 hold, or any change is explained leaf by leaf (removing new zero leaves restores both) and re-pinned once with a dated comment |
| I3 | All inherited `pnpm sim:run` business examples (34 through Stage 24, plus `--customer-derivatives-example` and `--customer-derivatives-corrections`) byte for byte, or differences limited to explained empty rows |
| I4 | No change to specs' requirements, existing tests, snapshots, pins, budgets, discovery, assertions, coverage or timeouts to obtain a pass. A save-version assertion that names the old version is the one expected edit (W9), listed in the handoff |
| I5 | No `Math.random`, `Date.now`, `Math.pow/exp/log`, `**` in `packages/sim/src`; config not constants; no bank names in config; screens import only types from `@denovo/sim`; root site untouched; no raw data, no hand-edited shipped data |
| I6 | Phase 10 transaction boundary (no marketplace deals closed), Stage 27 owns AI counterparties, bids and both-book settlement (4.9.7): Stage 26 may keep synthetic counterparties and must not pre-empt 27; Phase 11–12 deferrals kept |
| I7 | Reserved for the owner: CLAUDE §2.9, W6 exceptions, entity-loss pooling (9.P1f), material policy, extensive rework. Stop and report, do not decide |

## D. Records (builder, single-unit stage)

| ID | Requirement |
|---|---|
| D1 | `docs/spec/STATUS.md`: compact Phase 9 run table (stages 26–36: state, commit, CI) and an **Open items** subsection, first added with this stage; existing history and owner obligations preserved; this run's authorization and its scope recorded in the Stage 26 handoff; CI marked PENDING until the coordinator's receipt |
| D2 | One W7 entry of about 80 lines or fewer in 24 §7: built, deviations, decisions, one table of measurements |
| D3 | OWNER_DECISIONS defaults from 9.26.1: decided, other course, location, taken by default |
| D4 | `denovo/README.md`: reproducible commands and detailed evidence |
| D5 | Handoff note to the coordinator: scope, interfaces, decisions, assumptions, tests, results, shortcuts, limitations, next dependencies; READY, CHECKPOINT or BLOCKED |

## E. Coordinator gates (after whole-stage PASS)

W13 three alternating baseline/candidate runs of `pnpm sim:run --months 120 --budgets --strict`;
one `VITEST_MAX_WORKERS=2 pnpm verify`; `.verify/summary.json`, every step log, both backtests,
eight calibration layers, nine portable requirements, ordered checkpoints; fresh Vitest and Playwright
discovery and `node tools/partitions.ts --local` with one pass per case;
`pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints`;
one commit `Phase 9, Stage 26: Syndications`; atomic publish; one dispatch of `denovo-checks.yml` on
`phase-9`; six jobs and exactly-once consolidation. W8: at most six supplied-data games in the stage.

## F. Due open items at Stage 26

1. 4.10.1 and 9.P1d: the rule for buying parts of other banks' loans — due now (R8, R9).
2. Run authorization of 21 December 2026 recorded in the first stage's handoff (D1).
3. STATUS Phase 9 table and Open items subsection (D1).
4. Carried, not due here: 4.9.7 other banks selling and buying (Stage 27); 9.25.3 swap registration
   source check (owner); 463 fiduciary filings $328,276,000 (owner machine); both five-bank fee
   concentrations 82.94% / 83.032% (Stage 34); W12 Edge references, accelerated Chrome and forecast
   investigation (Phase 12, 8.15.11); strict-forecast timing history and the Batch A 20 s CI timeout
   risk (retain, no timeout change); FDIC/SBA and paired source checks incl. 6.7.1 (owner).
5. Standing retest: the four Phase 8 corrections (certificate dates through parent splits, duplicate
   live specials, shared growth room, split-adjusted consensus precision) stay green in the chain.
