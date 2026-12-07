# Where the build stands

The one page a new session reads to pick the work up. It is updated in every stage's commit
(`CLAUDE.md` §8). The record of what was built and why is
`24_design_decisions_and_realism_notes.md` §7; the order of phases is `23_roadmap.md`.

**As of 2026-12-07, stages 1 to 10 of Phase 4 are done and merged into `de-novo`** (pull
request #361, merge `e67c8aed`; the checks on GitHub passed). Nothing waits on the owner.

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
| 4 Lending and credit depth | **Stages 1 to 10 of 11 done** |

Phase 4 follows the plan in the log, "Phase 4 plan" (2026-12-06), as the owner approved it
("Owner's decisions on the Phase 4 plan"). Each stage has its own log entry.

| Stage | What | Commit |
|---|---|---|
| 1 | Rates and repricing; the backtest | `1e7cf94e`, `7f9e43c4` |
| 2 | The loan catalog and the chart of accounts | `729f1054` |
| 3 | The credit model | `2513bf1d` |
| 4 | Delinquency, charge-offs, recoveries and the allowance | `b6306478` |
| 5 | The funnel; prepayment, commitments and the loan markets' drivers | `23ffdd85`, `a2ea36c5` |
| 6 | The other banks on the credit model | `c404170e` |
| 7 | Material loans: the large loans kept one by one | `46c685c8` |
| 8 | Foreclosure, other real estate owned and workouts | `1d5d4f93` (pull request #359) |
| 9 | Sales, guarantees, programs and participations | `2dc86bb3` (pull request #361) |
| 10 | Policy and Delegated modes for lending and credit | `4d9d6c8a` (pull request #361) |

Stage 10 as last verified (cloud session on Linux, the committed data, `pnpm verify`, 8 of 8
steps): 1,059 unit tests; the backtest meets its rule; a severe recession costs 2.93% of
loans a year at the worst; every credit product in its band; a ten-year game holds every
invariant at 184 ms a month on that machine (the commit before it ran at the same pace
there; the owner's machine measured 118 ms at stage 7); 25 browser tests, with screenshots
not compared (see what is owed). The checks on GitHub passed for the commit. Saves are
version 25. Data version `2026-06-30-ba8e91da0b`, unchanged: the
stage changed nothing in the data pipeline.

## Next

**Phase 4 stage 11: acceptance against `23_roadmap.md` Phase 4**, in a fresh session, when
the owner says so. **Then a cleanup stage** with no new feature, before Phase 5 (the owner,
2026-12-07, `OWNER_DECISIONS.md` W10; its scope is in the log, "How the work is run: seven
changes", item 6). After that, each later phase starts with a plan entry in the log and the
owner's decisions on it, as Phases 3 and 4 did; a plan names its screens stage.

### Stage 11, for the session that starts it

- **Before it starts.** The session is on `de-novo` (the design log ends with "How the work
  is run: seven changes to make stages cheaper"). Nothing waits on the owner. Acceptance is
  where Phase 4's judgment figures are tuned (`CLAUDE.md` §8.3).
- **Scope, by the plan** (the log, "Phase 4 plan", item 11 and "How the roadmap's criteria
  will be judged"): the acceptance record for Phase 4, with events and log entries for what
  the phase produces, and an automated check of forecast and preview latency. The criteria:
  credit calibration within targets; vintage curves plausible; growth produces a day-one
  provision; a severe scenario's peak charge-offs by product inside the ranges of appendix B
  §2; the Lending screens complete with guidance and previews, by keyboard, in both themes;
  and the budgets (a month of the industry under 1.5 s, a ten-year save under 40 MB, a
  24-month forecast under 150 ms, a preview under 300 ms).
- **What earlier stages left for acceptance:**
  - Stage 8 (`OWNER_DECISIONS.md` 4.8.5): compare nonperforming assets and property held with
    the record, and review the judgment figures of `credit/workouts.json`.
  - Stage 9 (4.9.1, 4.9.5, 4.9.8): compare the size of partner programs and participations
    with banks of the record; review the judgment figures of `credit/sales.json` and
    `credit/programs.json`; consider giving every loan product only its own share of its
    market.
  - Stage 10 (`OWNER_DECISIONS.md` 4.10.4, 4.10.5): compare loans on modified terms with the
    record now that programs cost staff time and keep some borrowers behind; review the house
    figures of `player/policies.json`;
    and the delegation checks of `26` §11 as far as Phase 4 can judge them (a bank left to
    its department heads survives ten years across seeds; switching modes never changes a
    setting without an entry in the change list).
- **Can a cloud session finish it?** Acceptance reads the committed data and runs the checks
  that exist; it adds no pipeline work. Screenshots stay owed either way.
- **Left for later phases:**
  - Phase 5: hedging the mortgages held for sale; what the mortgage rule and the floor on
    return buy in rate risk. Phase 6: capital rules and examiners on third-party lending,
    concentrations and approvals, an approval lost (`OWNER_DECISIONS.md` 4.9.1, 4.9.6); the
    limit on how long property may be held (4.8.4); concentration caps as a lending policy.
    Phase 7: what making a mortgage costs in staff, and the commission on one sold (4.9.2).
    Phase 9: servicing kept, sales of guaranteed parts, securitization, desks; **the other
    banks selling and buying loans** (4.9.7); a rule for buying parts of loans (4.10.1).
    Phase 11: standing orders, advisors' suggestions and the delegation scorecard (`26` §3,
    §5, §7).

## Waiting on the owner

No decision. The owner approved every decision of stages 6 to 9 as recommended on
2026-12-06 and of stage 10 on 2026-12-07, and asked that the other banks later sell and buy
loans too (`OWNER_DECISIONS.md` 4.9.7). All decisions made so far, with the other course for
each and where it lives, are kept in `OWNER_DECISIONS.md` so that any of them can be
reconsidered.

Two checks are the owner's to make when convenient, and hold nothing up. Whether eight
states are marked with the foreclosure process lenders mostly use in
`denovo/packages/config/data/regulation/states.json` (`OWNER_DECISIONS.md` 4.8.6): HI, OK, NM
and SD are marked judicial; DC, MA, MD and NE non-judicial. And the SBA's figures in
`denovo/packages/config/data/credit/programs.json` under `guarantees` (4.9.3): the
upfront fee by size of loan, the yearly fee and the most a loan may charge over prime. A
correction changes that file alone.

A stage takes its decisions as it recommends and records them in `OWNER_DECISIONS.md` in its
own commit (`CLAUDE.md` §8.8). Only what must have the owner's own answer is listed here: a
phase plan's decisions, what `CLAUDE.md` §2.9 names, and a choice a stage could not recommend
on.

## Owed on the owner's machine

A cloud session has the built data and runs every check of a stage. It cannot rebuild the
data (the raw files are not committed) and cannot regenerate the committed screenshots, which
are taken with Edge on Windows (`CLAUDE.md` §9). Whatever a session leaves undone for those
reasons, or because a step could not run, is listed here until it is done.

- **Regenerate screenshots** (stages 8, 9 and 10): delete the files in
  `denovo/apps/web/e2e/snapshots/` and run `pnpm --filter @denovo/web e2e:update`, then look
  at the new images. New, both themes: `lending-workouts` (stage 8); `lending-sales`,
  `lending-programs`, `lending-programs-offers`, `lending-participations`,
  `lending-participations-offers` (stage 9). Changed: Products (what an approval or a
  purchase stands in the way of), Material loans (the program a restructuring uses; the
  bank's share and selling part of a loan), Credit quality (its text), the balance sheet and
  income statement if they show the new lines, and every screen under Lending, whose row of
  tabs gained "Workouts and OREO", "Loan sales", "Programs" and "Participations". Stage 10
  changed Pricing and standards (the risk appetite and the floor on return), Tier allocation,
  Credit quality, Material loans, Workouts and OREO and Loan sales (each has the control for
  who decides, and a policy), Participations (two set-all controls) and Delegation (eight
  areas). The walkthroughs behind `lending-credit-quality` and `lending-workouts` now show a
  policy being chosen.

## Starting a session

- On the owner's machine: check out `de-novo` and run `pnpm install` in `denovo/`. Run
  whatever is listed as owed above before anything else.
- In a cloud session (claude.ai/code or the mobile app): choose the repository and the
  `de-novo` branch. The session prepares itself and says what it can check (`CLAUDE.md` §9).
- Then say which stage to start. The session reads `CLAUDE.md`, this page, the stage's lines
  in the plan and the spec sections they name.
