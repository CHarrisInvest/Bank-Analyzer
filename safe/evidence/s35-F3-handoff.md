# F3: Plan and Industry (measured from F2, aa392b60)
READY. No month, forecast, saved field, pin, budget or answer of the engine changed.

## Built
- **Plan > Forecast** (item 91): under the chart or the statement, each line of business by the statement's own periods, beside everything else the bank does. Together they are the net income of the statement: in twelve games, period by period. `ForecastView.lines` (`businesses/forecast-lines.ts`).
  - Results come from each month's own allocation, never from the projected rows, in which a closed company's last month is repeated. A row counts only in the month it is of (`closeOf`). A line that is over reads "Over".
  - **What becomes of them**: stopped in which month, winding down, over after which month.
  - **Not open yet**: the same sentences as beside a draft. `businessImpact` and the forecast now share one function, `aheadOf`.
  - **What a forecast leaves out**, in the words already used beside a draft.
- **Industry > Businesses** (item 119, rivals), a new tab: income by family now and since it was filed, and what is left after costs; how many banks grow a new business, lost money last year, or are closing theirs; whose clients they win; what is known and what is estimated.
- Two figures added to `industryBusinessesView`, both already in the state or the config: `losing`, and `moves` (the share of clients who change provider in a year).

## By default
- What the player's own desks took from each family last month is not shown as a sum: the state does not keep it, and it is worked out only while the month is played. The page says whom it comes from. The other course is a saved field.
- Before the first month is played the engine has no such figures; the page says so, and not that there are no banks.
- Families that follow a bank's own books (accounts, trading) are told as never started or closed.

## Tests
- New: `web/test/lines-beyond.test.tsx` (18), `e2e/lines-beyond.spec.ts` (2). Done as told: the settlement company the forecast says is over is played to that month, and is.
- Four key lines undone in turn: each caught.
- Pass: Vitest 1,358 (app and config) and 106 (simulation: impact, views, closures, industry lines); Playwright 35 (these, forecast, game, launch). Types and eslint clean.
- Existing tests changed: none.
- Not run: whole suites, `pnpm verify`, save and economy-game, visual, `industry-lines-life.test.ts`. No timing against the commit before: the forecast itself is untouched, and its view took up to 3 ms more to draw up in one look.

## For the records
- Items 91 (forecast rows) and 119 (rivals) can be closed; 119's other parts are F1's.
- Committed screenshots that will differ: Forecast, and every Industry page (one more tab).
- `docs/spec/19_ui_ux_spec.md` §3 lists the Industry tabs: Businesses is new there.
- The browser's invented banks have few such businesses, so the Industry image shows small figures. The page was not looked at on the supplied data.
