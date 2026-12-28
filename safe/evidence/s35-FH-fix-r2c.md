# fix-r2c, correction round 2 (recheck-r1c.md). READY
Copy side/fix-r2c; `git diff` and three new files in `apps/web/test/`: limits-held, figures-pages, figures-records. No month, save, pin, budget or timeout touched: `save` and `economy-game` pass as they are. `ndfi.ts` changes only by moving its count into a function that the month and the view both call.

1. **Home and a company that is over.** `figures-over` asks for the line, once and with its link, until the money is home, and for none after. Both halves shown to fail.
2. **One house.** `promisedByHouse` (`ndfi.ts`) is the engine's own count; `files-view.ts` reads it. Name: "Most promised to one house, its funds and finance companies together"; finance companies now show their house too. The same fault was next door: "Promised to all" left out lines that failed and counted a small asset-based line at its size, where the engine counts every borrower at the largest line of the terms; now the engine's count, and said so.
3. **The nine limits**, each tried under, at and over by orders or renewals signed (`limits-held.test.tsx`; words in `risk-lines.json`, `bars` and `terms`):
   - promisedOne (abl, warehouse): a line of the terms a cent over it: none opened or renewed for anyone; at it: renewed.
   - promisedOne (one house): over: nothing new for that house, others renewed and opened; at: renewed. A line of the terms over it by itself bars all.
   - promisedAll: less than a line's room: none opened, renewals go on; over: none opened or renewed, but asset-based renewals go on.
   - clientOne: a line and a placement over it: no credit to anyone; at it: given. clientAll: no room or over: no new credit; room for a placement alone: that is given.
   - issues: no room or over: no issue bought; one that lands on it is; a sale of a company is taken all the same.
   - welfare: to the cent; at it a corporation still lends on what it already has. swapsYear: to the cent; the 13th month drops out.
   - ledOne: bars nothing: at and over it the next loan is led, kept inside it. boughtParts: the rule proposes nothing; the player's order is carried out.
4. **Errors.** The reviewer's 21: all caught, the pages of Participations and Material loans drawn whole. My own 58 new ones over Risk, Capital, Structure, Records, Reports, Home, the list, Forecast, Industry, Storms: 14 survived at first; tests written; all 58 now caught. Lists and logs: s35/fix-r2c (`mut21`, `own`, `own2`, `own3`, `n6`, `f6`). Weak tests: the month a business stops comes from the forecast's own months; empty cells and the row for the other books are read; Home's "earned" is tied to each company's own ledger; the most of a part is asserted.
   **A wrong figure found and mended:** Corporate > Dividends, "What limits it": "Paid out of them already" showed this quarter's dividends beside four quarters' earnings. Now "Earned in the last four quarters", "Paid out in them", "Left of them, a quarter at the least", "Paid out this quarter" (`record-tables.ts`, one line; fix-r1a and fix-r2b change others).
5. **Before the first month** both limits (files and client banks) and the interest on a new line say "Not measured yet", with no $0, 0% or "At most".
6. **One name** on Material loans: "The bank's own limit on one borrower", also in its topic, the alert, the stop and the change list.

**By default:** the desks' limits stay those the last month opened with, and say so (r1c's choice). So an order signed now is judged on this month's capital: "Inside" by a hair may be refused (seen once: $14.21M told, $14.13M used). Other course: today's capital, which then differs from the desk's own record.
**Existing tests changed:** `risk-lines.test.tsx`: the new field `each`, and the words "no room for another issue" where it asked for "At the limit"; as strict. `business-games.ts` exports `enter`.
**Join:** the patches of fix-r1a and fix-r2b, as they stood, both apply on mine; with both in, 105 of 105 in eight figures files (Structure and records among them; `figures-risk` was not run there). None of my tests is known to fail on fix-r1a's version.
**Red in the joined tree, not mine:** three browser tests (`files` 1, `sponsor` 2) want "give orders..." where the page says "Give orders...". fix-r2b has mended them; with its patch, 4 of 4.
**Screenshots that will differ:** `lending-material-loans` and `-file` (names); any of a lending desk's page or Risk > Limits with a business.
**Checked:** types of config, sim, web; lint of my files; 189 tests of my files, 468 of sim and config, 618 of web round them; browser (5204) risk-lines, files, sponsor, syndications: 10 of 13, the three above. Looked at Limits and a desk's page, dark only.
**Not run:** the whole suite, `visual`, other browser files, timing, supplied data.
