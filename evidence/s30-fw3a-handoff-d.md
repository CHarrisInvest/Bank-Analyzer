# Stage 30, correction round 3 (all unit a's)

**The four points are done. Point 5 is mended as the owner chose (A): the load check alone; see the end.** No saved field and no figure of config changes. No pinned hash moves.

## What changed, and the test of each
| Point | Where (`packages/sim/src/`) | Test |
|---|---|---|
| 1 Workouts: loans, nonperforming, ratio | `game/workouts.ts:274-280`: this line, and the earlier desks outside the grid (fund, asset-based, warehouse, and loans to other banks, which stand in the same list): two terms each | `community-totals` |
| 1 Credit screen, drawn and promised | `businesses/community.ts:98-102` (`drawnByFunds`), `game/credit-views.ts:248, 266`: this line's draws are in; a fund's installments are in neither | same |
| 1 Loans kept one by one, "of loans" | `game/material-views.ts:182-183`: all loans, the earlier desks' too | same |
| 2 The four guards | none needed | `community-guards`: the bank's desk and its corporation each: capital before the order (lock), capital once funded (11a), a run (its score set, so that it begins as the month opens), a hold (lock). With each, that nothing is lent; and once that the loan is made with nothing in the way |
| 3 The 15% | `community.ts:138` (`fresh`), `:153` (`takingOn`), `:275`, `:281` (the room at the lock); `community-view.ts:32` (the room shown is the room the lock gives) | `community-guards`: to the cent and a cent over, either way round, with a housing fund too; a policy and a department head give way; a full limit and nothing new; the holding company's holdings do not count; the same count at the signature, the lock and after settling |
| 4 Tax records | `businesses/books.ts:184` (`taxMoved`, the insurer's own comparison, moved), `insurer.ts:308` (calls it, accepts what it did), `entity-validation.ts:239` | `community-guards`: all of `unpaid2` and more refused; every month of a game with a year's end, a loss year, a refund and a close saved and loaded, packets too; tax late |

## The list behind the test of totals
Found by searching the selectors, the read models and the screens' own sums. 24 months of one bank with fund, asset-based, warehouse and community loans, late ones of both kinds at once, part-drawn ones and a housing fund, each month against the ledger and the registers:
- **All loans:** monthly summary (Home, Forecast, recap, strip), Home's ratio to deposits and allowance, Credit quality, Workouts, Loans kept one by one, Capital (net of fees not yet earned), Funding, statements (ratio, allowance, loans by account), business plan.
- **Late:** Credit quality 30, 60, 90 days; Workouts loans, assets, ratio; Capital past due; statements' noncurrent share; examiners' and assessment's figures.
- **Promised and drawn:** Credit quality.
- Not in the test: county, office, customer and product tables, which are no totals of the bank; `governance.late`, held by round 2's test.

## Checks
- 26 files, 489 tests passed in the main tree (`community-*`, `save`, `economy-game`, `organization`, `workouts`, `material`, `credit*`, `reporting`, seven `insurer-*`). Types and eslint: 0. No existing test changed.
- 21 deliberate errors, 21 caught, on the last version. `errors.json` had 146 here (149 at the end of the round): two older ones had lost their text; one is replaced by a new error, one rewritten and caught. The other older ones were not run again.
- `probes/samemonth.mts TREE TEAMS ROUNDS`, two runs in `play.txt`: 1 and 20 teams, 30 pairs taken to the cent, 30 refused a cent over, no mismatch. r1's `npa` and `drawn`, r2's `unpaid2` and `pro` agree. r2's own `samemonth` now stops at its second case, because the engine refuses what it signs.
- Not run: whole suite, other play probes.

## Point 5: a save the game wrote and did not load. What was found (the repair is at the end)
`bank/capital.ts:369`: the bank's other assets are what is left after its corporations' cash and holdings, but it carries each at its worth, net of what it owes. So what a corporation owes comes off risk-weighted assets, cent for cent. The load check (`profit.ts:1202-1204`) allows a negative weight only where a corporation is worth less than nothing.
Scripts, run from `packages/sim`: `w3/trace.mts`, `w3/unloadable.mts`, both `TREE TEAMS MONTHS`; `w3/others.mts TREE LINE TEAMS MONTHS`. The code before this round does the same.

| Company the bank owns | Reaches the refused save? |
|---|---|
| cdc | **Yes**: 20 teams, 4 months. Not with 20 and 2, 5 and 3, or 1 and 12 |
| swapOffice (an earlier stage) | **Yes**: 20 teams, 4 months |
| securitizationOffice | Not reached (20, 60, 150 teams). Other assets do fall below nothing (-$2.5M), but its owner's money was refused once it was suspended, so the state that fails did not come |
| leasing, merchantSub | Not reached: they owed nothing in these runs (20 and 150 teams; 20) |

Insurer, dealer, underwriter and agency companies belong to the holding company, and advisory is deducted whole: by reading they are not in this figure. They were not played.

## Found and not mended
1. **Examiners' classified loans and the assessment's nonperforming loans leave out late loans of the earlier desks** (`supervision.ts:99`, `assessments.ts:98`: `pastDueByProduct` reads the grid alone). From before this stage. In the test's month 25, $246,339 for $823,180. These feed ratings and the premium. The test holds what they do say, with a note: whoever mends it changes two lines there.
2. (The Concentrations screen, first listed here, is mended: see the end.)
3. **Leases, by reading only:** the lease desk's investment stands outside the grid, and Workouts, Loans kept one by one and Credit quality do not add it.
4. **securitizationOffice:** suspended with a bill unpaid, its owner's money was refused in every run. It may be stuck as the cdc was (round 2, B2). Seen, not traced.

**Time.** 10:48 to 11:12 UTC, with the restart inside it.

## Added on the coordinator's word: the Concentrations screen (point 1)
- **Repair.** The sum moved into the read model: `byKind` of `game/credit-views.ts:79, 261`, each kind of lending the bank holds and "Community development funds" as a kind of its own. `Concentrations.tsx` shows those rows and divides by Credit quality's own total. `LOAN_KIND_NAMES` in `labels.ts` names the row. The layout and the sentence under the table are as they were. No row for a kind the bank holds none of. Nothing saved changes: it is a view.
- **Test.** `community-totals`, in the same scene, each month: the rows add up to the ledger's loans, this line's row is its own account, and a bank without such loans has no such row. Shown to fail without the repair; in `errors.json` as "concentrations leave this line out".
- **In the browser**, on invented banks: without these loans three rows (60%, 13%, 28%); with $733K of them four rows (58%, 12%, 25%, 5%). Pictures: `w3/conc-with.png`, `w3/conc-without.png`. Shares are shown in whole points, so what is shown may add to 101.
- **Searched** in `apps/web/src`: every `reduce(`, `sum(`, `total(` and `sumOf(` outside the deposit screens; every use of `.products` or `.family ===` that filters or adds; every read of a loan or late-loan field. Concentrations was the only one that adds up products or families and divides by, or calls it, all loans. The other sums of loans are of something else: Pipeline and Tier allocation (the month's applications, approvals, closings), Portfolio (one product's vintages), Markets (the bank's loans in its counties), Industry (the banks listed), Capital (weighted items by group; its loan groups are in the test).
- A committed screenshot, `risk-concentrations`, is of a bank with none of these loans; by the pictures its panel should not change. It was not compared here.

## Point 5, the repair (the owner's A)
**Check** (`businesses/profit.ts`, `leastOther`, above `managementProblem`; used at `least`). Treasury's row may stand below nothing by what the bank's own companies take off its other assets at that close, and no more:
- a company in the bank's risk weights (`bank_sub`): its worth, less its cash and its community loans and deposits, which the capital figure weighs apart. So: what it owes, and the allowance on what it holds, less its other assets.
- an advance of the bank's stands on both books and cancels.
- a financial subsidiary is taken out at its worth and leaves only what it lacks, as `books.ts` and `capital.ts` treat it. The holding company's companies are not in it.

It is all read from the ledgers and the row of that month, kept for every closed month. No figure, saved field, pin or config changes. It is narrower than before in one way: the old bound had a cent of slack for each row, and this has none. One line at the check says Stage 34 returns it to its plain form.

**How it is wider than your wording, and why.** You wrote "what the companies owe, and no more". The allowance on a cdc's loans comes off the same figure in the same way, so the bound has it too; and a company's other assets, such as tax due back, are taken off the bound. Debts alone could refuse a good save of a cdc that holds loans. In the tested state the two are the same to the cent.

**Tests** (`test/owned-company-bills.test.ts`, cdc and swapOffice, 20 teams, four months unpaid, then the money):
- that month: Treasury's row below nothing, the company worth something, the bound equal to its bills, the save and the forecast packet load.
- every month after it, past a year's end: saved, loaded and played on alike, against a game never loaded.
- altered: at the bound accepted, one cent below it refused; another row below nothing refused. In an ordinary month the check asks of the row's capital in whole cents, so the smallest it can hold is the first weight whose capital rounds to a cent (under ten cents); that one is refused.

**Deliberate errors:** 3, all caught. Two are in `errors.json` (the old bound back; no bound), now 149; the third put a cent of slack under the bound.
**Play:** `probes/unloadable.mts TREE TEAMS MONTHS [cdc|swapOffice]`, two runs in `play.txt`, each tried once: no save refused.
**The allowance, in figures** (one team, $1.5M of loans, no debts): the bank's other assets fall from $907,815 to $892,352 as the loans are made. With the allowance of $15,071 added back they are $907,423. By debts alone nothing would explain the fall. **For Stage 34:** the figure is low by the allowance on a company's loans as well as by its debts, so a cdc that owes nothing also makes the filed ratio a little high.

**Checks, point 5.** 27 files in two halves, with another tree's tests on the machine (load 17): 528 of 535 passed and 7 ran past the 20-second limit, none on a result. Those 7 tests were run again and passed. A load takes the same time as before (115 and 127 ms before, 138 and 117 after). Pins unmoved. Types and eslint 0. 13:33 to 13:50 UTC.

## The bound's parts, held after the last review (tests only, 14:04 to 14:08 UTC)
`owned-company-bills.test.ts` has one more case: a cdc of 10 teams with $1.5M of loans and bills beyond the bank's own other assets, each month saved, loaded and played on alike, until three months have needed the loans' part of the bound and the money has come. 4.3 seconds alone; the file 7 of 7.

| Part of `leastOther` | Held by |
|---|---|
| Debts beside cash | the 20-team cases, cdc and swapOffice |
| Holdings | the new case: left out, the save is refused on load ("Invalid management dimension") |
| An advance of the bank's | the same scene, an early month: at the bound accepted, a cent below refused |
| No slack, and no other row | the altered figures of the 20-team cases |
| The holding company's companies; a financial subsidiary | no test: neither comes into this scene |

`errors.json` has 151: "holdings left out of the bound on treasury row", "an advance counted as a debt to others in the bound"; both caught on the last version. No engine change. Types and eslint 0.
