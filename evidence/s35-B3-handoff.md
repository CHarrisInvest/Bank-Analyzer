# Unit B3: active businesses, bulk edit, the business page's orders (paths under /home/user/Bank-Analyzer/denovo)
Row B3.1 is built. A line can be launched, approved, paid for and opened by the screens alone (proved in the browser, for a desk of the bank by launch, and for a company from its first capital on). No month, saved field, `SAVE_VERSION`, pin or digested file changed.

## Built
- **Active businesses** (`apps/web/src/screens/businesses/ActiveBusinesses.tsx`): table with stage, last month, 12 months, trend, who decides, price, new customers a month, people kept, what it lacks, next date, owner. Several rows chosen (click, Space, Ctrl+A), one change of who decides, price, growth, people kept; each business told what changes or why it cannot; one projection, one patch, one apply. Those that ended stand in a list under it.
- **Business page** (`Orders.tsx`, five lines in `BusinessPage.tsx`): restart, withdraw the proposal, hand over, ask a price, close; each opens with its words, what follows, its projection at 12 months or five years, and its signing. The rest stand under "Not open now" with the reason. Renewal stays in B2b's panel.
- **Money** (`Opening.tsx`, `Pay`): the first capital (the player's figure) and the setup payment, in "What opens it".
- **Service desk's terms** (`DeskPolicy.tsx`): who decides, price, growth, people kept, exact number or as the work calls for, most people, utilization, each beside what is in force. Drawn on the page of every line with a service desk. Other lines get "Who decides on it".
- **Words**: `packages/config/data/ui/business-orders.json`, `src/business-orders-ui.ts`: orders, what a closing leaves for each of the 23 families, the sale, modes, what growth counts. Four guidance topics: `businessMode`, `businessPeople`, `businessMost`, `businessUtilization`.
- **`DataTable`** (packages/ui): optional `chosen` and `onChoose`. Without them every table is as before.
- **A fault of A1's mended** (`words.ts`): a business just set up said "Funded: No" until its first month was played. It now says it is paid for (a test in `businesses.test.tsx`).
- Coordinator's notes: sign and figure stay together (`EarningsBridge`, `BusinessEffect`); the two links at the foot stand apart.

## Engine (read only, `packages/sim/src/businesses/desk-terms.ts`; also on `EngineApi`)
- `ordersOpen(id)`: every order with `why` (null: open), and the handover terms proposed. Each order is tried on a copy by `submitDecisions`; own words only where a handover has no meaning (partner already, cards, add-on, no such way).
- `deskTerms()`: `mode`, `follows`, `set`, `inForce`, `takes`, `service` (policy, `handed` under each mode, team, joining).
- `changeTerms(ids, change)`: `{ patch, lines }`, nothing signed. `lineResults()`: by line, net by month for the last year.
- **New keys in read models the base commit has: none.**
- `service.ts`: two conditions of `plan` now have names (`isOutsourced`, `isStressed`), unchanged. `who-decides.ts`: `LINES`, `handed` exported. `standing.ts`: `hostOf` exported.

## For later units
- **E**: `DeskPolicy` is on the page already; put a family's own terms beside it. `SignOrder`, `TopicWords` (`Orders.tsx`) and `OrderProjection` give any order its words, projection and button. Closing sentences by family are in the config: correct yours there.
- **E10 to E12**: swaps, syndications, underwriting, insurer, community, title, processing and securitization take who decides from the list; title also price. Their submit functions give no reason, so mine says only the plain ones (order pending, winding down).
- **F1**: money home, advances and later capital have no screen yet. All money orders of a month are one batch, so two businesses' pages cannot both sign in one month; the second says so. A batch form belongs in Structure.
- **G2**: `deskTerms` gives each business's mode; guaranteed lending and leasing follow loan pricing, and mortgage and servicing follow mortgage sales: they have no mode of their own to show under Staffing.
- Test game `desks` in `test/business-games.ts`.

## Default choices (the other course)
- A business that cannot take a part keeps the rest of the change (refuse the whole change). Growth in bulk: nobody new, a number, or a percent (a number alone).
- The insurer's price is left out of the bulk edit: it goes with its other writing terms.
- Results are by line of business; an add-on's are with its host and shown as a dash.
- A form opened for an order and not signed does not hold up Continue (the terms panels do).
- The sale says no sale is completed in this game yet, which is what the engine does.
- A change of terms may be one that cannot be withdrawn (B2a); no screen here promises otherwise.

## Existing tests changed
- `test/earnings-bridge.test.tsx`: its helper drops the span that now holds a sign to its figure; every assertion is as it was.
- `test/business-games.test.ts`: a row for `desks`. `config/test/guidance.test.ts`: four topics added to its list. `ui/test/components.test.tsx`: one test added.

## Checks run
- Typecheck of config, sim, ui, web and eslint on changed files: clean.
- Vitest: `desk-terms` (every kind of line: each order said open is taken and played, what is said to be in force is what the month runs on), save and economy-game with their pins, withdraw, launch-ahead, business-service, -standing, -refusals, desk-policy-by-hand, untested-guards, wealth, agency: 238 of 238. All of web, ui and config: 1,045 of 1,045, before the mend named below; its three files after it: 247 of 247.
- Playwright on the final text: active-businesses (8 new) and businesses, 18 of 18. Before the last edits: launch, interface, forecast, game and operations, all passed.
- Looked at: both themes at 1440, dark at 1280, light at 200% text.
- Not run: `pnpm verify`, the examples, visual, corporate, treasury, risk, recovery, opening and save-list browser files, deliberate errors in a copy.

## Records needed
OWNER_DECISIONS rows for the choices; the design log; CLAUDE §8.7 if wanted (`chosen`/`onChoose`; `deskTerms`). Committed screenshots: none beyond A1's, but for any that show a projected change in net income, where a line may break elsewhere.
Left: nothing of the unit. Images: `/tmp/claude-0/s/549235183359/scratchpad/s35/B3-look/`.
