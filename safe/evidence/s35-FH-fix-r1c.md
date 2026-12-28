# fix-r1c: findings 4 and 5 of FH-review-1. READY
Copy side/fix-r1c; `git diff` and seven new test files with one helper in `apps/web/test/` are the change.

**A. Finding 4, a line's own limit called the law's.** Seen first: `collateral`, $2,526,382 "the law's", where Participations says the law allows $3,121,396.
- Cause: one sentence for a figure that is the lesser of two (`abl.ts:73`, `ndfi.ts:76`, `warehouse.ts:63`), of the capital the last month opened with. `risk-lines.json` now says exactly that. The figure is unchanged.
- Every other row set beside its source. The same fault next door: the limit on one client bank is the same lesser of two; now said. What is promised to one FUND HOUSE was called one borrower on Risk; now as on the desk's page. The public welfare limit counts the bank and its companies together; the hold on a led loan may be less by its terms; the note under the table said only capital and the line's terms move these limits, but the bank's own limit on one borrower does too.
- One name for one figure: the pages of the lending desks, client banks, dealers, swaps and syndications take their names and the "At most" sentence from `risk-lines.json` (`limitName`, `limitText`). Participations and Material loans both say "The bank's own limit on one borrower"; Material loans says "The law's limit on one borrower".
- **A wrong figure, older, mended:** with Material loans delegated, Lending > Participations and Material loans showed the player's own set-aside limit ($1,387,659 where $3,469,147 was in force), and "most" of each part on offer was cut by it. `game/material-views.ts` and `game/programs-views.ts` now read the limit in force (`decideMaterial`), as Risk and the month do. Views only.
- Left: the field that sets it is still "The bank's own limit on one loan" on Material loans.
- By default: the four limits measured as the month opened stay so and say so. Other course: reckon them on today's capital; the desk's page and what it was held to in the month would then differ.

**B. Finding 5, the figures no test held.** `figure-table.ts` (reads tables as shown, and the ledgers account by account) and `figures-{group,risk,storms,forecast,reports,home,over}.test`. Each expected figure is summed in the test from ledgers, contracts, the record of storms or the config. States: forming, at work, stopped, closing, out of cash, over with money left, taken over by its state, a payment on the holding company's loan missed.
- The reviewer's 24: 18 now fail one of these files, 2 fail a test that was there, by the reviewer's own run (figures a month early; clients moving in a month), 4 are harmless (below). Of the 16 a player would see, 15 fail; the sixteenth cannot be seen. My own 49 (Structure's table, limits, licenses, reviews, Disasters, forecast lines, Industry, Reports' schedules, Home, Delegation, over, taken over): all fail; one that survived at first (funds of one house) got its test.
- No other figure was found wrong.

**Harmless, with why**
- The close is the earliest of its rows: a row of a forecast carries one close of one month; the test asserts that for every row it meets.
- A month that ends the game asks too: `autoAdvance` ends on failure or removal before any stop. Read though not chosen: `stopReason` looks at `stopOn` itself; it costs time alone. Both by reading; not held.
- A taken-over insurer can renew: none of an insurer's agreements is renewed by an order (`contractsOf` gives them no `by`).

**Existing tests changed:** none. **Committed screenshots that will differ:** `lending-material-loans` and `-file`, both themes (two labels).

**For the join:** my tests call `minuteText`, `waitingOf`, `modeRows`, `answerKey`, `groupMoney`, `Companies`, `WaitsForYou`, `YourBusinesses` as they are here; they hold figures and dates, not sentences. If `minuteText` gains a required field, `figures-home.test.tsx` needs it.

**Checked:** types of config, sim and web; lint of my files; the seven test files (seconds here, one at a time: risk 24, group 51, home 37, forecast 15, reports 16, storms 9, over 16); risk-lines, files, sponsor, syndications, swaps, capital-markets, family-corrections, host; material, programs, policies and five more of sim that read those views; all of config; `save` and `economy-game` 34 of 34. Browser (port 5203): risk-lines, syndications, files, sponsor, swaps, capital-markets, 20 of 20. Looked at Limits, the asset-based and client bank pages, Participations and Material loans.
**Not run:** the whole suite, `visual`, the other browser files, timing, supplied data. The mutation lists and runner: scratchpad/r1c (`mutA`, `mutB`, `mutC`).
