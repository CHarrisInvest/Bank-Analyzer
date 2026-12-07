# Where the build stands

The one page a new session reads to pick the work up. It is updated in every stage's commit
(`CLAUDE.md` §8). The record of what was built and why is
`24_design_decisions_and_realism_notes.md` §7; the order of phases is `23_roadmap.md`.

**As of 2026-12-07, stages 9 and 10 are done and wait to be merged**: both were built in a
cloud session that can push only to its own branch, `claude/elegant-cannon-b64x6t`, and are in
one pull request from that branch into `de-novo`, #361 (opened as "De Novo Phase 4 stage 9";
it now carries stage 9, the owner's decisions on it, and stage 10, which the owner asked for
before the pull request was merged). **Merge it before stage 11 starts**; no other session
branch is begun while it waits (`CLAUDE.md` §9.6). Stage 10's seven decisions wait on the
owner (below).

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
| 10 | Policy and Delegated modes for lending and credit | the commit this page is in (pull request #361) |

Stage 10 as last verified (cloud session on Linux, the committed data, `pnpm verify`, 8 of 8
steps): 1,059 unit tests; the backtest meets its rule; a severe recession costs 2.93% of
loans a year at the worst; every credit product in its band; a ten-year game holds every
invariant at 184 ms a month on that machine (the commit before it ran at the same pace
there; the owner's machine measured 118 ms at stage 7); 25 browser tests, with screenshots
not compared (see what is owed). Whether the checks on GitHub passed for the commit is in the
pull request. Saves are version 25. Data version `2026-06-30-ba8e91da0b`, unchanged: the
stage changed nothing in the data pipeline.

## Next

**Phase 4 stage 11: acceptance against `23_roadmap.md` Phase 4.** Begin it when the owner
says so, not before, and once pull request #361 is merged. After Phase 4, each later phase
starts with a plan entry in the log and the owner's decisions on it, as Phases 3 and 4 did.

### Stage 11, for the session that starts it

- **Before it starts.** The session is on `de-novo` with stages 9 and 10 merged (the design
  log ends with the stage 10 entry, or with the owner's decisions on it). If the owner has
  answered stage 10's decisions and they are not yet recorded, record them first
  (`CLAUDE.md` §8.8).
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
  - Stage 10: compare loans on modified terms with the record now that programs cost staff
    time and keep some borrowers behind; review the house figures of `player/policies.json`;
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
    banks selling and buying loans** (4.9.7); a rule for buying parts of loans, if the owner
    takes that course (stage 10, decision 1). Phase 11: standing orders, advisors'
    suggestions and the delegation scorecard (`26` §3, §5, §7).

## Waiting on the owner

**Stage 10's seven decisions**, each with the figures behind it and a recommendation in the
log's stage 10 entry ("For the owner"):

1. Partners, approvals, sales out of the portfolio and buying parts of loans stay the
   player's own in every mode, where the stage 9 entry had said modes for partners' spending
   and for buying would come. *Recommended:* keep; give buying a rule with the business lines
   of Phase 9.
2. What the Balanced style hands over: credit administration, the loans kept one by one and
   the allowance to department heads; mortgage sales and loan pricing to policies.
   *Recommended:* accept.
3. Every policy starts from the department head's figures. *Recommended:* keep.
4. What each modification program costs in staff time and in borrowers who stay behind for
   it (the answer to 4.8.1): the cheaper programs now come out level with having none, the
   generous ones behind. *Recommended:* accept until acceptance.
5. The house figures of `player/policies.json`: a floor on return of 6%, a mortgage cap of
   40% of assets, the moderate appetite, the balanced stance, the model's figure for the
   allowance, the rule for single loans. *Recommended:* accept until acceptance.
6. Tier allocation is part of loan pricing and standards, not an area of its own.
   *Recommended:* keep.
7. An older game keeps the four new areas by hand. *Recommended:* keep.

The owner approved every decision of stages 6, 7, 8 and 9 as recommended on 2026-12-06, and
asked that the other banks later sell and buy loans too (`OWNER_DECISIONS.md` 4.9.7). All decisions made so far, with the other course for each and where it lives, are
kept in `OWNER_DECISIONS.md` so that any of them can be reconsidered.

Two checks are the owner's to make when convenient, and hold nothing up. Whether eight
states are marked with the foreclosure process lenders mostly use in
`denovo/packages/config/data/regulation/states.json` (`OWNER_DECISIONS.md` 4.8.6): HI, OK, NM
and SD are marked judicial; DC, MA, MD and NE non-judicial. And the SBA's figures in
`denovo/packages/config/data/credit/programs.json` under `guarantees` (4.9.3): the
upfront fee by size of loan, the yearly fee and the most a loan may charge over prime. A
correction changes that file alone.

When a stage ends with decisions for the owner, list them here until they are answered; then
move them to `OWNER_DECISIONS.md` and the design log (`CLAUDE.md` §8.8).

## Owed on the owner's machine

A cloud session has the built data and runs every check of a stage. It cannot rebuild the
data (the raw files are not committed) and cannot regenerate the committed screenshots, which
are taken with Edge on Windows (`CLAUDE.md` §9). Whatever a session leaves undone for those
reasons, or because a step could not run, is listed here until it is done.

- **Merge pull request #361** from `claude/elegant-cannon-b64x6t` into `de-novo`: stages 9
  and 10 and the owner's decisions on stage 9.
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
