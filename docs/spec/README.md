# De Novo — Game Design & Technical Specification

**Version:** 1.0 (spec) · **Prepared:** December 2026 · **Game start date:** July 1, 2026 (data as of June 30, 2026)

De Novo is a turn-based, browser-based banking simulation. The player charters a brand-new
("de novo") U.S. bank in a county of their choosing and runs it month by month inside a living
economy populated by every FDIC-insured bank and BHC in the country (under fictional names),
credit unions as lighter-weight competitors, and non-bank competitors. The bank can stay a
single-branch community bank forever, or grow through branches, new products, a holding company,
financial-holding-company powers, acquisitions, failed-bank purchases, and public listings.

Realism is the design pillar. Fun comes from the breadth of legitimate strategies inside a
realistic economy that evolves through cycles of varying severity.

---

## How to use this pack with Claude Code

Start with [STATUS.md](STATUS.md) for the current build, next work and requests for the owner.
[OWNER_DECISIONS.md](OWNER_DECISIONS.md) records decisions already taken. How a phase is run with several
sessions and GitHub is in [RUNNING_A_PHASE.md](RUNNING_A_PHASE.md). For the authorized stabilization
work before Phase 8, read [the development assessment](27_development_assessment.md) together with
[its independent validation](28_assessment_validation.md). See [Phase 7.5 in the roadmap](23_roadmap.md#phase-75--stabilization-and-financial-integrity) for the plan.
For the comparison with Stage 7 and browser profiling, see the [Stage 8 measurements](phase_75_stage_8.md).
Use the [Stage 10 acceptance record](phase_75_stage_10.md) for the disposition of each finding,
the 30-seed stability exercise, strict checks and remaining reference work.
Read the [independent validation](phase_75_independent_validation.md) with the
[financial integrity closeout](phase_75_financial_closeout.md) for the
tax and deposit findings and reconciliation. See the [Phase 8 assessment](phase_8_acceptance.md)
and [current schedule](STATUS.md#owed-on-the-owners-machine) for verification
and the revised reference deadlines under 8.15.11. The latest record is the
[Phase 9 assessment](phase_9_acceptance.md).

1. Unzip the pack at the root of an empty repo. It already has the repo layout: `CLAUDE.md` at
   the root, this spec under `docs/spec/`, and empty `data/raw/` folders for the data files.
2. Put the raw data files listed in `REQUIRED_DATA_FILES.md` into the matching `data/raw/`
   folders (they are gitignored).
3. Start Claude Code in the repo; it reads `CLAUDE.md` automatically.
4. Build phase by phase following `23_roadmap.md`. Each phase has acceptance criteria; do not
   start a phase until the prior phase's criteria pass.

## Reading order

| # | File | What it covers |
|---|------|----------------|
| — | `CLAUDE.md` | Build rules, conventions, invariants, definition of done |
| 00 | `00_vision_and_pillars.md` | Game concept, pillars, player fantasy, scope boundaries |
| 01 | `01_architecture.md` | Tech stack, repo layout, engine design, determinism, saves, performance |
| 02 | `02_data_pipeline.md` | Raw data → game assets, ID crosswalks, fake names, deposit TAM reallocation |
| 03 | `03_time_and_turn_loop.md` | Monthly tick order, quarterly/annual cadence, forecast engine |
| 04 | `04_macro_economy.md` | National + regional economy, Fed, yield curve, cycles, disasters, outlook |
| 05 | `05_markets_and_geography.md` | County/MSA/state markets, TAM by product, competition clearing, proximity |
| 06 | `06_entities_accounting_reporting.md` | Org structure, ledger, chart of accounts, call report / Y-9C mapping |
| 07 | `07_lending_and_credit.md` | Loan products, credit tiers, pricing/standards, vintages, CECL, workouts |
| 08 | `08_deposits_funding_liquidity.md` | Deposit products, betas, runs, wholesale funding, liquidity waterfall |
| 09 | `09_securities_alm_irr.md` | Securities, AOCI, repricing gap, NII/EVE, hedging |
| 10 | `10_capital_and_regulation.md` | Capital, PCA, CBLR, exams/CAMELS, FDIC assessments, thresholds, failure |
| 11 | `11_customers_satisfaction_marketing.md` | Customers, satisfaction, fees, marketing funnel and channels |
| 12 | `12_business_lines.md` | Every product/business/service: unlocks, startup, drivers, add-ons |
| 13 | `13_costs_staffing_operations.md` | Staffing, comp, tech, back office, facilities, branch economics |
| 14 | `14_ai_banks_and_competition.md` | AI bank seeding, goals, decision policies, credit unions, entrants |
| 15 | `15_corporate_finance_valuation.md` | Equity/debt/preferred, listings, valuation, analysts, ratings, dividends |
| 16 | `16_mergers_and_acquisitions.md` | Marketplace, deal stages, purchase accounting, integration, FDIC deals |
| 17 | `17_tax.md` | Federal/state tax, NOLs, DTAs, tax-exempt income, Section 382 |
| 18 | `18_events_board_inbox_log.md` | Event engine, inbox, log, board, disasters |
| 19 | `19_ui_ux_spec.md` | Navigation, screens, map, tables, design language, mobile |
| 20 | `20_reports_metrics_analytics.md` | Statements, quarterly/annual reports, walks, FTP profitability, peers |
| 21 | `21_new_game_and_onboarding.md` | New-game flow, de novo setup, first months, guidance |
| 22 | `22_calibration_and_validation.md` | Targets, backtests, invariants, test suites |
| 23 | `23_roadmap.md` | Phased build plan with acceptance criteria |
| 24 | `24_design_decisions_and_realism_notes.md` | Decisions made, corrections to the original notes, open items |
| 25 | `25_glossary.md` | Terms and abbreviations |
| 26 | `26_automation_and_delegation.md` | Manual / policy / delegated control modes, standing orders, auto-advance, advisors, QoL tools |
| 27 | [27_development_assessment.md](27_development_assessment.md) | Phase 7 architecture, critical defects, financial consistency, remaining features, testing and polish |
| 28 | [28_assessment_validation.md](28_assessment_validation.md) | Independent reproductions, corrections, run baselines and the forecast timing caveat |
| A | `appendix_A_config_schemas.md` | Config file layout and schema sketches |
| B | `appendix_B_parameter_tables.md` | Starting parameter values (to be calibrated) |
| — | `REQUIRED_DATA_FILES.md` | Every raw file to supply, where it comes from, where it goes |
| — | `source_notes/` | The designer's original notes (intent and defaults; the spec governs on conflict) |

## Key facts this spec was built against (as of game start)

| Item | Value used | Notes |
|------|-----------|-------|
| FDIC-insured institutions in SOD 2026 | 4,249 institutions, 75,859 offices, $19.05T domestic deposits | From the supplied SOD file |
| Distinct HC RSSD IDs in SOD | 3,348 | Banks without an HC: 682 |
| Counties with a bank office | 3,197 county codes (2 legacy CT codes, 7 freely-associated-state/territory codes not in the shapefile) | See `02_data_pipeline.md` §2.4 |
| MSAs with a bank office | 393 (2023 OMB delineations) | `MSABR` in SOD |
| Credit unions | ~4,200 federally insured; $2.13T shares & deposits (Q2 2026) | NCUA |
| Industry NIM / ROA (Q2 2026) | 3.32% / 1.37%; community bank NIM 3.81% | FDIC QBP |
| Problem banks (Q2 2026) | 47 | FDIC QBP |
| Community bank leverage ratio | > 8% (effective July 1, 2026), 4-quarter grace, 7% floor | Final rule April 2026 |
| Debit interchange | Covered issuers 21¢ + 5 bps + 1¢ fraud adj.; exempt issuers average ≈ $0.52 | Reg II as in force July 1, 2026 (fixed for the campaign) |
| FDIC assessments | Established small banks 2.5–32 bps total base; newly insured 9/14/21/32 bps by risk category | Schedule in force July 1, 2026 (fixed for the campaign) |

The `24_design_decisions_and_realism_notes.md` file records every place where this spec departs
from, corrects, or simplifies the original design notes. Rules are frozen as of July 1, 2026.
