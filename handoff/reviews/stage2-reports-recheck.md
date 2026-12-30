# Stage 2, unit C: recheck after the corrections

Rechecked `426bd44b` (join-stage-2b); the unit's change is `b5c77f13..05400b41`. Every changed line was read. Scripts and outputs: `reviews/c-scripts/`. `r3` is left clean.

**Verdict: PASS.** All five points are mended, no further lender was found, and nothing was found broken. Three small remarks at the end need no correction before the stage closes.

## 1. The findings

| | Result | How shown |
|---|---|---|
| 1. Cash sources (3.3) | Mended | 13 sources renamed in a copy, one or two at a time; each posting was refused by name in the nearest tests (list below) |
| 2. Silent election | Mended | An amber `cblrLeft` that names the missed tests. The play that was silent before now gives it. In 420 random months no alert came where none was due, and a bank that was in the framework still gets the old red one |
| 3. Save altered in two fields | Mended | The same altered save is now refused |
| 4. Last close and position tied | Mended | The line taken out again: `leverage-framework.test.ts` now fails |
| "Repaid" | Mended | A note that losses ended reads "Written off" while a safer one is owed (`pools.test.tsx`) |

- **Renamed and caught:** `insurer.estate`, `trust.failed`, `common.retire`, `processing.termination`, `swaps.trading`, `property.rent`, `merchant.recovery`, `underwriting.agency`, `community.recovered`, `mortgage.buyout`, `syndications.passed`, `preferred.premium`, `staff.paid`. The last was caught from a test of the web app, so the watch works there too. `loans.matchedOpening` no game can post, and a new test holds that.
- **Limit:** the watch asks only what some test reaches. The engine's own check at each month's end covers the browser tests and `sim:run` besides.
- **The shipped build.** I built it. In `engine.worker` the posting function has no watch in it at all: the bundler removed it. The host is made with the checks off, so the three new checks are carried and never called. No cost in play.
- **The six mortgage sources** are fairly placed as operating: fees passed through, a partner's share, a loss, and a claim on the insurer (account 1690) paid and collected a month apart.

## 2. Companies that lend

**No other lender was found.** I opened 20 of the catalog's 21 companies, alone or in four groups, and played each at work and then 48 months or more after being told to wind down. The insurer would not open in my group; it was in one of my groups in the first review, and holds bonds, not loans.

- About 2,500 reports, month, year to date and trailing, tied to every company's own ledger in allowance, provision and net losses, also after reloads.
- I listed every asset account each company carried. Loans stand only on 1471 (leasing, both kinds), 1472 (the dealer) and 1476 (community lending, both kinds). All are counted.
- The dealer with $721,000 to $775,000 lent also ties while suspended, and after a reload.
- After winding down, these companies stay in "runoff" in my runs with their loans gone; none was seen under another status.

**What a player sees where a schedule does not tie.** I took the dealer out of the list and the payroll out of the placed sources, in a copy, and played the dealer's game.
- With the checks on, the month stops and names both faults.
- As shipped, the game plays on, saves, loads to the same game, forecasts, and opens its reports, organization, business and profit views. The reports carry the uncounted $746,971.87.
- Regulatory schedules and Performance then say how much of the companies' loans and allowance is not in the figures, and that the balance sheet has them. The other pages say nothing, which is right: their figures are whole.
- The new checks are not asked when a save is loaded, so they cannot cost a player the game.

## 3. What the mends may have broken

- **Elections.** 14 more random games, 420 months and 159 reloads against my own model: order, page, status, counters, buffer and alerts agree. `cblrBars` now asks the last close, and gives the same answer in every sound game.
- **`lossDetail`** no longer throws; its net is now the credit records' own, tied to the summaries by the check.
- **`cashGroup`** moved to a file of its own, unchanged. Nothing imports it from the old place.
- **Tests.** 54 pass in the seven files nearest the change.
- **`RULE_VERSION`** is raised to 65, as was asked.

## Small remarks (none needs a correction now)

1. **A name that ends in `.repaid` or `.borrowed` counts as placed.** A new source called, say, `loans.repaid` would go to borrowings unasked. The rule is older; the watch inherits it.
2. **A written off residual can still read "Repaid"** once every safer note has been paid and the pool is kept only for advances its servicer is owed (mortgages). By reading; rare.
3. **The new alert says "it missed a test:"** also where it lists several.

## Not checked

The whole suite, types, lint, browser tests and timings; the pages by eye. The three checks add a little to each month where checks are on, which I did not time.
