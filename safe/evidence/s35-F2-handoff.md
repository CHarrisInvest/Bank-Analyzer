# F2: Risk, Capital and Disasters (measured from "F, base", 25a15084)
READY. No month, saved field, pin, budget or answer of the engine changed.

## Built
- **Bank > Capital** (item 57): a plain name for every risk-weighted item (`web/src/risk-lines.ts`, words in `config/data/ui/risk-lines.json`). Items of one name (a swap, a pool, a client each has its own) stand together. The test read the engine's own code and found two with no name: subordinated notes of other banks, and fees on fund lines.
- **Risk > Limits and Concentrations**: the lines' own limits beside what each has (`engine.lineRules`, `businesses/line-rules.ts`): promised to one borrower and to all, client banks, issues not sold, public welfare, swaps in a year, loans led, parts bought. Every figure is the family's own. A closing business is told as closing; one that is over is gone.
- **Risk > Applications**: the lines' reviews (pending, answered in the last 12 months, ended with their proposal) and licenses with their end, a title company's state by state.
- **Economy > Disasters** (item 100): counties struck with money and loans still to come and until when; offices shut and until when; what is to be started again, by what, and when; and the companies relied on, with the table of Partnerships itself.

## Corrected in read models
- `capital-views.ts`: what customers' swaps might come to be worth, and what is still borne of a pool sold, were counted as on the balance sheet. They now stand off it (new group `otherOffBalance`). The total is the same.
- `shocksView` has a new `headOffice`: the month the head office's people are back. That is a month after the office itself opens, and until then every business stands still.
- Older fault, found by looking: Limits said "a move of 0.0001 points". It now says 1, 2 and 3 points.

## By default
- Answered reviews stay in the table for 12 months (the other course: all of them, some hundred rows in a long game).
- The limits of the lines cannot be set on Limits: they are the law's or the line's, and the note says so.
- Swaps: the yearly count before a bank must register is shown, and not what one customer owes, which the family's view does not measure against its limit.

## Tests
- New: `web/test/risk-lines.test.tsx` (49), `e2e/risk-lines.spec.ts` (4), `web/test/storm-games.ts`: a game whose storms and failed company the engine drew from its seed; nothing is placed by hand. `fixture-data.ts` takes the counties' economies as one more argument.
- Done as told: the office opens in the month said; the dealer cannot be started in the month before the head office is back, and can in that month; the same after its clearing firm is replaced.
- Six key lines undone in turn: five caught at once, the sixth after a test was added.
- Pass: Vitest 49, 526 (app and config) and 294 (simulation); Playwright 4, and 23 of risk, partnerships and game. Types and eslint clean.
- Existing tests changed: none.
- Not run: whole suites, `pnpm verify`, save and economy-game, visual.

## For the records
- Items 57 (Capital) and 100 can be closed. Committed screenshots that will differ: Capital, Limits, Concentrations, Applications, Disasters.
- Left: Disasters is long, since the odds of the older page follow under the new part.
