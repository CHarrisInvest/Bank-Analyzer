# Where the build stands

The one page a new session reads to pick the work up. It is updated in every stage's commit
(`CLAUDE.md` §8). The record of what was built and why is
`24_design_decisions_and_realism_notes.md` §7; the order of phases is `23_roadmap.md`.

**As of 2026-12-06, stage 9 is done and waits to be merged**: it was built in a cloud session
that can push only to its own branch, `claude/elegant-cannon-b64x6t`, and is in one pull
request from that branch into `de-novo`, "De Novo Phase 4 stage 9: sales, guarantees,
programs and participations". **Merge it before stage 10 starts**; no other session branch
is begun while it waits (`CLAUDE.md` §9.6). Its eight decisions wait on the owner (below).
Stage 8 and the owner's decisions on it are merged (pull requests #359 and #360).

## Done

| Phase | State |
|---|---|
| 0 Foundations and data pipeline | Complete |
| 1 Engine core and a single bank | Complete |
| 2 Macro, outlook and forecasting | Complete (acceptance record in the log) |
| 3 Markets, AI banks, credit unions | Complete (acceptance record in the log; the backtest of the other banks passes since Phase 4 stage 1) |
| 4 Lending and credit depth | **Stages 1 to 9 of 11 done** |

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
| 9 | Sales, guarantees, programs and participations | the commit this page is in (pull request from `claude/elegant-cannon-b64x6t`) |

Stage 9 as last verified (cloud session on Linux, the committed data, `pnpm verify`, 8 of 8
steps): 1,026 unit tests; the backtest meets its rule; a severe recession costs 2.93% of
loans a year at the worst; every credit product in its band, the five new ones included; a
ten-year game holds every invariant at 196 ms a month on that machine (the commit before it
ran at the same pace there; the owner's machine measured 118 ms at stage 7); 24 browser
tests, with screenshots not compared (see what is owed). Whether the checks on GitHub passed
for the commit is in the pull request. Saves are version 24. Data version
`2026-06-30-ba8e91da0b`, unchanged: the stage changed nothing in the data pipeline.

## Next

**Phase 4 stage 10: Policy and Delegated modes for what the phase adds.** Begin it when the
owner says so, not before, and once stage 9's pull request is merged. Then stage 11
(acceptance against `23_roadmap.md` Phase 4). After Phase 4, each later phase starts with a
plan entry in the log and the owner's decisions on it, as Phases 3 and 4 did.

### Stage 10, for the session that starts it

- **Before it starts.** The session is on `de-novo` with stage 9 merged (the design log ends
  with the stage 9 entry, or with the owner's decisions on it). If the owner has answered
  stage 9's decisions and they are not yet recorded, record them first (`CLAUDE.md` §8.8).
- **Scope, by the plan** (the log, "Phase 4 plan", item 10): Policy and Delegated modes
  (`26_automation_and_delegation.md` §2) for loan pricing and standards with a floor on
  return and a risk appetite, tightening as delinquencies rise; tier limits; credit
  administration; material loans; mortgage sales; the allowance's forecast. Each in the
  digest and the change list, with bulk edit on every table.
- **What earlier stages left for it**, by their log entries:
  - Stage 4: the allowance's forecast source. Stage 5: the term sheet and tier limits.
    Stage 7: the review program, the bank's own limit and actions on single loans.
  - Stage 8 and the owner's decisions on it (`OWNER_DECISIONS.md` 4.8.1): the modification
    program and the way of disposing of property; and what a generous program costs
    (workout staff time, and some borrowers who fall behind to get it), since every program
    now beats having none.
  - Stage 9: the share of mortgages made to be sold, spending on finding partners, taking
    partners' offers, and buying parts of loans with how hard to look.
- **Can a cloud session finish it?** Nothing in the scope reads the raw data. Screenshots
  stay owed either way.
- **Left for later**:
  - Stage 11 (acceptance): compare nonperforming assets and property held with the record
    and review the judgment figures of `credit/workouts.json` (`OWNER_DECISIONS.md` 4.8.5);
    compare the size of partner programs and participations with banks of the record, and
    review the judgment figures of `credit/sales.json` and `credit/programs.json` (stage 9).
  - Phase 5: hedging the mortgages held for sale. Phase 6: capital rules and examiners on
    third-party lending, concentrations and approvals; the limit on how long property may be
    held (`OWNER_DECISIONS.md` 4.8.4). Phase 7: what making a mortgage costs in staff. Phase
    9: servicing kept, sales of guaranteed parts, securitization, desks.

## Waiting on the owner

**Stage 9's eight decisions**, each with the figures behind it and a recommendation in the
log's stage 9 entry ("For the owner"):

1. Partners and purchases are bounded only by what is offered, cash, twelve programs and the
   limit on one borrower; a bank that takes everything doubles in ten years. *Recommended:*
   leave until Phase 6 gives capital rules their force; acceptance compares with the record.
2. Selling mortgages loses money for a bank with deposits to spare (a 1% gain against a 1%
   commission). *Recommended:* accept; take the commission up again with staffing (Phase 7).
3. The SBA's fees and caps and the other guarantors' fees are from general knowledge.
   *Recommended:* the owner checks the SBA figures in `credit/programs.json`; the rest stand.
4. The part of a loan over the bank's limit now earns a servicing fee, which changes games
   with large loans a little. *Recommended:* keep.
5. A guaranteed loan type takes only its own share of its market; other products do not.
   *Recommended:* keep the difference; consider giving every product its share at acceptance.
6. An approval once held is never lost. *Recommended:* leave to examinations, Phase 6.
7. The other banks neither sell loans nor buy them. *Recommended:* leave it.
8. The judgment figures of `credit/sales.json`, `credit/programs.json` and the five new loan
   types. *Recommended:* accept until acceptance (stage 11).

The owner approved every decision of stages 6, 7 and 8 as recommended on 2026-12-06. All
decisions made so far, with the other course for each and where it lives, are kept in
`OWNER_DECISIONS.md` so that any of them can be reconsidered.

Two checks are the owner's to make when convenient, and hold nothing up. Whether eight
states are marked with the foreclosure process lenders mostly use in
`denovo/packages/config/data/regulation/states.json` (`OWNER_DECISIONS.md` 4.8.6): HI, OK, NM
and SD are marked judicial; DC, MA, MD and NE non-judicial. And the SBA's figures in
`denovo/packages/config/data/credit/programs.json` under `guarantees` (decision 3 above): the
upfront fee by size of loan, the yearly fee and the most a loan may charge over prime. A
correction changes that file alone.

When a stage ends with decisions for the owner, list them here until they are answered; then
move them to `OWNER_DECISIONS.md` and the design log (`CLAUDE.md` §8.8).

## Owed on the owner's machine

A cloud session has the built data and runs every check of a stage. It cannot rebuild the
data (the raw files are not committed) and cannot regenerate the committed screenshots, which
are taken with Edge on Windows (`CLAUDE.md` §9). Whatever a session leaves undone for those
reasons, or because a step could not run, is listed here until it is done.

- **Merge the pull request** "De Novo Phase 4 stage 9: sales, guarantees, programs and
  participations" from `claude/elegant-cannon-b64x6t` into `de-novo`.
- **Regenerate screenshots** (stages 8 and 9): delete the files in
  `denovo/apps/web/e2e/snapshots/` and run `pnpm --filter @denovo/web e2e:update`, then look
  at the new images. New, both themes: `lending-workouts` (stage 8); `lending-sales`,
  `lending-programs`, `lending-programs-offers`, `lending-participations`,
  `lending-participations-offers` (stage 9). Changed: Products (what an approval or a
  purchase stands in the way of), Material loans (the program a restructuring uses; the
  bank's share and selling part of a loan), Credit quality (its text), the balance sheet and
  income statement if they show the new lines, and every screen under Lending, whose row of
  tabs gained "Workouts and OREO", "Loan sales", "Programs" and "Participations".

## Starting a session

- On the owner's machine: check out `de-novo` and run `pnpm install` in `denovo/`. Run
  whatever is listed as owed above before anything else.
- In a cloud session (claude.ai/code or the mobile app): choose the repository and the
  `de-novo` branch. The session prepares itself and says what it can check (`CLAUDE.md` §9).
- Then say which stage to start. The session reads `CLAUDE.md`, this page, the stage's lines
  in the plan and the spec sections they name.
