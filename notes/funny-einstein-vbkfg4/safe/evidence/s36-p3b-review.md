# Review of piece 3 B, copy rv7: FAIL. Three blocking findings, each a line or two to mend
Scripts, outputs, pictures: `s36/rv7` (`run.sh SCRIPT OUT args`, `t/`; browser specs in `specs/`). The copy is as it was (tree a47086c2).

| Row | | How known |
|---|---|---|
| 26 | FAIL (finding 2) | 25 page and mode pairs, every percent field typed with 3 decimals (rates of deposits with 2), applied, left, drawn anew, a month played: the same, nothing "Not yet in force". Offset, band and a capital target typed with 0 to 3 decimals, negative, blank, out of range, Discard: right. 16 settings put at thirds by the engine, 34 pages in Policy and in Manual: no page is a draft. Families and launch: unit tests |
| 27 | FAIL (findings 1, 3) | Every alert, event, change line and answer read for faults in all of `BUSINESS_GAMES` (to closing), 10 random games of 74 months, 16 storm games of 8 sets of lines, 6 games of random corporate orders of 40 months; one line of each kind then read by me, in good part and not all. Storms: each desk says what stopped it. Months: every page of 3 games at 100% and 200%, records open: none short, none cut; short only under a chart's axis. Clients' numbers match the engine's |
| 28 | FAIL (finding 1) | Minutes, reasons of orders and limits, tables: no other raw sentence met. My refused orders carried no reason, so refusals rest on the unit test. The new test reads pieces of text, not sentences put together from keys |
| 29 | PASS | `path.mts`: bank, small bank, group, group in debt; 6 kinds of order: every month's capital and cash equal to Capital plan's before signing and after, to the cent. Draft changed at a sixth of the speed: "Calculating…", never the old path. The window before signing shows the chart (looked at); its table equals the ticket's by the builder's test. Interruption and retry: `corporate.spec` passes |
| 30 | PASS but for the above | 18 errors of my own: 16 caught (NON-BLOCKING 3). Changed tests: each only where the sentence or form changed, as strict. No pins or hashes run by me |
| 32 | PASS | Same 10 random games, every finished business every month, beside a launch signed on a copy: "again now" exactly where one is taken. Browser: a withdrawn handover of trust and of treasury says it cannot be proposed now, and why |

## BLOCKING
1. **Home shows "national • SEC unmeasured" the month a stock is listed on an exchange.** `corporate-words.ts`, rule `^(\w+) • SEC (\w+)`; `words.filers` in `corporate-records.json` has no `unmeasured`, which `access.ts:30` writes while there is no price yet, so the sentence falls through as the engine wrote it. Met for national and premier; OTC says "not registered". *Show*: `corporateSave('national')`, Home (`listing.png`); random games 3 and 5. *Why*: rows 27 and 28, on Home, in ordinary play.
2. **A field shows a long tail: "136.6330350785", cut to "136.63" in its box.** Risk > Compliance programs, `CompliancePrograms.tsx:59`, through `asPercent`. The rule runs third-party risk at what lending through partners calls for, any figure; taken back by hand the field starts from it. It was "136.6" before this piece. *Show*: the default style, every partner's offer accepted, about 18 months, press Manual (`cover.mts`, `cover.denovo`, `cover.png`). *Way out*: start that field from a rounded figure (taken back, every level is sent as shown, so nothing is lost). I met no other rule in play that gives such a figure; the thirds are mine.
3. **"The quarter earned $0.05 a share. That is $0.00 better than was forecast."** `corporate-words.ts`, the EPS rule: the engine writes hundredths of a cent, the sentence whole cents, so a gap under half a cent is told as a difference of nothing. The old sentence gave 0.04 cents. *Show*: `corp.mts`, game 3, month 19. *Way out*: judge the gap by what is shown.

## NON-BLOCKING
1. Rate risk: a beta typed 0.354 over 0.35 is not taken ("No changes to apply"), and 0.357 is in force and shown as 0.36. Older, not a percent, told by the builder.
2. The change list rounds the shares of a securities rule (`mixText`), so 45.25% to 45.4% has no line. Older, in the engine; the Securities page itself is right.
3. Not held by a test: the insurer's placement at two decimals (mended here), and the month of "The wait after its refusal ends".
4. The path's chart has no name a sighted reader can see: two lines in dollars, and only the data table says they are common equity tier 1. An order whose money stays with the holding company draws one line over the other.
5. Marketing set to 0.145% in Policy, then taken by hand in the same month: the field shows 0.145, and once applied 0.15 is in force (the last month's). Older: that patch is unchanged.
6. "It took nothing new, and its own records do not say why" is still said for months of a treasury desk (random game 4) and once of an investment program (game 5). No storm. True, and older; likely a desk with no service at work.
7. "Broker-dealer: None of clients' cash is swept into deposits. No client has to add collateral." and "Nobody waits to be served…" stay alerts: true, in words; the builder's choice 2.
8. Older alert, untouched: "repriced by -0.00 of its move" (`labels.ts:290`).

## Asked
- **`looks` "bankers" at 200%**: no player meets it. The table is out of reach for a frame or two after the size of the text changes (16 to 31 ms; up to 0.8 s slowed 6 times), always reachable after. `TableScroll` learns its width from a ResizeObserver, and the test looks after two frames.
- **`journeys` "takes back a change"**: the mend is right. Slowed 6 times, the list had its old terms at the first reading, 21 ms on. The poll still asks for equality.
- **Join**: the recap has whole months and Home's words (12 months played after a listing, OTC). `business-orders.json` read.
- **Requests**: one more, the catalog, on the page of a business that is over; none in a month, on Home or Corporate. By reading; speed not timed.
## Not run
The whole suite, types, lint, pins, state hashes, `every-screen` and `looks` whole, 1440, light theme by eye, the supplied data, a save reloaded after typing, set-all with decimals, the families' fields in the browser, a takeover by a buyer, a CSV opened.
