
### Dedicated screens

Stage 35, parts A to D. No command is new. The section Businesses stands after Treasury in the game, with the tabs Catalog, Active businesses, Add-ons, Partnerships,
Performance and Business health, a page for each business (`/play/businesses/line/<number>`) and the launch (`/play/businesses/start/<line>`).

| What a screen shows | Where it comes from |
|---|---|
| Every line, its ways, bars, months and costs | `engine.businessCatalog`, `businessStudies` |
| Proposed terms, reviews with their odds, what a launch comes to | `engine.launchProposal`, `launchReview`, `previewLaunch` |
| What opens a business, what is open to it, its terms | `engine.openingMoney`, `ordersOpen`, `deskTerms`, `termsAfter` |
| What is signed this month, and taking it back | `engine.signedOrders`, `withdraw` |
| Trees, agreements, results, health, break-even | `engine.addonTrees`, `partnerships`, `performance`, `businessHealth`, `breakEvens` |

- **Words, proposed terms and the figures of the screens** are in `packages/config/data/ui/`: `businesses`, `business-catalog`, `business-orders`, `launch-terms`,
  `launch-fields`, `add-ons`, `partnerships`, `performance`, `business-health` and `guidance`. No save digests them. A figure another file holds is named by its place,
  as `{months:authority.newMonths}`, and a name that is none stops the start.
- **Bounds of the launch form.** `fieldsOf` and `beyondUsual` in `packages/config/src/launch-fields.ts` hold a draft to what is usual. The engine takes what it took.
- **Browser games with businesses at work.** `openBusinesses(page, name)` in `apps/web/e2e/business-saves.ts` opens one of `apps/web/test/business-games.ts`,
  made by the engine in the test's own worker.
- **Kept rows.** Between months `state.changes` may hold rows `kept.*`: what an order signed this month replaced. Whoever wants what a month changed reads
  `monthChanges(state)`.

### Stage 35, parts A to D verification

Phase 9 Stage 35, parts A to D, 26 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm exec vitest run packages/sim/test/withdraw.test.ts packages/sim/test/withdraw-kept.test.ts packages/sim/test/withdraw-hosts.test.ts packages/sim/test/withdraw-random.test.ts
pnpm exec vitest run packages/sim/test/line-catalog.test.ts packages/sim/test/launch-ahead.test.ts packages/sim/test/line-history.test.ts packages/sim/test/restart.test.ts packages/sim/test/performance.test.ts packages/sim/test/break-even.test.ts
pnpm --filter @denovo/web exec playwright test e2e/businesses.spec.ts e2e/launch.spec.ts e2e/active-businesses.spec.ts e2e/add-ons.spec.ts e2e/partnerships.spec.ts e2e/performance.spec.ts e2e/health.spec.ts
```

| Check | Result |
|---|---|
| The whole chain, on GitHub | @@CHAINROW@@ |
| Rounds before it | Runs 51969267897 (8,021 unit tests passed; one browser test pressed a key before a list had moved), 51970559319 (a button of the launch lost a press while terms were drawn up: a fault of the screen, mended), 51971527351 (every browser test twice, on six machines, passed), 51984156389 (six shared test names, and a version taken between two edits) |
| W13, machine idle, three runs each in turn | Mean month 1,171.03 → 1,053.97 ms; slowest quarter-end 1,802 → 1,632; forecast 214 → 195; preview 272 → 226. The save of the standard game 27.3 MB |
| Deliberate errors | Reviewer 1: 31 made, 19 caught; tests were written for what passed and had none. The builder of Business health: 63 made, 61 caught, the two others changing no answer |
| Looked at | Every new screen in both themes, at 1280 and 1440 wide and at 200% text; by keyboard alone |
