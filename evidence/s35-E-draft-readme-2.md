### Stage 35, part E verification

Phase 9 Stage 35, part E, 26 December 2026. No command is new. Each family's words and judgments are in `packages/config/data/ui/families/`; its view is a file of
`packages/sim/src/businesses/` named in `family-views.ts`; its screen a file of `apps/web/src/screens/businesses/family/` named in `families.ts`.
`openBusinesses(page, name)` opens the games of `apps/web/test/business-games.ts`; those in `WITH_CLIENTS` have counties with clients, and `apps/web/test/loan-games.ts` makes games with more banks, floating loans and leases.

```sh
pnpm exec vitest run apps/web/test/family-accounts.test.ts apps/web/test/desk-accounts.test.ts apps/web/test/desk-states.test.tsx apps/web/test/business-frame.test.tsx
pnpm exec vitest run apps/web/test/closing-money.test.ts apps/web/test/closing-clients.test.ts packages/sim/test/holds.test.ts packages/sim/test/lending-holds.test.ts
pnpm --filter @denovo/web exec playwright test e2e/capital-markets.spec.ts e2e/treasury-desk.spec.ts e2e/cards.spec.ts e2e/sponsor.spec.ts e2e/files.spec.ts e2e/pools.spec.ts e2e/swaps.spec.ts e2e/syndications.spec.ts e2e/trust-wealth.spec.ts e2e/dealer-agency.spec.ts e2e/lending.spec.ts e2e/community-processing.spec.ts e2e/insurer.spec.ts e2e/touched-screens.spec.ts e2e/family-corrections.spec.ts
```

| Check | Result |
|---|---|
| The whole chain, on GitHub | Run 52033637515, tree 59b11454: 10,127 unit tests in 474 files, 224 browser tests, each once, all fourteen steps, both pins of the standard game. Its comparison of the 45 recorded examples named one figure as unknown to it, what an owned company still holds, which this part adds; compared by hand and again on GitHub with that figure named: nothing else moved |
| Runs before it | One for each joined version: 51996397052, 51998065421, 51999121829, 52005973674, 52008939156, 52010229784, 52011551534, 52022616097 and 52025185477 passed; 52001027033, 52002387513, 52003583360 and 52004799063 found two tests the join had made untrue, one that pressed a key too soon, a cell of a table out of view as the text grows (an older fault, mended) and a new figure in an example |
| Looked at | Every family's page in one theme at least, most in both, at 1280 and 1440 wide and at 200% text; two pages of each half by keyboard alone |
