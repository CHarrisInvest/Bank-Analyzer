# Where the build stands

The one page a new session reads to pick the work up. It is updated in every stage's commit
(`CLAUDE.md` §8). The record of what was built and why is
`24_design_decisions_and_realism_notes.md` §7; the order of phases is `23_roadmap.md`.

**As of 2026-12-06, stage 8 is done and merged into `de-novo`** (commit `1d5d4f93`, pull
request #359, merge `79afa5d0`; the checks on GitHub passed). The owner has answered its
decisions. The commit that records those answers was made in the same cloud session and
waits in a second pull request from `claude/affectionate-lamport-4cjrb9` into `de-novo`,
"De Novo: the owner's decisions on stage 8" (it changes only `docs/spec/`). **Merge it before
stage 9 starts**; no other session branch is begun while it waits (`CLAUDE.md` §9.6).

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
| 8 | Foreclosure, other real estate owned and workouts | `1d5d4f93` (pull request #359) |

Stage 8 as last verified (cloud session on Linux, the committed data, `pnpm verify`, 8 of 8
steps): 981 unit tests; the backtest meets its rule; a severe recession costs 2.93% of loans
a year at the worst; every credit product in its band; a ten-year game holds every invariant
at 192 ms a month on that machine (the commit before it ran at the same pace there; the
owner's machine measured 118 ms at stage 7); 21 browser tests, with screenshots not compared
(see what is owed). The checks on GitHub passed for the commit. Saves are version 23. Data version `2026-06-30-ba8e91da0b`, unchanged:
the stage changed nothing in the data pipeline.

## Next

**Phase 4 stage 9: sales, guarantees, programs and participations.** Begin it when the owner
says so, not before. Then stage 10 (Policy and Delegated modes for what the phase adds),
stage 11 (acceptance against `23_roadmap.md` Phase 4). After Phase 4, each later phase starts
with a plan entry in the log and the owner's decisions on it, as Phases 3 and 4 did.

### Stage 9, for the session that starts it

- **Before it starts.** The session is on `de-novo` with stage 8 and the owner's decisions
  on it (the design log ends with "Owner's decisions on Phase 4 stage 8"). Nothing waits on
  the owner.
- **Scope, by the plan** (the log, "Phase 4 plan", and the owner's decisions on it): mortgages
  held for sale and sold with servicing released at a gain on sale; sales of whole loans and
  of participations; guarantees that cut the loss and the risk weight of SBA, USDA, FSA, FHA
  and VA loans; partner programs that send loans; participations bought. Screens: Loan
  sales; Programs; Participations.
- **Spec to read:** `07_lending_and_credit.md` §11 (held for sale, sales), §13 (guaranteed
  lending), §14 (indirect and third-party programs), §15 (participations bought); the
  accounts in `06_entities_accounting_reporting.md` §2; the risk weights in
  `10_capital_and_regulation.md`; the screens in `19_ui_ux_spec.md` §3.
- **Not in this stage** (the owner's decision 3 on the plan): servicing kept and its asset,
  seller and servicer approvals, sales of the guaranteed portions of SBA loans,
  securitization (`07` §12), desks with their staff: Phase 9. Hedging the pipeline (`07` §16):
  Phase 5.
- **What earlier stages left for it**, by their log entries:
  - Stage 2: three products wait for it. Auto loans through dealers and private student
    loans come through a partner program; SBA 7(a) waits for an approval. Purchased
    participations are not yet in the catalog. The Products screen names what each waits for.
  - The plan, decision 7: SBA, FHA and VA approvals are decided on capital alone until
    Phase 6, as branch applications are.
  - The plan, decision 6 (`OWNER_DECISIONS.md` 4.P6): the SBA's upfront guarantee fees and
    the most a 7(a) loan may charge over prime, by size, are in no supplied file. They are
    written as config from general knowledge and marked for the owner to check, as stage 8
    did for the states.
  - Stage 7: a participation sold is the excess of a loan over the lending limit, at par,
    with no fee; a single loan can be sold whole. The market for participations, and fees,
    are this stage's.
  - Stage 8: sales of pools of nonperforming loans.
- **Can a cloud session finish it?** Nothing in the scope above reads the raw data: products,
  fees and programs are config. If the stage turns out to need the data pipeline or the
  seeds, `CLAUDE.md` §9.3 applies. Screenshots stay owed either way.
- **Left for later stages by stage 8 and the owner's decisions on it**
  (`OWNER_DECISIONS.md` 4.8.1, 4.8.4, 4.8.5):
  - Stage 10: the modification program and the way of disposing of property in Policy and
    Delegated modes; and what a generous program costs (workout staff time, and some
    borrowers who fall behind to get it), since every program now beats having none.
  - Stage 11 (acceptance): compare nonperforming assets and property held with the record,
    and review the judgment figures of `credit/workouts.json` against it.
  - The Phase 6 plan: the limit on how long property may be held.

## Waiting on the owner

No decision. The owner approved every decision of stages 6, 7 and 8 as recommended on
2026-12-06. All decisions made so far, with the other course for each and where it lives, are
kept in `OWNER_DECISIONS.md` so that any of them can be reconsidered.

One check is the owner's to make when convenient, and holds nothing up
(`OWNER_DECISIONS.md` 4.8.6): whether eight states are marked with the foreclosure process
lenders mostly use in `denovo/packages/config/data/regulation/states.json`. HI, OK, NM and SD
are marked judicial; DC, MA, MD and NE non-judicial. A correction changes that file alone.

When a stage ends with decisions for the owner, list them here until they are answered; then
move them to `OWNER_DECISIONS.md` and the design log (`CLAUDE.md` §8.8).

## Owed on the owner's machine

A cloud session has the built data and runs every check of a stage. It cannot rebuild the
data (the raw files are not committed) and cannot regenerate the committed screenshots, which
are taken with Edge on Windows (`CLAUDE.md` §9). Whatever a session leaves undone for those
reasons, or because a step could not run, is listed here until it is done.

- **Merge the pull request** "De Novo: the owner's decisions on stage 8" from
  `claude/affectionate-lamport-4cjrb9` into `de-novo`.
- **Regenerate screenshots** (stage 8): delete the files in `denovo/apps/web/e2e/snapshots/`
  and run `pnpm --filter @denovo/web e2e:update`, then look at the new images. New:
  `lending-workouts`, both themes. Changed: Material loans (the program a restructuring
  uses), Credit quality (its text), the balance sheet if it shows the new line for property
  held, and every screen under Lending, whose row of tabs gained "Workouts and OREO".

## Starting a session

- On the owner's machine: check out `de-novo` and run `pnpm install` in `denovo/`. Run
  whatever is listed as owed above before anything else.
- In a cloud session (claude.ai/code or the mobile app): choose the repository and the
  `de-novo` branch. The session prepares itself and says what it can check (`CLAUDE.md` §9).
- Then say which stage to start. The session reads `CLAUDE.md`, this page, the stage's lines
  in the plan and the spec sections they name.
