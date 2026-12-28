# Review of fix-r3 (last small correction of F to H): FAIL. 1 blocking, words on a screen the change did not reach; the change itself holds
Copy side/rev-r3, tree f2f5ea21, put back (same tree, no diff). Base c9c2167e exported to s35/rev-r3/base. Probes, saves, texts, pictures: s35/rev-r3/ (`probes/`, `saves*.txt`, `edge*.txt`, `low*.txt`, `close*.txt`, `mood62.txt`, `parts2.txt`, `cb.txt`, `same-*.txt`, `board.txt`, `conc*.txt`, `time.txt`, `look*.txt`, `look-*.png`).

## The five points
| Point | Verdict | How I know |
|---|---|---|
| 1 "Ask for a smaller sum" where no dollar is taken | GONE on Home, the page and the form; **STILL THERE on Corporate > Structure** (below) | My own game by orders alone (marketing at 1.5%): confidence 40.2 in months 66 to 68, a company of the holding company and one of the bank, one at work, one stopped. $1 refused, and the words say so. Browser too |
| 2 "Next month" | GONE | 275 states told and played on by one payment (reviewers' saves, my games, sums signed from 1% to all of it, for itself or another, shares sold). Next month named in 86: one payment did it in 84. At the very edge ($2 less and it is not named) it held in 6 of 6 draws. The other two: note 2. Never named of a company of the bank; there "in the months to come" was true at every floor on liquid assets tried (some 25, on five saves), played on for up to 25 months |
| 3 The board's record | GONE | All 38 games, 13 months each: 56 rows say "It holds", each unexpired, accepted and waited for. Two unexpired ones not said: both refused by their regulator. The reviewers' saves: one row, of this month's order, true |
| 4 Concentrations and Limits | GONE | Recomputed from the contracts, about 390 closes: fund desk (funds, finance companies, both; lines of $2M and $0.5M), asset-based, warehouse, two failed borrowers each, then closing to the end. At risk, of capital, of its limit, for one and for all: none wrong, about 190 of them where count and risk differ. The desk's page has the limit's count |
| 5 journeys.spec.ts | GONE | 9 of 9 alone. Escape: a window no press closes still fails. "First people at work": as strict (still "Not yet" first, "Yes" within 8 months, a person or more), and it now reads the month played |

## The engine side
- **Nothing moves.** 25 saves: state hash the same before and after asking; closings played 9 months beside a twin never asked: same hash each month; played months and forecasts of 12 and 36 months the same as c9c2167e to the byte.
- **Closing form**: 370 lines of answers over 9 months a closing, each equal to c9c2167e's. The only answer that differs in the whole comparison is the new word for low confidence.
- **The projector is left as found**: `payIn` twice, between two forecasts, after another state's asking, and `groupMoney` around it: same answers.
- **Time** (best of 5, turn about, twice): within the noise. Supplied data, two that wait: 1.66 and 1.52 s before, 1.45 and 1.75 s now; invented, four: 1.81 and 1.54, now 1.63 and 1.89; one: 0.1 to 0.6 s, both.

## BLOCKING
1. **Corporate > Structure tells the opposite of the company's page.** Month 66 of that game (saves/low-66; `look.txt`, 302 to 314), confidence 40.2: "No capital can go in now. The board says it is too large for the bank. Ask for a smaller sum, or for one that pays back sooner", for all three companies, and the same of a loan of the bank to two of them. $1 is refused. The company's page says "it agrees to no sum, however small". `group-money.ts:165-166` passes `mostAtOnce`'s `bar` on as it is; `group-words.ts` (`roomTexts`) words it. This is r2b's blocking 1 word for word, in the same state, for the same order, on the other screen that signs it. Older than this change and in the group-money unit; the builder named such orders only in general ("any other order the board refuses by that word"). Mend: the same own word under the board's bar, for capital and loan.

## NON-BLOCKING
2. "What it lacks can be paid in next month" failed once by play (month 62 of my game, confidence 52.8, another's order signed): the quarter closed with a new breach of the board's interest-rate limit, confidence fell to 45.4, and the board let in $139,733 of $153,234 owed. So in 10 of 13 draws of that month; of the bank’s own company "in the months to come" was untrue then for the same reason. Not blocking: the bank stood inside that limit as it was told (14.92% of 15%), a forecast measures none (a breach already there is carried), the next page tells the new sum, and nothing could be signed meanwhile. Home says "As things stand"; the form's `busyNext` and `signedShort` do not, and should.
3. New with this change: of a company of the bank whose floor leaves nothing to spare, the form may now say "Close it instead ... what its owner has carries that to its end" (true: played, over in 20 and 23 months), and the closing page then says for 8 months "as things stand its owner will not have the money". That page's answer is the old one (first month's purse), which a committed test holds and the builder names. Met only with the floor raised by hand to about 43%.
4. Under the bar with the bank also short of capital (month 67), only the confidence is named; the other bar is told once that is mended.
5. "Hand it to an outside company" still says "Ask for a smaller sum" (the builder's own note).
6. No test I ran holds two figures that are right today: the desk's page against its limit where lines are smaller than the largest (`files.tsx:162`, `promised` for `counted`), and a failed borrower before its line's date in "most with one" (`files-view.ts`, `promisedOne`). Nor the red in "Of its limit".
7. A sale of shares that never settles leaves "in the months to come" untrue for that one month (owner--51); the next page says so. Known.

## Tests
The five changed files with `save` and `economy-game`: 425 of 425. `owner-asks`: the two states replaced ask the same, and the old ones are now played to their end; `restart-words` allows more only for its new rows. Deliberate errors: 11, 7 caught (next month always, a bank's company named, no daily books, the old word, an expired minute, at risk by the count, of its limit by the risk). Not caught: the three of note 6, and the minute's own month in `holdsFor`, which the other conditions cover.

## Not run
Whole suites, types, lint, `visual`, other browser files, light theme, 200%, the browser on supplied data, the Escape race under load. Restricted owner: by play only with an empty purse (owner--65); with cash, by the builder's log alone. Insurer, broker-dealer, investment bank running dry. The other builder's work in the tree was not reviewed.
