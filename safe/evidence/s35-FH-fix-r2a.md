# fix-r2a: correction round 2 of Corporate > Structure and Ratings
Copy side/fix-r2a on tree ace6f4e6; `git diff` is the change (9 files). No month, forecast, pin, SAVE_VERSION, budget or saved sentence moved: only the read model `groupMoney` and words.

| Finding | Mend | Held by |
|---|---|---|
| BLOCKING 1 | `follow` (group-money.ts) plays on until every signed order has come or will not, and stops early only where something is unpaid again after the last cash. What is told is the run of free months from then. Of the sizes tried the smallest that does most is told | `owner-debts.test.ts`: loan, a free month, a shortfall, then the sale: same month told each month until it settles, one size smaller is not enough, then free to the end of the year promised |
| BLOCKING 2 | `signed` and what it comes to are told wherever the holding company's own cash does not pay its year ahead, owing or not. "More has to come" is said only where nothing is signed. Too small a sale: "its cash lasts until {month}, unless more comes by then" | same file: owing nothing, every month from signing to settlement, and a sale far too small whose month is the month |
| BLOCKING 3 | "It rises one step at a time and never two quarters in a row: only where the quarter before left it as it was while the agency aimed higher already. From D it goes to CCC first, without that wait." | `record-tables.test.ts`: the sentence as a rule beside `review()` from every rating to every other, held and changing, calm and stressed |
| 4, 9 | No sentence says "No other order is needed" any more. "With what is signed it pays its own debts: as things stand, it owes nothing past its date and is free again from {month}." Every way opens "As things stand"; "The cash is due as {month} is played" | same, `group-money.spec.ts` |
| 5 | A sale (or money home) that, played, brings no cash is shut: "As things stand, it would bring no cash." | same, default game, month 38 |
1, 2 (both halves), 3 and 5 were each undone once and their tests failed; the wording of 4 and 9 was not undone.

The reviewer's case: 35,000 shares are drawn up beside the loan (it was 120,000), told free from October 2029 in all four panels, and so it was, in the browser too (`s35/fix-r2a/told.txt`, from before the last rewording; `look/`). Three random runs of loans, notes, sales, money home and dividends on 12 saves (`seq.mts`): 294 pages set beside the game played on. No page asked for more beside a signed order or left one out. Where a month was told, it was the month in 173 of 179. The other 6 are sales whose price was gone, or back, in the month they settled: known only then.

Time of `groupMoney`, ms before and after, same saves: supplied data owing 1305/1313/1071 and 1518/1186/1146; way signed 827/754/777 and 943/758/688; beside a loan 1084/1008 and 1081/1123. The reviewer's case on invented data 245 and 451: it stopped too soon before. A refused dividend now takes one month of play, not twelve.

## By default
- Signed money is not told on this panel where the holding company's own cash already pays its year: nothing is asked for there, and ordinary dividends would fill it. Other course: always.
- After the sale has settled the page may say again that its cash does not reach the whole year ahead: true, and older.
- A sale is not told to be needed in full or sure to be sold: a price can be gone at settlement.

## Existing tests changed
`owner-debts.test.ts` and `group-money.spec.ts`: "No other order is needed." became the new sentence, anchored at its start in the first; one phrase lost a comma. `record-tables.test.ts`: the new sentence. No check removed.

## Checks
Types of config, sim, web; eslint of the files changed. Vitest: 11 web and config files 227, owner-debts 10, sim's 38 files naming ratings with `save` and `economy-game` 824. Playwright: group-money 4 and corporate 10; group-money 4 again after the last rewording. Looked at Structure, dark and light.
Not run: whole suites, `visual` (Ratings and Structure will differ), findings 6, 7 and 8, left as told.
