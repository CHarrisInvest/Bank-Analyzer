# Unit A1: Businesses section, names, business page (paths under /home/user/Bank-Analyzer/denovo)

## Built
- Engine host: `apps/web/src/engine/api.ts`, `host.ts`: `businesses`, `profitability`, `entityStatements`, `shocks`, `industryBusinesses`, `loanMarket`, `insurerCover`.
- Read model `standing` on every case of `businesses()`: `packages/sim/src/businesses/standing.ts` (bars, opened, finished, host, interrupted, down, next date, last closed month). `companies.ts` has `deskDone` taken out of `woundDown`; `lifecycle.ts` exports `barsNow`. Reads only: no saved field, no pin.
- Words: `packages/config/data/ui/businesses.json`, schema and export in `packages/config/src/businesses-ui.ts` (`businessesUi`): 60 lines in 23 families, owners, routes, stages, reviews, next dates, bars, reasons, and which line opens each product.
- Section Businesses after Treasury, tabs Catalog and Active businesses; page `/play/businesses/line/$id`; code in `apps/web/src/screens/businesses/`.
- Links from Lending > Products and Deposits > Products and rates to the line in the catalog.

## For later units
- `families.ts`: `FAMILY_PANELS[lineId] = Component`, props `{ view, business }`; drawn on the business page under the last closed month.
- `words.ts`: `lineName`, `ownerOf`, `stageOf`, `nextOf`, `barsOf`, `answersOf`, `waitsOf`, `catalogLink(line)`, `pageLink(id)`.
- `OpensWith product name`: a business's name as a link to its line. `Catalog` reads `?line=<id>`, focuses and marks the row.
- `sections.ts`: a tab's `under` keeps it marked on the pages below it (`aria-current="true"`).
- `entityStatements(id)` takes the company's number in the group (`children[].id`), not the case's id.
- A browser test of a bank with a business: save `bench(bankConfig, true, await fixtureAssets()).working()` (`packages/sim/bin/capital-markets`) and `openSave`, as in `e2e/businesses.spec.ts`.

## Default choices (the other course)
- 23 families as the inventory groups them (fewer, broader ones).
- The rail's badge shows who decides staffing (no badge until Businesses has an area).
- An add-on (positive pay, lockbox) answers through the business it is part of (its own answers, which the engine does not keep).
- The engine's reasons are split into people, work and room, one sentence each (one list).
- Links keep the product config's wording even where the catalog's name differs: "Wealth management" leads to networking, "Credit cards" to own cards, "Treasury management" on sweeps to the sweep line, "Mortgage servicing" to servicing (reword the products, which saves digest).
- The lift-out route reads "Hire away a team".

## Existing test changed
- `apps/web/e2e/game.spec.ts`, one shortcut: Alt+9 now opens Marketing, the ninth in the rail (it was Customers). The test then goes on as before.

## Checks run
- Typecheck of config, sim and web passes; eslint passes on every changed and new file.
- Vitest: businesses, host, businesses-ui, business-standing: 98 of 98. Neighbours (business-*, exits-all-lines, capital-markets-exit, title-company-ends, save with its pinned game, all of packages/config, page): 402 of 402.
- Playwright: businesses and game 18 of 18; interface and operations 13 of 13.
- Looked at: both themes, 1440 and 1280 wide, 200% text, empty state, both product screens. Mended: the deep link scrolled the whole window, the last heading was cut at 200%.
- Not run: `pnpm verify`, the whole suite, corporate, treasury, risk, forecast, opening, recovery and save-list browser files, and visual (its snapshots differ).

## Committed screenshots that will differ
- Every screen inside a game (the rail has a section more), and Lending Products and Deposit rates (links).

## Records needed
- OWNER_DECISIONS rows for the default choices; STATUS "regenerate screenshots"; the design log's entry; CLAUDE.md §8.7 if wanted: `FAMILY_PANELS`, and the Alt numbers move when a section is added.

## Left
- Nothing of A1. The catalog shows no controls: entering, stopping and closing a business are later units' work.
- Screenshots: `/tmp/claude-0/s/549235183359/scratchpad/s35/A1-look/` (page in the dark theme, catalog in the light, empty state).
