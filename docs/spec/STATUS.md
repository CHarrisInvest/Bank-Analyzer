# Where the build stands

The one page a new session reads to pick the work up. It is updated in every stage's commit
(`CLAUDE.md` §8). The record of what was built and why is
`24_design_decisions_and_realism_notes.md` §7; the order of phases is `23_roadmap.md`.

**As of 2026-12-08, Phase 5 has its plan, approved in full by the owner, and its first nine
stages are done** (the log, "Phase 5 plan" and "Phase 5 stage 1" to "Phase 5 stage 9"). Stage 9
was checked in a cloud session with `pnpm verify`, 10 of 10 steps; the checks on GitHub passed for
its commit (`3d63e5f4`). Stages 1 to 8 are merged (pull requests #365 to #371); stage 9 is on
`claude/beautiful-wozniak-ccccb0`, in pull request #372 into `de-novo`, which waits to be merged.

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
| 1 | The deposit catalog and the book by segment; insured and uninsured | `403d173d` (pull request #365) |
| 2 | Pricing and behaviour: tiers, specials, money that came for the rate, attrition, the shift between kinds of account, betas | `17db3bdd` (pull request #365) |
| 3 | The other banks' deposits, and the beta backtest | `876a258a` (pull request #365) |
| 4 | Wholesale deposits, fees and interchange | `24f60b26` (pull request #366) |
| 5 | Wholesale funding and the contingency plan | `78bc3416` (pull request #367) |
| 6 | Securities in depth, and all-in capital | `de23282c` (pull request #368) |
| 7 | Interest-rate risk; the loan terms Phase 4 left | `e4a3195b` (pull request #369) |
| 8 | Hedges | `0f2a9390`, `9d603bd1` (pull request #370) |
| 9 | Runs and contagion | `3d63e5f4` (pull request #372) |
| 10 | Policy and Delegated modes | next |
| 11 | Screens | |
| 12 | Acceptance | |

The checks on GitHub passed for stage 1's commit (`403d173d`). They passed for stage 2's commit (`17db3bdd`) too, on the pull request: "De Novo checks" and "Checks".

And for stage 3's commit (`876a258a`).

And for stage 4's commit (`24f60b26`), on pull request #366.

And for stage 5's commit (`78bc3416`), on pull request #367: "De Novo checks" and "Checks".

And for stage 6's commit (`de23282c`), on pull request #368: "De Novo checks" and "Checks".

And for stage 7's commit (`e4a3195b`), on pull request #369: "De Novo checks" and "Checks".

And for stage 8's (`9d603bd1`), on pull request #370: "De Novo checks" and "Checks". They failed for its first commit (`0f2a9390`) on a test's time limit and no figure (the log, "Phase 5 stage 8"), and again on the merge into `de-novo` (`a7d9176`) in another test, which pull request #371 mends: the checks passed for its commit (`d02d8c92`).

And for stage 9's (`3d63e5f4`), on pull request #372: "De Novo checks" and "Checks".

Stage 9 as last verified (cloud session on Linux, the committed data): 1,301 unit tests; the
pinned games re-pinned once, for the state alone; both backtests and the severe recession pass as
they did; the stress test of runs passes (the chain's tenth step); a ten-year game holds every
invariant at 169 to 170 ms a month on that machine (163 to 166 at the commit before, turn about),
with a forecast in 72 to 84 ms, a preview in 80 to 83 ms and a save of 24.5 MB; 26 browser tests,
screenshots not compared. Saves are version 34. Data version `2026-06-30-ba8e91da0b`, unchanged.

**What stage 10 starts from.** Every bank has a run score (`bank/runs.ts`; the other banks'
`industry/runs.ts`), measured at each month's end on capital as last reported at a quarter's end,
and a run may begin once it passes 1.5: on the player's bank it is laid over the month's deposit
plan (`planRun`), and while it lasts other banks' lines and brokers stand back and, in its first
month, the discount window lends a quarter of what collateral would secure. Alarm among
depositors and the emergency facility are in `state.runs` (`game/runs.ts`); the month's steps in
`game/month/runs.ts`. The stage added no setting and no decision area, so stage 10 has nothing of
it to delegate; `engine.runs()` is the read model for stage 11 (the bank's score term by term,
what a run could reach, the alarm, the facility, the other banks being run on). The stress
scenario of the survival horizon is now a run, so the days of survival a bank shows are fewer
than they were: a policy for funding (stage 10) that holds to the board's limit on them will
bite. The other banks' waterfall is one figure, with emergency borrowing beyond it
(`IndustryState.emergency`). The chain has ten steps.

No change to the data pipeline is planned, so every stage can be finished from a cloud session.
Where a setting, a step of the month, a config file and a decision screen are added is in
`CLAUDE.md` §8.7.

### Left for later phases

- Phase 5, by stage: a policy
  and a department head for interest-rate risk (limits that bind, a band for the share hedged,
  plain swaps added and removed to stay inside them: `26` §2) and a rule for selling mortgages
  forward, at stage 10; the Hedges screen (the book, quotes, what there is to hedge, "hedge so
  much of the fixed-rate loans for so many years" with what it would do to the measures:
  `engine.rateRisk(state, { orders })`), the forward share on Lending > Loan sales, the
  Interest-rate risk screen and the ALCO summary, with guidance and previews for the limits and
  the assumptions, at stage 11; at acceptance, whether certificates and advances should count as
  something a receive-fixed swap hedges (a bank whose risk is a fall in rates has little at
  floating rates to set one against: `OWNER_DECISIONS.md` 5.8.5), the volatility options are
  priced on and what a forward sale costs (5.8.13), whether the house's limits or its investing rule should change
  (the bank a game opens with goes outside a limit twelve times in ten years), how the beta a
  bank's deposits have realized is measured while it is also bidding for funding, and what a
  longer repayment period costs in losses (`OWNER_DECISIONS.md` 5.7.14); a policy and a department head for
  securities that hold to the investment policy (target size, the split between the two
  designations), at stage 10; the breakeven of a restructuring on the Securities screen, at
  stage 11; at acceptance, what long securities earn a new bank and whether the tax table's
  federal rate should rise now that tax-exempt interest is the bank's own doing
  (`OWNER_DECISIONS.md` 5.6.9, 5.6.14); a policy and a department head for
  funding (the order of the waterfall, its terms, limits that bind it, joining the Home Loan
  Bank), at stage 10;
  rules for the public funds bid, the
  certificates and the network, and what the mortgage rule and the floor on return buy in rate
  risk, at stage 10; at acceptance, whether interchange (0.55% of a household lender's deposits
  a year) and what a fee level costs in customers are right (`OWNER_DECISIONS.md` 5.4.7, 5.4.8);
  run risk on Bank > Liquidity and the banks being run on in the Industry screens
  (`engine.runs()`), with guidance for the contingency plan on what a run takes and what can be
  pledged in time, at stage 11; at acceptance, the weights and levels of the run score, the share
  of the window's lending that comes in time and whether collateral can be pledged ahead of need,
  and whether the house's limit on days of survival should move now that the scenario is a run
  (`OWNER_DECISIONS.md` 5.9.7, 5.9.13, 5.9.18).
- Phase 6: closing the banks that run out of liquidity or capital, which are now run on again and again and kept open on emergency borrowing, and the guarantee of a failing bank's deposits (5.9.10, 5.9.11); risk-weighted assets for what a hedge might come to be worth, with the rest of what is off the balance sheet (5.8.8); a hedge that has outgrown what it hedges taken out of hedge accounting (5.8.5); examiners on the limits on interest-rate risk and on what a bank assumes of its
  deposits (5.7.4, 5.7.6); Reserve Bank stock, with the charter (5.6.1); examiners on the investment policy and on capital all in; the waiver that lets an adequately capitalized bank take brokered deposits, and
  brokered deposits in the insurance assessment (5.4.4); capital rules and examiners on third-party lending, concentrations and approvals,
  an approval lost, and what bounds lending through partners (`OWNER_DECISIONS.md` 4.9.1,
  4.9.6, 4.11.4); the limit on how long property may be held (4.8.4); concentration caps as a
  lending policy.
- Phase 7: a loan term that requires a deposit relationship (`07` §3.3; 5.7.13); fee schedules, account features and satisfaction (fees are a level until then); what making a mortgage costs in staff, and the commission on one sold (4.9.2);
  whether each loan product takes only its own share of its market (4.11.3). Operating costs
  are still the Phase 1 stand-ins: on the default seed a household lender loses money every
  year and a commercial lender ends ten years at 1.9% leverage.
- Phase 8: other banks' subordinated debt as a security to hold (5.6.1), and what the market makes of capital all in; a rating's downgrade in the run score, in place of the backing the largest banks are taken to have (5.9.1, 5.9.3).
- Phase 9: swaps sold to customers (5.P2); the weeks between a mortgage's rate lock and its closing hedged, with the mortgage business (5.8.10); balances at other banks (5.6.1); servicing kept, sales of guaranteed parts, securitization, desks; **the other
  banks selling and buying loans** (4.9.7); a rule for buying parts of loans (4.10.1).
- Phase 11: a rumour that starts a run (appendix B §13); standing orders, advisors' suggestions and the delegation scorecard (`26` §3,
  §5, §7).
- Phase 12: a balloon's date and the years a rate is fixed, by cohort, and a rate type for
  household loans (5.7.9); a delinquency target for small banks (loans 30 to 89 days late run four to five
  times a community bank's, 4.11.2); modified loans set beside the record, which needs them in
  the seeds (4.11.5); the two delegation checks of `26` §11 that need real costs and a
  scripted expert (4.11.8); two wide tables that scroll sideways at 1,280 pixels (Pricing and
  standards, Workouts).

## Waiting on the owner

No decision. The Phase 5 plan's seven were answered on 2026-12-07. Stage 1 of Phase 5 took seven
decisions as it recommended (`OWNER_DECISIONS.md` 5.1.1 to 5.1.7) stage 2 eight (5.2.1 to
5.2.8), stage 3 six (5.3.1 to 5.3.6), stage 4 ten (5.4.1 to 5.4.10), stage 5 twelve (5.5.1 to
5.5.12), stage 6 fourteen (5.6.1 to 5.6.14), stage 7 fourteen (5.7.1 to 5.7.14) and stage 8
thirteen (5.8.1 to 5.8.13) and stage 9 eighteen (5.9.1 to 5.9.18), which are the owner's to read and to overturn; 5.9.2 and 5.9.3
depart from `08` §8's sum for the run score (the marks count only as far as deposits are uninsured, and two things steady depositors
that it does not name), 5.9.4 has depositors read a bank's capital when it reports each quarter, 5.9.6 has what a run takes leave its
county, 5.9.7 has the discount window lend a quarter of what collateral would secure in the month a run begins, and 5.9.13 makes the
stress scenario of the survival horizon a run; 5.8.3 has a hedge's
accounting follow its instrument, 5.8.5 has a hedge written only against something to hedge,
5.8.6 lets any bank hedge on its capital alone, and 5.8.10 sells mortgages forward from the
closing, not the rate lock; 5.7.4 has the board's limits on interest-rate risk judged
each month on the balance sheet held as it is, and tell without binding; 5.7.8 has the banks of
a forecast follow the policy rate, which changes forecasts and no game; 5.7.9 makes one lever
of a loan's term and its amortization and leaves a balloon's date its product's; 5.7.13 leaves
the loan term that requires a deposit relationship to Phase 7;
5.6.4 has no security default or lose its rating, 5.6.9 leaves the owner's tax table as it is
though municipal interest is now exempted for the bank that earns it, and 5.6.11 keeps the other
banks' marks out of their equity; 5.5.1 opens a bank outside the Federal
Home Loan Bank, 5.5.4 says what funds lending, and 5.5.5 cuts other banks' lines in stressed
markets; 5.1.1 changes what a new bank opens with, 5.3.1 and 5.3.2 refit three
figures to the beta backtest, and 5.4.1 has a new bank bid for no public funds, so that it no
longer holds local governments' money. The cleanup stage took seven decisions as it recommended (`OWNER_DECISIONS.md`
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
accounts stage 1 of Phase 5 added to `denovo/packages/config/data/accounting/coa.json` (5.1.7),
and of the two stage 4 added (8375 and 8380: 5.4.10), the five stage 5 added (2217, 5217,
2225, 5225 and 4240: 5.5.11), the six stage 6 added (1315, 4222, 4224, 4226, 7520 and 9515:
5.6.13) and the eight stage 8 added (1487, 1640, 1642, 2360, 4160, 4250, 5230 and 9517: 5.8.12).

A stage takes its decisions as it recommends and records them in `OWNER_DECISIONS.md` in its
own commit (`CLAUDE.md` §8.8). Only what must have the owner's own answer is listed here: a
phase plan's decisions, what `CLAUDE.md` §2.9 names, and a choice a stage could not recommend
on.

## Owed on the owner's machine

A cloud session has the built data and runs every check of a stage. It cannot rebuild the
data (the raw files are not committed) and cannot regenerate the committed screenshots, which
are taken with Edge on Windows (`CLAUDE.md` §9). Whatever a session leaves undone for those
reasons, or because a step could not run, is listed here until it is done.

- **Regenerate screenshots, at Phase 5's screens stage (stage 11) and not before** (the owner,
  2026-12-07; `OWNER_DECISIONS.md` W12). The reference images in
  `denovo/apps/web/e2e/snapshots/` were taken with Edge on Windows and are compared only there,
  so a cloud session cannot retake them. When stage 11 is done: delete the files there, run
  `pnpm --filter @denovo/web e2e:update` and look at the new images. What has changed since
  they were last taken: every screen under Lending (Phase 4 stages 8 to 10: five new screens,
  the row of tabs, the controls for who decides; the log entries of those stages say what each
  shows), three alerts' sentences on Home (stage 11), the business model step of a new game and
  a household lender's Deposits screen (Phase 5 stage 1), and the figures of any screen whose
  game is played in the county markets (Phase 5 stages 1 and 2), and of every game since Phase 5
  stage 4 (fees and interchange are in every bank's income, and the income statement has their lines).
  Phase 5 stage 5 added lines to the balance sheet and the income statement (the Home Loan Bank's
  advances and stock, the bank's own repurchase agreements, borrowings from the Federal Reserve)
  and changed no figure of a game that never borrows there. Phase 5 stage 6 changed no screen
  and no figure of a game: the Securities screen's list of classes is longer, and the statements
  have lines for the new accounts once a bank uses them. Phase 5 stage 7 changed one screen:
  the term sheet on Lending > Pricing and standards lists up to four more terms for a loan type
  (the repayment period, the rate type, a rate floor, a prepayment penalty), each with what it
  does to the loan, and the guidance beside them; no figure of a game changed, but a game has
  alerts it had not (a limit on interest-rate risk passed, an assumption about deposits off),
  which Home lists. Phase 5 stage 8 changed no screen and no figure of a game: the statements
  have lines for the eight new accounts once a bank hedges, and Home has the words for two more
  alerts. Phase 5 stage 9 changed no screen and no figure of a game: Home has the words for five
  more alerts, and Bank > Liquidity, once built, shows fewer days of survival than stage 5's
  scenario gave. The cleanup stage changed how
  no screen looks: a decision screen that differs from what its stage describes is its fault.

## Starting a session

- On the owner's machine: check out `de-novo` and run `pnpm install` in `denovo/`. Run
  whatever is listed as owed above before anything else.
- In a cloud session (claude.ai/code or the mobile app): choose the repository and the
  `de-novo` branch. The session prepares itself and says what it can check (`CLAUDE.md` §9).
- Then say which stage to start. The session reads `CLAUDE.md`, this page, the stage's lines
  in the plan and the spec sections they name.
