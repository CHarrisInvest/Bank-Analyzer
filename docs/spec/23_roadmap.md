# 23 — Build Roadmap (phases and acceptance criteria)

Each phase ends with a playable build, passing tests, and updated docs. Do not start a phase
until the previous phase's acceptance criteria pass. Estimates are relative sizes (S/M/L/XL).

## Phase 0 — Foundations and data pipeline (L)

Scope: monorepo scaffold, CI (lint, typecheck, test), config + zod infrastructure, data pipeline
for geography (TopoJSON with insets, adjacency, centroids), SOD ingest, CT/territory remaps,
fake-name join, internal IDs, county features, deposit TAM reallocation, credit union
allocation, call report/Y-9C extraction to seeds, macro history and initial state, validation
reports, shipped asset manifest.

Acceptance:
- `pnpm data:build` completes from `data/raw/` with no network access; build gates pass
  (`02_data_pipeline.md` §8).
- Validation report shows deposit conservation, adjusted-TAM outlier checks, and the 25
  largest reallocations for review.
- No real institution names in shipped assets (automated scan).
- Asset sizes within budget.

## Phase 1 — Engine core and a single bank (L)

Scope: RNG streams, calendar, ledger and CoA (subset), player bank with core deposit products
(checking, savings, MMDA, CDs) and core loan products (one consumer, one commercial, one
mortgage), securities (Treasuries/agency), accrual, simple opex, tax (federal + state),
capital (leverage/CBLR + basic RWA), statements, month loop, save/load, minimal UI shell (rail,
top bar with Continue, Home basic, Bank statements), new-game flow (county pick via list,
charter, model, capital).

Also in this phase: design tokens, table component, and the seal generator (so every later
screen is built on the real design system), the `ControlMode` plumbing and month change list
(`26_automation_and_delegation.md` §10), auto-advance with stop conditions, and a **scale
benchmark**: 4,300 synthetic banks through the Phase 1 loop to prove the month budget before
anything depends on it.

Acceptance: 120-month headless run with fixed decisions passes all invariants; golden hash
stable; save/load round-trip identical; month resolution < 100 ms for one bank; synthetic
4,300-bank month < 1.0 s.

## Phase 2 — Macro, outlook, and forecasting (M)

Scope: full national model (regimes, Fed, curve, spreads, assets), shocks, regional factor
model, disasters (probabilities only), consensus survey, Economy screens, forecast worker with
scenarios, impact previews wired to controls built so far.

Acceptance: macro moments within calibration bands over 30 seeds × 40 years; consensus lags
turning points; impact previews < 300 ms; forecast of the player bank in expectation mode matches
the realized path within tolerance when the macro follows the consensus path (test harness).

## Phase 3 — Markets, AI banks, credit unions (XL)

Scope: TAM dynamics for deposits and core loans, competition clearing, AI banks initialized from
seeds with continuation policies (monthly tactical), branches, credit unions (minimal), non-bank
shares, Markets map (deck.gl) and list, market share reports, Industry competitors list, peer
group.

Also: Policy and Delegated modes for deposit and loan pricing (they reuse the AI policies built
here), delegation digest.

Acceptance: full-industry month < 1.5 s; shares sum to 1 everywhere; AI backtest
(`22_calibration_and_validation.md` §3) passes; map interactions at 60 fps; player can open
branches and LPOs; market share responds sensibly to price and presence.

## Phase 4 — Lending and credit depth (L)

Scope: full loan catalog, credit tiers, pricing/standards dials, advanced term sheet, tier
allocation, funnel and capacity, cohorts/vintages, PD/LGD/EAD with macro and regional factors,
delinquency migration, charge-off rules, CECL with Q-factors and unfunded reserve, OREO and
workouts, material loan review, HFS/loan sales, participations, government-guaranteed lending,
indirect programs.

Acceptance: credit calibration within targets; vintage curves plausible; growth produces day-1
provision; severe scenario NCO peaks within historical ranges; lending screens complete with
guidance and previews.

## Phase 5 — Deposits, liquidity, ALM (L)

Scope: segment model, pricing controls, beta emergence, mix shift, insured/uninsured,
reciprocal/brokered/listing/public funds, fees, interchange (Durbin), wholesale funding (FHLB,
discount window, repo, fed funds), contingency waterfall, runs and contagion, securities depth
(MBS prepay, munis, HTM tainting), AOCI and all-in capital, gap/NII/EVE, hedges.

Acceptance: beta backtest within tolerance; runs reproduce a 2023-style failure archetype in a
stress test; IRR reports tie to forecasts; treasury screens complete.

## Phase 6 — Regulation (L)

Scope: full RWA, PCA, buffers, CBLR rules, de novo period, CAMELS and exams, enforcement, FDIC
assessments (small/large/new), thresholds and step costs, applications, CRA, compliance
programs, failure and resolution, interstate rules.

Acceptance: regulatory calculations unit-tested against hand examples; exam outcomes respond
to inputs plausibly; failures occur endogenously at calibrated rates; Risk screens complete.

## Phase 7 — Customers, marketing, operations (M)

Scope: customer counts/holdings, cross-sell, satisfaction, fees & features, ATM reimbursement,
marketing channels with auctions, brand stocks, simple/advanced marketing UI, staffing
templates and lags, back office/outsourcing, technology tiers and upgrades, facilities/HQ,
branch planner and branch P&L, operational losses.

Acceptance: marketing response saturates and congests; CAC/LTV shown; satisfaction dynamics
match spec; branch break-even outputs plausible; efficiency ratios by size near peer medians.

## Phase 7.5 — Stabilization and financial integrity

Authorized 2026-12-13 (P75.P1). See [the ten-stage plan in §7](24_design_decisions_and_realism_notes.md#2026-12-13--phase-75-plan--stabilization-and-financial-integrity)
for dependencies and tests. Close C1–C2, reconcile reporting and tax before assessing deposits,
profitability and credit, then check performance, interface and acceptance. Keep the existing
calibrations, invariants and strict acceptance budgets. Report open findings before Phase 8.

The owner authorized Maintenance A between stages 1 and 2 to speed verification (P75.MA).
It is separate from the ten stages. Stage 8 adds the remaining M7 work on repeatable
shipped-data checks (22 §6.1). See the [performance evidence](phase_75_stage_8.md)
for M1–M5 and M7. Stage 9 covers M6 and the interface review. The
[Stage 10 handoff](phase_75_stage_10.md) records strict acceptance results,
the full stability panel and outstanding reference checks. The subsequent
[financial closeout](phase_75_financial_closeout.md) updates taxation and the
reference deadlines under P75.10.17–22. See STATUS before starting another phase.

Planning estimates only, to be broken down when each phase begins (87–114 stages including
7.5). Phase 8 takes 12–15, 9A 12–16, 9B 15–20, 10 takes 12–15, 11 and 12 each take 10–14,
and 13 takes 6–10.

## Phase 8 — Corporate structure and capital markets (L)

See the [Phase 8 plan](24_design_decisions_and_realism_notes.md#2026-12-15--phase-8-plan--corporate-structure-and-capital-markets).
Stage 1 establishes the H4 contract in 03 §2.1, 06 §4.1, 10 §4.4 and 17 §7.
The owner confirmed the fifteen stages on 16 December 2026. Stage 2 adds
optional organization under 06 §4.2 and 10 §7.1. Stage 3 adds the group
close, separate returns and historical reporting (06 §4.3, 17 §8, 20 §2.3).

Stages 4–7 provide supervision, governance, distributions and issuer
ratings. Stage 8 adds the private financing and issuer exposure
contracts (15 §6.1, 09 §2). Stage 9 provides valuation (15 §8) and
Stage 10 adds private common, ownership changes and loss limits (15 §§1–3,
17 §4). Stage 11 opens public access. Stage 12 provides trading, research
and meetings (15 §§8 and 10, 18 §6). Stage 13 supplies capital management
and planning (15 §§2–3 and 9) and AI placements outside replay (14 §4).
Stage 14 connects the eight Corporate tabs, Plan, Reports and affected
decision screens (19, 26). The [Stage 15 record](phase_8_acceptance.md)
supports conditional software acceptance. Under 8.15.11 the outstanding
reference checks move to Phase 12. The Phase 8 criteria below are met
for progression to Phase 9. Reference acceptance remains unverified.
Preserve the confirmed stage sequence and separate authorization for each stage.

Dependency H4 (27–28). Resolve bank and parent transaction timing against closing, capital
and failure checks first. Prove separate books, cash constraints and eliminations before markets.

Scope: BHC formation, FHC election, multi-entity ledger and consolidation, parent-only
statements, double leverage, dividends (bank → parent → shareholders), equity actions, listings,
SEC registration costs, preferred and sub debt, ratings, valuation and stock price, analysts and
guidance, indices, board sentiment and approvals.

Acceptance: consolidation invariants; capital instruments counted correctly; stock reacts to
earnings surprises and dividend changes as specified; board can block actions; Corporate
screens complete.

## Phase 9 — Business lines (XL, two batches)

Batch A: mortgage banking and servicing (MSR), SBA desk and guaranteed-portion sales, treasury
management modules, cards (agent and own), trust department, wealth (networking → RIA),
brokerage add-on tree, insurance agency (by entity rules), equipment leasing.
Batch B: broker-dealer sub, warehouse lending, ABL/NDFI, BaaS sponsor, merchant acquiring
(three tiers), securitization, customer derivatives, syndications, capital markets/advisory,
insurance underwriting (FHC), CDC/LIHTC, title, data processing.

Acceptance: each business has config, engine, P&L, KPIs, add-ons, recommendation notes,
launch modes, and exit paths; break-even curves match spec ranges.

See the [Phase 9 assessment](phase_9_acceptance.md) for what holds and what does not.

## Phase 10 — M&A (L)

Scope: marketplace, listings with hidden risks, deal stages and costs, pro forma tools,
approvals model with HHI, purchase accounting (PCD/non-PCD, CDI, goodwill, DTAs), integration
choices and outcomes, divestitures, AI M&A matching, player as seller/target, FDIC failed-bank
invitations and bidding.

Acceptance: purchase accounting ties; consolidation rates near targets; failed-bank auctions
resolve least-cost; integration outcomes vary with budget; Deals screens complete.

**Its last step is to clear its branches** (the owner, 29 December 2026, 9.36.58): the phase's working branches are archived and
then deleted, as [Running a phase](RUNNING_A_PHASE.md#closing-a-phase-the-branches) says. The plan of Phase 10 carries it.

## Phase 11 — Events, reports, end states (M)

Scope: full event catalog, inbox/log polish, quarterly/annual reports,
NI/EPS walks, forecast vs actual, FTP profitability views, history, legacy summary and end
states, practice mode; remaining QoL from `26_automation_and_delegation.md` (standing orders,
advisors, command palette, watchlists, notes, templates, budget wizard, delegation scorecard).
From Phase 4 on, each phase delivers Policy and Delegated modes for the areas it adds.

Acceptance: every major mechanic produces log entries; reports tie to ledger; end states reachable
in scripted tests.

## Phase 12 — Calibration, performance, polish, QA (L)

Scope: calibration pass across all layers, balancing with scripted strategies, performance
profiling and optimization, visual polish to `19_ui_ux_spec.md`, accessibility audit, visual
regression suite, save migration tests, release candidate.

**Reference acceptance (8.15.11).** Before release-candidate sign-off
and before launch, complete both [owner-machine checks](STATUS.md#owed-on-the-owners-machine)
on the current build. Reconcile and review the accumulated Windows Edge
references under W12, run comparison-enabled tests and both production
tours. Verify all 01 §8 browser budgets on the accelerated Chrome laptop
and investigate forecast variability with isolated W13 comparisons.
Retain actual evidence, correct attributable defects and repeat affected
checks. The deferral leaves ordinary screen reviews, W13 comparisons and
strict phase acceptance budgets in force throughout development.

Acceptance: all calibration targets pass; budgets met; WCAG AA audit passes; no dominant
strategy across seeds; delegation acceptance checks (`26_automation_and_delegation.md` §11); zero known invariant failures in 1,000 simulated years.

## Phase 13 — Mobile (later)

Responsive layouts, touch interactions, mobile asset LODs, performance on mid-range phones.
