# Where the build stands

The one page a new session reads to pick the work up. It is updated in every stage's commit
(`CLAUDE.md` §8). The record of what was built and why is
`24_design_decisions_and_realism_notes.md` §7; the order of phases is `23_roadmap.md`.

**As of 2026-12-06, stage 8's commit, made in a cloud session on branch
`claude/affectionate-lamport-4cjrb9` and waiting in a pull request into `de-novo`** (the
commit before it is `afcb4bb` on `de-novo`). Do not start another session branch before that
pull request is merged (`CLAUDE.md` §9.6).

## Done

| Phase | State |
|---|---|
| 0 Foundations and data pipeline | Complete |
| 1 Engine core and a single bank | Complete |
| 2 Macro, outlook and forecasting | Complete (acceptance record in the log) |
| 3 Markets, AI banks, credit unions | Complete (acceptance record in the log; the backtest of the other banks passes since Phase 4 stage 1) |
| 4 Lending and credit depth | **Stages 1 to 8 of 11 done** |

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
| 8 | Foreclosure, other real estate owned and workouts | the pull request from `claude/affectionate-lamport-4cjrb9` |

Stage 8 as last verified (cloud session on Linux, the committed data, `pnpm verify`, 8 of 8
steps): 981 unit tests; the backtest meets its rule; a severe recession costs 2.93% of loans
a year at the worst; every credit product in its band; a ten-year game holds every invariant
at 192 ms a month on that machine (the commit before it ran at the same pace there; the
owner's machine measured 118 ms at stage 7); 21 browser tests, with screenshots not compared
(see what is owed). Saves are version 23. Data version `2026-06-30-ba8e91da0b`, unchanged:
the stage changed nothing in the data pipeline.

## Next

**Phase 4 stage 9: sales, guarantees, programs and participations.** Begin it when the owner
says so, not before. Then stage 10 (Policy and Delegated modes for what the phase adds),
stage 11 (acceptance against `23_roadmap.md` Phase 4). After Phase 4, each later phase starts
with a plan entry in the log and the owner's decisions on it, as Phases 3 and 4 did.

What earlier stages left for stage 9, by their log entries: sales of pools of nonperforming
loans (stage 8); the SBA's table of decision 4.P6, first needed there. For stage 10: the
modification program and the way of disposing of property in Policy and Delegated modes, and
what a generous program costs (stage 8's first decision below).

## Waiting on the owner

The decisions stage 8 leaves, each with a recommendation (the log's entry for the stage has
the figures). The decisions of stages 6 and 7 were approved as recommended on 2026-12-06. All
decisions made so far, with the other course for each and where it lives, are kept in
`OWNER_DECISIONS.md` so that any of them can be reconsidered.

1. **A modification program always pays as the figures stand**: every program ends ten years
   with $0.9 to $1.5 million more equity than having none, on the supplied data.
   *Recommended:* keep "No program" as what a bank opens with (the credit model is calibrated
   to it) and add what a generous program costs at stage 10: workout staff time, and some
   borrowers who fall behind to get it. The other course: lower take-up or raise the failure
   rates now, by judgment.
2. **The other banks keep the fixed schedule and hold no property.** *Recommended:* leave it.
3. **Property is booked at its worth with no cost to sell taken off**; the cost is in the way
   of selling chosen. *Recommended:* leave it.
4. **The five-year limit on holding property is not enforced.** *Recommended:* with
   examinations, Phase 6.
5. **The judgment figures** in `denovo/packages/config/data/credit/workouts.json` (months and
   cost of a foreclosure, cost of holding and rent, months and discounts of the ways of
   selling, each program's take-up, failure rate and terms) and what appraising every loan
   does in `credit/funnel.json`. *Recommended:* accept until acceptance (stage 11).
6. **Which states foreclose through the courts** (`regulation/states.json`) and the report
   codes of the four new accounts are from general knowledge (decision 4.P6). The states most
   open to argument: HI, OK, NM, SD (marked judicial) and DC, MA, MD, NE (marked
   non-judicial). *Recommended:* the owner checks those eight; the rest stand.

When a stage ends with decisions for the owner, list them here until they are answered; then
move them to `OWNER_DECISIONS.md` and the design log (`CLAUDE.md` §8.8).

## Owed on the owner's machine

A cloud session has the built data and runs every check of a stage. It cannot rebuild the
data (the raw files are not committed) and cannot regenerate the committed screenshots, which
are taken with Edge on Windows (`CLAUDE.md` §9). Whatever a session leaves undone for those
reasons, or because a step could not run, is listed here until it is done.

- **Merge the pull request** from `claude/affectionate-lamport-4cjrb9` into `de-novo`
  (stage 8), once its checks have passed.
- **Regenerate screenshots** (stage 8): delete the files in `denovo/apps/web/e2e/snapshots/`
  and run `pnpm --filter @denovo/web e2e:update`, then look at the new images. New:
  `lending-workouts`, both themes. Changed: Material loans (the program a restructuring
  uses), Credit quality (its text), the balance sheet if it shows the new line for property held, and every
  screen under Lending, whose row of tabs gained "Workouts and OREO".

## Starting a session

- On the owner's machine: check out `de-novo` and run `pnpm install` in `denovo/`. Run
  whatever is listed as owed above before anything else.
- In a cloud session (claude.ai/code or the mobile app): choose the repository and the
  `de-novo` branch. The session prepares itself and says what it can check (`CLAUDE.md` §9).
- Then say which stage to start. The session reads `CLAUDE.md`, this page, the stage's lines
  in the plan and the spec sections they name.
