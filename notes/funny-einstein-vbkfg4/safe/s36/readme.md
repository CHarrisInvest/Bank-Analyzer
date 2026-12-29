### Stage 36, first part, verification

Phase 9 Stage 36, first part, 28 December 2026: what was built before the acceptance. The acceptance's own evidence follows it. No command is new.

```sh
pnpm exec vitest run packages/sim/test/agreement-renewals.test.ts packages/sim/test/starting-again.test.ts packages/sim/test/line-history.test.ts apps/web/test/two-lives.test.ts apps/web/test/left-services.test.tsx apps/web/test/line-names.test.ts
pnpm exec vitest run packages/sim/test/terms-by-hand.test.ts packages/sim/test/rule-and-back.test.ts packages/sim/test/one-term.test.ts packages/sim/test/exits-all-lines.test.ts packages/sim/test/leaving-pay.test.ts packages/sim/test/outlook.test.ts
pnpm exec vitest run packages/ui/test/table-focus.test.tsx apps/web/test/record-tables.test.ts apps/web/test/held-choices.test.tsx apps/web/test/alert-names.test.ts apps/web/test/corporate-words.test.ts apps/web/test/word-lists.test.ts apps/web/test/change-reasons.test.ts apps/web/test/percent-fields.test.ts apps/web/test/had-again.test.ts
pnpm --filter @denovo/web exec playwright test e2e/starting-again.spec.ts e2e/every-screen.spec.ts e2e/focus-kept.spec.ts e2e/percent-fields.spec.ts e2e/corporate-words.spec.ts e2e/taken-back.spec.ts e2e/just-signed.spec.ts
pnpm sim:run --batch-a
pnpm sim:run --dealer-example
```

| Check | Result |
|---|---|
| The whole chain, on GitHub | Run @CHAINRUN@, tree @CHAINTREE@: @UNIT@ unit tests in @UNITFILES@ files, @BROWSER@ browser tests, each once, @CHAINSTEPS@ steps, 45 examples; both pins of the standard game |
| Runs before it | Eleven, on the joined versions between: 52171490598 (one test named the save's version), 52184273803 (passed whole), 52185806895 and 52203948816 (the focus of a long table, a fault of the screen, traced and mended), 52195732463 (passed whole), 52202080273 (a test that read a list before it was drawn anew), 52209033031, 52214776440 and 52222665990 (every test passed), 52229493055 (one failure of 388, `pools.spec.ts`: @POOLS@) |
| Random play on GitHub | 24 games with renewals, closings, handovers and second lives, 130 to 200 months each or to the bank's end, saved and loaded each month: run 52171903947 on the first joined version, and again in 52229493055. After that only two screens' words and warnings changed (`apps/web`), so neither these nor W13 were run again |
| W13, machine idle, three runs each in turn, against Stage 35 | Mean month 657 → 665 ms (medians), slowest quarter-end 954 → 959, forecast 122 → 122, preview 141 → 138. The save of the standard game 27.3 MB |
| Batch A and the owned broker-dealer | Moved by incidents that stop four more lines (9.36.15). With that rule taken out Batch A's whole output is as at Stage 35, and the broker-dealer's but for two new fields of a view |
| Looked at | 296 states before and after at 1280 and 1440, 100%: place, size and color of every text the same but for columns widened on purpose. Every screen with a table at 200% in both themes. Windows Edge is the owner's |
| Reviews | Every report, by fresh reviewers, in the evidence of `phase-9-checkpoints` (`s36-…`) |
