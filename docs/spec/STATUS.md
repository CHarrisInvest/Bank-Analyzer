# Where the build stands

The one page a new session reads to pick the work up. It is updated in every stage's commit
(`CLAUDE.md` §8). The record of what was built and why is
`24_design_decisions_and_realism_notes.md` §7; the order of phases is `23_roadmap.md`.

**As of 2026-12-07, Phase 5 has its plan, approved in full by the owner, and its first stage
is done** (the log, "Phase 5 plan", "Owner's decisions on the Phase 5 plan" and "Phase 5 stage
1"). Stage 1 was checked in a cloud session with `pnpm verify`, 8 of 8 steps; whether the
checks on GitHub passed for its commit is in the line under the table of stages. The work is
on `claude/busy-mccarthy-0nbtrm`, in a pull request into `de-novo` that waits to be merged.
Stage 2 is next, in a fresh session, when the owner says so.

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
| 11 | Acceptance | `0de26893` (pull request #363) |
| Cleanup | One config for tests, settings declared by area, the month loop by area, shared pieces for decision screens, the migrations removed | `f7bec79f` (pull request #364) |

The cleanup stage as last verified (cloud session on Linux, the committed data, `pnpm verify`,
8 of 8 steps): 1,047 unit tests; the pinned games unchanged; the backtest meets its rule; a
severe recession costs 2.93% of loans a year at the worst; every credit product in its band; a
ten-year game holds every invariant at 210 ms a month on that machine, with a 24-month forecast
in 99 ms, a preview of a change in 108 ms and a save of 24.4 MB, each inside its budget;
26 browser tests, with screenshots not compared (see what is owed). Saves are version 25.
Data version `2026-06-30-ba8e91da0b`, unchanged: the stage changed nothing in the data
pipeline.

## Next

**Phase 5** (deposits, liquidity, asset and liability management) follows the plan in the log,
"Phase 5 plan" (2026-12-07). Engine stages add no screen; stage 11 builds them all
(`CLAUDE.md` §8.11). Each stage is done in a fresh session, when the owner says so.

| Stage | What | Commit |
|---|---|---|
| 1 | The deposit catalog and the book by segment; insured and uninsured | this commit (pull request into `de-novo`) |
| 2 | Pricing and behaviour: tiers, specials, money that came for the rate, attrition, the shift between kinds of account, betas | next |
| 3 | The other banks' deposits, and the beta backtest | |
| 4 | Wholesale deposits, fees and interchange | |
| 5 | Wholesale funding and the contingency plan | |
| 6 | Securities in depth, and all-in capital | |
| 7 | Interest-rate risk; the loan terms Phase 4 left | |
| 8 | Hedges | |
| 9 | Runs and contagion | |
| 10 | Policy and Delegated modes | |
| 11 | Screens | |
| 12 | Acceptance | |

The checks on GitHub for stage 1's commit are read after the push, and the commit that follows it records them.

Stage 1 as last verified (cloud session on Linux, the committed data): 1,058 unit tests; the
pinned games re-pinned once; a ten-year game holds every invariant at 153 ms a month, with a
forecast in 68 ms, a preview in 83 ms and a save of 24.4 MB; 26 browser tests, screenshots not
compared. Saves are version 26. Data version `2026-06-30-ba8e91da0b`, unchanged.

**What stage 2 starts from.** The bank's deposits are kept by product and by kind of depositor
(`bank/deposit-book.ts`, `segmentBalance`; the kinds are `customers/segments.json`), and a
segment's money comes only to the products that are for it (`game/franchise.ts`). Attrition,
renewal and the response to price are still the figures of Phases 1 and 3
(`markets/standin.json`, `markets/dynamics.json`): stage 2 replaces them. Business interest
checking is defined and brings nothing until money moves between kinds of account. On the
default seed a commercial lender now fails two months before the end of its tenth year; its
costs are still stand-ins (Phase 7).

No change to the data pipeline is planned, so every stage can be finished from a cloud session.
Where a setting, a step of the month, a config file and a decision screen are added is in
`CLAUDE.md` §8.7.

### Left for later phases

- Phase 5, by stage: the loan terms left by Phase 4 (term, amortization, rate type, floors,
  the prepayment penalty: 4.5.3) at stage 7; hedging the mortgages held for sale at stage 8;
  what the mortgage rule and the floor on return buy in rate risk at stage 10.
- Phase 6: capital rules and examiners on third-party lending, concentrations and approvals,
  an approval lost, and what bounds lending through partners (`OWNER_DECISIONS.md` 4.9.1,
  4.9.6, 4.11.4); the limit on how long property may be held (4.8.4); concentration caps as a
  lending policy.
- Phase 7: what making a mortgage costs in staff, and the commission on one sold (4.9.2);
  whether each loan product takes only its own share of its market (4.11.3). Operating costs
  are still the Phase 1 stand-ins: on the default seed a household lender loses money every
  year and a commercial lender ends ten years at 1.9% leverage.
- Phase 9: servicing kept, sales of guaranteed parts, securitization, desks; **the other
  banks selling and buying loans** (4.9.7); a rule for buying parts of loans (4.10.1).
- Phase 11: standing orders, advisors' suggestions and the delegation scorecard (`26` §3,
  §5, §7).
- Phase 12: a delinquency target for small banks (loans 30 to 89 days late run four to five
  times a community bank's, 4.11.2); modified loans set beside the record, which needs them in
  the seeds (4.11.5); the two delegation checks of `26` §11 that need real costs and a
  scripted expert (4.11.8); two wide tables that scroll sideways at 1,280 pixels (Pricing and
  standards, Workouts).

## Waiting on the owner

No decision. The Phase 5 plan's seven were answered on 2026-12-07. Stage 1 of Phase 5 took seven
decisions as it recommended (`OWNER_DECISIONS.md` 5.1.1 to 5.1.7), which are the owner's to read
and to overturn; the first changes what a new bank opens with. The cleanup stage took seven decisions as it recommended (`OWNER_DECISIONS.md`
C.1 to C.7), none of which changes a game, and stage 11 its eight (4.11.1 to 4.11.8; the log
has the figures behind each): they are the owner's to read and to overturn. The owner approved every decision of stages 6 to 9 on 2026-12-06 and of stage 10 on
2026-12-07. All decisions made so far, with the other course for each and where it lives, are
kept in `OWNER_DECISIONS.md` so that any of them can be reconsidered.

Three checks are the owner's to make when convenient, and hold nothing up. Whether eight
states are marked with the foreclosure process lenders mostly use in
`denovo/packages/config/data/regulation/states.json` (`OWNER_DECISIONS.md` 4.8.6): HI, OK, NM
and SD are marked judicial; DC, MA, MD and NE non-judicial. And the SBA's figures in
`denovo/packages/config/data/credit/programs.json` under `guarantees` (4.9.3): the
upfront fee by size of loan, the yearly fee and the most a loan may charge over prime. A
correction changes that file alone. And the Call Report lines and codes of the fourteen
accounts stage 1 of Phase 5 added to `denovo/packages/config/data/accounting/coa.json` (5.1.7).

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
  policy being chosen. Stage 11 changed no screen: it added the sentences of three
  alerts, which Home shows when one is raised. The cleanup stage rebuilt the decision screens
  on shared pieces and changed how none of them looks (this machine's screenshots before and
  after are the same); when the screenshots are regenerated, a decision screen that differs
  from what its stage describes is a fault of the cleanup stage. Stage 1 of Phase 5 changed
  what two screens show: the business model step of a new game lists both kinds of checking
  for either bank (`new-4-business-model`), and a household lender's Deposits screen has a row
  for business checking (`deposits`). Home, the statements and the walkthroughs carry other
  figures wherever the game is played in the county markets.

## Starting a session

- On the owner's machine: check out `de-novo` and run `pnpm install` in `denovo/`. Run
  whatever is listed as owed above before anything else.
- In a cloud session (claude.ai/code or the mobile app): choose the repository and the
  `de-novo` branch. The session prepares itself and says what it can check (`CLAUDE.md` §9).
- Then say which stage to start. The session reads `CLAUDE.md`, this page, the stage's lines
  in the plan and the spec sections they name.
