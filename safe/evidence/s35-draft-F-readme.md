### Stage 35, parts F to H verification

Phase 9 Stage 35, parts F to H, 27 December 2026. No command is new. The browser holds one test for each kind of thing and one journey for each part of the families: `e2e/journeys.spec.ts`, `e2e/interrupted.spec.ts` (the engine stopped in the middle of a signing, a save that fails, a late answer), and `e2e/looks.spec.ts`, which measures every new or changed screen: no page wider than the window, no broken word, no figure cut off, at 1280 and 1440, at 200% text, in three densities and forced colors.

```sh
pnpm exec vitest run apps/web/test/closing-clients.test.ts apps/web/test/business-frame.test.tsx apps/web/test/group-money.test.tsx
pnpm exec vitest run packages/sim/test/over-in-views.test.ts packages/sim/test/answer-stop.test.ts apps/web/test/risk-lines.test.tsx apps/web/test/lines-beyond.test.tsx apps/web/test/reports.test.ts apps/web/test/home-words.test.tsx apps/web/test/family-news.test.ts
pnpm --filter @denovo/web exec playwright test e2e/journeys.spec.ts e2e/interrupted.spec.ts e2e/looks.spec.ts e2e/group-money.spec.ts e2e/risk-lines.spec.ts e2e/lines-beyond.spec.ts e2e/reports.spec.ts e2e/home-delegation.spec.ts e2e/answer-stop.spec.ts
```

| Check | Result |
|---|---|
@@CHAINROW@@
@@SPEEDROW@@
| With F and G joined | Run 52050073304: 10,370 unit tests of 481 files and 239 browser tests, each once. Its comparison of the recorded examples named two figures as unknown to it, both added here; set beside Stage 34 by hand: nothing changed or lost |
| Looked at | 72 screens outside Businesses and 90 pages of businesses in 38 games, both themes; Windows Edge is the owner's |
@@REVIEWROW@@
