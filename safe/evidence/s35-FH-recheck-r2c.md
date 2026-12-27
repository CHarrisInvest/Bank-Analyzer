# Recheck of round 2, fix-r2c (the limits, one house, what the figures files hold): FAIL
Tree c9c2167e, put back (same tree, no diff). Probes, logs, pictures: `s35/rev-r2c/` (`old-zz-*`, `*.txt`, `mut*.log`, `browser.txt`, `hash-*.txt`).

| Finding of recheck-r1c | Now | How I know |
|---|---|---|
| 1, a company that is over, on Home | GONE | `figures-over` passes; it asks for the line until the money is home, and for none after |
| 2, one house too small | GONE on Risk > Limits and the desk's page | `promisedByHouse` is the engine's own count. Mixed desk, limits moved, 52 months in three modes: no house took a line past the limit, none was renewed past it. The mend beside it breaks another screen: new finding 1 |
| 3, "nothing new" untrue of two limits | GONE | Read against each rule in the engine; `limits-held` signs at, under and over, and passes. My own play: `abl`, `ndfi` (mixed, specialty), `warehouse`, client banks, 12 to 52 months under manual, policy and delegated; issues in the three modes at four limits. No sentence was contradicted by what the month did on the limit that month used |
| 4, what the files let through | The reviewer's 21 GONE by the builder's log (not run again); the kind STILL THERE on Corporate's records | New finding 3 |
| 5, $0 before a first month | GONE | Four lines, built and with a partner, month by month: "Not measured yet" and "It has not closed a month yet", then figures. Risk leaves the rows out until then |
| 6, one name for the own limit | GONE | Page, topic, alert, stop and change list; no "on one loan" left on a screen |
| No month moved | PASS | `save` and `economy-game` 34 of 34. A mixed fund desk to month 70 with renewals, a failure and the own limit moved, beside tree 5b11773f: 13 hashes of the whole state, all the same |
| Dividends, the four new rows | RIGHT | Recomputed from the ledger and the orders, months 0 to 24, the bank (from its first month on) and the holding company, which had paid nothing out: equal to the dollar I printed. The note over them is not: new finding 2 |

## New, BLOCKING
1. **Risk > Concentrations now says more is at risk than is.** `files-view.ts:169` (`promised: files.length * t.limit`) goes through `line-rules.ts` to `LineRules.tsx`, `LineConcentrationsPanel`, under "At risk" and "Of the bank's total capital". It is the engine's count for the limit, and right under Limits, where the words say so; it is not what the bank may lose, and Concentrations has no word of it. Before this round the figure was what is lent and promised. All at the terms the launch proposes or the desk's worked example:
   - In the browser (`collateral`, 24 months on): lines of $2,000,000 and $898,658; told "At risk $4.00M, 24%". It is $2.90M, 17%.
   - Asset-based desk, $2M lines: $18.0M and 62% told, $14.7M promised (month 49).
   - Fund desk closing: "$1.00M, 4%" for months while one failed borrower is left with $0.02M to settle.
   Added in this round to mend something else. `figures-risk` pins the wrong figure as right.
2. **"The least of these is the most it may pay" is untrue** (`corporate-records.json`, `notes.limits`, over "What limits it", on Dividends and on the dividend order). "Left of them, a quarter at the least" holds a dividend back only when the capital buffer is short (`payout.ts:66`, `remaining`); a bank with its buffer whole is not held to it. Played: row $0, $1,000,000 asked, declared and paid; row $345,722, $1,500,000 asked and paid. "Paid out this quarter" and "Bills due", both $0, stand among "these" too. The sentence is older than this round; the round renamed the rows it speaks of and did not set them against the rule. The table of limits above it is right, so it misleads but bars nothing. One sentence mends it.
3. **Nothing holds the figures of Corporate's record tables but those named in earlier lists.** 40 errors of my own, none on an earlier list: 25 caught, 15 not. Of 10 in `record-tables.ts`, none was caught, and only two test files read those tables (one checks names and units alone; no browser test names these rows). In "What limits it", the table of this round: By law, By its capital buffer, Declared and not paid yet, Cash it could pay with, each showing another row's figure. Also: ordinary and special dividends a share swapped; interest owed on a contract; cost and worth of notes held; the buffer the bank needs; the value of a share; the part an owner holds. I judge it blocking for "What limits it": four rows of one table that an amount is signed by, so no single remote cell. The figures themselves are right today where I recomputed them (the four new rows); the others I did not recompute.

## NON-BLOCKING
4. The other five not caught, each one cell or a color: the holding company's "Since January" (the quarter's sum passes); the most of a dividend policy on Home; the house of a finance company in the desk's list, new in this round; a failed asset-based borrower counted in the largest; the red of "Of its limit".
5. The limits are those of the last month's opening, as the page says. In my games what was told and what the month used parted in about one month of twenty; once a line was opened in a month told "none is opened until there is" (asset-based, month 48). The builder's declared default.
6. Two rows of one asset-based desk can disagree: "A line it has may be renewed" (all) beside "none is opened or renewed for anyone" (one). Each is true of its own limit. By reading, not met.

## Caught, of my 40
Structure 4 of 4, Forecast and Industry 4 of 4, Storms 4 of 4, Reports 7 of 8, Home and Delegation 3 of 4, Risk and the desks' pages 3 of 6, Corporate's records 0 of 10.

## Not run
The whole suite, types, lint, `visual`, timing, supplied data. Limits on welfare, swaps, loans led and parts bought: the committed tests and the code alone, by hand mode only (the engine's rule for each reads no mode). Browser: `risk-lines` and `files` 6 of 6 and one game of mine; not `sponsor`, `syndications`. One old test, `group-money` "without an order it stays as it is", ran out of its 30 seconds once under others' load (41 s) and passed alone.
