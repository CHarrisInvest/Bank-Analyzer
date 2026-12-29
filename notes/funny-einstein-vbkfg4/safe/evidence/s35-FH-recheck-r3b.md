# Recheck of fix-r3b (the sentence over "What limits it", the figures of Corporate's record tables): PASS
Tree 3e804761, put back (`write-tree` the same, no diff, nothing untracked). Probes, logs, pictures: `s35/rev-r3b/`.

| Finding of recheck-r2c | Now | How I know |
|---|---|---|
| BLOCKING 2, the sentence | GONE | Read against `capacity`: cash, earnings kept and the board's limit each refuse every dividend declared, with no exception. Then signed and played, at, one cent over and under those rows, by the bank and the holding company, in four games of 14 to 44 months: buffer whole, buffer short, first year, past year three, a dividend just paid, one declared and unpaid, informal, formal and consent orders. None over one of the three was declared. Refusals within all three were the reasons it leaves open: a dividend outstanding, a restriction, the buffer, changed terms (`sentence.txt`) |
| BLOCKING 3, figures nobody held | GONE for the figures | 19 errors of my own, none on an earlier list: all 16 in a figure, a name or a row caught. The 3 in a column's unit were not: finding 1 |

## What the builder changed, each against the engine
| Changed | Verdict |
|---|---|
| Notes held, "Worth now" | RIGHT. Cost and mark: accounts 1330 and 1335 together, every six months from 18 to 42 |
| "Shares behind it" | RIGHT. A count, institutions but index funds, local and small owners. No unit, as it should be |
| Older tax losses, federal and state | RIGHT. Played 30 months over three Januaries with income: use stops as "room left" reaches zero, and unused room is carried on. Two small things: finding 3 |
| One-time costs of a listing | RIGHT. $300,000 the month it is filed, $150,000 the month it opens; every row I printed adds up |
| Indexes by name, table and panel | RIGHT. Same list and order as the engine's own alert (panel by code) |
| Callable preferred | RIGHT. The engine's own rule, `callable ?? preferred` |
| Consent | RIGHT. A review is opened only where consent is needed; blank where none was opened and nothing declared |
| The debt's date, "Owed since" | RIGHT by reading `debtGuidance`: since the first borrowing, told where over or late. No game of mine reached it |
| "Common equity the ratios count" | RIGHT. It is CET1, after what is taken off |
| "Amount asked for" | RIGHT for stock, financing, dividends, support; hidden where there is none |
| "Taken off it for guidance changed in the month" | RIGHT. Withdrawn in month 33: 60% to 42%, 18% told |
| The two peer columns | RIGHT. The five with most fees; the first a median return on tangible equity, the second all their income over all their assets |

**The rest of the tables**: printed whole for three games of mine (a listed bank, a group that changed owners, a bank losing money). Units, signs, months and empty cells read right; no wrong figure found.
**The tests** reckon from the ledger, the register, the orders and the config, not from the tables' code. Where a record is made by hand it holds name to field only, as the handoff says.
**Nothing moved**: the change touches no engine file and no figure in the config, only one sentence. `save`, `economy-game` and the five files on these tables: 102 of 102. The older test changed only its three lookups of a name.

## NON-BLOCKING
1. **No test holds a column's unit.** Not caught: "Due" of a note and "Down by" of the debt as bare numbers, a peer return as money. The units are right today, so nothing untrue is shown.
2. **The two long peer names are not readable in their headings**: "Without the fe…" and "Return on all t…" at 1280 (108 px of 261 and 304), and cut at 200% too. Four other headings of that table are cut as well, as on Board. The whole names stand in the table's own Columns menu and on hover. "Without the best" fitted, but was untrue.
3. Older tax losses: a loss made in the year of the change stays in "Older losses" until January even where later income of that year has made it up ($2.77M told, $2.38M left to use, months 15 and 16). By reading, "Federal room left" does not take off room used by tax credits.
4. **Tables at 200% text are not drawn whole**: the box keeps its height while the rows double. A table of one row shows its heading and "1 row", and the row only by scrolling inside the box ("Campaigns by shareholders", `look/listed-200-Shareholdersstock-5.png`). Not this change: `height.ts` and that formula are older than parts F to H. But spec 19 asks for 200% "without loss", so the lead should decide on it.
5. At 1280 no page scrolls sideways and tables of up to ten rows are drawn whole. "What limits it" has twelve, so its last, "Cash it could pay with", which the sentence names, is reached by scrolling.

## Not run
The whole suite, types, `visual`, timing, supplied data, the light theme, other browser specs, the keyboard inside a table at 200%. Lint of the four files passes. My first run of planted errors was spoiled (two at once on one file); I put the file back from the index and ran all 19 again, and only that run counts.
