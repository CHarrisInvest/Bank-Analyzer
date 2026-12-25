# Stage 30, correction round 2, unit a's part

## Table A. Who reads loans, late loans, losses, allowance, commitments or deposits at banks
"Bank" = the bank's own desk; "group" = its corporations and the holding company's as well. **Mended** = left out until this round.

| Reader | Is the line in it? |
|---|---|
| Statements, schedules, averages of loans, loans to deposits, plan, liquidity (loans, promises, stress), operating costs by loans, compliance's size | In, by the ledger |
| Loans by account (`corporate/reporting.ts`) | **Mended**: account 1476 has its row, so the rows add up to the loans |
| Allowance to loans, allowance to nonaccrual, noncurrent share, nonperforming share, Texas ratio, bank (`reporting.ts`) | **Mended** (F1.1): allowance; late loans were in |
| The same and net charge-offs, group (`reporting.ts`) | **Mended** (N1): the corporations' late loans, losses, allowance, from their desks' closes |
| Schedule `community` of a group statement | **Mended**: the corporations too |
| Home: allowance, charge-offs, recoveries (`game/views.ts`) | **Mended** (F1.2): recoveries and gross charge-offs; the net was in |
| Late loans over all loans, `governance.late` (`month/credit.ts`): the alert, the hold on lending, investors' value | **Mended**: loans and late loans, as the last month left them |
| Examiners: classified loans | In; now tested |
| Examiners: losses against those to be expected (`game/supervision.ts`) | **Mended**: the losses were in, the losses to be expected were not |
| Insurance assessment: nonperforming loans | In; now tested |
| Credit screen: balance, 30, 60, 90 days, losses, allowance | In |
| Credit screen: expected rate, rate over the cycle, commitments (`credit-views.ts`) | **Mended** |
| Policy on late loans, tax, risk weights, leverage framework, group capital and stress, rate positions, margin, earnings, forecasts, monthly summary | In |
| Tables by product and vintage, county demand, growth gate by product | Out: no product. The desk is stopped by the enforcement hold itself |
| Insurance assessment: mix of loans | Out: the FDIC's table has no rate for RC-C 9 |
| Concentration in commercial real estate, household loans, material loans | Out: none of these kinds |
| Staff of lending, base operational losses, customers | Out: the desk pays its own people; its borrowers are no county customers |
| Pledges, sales, purchases of loans | Out: no lender takes them, nobody buys them |
| Funds and credits | Unit b |

## Table B. Sums between a corporation and its owner
Read the same for the bank's and the holding company's corporation, but that the 15% binds the bank's alone. "Lacking" = bills, tax and
promised draws less cash at the last close; while a bill or a draw waits, with this month's bills and the next's, which are paid first.
Every cell: what signing says is what 11a does. The lock changes only what "at the lock" says.

| State | At the lock | Capital: small, exact, a cent over, large | Advance | Dividend |
|---|---|---|---|---|
| Being formed, set up, no desk yet | nothing | any sum | taken; (1) | refused: nothing earned |
| At work, nothing waiting | nothing | any sum | taken; (1) | up to what it has earned and can spare after bills, promises and orders |
| First bill unpaid; first draw missed | suspended | any sum | refused | refused |
| Suspended: a bill, a draw, tax late, no review, agreement run out | stays | any sum | refused | refused |
| Winding down | nothing | up to what is lacking; a cent over refused | refused | refused |
| Wound down | nothing | refused: nothing lacks | refused | all it has over its tax |

- **Bank at or over its 15%**: what is lacking is taken and does not count; a cent over it is refused if it raises what counts. Under it, a sum counts to the cent as before. No new holding is taken by what only pays bills.
- **Restart**: refused while anything would suspend the desk again at the same lock. After one sum (what is lacking is enough) the bills are paid the next month, and a restart then lasts.
- **Two orders in one month**: with an exit no money order goes, either way round. A policy that drops the review is refused beside a dividend or an advance. A dividend is set aside before the desk lends.
- (1) **Inherited, the same for every line**: an advance past its collateral is refused at 11a as "Reg W", told to the player, and leaves the books as if never asked (asserted). For Stage 34: the shared advance could be measured at signing for all lines.
- `distributionCeiling` says the dividend column in every state (M2, asserted in each).
- An order to restart and an order of money do not go in the same month (the shared rule for a case with an order pending).

## Each point and its test
| Point | Repair | Test |
|---|---|---|
| F1, N1, the class | Table A, "mended" | `community-readers`: "the figures that say how good the loans are" (3 routes, 14 to 30 months, both scopes, against the ledger; examiners, assessment, credit rule, credit screen; loans by account) |
| B1, B2, M1 | `settle.ts` `runoffFunding`; `wanting` counts the bills of two months while something waits; `mayRestart` in `lifecycle.ts` is the lock's own test (`finding`) | `community-owner`, the table: 9 states x 11 orders x 3 cases, played through the month, saved and loaded; then the cure |
| B3 | `welfareCount` reads the bank's money at the last close with the month's own order; `mends` leaves out what is lacking | same, "while the bank stands over its 15%" |
| Dividend, advance on the way to a suspension; a policy without review beside them | `ownerBar`, `acceptable`: refused at the signature | same; "settles whatever was signed for beside..." |
| M2 | `dividendRoom` is both the rule and the view's ceiling; `available` leaves out promises and unpaid bills | same, in every state |
| Late tax | rule was right | "whose tax waits...", with checks off, since its cash is taken by hand |
| q2's untested places | none needed | missed draw, late tax: `community-owner`. Set-up on an agreement about to end, date in each close, unpaid bills in a trial of the group: `community-cash`. Late loans in the examiners' and the assessment's figures: `community-readers` |
| Unknown field on a saved desk or close | refused on load (`community-validation.ts`); on a holding the replay refused it already | `community-cash` |

**Open: one guard is not proven by itself.** Late tax loaded with cash in hand (`entity-validation.ts`, `end > ...`): such a save is refused, and a test says so, but it is refused with the guard taken out too. Another check comes first; I did not find which. The error is therefore not in `errors.json`.

## Checks
- Shared tree: 17 files, 337 tests passed (all `community-*`, `save`, `economy-game`, `organization`, `insurer-authority`, `capital-markets-exit`, `reporting`, `policies`). **No pinned hash moves.** One assertion was added to `community-owner` afterwards; its group passed again in the copy. Typecheck of `packages/sim` and eslint on my files: 0.
- Deliberate errors in the experiment copy: 25 of this round's caught, and the 2 older ones whose text changed. Two left: the open one above, and "money for bills stopped by the limit", whose guard was a second copy of the first and is gone. `errors.json` has 126. The other 99 older ones were not run again; each `from` occurs once.
- Reviewers' scripts on the tree: `cure`, `cure2`, `curelimit`, `curelimit2`, `near`, `home`, `f1` and `s31/m1/stuck`: every sum accepted settles, a waiting draw is paid, a restart is accepted.
- New probe `probes/owner.mts` (random orders, 60 months, limits of 3% and 15%): 9 runs, no mismatch. Its first version gave offers to a desk with no team yet and was refused for it; it now starts after the hire. `play.txt` has 8 runs of it.
- No existing test changed. Not run: whole suite, other play probes, W13.

## Files outside my own, each a small edit
`businesses/{settle,lifecycle,selectors}.ts`, `corporate/reporting.ts`, `game/{supervision,views}.ts`, `game/month/credit.ts`. In `community-view.ts` my two lines stand beside unit b's edit.

## For the records
- Replaces 9.30.14: while suspended, any sum; in a runoff, what is lacking at the last close.
- Default taken: while a bill or a draw waits, "lacking" holds the bills of this month and the next. Without them the bills eat the money first and the draw waits for ever (M1). The other course is to pay waiting draws before bills.
- Default taken: a dividend is held to what the corporation can spare after a month's full costs, its promises and its orders. The other course is to find out at 11a.
- Late community loans now count in the bank's share of late loans, which can hold lending; a game with no such desk is unmoved.
- New in the view: `community.lacks`.

**Time.** 42 minutes, two over: the table by play about 15, the readers 6, the deliberate errors and waits about 12.
