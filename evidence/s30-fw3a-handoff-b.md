# Stage 30, correction round 3 (all unit a's)

**The four points are done. Point 5 waits for the owner: nothing in it is changed.** No saved field and no figure of config changes. No pinned hash moves.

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
- 21 deliberate errors, 21 caught, on the last version. `errors.json` has 147 (146 before the Concentrations screen): two older ones had lost their text; one is replaced by a new error, one rewritten and caught. The other older ones were not run again.
- `probes/samemonth.mts TREE TEAMS ROUNDS`, two runs in `play.txt`: 1 and 20 teams, 30 pairs taken to the cent, 30 refused a cent over, no mismatch. r1's `npa` and `drawn`, r2's `unpaid2` and `pro` agree. r2's own `samemonth` now stops at its second case, because the engine refuses what it signs.
- Not run: whole suite, other play probes.

## Point 5: a save the game writes and does not load. Before the owner; not mended
`bank/capital.ts:369`: the bank's other assets are what is left after its corporations' cash and holdings, but it carries each at its worth, net of what it owes. So what a corporation owes comes off risk-weighted assets, cent for cent. The load check (`profit.ts:1202-1204`) allows a negative weight only where a corporation is worth less than nothing.
Scripts, run from `packages/sim`: `w3/trace.mts`, `w3/unloadable.mts`, both `TREE TEAMS MONTHS`; `w3/others.mts TREE LINE TEAMS MONTHS`. The code before this round does the same.

| Company the bank owns | Reaches the refused save? |
|---|---|
| cdc | **Yes**: 20 teams, 4 months. Not with 20 and 2, 5 and 3, or 1 and 12 |
| swapOffice (an earlier stage) | **Yes**: 20 teams, 4 months |
| securitizationOffice | Not reached (20, 60, 150 teams). Other assets do fall below nothing (-$2.5M), but its owner's money was refused once it was suspended, so the state that fails did not come |
| leasing, merchantSub | Not reached: they owed nothing in these runs (20 and 150 teams; 20) |

Insurer, dealer, underwriter and agency companies belong to the holding company, and advisory is deducted whole: by reading they are not in this figure. They were not played.
No test, error or `play.txt` run is written for this point yet.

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
