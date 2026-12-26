# Unit D2: business health (paths under /home/user/Bank-Analyzer/denovo)
Row D2.1 is built. No month, saved field, `SAVE_VERSION`, pin or digested file changed.

## Built
- **Screen** Businesses > Business health, `/play/businesses/health`, the sixth and last tab (`apps/web/src/screens/businesses/Health.tsx`, `health-words.ts`):
  - The lines sorted by contribution or by trend: before tax, net income, the change against as many months just before, what of it is volume, price and neither, and what is missing to cover its costs. Under each name a plain reading ("It covers its own costs, not its share of the common costs."). What belongs to no line stands under them, so the table adds up to the company. Month, quarter, year to date, last 12 months.
  - The line chosen, to the cent: the sums behind the reading, each part of its change by name, its break-even.
  - Every business, add-ons too, in one table of distances, with how it is reckoned and where it differs from the catalog.
  - Overhead shared either way, side by side; what would read otherwise; that it moves no money; the order drafted, projected, signed, withdrawn on the page.
- **`packages/sim/src/businesses/break-even.ts`**, `engine.breakEvens(state)`: one row for each business not over: counted in, now, at, distance, most, reached, or why none (`early`, `closing`, `idle`, `empty`, `never`, `unknown`).
  - Families whose view studies a business at work (service desks, mortgage, servicing, guaranteed lending, leasing, processing): that view's figures, at the desk's price and the sharing in force.
  - The rest (swaps, syndications, underwriting, insurer, community, title, securitization): the launch's own study, asked with the business's people, sizes, price and its part of last month's common costs. No formula of its own but a year's pace for a business younger than a year.
- **`business-health.ts`**, `engine.businessHealth(state, span)`: the rows of `performance` with `change`. Volume and price are those `profitability` has for one month (`volume`, `rate`, `feeVolume`, `feePrice`), over any span, in whole cents; the rest is named.
- **Shared line chart** (`packages/ui/.../TimeSeriesChart.tsx`): keeps room at the right for half its widest label. Looked at on Performance, Economy > Rates and National, Plan > Forecast, Lending > Portfolio.
- `SignedOrders` takes `only="allocation"`. A second allocation order in a month now says why it is refused (`profit.ts`).

## New keys and methods
- **In a read model the base commit has: none.** `PerformanceRow` (D1) gains `either` (income before tax by each way of sharing). `MEASURES` (B1) gains `communityLoans`, `communityDeposits`. New methods: `breakEvens`, `businessHealth`.
- Config: `ui/business-health.json`, `src/business-health-ui.ts`; the topic `businessAllocation` says overhead and what else it touches.

## For later units
- **E1 to E12**: `engine.breakEvens()` gives a family page its break-even; `distanceShort`, `volumeLines`, `paceText` its words.
- An order whose screen says "signed" only once the engine has answered: move the focus then, not before. A focused `sr-only` line scrolls the whole window away (found here by looking, mended, and held by the browser test).

## Where the break-even at work and before a launch differ (said on the screen)
Before: usual size and price, the smallest team, mostly without common costs. At work: its own people, price and mix, with its part of the common costs. So it is often further. With the common costs out and nothing done yet the nine lines studied again say exactly what the launch did (test).

## Choices by default (the other course)
- Trend is the change before tax against as many months just before (the last month against the one before, whatever the period).
- The bank's own books stand in the list with the businesses, without a break-even: no study of them exists (businesses alone).
- A pace is put at a year's from the months there are (the plain count, which would call every young business short).
- A community desk is told by the one kind of holding it has most of, as its study counts one at a time (add them up by a rule of ours).
- A choice of sharing drafted and not signed does not hold up Continue, as with B3's orders.

## What a reader should know
- A community desk's loans and deposits are tested on holdings put into a copy, not played.
- The family views' own break-even of a community desk (`community.breakEven`, loans only) is not used: it leaves out the common costs.
- Many lines say "At no size it can reach": the studies' answer for the few people they have.

## Existing test changed
- `e2e/businesses.spec.ts`: the walk takes in the new tab.

## Checks run
- Typecheck of config, sim, ui, web and eslint on changed files: clean.
- Vitest: all of web, config and ui 1,513 of 1,513. 11 sim files (save with its pin, withdraw, line-catalog, desk-terms, performance and neighbours) 420 of 420. On the final text break-even, business-health, business-profit, business-service and partnerships 310 of 310.
- What the tests hold: a row for every line of `bin/every-line.ts`, before its first month, at work and closing, each equal to its family's view where that has one; Health, Performance and Active businesses give the same figure; the parts of every change add up to it to the cent in five spans; three months played with the order signed and without it leave the same game but for the lines' accounts.
- Playwright: health (4 new), performance, forecast, interface, partnerships, active-businesses 35 of 35; businesses 12 of 12 before the last edits of Health.
- Time (Node, median): `businessHealth` 27 to 64 ms, `breakEvens` 1 to 20 ms; with a securitization desk about 0.5 s at each month's first asking, the table not waiting for it.
- Looked at: both themes at 1440, light at 1280, dark and light at 200% text.
- Not run: `pnpm verify`, `economy-game`, the examples, visual, the other browser files, deliberate errors in a copy.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. **Committed screenshots that differ for the chart: `vault-comfortable-plan-forecast.png` and `ledger-comfortable-plan-forecast.png`**; the other committed images with a line chart have it below the edge. Businesses gains a tab (A1's list).
Left: nothing of the unit. Images: `/tmp/claude-0/s/549235183359/scratchpad/s35/D2-look/`.
