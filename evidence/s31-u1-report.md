# u1: Stage 31 (Title), final review of the whole stage. Candidate side/w31j, tree e418c63a

**VERDICT: PASS.** No BLOCKING finding. Four small findings in this stage, and one serious fault that is not this stage's.
Neither the candidate nor the main tree was touched. Scripts and logs: `s31/u1/` (`run.sh SCRIPT ARGS`). It took well over the 40 minutes: the machine was busy, and the fault under "Not this stage's" had to be traced.
GitHub on this tree (`suite-n.report`): 4,563 tests passed, every inherited example, types, lint, long play and deliberate errors: PASS.

## Findings, none blocking
**N1. Capital at exactly what the owner has free is signed and then refused** (the coordinator's lead, played: `parent.mts`).
- `titleOrderBar` (`title-company.ts`) compares the order with the free cash of the last close. The holding company's own bills of the month are paid before the order settles, so that sum is no longer there.
- To the cent: 59,560,751 free, a cent over refused at signing, the sum itself signed and refused at settlement; the most that settles is 59,120,418, short by 440,333, which is that month's bills. The same in all eight months tried, for both kinds of company.
- A holding company without bills does not exist in the game: its fees, administration, compliance and support cost about $4,400 a month always. With these switched off by my script the full sum settles, four months of four, so the bills are the whole cause.
- How reached: the owner's free cash must be under what its board allows at a time (about a tenth of the group's equity), or the board refuses first. My owner had spent its money down with eight ordinary orders; one with little money is there from the start. Then every month, but only for an order within about $4,400 of everything it has. No money moves and the player is told, with a reason that does not help: "Authority unavailable".
- Why not blocking: the order can be given again for a little less, no figure is wrong, nothing is lost. It is the same kind as the batch over the owner's cash, already left to Stage 34, and narrower. Mend (not tried): take the coming month's `parentCosts` off the limit at signing, with a test at the limit and a cent over. "Takes from its owner what is free there" tests the signature only and never plays the month.

**N2. No test holds that a closing rounded down is made up the month after** (`through` in `moveFiles`, `title-company-book.ts`). In a month where some loans close and others fall through, the files that close are rounded down and the part left over is carried. With that carry set to nothing every month, all nine test files of the stage pass. The code is right: v1's and t1's money scripts reckon the same carry themselves and agree over hundreds of months. A break would turn less than one closing of a kind into a cancelled file in such a month. Worth one test. (The other carry, dollars not yet a whole file, is held only by the way: the study and the tax tests fail when it goes.)

**N3. No test holds that income tax alone, late, stops new files** (`dueOf`, `overdueTax`). With it taken out, `title-company-tax` ("waits, stops new files") and `title-company-orders` ("stopped for tax") both pass: in their games a bill or a mistake is unpaid as well. I did not meet tax waiting alone in 24 games made to produce it, so it is rare. The code is right by reading.

**N4. The month the home license runs out**, no test holds that money is refused at signing (`settle.ts`, `titleCompanyBars` in `permitted`). The code is right (`expire.mts`): capital and an advance are taken up to the month before, refused in that month, and the company stops the month after.

Three more of my deliberate errors lived and change nothing that can happen: a second check behind another (title insurer's word, attribution), and a condition that is always met (`!h.remitted` at the close).

t2's R1 (an invented place in an altered save of a closed company) and R2 stand as written there. I agree with both.

## Not this stage's, and serious
**A bank that offers home construction loans stops the game, on Stage 30's commit, without a title company.** Supplied data, San Bernardino, `u1/vari.mts` on `base31` (7bb1b891):
- One ordinary order, `loanOffered: {construction_1to4: true}`: the monthly check stops the game in month 5 (commercial model) and month 7 (consumer model). "loans kept one by one are 14473630 cents of a construction_1to4 cohort that has 1206136 paying". The first is exactly twelve times the second.
- Cause, by reading: `formLoans` (`bank/material.ts`) records the loan at its whole size; `originateLoans` lends a twelfth on the day it closes. It happens when such a loan is large enough for a record of its own and its cohort holds little else.
- My two title games on supplied data that named no business model stopped the same way (months 19 and 43). A company with no files, or wound down, changes nothing. The same bank on Stage 30's code with no title company stops in the same month at the same cents. This stage changes no lending code.
- The player's build runs without those checks: I played one to month 8 and its save opened. What the wrong record does to provisions and limits I did not look at. `pnpm sim:run` as it is usually called does not offer these loans, so the chain does not meet it.
- It should be an item of its own for the coordinator. It does not count against Stage 31.

## What I played, on what nobody had covered
| Looked at | Result |
|---|---|
| Three counties, two states, a mortgage desk, moving rates, drawn mistakes: three games of 60, 66 and 65 months (`long.mts`): own office twice, a partner's office once; policy, department head, by hand, Balanced; Nevada office and license; desk through three channels; advances, a dividend at its ceiling | 0 bad. 233 files closed in the first, 743 and 714 in the others. Saved and loaded after every order and month, files and cash rolled |
| **Supplied data**, consumer model: a California bank with a title company, a mortgage desk, offices in Nevada and Saipan, 32 months, styles Chair, Hands-on, Balanced (`supplied3.mts`) | 0 bad. Licensed and working in CA, NV and MP. 34 files opened, 30 closed; it lost $714,540, as a company far under its size should, and stopped when its bills went unpaid |
| **Forecast beside the same months played on the same economy** (`same.mts`): by hand, rule, department head; policies, closings alone, partner; with and without a mortgage desk | 108 months in 12 forecasts, **every recorded figure the same** |
| The same in county markets | Files differ by up to 3 a month, or 10 with small loans, because the bank's own lending does: a forecast holds the other banks still. No fault of this line |
| **Partner beside a mortgage desk** | 65 months in markets and 27 forecast months: 0 bad |
| **Group regulatory capital by hand** (`hand.mts`): common equity from the parent's ledger, what is owned and lent taken out, each company's cash and claims weighed, Tier 2 and the ratio | 299 months, title company at a profit, at a loss and with less than nothing of its own: 0 differ by more than a cent or two of rounding |
| **Change of owners** while it carries losses (`owner.mts`) | Limit $17,587.50 a year, 3.5% of the $502,500 it was worth the month before, by hand. Use of losses, year ends, runoff, saves and forecasts right for 24 months after |
| Beside an investment bank that signs and closes deals (`dealer2.mts`) | 16 months, 0 bad: its trial of the group's capital counts the title company |
| Who decides across a change of style | The company follows; terms, closers and price stay inside what was signed |

The first and last months were met in these games: hiring with loans already under way (no file from them), first file, year ends, license ends, last month at work, and money home. t2 played a bank that fails, eight games, and I leaned on that.

## The faults of the last three stages, tried here
| Fault | Here |
|---|---|
| Order accepted, later refused | N1; the batch, known |
| Cure that does not cure | None. Capital, restart, standing, reviews and compliance: `title-company-orders` plays each, and I read it |
| Save written and refused | None in any game above |
| Figure with no source | None left. The common costs are now measured; `title-company.json` gives a reason for each figure |
| Test that passes for another reason | N3; N1's test looks at the signature alone |
| Total that leaves the line out | None. Group assets, capital and what is owed include it; it has no loans |

## Would the tests catch a break?
Mostly. Besides the 86 errors of the builder and the 16 of t2 that GitHub or they ran, I broke 16 more lines. Ten are caught: dollars not yet a file, a partner's room, the vendor paid off, weak compliance, filing for one's own state, stopped months in the price rule, a desk's refinancing share, the filing fee, the class of license, payroll. Six lived: N2, N3, N4 and the three that change nothing.

## The checklist, row by row
Evidence opened by me unless another is named. "Test" means a file `title-company*.test.ts`.
| Row | Met | Evidence |
|---|---|---|
| A1 | Yes | Owner's answer kept: closings alone without the standing. Test authority: bank, holding company and financial one by four routes and both kinds; asked again at settlement; agency and insurer powers apart |
| A2 | Yes | Tests beside and authority; my markets and supplied games; `expire.mts`; t2 for the Pacific places |
| A3 | Yes | Test authority: plan 2 months, notice 2, license 3; then six turns, three with a partner; stale consent, cancellation |
| A4 | Yes | Tests authority, ends; t2 for loss and cure of each |
| A5 | Yes, N1 aside | Test authority: the bank's cash the same with and without. Advance, fee and collateral to the cent (t1) |
| B1 | Yes | Test beside: files against the desk's locks, closings and fallout, by channel; my rolls each month. N2 |
| B2 | Yes | Test title-company: ledger, loans, staff and counties equal over twelve months |
| B3 | Yes | Test beside, loans bought closed: none. In my games the desk's purchase orders were refused, so I add nothing to it |
| B4 | Yes | By hand: $2,500 and $1,700 a file, $400 and $200 owed; line HI 5.l; sent on the month after |
| B5 | Yes | Test title-company: in the month opened and the next. The bank refusing to fund is tested on the files alone, not in a game |
| B6 | Yes | Test title-company: at the deductible and a cent over, reserve, six months. Reckoned over 850 months by t1 |
| B7 | Yes | Test title-company: tenth file fits, ninth place sends one elsewhere; the bank's books the same |
| C1 | Yes | Test study; the example's fall and rise |
| C2 | Yes | t1's 850 months at 0 cents; my group capital and cash |
| C3 | Yes | Nothing passes but the advance and its fee, both eliminated |
| C4 | Yes | t1, 2,384 comparisons; the accounts charge no common cost, as 9.28.39 allows |
| C5 | Yes | Own costs, and shares by revenue and risk weight, measured on 12 months at work by a rule fixed before. Misses kept: with the shares no case is inside its band of files. I read the worksheet and the test; t1 worked all 216 again |
| D1 | Yes | Config, schema, registry, selectors, projections, `--title-example`; no screen |
| D2 | Yes | Files after the bank's closings, bills, then entity orders, in `month/business.ts` |
| D3 | Yes | Build, lift-out and partner played; purchase a proposal |
| D4 | Yes | Test ends; my runoffs; no buyer and no early proceeds |
| D5 | Yes | My style changes; nothing signed by itself (test title-company) |
| D6 | Yes | 108 of 108 months; packet and forecast agree; none drawn |
| D7 | Yes | Layout 114, rules 57; saves after every order; GitHub's pairs, 0 bad; long histories |
| E1 | Yes | No forbidden function in the stage's files; invariants on throughout |
| E2 | Yes | No account added; pins and inherited examples unchanged on GitHub |
| E3 | Yes | In inherited tests only the two save-version lines changed |
| E4 | Yes | The hand-overs to 33, 34, 35 and Phase 10 are in the builder's paper; the records carry them |
| E5 | The coordinator's | Not judged |

## Not covered
- A title company on supplied data beyond 32 months, or on more than one seed to the end.
- Speed. The machine was shared, so I measured none.
- The money by a script of my own: I read v1's and t1's, checked their figures against the config, and rolled cash and files with t2's.
- What construction loans do wrong beyond the check that stops.

**PASS**
