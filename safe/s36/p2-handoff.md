# Piece 2, accessibility: handoff (copy SP/side/p2, `git diff` without HEAD, and 9 new files)
No file of packages/sim is touched: no figure, month, saved field or SAVE_VERSION moves. `save.test` and `economy-game.test` pass unchanged.

**Row 16.** Root: `ui/src/table/height.ts` (`grownHeight`) and `DataTable`. Text at its usual size: the height given, to the pixel. Larger: header and rows get what they had, as many times over, and the toolbar wraps outside of it. Six screens had the height in their own CSS (`tableBox`, `countyTable`): it is now given to the table (`components/table-room.ts`), or it could not grow. A new bank's counties fill the window: `usualHeight` says what that is.
A long list keeps its place and its row in use as the text changes (the focus was lost before when that row left the drawn ones); a table taller than the window moves the page with the arrows and lets the wheel through. Chart data tables: 320px is 20rem.
Table of peers: `wide` per column (`record-tables.ts`), room for the arrow of a sort too. By the coordinator's later word the eight other cut headings and "Banks based here" (two screens) as well; the wider test then found twelve more by a few px in Corporate's records (older tax losses, registration, market in its shares, contracts, expectations, results, news and price, points by factor, campaigns, guidance held), mended alike. The width rule is one pure function now, `columnWidth` in `report-words.ts`.
Trade ticket ran 70 px over the page at 200%, 1280: its five choices wrap (`SegmentedControl wraps`, there alone: in a table it would narrow the column).
**Row 17.** `DecisionPage`: when a draft is gone and the focus was in the bar, "No changes to apply." takes it. The same after Discard.
**Row 18.** `ui/components/HeadingLevel.tsx`: `Panel` is headed at the level it stands at (2 on a page, 3 under a page's own second heading or in a window); `Under`, `SubHeading`. 7 loose h4 use it. Look unchanged.
Charts (`charts/axis-labels.ts`, column and point charts): once the text has grown, names wrap by word, else fewer are written, the current one among them; the chart grows by that, the plot does not.
Alerts: the host adds the business's line, found by the engine's own event of the month, and `alertText` names that. So any family whose lines share a name is mended; `alert-names.test.ts` saw it for the adviser, the outside broker's program and the broker-dealer. Four fixed sentences in `ui/businesses.json` had a name written in; it is a key now (`about`).
**Row 19.** `record-tables.test.ts` (unit of every column of 57 tables, by hand), `held-choices.test.tsx`. 13 deliberate errors, all caught, and one for the alerts.
**Row 20.** `every-screen.spec.ts` (9 tests), `focus-kept.spec.ts` (2; 35 screens that decide). All fail on the build before; the ninth (no heading of any Corporate table cut, all records opened in two games, and every record table there is measured) was seen to fail on the build without its widths.

**Choices by default (other course)**
1. A list bounded by the window (46vh, 62vh) also shows as many rows at 200%, so it may be taller than the window (keep it within the window and show fewer).
2. Focus goes to the status line, its words as they were (back to the control last used; or a new sentence "Applied").
3. Levels, not a hidden second heading per tab (one hidden heading in the Shell).
4. The scrolling list of postings in the Statement's window keeps its height: a window cannot outgrow the screen (let it grow inside the window).
5. Thinned names on a chart are read in the readout and the data table (turned text).

**Existing tests changed**: `support.ts`, `looks.spec.ts`, `tour.ts` waited for the first level-3 heading; a panel's level is now by what stands over it, so they wait for the first panel's or step's heading. `charts`, `components`: only added to. `record-tables.test.ts`: added to, and its listed game and list of tables moved as they were to `test/listed-game.ts`, so that the browser test plays the same.

**Looks.** 296 states (every tab, 9 business pages, the steps of a new bank; 1280 and 1440, 100%, dark): place, size, color and font of every text and the pictures. None differs by this change. What differed: save times, two answers of the engine caught before or after they came, and a few pixels off by at most 2 of 255 in three pictures. At 200% every screen with a table seen in both themes; at 100% in both, as small sheets. Pictures: SP/s36/p2 (`before`, `after3`, `big` = 200% dark, `ledger` = light at both, `sheet*.png`). The 200% pictures are of the version before two last edits (wrapping kept to the trade ticket; same news of two businesses).
These pictures were taken before the wider columns of the later word: record tables stand closed in them. What looks different at 100% by those: the named record tables once opened (1280 and 1440), and the last column of the counties under Network > Expansion planner and a new bank's second step, 28 px wider past the edge.

**Checks**
- Types of ui, config and web, and eslint on every changed or new file: clean.
- Vitest: 37 files of web and ui that name what changed (2,256 tests), then config's 6 files of words, `host`, `save`, `economy-game` (121), `alert-names` (11): all pass. `host.ts` and `SegmentedControl` were edited after the first of these; `alert-names`, types and the browser files ran after.
- Browser: 164 of 164 in 20 files (`every-screen`, `focus-kept`, `interface`, `looks`, `operations`, `risk`, `treasury`, `launch`, `businesses` and others) before the wider columns; after them, on the final version, 40 of 40 (`every-screen`, `focus-kept`, `corporate`, `reports`, `group-money`, `interface`, `opening`; 3.8 minutes on two workers).
- After the wider columns too: 8 Vitest files that name the record tables (116), types of web, eslint on the changed files.

**Not run**: the whole suite; `visual.spec` and the committed images; a real screen reader; the state hashes of `business-games` and `every-line` beside the base (no engine file differs from the index).
**Committed images that differ**: none expected.

**Found and left, for the records**
- **A percent with two decimals stays "Not yet in force".** To show it: Bank > Capital, type 9.45 in "Target for the common equity tier 1 ratio", Set capital. It is accepted and in force (0.0945), but the bar still says "Not yet in force", for good, Discard does nothing, and Continue asks about a draft. Why: `asPercent` (`components/NumberField.tsx`) writes one decimal, 9.5, and the screen compares what the field reads with what is in force. Seen in the browser on Capital alone; by reading, the same comparison stands in Compliance programs and CRA. The helper is also used by Credit quality, Liquidity, Pricing and standards, Tier allocation, Loan sales, Material loans, Interest-rate risk, Securities, Applications, a business's own terms (`DeskPolicy`) and the families insurer, title, lending, pools, swaps and capital markets: each to be looked at. Older; left as asked.
- With the arrow of a sort beside them a few more headings of Corporate's tables lose a letter or two (Tangible book before, Held before, Of the votes, Growth to plan, Unrestricted and the like). Whole unsorted; left.
- Time-series charts are drawn on canvas with text of 12 px that does not grow at 200%. Nothing overlaps; their tables grow.
**Records need**: close 141, 142, 145, 149 and, of 140, the headings, column charts and adviser (terse sentences stay); the choices above; lessons: a list in Radix moves its focus a moment after End, so wait for the option before Enter; a table's height goes to `DataTable`, never to a box round it.
