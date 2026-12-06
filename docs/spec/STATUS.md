# Where the build stands

The one page a new session reads to pick the work up. It is updated in every stage's commit
(`CLAUDE.md` §8). The record of what was built and why is
`24_design_decisions_and_realism_notes.md` §7; the order of phases is `23_roadmap.md`.

**As of 2026-12-06, commit `46c685c8` on branch `de-novo`.**

## Done

| Phase | State |
|---|---|
| 0 Foundations and data pipeline | Complete |
| 1 Engine core and a single bank | Complete |
| 2 Macro, outlook and forecasting | Complete (acceptance record in the log) |
| 3 Markets, AI banks, credit unions | Complete (acceptance record in the log; the backtest of the other banks passes since Phase 4 stage 1) |
| 4 Lending and credit depth | **Stages 1 to 7 of 11 done** |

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

Stage 7 as last verified (owner's machine, real data, `pnpm verify`, 8 of 8 steps): 948 unit
tests; the backtest meets its rule; a severe recession costs 2.93% of loans a year at the
worst; every credit product in its band; a ten-year game holds every invariant at 118 ms a
month; 20 browser tests. The checks on GitHub passed for the commit. Saves are version 22.
Data version `2026-06-30-ba8e91da0b`.

## Next

**Phase 4 stage 8: foreclosure, other real estate owned and workouts.** Begin it when the
owner says so, not before. Then stage 9 (sales, guarantees, programs and participations),
stage 10 (Policy and Delegated modes for what the phase adds), stage 11 (acceptance against
`23_roadmap.md` Phase 4). After Phase 4, each later phase starts with a plan entry in the log
and the owner's decisions on it, as Phases 3 and 4 did.

What earlier stages left for stage 8, by their log entries: the liquidation of a defaulted
loan over a fixed number of months is a stand-in that foreclosure by state replaces; appraisal
thresholds; modifications and workout policy beyond the simple restructuring of stage 7.

## Waiting on the owner

Nothing. The owner approved every decision of stages 6 and 7 as recommended on 2026-12-06.
All decisions made so far, with the other course for each and where it lives, are kept in
`OWNER_DECISIONS.md` so that any of them can be reconsidered.

When a stage ends with decisions for the owner, list them here until they are answered; then
move them to `OWNER_DECISIONS.md` and the design log (`CLAUDE.md` §8.8).

## Owed on the owner's machine

A cloud session has the built data and runs every check of a stage. It cannot rebuild the
data (the raw files are not committed) and cannot regenerate the committed screenshots, which
are taken with Edge on Windows (`CLAUDE.md` §9). Whatever a session leaves undone for those
reasons, or because a step could not run, is listed here until it is done.

- Nothing owed.

## Starting a session

- On the owner's machine: check out `de-novo` and run `pnpm install` in `denovo/`. Run
  whatever is listed as owed above before anything else.
- In a cloud session (claude.ai/code or the mobile app): choose the repository and the
  `de-novo` branch. The session prepares itself and says what it can check (`CLAUDE.md` §9).
- Then say which stage to start. The session reads `CLAUDE.md`, this page, the stage's lines
  in the plan and the spec sections they name.
