# Unit D1: performance (paths under /home/user/Bank-Analyzer/denovo)
Rows D1.1 and D1.2 (item 96) are built. No month, saved field, `SAVE_VERSION`, pin or digested file changed.

## Built
- **Screen** Businesses > Performance, `/play/businesses/performance`, after Partnerships (`apps/web/src/screens/businesses/Performance.tsx`, `performance-words.ts`). Four choices: rows (line, company, kind of customer, product, channel, outside company), books (whole company, bank alone, holding company alone, each company), period (month, quarter, year to date, last 12 months, year) and its last month.
  - Table (`DataTable`: sort, filter, columns, copy, CSV): funds transfer, revenue, direct, shared, overhead, provision, before tax, net, capital, ROE, RAROC, against the cost of equity; under Columns: revenue by type, tax, average balance and rate, work done and fee for each, new loans, months there, what the row is.
  - The row chosen, or all together: 22 figures, each with how it is reckoned and this period's amounts; revenue and net income by month as a chart with its table; the way to the business's page.
  - Common costs, what belongs to no line and what is counted twice within the group are rows with names of their own, explained under the table.
  - What clients pay a processor and the bank's charge apart (item 96), with the price for each transaction, and beside the line's fee that holds both.
  - Whole banks compared by return on assets, or why not; what the accounts do not tell apart.
  - A period that does not add up, a company not formed yet, a new bank: a sentence each, and no figure.
- **Read model** `packages/sim/src/businesses/performance.ts`, `engine.performance(state, { cut, span, to?, books })` (also on `EngineApi`): one call of `profitability` a request, its rows with what each is. 10 to 20 KB, where `profitability` itself is 0.2 to 1.7 MB.
- **BusinessEffect**: under the lines, what the company's other books change by and the common costs that only change hands, so that the lines and the bank's income reconcile (`BusinessImpact.whole`, `besideText`).
- **Words**: `packages/config/data/ui/performance.json`, `src/performance-ui.ts`. Test game `processing` in `test/business-games.ts` (a processor with a client, a card program, a settlement company opened and closed within the year).

## Changed in the engine (read only)
- `profitability` (`health.ts`): new `dimension: 'partner'`; what is taken out within the group stands in a row `eliminations` in every cut. Before, by product it stood in its company's own row and cancelled that company's result, and by channel in "unassigned". Home loans made for sale are with their borrowers by segment (their channel stood there). A span that does not tie throws `UntiedError` with the same message.
- On 13 saves against the base commit: `line`, `entity` and `segment` give the same bytes in 5 spans and 2 scopes; `product` and `channel` differ only in games with companies. Nothing in the engine reads those two.
- **New keys in a read model the base commit has: none.** `BusinessImpact` (A2) gains `whole`. New engine method: `performance`.

## Time (this machine, Node, median)
`profitability`: 5 ms for a month, 18 to 25 ms for twelve; `performance` the same. Asked once for each choice.

## For later units
- **D2**: the sharing method is told in words only; the order `allocation` is yours, `byRevenue` and `byRwa` are in `profitability().health`. `rowNames`, `rowName`, `missingText`, `periodText` and `seenText` give names, reasons and periods. The tab goes after Performance in `sections.ts` and `router.tsx`; the walk in `businesses.spec.ts` ends with Active businesses.
- **G1**: line results for export are `engine.performance`.
- `use-chosen.ts` exports `show`; `business-words.ts` exports `CHANNELS`.

## Choices by default (the other course)
- One slim read model made from `profitability` (send all of it to the screen).
- A row's detail stands under the table, which needs the width (beside it, as the catalog's).
- A return beyond 1,000% either way is told as such in the list and in full with the row (every digit in the list).
- Year means the calendar year up to the month chosen, and says when it is not over (whole years only).
- Offices, counties and loan vintages of 20 §5.4 are named as not told apart for past months (the last month's exists in `branches`, and Network shows it).
- Returns in the file are decimals, and a missing one is its reason in words (an empty cell).

## Existing tests changed
- `e2e/businesses.spec.ts`: the walk takes in the new tab. `test/business-games.test.ts`: a row for `processing`. `test/business-impact.test.ts` (sim): one test added.

## Checks run
- Typecheck of config, sim and web, and eslint on changed files: clean.
- Vitest: all of web, config and ui 1,488 of 1,488. 48 sim files (all that read `profitability` or the projection's lines but the studies and `economy-game`, with save and its pin and partnerships) 1,168 of 1,168. After the last edits the four files of this unit, 47 of 47, and the config test again.
- The rows tie to the cent to the statement of the same books in six cuts, five spans and every scope: `performance.test.ts` (sim: ten figures and each month, with a company opened within the span, one closed, losses, a processor with clients, home loans for sale) and `performance.test.tsx` (13 test games, net income, and every name and sentence read).
- `business-impact.test.ts`: the lines and the other books add up to the change in the company's income, and the costs moved are what the other books lost.
- Playwright on the final text but one sentence of a note: performance (5 new), businesses, launch 25 of 25; active-businesses 9 of 9 before the last edits.
- Looked at: dark and light at 1440, light at 1280, light at 200% text.
- Not run: `pnpm verify`, the studies' tests, `economy-game`, the examples, visual, the other browser files, deliberate errors in a copy.

## What a reader should know
- At 1440 wide the returns on capital are reached by scrolling the table sideways; the note under it says so.
- The last month under a line chart is cut at its right edge ("Jan 20"): the shared chart part, as on every screen that has it. Not touched, since committed screenshots hold it (H2).
- Home loans for sale are tested for the channel cut in the engine only: no browser game makes them.

## Records needed
OWNER_DECISIONS rows for the choices; STATUS item 96 closed; the design log. Committed screenshots: none beyond A1's (Businesses gains a tab).
Left: nothing of the unit. Images: `/tmp/claude-0/s/549235183359/scratchpad/s35/D1-look/`.
