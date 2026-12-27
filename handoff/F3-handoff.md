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

## F3, look: Industry > Businesses on the supplied data
- A game of eight months (4,249 banks, 4,244 left), opened in the app and looked at in both themes. The view takes 5 to 20 ms, the page about 50 ms from the click to its first table.
- Against the filings: accounts $36.06B, brokerage and insurance $20.11B and mortgage banking $17.95B are the sums of what the banks filed (gains alone, of a full year); trust is $51.28B of $51.61B and trading $71.02B of $71.08B, the rest being banks that filed the income and not what it is earned on. In January 9, 17 and 11 banks started a business. Shares: 10%, 13% and 20% of the clients.
- Two sentences added after looking: those banks are not counted (420 with trust, where 875 filed some), and nobody is judged before the first January. The image is now of this game.
- Lines are named as in the catalog, or as Performance names the bank's own books (`industry.named` in `lines-beyond.json`, held by a test). Five that are no line of the player's keep the spec's words: FHA, VA and USDA lending; annuities; merchant banking; bank-owned life insurance; safe deposit boxes, checks and ATM surcharges.
