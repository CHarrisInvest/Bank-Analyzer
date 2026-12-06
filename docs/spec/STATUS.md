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

Approved so far: the Phase 4 plan; the decisions of stages 1 to 5 (recorded in the log).
Not yet put to the owner or answered, each described in its stage's log entry:

**Stage 6**
1. A bank's own credit record drifts toward its peer group's at 0.35 a year from above and
   0.1 from below, slower than the four to eight quarters the spec gives.
2. Each book of the other banks loses by one stand-in product of the catalog.
3. The record is applied additively around the conditions at the start (a deviation from the
   plan's "times the bank's own record"), which is what brought mortgages in a severe
   recession to 1.75 times appendix B's figure, inside the band.
4. Past-due stages start at the steady state for the bank's own loss rate plus its reported
   excess (a deviation from the plan).
5. The other banks' allowance looks through 0.25 of the model's outlook, set against the
   backtest.
6. The judgment figures in `denovo/packages/config/data/industry/books.json`.

**Stage 7**
1. A paying loan kept one by one is repaid in proportion with its cohort, not paid off whole
   on a day of its own (a deviation).
2. A forecast or preview keeps no single loans: it is the expected path.
3. Concentration by a borrower's line of business is shown and does nothing yet; proposed
   with examinations in Phase 6.
4. The ten points more of lending limit for readily marketable collateral are not built.
5. The judgment figures in `denovo/packages/config/data/credit/material.json`.

None of these blocks stage 8.

## Owed on the owner's machine

Work done in a cloud session cannot run the checks that need the real data
(`CLAUDE.md` §9). Whatever such a session leaves unchecked is listed here until it is run.

- Nothing owed.

## Starting a session

- On the owner's machine: check out `de-novo`, `pnpm install` in `denovo/`, and the built
  data is already there (`pnpm data:build` and `pnpm data:backtest` rebuild it).
- In a cloud session (claude.ai/code or the mobile app): choose the repository and the
  `de-novo` branch. The session prepares itself and says what it can check (`CLAUDE.md` §9).
- Then say which stage to start. The session reads `CLAUDE.md`, this page, the stage's lines
  in the plan and the spec sections they name.
