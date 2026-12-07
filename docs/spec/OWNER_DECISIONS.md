# The owner's decisions, kept for reconsidering

Every decision the owner has made during the build, in one place, so that any of them can be
taken up again later. The owner asked for this on 2026-12-06 ("keep up with these decisions so
they can be reconsidered later as needed").

How it is kept (`CLAUDE.md` §8.8): a stage's report puts its decisions to the owner; when the
owner answers, the answer is recorded in the design log
(`24_design_decisions_and_realism_notes.md` §7) and a row is added here in the same commit. A
decision that is reconsidered keeps its row: the row is marked with the date and what replaced
it. Decisions still waiting for an answer are in `STATUS.md`.

Each row says what was decided, what the other course was (what reconsidering would mean), and
where the decision lives in the code or config, so that changing it starts in the right place.
"Log" names the entry of the design log that records it, by its date and title.

Decisions made before the build began are in the design log §1 ("Decisions confirmed with the
designer") and §6 ("Open items for the designer"); they are not repeated here.

## How the work is run

| # | Date | Decided | The other course | Where it lives |
|---|---|---|---|---|
| W1 | 2026-12-05 | All De Novo work goes on the one `de-novo` branch; nothing on `main` | A branch for each stage, merged in turn | `CLAUDE.md` §8.1 |
| W2 | 2026-12-06 | Stages move faster without dropping checks: targeted tests while iterating, one full `pnpm verify` and one push a stage | A full verification after every change | `CLAUDE.md` §8.3 |
| W3 | 2026-12-06 | Later stages and phases may be done from cloud sessions (claude.ai/code, the mobile app) | Work only on the owner's machine | `CLAUDE.md` §9, `.claude/settings.json`, `denovo/tools/session-start.sh` |
| W4 | 2026-12-06 | The built data is committed (about 43 MB: the shipped game data, the backtest's inputs, the macro series), so any machine can run every check. The repository is public; the files carry game ids and made-up names only. Raw data, `private/` and `reports/` stay out | Leave it out: a cloud session runs the quick chain only, and every engine stage waits on the owner's machine to be recorded as passing. Or keep it outside the repository (large-file storage, a release file) | `.gitignore`, `denovo/.gitignore`, `.gitattributes`; log 2026-12-06 "Owner's decisions on Phase 4 stages 6 and 7; the built data is committed" |
| W5 | 2026-12-07 | A fresh session for each stage: a session that has finished a stage does not begin the next | One long session over several stages, which re-reads its whole history at every step | `CLAUDE.md` §8.10 |
| W6 | 2026-12-07 | A stage's decisions are taken as it recommends and recorded in the stage's own commit; the owner overturns what they disagree with. What §2.9 lists, a phase plan's decisions and a choice with no recommendation still wait for the owner | Every decision waits for the owner's answer, recorded in a second commit (stages 3 to 10) | `CLAUDE.md` §8.8 |
| W7 | 2026-12-07 | Short records: a stage's log entry of about 80 lines at most, no list of files, no list of judgment figures; `STATUS.md` points to the log | Entries of 250 to 300 lines with every figure and file (stages 1 to 10) | `CLAUDE.md` §8.5 |
| W8 | 2026-12-07 | Judgment figures are set once and tuned at the phase's acceptance or in Phase 12; one chain run and one re-pin a stage; at most six games on the supplied data | Tune in the stage that adds the figure, with a sweep of twenty or more games | `CLAUDE.md` §8.3 |
| W9 | 2026-12-07 | No save migrations before the beta: no player has a saved game. A change to saved state raises the version and older saves are refused | A migration and a test that opens the older version at every change (Phases 1 to 4) | `CLAUDE.md` §8.6; `denovo/packages/sim/src/save/save.ts` |
| W10 | 2026-12-07 | A cleanup stage after Phase 4's acceptance and before Phase 5, with no new feature: one place for a test's config, one place to add a setting, the month loop and the decisions split by area, shared pieces for decision screens, the migrations removed. Its check is that the pinned games do not change | Carry the structure as it is through Phases 5 to 12 | `STATUS.md`, "Next"; `23_roadmap.md` is unchanged |
| W11 | 2026-12-07 | Screens in one pass for each phase: engine stages add no screen, and one screens stage before acceptance builds them all | A screen with each feature's stage (Phases 1 to 4) | `CLAUDE.md` §6, §8.11 |
| W12 | 2026-12-07 | Screenshots are not regenerated while a phase's engine stages run: what is owed is taken up at the phase's screens stage, on the owner's machine. The reference images were taken with Edge on Windows and only that machine can retake them; a cloud session still looks at its own screenshots of any screen it changes | Regenerate after every stage that changes what a screen shows (Phase 4, and stage 1 of Phase 5) | `CLAUDE.md` §9.4; `STATUS.md`, "Owed on the owner's machine" |

## Phase 3

Log: 2026-12-05 "Owner's decisions on Phase 3; the backtest under its restated rule".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 3.1 | One set of loan cohorts for each book of another bank | Cohorts by product, as the player's bank has | `packages/sim/src/industry/` |
| 3.2 | Capital is a hard condition of a branch application | A soft recommendation | `packages/sim/src/game/network.ts`, `config/data/network/offices.json` |
| 3.3 | Automated pricing steers by loans over deposits and by capital | Steering by margin or by market share | `packages/sim/src/agents/` |
| 3.4 | A bank lends only what it can fund | Lending first and borrowing the difference without limit | `packages/sim/src/bank/` (funding room), `config/data/funding/liquidity.json` |
| 3.5 | The backtest passes when, on every figure, the middle bank's gap is inside the band and at least as many banks are inside it as a no-change forecast puts there, with totals within 5% | The fixed shares of the spec as first written (80% of banks, 90% of assets) | `config/data/industry/backtest.json`, `22_calibration_and_validation.md` §3 |

## Phase 4 plan

Log: 2026-12-06 "Owner's decisions on the Phase 4 plan".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.P1 | Phase 4 began with the backtest open; its first stage closed it | Close the backtest before starting | Done |
| 4.P2 | A share of banks in band within one percentage point of the no-change forecast's counts as level with it | No allowance: the leverage check would miss | `industry/backtest.json`, `pass.levelWithin` |
| 4.P3 | Loans, sales with servicing released and guarantees are Phase 4; servicing kept, sales of guaranteed portions, securitization and the desks are Phase 9 | Bring some of Phase 9 forward | The Phase 4 plan in the log |
| 4.P4 | Lending capacity is a figure for each office until staffing arrives in Phase 7 | Lenders hired and paid one by one now | `config/data/credit/funnel.json`, `capacity` |
| 4.P5 | The other banks keep no list of large loans; their losses are lumpier the fewer loans a book holds | Records of large loans for every bank | `config/data/industry/books.json`, `behavior.credit.lumpy` |
| 4.P6 | The two tables no file supplies (states that foreclose through the courts; the SBA's fees and rate caps) are config values written from general knowledge and marked for checking | The owner supplies the files; a supplied file replaces the values whenever it arrives | The states: `denovo/packages/config/data/regulation/states.json` (stage 8), with the ones open to argument named in the stage's log entry. The SBA's: first needed at stage 9 |
| 4.P7 | SBA, FHA and VA approvals are decided on capital alone until Phase 6 | Wait for examinations and ratings | Stage 9 |

## Phase 4 stage 3: the credit model

Log: 2026-12-06 "Owner's decisions on Phase 4 stage 3".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.3.1 | Products stay fitted to the economy as it went. Home loans losing about twice appendix B's severe figure in the severely adverse scenario is accepted; the scenario's band is 0.5 to 2.25 | Fit to appendix B's severe figures, or a narrower band | `config/data/credit/calibration.json` |
| 4.3.2 | Farm loans are held to what 2008 to 2012 did to them | The farm-crisis figures of appendix B | `credit/calibration.json` |
| 4.3.3 | The pandemic (2020Q2 to 2021Q4) is left out of every average | Keep it in | `credit/calibration.json` |

## Phase 4 stage 4: delinquency and the allowance

Log: 2026-12-06 "Owner's decisions on Phase 4 stage 4".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.4.1 | Delinquency bands: a kind of loan's average rate of loans 30 days late or more within 0.6 to 1.4 times the Federal Reserve's; its peak in the severe episode within 0.5 to 1.75 times | Other bands | `credit/calibration.json` |
| 4.4.2 | Day-one allowances stay as appendix B's loss rates and prepayment speeds give them | Tune them to a target ratio | `packages/sim/src/credit/allowance.ts` |

## Phase 4 stage 5: the funnel

Log: 2026-12-06 "Owner's decisions on Phase 4 stage 5".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.5.1 | Capacity by office and the ceiling on a new office's standing are both kept | One of the two alone | `credit/funnel.json` `capacity`; `markets/dynamics.json` `entrant.maxStanding` |
| 4.5.2 | Two months of operating costs are kept back from what the bank will lend, a deviation from `08` §7.3 | No reserve: the bank lends to its last dollar and may close for liquidity | `config/data/funding/liquidity.json`, `lendingReserveExpenseMonths` |
| 4.5.3 | Term-sheet settings not built land later: term, amortization, rate type, floors and the prepayment penalty in Phase 5; line assignment in Phase 9; maximum loan size in stage 7 (done); appraisal thresholds in stage 8 | Build them all in Phase 4 | The stage 5 log entry |
| 4.5.4 | The judgment figures stand as written | Other figures | `credit/funnel.json`, `credit/prepayment.json`, stress utilization in `credit/pd-lgd.json`, `loans.demand` and `loans.nonbank` in `markets/dynamics.json` |

## Phase 4 stage 6: the other banks on the credit model

Log: 2026-12-06 "Phase 4 stage 6" and "Owner's decisions on Phase 4 stages 6 and 7; the built
data is committed".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.6.1 | A bank's own credit record drifts toward its peer group's at 0.35 a year from above and 0.1 from below | The spec's four to eight quarters, both ways. With records fading that fast the backtest's charge-offs fell to 53% of banks in band | `industry/books.json`, `behavior.credit.record.fadePerYear` |
| 4.6.2 | Each book of the other banks loses by one stand-in product of the catalog | A mix of products for each book | `industry/books.json`, each book's `product` |
| 4.6.3 | The record is applied additively around the conditions at the start, a deviation from the plan's "times the bank's own record" | Multiplying: mortgages in a severe recession then peaked far outside appendix B's band (0.08 and then 2.5 times, against 1.75 as built) | `packages/sim/src/industry/credit.ts` |
| 4.6.4 | Past-due stages start at the steady state for the bank's own loss rate plus its reported excess, a deviation from the plan | Start from reported past-due amounts alone, which left a three-month hole and bump in charge-offs | `packages/sim/src/industry/state.ts`, `credit.ts` |
| 4.6.5 | The other banks' allowance looks through 0.25 of the model's outlook | A larger share: the leverage check of the backtest then fell short | `industry/books.json`, `behavior.credit.allowanceShare` |
| 4.6.6 | The judgment figures stand as written | Other figures | `industry/books.json`, `behavior.credit` |

## Phase 4 stage 7: loans kept one by one

Log: 2026-12-06 "Phase 4 stage 7" and "Owner's decisions on Phase 4 stages 6 and 7; the built
data is committed".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.7.1 | A paying loan kept one by one is repaid in proportion with its cohort; only its default, cure and sale are events of its own | Whole payoffs on a day of its own: the kernels that repay and renew cohorts would leave records out, as the delinquency pass does | `packages/sim/src/bank/material.ts`, `loan-book.ts` |
| 4.7.2 | A forecast or preview keeps no single loans: it is the expected path | Forecasts that draw single defaults, which would differ from run to run | `packages/sim/src/game/loop.ts` |
| 4.7.3 | Concentration by a borrower's line of business is shown and does nothing yet; it is to land with examinations in Phase 6 | Build an effect now (`07` §7.4), which needs industries with cycles of their own | `packages/sim/src/game/material-views.ts`; revisit in the Phase 6 plan |
| 4.7.4 | The ten points more of lending limit for readily marketable collateral are not built | Build them: a loan would carry what secures it | `credit/material.json`, `lendingLimit` |
| 4.7.5 | The judgment figures stand as written: loan sizes by product, the spread and persistence of borrowers' fortunes, the grade steps, the cost of a review, what collateral, restructuring and a sale do | Other figures | `config/data/credit/material.json` |

## Phase 4 stage 8: foreclosure, other real estate owned and workouts

Log: 2026-12-06 "Phase 4 stage 8" and "Owner's decisions on Phase 4 stage 8".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.8.1 | A bank opens with no modification program, though every program ends ten years ahead of having none as the figures stand ($0.9 to $1.5 million of equity on the supplied data). What a generous program costs (workout staff time, borrowers who fall behind to get it) is added at stage 10 | Lower the programs' take-up or raise their failure rates now, by judgment alone; or open with a program | `config/data/credit/workouts.json`, `programs` and `defaultProgram`; `packages/sim/src/bank/workouts.ts`; revisit at stage 10 |
| 4.8.2 | The other banks keep the fixed schedule for selling collateral and hold no property; their Call Report line for other real estate owned is empty | Foreclosure and property held for every bank: their books are one stand-in product each, and their charge-offs are calibrated as they are | `config/data/credit/pd-lgd.json`, `liquidationMonths` (the schedule, read in `packages/sim/src/credit/model.ts`); only the player's bank is given a workouts book (`packages/sim/src/bank/workouts.ts`) |
| 4.8.3 | Property taken is booked at what it is worth with no cost to sell taken off, a deviation from `07` §8.3; the cost is the discount of the way of selling chosen | Take a cost to sell off at booking as well, which counts it twice for the two faster ways unless their discounts are cut | `packages/sim/src/bank/workouts.ts`; `credit/workouts.json`, `dispositions` |
| 4.8.4 | The regulatory limit on how long property may be held is not enforced; it is to land with examinations in Phase 6 | Enforce it now: a forced sale, or a finding, after five years | Revisit in the Phase 6 plan |
| 4.8.5 | The judgment figures stand as written until acceptance (stage 11) compares nonperforming assets with the record: months and cost of a foreclosure, cost of holding and rent, months and discounts of the ways of selling, how far the market moves the pace of sales, each program's take-up, failure rate and terms, the 24 months to season, the program a single loan is restructured on; and what appraising every loan does | Other figures | `config/data/credit/workouts.json`; `credit/funnel.json`, the `appraisal` term |
| 4.8.6 | The states that foreclose through the courts and the report codes of the four new accounts stand as written from general knowledge (4.P6). The owner is to check eight states: HI, OK, NM, SD (marked judicial), DC, MA, MD, NE (marked non-judicial) | The owner supplies a file for the states; or each state that allows both processes carries a share of each | `config/data/regulation/states.json`; `accounting/coa.json`, accounts 1710, 7140, 7150, 8360 |

## Phase 4 stage 9: sales, guarantees, programs and participations

Log: 2026-12-06 "Phase 4 stage 9" and "Owner's decisions on Phase 4 stage 9".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.9.1 | Lending through partners and buying parts of loans are bounded only by what is offered, the bank's cash, twelve programs and its limit on one borrower; a bank that takes everything doubles in ten years and ends thinly capitalized. Left until Phase 6 gives capital rules, third-party risk and concentration limits their force; acceptance (stage 11) compares these books with the record | Cut now what is offered, by judgment alone | `config/data/credit/programs.json`: `partners.development`, `partners.mostPrograms`, each kind's `volume`; `participations.offersPerMonth`, `mostOffers`; revisit in the Phase 6 plan and at stage 11 |
| 4.9.2 | The gain on a mortgage sold (1%, between 0.5% and 2.5%) and the commission (1%) stand as appendix B has them, though selling loses money for a bank with deposits to spare ($8.4 million of equity over ten years on the supplied data when everything is sold). The commission is taken up again with staffing (Phase 7) | Lower the commission, or raise the margin, now | `config/data/credit/sales.json`, `mortgage.margin` and `mortgage.commission`; `packages/sim/src/bank/sales.ts` |
| 4.9.3 | The SBA's upfront fee by size of loan, its yearly fee and the most a 7(a) loan may charge over prime, and the fees of the USDA, FSA and FHA, stand as written from general knowledge (4.P6). The owner is to check the SBA's figures | The owner supplies the figures | `config/data/credit/programs.json`, `guarantees`; the guaranteed share of each product in `config/data/products/loans/{sba_7a,usda_bi,fsa_farm,res_fha_va}.json` |
| 4.9.4 | The part of a loan that other banks took when it was made, because it was over the bank's own limit, earns the servicing fee of 0.25% a year, as a part sold later does. It changes games with large loans a little | No fee on the part over the limit, as at stage 7 | `config/data/credit/sales.json`, `participations.servicingFee`; `packages/sim/src/bank/material.ts` (`share`, `participatedOut`); `bank/loan-book.ts`, `settleLoanFees` |
| 4.9.5 | A guaranteed loan type takes only its own share of its market's demand; a bank offering only some of a market's other products is still given the whole market's demand through them. Giving every product its own share is to be considered at acceptance (stage 11) | Every product takes only its own share, which changes every game; or guaranteed types share the whole market as the others do | `packages/sim/src/game/franchise.ts` (`franchiseLoanPlan`); each product's `marketShare` and `market` in `config/data/products/loans/` |
| 4.9.6 | An approval for guaranteed lending, once held, is not lost, whatever becomes of the bank's capital. Losing one is left to examinations in Phase 6 | Withdraw an approval when the bank falls below adequately capitalized | `packages/sim/src/game/programs.ts`, `stepApprovals`; `config/data/credit/programs.json`, `approval`; revisit in the Phase 6 plan |
| 4.9.7 | The other banks neither sell loans nor buy them in this stage, and are not the buyers of what the player sells. **They are to do both later, where it fits them** (the owner: "Banks later should sell and buy loans as well as appropriate. Doesn't need to be added as part of this stage"): to be planned with the business lines that deal in loans (Phase 9), or sooner if an earlier plan finds the place | Build it in stage 9; or leave the other banks' loans where their books start for good | The player's side: `packages/sim/src/bank/sales.ts`, `game/programs.ts` (`offerParticipations`, `leadBanks`); the other banks' books: `packages/sim/src/industry/`; revisit in the Phase 9 plan |
| 4.9.8 | The judgment figures stand as written until acceptance (stage 11): how the margin on a mortgage moves, the liquidity discounts and a buyer's caution, what loans in default bring, how a wide bond spread multiplies discounts, the servicing fee; what approvals cost and how long they take; what finding partners costs and brings, each kind of partner's terms and risk, how far a partner's record can be trusted; how many parts of loans are offered, the share of bad ones, what looking costs and finds, what a relationship takes off; and the five new loan types' guarantees, loss rates and shares of their markets | Other figures | `config/data/credit/sales.json`; `config/data/credit/programs.json`; `config/data/products/loans/{res_fha_va,usda_bi,fsa_farm,participation_purchased_ci,participation_purchased_cre}.json` |

## Phase 4 stage 10: Policy and Delegated modes for lending and credit

Log: 2026-12-07 "Phase 4 stage 10" and "Owner's decisions on Phase 4 stage 10".

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.10.1 | Partner programs and what is spent finding partners, applications for approvals, sales out of the portfolio and of loans in default, and buying parts of other banks' loans stay the player's own in every control mode (`26` §4: commitments a department head may recommend and never make). Buying is to get a rule of its own with the business lines of Phase 9 | A rule for buying now: so much a month, from a grade, with a level of looking; a mode for partner spending | `packages/sim/src/agents/assemble.ts`, `assembleDecisions` (the settings passed through unchanged); revisit in the Phase 9 plan |
| 4.10.2 | The Balanced style, which a bank opens with, hands credit administration, the loans kept one by one and the allowance to department heads, and runs loan pricing and mortgage sales (with deposit pricing, securities and funding) by policy | Other mixes; the new areas by hand in every style but Chair | `config/data/player/defaults.json`, `styles` |
| 4.10.3 | Every policy of lending and credit starts from the department head's figures, so an untouched policy and a department head do the same thing | A policy that starts neutral: no floor on return, no mortgage rule, the player's own settings | `config/data/player/policies.json` (the `house` figures); `packages/sim/src/game/decisions.ts`, `defaultPolicies` |
| 4.10.4 | A modification program costs staff time (1% to 2% of what is modified) and keeps behind 2% to 10% a month of the borrowers one payment late; the cheaper programs come out level with having none on the supplied data and the generous ones $0.5 to $2.2 million behind over ten years. Answers 4.8.1; acceptance (stage 11) compares modified loans with the record | Other figures; or lower the programs' take-up or raise their failure rates instead | `config/data/credit/workouts.json`, each program's `cost` and `induced`, and `programCostLine`; `packages/sim/src/credit/delinquency.ts`; `packages/sim/src/bank/workouts.ts`, `workoutCosts` |
| 4.10.5 | The house figures stand until acceptance (stage 11): a floor on a new loan's return of 6% reviewed each quarter; a cap on saleable mortgages held of 40% of assets, and selling while loans have outgrown funding; the moderate risk appetite and the three appetites' figures; the usual share of late loans by kind of loan; the hysteresis of 0.15 of a level; how a department head answers a full pipeline; the balanced workout stance and what each stance means; the model's figure for the allowance and the cautious rule; watching and asking for collateral from special mention and not renewing from substandard | Other figures | `config/data/player/policies.json` |
| 4.10.6 | Tier limits and the term sheet are part of the loan pricing and standards area, not an area of their own, a deviation from `26` §2, which lists tier allocation separately | A tier allocation area with its own mode | `config/src/player.ts`, `DECISION_AREAS`; `packages/sim/src/agents/assemble.ts`, `decideTierLimits` and `decideLoanTerms` |
| 4.10.7 | A game saved before version 25 keeps the four new areas (credit administration, material loans, mortgage sales, the allowance) by hand when it is opened, whatever its style, with the policies a bank opens with | Hand them over by the game's style on opening, with an entry in its change list | `packages/sim/src/save/save.ts`, migration `24` |

## Phase 4 stage 11: acceptance

Log: 2026-12-07 "Phase 4 stage 11: acceptance". Each was taken by default as the stage
recommended (`CLAUDE.md` §8.8), for the owner to overturn.

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 4.11.1 | No judgment figure of Phase 4 is changed at acceptance: set beside the banks' filings, nonperforming assets, property held and loans made for sale are inside the range community banks report, and the house figures of the policies cost a bank little (answers 4.8.5, 4.9.8, 4.10.5) | Tune them now by judgment alone | `config/data/credit/{workouts,sales,programs}.json`, `config/data/player/policies.json`; next looked at in Phase 12 |
| 4.11.2 | Loans 30 to 89 days late stay where the Federal Reserve's delinquency rates for all banks put them (about 2% of a household lender's loans), four to five times what the middle community bank reported in June 2026 (0.35% to 0.43%). Loans 90 days late or not accruing are level with the filings | Cut the share of paying borrowers who miss a payment to the small banks' level: home loans then leave the delinquency band approved at stage 4 (4.4.1), and the usual shares of late loans in the lending policy move with it | `config/data/credit/pd-lgd.json`, `delinquency`; `credit/calibration.json`; `player/policies.json`, `delinquencyReference`; revisit in Phase 12 with a target for small banks |
| 4.11.3 | A bank that offers some of a loan market's products is still asked for the whole market's loans through them; only a guaranteed loan type takes its own share (answers 4.9.5) | Every product takes only its own share: a household lender opening with four products is then asked for 45% fewer mortgages, 40% fewer home equity loans, 55% fewer auto loans and 20% fewer personal loans, while its costs are stand-ins and it loses money in some economies as it is | `packages/sim/src/game/franchise.ts` (`franchiseLoanPlan`); each product's `marketShare`; revisit in the Phase 7 plan (customers and what products offer them) or at Phase 12's balancing |
| 4.11.4 | Lending through partners and buying parts of loans stay bounded only by what is offered until Phase 6 (4.9.1 stands). Compared: a bank that takes everything reaches $633 million of assets on $30 million of capital in ten years, with about 38% of its loans sent by partners and its leverage ratio as low as 2.1%; at the bank of the filings' 99th percentile, auto and personal loans are 37% to 47% of loans | Cut what is offered now (`mostPrograms`, each kind's `volume`, `offersPerMonth`) | `config/data/credit/programs.json`; revisit in the Phase 6 plan |
| 4.11.5 | Loans on modified terms are not set beside the record: the built data has no figure for them. They stand at 0.5% to 1.1% of loans from a bank's fourth year on, and 1.5% to 1.9% after a recession (4.10.4 stands) | Add the Call Report's modified loans to the seeds, which needs the raw data and the owner's machine, and compare | `tools/data-pipeline` (the seeds' columns); `config/data/credit/workouts.json`; revisit in Phase 12 |
| 4.11.6 | Three more alerts: a review that grades a large loan special mention or worse, a large borrower who takes a loan elsewhere when asked for collateral, and a partner whose loans are seen to default at 1.5 times the record it gave or more (a judgment figure; told again each time a program crosses it) | Leave them to the Material loans and Programs screens; or tell once only for each partner, which needs a mark in the saved game | `packages/sim/src/game/state.ts` (`ALERT_KINDS`), `game/loop.ts`; `config/data/credit/programs.json`, `partners.recordAlert` |
| 4.11.7 | The budgets are config, and `pnpm verify` fails when the ten-year game is over one: a month, a 24-month forecast, a preview of a change, the save | Report the figures and fail nothing, since a slow machine can miss a time | `config/data/game.json`, `budgets`; `packages/sim/bin/run.ts` (`--budgets`); `tools/verify.ts` |
| 4.11.8 | Two delegation checks of `26` §11 are left to Phase 12: that a bank left to department heads earns what its peers do, and that an expert by hand beats it. Costs are stand-ins until Phase 7 and there is no scripted expert. The other two are tested now | Judge them now on figures that will change | `26_automation_and_delegation.md` §11; `packages/sim/test/policies.test.ts`, `game.test.ts` |

## The cleanup stage before Phase 5

Log: 2026-12-07 "The cleanup stage before Phase 5". Each was taken by default as the stage
recommended (`CLAUDE.md` §8.8), for the owner to overturn. None changes a game: the pinned
games are the same to the bit.

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| C.1 | With the migrations went the two other ways an older file was opened: a save from a build with fewer products, accounts or economic series (its arrays were fitted to today's catalog) is now refused as from another catalog, and the first container format (before the checksum) as from an earlier build. Both return with migrations at the beta | Keep fitting an older catalog, so a save outlives a product added without a change of version; no such save exists | `packages/sim/src/save/save.ts`, `decodeSave` and `split` |
| C.2 | A save's settings are checked against the shape of a new game's (every list the catalog's length, every setting present) in place of a list of checks kept by hand; the message names the setting at fault | Keep a check written for each setting, which says more about what is wrong and is one more place to edit | `packages/sim/src/game/decisions/index.ts`, `settingsProblem` |
| C.3 | A setting is declared by area, and the order in which version 25 saves settings and decisions is frozen in two lists, so that the games' fingerprints do not move. A new setting is saved after them | Let the order follow the areas' files: simpler, and every pinned game re-pinned once | `packages/sim/src/game/decisions/index.ts`, `SETTINGS_AS_SAVED`, `DECISIONS_AS_SAVED` |
| C.4 | A patch that is wrong in several areas lists its problems in the order of the areas, no longer in the order the old single function met them. Nothing else about checking a patch changed: the same problems, the same sentences, and nothing applied unless all of it is valid | Keep the old order by one function over every area | `packages/sim/src/game/decisions/index.ts`, `SETS` and `applyPatch` |
| C.5 | The config a game is built from is one object, `bankConfig`, in the config package; tests, the tools and the app use it. The app was building the same object by hand | A helper in the tests alone, leaving the app and the tools with their own lists | `packages/config/src/bank.ts` |
| C.6 | The month's steps are split into seven areas (deciding, the economy, the markets, the bank's books, lending, credit, treasury), and the making of the month's loans is two steps where it was one: the books are opened, then the loans are made. The order of everything is unchanged | A file for each tick phase, which splits lending and credit across several files each | `packages/sim/src/game/month/` |
| C.7 | Decision screens share hooks and three components; four screens keep parts of their own where theirs differ (Network's plan, Tier allocation's reset, Programs' and Deposit rates' own rules for when there is something to apply). No screen looks different | One component that owns the whole of a decision screen, which those four would have to work around | `apps/web/src/state/use-decision.ts`; `apps/web/src/components/{PolicyPanel,SetAll,NumberField}.tsx` |

## Phase 5 plan

Log: 2026-12-07 "Phase 5 plan" and "Owner's decisions on the Phase 5 plan". The owner's own
answers, each as the plan recommended.

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 5.P1 | The seven deposit segments of the county data stay; the bank's own deposits are kept by product and segment, and within a segment by how they were won (with the relationship, or for the rate) | Refit every county to the eight behavioural segments of `08` §2, which needs the raw data and the owner's machine | Stage 1 (the book by segment) and stage 2 (money that came for the rate) |
| 5.P2 | Fees are a level for each family of accounts and interchange is paid on the accounts the balances imply; fee schedules and satisfaction are Phase 7's. Health savings accounts, commercial sweeps, escrow, brokerage sweeps, partners' programs, correspondent balances and swaps sold to customers open with their business lines in Phase 9. No list of large depositors | Bring some of Phases 7 and 9 forward | The Phase 5 plan in the log; each deposit product's `offered` in `config/data/products/deposits/` |
| 5.P3 | The beta backtest: the banks as seeded played through the policy rate of January 2022 to December 2025. The middle bank's beta on interest-bearing deposits within 0.05 of the filings' in the increases and in the cuts; each kind of account within 0.10; checking that pays nothing loses 3% to 6% for each point of rise; a bank pricing at its market's median within 0.10 of the middle bank | Tighter bands (0.03 and 0.05) or looser (0.10 and 0.15) | Stage 3: `pnpm sim:calibrate --layer deposits` and its config |
| 5.P4 | A bank other than the player's that a run leaves without liquidity is counted, reported and kept open on emergency borrowing at a penalty rate until Phase 6 builds failure and resolution | Close it now and pay off its deposits | Stage 9; revisit in the Phase 6 plan |
| 5.P5 | Membership of a Federal Home Loan Bank, the discount window and the reciprocal networks are decided on capital alone until Phase 6; brokered deposits follow the capital category, as the rule has it | Open to every bank until examinations exist | Stages 4 and 5; revisit in the Phase 6 plan |
| 5.P6 | Securities are kept by class, kind of holding and month due, with an average coupon; mortgage-backed securities as pools by coupon. A deviation from `09` §2's "specific lots" | A record of each purchase | Stage 6; `packages/sim/src/bank/securities-book.ts` |
| 5.P7 | The other banks hold no hedges; their securities stay in the six repricing buckets of their filings, marked to the curve from the unrealized gain each reported | Securities by class for every bank | Stage 6; `packages/sim/src/industry/` |

## Phase 5 stage 1: the deposit catalog and the book by segment

Log: 2026-12-07 "Phase 5 stage 1". Each was taken by default as the stage recommended
(`CLAUDE.md` §8.8), for the owner to overturn.

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 5.1.1 | Both business models open with household checking and business checking: a branch turns away neither. A segment's money now comes only to the products for it, and with the lists as they were a household lender ended ten years with $160 million of deposits against $184 million, and a commercial lender failed in its ninth year | Leave the opening lists as they were, and let the player add the other kind of checking | `config/data/player/new-game.json`, `businessModels` |
| 5.1.2 | A deposit product's `type` is its kind of account (five kinds) and `source` says where its money comes from; a deviation from appendix A, which lists brokered, reciprocal, sweep and public as types | Appendix A's list: a brokered certificate is then no time deposit, and every rule for certificates names two types | `packages/config/src/products.ts`, `DEPOSIT_TYPES` and `DEPOSIT_SOURCES` |
| 5.1.3 | A deposit product is added from the coming month with no lead time and no cost, and one dropped stops taking money at once: its certificates are paid out as they come due and its other accounts stay until their owners leave. Both are the player's own in every mode. A product not on offer is carried at the market's rate | A lead time and a platform cost, as a loan product has; or a dropped product's accounts closed and paid out | `packages/sim/src/game/decisions/deposits.ts`; `agents/assemble.ts`, `decideDepositRates` |
| 5.1.4 | Certificates are laid out by the month they come due and not by depositor: one coming due is taken from each kind of depositor in proportion, as is interest credited | A ladder for each kind of depositor: eight times the cells | `packages/sim/src/bank/deposit-book.ts` |
| 5.1.5 | One kind of depositor, of no county, stands for all money raised through brokers, rate boards and other banks, in pieces under the insurance limit | A kind for each source | `config/data/customers/segments.json`, `wholesale` |
| 5.1.6 | Money market accounts and certificates go on taking local governments' money, unsecured, until stage 4 builds public funds with their collateral | Take local governments out of both now: a new bank loses about 2% of its deposits for three stages | `config/data/products/deposits/{mmda,cd_*}.json`, `segments`; revisit at stage 4 |
| 5.1.7 | The report lines and codes of the fourteen new accounts, the terms of the retirement, brokered and listing-service certificates (36, 12 and 12 months) and the three new products' shares of their kinds of account stand as written, from general knowledge or by judgment. The spread of each segment's balances is fitted to appendix B's insured shares | The owner supplies or corrects them | `config/data/accounting/coa.json` (2170 to 2195, 2215, 5160 to 5185, 5215); `config/data/products/deposits/`; `config/data/markets/standin.json`, `deposits.mix`; `config/data/customers/segments.json` |

## Phase 5 stage 2: deposit pricing and behaviour

Log: 2026-12-07 "Phase 5 stage 2". The owner said to go with the stage's recommendations; each
is recorded here for the owner to overturn.

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 5.2.1 | Money is "for the rate" by how it came: the share of new money that a rate over the market's draws beyond what the market's rate would have, and every dollar of a special. It leaves and renews on its own terms and a fifth of it a year settles into a relationship | A fixed share of every kind of depositor counted as rate shoppers, whatever the bank pays | `packages/sim/src/markets/guest.ts`, `guestDepositPull`; `bank/deposit-book.ts`, `rateBalance`; `markets/dynamics.json`, `deposits.rateMoney`; `customers/deposit-behavior.json`, `rateMoney` |
| 5.2.2 | Money moves between kinds of account by where the policy rate stands against June 2026's (3.63%), a twelfth of the way each month, and back at half the pace. A kind of depositor with no product of the bank's to move to takes the money out of the bank | By the change in the policy rate over the last year, whatever its level; or the money stays where the bank offers nothing that pays | `customers/deposit-behavior.json`, `mixShift`; `packages/sim/src/bank/deposit-behavior.ts` |
| 5.2.3 | Certificates and money market accounts are for every kind of depositor, and savings for households' checking money: at the reference rate they bring what they did, and money that moves has a product to move to | Keep each product to the kinds that hold it at the reference rate: shifted money would then leave the bank | `config/data/products/deposits/*.json`, `segments` |
| 5.2.4 | A rate for new money comes off a share of such balances each month; a special is paid out as it comes due | A record of each month's new money, and a special that renews into the standing certificate nearest its term | `packages/sim/src/bank/deposit-book.ts`, `promoBalance`; `game/franchise.ts`, `franchiseDepositPlan` |
| 5.2.5 | The relationship rate is paid on relationship money in savings and money market accounts and slows its leaving; exception pricing matches the market for a share of each segment (half of larger businesses, 30% of wealthy households, 15% of small businesses) | Tie the relationship rate to customers who hold checking or a loan, which waits for customers to be counted (Phase 7) | `customers/deposit-behavior.json`, `relationship` and `exception`; `packages/sim/src/bank/deposit-pricing.ts` |
| 5.2.6 | A department head keeps to one rate for each product and no device; a policy keeps the devices the player set. Taken back from a department head, pricing starts from one rate. Rules for the devices come with stage 10 | Leave the player's devices in force under a department head | `packages/sim/src/game/decisions/deposits.ts`, `decide` and `takeBack` |
| 5.2.7 | A beta is measured from the policy rate's last turning point: where it stood before it came back half a point | From any move the other way, which starts the count again at every quarter-point step back | `customers/deposit-behavior.json`, `beta.turnMove`; `bank/deposit-book.ts`, `recordDepositCosts` |
| 5.2.8 | Every figure of the stage stands as written until the phase's acceptance: the pace and sensitivity of money that came for the rate, where shifted money goes and how fast, money market funds' pull, early withdrawal, the limits on tiers and promotions, what a relationship rate and exception pricing do. Measured: the devices together left a household lender larger and no poorer | Tune them now | `customers/deposit-behavior.json`; `markets/dynamics.json`, `deposits.rateMoney` |

## Phase 5 stage 3: the other banks' deposits, and the beta backtest

Log: 2026-12-07 "Phase 5 stage 3". The owner said to handle decisions as recommended; each is
recorded here for the owner to overturn.

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 5.3.1 | What a bank offers on time deposits moves 1.1 times the beta of its filings, and a quarter of its time deposits come due each month (an eighth before). The filings' beta is of the rate paid, which already trails; with Phase 3's figures the middle bank's beta on certificates came to 0.45 rising and 0.13 falling against 0.56 and 0.40. The backtest of Phase 3 still passes, its margin 9 basis points over where it was 5 | Leave Phase 3's figures and record the beta backtest as missed on certificates | `config/data/industry/books.json`, `behavior.deposits`; `packages/sim/src/industry/model.ts` |
| 5.3.2 | Money moves between kinds of account a sixth of the way each month (stage 2 had a twelfth): checking that pays nothing then loses 3.8% of its share for each point of rise, where it lost 3.0%, at the edge of appendix B's band | Keep a twelfth and widen the band | `config/data/customers/deposit-behavior.json`, `mixShift.adjustmentMonths` |
| 5.3.3 | The shift between accounts is measured from the policy rate at the banks' data date, which is where a game starts, for the player's bank and the other banks alike | A figure in config (3.63%, stage 2), which a replay from another date would read wrongly | `packages/sim/src/game/state.ts`, `newGameState`; `bank/deposit-book.ts`, `shiftReference`; `industry/state.ts`, `depositReference` |
| 5.3.4 | The bank that prices at its market is the game's own policy at no offset with the widest band; it is judged on all its interest-bearing deposits at the mix it ends each window with, and its kinds of account are shown, not held. Its interest checking came to 0.60 against the middle bank's 0.11: the survey's figure leans to the largest banks of its county | Hold each kind of account to 0.10 too, which waits for the policy to price by the survey's percentile (stage 10); or price it by hand at the survey's median | `packages/sim/bin/deposit-backtest.ts`; `config/data/industry/deposit-backtest.json` |
| 5.3.5 | The rate survey's 10th, 50th and 90th percentiles count each bank of a county once, as `08` §3.2 has it ("of providers present"); the survey's own figure, which the policy prices from, stays weighted by what each holds until stage 10 | Weight the percentiles by balances too | `packages/sim/src/markets/clearing.ts`, `surveyDepositRange` |
| 5.3.6 | A bank's deposits over the insurance limit are the share its filing reported, carried as a balance that moves with its deposits; what it reported through brokers, a reciprocal network and listing services and from states and municipalities stays at its filed share. The other banks' lines shift at one pace for every bank | Move a bank's uninsured share with whose its deposits become in the county markets; stage 9 takes uninsured money out in a run | `packages/sim/src/industry/state.ts`, `uninsured`; `industry/model.ts`, `depositFacts`; `industry/month.ts` |

## Phase 5 stage 4: wholesale deposits, fees and interchange

Log: 2026-12-07 "Phase 5 stage 4". The owner said to handle decisions as recommended; each is
recorded here for the owner to overturn.

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 5.4.1 | Local governments' money comes only to the public funds product, and a bank opens bidding for none: what 5.1.6 left it unsecured is gone (1.5% of the household lender's deposits, 6% to 7% of the commercial lender's, which now fails six months sooner on the default seed) | Open every bank bidding at the house's spread, with whatever securities it has to pledge | `config/data/products/deposits/*.json`, `segments`; `customers/segments.json`, `publicFunds.lines`; `packages/sim/src/bank/wholesale.ts`, `defaultWholesaleSettings` |
| 5.4.2 | A bid for public funds is a spread to the federal funds rate, and the money moves in the counties' monthly clearing like any other segment's: no award for a year. The bid a bank starts from (125 basis points under) and what local governments are paid where no county market says (0.65 of the policy rate) are set from what the default game's county paid at the start | A bid as a rate, or against what the county's banks pay; an award for a year, all or nothing, for each county | `funding/wholesale-deposits.json`, `publicFunds`; `packages/sim/src/game/decisions/deposits.ts`, `fundingProducts`; revisit at stage 10 (a rule for the bid) |
| 5.4.3 | Public funds are secured by securities worth 105% of the balance at market value, any class the bank holds, those held to maturity counted first. What cannot be secured is turned away, what no longer can leaves, and pledged securities are not sold or lent against. No pledge is kept bond by bond | Let the deposits stand unsecured with an alert; or tag each bond as pledged | `config/data/products/deposits/public_funds.json`, `collateralRequired`; `packages/sim/src/bank/pledging.ts`; `bank/wholesale.ts`, `planWholesale`; `bank/funding.ts`; stage 5 adds the other pledges |
| 5.4.4 | Brokered certificates are sold and renewed by a well-capitalized bank only: the waiver for an adequately capitalized one waits for Phase 6. A bank that is not well capitalized is held to the national rate cap on every deposit from now | Let an adequately capitalized bank sell them as if it had the waiver; leave the rate cap to Phase 6 | `funding/wholesale-deposits.json`, `brokered` and `rateCap`; `bank/wholesale.ts`, `brokeredAllowed` and `depositRateCap`; `decisions/deposits.ts`, `capRates`; revisit in the Phase 6 plan |
| 5.4.5 | Brokered and listing-service certificates are sold at a term of the bank's choosing, 3 to 60 months, 12 where it starts (5.1.7 had 12 as the term); the placement fee is carried in the rate; the market takes a tenth (brokers) or a fiftieth (a rate board) of a bank's assets a month, and no less than $5 million or $1 million | One term each; the fee as an expense when sold; no limit on what is sold in a month | `funding/wholesale-deposits.json`, `certificates`; `config/data/products/deposits/{brokered_cd,listing_service_cd}.json`, `termMonths` |
| 5.4.6 | A reciprocal network is joined or not. Half of what larger businesses and wealthy households hold over the limit in money market accounts is placed, a third of the way each month, paid as the account's largest balances are, for 12.5 basis points a year; it changes nothing else about those customers until runs (stage 9), and it is unwound at a bank that is not well capitalized | A share the player sets; checking and certificates placed too; customers who stay longer for it now | `funding/wholesale-deposits.json`, `reciprocal`; `bank/wholesale.ts`, `planWholesale`; `bank/deposit-book.ts`, `segmentUninsured` |
| 5.4.7 | Fees are a level for each of two families, households' and businesses' checking, on the accounts their checking balances come to. The levels' charges and what each does to customers stand as written; medium, which a bank opens with, keeps and costs no one. In a game with no county markets a level earns and costs no customers | More families (savings, certificates); charges by item; the effect on customers in every kind of game | `customers/fees.json`; `packages/sim/src/bank/fees.ts`; `bank/deposit-pricing.ts`, `segmentTerms` |
| 5.4.8 | Interchange is on appendix B's figures, with half a card for a small business's account, purchases that follow the output gap between 20 and 30 a month, and a ticket and fees that rise with consumer prices. It comes to about 0.55% of a household lender's deposits a year before costs | Scale it to what small banks report | `customers/fees.json`, `interchange`; revisit at the phase's acceptance |
| 5.4.9 | What is raised in Treasury (certificates, the bid, the network) is the player's own in every control mode until stage 10 gives funding its policy; a department head keeps the house's fee level and a policy the player's | Rules for them now | `packages/sim/src/game/decisions/wholesale.ts`; `decisions/deposits.ts`, `decide` |
| 5.4.10 | Two accounts were added to the chart, with report lines from general knowledge: 8375, debit card network, processing and fraud costs (RI-E 2.j), and 8380, deposit network fees | The owner supplies or corrects them | `config/data/accounting/coa.json` |

## Phase 5 stage 5: wholesale funding and the contingency plan

Log: 2026-12-07 "Phase 5 stage 5". The owner said to handle decisions as recommended; each is
recorded here for the owner to overturn.

| # | Decided | The other course | Where it lives |
|---|---|---|---|
| 5.5.1 | A bank opens outside the Federal Home Loan Bank. Joining is the player's own decision in every control mode, costs stock of 0.10% of assets, and is not given up; a bank must be adequately capitalized to join, to take or renew an advance and to borrow at the discount window (capital alone until Phase 6, as 5.P5 has it) | Open every bank a member; let a member leave; secondary credit at the window for a bank short of capital | `funding/borrowing.json`, `homeLoanBank` and `discountWindow`; `packages/sim/src/bank/borrowing.ts`; `game/decisions/funding.ts` |
| 5.5.2 | The waterfall a bank opens with is `08` §7.3's: its lines, the Home Loan Bank overnight, the sale of securities, an advance for a term, brokered certificates, the discount window. Lending securities under repurchase agreements is a step of its own, ahead of selling them and not used unless the bank says so: a new bank therefore sells securities for cash as it did before the stage | Repurchase agreements ahead of sales from the start: the household lender on the default seed then keeps its securities, borrows in 30 months where it borrowed in 17 and ends $0.2M of equity lower | `funding/liquidity.json`, `waterfall.steps`; `packages/sim/src/bank/funding.ts`, `fundBank` |
| 5.5.3 | What is owed overnight (federal funds, the Home Loan Bank, repurchase agreements, the window) is set afresh each month: the bank is taken to repay all of it and borrow again down its order, so that a later source is repaid first. What the waterfall takes for a term (an advance, brokered certificates) runs three months, comes in lots of $1,000 and is not undone. Drawing back what was lent overnight is always first and is not a step to order | Each source repaid only as cash allows, in an order of its own; terms the waterfall chooses by cost | `packages/sim/src/bank/funding.ts`; `funding/liquidity.json`, `waterfall` |
| 5.5.4 | A bank lends out of its cash and what its lines, the Home Loan Bank, its saleable securities and (where used) repurchase agreements could raise; brokered certificates and the discount window are kept for a shortfall and fund no lending. A member can therefore lend past its deposits on advances | Count every step, so that a bank grows on brokered certificates the waterfall sells; or count none but cash and lines | `funding/liquidity.json`, `fundsLending`; `bank/funding.ts`, `lendingCapacity` |
| 5.5.5 | Other banks' lines are a tenth of assets as before, halved at an adequately capitalized bank, withdrawn below that, and cut by up to half as credit markets are stressed (the measure loan sales already read: the corporate bond spread over its usual level). In the default game the cut is up to a third at a year end and cost the bank nothing | Lines sized to capital; cut only in a recession | `funding/borrowing.json`, `fedFunds`; `bank/borrowing.ts`, `fedFundsLine` and `fundingStanding` |
| 5.5.6 | Collateral is reckoned, not tagged (5.4.3 carried on): each lender holds a slice of the whole securities portfolio at its own haircuts, and a kind of loan is pledged to one lender, loans on real estate to the Home Loan Bank and the rest to the Federal Reserve, less those 90 days late. Securities held to maturity are counted as pledged first, and secure a borrowing as any other | Tag each bond and loan; let the bank choose what goes to which lender | `funding/borrowing.json`, `collateral`; `packages/sim/src/bank/pledging.ts` |
| 5.5.7 | The figures of borrowing stand as written: advances at 20 basis points over federal funds overnight and 35 over the Treasury yield for a term of 1 to 120 months, fixed-rate bullets held to their day; stock of 4.5% of advances; a dividend two points over federal funds each quarter; no more than 35% of assets owed; repurchase agreements at SOFR plus 10; the window at the rate on reserves plus 10; federal funds sold at 5 under | Floating and amortizing advances, and repaying one early at a fee, which are left out; figures from a Home Loan Bank's own schedule | `funding/borrowing.json` |
| 5.5.8 | Spare cash goes where the securities rule sends it unless the bank says otherwise (as before the stage); it may instead stay at the Federal Reserve, be lent to other banks overnight or buy three-month Treasury bills, above the one target share of assets. On the default seed bills in place of three-year notes left the household lender with $7.6M of equity after ten years where it had $14.2M, the policy rate having fallen from 3.6% to 0.6% | A target of its own for each use; no choice until the investment policy of stage 6 | `funding/liquidity.json`, `spareCash`; `game/decisions/funding.ts` and `securities.ts`, `cashTargetShareOfAssets` |
| 5.5.9 | The board's six limits are the player's to set, with house figures (liquid assets 15% of assets, loans no more than deposits, wholesale funding 25% of liabilities, brokered 15% of deposits, 90 days of survival, 25% of deposits with the two kinds of depositor that have the largest accounts). The player is told in the month the bank goes outside one and not again while it stays there; nothing holds the waterfall to them until funding has its policy (stage 10); and the four limits on the mix of funding are not judged while a bank's deposits are no more than its equity | An alert every month outside a limit; limits that stop the waterfall; a new bank told in its first month that its loans exceed its deposits | `funding/liquidity.json`, `limits`; `packages/sim/src/bank/liquidity.ts`; `game/month/bank.ts` |
| 5.5.10 | The survival horizon is reckoned on one scenario: each month 3% of insured and 15% of uninsured deposits leave, certificates raised in Treasury are paid out as they come due, lines are pulled and brokers closed, and 5% of undrawn commitments are drawn, against cash and what the other steps in use could raise. The liquidity coverage and stable funding ratios are estimates on a few of the rules' factors | A scenario the player writes; the rules' full tables | `funding/liquidity.json`, `stress` and `coverage`; `bank/liquidity.ts` |
| 5.5.11 | Five accounts were added to the chart, with report lines from general knowledge: 2217 and 5217, the bank's own repurchase agreements (RC 14.b, RI 2.b; customers' sweeps keep 2215); 2225 and 5225, borrowings from the Federal Reserve (RC 16, RI 2.c); 4240, dividends on Home Loan Bank stock (RI 1.g). 2220 and 5220 are now named for the Home Loan Bank's advances. A month's "borrowed" is everything borrowed that is not a deposit | The owner supplies or corrects them; advances and the window in one account, as the Call Report has them | `config/data/accounting/coa.json`; `packages/sim/src/game/state.ts`, `MonthSummary` |
| 5.5.12 | Treasury's steps of a month run before lending's, so that an advance repaid or taken at the start of a month changes what the bank can lend in it. Nothing else of a game's result turns on it: the two areas shared no phase | The Home Loan Bank's month opened among the bank's own books | `packages/sim/src/game/month/index.ts`, `AREAS` |
